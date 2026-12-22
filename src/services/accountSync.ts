import { HSKLevel, LearningProgress, VocabWord } from "../types/hsk";
import {
  getDeviceSecretAsync,
  getLastActiveUidAsync,
  getVaultAccountByUidAsync,
  saveVaultAccount,
  updateVaultProgress,
  type PortableVaultRecord,
} from "../utils/accountVault";
import { sanitizeLearningProgress } from "./userSync";

export interface PasswordAccountBootstrap {
  preferredLevel: HSKLevel;
  progress: LearningProgress;
  customWords: VocabWord[];
}

export interface ServerUserPayload {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string;
  isQuickGuest?: boolean;
  isGoogleLinked?: boolean;
  hasLinkedPassword?: boolean;
  passwordUpdatedAt?: string | null;
  hasRecoveryCode?: boolean;
  recoveryUpdatedAt?: string | null;
  createdAt?: string | null;
  preferredLevel?: number;
  progress?: Partial<LearningProgress>;
  customWords?: VocabWord[];
  writingBoards?: unknown[];
}

export interface ExtendedProfilePayload {
  contactEmail?: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  updatedAt?: string;
}

const SERVER_SESSION_TOKEN_KEY = "hsk30_server_session_token";

export class AccountSyncError extends Error {
  status?: number;
  recoverable: boolean;

  constructor(message: string, status?: number, recoverable = false) {
    super(message);
    this.name = "AccountSyncError";
    this.status = status;
    this.recoverable = recoverable;
  }
}

export function isRecoverableAccountSyncError(err: unknown): boolean {
  if (err instanceof AccountSyncError) {
    return err.recoverable;
  }
  if (err instanceof TypeError) {
    // fetch network failure (offline / server restarting)
    return true;
  }
  return false;
}

function getActiveServerToken(fallback: string): string {
  try {
    return localStorage.getItem(SERVER_SESSION_TOKEN_KEY) || fallback;
  } catch {
    return fallback;
  }
}

function isRecoverableHttpStatus(status: number): boolean {
  return (
    status === 0 ||
    status === 401 ||
    status === 404 ||
    status === 408 ||
    status === 429 ||
    status >= 500
  );
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const text = await res.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function persistReturnedVault(
  vault: PortableVaultRecord | null | undefined,
  options?: { replaceProgress?: boolean }
): void {
  if (vault && typeof vault === "object" && typeof vault.uid === "string") {
    saveVaultAccount(vault, options);
  }
}

let inFlightSessionHeal: Promise<string | null> | null = null;

async function trySelfHealServerSession(
  currentProgress?: LearningProgress,
  preferredUid?: string
): Promise<string | null> {
  if (inFlightSessionHeal) {
    return inFlightSessionHeal;
  }

  inFlightSessionHeal = (async () => {
    try {
      const uid =
        (preferredUid && preferredUid.trim()) || (await getLastActiveUidAsync());
      if (!uid) return null;
      const [vault, deviceSecret] = await Promise.all([
        getVaultAccountByUidAsync(uid),
        getDeviceSecretAsync(),
      ]);
      if (!vault || !deviceSecret) return null;

      const res = await fetch("/api/auth/restore-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid,
          deviceSecret,
          vault,
          ...(currentProgress ? { localProgress: currentProgress } : {}),
        }),
      });
      if (!res.ok) return null;
      const data = await parseJsonSafe<{
        token?: string;
        vault?: PortableVaultRecord | null;
      }>(res);
      if (!data?.token) return null;
      try {
        localStorage.setItem(SERVER_SESSION_TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      persistReturnedVault(data.vault);
      return data.token;
    } catch {
      return null;
    } finally {
      inFlightSessionHeal = null;
    }
  })();

  return inFlightSessionHeal;
}

export async function fetchPasswordUserData(
  token: string
): Promise<PasswordAccountBootstrap> {
  const res = await fetch("/api/user/data", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw new Error("Không thể tải dữ liệu tài khoản từ máy chủ.");
  }
  const data: Partial<ServerUserPayload> & { vault?: PortableVaultRecord | null } =
    (await parseJsonSafe<ServerUserPayload & { vault?: PortableVaultRecord | null }>(res)) || {};
  persistReturnedVault(data.vault);
  const lvl = Number(data.preferredLevel || 1);
  return {
    preferredLevel: (lvl >= 1 && lvl <= 9 ? lvl : 1) as HSKLevel,
    progress: sanitizeLearningProgress(data.progress || {}),
    customWords: Array.isArray(data.customWords) ? data.customWords : [],
  };
}

