export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
  isBluetooth: boolean;
}

const STORAGE_MIC_DEVICE_KEY = "hanngu_hsk30_mic_device_v1";
const MIC_DEVICE_CHANGE_EVENT = "hanngu-mic-device-change";
const MIC_DEVICES_UPDATED_EVENT = "hanngu-mic-devices-updated";

const BLUETOOTH_LABEL_REGEX =
  /bluetooth|airpods|earpods|buds|earbuds|headset|headphone|hands-?free|hfp|sco|tws|wireless|bose|sony|wh-|wf-|jbl|beats|jabra|anker|soundcore|xiaomi|redmi|mi\s|freebuds|enco|realme|logitech|razer|hyperx|steelseries|marshall|sennheiser|shokz|edifier|baseus|qcy|haylou|tai nghe|không dây/i;

export function isBluetoothOrWirelessLabel(label: string): boolean {
  return BLUETOOTH_LABEL_REGEX.test(label || "");
}

export function getSelectedMicDeviceId(): string {
  if (typeof window === "undefined") return "auto";
  try {
    return localStorage.getItem(STORAGE_MIC_DEVICE_KEY) || "auto";
  } catch {
    return "auto";
  }
}

export function setSelectedMicDeviceId(deviceId: string): void {
  if (typeof window === "undefined") return;
  const clean = deviceId || "auto";
  try {
    localStorage.setItem(STORAGE_MIC_DEVICE_KEY, clean);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(
    new CustomEvent(MIC_DEVICE_CHANGE_EVENT, { detail: clean })
  );
}

export function subscribeMicDeviceChange(
  callback: (deviceId: string) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<string>;
    callback(custom.detail || getSelectedMicDeviceId());
  };
  window.addEventListener(MIC_DEVICE_CHANGE_EVENT, handler);
  return () => window.removeEventListener(MIC_DEVICE_CHANGE_EVENT, handler);
}

export function notifyMicDevicesUpdated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(MIC_DEVICES_UPDATED_EVENT));
}

export function subscribeMicDevicesUpdated(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(MIC_DEVICES_UPDATED_EVENT, handler);
  const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
  if (md && typeof md.addEventListener === "function") {
    md.addEventListener("devicechange", handler);
  }
  return () => {
    window.removeEventListener(MIC_DEVICES_UPDATED_EVENT, handler);
    if (md && typeof md.removeEventListener === "function") {
      md.removeEventListener("devicechange", handler);
    }
  };
}

let cachedBluetoothAvailable = false;

export function hasCachedBluetoothMic(): boolean {
  return cachedBluetoothAvailable;
}

export async function listAudioInputDevices(): Promise<AudioInputDeviceInfo[]> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== "function"
  ) {
    cachedBluetoothAvailable = false;
    return [];
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((d) => d.kind === "audioinput");
    const seen = new Set<string>();
    const result: AudioInputDeviceInfo[] = [];

    inputs.forEach((dev, index) => {
      const id = dev.deviceId || `audioinput-${index}`;
      if (seen.has(id)) return;
      seen.add(id);

      const rawLabel = (dev.label || "").trim();
      const isBt = isBluetoothOrWirelessLabel(rawLabel);
      let displayLabel = rawLabel;
      if (!displayLabel) {
        displayLabel =
          id === "default"
            ? "Micro mặc định hệ thống"
            : `Micro #${index + 1} (chưa mở tên thiết bị)`;
      } else if (id === "default" && !/mặc định/i.test(displayLabel)) {
        displayLabel = `${displayLabel} (Mặc định)`;
      }

      result.push({
        deviceId: dev.deviceId,
        label: displayLabel,
        isBluetooth: isBt,
      });
    });

    cachedBluetoothAvailable = result.some((d) => d.isBluetooth);
    return result;
  } catch {
    cachedBluetoothAvailable = false;
    return [];
  }
}

export async function probeAndListAudioInputDevices(): Promise<{
  devices: AudioInputDeviceInfo[];
  permissionDenied: boolean;
}> {
  const initial = await listAudioInputDevices();
  const hasRealLabels = initial.some(
    (d) =>
      d.label &&
      !/chưa mở tên thiết bị|micro mặc định hệ thống/i.test(d.label)
  );
  if (
    hasRealLabels ||
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    return { devices: initial, permissionDenied: false };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    const refreshed = await listAudioInputDevices();
    notifyMicDevicesUpdated();
    return { devices: refreshed, permissionDenied: false };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    const denied =
      name === "NotAllowedError" ||
      name === "PermissionDeniedError" ||
      name === "SecurityError";
    return { devices: initial, permissionDenied: denied };
  }
}

export async function resolvePreferredAudioDevice(): Promise<{
  deviceId: string | null;
  isBluetooth: boolean;
  label: string;
}> {
  const selected = getSelectedMicDeviceId();
  const devices = await listAudioInputDevices();

  if (selected && selected !== "auto") {
    const matched = devices.find((d) => d.deviceId === selected);
    if (matched) {
      return {
        deviceId: matched.deviceId,
        isBluetooth: matched.isBluetooth,
        label: matched.label,
      };
    }
  }

  // In "auto" mode, let the browser/OS manage active microphone routing natively
  // (avoids Android/iOS Bluetooth HFP/SCO stall or accidentally locking onto a silent BT watch/speaker).
  // Users can still pick a specific Bluetooth headset explicitly from the Micro dropdown.
  const defaultDev = devices.find((d) => d.deviceId === "default") || devices[0];
  return {
    deviceId: null,
    isBluetooth: Boolean(defaultDev?.isBluetooth),
    label: defaultDev?.label || "",
  };
}
