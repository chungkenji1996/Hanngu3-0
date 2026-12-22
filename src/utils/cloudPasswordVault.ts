import {
  parsePortableBackupBundle,
  readDurableMeta,
  writeDurableMeta,
  type PortableVaultRecord,
} from "./accountVault";
import { canonicalizeEmailKey } from "./emailCanonical";

const PENDING_ENVELOPES_META_KEY = "hsk30_pending_cloud_envelopes_v1";
const PBKDF2_ITERATIONS = 210_000;
const MAX_CLOUD_PLAINTEXT_CHARS = 650_000;

export interface PasswordVaultLinkPayload {
  vaultKey: string;
  ownerUid: string;
  cipherVersion: 2;
  encSalt: string;
  wrapIv: string;
  wrappedDek: string;
  dataIv: string;
  ciphertext: string;
}

export interface PendingCloudEnvelope {
  canonicalEmail: string;
  sourceUid: string;
  vaultKey: string;
  cipherVersion: 2;
  encSalt: string;
  wrapIv: string;
  wrappedDek: string;
  dataIv: string;
  ciphertext: string;
  dekBase64: string;
  updatedAt: string;
}

function assertWebCrypto(): SubtleCrypto {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Trình duyệt không hỗ trợ Web Crypto API.");
  }
  return crypto.subtle;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return arr;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

export function trimVaultForCloudSerialization(
  vault: PortableVaultRecord
): { record: PortableVaultRecord; json: string } {
  const base: PortableVaultRecord = {
    ...vault,
    version: 2,
    deviceTokenHashes: Array.isArray(vault.deviceTokenHashes)
      ? vault.deviceTokenHashes.slice(-6)
      : [],
  };
  let json = JSON.stringify(base);
  if (json.length <= MAX_CLOUD_PLAINTEXT_CHARS) {
    return { record: base, json };
  }

  // First trim writingBoards to most recent 5 if huge
  if (Array.isArray(base.writingBoards) && base.writingBoards.length > 5) {
    const trimmedBoards: PortableVaultRecord = {
      ...base,
      writingBoards: base.writingBoards.slice(0, 5),
    };
    json = JSON.stringify(trimmedBoards);
    if (json.length <= MAX_CLOUD_PLAINTEXT_CHARS) {
      return { record: trimmedBoards, json };
    }
  }

  // Fallback: omit writingBoards if still over cloud document bound
  const withoutBoards: PortableVaultRecord = { ...base };
  delete withoutBoards.writingBoards;
  json = JSON.stringify(withoutBoards);
  if (json.length <= MAX_CLOUD_PLAINTEXT_CHARS) {
    return { record: withoutBoards, json };
  }

  // Final safety cap on customWords if extreme
  const minimal: PortableVaultRecord = {
    ...withoutBoards,
    customWords: Array.isArray(withoutBoards.customWords)
      ? withoutBoards.customWords.slice(0, 250)
      : [],
  };
  return { record: minimal, json: JSON.stringify(minimal) };
}

async function derivePbkdf2Bits(
  password: string,
  saltBytes: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<Uint8Array> {
  const subtle = assertWebCrypto();
  const baseKey = await subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(saltBytes),
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    256
  );
  return new Uint8Array(bits);
}

async function deriveAesKeyFromPassword(
  password: string,
  saltStr: string
): Promise<CryptoKey> {
  const subtle = assertWebCrypto();
  const keyBytes = await derivePbkdf2Bits(
    password,
    new TextEncoder().encode(saltStr),
    PBKDF2_ITERATIONS
  );
  return subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function importRawAesKey(dekBytes: Uint8Array): Promise<CryptoKey> {
  const subtle = assertWebCrypto();
  return subtle.importKey(
    "raw",
    toArrayBuffer(dekBytes),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function derivePasswordVaultKeyHex(
  emailRaw: string,
  password: string
): Promise<string> {
  const canonical = canonicalizeEmailKey(emailRaw);
  if (!canonical || !canonical.includes("@") || !password) {
    throw new Error("Thiếu Email hoặc mật khẩu để tạo khóa đồng bộ.");
  }
  const subtle = assertWebCrypto();
  const lookupSaltBuf = await subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`hsk30:pw-lookup-salt-v1:${canonical}`)
  );
  const pbkdfBytes = await derivePbkdf2Bits(
    password,
    new Uint8Array(lookupSaltBuf),
    PBKDF2_ITERATIONS
  );
  const prefix = new TextEncoder().encode("hsk30:pw-lookup-v1:");
  const combined = new Uint8Array(prefix.length + pbkdfBytes.length);
  combined.set(prefix, 0);
  combined.set(pbkdfBytes, prefix.length);
  const finalDigest = await subtle.digest("SHA-256", toArrayBuffer(combined));
  return bytesToHex(new Uint8Array(finalDigest));
}

export async function encryptVaultWithPassword(
  emailRaw: string,
  password: string,
  vaultRecord: PortableVaultRecord,
  existingDekBase64?: string
): Promise<{
  linkPayload: PasswordVaultLinkPayload;
  dekBase64: string;
}> {
  const canonical = canonicalizeEmailKey(emailRaw);
  const vaultKey = await derivePasswordVaultKeyHex(canonical, password);

  let dekBytes: Uint8Array;
  if (existingDekBase64) {
    try {
      const decoded = base64ToBytes(existingDekBase64);
      dekBytes = decoded.length === 32 ? decoded : randomBytes(32);
    } catch {
      dekBytes = randomBytes(32);
    }
  } else {
    dekBytes = randomBytes(32);
  }

  const dekBase64 = bytesToBase64(dekBytes);
  const encSalt = bytesToHex(randomBytes(16));
  const wrapIv = randomBytes(12);
  const kek = await deriveAesKeyFromPassword(password, `${encSalt}:${canonical}`);
  const subtle = assertWebCrypto();

  const wrappedDekBuf = await subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(wrapIv) },
    kek,
    toArrayBuffer(dekBytes)
  );

  const dataIv = randomBytes(12);
  const dekKey = await importRawAesKey(dekBytes);
  const { json } = trimVaultForCloudSerialization(vaultRecord);
  const ciphertextBuf = await subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(dataIv) },
    dekKey,
    new TextEncoder().encode(json)
  );

  return {
    linkPayload: {
      vaultKey,
      ownerUid: vaultRecord.uid,
      cipherVersion: 2,
      encSalt,
      wrapIv: bytesToBase64(wrapIv),
      wrappedDek: bytesToBase64(new Uint8Array(wrappedDekBuf)),
      dataIv: bytesToBase64(dataIv),
      ciphertext: bytesToBase64(new Uint8Array(ciphertextBuf)),
    },
    dekBase64,
  };
}