export async function updatePasswordUserProfile(
  token: string,
  updates: {
    displayName?: string;
    photoURL?: string | null;
    email?: string;
    phone?: string;
    birthDate?: string;
    address?: string;
  }
): Promise<ServerUserPayload> {
  const send = (tok: string) =>
    fetch("/api/user/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify(updates),
    });

  let res = await send(getActiveServerToken(token));
  if (res.status === 401 || res.status === 404) {
    const healedToken = await trySelfHealServerSession();
    if (healedToken) {
      res = await send(healedToken);
    }
  }

  const data = await parseJsonSafe<{
    user?: ServerUserPayload;
    vault?: PortableVaultRecord | null;
    error?: string;
  }>(res);
  if (!res.ok || !data?.user) {
    throw new Error(data?.error || "Không thể cập nhật hồ sơ cá nhân.");
  }
  persistReturnedVault(data.vault);
  return data.user;
}

export async function changePasswordUserPassword(
  token: string,
  currentPassword: string,
  newPassword: string,
  deviceSecret?: string
): Promise<{ user: ServerUserPayload; token: string }> {
  const send = (tok: string) =>
    fetch("/api/user/password", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({ currentPassword, newPassword, deviceSecret }),
    });

  let res = await send(token);
  if (res.status === 401 || res.status === 404) {
    const healedToken = await trySelfHealServerSession();
    if (healedToken) {
      res = await send(healedToken);
    }
  }

  const data = await parseJsonSafe<{
    user?: ServerUserPayload;
    token?: string;
    vault?: PortableVaultRecord | null;
    error?: string;
  }>(res);
  if (!res.ok || !data?.user || !data?.token) {
    throw new Error(data?.error || "Không thể thay đổi mật khẩu.");
  }
  persistReturnedVault(data.vault);
  return { user: data.user, token: data.token };
}

export async function fetchExtendedUserProfile(
  token: string
): Promise<ExtendedProfilePayload> {
  const res = await fetch("/api/user/extended-profile", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await parseJsonSafe<{
    profile?: ExtendedProfilePayload;
    error?: string;
  }>(res);
  if (!res.ok || !data?.profile) {
    throw new Error(data?.error || "Không thể tải thông tin cá nhân mở rộng.");
  }
  return data.profile;
}

export async function saveExtendedUserProfile(
  token: string,
  updates: {
    contactEmail?: string;
    phone?: string;
    birthDate?: string;
    address?: string;
  }
): Promise<ExtendedProfilePayload> {
  const res = await fetch("/api/user/extended-profile", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  const data = await parseJsonSafe<{
    profile?: ExtendedProfilePayload;
    error?: string;
  }>(res);
  if (!res.ok || !data?.profile) {
    throw new Error(data?.error || "Không thể lưu thông tin liên hệ.");
  }
  return data.profile;
}

export async function updatePasswordRecoveryCode(
  token: string,
  currentPassword: string,
  newRecoveryCode: string
): Promise<ServerUserPayload> {
  const send = (tok: string) =>
    fetch("/api/user/recovery-code", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({ currentPassword, newRecoveryCode }),
    });

  let res = await send(token);
  if (res.status === 401 || res.status === 404) {
    const healedToken = await trySelfHealServerSession();
    if (healedToken) {
      res = await send(healedToken);
    }
  }

  const data = await parseJsonSafe<{
    user?: ServerUserPayload;
    vault?: PortableVaultRecord | null;
    error?: string;
  }>(res);
  if (!res.ok || !data?.user) {
    throw new Error(data?.error || "Không thể cập nhật mã bảo mật khôi phục.");
  }
  persistReturnedVault(data.vault);
  return data.user;
}

export async function verifyPasswordRecoveryCode(
  token: string,
  recoveryCode: string
): Promise<{ valid: boolean; message: string }> {
  const res = await fetch("/api/user/recovery-code/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ recoveryCode }),
  });
  const data = await parseJsonSafe<{ valid?: boolean; message?: string; error?: string }>(
    res
  );
  if (!res.ok || typeof data?.valid !== "boolean") {
    throw new Error(data?.error || "Không thể kiểm tra mã bảo mật.");
  }
  return {
    valid: data.valid,
    message: data.message || "",
  };
}

