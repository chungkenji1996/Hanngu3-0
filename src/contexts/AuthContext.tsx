import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  auth,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  googleProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  testConnection,
  updatePassword as fbUpdatePassword,
  updateProfile as fbUpdateProfile,
  verifyPasswordResetCode,
  type User as FirebaseUser,
} from "../firebase";
import {
  changePasswordUserPassword,
  fetchExtendedUserProfile,
  fetchServerVaultSnapshot,
  linkGooglePasswordApi,
  saveExtendedUserProfile,
  syncGoogleMirrorApi,
  updatePasswordRecoveryCode,
  updatePasswordUserProfile,
  verifyPasswordRecoveryCode,
  type ExtendedProfilePayload,
  type ServerUserPayload,
} from "../services/accountSync";
import {
  checkDeviceRegistrationLimitClient,
  recordDeviceRegistrationClient,
  syncLearnerToAdminDirectory,
} from "../services/adminSync";
import {
  checkEmailRegisteredInFirestore,
  checkPhoneRegisteredInFirestore,
  deletePasswordVaultLink,
  ensureUserDocuments,
  fetchPasswordVaultLink,
  fetchUserPrivateVault,
  isAuthSessionChangedError,
  sanitizeLearningProgress,
  savePasswordVaultLink,
  saveUserPrivateVault,
  syncPhoneRegistryInFirestore,
  updatePasswordVaultLinkCiphertext,
  updatePreferredLevel,
  updateUserProfileDoc,
  type CloudPrivateVaultSnapshot,
} from "../services/userSync";
import { HSKLevel, LearningProgress, VocabWord } from "../types/hsk";
import {
  clearPendingCloudEnvelope,
  decryptPasswordVaultLink,
  derivePasswordVaultKeyHex,
  encryptVaultWithPassword,
  getPendingCloudEnvelope,
  reencryptVaultWithDek,
  savePendingCloudEnvelope,
} from "../utils/cloudPasswordVault";
import { canonicalizeEmailKey } from "../utils/emailCanonical";
import { canonicalizePhoneKey, isValidCanonicalPhone } from "../utils/phoneCanonical";
import {
  createPortableBackupBundle,
  extractUidFromStoredToken,
  findVaultAccountByChannelAsync,
  findVaultAccountByIdentifierAsync,
  getDeviceSecretAsync,
  getLastActiveUidAsync,
  getOrCreateDeviceSecret,
  getVaultAccountByUidAsync,
  migrateLocalScopedDataBetweenUids,
  parsePortableBackupBundle,
  readLocalScopedSnapshotForUid,
  readScopedWritingBoards,
  removeVaultAccountsByEmail,
  restoreScopedWritingBoardsIfEmpty,
  saveVaultAccount,
  setLastActiveUid,
  type PortableBackupBundle,
  type PortableVaultRecord,
} from "../utils/accountVault";
import { mergeLearningProgress, mergeVocabWords } from "../utils/progressMerge";
import { getUserStorageItem, setActiveStorageUser } from "../utils/userStorage";

export type ContactChannel = "email" | "phone";

export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  photoURL?: string | null;
  provider: "google" | "password";
  hasCloudSync?: boolean;
  isQuickGuest?: boolean;
  hasLinkedPassword?: boolean;
  isGoogleLinkedAccount?: boolean;
  hasRecoveryCode?: boolean;
  recoveryUpdatedAt?: string | null;
  createdAt?: string | null;
}

export interface InitialUserSnapshot {
  preferredLevel: HSKLevel;
  progress: LearningProgress;
  customWords: VocabWord[];
}

export interface AuthErrorMeta {
  code: "ACCOUNT_NOT_FOUND" | "EMAIL_GOOGLE_NO_PASSWORD" | "OTHER";
  email?: string;
  phone?: string;
  provider?: "google" | "password";
}

interface AuthContextValue {
  user: AppUser | null;
  firebaseUser: FirebaseUser | null;
  serverToken: string | null;
  initialPasswordSnapshot: InitialUserSnapshot | null;
  googleMirrorSnapshot: InitialUserSnapshot | null;
  authReady: boolean;
  profileReady: boolean;
  authBusy: boolean;
  authError: string | null;
  authErrorMeta: AuthErrorMeta | null;
  preferredLevel: HSKLevel | null;
  firebaseEmailPasswordEnabled: boolean | null;
  firebaseProjectId: string;
  signInWithGoogle: () => Promise<void>;
  switchAccount: () => Promise<void>;
  quickJoinWorkspace: (displayName?: string) => Promise<boolean>;
  registerWithContact: (params: {
    displayName: string;
    channel: ContactChannel;
    contact: string;
    password: string;
    recoveryCode: string;
  }) => Promise<boolean>;
  sendFirebasePasswordResetEmail: (
    email: string
  ) => Promise<
    | { ok: true; message: string; cooldownSeconds: number }
    | { ok: false; error: string }
  >;
  verifyFirebaseResetCode: (
    oobCode: string
  ) => Promise<{ ok: true; email: string } | { ok: false; error: string }>;
  confirmFirebasePasswordReset: (
    oobCode: string,
    newPassword: string,
    expectedEmail?: string
  ) => Promise<{ ok: true; email: string } | { ok: false; error: string }>;
  resetPasswordWithRecovery: (params: {
    channel: ContactChannel;
    contact: string;
    recoveryCode: string;
    newPassword: string;
  }) => Promise<
    | { ok: true; token: string; user: ServerUserPayload; vault?: PortableVaultRecord | null }
    | { ok: false; error: string }
  >;
  completeServerRecoverySession: (
    token: string,
    user: ServerUserPayload,
    vault?: PortableVaultRecord | null
  ) => Promise<void>;
  restoreFromBackupFile: (
    rawBackupJson: string,
    password: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  signInWithEmail: (identifier: string, password: string) => Promise<void>;
  updateProfile: (updates: {
    displayName?: string;
    photoURL?: string | null;
    email?: string;
    phone?: string;
    birthDate?: string;
    address?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  updateRecoveryCode: (
    currentPassword: string,
    newRecoveryCode: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  verifyRecoveryCode: (
    recoveryCode: string
  ) => Promise<{ ok: true; valid: boolean; message: string } | { ok: false; error: string }>;
  linkPasswordToGoogleAccount: (params: {
    newPassword: string;
    currentPassword?: string;
    recoveryCode?: string;
    snapshot?: {
      preferredLevel: HSKLevel;
      progress: LearningProgress;
      customWords: VocabWord[];
    };
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  syncGoogleMirrorSnapshot: (snapshot: {
    preferredLevel: HSKLevel;
    progress: LearningProgress;
    customWords: VocabWord[];
    explicitWritingBoards?: boolean;
    preferIncomingProfile?: boolean;
  }) => Promise<void>;
  refreshGoogleMirrorSnapshot: () => Promise<void>;
  buildPortableBackupBundle: (
    liveProgress?: LearningProgress,
    liveCustomWords?: VocabWord[],
    livePreferredLevel?: HSKLevel
  ) => Promise<PortableBackupBundle | null>;
  getAuthBearerToken: () => Promise<string | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const SERVER_SESSION_TOKEN_KEY = "hsk30_server_session_token";
const SYNTHETIC_PHONE_EMAIL_DOMAIN = "@phone.hsk30.local";

function readStoredServerToken(): string | null {
  try {
    return localStorage.getItem(SERVER_SESSION_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

function writeStoredServerToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SERVER_SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SERVER_SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function normalizeClientPhone(raw: string): string {
  return canonicalizePhoneKey(raw);
}

function contactToFirebaseCandidate(
  channel: ContactChannel,
  rawContact: string
):
  | { valid: true; firebaseEmail: string; normalizedContact: string }
  | { valid: false; error: string } {
  if (channel === "email") {
    const email = rawContact.trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { valid: false, error: "Địa chỉ Email / Gmail không đúng định dạng." };
    }
    return { valid: true, firebaseEmail: email, normalizedContact: email };
  }
  const phone = normalizeClientPhone(rawContact);
  if (!isValidCanonicalPhone(phone)) {
    return {
      valid: false,
      error: "Số điện thoại chưa hợp lệ (ví dụ: 0912 345 678 hoặc +84912345678).",
    };
  }
  const digits = phone.replace(/\D/g, "");
  return {
    valid: true,
    firebaseEmail: `phone.${digits}${SYNTHETIC_PHONE_EMAIL_DOMAIN}`,
    normalizedContact: phone,
  };
}

function identifierToFirebaseCandidate(
  identifier: string
): { channel: ContactChannel; firebaseEmail: string; normalizedContact: string } | null {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  const channel: ContactChannel = trimmed.includes("@") ? "email" : "phone";
  const parsed = contactToFirebaseCandidate(channel, trimmed);
  if (!parsed.valid) return null;
  return {
    channel,
    firebaseEmail: parsed.firebaseEmail,
    normalizedContact: parsed.normalizedContact,
  };
}

function getFirebaseErrorCode(err: unknown): string {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code?: unknown }).code || "")
    : "";
}

function isFirebaseEmailPasswordUnavailable(err: unknown): boolean {
  const code = getFirebaseErrorCode(err);
  return (
    code === "auth/operation-not-allowed" ||
    code === "auth/admin-restricted-operation" ||
    code === "auth/configuration-not-found"
  );
}

function mapEmailPasswordAuthError(err: unknown, mode: "register" | "login"): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case "auth/email-already-in-use":
      return "Email / Số điện thoại này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.";
    case "auth/invalid-email":
      return "Định dạng Email hoặc Số điện thoại không hợp lệ.";
    case "auth/weak-password":
      return "Mật khẩu chưa đủ mạnh (cần tối thiểu 6 ký tự).";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email / SĐT hoặc mật khẩu chưa chính xác.";
    case "auth/too-many-requests":
      return "Thao tác quá nhanh hoặc nhập sai nhiều lần. Vui lòng thử lại sau ít phút.";
    case "auth/network-request-failed":
      return "Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.";
    case "auth/user-disabled":
      return "Tài khoản này hiện đang bị tạm khóa.";
    default:
      return mode === "register"
        ? "Không thể đăng ký tài khoản. Vui lòng kiểm tra lại thông tin."
        : "Email / SĐT hoặc mật khẩu chưa chính xác.";
  }
}

function mapGoogleAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);

  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Cửa sổ đăng nhập Google đã được đóng trước khi hoàn tất. Bạn có thể thử lại bất cứ lúc nào.";
    case "auth/popup-blocked":
      return "Trình duyệt đã chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up hoặc dùng nút Vào học ngay / Email bên trên.";
    case "auth/unauthorized-domain":
    case "auth/operation-not-allowed":
      return "Tên miền chia sẻ này chưa kích hoạt đăng nhập Google Pop-up. Vui lòng dùng nút Vào học ngay hoặc Đăng ký bằng Email / Số điện thoại bên trên.";
    case "auth/network-request-failed":
      return "Lỗi kết nối mạng khi xác thực Google. Vui lòng kiểm tra Internet và thử lại.";
    case "auth/web-storage-unsupported":
      return "Trình duyệt hoặc ứng dụng đang mở (Zalo/Messenger...) chặn lưu phiên đăng nhập Google. Vui lòng mở bằng Chrome/Safari hoặc dùng nút Vào học ngay / Email bên trên.";
    case "auth/account-exists-with-different-credential":
      return "Email Google này đã tồn tại với phương thức đăng nhập khác. Vui lòng đăng nhập bằng Email/SĐT hoặc thử tài khoản Google khác.";
    case "auth/user-disabled":
      return "Tài khoản Google này hiện đang bị tạm khóa quyền truy cập.";
    case "auth/internal-error":
      return "Không thể hoàn tất đăng nhập Google trong trình duyệt hiện tại. Vui lòng thử lại hoặc dùng nút Vào học ngay / Email bên trên.";
    default:
      return err instanceof Error && err.message
        ? err.message
        : "Không thể đăng nhập bằng Google. Vui lòng thử lại.";
  }
}

function isFatalFirestoreBootstrapError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || "");
  const lower = raw.toLowerCase();
  return (
    lower.includes("permission") ||
    lower.includes("unauthenticated") ||
    lower.includes("insufficient") ||
    lower.includes("quota") ||
    lower.includes("resource-exhausted")
  );
}