export async function reencryptVaultWithDek(
  vaultKey: string,
  dekBase64: string,
  vaultRecord: PortableVaultRecord
): Promise<{
  vaultKey: string;
  dataIv: string;
  ciphertext: string;
}> {
  const dekBytes = base64ToBytes(dekBase64);
  if (dekBytes.length !== 32) {
    throw new Error("Invalid DEK byte length");
  }
  const subtle = assertWebCrypto();
  const dekKey = await importRawAesKey(dekBytes);
  const dataIv = randomBytes(12);
  const { json } = trimVaultForCloudSerialization(vaultRecord);
  const ciphertextBuf = await subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(dataIv) },
    dekKey,
    new TextEncoder().encode(json)
  );
  return {
    vaultKey,
    dataIv: bytesToBase64(dataIv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertextBuf)),
  };
}

export async function decryptPasswordVaultLink(
  emailRaw: string,
  password: string,
  linkDoc: Partial<PasswordVaultLinkPayload>
): Promise<{ vault: PortableVaultRecord; dekBase64: string } | null> {
  try {
    const canonical = canonicalizeEmailKey(emailRaw);
    if (!canonical || !canonical.includes("@") || !password) return null;
    if (
      linkDoc.cipherVersion !== 2 ||
      typeof linkDoc.encSalt !== "string" ||
      typeof linkDoc.wrapIv !== "string" ||
      typeof linkDoc.wrappedDek !== "string" ||
      typeof linkDoc.dataIv !== "string" ||
      typeof linkDoc.ciphertext !== "string"
    ) {
      return null;
    }

    const subtle = assertWebCrypto();
    const kek = await deriveAesKeyFromPassword(
      password,
      `${linkDoc.encSalt}:${canonical}`
    );
    const dekBuf = await subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(base64ToBytes(linkDoc.wrapIv)) },
      kek,
      toArrayBuffer(base64ToBytes(linkDoc.wrappedDek))
    );
    const dekBytes = new Uint8Array(dekBuf);
    const dekKey = await importRawAesKey(dekBytes);
    const plaintextBuf = await subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(base64ToBytes(linkDoc.dataIv)) },
      dekKey,
      toArrayBuffer(base64ToBytes(linkDoc.ciphertext))
    );
    const jsonText = new TextDecoder().decode(new Uint8Array(plaintextBuf));
    const parsed = parsePortableBackupBundle(jsonText);
    if (!parsed) return null;
    if (!parsed.email || canonicalizeEmailKey(parsed.email) !== canonical) {
      return null;
    }
    return {
      vault: parsed,
      dekBase64: bytesToBase64(dekBytes),
    };
  } catch {
    return null;
  }
}

async function readPendingEnvelopeMap(): Promise<Record<string, PendingCloudEnvelope>> {
  const raw = await readDurableMeta(PENDING_ENVELOPES_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, PendingCloudEnvelope>;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

async function writePendingEnvelopeMap(
  map: Record<string, PendingCloudEnvelope>
): Promise<void> {
  const keys = Object.keys(map);
  await writeDurableMeta(
    PENDING_ENVELOPES_META_KEY,
    keys.length > 0 ? JSON.stringify(map) : null
  );
}

export async function savePendingCloudEnvelope(
  emailRaw: string,
  vaultRecord: PortableVaultRecord,
  password: string
): Promise<PendingCloudEnvelope | null> {
  try {
    const canonical = canonicalizeEmailKey(emailRaw);
    if (!canonical || !canonical.includes("@") || !password) return null;
    const { linkPayload, dekBase64 } = await encryptVaultWithPassword(
      canonical,
      password,
      vaultRecord
    );
    const entry: PendingCloudEnvelope = {
      canonicalEmail: canonical,
      sourceUid: vaultRecord.uid,
      ...linkPayload,
      dekBase64,
      updatedAt: new Date().toISOString(),
    };
    const map = await readPendingEnvelopeMap();
    map[canonical] = entry;
    await writePendingEnvelopeMap(map);
    return entry;
  } catch {
    return null;
  }
}

export async function getPendingCloudEnvelope(
  emailRaw: string
): Promise<PendingCloudEnvelope | null> {
  const canonical = canonicalizeEmailKey(emailRaw);
  if (!canonical) return null;
  const map = await readPendingEnvelopeMap();
  const entry = map[canonical];
  if (
    !entry ||
    typeof entry.vaultKey !== "string" ||
    typeof entry.dekBase64 !== "string"
  ) {
    return null;
  }
  return entry;
}

export async function clearPendingCloudEnvelope(emailRaw: string): Promise<void> {
  const canonical = canonicalizeEmailKey(emailRaw);
  if (!canonical) return;
  const map = await readPendingEnvelopeMap();
  if (canonical in map) {
    delete map[canonical];
    await writePendingEnvelopeMap(map);
  }
}