export async function savePasswordUserProgress(
  token: string,
  progress: LearningProgress,
  options?: { replace?: boolean; uid?: string }
): Promise<void> {
  const cleanProgress = sanitizeLearningProgress(progress);
  if (options?.uid) {
    updateVaultProgress(options.uid, cleanProgress, {
      replaceProgress: Boolean(options?.replace),
    });
  }

  const activeTok = getActiveServerToken(token);

  const send = (tok: string) =>
    fetch("/api/user/progress", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({
        progress: cleanProgress,
        ...(options?.replace ? { replace: true } : {}),
      }),
    });

  let res: Response;
  try {
    res = await send(activeTok);
  } catch {
    throw new AccountSyncError(
      "Mạng tạm gián đoạn — tiến độ vẫn được lưu trên thiết bị.",
      0,
      true
    );
  }

  if (res.status === 401 || res.status === 404) {
    const healedToken = await trySelfHealServerSession(
      options?.replace ? undefined : cleanProgress,
      options?.uid
    );
    if (healedToken) {
      try {
        res = await send(healedToken);
      } catch {
        throw new AccountSyncError(
          "Mạng tạm gián đoạn — tiến độ vẫn được lưu trên thiết bị.",
          0,
          true
        );
      }
    }
  }

  if (!res.ok) {
    const errPayload = await parseJsonSafe<{ error?: string }>(res);
    throw new AccountSyncError(
      errPayload?.error || "Không thể lưu tiến độ học tập.",
      res.status,
      isRecoverableHttpStatus(res.status)
    );
  }
  const data = await parseJsonSafe<{ vault?: PortableVaultRecord | null }>(res);
  persistReturnedVault(data?.vault, { replaceProgress: Boolean(options?.replace) });
}

export function flushPasswordProgressKeepalive(
  token: string,
  progress: LearningProgress,
  uid?: string
): void {
  const cleanProgress = sanitizeLearningProgress(progress);
  if (uid) {
    updateVaultProgress(uid, cleanProgress);
  }
  const activeTok = (() => {
    try {
      return localStorage.getItem(SERVER_SESSION_TOKEN_KEY) || token;
    } catch {
      return token;
    }
  })();
  if (!activeTok) return;
  try {
    void fetch("/api/user/progress/beacon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: activeTok, progress: cleanProgress }),
      keepalive: true,
    });
  } catch {
    // ignore unload errors
  }
}

export async function savePasswordUserLevel(
  token: string,
  level: HSKLevel,
  uid?: string
): Promise<void> {
  if (uid) {
    const vault = await getVaultAccountByUidAsync(uid);
    if (vault) {
      updateVaultProgress(uid, vault.progress, { preferredLevel: level });
    }
  }
  const send = (tok: string) =>
    fetch("/api/user/level", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({ level }),
    });
  let res = await send(getActiveServerToken(token));
  if (res.status === 401 || res.status === 404) {
    const healedToken = await trySelfHealServerSession(undefined, uid);
    if (healedToken) res = await send(healedToken);
  }
  if (!res.ok) {
    throw new Error("Không thể cập nhật cấp độ học.");
  }
  const data = await parseJsonSafe<{ vault?: PortableVaultRecord | null }>(res);
  persistReturnedVault(data?.vault);
}