async function postAuthJson<T extends { error?: string; code?: string }>(
  url: string,
  payload: unknown,
  networkErrMsg: string,
  fallbackErrMsg: string
): Promise<
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code?: string; error: string }
> {
  const attempt = async (): Promise<
    | { retry: true }
    | { retry: false; ok: true; status: number; data: T }
    | { retry: false; ok: false; status: number; code?: string; error: string }
  > => {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      return { retry: true };
    }

    const rawText = await res.text().catch(() => "");
    let parsed: T | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as T;
      } catch {
        parsed = null;
      }
    }

    if (!parsed && (res.status === 502 || res.status === 503 || res.status === 504)) {
      return { retry: true };
    }

    if (!res.ok) {
      return {
        retry: false,
        ok: false,
        status: res.status,
        code: parsed?.code,
        error:
          parsed?.error ||
          (res.status >= 500
            ? `Máy chủ tạm thời gián đoạn (HTTP ${res.status}). Vui lòng thử lại sau vài giây.`
            : fallbackErrMsg),
      };
    }

    if (!parsed) {
      return {
        retry: false,
        ok: false,
        status: res.status,
        error: fallbackErrMsg,
      };
    }

    return { retry: false, ok: true, status: res.status, data: parsed };
  };

  let result = await attempt();
  if (result.retry) {
    await new Promise((r) => setTimeout(r, 1200));
    result = await attempt();
  }

  if (result.retry) {
    return { ok: false, status: 0, error: networkErrMsg };
  }
  if (!result.ok) {
    return {
      ok: false,
      status: result.status,
      code: result.code,
      error: result.error,
    };
  }
  return { ok: true, status: result.status, data: result.data };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [googleProfileOverrides, setGoogleProfileOverrides] = useState<{
    displayName: string;
    photoURL: string | null;
    createdAt: string | null;
  } | null>(null);
  const [googleExtendedProfile, setGoogleExtendedProfile] =
    useState<ExtendedProfilePayload | null>(null);
  const [passwordUser, setPasswordUser] = useState<AppUser | null>(null);
  const [serverToken, setServerToken] = useState<string | null>(null);
  const [initialPasswordSnapshot, setInitialPasswordSnapshot] =
    useState<InitialUserSnapshot | null>(null);
  const [googleLinkedPassword, setGoogleLinkedPassword] = useState(false);
  const [googleMirrorSnapshot, setGoogleMirrorSnapshot] =
    useState<InitialUserSnapshot | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorMeta, setAuthErrorMeta] = useState<AuthErrorMeta | null>(null);
  const [preferredLevel, setPreferredLevel] = useState<HSKLevel | null>(null);
  const [firebaseEmailPasswordEnabled, setFirebaseEmailPasswordEnabled] =
    useState<boolean | null>(null);
  const [firebaseProjectId, setFirebaseProjectId] = useState<string>("");
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const fetchProviderCapabilities = useCallback(
    async (forceFresh = false): Promise<boolean | null> => {
      try {
        const res = await fetch(
          `/api/auth/provider-capabilities${forceFresh ? "?fresh=1" : ""}`
        );
        if (!res.ok) return firebaseEmailPasswordEnabled;
        const data = (await res.json().catch(() => null)) as {
          firebaseEmailPasswordEnabled?: boolean | null;
          projectId?: string;
        } | null;
        if (data) {
          if (typeof data.firebaseEmailPasswordEnabled === "boolean" || data.firebaseEmailPasswordEnabled === null) {
            setFirebaseEmailPasswordEnabled(data.firebaseEmailPasswordEnabled ?? null);
          }
          if (typeof data.projectId === "string" && data.projectId) {
            setFirebaseProjectId(data.projectId);
          }
          return data.firebaseEmailPasswordEnabled ?? null;
        }
      } catch {
        // ignore network errors
      }
      return firebaseEmailPasswordEnabled;
    },
    [firebaseEmailPasswordEnabled]
  );

  useEffect(() => {
    void fetchProviderCapabilities(false);
  }, []);

  const passwordUserRef = useRef<AppUser | null>(null);
  passwordUserRef.current = passwordUser;
  const authSeqRef = useRef(0);
  const isSigningOutRef = useRef(false);
  const sessionRestoreAttemptedRef = useRef(false);
  const mirrorRefreshInFlightRef = useRef(false);
  const activeSyncKeyRef = useRef<{
    activeVaultKey?: string;
    wrappedSyncKey?: string;
  } | null>(null);
  const pendingFirebaseMetaRef = useRef<{
    displayName?: string;
    contactEmail?: string;
    phone?: string;
  } | null>(null);

  const applyGoogleMirrorOutcome = useCallback(
    (params: {
      fbUser: FirebaseUser;
      idToken: string;
      mirror: {
        hasLinkedPassword: boolean;
        user?: ServerUserPayload;
        vault?: PortableVaultRecord;
        migratedFromUid?: string;
      } | null;
      baseDisplayName: string;
      basePhotoURL: string | null;
      baseExtendedProfile: ExtendedProfilePayload | null;
      basePreferredLevel: HSKLevel;
      cloudSnap?: CloudPrivateVaultSnapshot | null;
    }) => {
      const {
        fbUser,
        idToken,
        mirror,
        baseDisplayName,
        basePhotoURL,
        baseExtendedProfile,
        basePreferredLevel,
        cloudSnap,
      } = params;

      if (!mirror?.hasLinkedPassword || !mirror.vault) {
        activeSyncKeyRef.current = null;
        setGoogleLinkedPassword(
          Boolean(fbUser.providerData?.some((p) => p.providerId === "password"))
        );
        setGoogleMirrorSnapshot(null);
        return;
      }

      if (mirror.migratedFromUid && mirror.migratedFromUid !== fbUser.uid) {
        migrateLocalScopedDataBetweenUids(mirror.migratedFromUid, fbUser.uid);
      }
      if (mirror.user?.email) {
        void removeVaultAccountsByEmail(mirror.user.email, fbUser.uid).catch(() => null);
      }

      setGoogleLinkedPassword(true);
      const savedVault = saveVaultAccount(mirror.vault);
      restoreScopedWritingBoardsIfEmpty(fbUser.uid, savedVault.writingBoards);

      if (cloudSnap?.activeVaultKey || cloudSnap?.wrappedSyncKey) {
        activeSyncKeyRef.current = {
          activeVaultKey: cloudSnap.activeVaultKey,
          wrappedSyncKey: cloudSnap.wrappedSyncKey,
        };
      }

      const verifiedEmail = fbUser.email?.trim() || savedVault.email || "";
      if (verifiedEmail) {
        void (async () => {
          const pendingEnv = await getPendingCloudEnvelope(verifiedEmail).catch(() => null);
          const cloudPwTime = cloudSnap?.vault?.passwordUpdatedAt || "";
          const vaultPwTime = savedVault.passwordUpdatedAt || "";
          const shouldPublishPending = Boolean(
            pendingEnv &&
              (!cloudSnap?.activeVaultKey ||
                (pendingEnv.updatedAt &&
                  (!cloudPwTime || pendingEnv.updatedAt >= cloudPwTime)))
          );

          if (pendingEnv && shouldPublishPending) {
            const reencrypted = await reencryptVaultWithDek(
              pendingEnv.vaultKey,
              pendingEnv.dekBase64,
              savedVault
            ).catch(() => null);
            if (cloudSnap?.activeVaultKey && cloudSnap.activeVaultKey !== pendingEnv.vaultKey) {
              await deletePasswordVaultLink(fbUser.uid, cloudSnap.activeVaultKey);
            }
            const linkSaved = await savePasswordVaultLink({
              vaultKey: pendingEnv.vaultKey,
              ownerUid: fbUser.uid,
              cipherVersion: 2,
              encSalt: pendingEnv.encSalt,
              wrapIv: pendingEnv.wrapIv,
              wrappedDek: pendingEnv.wrappedDek,
              dataIv: reencrypted?.dataIv || pendingEnv.dataIv,
              ciphertext: reencrypted?.ciphertext || pendingEnv.ciphertext,
            });
            await saveUserPrivateVault(fbUser.uid, savedVault, {
              activeVaultKey: pendingEnv.vaultKey,
              wrappedSyncKey: pendingEnv.dekBase64,
            });
            activeSyncKeyRef.current = {
              activeVaultKey: pendingEnv.vaultKey,
              wrappedSyncKey: pendingEnv.dekBase64,
            };
            if (linkSaved) {
              await clearPendingCloudEnvelope(verifiedEmail);
            }
          } else {
            if (pendingEnv && cloudPwTime && vaultPwTime >= cloudPwTime) {
              await clearPendingCloudEnvelope(verifiedEmail);
            }
            const activeKey =
              activeSyncKeyRef.current?.activeVaultKey || cloudSnap?.activeVaultKey;
            const syncDek =
              activeSyncKeyRef.current?.wrappedSyncKey || cloudSnap?.wrappedSyncKey;
            await saveUserPrivateVault(
              fbUser.uid,
              savedVault,
              activeKey && syncDek
                ? { activeVaultKey: activeKey, wrappedSyncKey: syncDek }
                : undefined
            );
            if (activeKey && syncDek) {
              const updatedCipher = await reencryptVaultWithDek(
                activeKey,
                syncDek,
                savedVault
              ).catch(() => null);
              if (updatedCipher) {
                await updatePasswordVaultLinkCiphertext(fbUser.uid, updatedCipher);
              }
            }
          }
        })().catch(() => null);
      } else {
        void saveUserPrivateVault(fbUser.uid, savedVault).catch(() => null);
      }

      const serverName = mirror.user?.displayName?.trim() || "";
      const serverPhoto = mirror.user?.photoURL?.trim() || null;
      const shouldApplyServerProfile = Boolean(
        mirror.migratedFromUid ||
          (serverName && serverName !== baseDisplayName) ||
          (serverPhoto && serverPhoto !== basePhotoURL)
      );

      if (shouldApplyServerProfile && (serverName || serverPhoto)) {
        setGoogleProfileOverrides((prev) => ({
          displayName: serverName || prev?.displayName || baseDisplayName,
          photoURL: serverPhoto || prev?.photoURL || basePhotoURL,
          createdAt: prev?.createdAt || null,
        }));
        void updateUserProfileDoc(fbUser.uid, {
          ...(serverName ? { displayName: serverName } : {}),
          ...(serverPhoto ? { photoURL: serverPhoto } : {}),
        }).catch(() => null);
      }

      const serverPhone = mirror.user?.phone?.trim() || "";
      const serverBirthDate = mirror.user?.birthDate?.trim() || "";
      const serverAddress = mirror.user?.address?.trim() || "";
      const serverEmail = mirror.user?.email?.trim() || fbUser.email || "";

      const nextPhone = serverPhone || baseExtendedProfile?.phone || "";
      const nextBirth = serverBirthDate || baseExtendedProfile?.birthDate || "";
      const nextAddress = serverAddress || baseExtendedProfile?.address || "";
      const nextContactEmail =
        baseExtendedProfile?.contactEmail || serverEmail || "";

      const extChanged =
        nextPhone !== (baseExtendedProfile?.phone || "") ||
        nextBirth !== (baseExtendedProfile?.birthDate || "") ||
        nextAddress !== (baseExtendedProfile?.address || "") ||
        nextContactEmail !== (baseExtendedProfile?.contactEmail || "");

      if (extChanged) {
        const mergedExt: ExtendedProfilePayload = {
          ...(baseExtendedProfile || {}),
          contactEmail: nextContactEmail,
          phone: nextPhone,
          birthDate: nextBirth,
          address: nextAddress,
        };
        setGoogleExtendedProfile(mergedExt);
        void saveExtendedUserProfile(idToken, {
          contactEmail: nextContactEmail,
          phone: nextPhone,
          birthDate: nextBirth,
          address: nextAddress,
        }).catch(() => null);
        if (nextPhone) {
          void syncPhoneRegistryInFirestore(
            fbUser.uid,
            nextPhone,
            "google",
            baseExtendedProfile?.phone || ""
          ).catch(() => null);
        }
      }

      const lvl = Number(mirror.vault.preferredLevel || mirror.user?.preferredLevel || 1);
      const safeServerLevel = (lvl >= 1 && lvl <= 9 ? lvl : 1) as HSKLevel;
      if (safeServerLevel > basePreferredLevel) {
        setPreferredLevel(safeServerLevel);
        void updatePreferredLevel(fbUser.uid, safeServerLevel).catch(() => null);
      }

      setGoogleMirrorSnapshot({
        preferredLevel: safeServerLevel,
        progress: sanitizeLearningProgress(mirror.vault.progress || {}),
        customWords: Array.isArray(mirror.vault.customWords)
          ? mirror.vault.customWords
          : [],
      });
    },
    []
  );

  useEffect(() => {
    void testConnection();
    let mounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (nextFbUser) => {
      const seq = ++authSeqRef.current;
      if (!mounted) return;
      if (nextFbUser) {
        writeStoredServerToken(null);
        passwordUserRef.current = null;
        activeSyncKeyRef.current = null;
        setFatalError(null);
        setPasswordUser(null);
        setServerToken(null);
        setInitialPasswordSnapshot(null);
        setActiveStorageUser(nextFbUser.uid);
        setFirebaseUser(nextFbUser);
        setAuthReady(true);
        setProfileReady(false);

        const pendingMeta = pendingFirebaseMetaRef.current;
        try {
          if (!auth.currentUser) {
            await auth.authStateReady().catch(() => undefined);
          }
          if (
            !mounted ||
            seq !== authSeqRef.current ||
            isSigningOutRef.current ||
            auth.currentUser?.uid !== nextFbUser.uid
          ) {
            return;
          }
          let boot;
          try {
            boot = await ensureUserDocuments(
              nextFbUser,
              pendingMeta?.displayName
                ? { displayNameOverride: pendingMeta.displayName }
                : undefined
            );
          } catch (firstErr) {
            if (
              isAuthSessionChangedError(firstErr) ||
              !mounted ||
              seq !== authSeqRef.current ||
              isSigningOutRef.current ||
              auth.currentUser?.uid !== nextFbUser.uid
            ) {
              return;
            }
            await nextFbUser.getIdToken(true).catch(() => null);
            await new Promise((resolve) => setTimeout(resolve, 350));
            if (
              !mounted ||
              seq !== authSeqRef.current ||
              isSigningOutRef.current ||
              auth.currentUser?.uid !== nextFbUser.uid
            ) {
              return;
            }
            try {
              boot = await ensureUserDocuments(
                nextFbUser,
                pendingMeta?.displayName
                  ? { displayNameOverride: pendingMeta.displayName }
                  : undefined
              );
            } catch (retryErr) {
              if (
                isAuthSessionChangedError(retryErr) ||
                !mounted ||
                seq !== authSeqRef.current ||
                isSigningOutRef.current ||
                auth.currentUser?.uid !== nextFbUser.uid
              ) {
                return;
              }
              throw firstErr;
            }
          }
          if (!mounted || seq !== authSeqRef.current) return;

          const isFbGoogle = Boolean(
            nextFbUser.providerData?.some((p) => p.providerId === "google.com")
          );

          if (pendingMeta && (pendingMeta.contactEmail || pendingMeta.phone)) {
            void nextFbUser
              .getIdToken()
              .then((idToken) =>
                saveExtendedUserProfile(idToken, {
                  contactEmail: pendingMeta.contactEmail,
                  phone: pendingMeta.phone,
                })
              )
              .then((savedExt) => {
                if (mounted && seq === authSeqRef.current) {
                  setGoogleExtendedProfile(savedExt);
                }
                if (savedExt?.phone) {
                  void syncPhoneRegistryInFirestore(
                    nextFbUser.uid,
                    savedExt.phone,
                    isFbGoogle ? "google" : "password"
                  );
                }
              })
              .catch(() => null);
          }

          if (pendingFirebaseMetaRef.current === pendingMeta) {
            pendingFirebaseMetaRef.current = null;
          }

          setPreferredLevel(boot.preferredLevel);
          setGoogleProfileOverrides({
            displayName: boot.displayName,
            photoURL: boot.photoURL,
            createdAt: boot.createdAt,
          });

          if (!pendingMeta) {
            try {
              const idToken = await nextFbUser.getIdToken();
              const [deviceSecret, cloudSnap, localMatchingVault, ext] =
                await Promise.all([
                  getDeviceSecretAsync().catch(() => undefined),
                  fetchUserPrivateVault(nextFbUser.uid).catch(() => null),
                  nextFbUser.email &&
                  !nextFbUser.email.toLowerCase().endsWith(SYNTHETIC_PHONE_EMAIL_DOMAIN)
                    ? findVaultAccountByIdentifierAsync(nextFbUser.email).catch(
                        () => null
                      )
                    : Promise.resolve(null),
                  fetchExtendedUserProfile(idToken)
                    .then(async (fetchedExt) => {
                      if (
                        nextFbUser.email &&
                        !nextFbUser.email
                          .toLowerCase()
                          .endsWith(SYNTHETIC_PHONE_EMAIL_DOMAIN) &&
                        !fetchedExt?.contactEmail
                      ) {
                        return saveExtendedUserProfile(idToken, {
                          contactEmail: nextFbUser.email,
                        }).catch(() => fetchedExt);
                      }
                      return fetchedExt;
                    })
                    .catch(() => null),
                ]);
              if (!mounted || seq !== authSeqRef.current) return;

              const mirror = await syncGoogleMirrorApi(idToken, {
                displayName: boot.displayName,
                photoURL: boot.photoURL || undefined,
                phone: ext?.phone || undefined,
                birthDate: ext?.birthDate || undefined,
                address: ext?.address || undefined,
                preferredLevel: boot.preferredLevel ?? undefined,
                writingBoards: readScopedWritingBoards(nextFbUser.uid),
                deviceSecret,
                cloudVault: cloudSnap?.vault ?? null,
                localMatchingVault: localMatchingVault ?? null,
              }).catch((): {
                hasLinkedPassword: boolean;
                user?: ServerUserPayload;
                vault?: PortableVaultRecord;
                migratedFromUid?: string;
              } => ({ hasLinkedPassword: false }));

              if (!mounted || seq !== authSeqRef.current) return;
              if (ext) {
                setGoogleExtendedProfile(ext);
              }
              if (ext?.phone) {
                void syncPhoneRegistryInFirestore(
                  nextFbUser.uid,
                  ext.phone,
                  isFbGoogle ? "google" : "password"
                );
              }
              applyGoogleMirrorOutcome({
                fbUser: nextFbUser,
                idToken,
                mirror,
                baseDisplayName: boot.displayName,
                basePhotoURL: boot.photoURL,
                baseExtendedProfile: ext,
                basePreferredLevel: boot.preferredLevel ?? 1,
                cloudSnap,
              });
            } catch {
              // Non-fatal fallback: mount profile cleanly
            }
          }

          if (mounted && seq === authSeqRef.current) {
            setProfileReady(true);
          }
        } catch (err) {
          if (
            isAuthSessionChangedError(err) ||
            !mounted ||
            seq !== authSeqRef.current ||
            isSigningOutRef.current ||
            auth.currentUser?.uid !== nextFbUser.uid
          ) {
            return;
          }
          if (isFatalFirestoreBootstrapError(err)) {
            setFatalError(err instanceof Error ? err : new Error(String(err)));
          } else {
              // Non-permission offline/network hiccup: allow workspace to mount with local fallback
              const fallbackName =
                pendingMeta?.displayName?.trim() ||
                nextFbUser.displayName?.trim() ||
                (!nextFbUser.email?.toLowerCase().endsWith(SYNTHETIC_PHONE_EMAIL_DOMAIN)
                  ? nextFbUser.email?.split("@")[0]?.trim()
                  : "") ||
                "Học viên HSK";
              setPreferredLevel(1);
              setGoogleProfileOverrides({
                displayName: fallbackName,
                photoURL: nextFbUser.photoURL || null,
                createdAt: null,
              });
              setProfileReady(true);
            }
          }
      } else {
        setFirebaseUser(null);
        setGoogleProfileOverrides(null);
        setGoogleExtendedProfile(null);

        if (isSigningOutRef.current) {
          if (mounted) {
            setAuthReady(true);
            setProfileReady(false);
          }
          return;
        }

        const storedToken = readStoredServerToken();
        if (!passwordUserRef.current && !sessionRestoreAttemptedRef.current) {
          sessionRestoreAttemptedRef.current = true;
          const applyServerUserBoot = (
            tokenToUse: string,
            userPayload: ServerUserPayload,
            vaultPayload?: PortableVaultRecord | null
          ) => {
            if (!mounted || seq !== authSeqRef.current) return false;
            if (vaultPayload) {
              saveVaultAccount(vaultPayload);
              restoreScopedWritingBoardsIfEmpty(
                userPayload.uid,
                vaultPayload.writingBoards
              );
            }
            const lvl = Number(userPayload.preferredLevel || 1);
            const resolvedLevel = (lvl >= 1 && lvl <= 9 ? lvl : 1) as HSKLevel;
            const localScoped = readLocalScopedSnapshotForUid(userPayload.uid);
            const mergedProgress = mergeLearningProgress(
              sanitizeLearningProgress(userPayload.progress || {}),
              localScoped.progress
            );
            const mergedCustomWords = mergeVocabWords(
              Array.isArray(userPayload.customWords) ? userPayload.customWords : [],
              localScoped.customWords
            );

            const mapped: AppUser = {
              uid: userPayload.uid,
              displayName: userPayload.displayName,
              email: userPayload.email || "",
              phone: userPayload.phone || "",
              birthDate: userPayload.birthDate || "",
              address: userPayload.address || "",
              photoURL: userPayload.photoURL || null,
              provider: "password",
              hasCloudSync: false,
              isQuickGuest: Boolean(userPayload.isQuickGuest),
              hasLinkedPassword: Boolean(userPayload.hasLinkedPassword),
              isGoogleLinkedAccount: Boolean(userPayload.isGoogleLinked),
              hasRecoveryCode: Boolean(userPayload.hasRecoveryCode),
              recoveryUpdatedAt: userPayload.recoveryUpdatedAt || null,
              createdAt: userPayload.createdAt || null,
            };
            writeStoredServerToken(tokenToUse);
            setLastActiveUid(userPayload.uid);
            passwordUserRef.current = mapped;
            setActiveStorageUser(userPayload.uid);
            setServerToken(tokenToUse);
            setInitialPasswordSnapshot({
              preferredLevel: resolvedLevel,
              progress: mergedProgress,
              customWords: mergedCustomWords,
            });
            setPreferredLevel(resolvedLevel);
            setPasswordUser(mapped);
            setProfileReady(true);
            setAuthReady(true);
            return true;
          };

          const candidateUid =
            (await getLastActiveUidAsync()) ||
            extractUidFromStoredToken(storedToken);

          let sessionHttpStatus = 0;
          if (storedToken) {
            try {
              const res = await fetch("/api/auth/session", {
                headers: { Authorization: `Bearer ${storedToken}` },
              });
              sessionHttpStatus = res.status;
              if (!mounted || seq !== authSeqRef.current) return;
              if (res.ok) {
                const data = (await res.json().catch(() => null)) as {
                  token?: string;
                  user?: ServerUserPayload;
                  vault?: PortableVaultRecord | null;
                } | null;
                if (data?.user) {
                  applyServerUserBoot(
                    data.token || storedToken,
                    data.user,
                    data.vault
                  );
                  return;
                }
              }
            } catch {
              sessionHttpStatus = 0;
            }
          }

          // If session expired/rotated or server restarted (401/404) OR storedToken was missing,
          // try cryptographic restore using deviceSecret + durable localStorage/IndexedDB vault
          if (candidateUid && (sessionHttpStatus === 0 || sessionHttpStatus === 401 || sessionHttpStatus === 404)) {
            const [vault, deviceSecret] = await Promise.all([
              getVaultAccountByUidAsync(candidateUid),
              getDeviceSecretAsync(),
            ]);
            if (!mounted || seq !== authSeqRef.current) return;
            const localScoped = readLocalScopedSnapshotForUid(candidateUid);

            if (vault && deviceSecret) {
              try {
                const restoreRes = await fetch("/api/auth/restore-session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    uid: candidateUid,
                    deviceSecret,
                    vault,
                    ...(localScoped.progress ? { localProgress: localScoped.progress } : {}),
                    ...(localScoped.customWords.length > 0
                      ? { localCustomWords: localScoped.customWords }
                      : {}),
                  }),
                });
                if (!mounted || seq !== authSeqRef.current) return;
                if (restoreRes.ok) {
                  const data = (await restoreRes.json().catch(() => null)) as {
                    token?: string;
                    user?: ServerUserPayload;
                    vault?: PortableVaultRecord | null;
                  } | null;
                  if (data?.token && data.user) {
                    applyServerUserBoot(data.token, data.user, data.vault);
                    return;
                  }
                } else if (restoreRes.status >= 500 && storedToken) {
                  // Server temporarily unavailable: keep user signed in offline with vault
                  applyServerUserBoot(
                    storedToken,
                    {
                      uid: vault.uid,
                      displayName: vault.displayName,
                      email: vault.email,
                      phone: vault.phone,
                      birthDate: vault.birthDate,
                      address: vault.address,
                      photoURL: vault.photoURL,
                      isQuickGuest: vault.isQuickGuest,
                      hasRecoveryCode: Boolean(vault.recoverySalt && vault.recoveryHash),
                      recoveryUpdatedAt: vault.recoveryUpdatedAt || null,
                      createdAt: vault.createdAt,
                      preferredLevel: vault.preferredLevel,
                      progress: vault.progress,
                      customWords: vault.customWords,
                    },
                    vault
                  );
                  return;
                } else if (restoreRes.status === 401 || restoreRes.status === 404) {
                  writeStoredServerToken(null);
                }
              } catch {
                // Network offline: mount offline session from local vault rather than kicking user out
                if (storedToken) {
                  applyServerUserBoot(
                    storedToken,
                    {
                      uid: vault.uid,
                      displayName: vault.displayName,
                      email: vault.email,
                      phone: vault.phone,
                      birthDate: vault.birthDate,
                      address: vault.address,
                      photoURL: vault.photoURL,
                      isQuickGuest: vault.isQuickGuest,
                      hasRecoveryCode: Boolean(vault.recoverySalt && vault.recoveryHash),
                      recoveryUpdatedAt: vault.recoveryUpdatedAt || null,
                      createdAt: vault.createdAt,
                      preferredLevel: vault.preferredLevel,
                      progress: vault.progress,
                      customWords: vault.customWords,
                    },
                    vault
                  );
                  return;
                }
              }
            } else if (sessionHttpStatus === 401 || sessionHttpStatus === 404) {
              writeStoredServerToken(null);
            }
          } else if (sessionHttpStatus === 401 || sessionHttpStatus === 404) {
            writeStoredServerToken(null);
          }
        }

        if (mounted) {
          setAuthReady(true);
          setProfileReady((prev) => (passwordUserRef.current ? prev : false));
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  if (fatalError) {
    throw fatalError;
  }

  const isFirebaseGoogleUser = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === "google.com")
  );
  const isFirebaseSyntheticPhone = Boolean(
    firebaseUser?.email?.toLowerCase().endsWith(SYNTHETIC_PHONE_EMAIL_DOMAIN)
  );
  const derivedPhoneFromSyntheticEmail = isFirebaseSyntheticPhone
    ? `+${firebaseUser!.email!.split("@")[0].replace(/^phone\./i, "")}`
    : "";

  const activeUser: AppUser | null = firebaseUser
    ? {
        uid: firebaseUser.uid,
        displayName:
          googleProfileOverrides?.displayName ||
          firebaseUser.displayName?.trim() ||
          (!isFirebaseSyntheticPhone ? firebaseUser.email?.split("@")[0] : "") ||
          "Học viên HSK",
        email:
          googleExtendedProfile?.contactEmail ||
          (!isFirebaseSyntheticPhone ? firebaseUser.email || "" : ""),
        phone:
          googleExtendedProfile?.phone || derivedPhoneFromSyntheticEmail || "",
        birthDate: googleExtendedProfile?.birthDate || "",
        address: googleExtendedProfile?.address || "",
        photoURL:
          googleProfileOverrides !== null
            ? googleProfileOverrides.photoURL
            : firebaseUser.photoURL,
        provider: isFirebaseGoogleUser ? "google" : "password",
        hasCloudSync: true,
        hasLinkedPassword:
          googleLinkedPassword ||
          Boolean(firebaseUser.providerData?.some((p) => p.providerId === "password")),
        isGoogleLinkedAccount: isFirebaseGoogleUser,
        hasRecoveryCode: false,
        createdAt: googleProfileOverrides?.createdAt || null,
      }
    : passwordUser;

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorMeta(null);
  }, []);

  const mapServerUser = (u: ServerUserPayload): AppUser => ({
    uid: u.uid,
    displayName: u.displayName,
    email: u.email || "",
    phone: u.phone || "",
    birthDate: u.birthDate || "",
    address: u.address || "",
    photoURL: u.photoURL || null,
    provider: "password",
    hasCloudSync: false,
    isQuickGuest: Boolean(u.isQuickGuest),
    hasLinkedPassword: Boolean(u.hasLinkedPassword),
    isGoogleLinkedAccount: Boolean(u.isGoogleLinked),
    hasRecoveryCode: Boolean(u.hasRecoveryCode),
    recoveryUpdatedAt: u.recoveryUpdatedAt || null,
    createdAt: u.createdAt || null,
  });

  const resetLocalSessionBeforeSwitch = useCallback(async () => {
    setFatalError(null);
    writeStoredServerToken(null);
    setLastActiveUid(null);
    passwordUserRef.current = null;
    pendingFirebaseMetaRef.current = null;
    setPasswordUser(null);
    setServerToken(null);
    setInitialPasswordSnapshot(null);
    if (auth.currentUser) {
      authSeqRef.current += 1;
      isSigningOutRef.current = true;
      try {
        await signOut(auth);
      } finally {
        isSigningOutRef.current = false;
      }
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorMeta(null);
    setFatalError(null);
    try {
      writeStoredServerToken(null);
      setLastActiveUid(null);
      passwordUserRef.current = null;
      setPasswordUser(null);
      setServerToken(null);
      setInitialPasswordSnapshot(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapGoogleAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const activatePasswordSession = useCallback(
    async (
      token: string,
      userPayload: ServerUserPayload,
      vaultPayload?: PortableVaultRecord | null
    ) => {
      setFatalError(null);
      if (auth.currentUser) {
        authSeqRef.current += 1;
        isSigningOutRef.current = true;
        try {
          await signOut(auth);
        } finally {
          isSigningOutRef.current = false;
        }
      }

      if (userPayload.email) {
        const removedOld = await removeVaultAccountsByEmail(
          userPayload.email,
          userPayload.uid
        ).catch(() => null);
        if (removedOld && removedOld.uid !== userPayload.uid) {
          migrateLocalScopedDataBetweenUids(removedOld.uid, userPayload.uid);
        }
      }

      if (vaultPayload) {
        saveVaultAccount(vaultPayload);
        restoreScopedWritingBoardsIfEmpty(
          userPayload.uid,
          vaultPayload.writingBoards
        );
      }

      const localScoped = readLocalScopedSnapshotForUid(userPayload.uid);
      const mergedProgress = mergeLearningProgress(
        sanitizeLearningProgress(userPayload.progress || {}),
        localScoped.progress
      );
      const mergedCustomWords = mergeVocabWords(
        Array.isArray(userPayload.customWords) ? userPayload.customWords : [],
        localScoped.customWords
      );

      const lvl = Number(userPayload.preferredLevel || 1);
      const resolvedLevel = (lvl >= 1 && lvl <= 9 ? lvl : 1) as HSKLevel;
      const mapped = mapServerUser(userPayload);
      writeStoredServerToken(token);
      setLastActiveUid(userPayload.uid);
      passwordUserRef.current = mapped;
      setActiveStorageUser(userPayload.uid);
      setServerToken(token);
      setInitialPasswordSnapshot({
        preferredLevel: resolvedLevel,
        progress: mergedProgress,
        customWords: mergedCustomWords,
      });
      setPreferredLevel(resolvedLevel);
      setPasswordUser(mapped);
      setProfileReady(true);
      setAuthReady(true);

      void syncLearnerToAdminDirectory({
        uid: userPayload.uid,
        displayName: userPayload.displayName || mapped.displayName,
        email: userPayload.email || undefined,
        phone: userPayload.phone || undefined,
        photoURL: userPayload.photoURL || undefined,
        authSource: userPayload.isQuickGuest
          ? "guest"
          : userPayload.isGoogleLinked
            ? "google"
            : "password",
        isQuickGuest: Boolean(userPayload.isQuickGuest),
        isGoogleLinked: Boolean(userPayload.isGoogleLinked),
        hasLocalPassword: Boolean(userPayload.hasLinkedPassword || !userPayload.isGoogleLinked),
        preferredLevel: resolvedLevel,
        progress: mergedProgress,
        customWordsCount: mergedCustomWords.length,
        createdAt: userPayload.createdAt || undefined,
        isOnline: true,
        force: true,
      });

      // Push any extra local device progress back to server if present
      if (
        localScoped.progress &&
        JSON.stringify(mergedProgress) !==
          JSON.stringify(sanitizeLearningProgress(userPayload.progress || {}))
      ) {
        void fetch("/api/user/progress", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ progress: mergedProgress }),
        }).catch(() => null);
      }
    },
    []
  );

  const quickJoinWorkspace = useCallback(
    async (displayName?: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setFatalError(null);
      try {
        const deviceSecret = await getDeviceSecretAsync();
        const quota = await checkDeviceRegistrationLimitClient(deviceSecret);
        if (!quota.allowed) {
          setAuthError(
            "Thiết bị này đã tạo tối đa 3 tài khoản trong vòng 30 ngày. Vui lòng đăng nhập tài khoản đã có hoặc thử lại sau."
          );
          return false;
        }
        const result = await postAuthJson<{
          error?: string;
          token?: string;
          user?: ServerUserPayload;
          vault?: PortableVaultRecord | null;
        }>(
          "/api/auth/quick-join",
          { displayName: displayName || "", deviceSecret },
          "Không thể kết nối máy chủ để vào học nhanh. Vui lòng thử lại.",
          "Không thể tạo phiên học nhanh lúc này."
        );
        if (!result.ok || !result.data.token || !result.data.user) {
          setAuthError(
            !result.ok ? result.error : "Không thể tạo phiên học nhanh lúc này."
          );
          return false;
        }
        await recordDeviceRegistrationClient(deviceSecret);
        await activatePasswordSession(
          result.data.token,
          result.data.user,
          result.data.vault
        );
        return true;
      } finally {
        setAuthBusy(false);
      }
    },
    [activatePasswordSession]
  );

  const registerWithContact = useCallback(
    async (params: {
      displayName: string;
      channel: ContactChannel;
      contact: string;
      password: string;
      recoveryCode: string;
    }): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorMeta(null);
      setFatalError(null);
      try {
        const cleanName = params.displayName.trim().slice(0, 120);
        if (!cleanName) {
          setAuthError("Vui lòng nhập họ và tên hiển thị.");
          return false;
        }
        const candidate = contactToFirebaseCandidate(params.channel, params.contact);
        if (!candidate.valid) {
          setAuthError(candidate.error);
          return false;
        }
        if (params.password.length < 6 || params.password.length > 128) {
          setAuthError("Mật khẩu phải có độ dài từ 6 đến 128 ký tự.");
          return false;
        }

        const existingVault = await findVaultAccountByChannelAsync(
          params.channel,
          candidate.normalizedContact
        );
        if (existingVault) {
          const ownerHint = existingVault.displayName
            ? ` (tài khoản "${existingVault.displayName}")`
            : "";
          setAuthError(
            params.channel === "email"
              ? `Email / Gmail này đã được đăng ký${ownerHint}. Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.`
              : `Số điện thoại này đã được đăng ký${ownerHint}. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập.`
          );
          return false;
        }

        if (params.channel === "email") {
          const [fsCheck, serverCheck] = await Promise.all([
            checkEmailRegisteredInFirestore(candidate.normalizedContact).catch(() => ({
              exists: false,
            })),
            postAuthJson<{ available?: boolean; error?: string }>(
              "/api/auth/check-email",
              { email: candidate.normalizedContact },
              "",
              ""
            ).catch(() => null),
          ]);

          if (fsCheck.exists) {
            setAuthError(
              "Email / Gmail này đã được đăng ký tài khoản (hoặc đăng nhập bằng Google). Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập."
            );
            return false;
          }
          if (serverCheck && serverCheck.ok && serverCheck.data.available === false) {
            setAuthError(
              serverCheck.data.error ||
                "Email / Gmail này đã được đăng ký tài khoản. Mỗi email chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập."
            );
            return false;
          }
        } else {
          const [fsCheck, serverCheck] = await Promise.all([
            checkPhoneRegisteredInFirestore(candidate.normalizedContact).catch(() => ({
              exists: false,
            })),
            postAuthJson<{ available?: boolean; error?: string }>(
              "/api/auth/check-phone",
              { phone: candidate.normalizedContact },
              "",
              ""
            ).catch(() => null),
          ]);

          if (fsCheck.exists) {
            setAuthError(
              "Số điện thoại này đã được đăng ký tài khoản. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập."
            );
            return false;
          }
          if (serverCheck && serverCheck.ok && serverCheck.data.available === false) {
            setAuthError(
              serverCheck.data.error ||
                "Số điện thoại này đã được đăng ký tài khoản. Mỗi số điện thoại chỉ đăng ký được 1 tài khoản — vui lòng chuyển sang tab Đăng nhập."
            );
            return false;
          }
        }

        const deviceSecret = await getDeviceSecretAsync();
        const quota = await checkDeviceRegistrationLimitClient(deviceSecret);
        if (!quota.allowed) {
          setAuthError(
            "Thiết bị này đã tạo tối đa 3 tài khoản trong vòng 30 ngày. Vui lòng đăng nhập tài khoản đã có hoặc thử lại sau."
          );
          return false;
        }

        await resetLocalSessionBeforeSwitch();

        const shouldTryFirebase = firebaseEmailPasswordEnabled !== false;
        if (shouldTryFirebase) {
          pendingFirebaseMetaRef.current = {
            displayName: cleanName,
            contactEmail: params.channel === "email" ? candidate.normalizedContact : "",
            phone: params.channel === "phone" ? candidate.normalizedContact : "",
          };

          try {
            const cred = await createUserWithEmailAndPassword(
              auth,
              candidate.firebaseEmail,
              params.password
            );
            await fbUpdateProfile(cred.user, { displayName: cleanName }).catch(() => null);
            await recordDeviceRegistrationClient(deviceSecret);
            return true;
          } catch (fbErr) {
            pendingFirebaseMetaRef.current = null;
            if (isFirebaseEmailPasswordUnavailable(fbErr)) {
              setFirebaseEmailPasswordEnabled(false);
            } else {
              setAuthError(mapEmailPasswordAuthError(fbErr, "register"));
              return false;
            }
          }
        }

        const result = await postAuthJson<{
          error?: string;
          token?: string;
          user?: ServerUserPayload;
          vault?: PortableVaultRecord | null;
        }>(
          "/api/auth/register",
          { ...params, deviceSecret },
          "Không thể kết nối máy chủ để đăng ký tài khoản. Vui lòng thử lại.",
          "Không thể đăng ký tài khoản. Vui lòng kiểm tra lại thông tin."
        );
        if (!result.ok || !result.data.token || !result.data.user) {
          setAuthError(
            !result.ok
              ? result.error
              : "Không thể đăng ký tài khoản. Vui lòng kiểm tra lại thông tin."
          );
          return false;
        }
        await recordDeviceRegistrationClient(deviceSecret);
        if (params.channel === "email" && result.data.vault) {
          await savePendingCloudEnvelope(
            candidate.normalizedContact,
            result.data.vault,
            params.password
          ).catch(() => null);
        }
        await activatePasswordSession(
          result.data.token,
          result.data.user,
          result.data.vault
        );
        return true;
      } finally {
        setAuthBusy(false);
      }
    },
    [activatePasswordSession, firebaseEmailPasswordEnabled, resetLocalSessionBeforeSwitch]
  );

  const sendFirebasePasswordResetEmail = useCallback(
    async (
      emailRaw: string
    ): Promise<
      | { ok: true; message: string; cooldownSeconds: number }
      | { ok: false; error: string }
    > => {
      const candidate = contactToFirebaseCandidate("email", emailRaw);
      if (!candidate.valid) {
        return { ok: false, error: candidate.error };
      }

      const capEnabled = await fetchProviderCapabilities(true);
      if (capEnabled === false) {
        return {
          ok: false,
          error:
            "Firebase chưa bật phương thức đăng nhập Email/Mật khẩu (hiện chỉ bật Google), nên tài khoản đăng ký bằng Email trên ứng dụng không thể nhận thư đặt lại mật khẩu tự động từ Firebase. Vui lòng dùng mục Mã bảo mật khôi phục để đổi và xem mật khẩu mới ngay.",
        };
      }

      const normalizedEmail = candidate.normalizedContact;
      try {
        auth.languageCode = "vi";
        try {
          await sendPasswordResetEmail(auth, normalizedEmail, {
            url: `${window.location.origin}/`,
            handleCodeInApp: true,
          });
        } catch (actionErr) {
          const actionCode = getFirebaseErrorCode(actionErr);
          if (
            actionCode === "auth/unauthorized-continue-uri" ||
            actionCode === "auth/invalid-continue-uri" ||
            actionCode === "auth/missing-continue-uri"
          ) {
            await sendPasswordResetEmail(auth, normalizedEmail);
          } else {
            throw actionErr;
          }
        }
        return {
          ok: true,
          cooldownSeconds: 60,
          message: `Đã gửi email đặt lại mật khẩu tới ${normalizedEmail}. Lưu ý: chỉ bấm mở đường link trong email MỚI NHẤT ở dưới cùng hộp thư Gmail (nếu bấm gửi nhiều lần, các link cũ sẽ hết hạn ngay).`,
        };
      } catch (err) {
        const code = getFirebaseErrorCode(err);
        if (code === "auth/user-not-found") {
          return {
            ok: false,
            error:
              "Email này chưa có trên hệ thống đồng bộ đám mây Firebase. Nếu bạn đăng ký kèm Mã bảo mật, hãy nhấn Dùng mã bảo mật thay thế.",
          };
        }
        if (code === "auth/invalid-email") {
          return {
            ok: false,
            error: "Địa chỉ Email / Gmail không đúng định dạng.",
          };
        }
        if (code === "auth/too-many-requests") {
          return {
            ok: false,
            error: "Bạn thao tác quá nhanh. Vui lòng đợi ít phút rồi gửi lại.",
          };
        }
        if (code === "auth/network-request-failed") {
          return {
            ok: false,
            error: "Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.",
          };
        }
        return {
          ok: false,
          error:
            "Không thể gửi email khôi phục lúc này. Bạn có thể thử lại hoặc Dùng mã bảo mật thay thế.",
        };
      }
    },
    []
  );

  const verifyFirebaseResetCode = useCallback(
    async (
      oobCode: string
    ): Promise<{ ok: true; email: string } | { ok: false; error: string }> => {
      const cleanCode = oobCode.trim();
      if (!cleanCode) {
        return { ok: false, error: "Liên kết đặt lại mật khẩu không hợp lệ." };
      }
      try {
        const email = await verifyPasswordResetCode(auth, cleanCode);
        return { ok: true, email };
      } catch (err) {
        const code = getFirebaseErrorCode(err);
        if (code === "auth/expired-action-code" || code === "auth/invalid-action-code") {
          return {
            ok: false,
            error:
              "Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng (thường do bấm nhầm thư cũ trong chuỗi Gmail hoặc gửi yêu cầu mới). Vui lòng gửi lại 1 email mới và mở thư dưới cùng.",
          };
        }
        if (code === "auth/network-request-failed") {
          return {
            ok: false,
            error: "Lỗi kết nối mạng khi kiểm tra liên kết khôi phục. Vui lòng thử lại.",
          };
        }
        return {
          ok: false,
          error: "Không thể xác minh liên kết đặt lại mật khẩu này. Vui lòng yêu cầu gửi lại email mới.",
        };
      }
    },
    []
  );

  const confirmFirebasePasswordReset = useCallback(
    async (
      oobCode: string,
      newPassword: string,
      expectedEmail?: string
    ): Promise<{ ok: true; email: string } | { ok: false; error: string }> => {
      const cleanCode = oobCode.trim();
      if (!cleanCode) {
        return { ok: false, error: "Thiếu mã xác thực đặt lại mật khẩu." };
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        return { ok: false, error: "Mật khẩu mới phải có từ 6 đến 128 ký tự." };
      }

      setAuthBusy(true);
      setAuthError(null);
      setFatalError(null);
      try {
        const emailToUse =
          expectedEmail?.trim() || (await verifyPasswordResetCode(auth, cleanCode));
        await confirmPasswordReset(auth, cleanCode, newPassword);
        return { ok: true, email: emailToUse };
      } catch (err) {
        const code = getFirebaseErrorCode(err);
        if (code === "auth/expired-action-code" || code === "auth/invalid-action-code") {
          return {
            ok: false,
            error:
              "Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng. Vui lòng gửi lại 1 email mới.",
          };
        }
        if (code === "auth/weak-password") {
          return { ok: false, error: "Mật khẩu mới cần tối thiểu 6 ký tự." };
        }
        return {
          ok: false,
          error: "Không thể đặt lại mật khẩu lúc này. Vui lòng thử gửi lại email khôi phục.",
        };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const resetPasswordWithRecovery = useCallback(
    async (params: {
      channel: ContactChannel;
      contact: string;
      recoveryCode: string;
      newPassword: string;
    }): Promise<
      | { ok: true; token: string; user: ServerUserPayload; vault?: PortableVaultRecord | null }
      | { ok: false; error: string }
    > => {
      setAuthBusy(true);
      setAuthError(null);
      setFatalError(null);
      try {
        const deviceSecret = await getDeviceSecretAsync();
        let result = await postAuthJson<{
          error?: string;
          code?: string;
          token?: string;
          user?: ServerUserPayload;
          vault?: PortableVaultRecord | null;
        }>(
          "/api/auth/forgot-password/reset",
          { ...params, deviceSecret },
          "Không thể kết nối máy chủ để đặt lại mật khẩu. Vui lòng thử lại.",
          "Không thể đặt lại mật khẩu. Vui lòng kiểm tra lại mã bảo mật."
        );

        if (!result.ok && result.status === 404) {
          const localVault = await findVaultAccountByChannelAsync(
            params.channel,
            params.contact
          );
          if (localVault) {
            result = await postAuthJson<{
              error?: string;
              code?: string;
              token?: string;
              user?: ServerUserPayload;
              vault?: PortableVaultRecord | null;
            }>(
              "/api/auth/restore-and-reset",
              { ...params, deviceSecret, vault: localVault },
              "Không thể kết nối máy chủ để khôi phục tài khoản.",
              "Không thể đặt lại mật khẩu. Vui lòng kiểm tra lại mã bảo mật."
            );
          }
        }

        if (result.ok && result.data.token && result.data.user) {
          if (result.data.vault) {
            saveVaultAccount(result.data.vault);
            if (result.data.vault.email) {
              await savePendingCloudEnvelope(
                result.data.vault.email,
                result.data.vault,
                params.newPassword
              ).catch(() => null);
            }
          }
          return {
            ok: true,
            token: result.data.token,
            user: result.data.user,
            vault: result.data.vault,
          };
        }

        const errMsg = !result.ok
          ? result.error
          : "Không thể đặt lại mật khẩu. Vui lòng kiểm tra lại mã bảo mật.";
        setAuthError(errMsg);
        return { ok: false, error: errMsg };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const completeServerRecoverySession = useCallback(
    async (
      token: string,
      userPayload: ServerUserPayload,
      vault?: PortableVaultRecord | null
    ) => {
      setAuthBusy(true);
      try {
        await activatePasswordSession(token, userPayload, vault);
      } finally {
        setAuthBusy(false);
      }
    },
    [activatePasswordSession]
  );

  const restoreFromBackupFile = useCallback(
    async (
      rawBackupJson: string,
      password: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const parsedVault = parsePortableBackupBundle(rawBackupJson);
      if (!parsedVault) {
        return {
          ok: false,
          error: "Tệp sao lưu không hợp lệ hoặc bị hỏng định dạng.",
        };
      }
      if (!password.trim()) {
        return {
          ok: false,
          error: "Vui lòng nhập mật khẩu của tài khoản trong tệp sao lưu để xác minh.",
        };
      }

      setAuthBusy(true);
      setAuthError(null);
      setFatalError(null);
      try {
        const deviceSecret = await getDeviceSecretAsync();
        const identifier = parsedVault.email || parsedVault.phone || "";
        if (!identifier) {
          return {
            ok: false,
            error: "Bản sao lưu này thiếu Email/SĐT đăng nhập.",
          };
        }
        const res = await postAuthJson<{
          error?: string;
          token?: string;
          user?: ServerUserPayload;
          vault?: PortableVaultRecord | null;
        }>(
          "/api/auth/restore-and-login",
          { identifier, password, deviceSecret, vault: parsedVault },
          "Không thể kết nối máy chủ để khôi phục tệp sao lưu.",
          "Mật khẩu xác minh không khớp với tệp sao lưu."
        );
        if (!res.ok || !res.data.token || !res.data.user) {
          return {
            ok: false,
            error: !res.ok
              ? res.error
              : "Không thể khôi phục tài khoản từ tệp sao lưu.",
          };
        }
        await activatePasswordSession(
          res.data.token,
          res.data.user,
          res.data.vault || parsedVault
        );
        return { ok: true };
      } finally {
        setAuthBusy(false);
      }
    },
    [activatePasswordSession]
  );

  const signInWithEmail = useCallback(
    async (identifier: string, password: string) => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorMeta(null);
      setFatalError(null);
      try {
        await resetLocalSessionBeforeSwitch();

        const candidate = identifierToFirebaseCandidate(identifier);
        let fbLoginError: unknown = null;

        if (candidate && firebaseEmailPasswordEnabled !== false) {
          try {
            await signInWithEmailAndPassword(auth, candidate.firebaseEmail, password);
            return;
          } catch (err) {
            fbLoginError = err;
            if (isFirebaseEmailPasswordUnavailable(err)) {
              setFirebaseEmailPasswordEnabled(false);
            }
          }
        }

        const deviceSecret = await getDeviceSecretAsync();
        let result = await postAuthJson<{
          error?: string;
          code?: string;
          token?: string;
          user?: ServerUserPayload;
          vault?: PortableVaultRecord | null;
        }>(
          "/api/auth/login",
          { identifier, password, deviceSecret },
          "Không thể kết nối máy chủ để đăng nhập. Vui lòng thử lại.",
          "Email / SĐT hoặc mật khẩu chưa chính xác."
        );

        // If server container restarted/updated or another device signed in (404 ACCOUNT_NOT_FOUND):
        // 1) Look up durable browser vault; 2) If missing (brand new phone/container), look up AEAD cloud PasswordVaultLink!
        if (!result.ok && result.status === 404) {
          let rescueVault = await findVaultAccountByIdentifierAsync(identifier);
          if (!rescueVault && candidate?.channel === "email" && password) {
            try {
              const vaultKey = await derivePasswordVaultKeyHex(
                candidate.normalizedContact,
                password
              );
              const linkDoc = await fetchPasswordVaultLink(vaultKey);
              if (linkDoc) {
                const decrypted = await decryptPasswordVaultLink(
                  candidate.normalizedContact,
                  password,
                  linkDoc
                );
                if (decrypted?.vault) {
                  rescueVault = decrypted.vault;
                }
              }
            } catch {
              // Ignore cloud vault lookup error and fall through to standard error guidance
            }
          }

          if (rescueVault) {
            result = await postAuthJson<{
              error?: string;
              code?: string;
              token?: string;
              user?: ServerUserPayload;
              vault?: PortableVaultRecord | null;
            }>(
              "/api/auth/restore-and-login",
              { identifier, password, deviceSecret, vault: rescueVault },
              "Không thể kết nối máy chủ để khôi phục tài khoản. Vui lòng thử lại.",
              "Email / SĐT hoặc mật khẩu chưa chính xác."
            );
          }
        }

        if (result.ok && result.data.token && result.data.user) {
          if (candidate?.channel === "email" && result.data.vault) {
            void savePendingCloudEnvelope(
              candidate.normalizedContact,
              result.data.vault,
              password
            ).catch(() => null);
          }
          await activatePasswordSession(
            result.data.token,
            result.data.user,
            result.data.vault
          );
          return;
        }

        if (fbLoginError && !isFirebaseEmailPasswordUnavailable(fbLoginError)) {
          setAuthError(mapEmailPasswordAuthError(fbLoginError, "login"));
        } else {
          const baseErr = !result.ok
            ? result.error
            : "Email / SĐT hoặc mật khẩu chưa chính xác.";
          if (!result.ok && result.status === 404) {
            if (candidate?.channel === "email") {
              const [fsCheck, serverCheck] = await Promise.all([
                checkEmailRegisteredInFirestore(candidate.normalizedContact).catch(() => ({
                  exists: false as const,
                })),
                postAuthJson<{
                  available?: boolean;
                  authProvider?: "google" | "password";
                  error?: string;
                  code?: string;
                }>(
                  "/api/auth/check-email",
                  { email: candidate.normalizedContact },
                  "",
                  ""
                ).catch(() => null),
              ]);
              const knownProvider =
                (serverCheck?.ok && serverCheck.data.available === false
                  ? serverCheck.data.authProvider
                  : undefined) ||
                (fsCheck.exists ? fsCheck.authProvider : undefined);

              if (fsCheck.exists || (serverCheck?.ok && serverCheck.data.available === false)) {
                setAuthErrorMeta({
                  code: "EMAIL_GOOGLE_NO_PASSWORD",
                  email: candidate.normalizedContact,
                  provider: knownProvider || "google",
                });
                setAuthError(
                  "Email này hiện mới đăng nhập bằng Google (hoặc mật khẩu chưa khớp / chưa được đồng bộ lên đám mây từ máy cũ). Hãy bấm 'Tiếp tục nhanh bằng Google' bên dưới để vào tài khoản và thêm mật khẩu — dữ liệu vẫn giữ chung 1 tài khoản."
                );
              } else {
                setAuthErrorMeta({
                  code: "ACCOUNT_NOT_FOUND",
                  email: candidate.normalizedContact,
                });
                setAuthError(
                  "Không tìm thấy tài khoản Email này trên thiết bị hoặc máy chủ hiện tại. Nếu bạn từng đăng nhập bằng Google, hãy bấm 'Tiếp tục nhanh bằng Google' bên dưới — hoặc khôi phục từ tệp (.json) / Mã sao lưu (HSK30-BK2:...)."
                );
              }
            } else {
              setAuthErrorMeta({
                code: "ACCOUNT_NOT_FOUND",
                phone: candidate?.normalizedContact || identifier.trim(),
              });
              setAuthError(
                "Không tìm thấy tài khoản cho số điện thoại này trên thiết bị hoặc máy chủ hiện tại. Vui lòng kiểm tra lại SĐT, đăng ký mới hoặc khôi phục từ tệp (.json) / Mã sao lưu (HSK30-BK2:...)."
              );
            }
          } else {
            setAuthErrorMeta({ code: "OTHER" });
            setAuthError(baseErr);
          }
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [activatePasswordSession, firebaseEmailPasswordEnabled, resetLocalSessionBeforeSwitch]
  );

  const updateProfile = useCallback(
    async (updates: {
      displayName?: string;
      photoURL?: string | null;
      email?: string;
      phone?: string;
      birthDate?: string;
      address?: string;
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (firebaseUser) {
        try {
          if (updates.displayName !== undefined || updates.photoURL !== undefined) {
            await updateUserProfileDoc(firebaseUser.uid, {
              displayName: updates.displayName,
              photoURL: updates.photoURL,
            });
            if (updates.displayName !== undefined && updates.displayName.trim()) {
              await fbUpdateProfile(firebaseUser, {
                displayName: updates.displayName.trim(),
              }).catch(() => null);
            }
            setGoogleProfileOverrides((prev) => ({
              displayName:
                updates.displayName !== undefined
                  ? updates.displayName.trim()
                  : prev?.displayName || firebaseUser.displayName || "Học viên HSK",
              photoURL:
                updates.photoURL !== undefined
                  ? updates.photoURL || null
                  : prev?.photoURL ?? firebaseUser.photoURL ?? null,
              createdAt: prev?.createdAt || null,
            }));
          }

          let nextSavedExt = googleExtendedProfile;
          if (
            updates.email !== undefined ||
            updates.phone !== undefined ||
            updates.birthDate !== undefined ||
            updates.address !== undefined
          ) {
            const previousPhone =
              googleExtendedProfile?.phone || derivedPhoneFromSyntheticEmail || "";
            const idToken = await firebaseUser.getIdToken();
            const savedExt = await saveExtendedUserProfile(idToken, {
              contactEmail: updates.email,
              phone: updates.phone,
              birthDate: updates.birthDate,
              address: updates.address,
            });
            nextSavedExt = savedExt;
            setGoogleExtendedProfile(savedExt);
            if (updates.phone !== undefined) {
              await syncPhoneRegistryInFirestore(
                firebaseUser.uid,
                savedExt.phone || "",
                isFirebaseGoogleUser ? "google" : "password",
                previousPhone
              );
            }
          }

          if (isFirebaseGoogleUser && googleLinkedPassword) {
            const nextDisplayName =
              updates.displayName !== undefined
                ? updates.displayName.trim()
                : googleProfileOverrides?.displayName ||
                  firebaseUser.displayName ||
                  undefined;
            const nextPhotoURL =
              updates.photoURL !== undefined
                ? updates.photoURL || undefined
                : (googleProfileOverrides !== null
                    ? googleProfileOverrides.photoURL
                    : firebaseUser.photoURL) || undefined;
            void firebaseUser
              .getIdToken()
              .then((tok) =>
                syncGoogleMirrorApi(tok, {
                  displayName: nextDisplayName,
                  photoURL: nextPhotoURL,
                  phone: nextSavedExt?.phone,
                  birthDate: nextSavedExt?.birthDate,
                  address: nextSavedExt?.address,
                  preferIncomingProfile: true,
                })
              )
              .catch(() => null);
          }

          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Không thể lưu thay đổi hồ sơ trên đám mây.",
          };
        }
      }

      if (passwordUser && serverToken) {
        try {
          const updatedUser = await updatePasswordUserProfile(serverToken, updates);
          const mapped = mapServerUser(updatedUser);
          passwordUserRef.current = mapped;
          setPasswordUser(mapped);
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Không thể cập nhật hồ sơ cá nhân.",
          };
        }
      }

      return { ok: false, error: "Phiên đăng nhập chưa sẵn sàng." };
    },
    [
      derivedPhoneFromSyntheticEmail,
      firebaseUser,
      googleExtendedProfile,
      googleLinkedPassword,
      googleProfileOverrides,
      isFirebaseGoogleUser,
      passwordUser,
      serverToken,
    ]
  );

  const linkPasswordToGoogleAccount = useCallback(
    async (params: {
      newPassword: string;
      currentPassword?: string;
      recoveryCode?: string;
      snapshot?: {
        preferredLevel: HSKLevel;
        progress: LearningProgress;
        customWords: VocabWord[];
      };
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!firebaseUser || !firebaseUser.email) {
        return {
          ok: false,
          error: "Vui lòng đăng nhập bằng tài khoản Google có Email hợp lệ để thêm mật khẩu.",
        };
      }
      if (params.newPassword.length < 6 || params.newPassword.length > 128) {
        return {
          ok: false,
          error: "Mật khẩu phải có độ dài từ 6 đến 128 ký tự.",
        };
      }

      try {
        const idToken = await firebaseUser.getIdToken();
        const deviceSecret = await getDeviceSecretAsync().catch(() => undefined);
        const writingBoards = readScopedWritingBoards(firebaseUser.uid);

        const res = await linkGooglePasswordApi(idToken, {
          displayName:
            googleProfileOverrides?.displayName ||
            firebaseUser.displayName ||
            undefined,
          photoURL:
            (googleProfileOverrides !== null
              ? googleProfileOverrides.photoURL
              : firebaseUser.photoURL) || undefined,
          phone: googleExtendedProfile?.phone || undefined,
          birthDate: googleExtendedProfile?.birthDate || undefined,
          address: googleExtendedProfile?.address || undefined,
          preferredLevel: params.snapshot?.preferredLevel ?? preferredLevel ?? 1,
          progress: params.snapshot?.progress,
          customWords: params.snapshot?.customWords,
          writingBoards,
          currentPassword: params.currentPassword,
          newPassword: params.newPassword,
          recoveryCode: params.recoveryCode,
          deviceSecret,
        });

        // Also link or update credential in Firebase Auth if Email/Password provider is enabled
        if (firebaseEmailPasswordEnabled !== false && firebaseUser.email) {
          const hasFbPassword = firebaseUser.providerData?.some(
            (p) => p.providerId === "password"
          );
          try {
            if (!hasFbPassword) {
              await linkWithCredential(
                firebaseUser,
                EmailAuthProvider.credential(firebaseUser.email, params.newPassword)
              );
            } else if (params.currentPassword) {
              await reauthenticateWithCredential(
                firebaseUser,
                EmailAuthProvider.credential(firebaseUser.email, params.currentPassword)
              );
              await fbUpdatePassword(firebaseUser, params.newPassword);
            }
          } catch {
            // Keep server-linked password active even if Firebase Email/Password provider is disabled
          }
        }

        if (res.migratedFromUid && res.migratedFromUid !== firebaseUser.uid) {
          migrateLocalScopedDataBetweenUids(res.migratedFromUid, firebaseUser.uid);
        }
        if (res.user.email) {
          void removeVaultAccountsByEmail(res.user.email, firebaseUser.uid).catch(
            () => null
          );
        }

        setGoogleLinkedPassword(true);
        if (res.vault) {
          const savedVault = saveVaultAccount(res.vault);
          restoreScopedWritingBoardsIfEmpty(firebaseUser.uid, savedVault.writingBoards);
          const lvl = Number(savedVault.preferredLevel || preferredLevel || 1);
          const safeLevel = (lvl >= 1 && lvl <= 9 ? lvl : 1) as HSKLevel;
          if (res.migratedFromUid) {
            setGoogleMirrorSnapshot({
              preferredLevel: safeLevel,
              progress: sanitizeLearningProgress(savedVault.progress || {}),
              customWords: Array.isArray(savedVault.customWords)
                ? savedVault.customWords
                : [],
            });
          }

          // Publish encrypted PasswordVaultLink + private/vault to Firestore for cross-device login
          try {
            const previousVaultKey =
              activeSyncKeyRef.current?.activeVaultKey ||
              (await fetchUserPrivateVault(firebaseUser.uid).catch(() => null))
                ?.activeVaultKey;
            const { linkPayload, dekBase64 } = await encryptVaultWithPassword(
              firebaseUser.email,
              params.newPassword,
              savedVault,
              activeSyncKeyRef.current?.wrappedSyncKey
            );
            if (previousVaultKey && previousVaultKey !== linkPayload.vaultKey) {
              await deletePasswordVaultLink(firebaseUser.uid, previousVaultKey);
            }
            await Promise.all([
              savePasswordVaultLink(linkPayload),
              saveUserPrivateVault(firebaseUser.uid, savedVault, {
                activeVaultKey: linkPayload.vaultKey,
                wrappedSyncKey: dekBase64,
              }),
            ]);
            activeSyncKeyRef.current = {
              activeVaultKey: linkPayload.vaultKey,
              wrappedSyncKey: dekBase64,
            };
            await clearPendingCloudEnvelope(firebaseUser.email).catch(() => null);
          } catch {
            await saveUserPrivateVault(firebaseUser.uid, savedVault).catch(() => null);
          }
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Không thể lưu mật khẩu đăng nhập dự phòng.",
        };
      }
    },
    [
      firebaseEmailPasswordEnabled,
      firebaseUser,
      googleExtendedProfile?.address,
      googleExtendedProfile?.birthDate,
      googleExtendedProfile?.phone,
      googleProfileOverrides,
      preferredLevel,
    ]
  );

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (firebaseUser && isFirebaseGoogleUser) {
        if (!currentPassword) {
          return { ok: false, error: "Vui lòng nhập mật khẩu hiện tại." };
        }
        return linkPasswordToGoogleAccount({ currentPassword, newPassword });
      }
      if (firebaseUser && !isFirebaseGoogleUser && firebaseUser.email) {
        if (!currentPassword) {
          return { ok: false, error: "Vui lòng nhập mật khẩu hiện tại." };
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          return {
            ok: false,
            error: "Mật khẩu mới phải có độ dài từ 6 đến 128 ký tự.",
          };
        }
        try {
          const credential = EmailAuthProvider.credential(
            firebaseUser.email,
            currentPassword
          );
          await reauthenticateWithCredential(firebaseUser, credential);
          await fbUpdatePassword(firebaseUser, newPassword);
          return { ok: true };
        } catch (err) {
          const code = getFirebaseErrorCode(err);
          if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
            return { ok: false, error: "Mật khẩu hiện tại chưa chính xác." };
          }
          if (code === "auth/weak-password") {
            return { ok: false, error: "Mật khẩu mới cần tối thiểu 6 ký tự." };
          }
          if (code === "auth/requires-recent-login") {
            return {
              ok: false,
              error: "Phiên đăng nhập đã lâu. Vui lòng đăng xuất và đăng nhập lại trước khi đổi mật khẩu.",
            };
          }
          return {
            ok: false,
            error:
              err instanceof Error ? err.message : "Không thể thay đổi mật khẩu.",
          };
        }
      }

      if (!passwordUser || !serverToken) {
        return {
          ok: false,
          error: "Chỉ tài khoản Email / Số điện thoại mới đổi mật khẩu trực tiếp tại đây.",
        };
      }
      try {
        const deviceSecret = getOrCreateDeviceSecret();
        const res = await changePasswordUserPassword(
          serverToken,
          currentPassword,
          newPassword,
          deviceSecret
        );
        const mapped = mapServerUser(res.user);
        const updatedVault = await getVaultAccountByUidAsync(res.user.uid).catch(
          () => null
        );
        if (updatedVault?.email) {
          await savePendingCloudEnvelope(
            updatedVault.email,
            updatedVault,
            newPassword
          ).catch(() => null);
        }
        writeStoredServerToken(res.token);
        passwordUserRef.current = mapped;
        setServerToken(res.token);
        setPasswordUser(mapped);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Không thể thay đổi mật khẩu.",
        };
      }
    },
    [
      firebaseUser,
      isFirebaseGoogleUser,
      linkPasswordToGoogleAccount,
      passwordUser,
      serverToken,
    ]
  );

  const updateRecoveryCode = useCallback(
    async (
      currentPassword: string,
      newRecoveryCode: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (firebaseUser) {
        return {
          ok: false,
          error:
            "Tài khoản đồng bộ đám mây khôi phục mật khẩu trực tiếp qua email tự động trong mục Quên mật khẩu.",
        };
      }
      if (!passwordUser || !serverToken) {
        return {
          ok: false,
          error: "Chỉ tài khoản Email / Số điện thoại mới sử dụng mã bảo mật khôi phục.",
        };
      }
      try {
        const updatedUser = await updatePasswordRecoveryCode(
          serverToken,
          currentPassword,
          newRecoveryCode
        );
        const mapped = mapServerUser(updatedUser);
        passwordUserRef.current = mapped;
        setPasswordUser(mapped);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Không thể cập nhật mã bảo mật khôi phục.",
        };
      }
    },
    [firebaseUser, passwordUser, serverToken]
  );

  const verifyRecoveryCode = useCallback(
    async (
      recoveryCode: string
    ): Promise<
      { ok: true; valid: boolean; message: string } | { ok: false; error: string }
    > => {
      if (!passwordUser || !serverToken) {
        return {
          ok: false,
          error: "Chỉ tài khoản lưu trên máy chủ nội bộ mới sử dụng mã bảo mật khôi phục.",
        };
      }
      try {
        const res = await verifyPasswordRecoveryCode(serverToken, recoveryCode);
        return { ok: true, valid: res.valid, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Không thể kiểm tra mã bảo mật khôi phục.",
        };
      }
    },
    [passwordUser, serverToken]
  );

  const syncGoogleMirrorSnapshot = useCallback(
    async (snapshot: {
      preferredLevel: HSKLevel;
      progress: LearningProgress;
      customWords: VocabWord[];
      explicitWritingBoards?: boolean;
      preferIncomingProfile?: boolean;
    }) => {
      if (!firebaseUser || !isFirebaseGoogleUser || !googleLinkedPassword) return;
      try {
        const idToken = await firebaseUser.getIdToken();
        const deviceSecret = await getDeviceSecretAsync().catch(() => undefined);
        const writingBoards = readScopedWritingBoards(firebaseUser.uid);
        const mirror = await syncGoogleMirrorApi(idToken, {
          displayName:
            googleProfileOverrides?.displayName ||
            firebaseUser.displayName ||
            undefined,
          photoURL:
            (googleProfileOverrides !== null
              ? googleProfileOverrides.photoURL
              : firebaseUser.photoURL) || undefined,
          phone: googleExtendedProfile?.phone || undefined,
          birthDate: googleExtendedProfile?.birthDate || undefined,
          address: googleExtendedProfile?.address || undefined,
          preferredLevel: snapshot.preferredLevel,
          progress: snapshot.progress,
          customWords: snapshot.customWords,
          writingBoards,
          ...(snapshot.explicitWritingBoards
            ? { explicitWritingBoards: true }
            : {}),
          ...(snapshot.preferIncomingProfile
            ? { preferIncomingProfile: true }
            : {}),
          deviceSecret,
        });
        if (mirror?.hasLinkedPassword && mirror.vault) {
          const savedVault = saveVaultAccount(mirror.vault);
          let syncMeta = activeSyncKeyRef.current;
          if (!syncMeta?.activeVaultKey || !syncMeta?.wrappedSyncKey) {
            const cloudSnap = await fetchUserPrivateVault(firebaseUser.uid).catch(
              () => null
            );
            if (cloudSnap?.activeVaultKey && cloudSnap?.wrappedSyncKey) {
              syncMeta = {
                activeVaultKey: cloudSnap.activeVaultKey,
                wrappedSyncKey: cloudSnap.wrappedSyncKey,
              };
              activeSyncKeyRef.current = syncMeta;
            }
          }
          await saveUserPrivateVault(firebaseUser.uid, savedVault, syncMeta || undefined);
          if (syncMeta?.activeVaultKey && syncMeta?.wrappedSyncKey) {
            const updatedCipher = await reencryptVaultWithDek(
              syncMeta.activeVaultKey,
              syncMeta.wrappedSyncKey,
              savedVault
            ).catch(() => null);
            if (updatedCipher) {
              await updatePasswordVaultLinkCiphertext(firebaseUser.uid, updatedCipher);
            }
          }
        }
      } catch {
        // ignore transient mirror sync error
      }
    },
    [
      firebaseUser,
      googleExtendedProfile?.address,
      googleExtendedProfile?.birthDate,
      googleExtendedProfile?.phone,
      googleLinkedPassword,
      googleProfileOverrides,
      isFirebaseGoogleUser,
    ]
  );

  const refreshGoogleMirrorSnapshot = useCallback(async () => {
    if (!firebaseUser || !isFirebaseGoogleUser) return;
    if (mirrorRefreshInFlightRef.current) return;
    mirrorRefreshInFlightRef.current = true;
    try {
      const idToken = await firebaseUser.getIdToken();
      const deviceSecret = await getDeviceSecretAsync().catch(() => undefined);
      const mirror = await syncGoogleMirrorApi(idToken, {
        preferredLevel: preferredLevel ?? undefined,
        writingBoards: readScopedWritingBoards(firebaseUser.uid),
        deviceSecret,
      });
      applyGoogleMirrorOutcome({
        fbUser: firebaseUser,
        idToken,
        mirror,
        baseDisplayName:
          googleProfileOverrides?.displayName ||
          firebaseUser.displayName ||
          "Học viên HSK",
        basePhotoURL:
          googleProfileOverrides !== null
            ? googleProfileOverrides.photoURL
            : firebaseUser.photoURL,
        baseExtendedProfile: googleExtendedProfile,
        basePreferredLevel: preferredLevel ?? 1,
      });
    } catch {
      // ignore transient refresh error
    } finally {
      mirrorRefreshInFlightRef.current = false;
    }
  }, [
    applyGoogleMirrorOutcome,
    firebaseUser,
    googleExtendedProfile,
    googleProfileOverrides,
    isFirebaseGoogleUser,
    preferredLevel,
  ]);

  const buildPortableBackupBundle = useCallback(
    async (
      liveProgress?: LearningProgress,
      liveCustomWords?: VocabWord[],
      livePreferredLevel?: HSKLevel
    ): Promise<PortableBackupBundle | null> => {
      const uid = activeUser?.uid;
      if (!uid) return null;
      let bundle = await createPortableBackupBundle(
        uid,
        liveProgress,
        liveCustomWords,
        livePreferredLevel
      );
      if (!bundle && serverToken) {
        const serverVault = await fetchServerVaultSnapshot(serverToken);
        if (serverVault) {
          bundle = await createPortableBackupBundle(
            uid,
            liveProgress,
            liveCustomWords,
            livePreferredLevel
          );
        }
      }
      if (!bundle && firebaseUser && googleLinkedPassword) {
        const idToken = await firebaseUser.getIdToken().catch(() => null);
        if (idToken) {
          const mirror = await syncGoogleMirrorApi(idToken, {
            preferredLevel: livePreferredLevel,
            progress: liveProgress,
            customWords: liveCustomWords,
            writingBoards: readScopedWritingBoards(uid),
          }).catch(() => ({ hasLinkedPassword: false }));
          if (mirror.hasLinkedPassword) {
            bundle = await createPortableBackupBundle(
              uid,
              liveProgress,
              liveCustomWords,
              livePreferredLevel
            );
          }
        }
      }
      return bundle;
    },
    [activeUser?.uid, firebaseUser, googleLinkedPassword, serverToken]
  );

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorMeta(null);
    setFatalError(null);
    isSigningOutRef.current = true;
    try {
      // Clear local session token & refs BEFORE calling Firebase signOut so onAuthStateChanged never restores stale state
      writeStoredServerToken(null);
      setLastActiveUid(null);
      passwordUserRef.current = null;
      pendingFirebaseMetaRef.current = null;
      activeSyncKeyRef.current = null;
      setPasswordUser(null);
      setServerToken(null);
      setInitialPasswordSnapshot(null);
      setGoogleLinkedPassword(false);
      setGoogleMirrorSnapshot(null);
      setPreferredLevel(null);
      setGoogleProfileOverrides(null);
      setGoogleExtendedProfile(null);
      setProfileReady(false);
      setActiveStorageUser(null);
      if (auth.currentUser) {
        authSeqRef.current += 1;
        await signOut(auth);
      }
    } catch (err) {
      setAuthError(mapGoogleAuthError(err));
    } finally {
      isSigningOutRef.current = false;
      setAuthBusy(false);
    }
  }, []);

  const switchAccount = useCallback(async () => {
    if (isFirebaseGoogleUser && firebaseUser) {
      const previousUid = firebaseUser.uid;
      setAuthBusy(true);
      setAuthError(null);
      setFatalError(null);
      setProfileReady(false);
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        if (auth.currentUser?.uid === previousUid) {
          setProfileReady(true);
        }
        setAuthError(mapGoogleAuthError(err));
      } finally {
        setAuthBusy(false);
      }
    } else {
      await signOutUser();
    }
  }, [isFirebaseGoogleUser, firebaseUser, signOutUser]);

  const getAuthBearerToken = useCallback(async (): Promise<string | null> => {
    if (serverToken) return serverToken;
    if (firebaseUser) {
      try {
        return await firebaseUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [serverToken, firebaseUser]);

  return (
    <AuthContext.Provider
      value={{
        user: activeUser,
        firebaseUser,
        serverToken,
        initialPasswordSnapshot,
        googleMirrorSnapshot,
        authReady,
        profileReady,
        authBusy,
        authError,
        authErrorMeta,
        preferredLevel,
        firebaseEmailPasswordEnabled,
        firebaseProjectId,
        getAuthBearerToken,
        signInWithGoogle,
        switchAccount,
        quickJoinWorkspace,
        registerWithContact,
        sendFirebasePasswordResetEmail,
        verifyFirebaseResetCode,
        confirmFirebasePasswordReset,
        resetPasswordWithRecovery,
        completeServerRecoverySession,
        restoreFromBackupFile,
        signInWithEmail,
        updateProfile,
        changePassword,
        updateRecoveryCode,
        verifyRecoveryCode,
        linkPasswordToGoogleAccount,
        syncGoogleMirrorSnapshot,
        refreshGoogleMirrorSnapshot,
        buildPortableBackupBundle,
        signOutUser,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth phải được sử dụng bên trong AuthProvider.");
  }
  return ctx;
}