export async function savePasswordCustomWords(
  token: string,
  words: VocabWord[],
  uid?: string
): Promise<VocabWord[]> {
  if (uid) {
    const vault = await getVaultAccountByUidAsync(uid);
    if (vault) {
      updateVaultProgress(uid, vault.progress, { customWords: words });
    }
  }
  const send = (tok: string) =>
    fetch("/api/user/custom-words", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({ words }),
    });
  let res = await send(getActiveServerToken(token));
  if (res.status === 401 || res.status === 404) {
    const healedToken = await trySelfHealServerSession(undefined, uid);
    if (healedToken) res = await send(healedToken);
  }
  if (!res.ok) {
    throw new Error("Không thể lưu từ vựng AI.");
  }
  const data = (await parseJsonSafe<{
    customWords?: VocabWord[];
    vault?: PortableVaultRecord | null;
  }>(res)) || {};
  persistReturnedVault(data.vault);
  return Array.isArray(data.customWords) ? data.customWords : [];
}

export async function fetchServerVaultSnapshot(
  token: string
): Promise<PortableVaultRecord | null> {
  try {
    const res = await fetch("/api/user/data", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await parseJsonSafe<{ vault?: PortableVaultRecord | null }>(res);
    if (data?.vault) {
      persistReturnedVault(data.vault);
      return data.vault;
    }
    return null;
  } catch {
    return null;
  }
}

export async function savePasswordWritingBoards(
  token: string,
  writingBoards: unknown[]
): Promise<void> {
  if (!Array.isArray(writingBoards) || writingBoards.length === 0) return;
  try {
    const res = await fetch("/api/user/writing-boards", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ writingBoards }),
    });
    if (!res.ok) return;
    const data = await parseJsonSafe<{ vault?: PortableVaultRecord | null }>(res);
    persistReturnedVault(data?.vault);
  } catch {
    // ignore background sync failure
  }
}

export async function linkGooglePasswordApi(
  idToken: string,
  payload: {
    displayName?: string;
    photoURL?: string;
    phone?: string;
    birthDate?: string;
    address?: string;
    preferredLevel?: HSKLevel;
    progress?: LearningProgress;
    customWords?: VocabWord[];
    writingBoards?: unknown[];
    currentPassword?: string;
    newPassword: string;
    recoveryCode?: string;
    deviceSecret?: string;
  }
): Promise<{
  user: ServerUserPayload;
  vault: PortableVaultRecord;
  migratedFromUid?: string;
}> {
  const res = await fetch("/api/auth/google/link-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{
    user?: ServerUserPayload;
    vault?: PortableVaultRecord | null;
    migratedFromUid?: string;
    error?: string;
  }>(res);
  if (!res.ok || !data?.user || !data?.vault) {
    throw new Error(data?.error || "Không thể thiết lập mật khẩu đăng nhập dự phòng.");
  }
  persistReturnedVault(data.vault);
  return {
    user: data.user,
    vault: data.vault,
    ...(typeof data.migratedFromUid === "string" && data.migratedFromUid
      ? { migratedFromUid: data.migratedFromUid }
      : {}),
  };
}

export async function syncGoogleMirrorApi(
  idToken: string,
  payload: {
    displayName?: string;
    photoURL?: string;
    phone?: string;
    birthDate?: string;
    address?: string;
    preferredLevel?: HSKLevel;
    progress?: LearningProgress;
    customWords?: VocabWord[];
    writingBoards?: unknown[];
    explicitWritingBoards?: boolean;
    preferIncomingProfile?: boolean;
    deviceSecret?: string;
    cloudVault?: PortableVaultRecord | null;
    localMatchingVault?: PortableVaultRecord | null;
  }
): Promise<{
  hasLinkedPassword: boolean;
  user?: ServerUserPayload;
  vault?: PortableVaultRecord;
  migratedFromUid?: string;
}> {
  const res = await fetch("/api/auth/google/sync-mirror", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    return { hasLinkedPassword: false };
  }
  const data = await parseJsonSafe<{
    hasLinkedPassword?: boolean;
    user?: ServerUserPayload;
    vault?: PortableVaultRecord | null;
    migratedFromUid?: string;
  }>(res);
  if (data?.hasLinkedPassword && data.vault) {
    persistReturnedVault(data.vault);
    return {
      hasLinkedPassword: true,
      user: data.user,
      vault: data.vault,
      ...(typeof data.migratedFromUid === "string" && data.migratedFromUid
        ? { migratedFromUid: data.migratedFromUid }
        : {}),
    };
  }
  return { hasLinkedPassword: false };
}
