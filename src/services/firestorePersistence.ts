import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import type {
  AdminMemberControl,
  BankTransferConfig,
  MemberRole,
  SupportChatMessage,
  SupportChatThread,
  TopUpRequest,
  VipTier,
} from "../types/hsk";
import { OWNER_ADMIN_EMAIL } from "./adminSync";

function isValidFirestoreId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function toIsoString(val: unknown): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (
    typeof val === "object" &&
    val !== null &&
    "toDate" in val &&
    typeof (val as { toDate?: () => Date }).toDate === "function"
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return "";
    }
  }
  return "";
}

function sanitizeSafePhotoUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.length === 0 || trimmed.length > 512) return undefined;
  if (!/^https:\/\/[^\s]+$/i.test(trimmed)) return undefined;
  return trimmed;
}

function logFirestoreIssue(err: unknown, op: OperationType, path: string): void {
  try {
    handleFirestoreError(err, op, path);
  } catch (structured) {
    console.warn(`[Firestore:${op}] ${path}`, structured);
  }
}

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isVipPlanTier(tier: unknown): tier is "vip1" | "vip2" | "vip3" | "vip_lifetime" {
  return tier === "vip1" || tier === "vip2" || tier === "vip3" || tier === "vip_lifetime";
}

function mapDocToTopUp(docId: string, d: Record<string, unknown>): TopUpRequest {
  const id = String(d.id || docId);
  const targetPlan = isVipPlanTier(d.targetPlanId) ? d.targetPlanId : undefined;
  const activatedTier = isVipPlanTier(d.activatedVipTier) ? d.activatedVipTier : undefined;
  const status =
    d.status === "approved" || d.status === "rejected" ? d.status : "pending";
  return {
    id,
    uid: String(d.uid || ""),
    displayName: String(d.studentName || "Học viên"),
    email: String(d.studentEmail || ""),
    amountVnd: clampInt(d.amountVnd, 0, 100_000_000, 0),
    ...(targetPlan ? { targetVipTier: targetPlan } : {}),
    ...(typeof d.durationDays === "number" && d.durationDays >= 1
      ? { durationDays: clampInt(d.durationDays, 1, 730, 30) }
      : {}),
    ...(activatedTier ? { activatedVipTier: activatedTier } : {}),
    ...(typeof d.activatedDurationDays === "number" && d.activatedDurationDays >= 1
      ? { activatedDurationDays: clampInt(d.activatedDurationDays, 1, 730, 30) }
      : {}),
    transferCode: String(d.transferCode || ""),
    ...(typeof d.transferNote === "string" && d.transferNote ? { note: d.transferNote } : {}),
    ...(typeof d.billFileName === "string" && d.billFileName
      ? { billFileName: d.billFileName }
      : {}),
    ...(d.billUploadedAt ? { billUploadedAt: toIsoString(d.billUploadedAt) } : {}),
    ...(typeof d.billHash === "string" && /^[a-f0-9]{64}$/.test(d.billHash)
      ? { billHash: d.billHash }
      : {}),
    status,
    ...(typeof d.adminNote === "string" && d.adminNote ? { adminNote: d.adminNote } : {}),
    ...(typeof d.reviewedBy === "string" && d.reviewedBy
      ? { reviewedBy: d.reviewedBy }
      : {}),
    ...(d.reviewedAt ? { reviewedAt: toIsoString(d.reviewedAt) } : {}),
    createdAt: toIsoString(d.createdAt),
    updatedAt: toIsoString(d.updatedAt),
  };
}

/**
 * Merges server REST top-up records with Firestore top-up records so records survive republishes
 * while keeping transient bill preview URLs if present from the server.
 */
export function mergeTopUpLists(
  serverList: TopUpRequest[],
  firestoreList: TopUpRequest[]
): TopUpRequest[] {
  const map = new Map<string, TopUpRequest>();
  for (const r of firestoreList) {
    if (r?.id) map.set(r.id, r);
  }
  for (const s of serverList) {
    if (!s?.id) continue;
    const fs = map.get(s.id);
    if (!fs) {
      map.set(s.id, s);
      continue;
    }
    const fsTs = Date.parse(fs.updatedAt || fs.createdAt || "") || 0;
    const svTs = Date.parse(s.updatedAt || s.createdAt || "") || 0;
    const preferFs =
      (fs.status !== "pending" && s.status === "pending") ||
      (fs.status === s.status && fsTs > svTs);
    if (preferFs) {
      map.set(s.id, {
        ...s,
        ...fs,
        ...(s.billImageDataUrl ? { billImageDataUrl: s.billImageDataUrl } : {}),
        ...(s.billFileName && !fs.billFileName ? { billFileName: s.billFileName } : {}),
      });
    } else {
      map.set(s.id, {
        ...fs,
        ...s,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    (b.createdAt || "").localeCompare(a.createdAt || "")
  );
}

/**
 * Reads the signed-in student's own AdminMemberControl document from Firestore.
 */
export async function loadOwnAdminControlFromFirestore(
  uid: string
): Promise<AdminMemberControl | null> {
  if (!auth.currentUser || !isValidFirestoreId(uid)) return null;
  if (auth.currentUser.uid !== uid) return null;
  const path = `adminMemberControls/${uid}`;
  try {
    const snap = await getDoc(doc(db, "adminMemberControls", uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      role: (d.role || "student") as MemberRole,
      vipTier: (d.vipTier || "free") as VipTier,
      ...(typeof d.vipExpiresAt === "string" && d.vipExpiresAt
        ? { vipExpiresAt: d.vipExpiresAt }
        : {}),
      balanceVnd: clampInt(d.balanceVnd, 0, 1_000_000_000, 0),
      isSuspended: Boolean(d.isSuspended),
      canUseAi: d.canUseAi !== false,
      canChatTeachers: d.canChatTeachers !== false,
      ...(typeof d.adminNote === "string" && d.adminNote ? { adminNote: d.adminNote } : {}),
      updatedAt: toIsoString(d.updatedAt),
      updatedBy: String(d.updatedBy || OWNER_ADMIN_EMAIL),
    };
  } catch (err) {
    logFirestoreIssue(err, OperationType.GET, path);
    return null;
  }
}

export async function loadBankConfigFromFirestore(): Promise<BankTransferConfig | null> {
  if (!auth.currentUser) return null;
  const path = "appConfig/bankConfig";
  try {
    const snap = await getDoc(doc(db, "appConfig", "bankConfig"));
    if (!snap.exists()) return null;
    const d = snap.data();
    const bankName = String(d.bankName || "").trim();
    const accountNumber = String(d.accountNumber || "").trim();
    const accountHolder = String(d.accountHolder || "").trim();
    if (bankName.length < 2 || accountNumber.length < 4 || accountHolder.length < 2) {
      return null;
    }
    return {
      bankName,
      ...(typeof d.bankBin === "string" && d.bankBin.trim()
        ? { bankBin: d.bankBin.trim() }
        : {}),
      accountNumber,
      accountHolder,
      ...(typeof d.branch === "string" && d.branch.trim() ? { branch: d.branch.trim() } : {}),
      transferNotePrefix: String(d.transferNotePrefix || "HSK").trim().toUpperCase(),
      ...(typeof d.supportNote === "string" && d.supportNote.trim()
        ? { supportNote: d.supportNote.trim() }
        : {}),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (err) {
    logFirestoreIssue(err, OperationType.GET, path);
    return null;
  }
}

export async function saveBankConfigToFirestore(
  cfg: BankTransferConfig,
  actorEmail: string
): Promise<boolean> {
  if (!auth.currentUser) return false;
  const path = "appConfig/bankConfig";
  const ref = doc(db, "appConfig", "bankConfig");
  const cleanEmail = actorEmail.trim().toLowerCase().slice(0, 254);

  const bankName = cfg.bankName.trim().slice(0, 120);
  const accountNumber = cfg.accountNumber.trim().slice(0, 40);
  const accountHolder = cfg.accountHolder.trim().slice(0, 120);
  const transferNotePrefix = (cfg.transferNotePrefix || "HSK")
    .trim()
    .toUpperCase()
    .slice(0, 16);

  if (
    bankName.length < 2 ||
    accountNumber.length < 4 ||
    accountHolder.length < 2 ||
    transferNotePrefix.length < 1 ||
    cleanEmail.length < 3
  ) {
    return false;
  }

  const mutable: Record<string, unknown> = {
    bankName,
    accountNumber,
    accountHolder,
    transferNotePrefix,
    updatedBy: cleanEmail,
    updatedAt: serverTimestamp(),
  };
  if (cfg.bankBin?.trim()) mutable.bankBin = cfg.bankBin.trim().slice(0, 16);
  if (cfg.branch?.trim()) mutable.branch = cfg.branch.trim().slice(0, 160);
  if (cfg.supportNote?.trim()) mutable.supportNote = cfg.supportNote.trim().slice(0, 300);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        docId: "bankConfig",
        ...mutable,
      });
    }
    return true;
  } catch (err) {
    logFirestoreIssue(err, OperationType.WRITE, path);
    return false;
  }
}

export async function loadOwnTopUpsFromFirestore(uid: string): Promise<TopUpRequest[]> {
  if (!auth.currentUser || !isValidFirestoreId(uid)) return [];
  if (auth.currentUser.uid !== uid) return [];
  const path = "topUpRequests";
  try {
    const q = query(collection(db, path), where("uid", "==", uid), limit(50));
    const snap = await getDocs(q);
    const list: TopUpRequest[] = [];
    snap.forEach((docSnap) => {
      list.push(mapDocToTopUp(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch (err) {
    logFirestoreIssue(err, OperationType.LIST, path);
    return [];
  }
}

export async function loadAllTopUpsFromFirestore(): Promise<TopUpRequest[]> {
  if (!auth.currentUser) return [];
  const path = "topUpRequests";
  try {
    const q = query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    const list: TopUpRequest[] = [];
    snap.forEach((docSnap) => {
      list.push(mapDocToTopUp(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch (err) {
    logFirestoreIssue(err, OperationType.LIST, path);
    return [];
  }
}

function buildPendingTopUpCreatePayload(req: TopUpRequest): Record<string, unknown> | null {
  if (!isValidFirestoreId(req.id) || !isValidFirestoreId(req.uid)) return null;
  const amountVnd = clampInt(req.amountVnd, 10_000, 100_000_000, 0);
  const transferCode = (req.transferCode || "").trim().slice(0, 40);
  const billFileName = (req.billFileName || "").trim().slice(0, 120);
  if (amountVnd < 10_000 || transferCode.length < 4 || !billFileName) return null;

  const payload: Record<string, unknown> = {
    id: req.id,
    uid: req.uid,
    studentName: (req.displayName || "Học viên").trim().slice(0, 120) || "Học viên",
    amountVnd,
    transferCode,
    billFileName,
    billUploadedAt: serverTimestamp(),
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (req.email?.trim()) payload.studentEmail = req.email.trim().slice(0, 254);
  if (isVipPlanTier(req.targetVipTier)) payload.targetPlanId = req.targetVipTier;
  if (typeof req.durationDays === "number" && req.durationDays >= 1) {
    payload.durationDays = clampInt(req.durationDays, 1, 730, 30);
  }
  if (req.note?.trim()) payload.transferNote = req.note.trim().slice(0, 240);
  if (typeof req.billHash === "string" && /^[a-f0-9]{64}$/.test(req.billHash)) {
    payload.billHash = req.billHash;
  }
  // Intentionally omit billImageDataUrl to keep Firestore docs compact (<1MB limit).
  return payload;
}

/**
 * Student writes a newly created pending top-up request into Firestore for durability across republishes.
 */
export async function saveStudentTopUpToFirestore(req: TopUpRequest): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== req.uid) return false;
  const payload = buildPendingTopUpCreatePayload(req);
  if (!payload) return false;
  const path = `topUpRequests/${req.id}`;
  try {
    const ref = doc(db, "topUpRequests", req.id);
    const existing = await getDoc(ref);
    if (existing.exists()) return true;
    await setDoc(ref, payload);
    return true;
  } catch (err) {
    logFirestoreIssue(err, OperationType.CREATE, path);
    return false;
  }
}

/**
 * Owner admin persists approval/rejection status to Firestore (creating the doc as pending first if missing).
 */
export async function syncAdminTopUpStatusToFirestore(
  req: TopUpRequest,
  actorEmail: string
): Promise<boolean> {
  if (!auth.currentUser || !isValidFirestoreId(req.id) || !isValidFirestoreId(req.uid)) {
    return false;
  }
  const path = `topUpRequests/${req.id}`;
  const ref = doc(db, "topUpRequests", req.id);
  const cleanEmail = actorEmail.trim().toLowerCase().slice(0, 254);

  const patch: Record<string, unknown> = {
    status: req.status === "approved" || req.status === "rejected" ? req.status : "pending",
    reviewedBy: cleanEmail,
    reviewedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (req.adminNote?.trim()) {
    patch.adminNote = req.adminNote.trim().slice(0, 300);
  }
  if (isVipPlanTier(req.activatedVipTier)) {
    patch.activatedVipTier = req.activatedVipTier;
  }
  if (typeof req.activatedDurationDays === "number" && req.activatedDurationDays >= 1) {
    patch.activatedDurationDays = clampInt(req.activatedDurationDays, 1, 730, 30);
  }

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const createPayload = buildPendingTopUpCreatePayload(req);
      if (createPayload) {
        await setDoc(ref, createPayload);
      } else {
        return false;
      }
    }
    await updateDoc(ref, patch);
    return true;
  } catch (err) {
    logFirestoreIssue(err, OperationType.UPDATE, path);
    return false;
  }
}

function mapDocToSupportThread(
  docId: string,
  d: Record<string, unknown>
): SupportChatThread {
  const lastRole = d.lastMessageRole === "admin" ? "admin" : "student";
  return {
    studentUid: String(d.studentUid || docId),
    studentName: String(d.studentName || "Học viên"),
    studentEmail: String(d.studentEmail || ""),
    ...(typeof d.studentPhotoUrl === "string" && d.studentPhotoUrl
      ? { studentPhotoURL: d.studentPhotoUrl }
      : {}),
    lastMessageText: String(d.lastMessageText || ""),
    lastSenderRole: lastRole,
    lastMessageAt: toIsoString(d.lastMessageAt),
    unreadForAdmin: clampInt(d.unreadByAdmin, 0, 10_000, 0),
    unreadForStudent: clampInt(d.unreadByStudent, 0, 10_000, 0),
  };
}

export function mergeSupportThreads(
  serverThreads: SupportChatThread[],
  fsThreads: SupportChatThread[]
): SupportChatThread[] {
  const map = new Map<string, SupportChatThread>();
  for (const t of fsThreads) {
    if (t?.studentUid) map.set(t.studentUid, t);
  }
  for (const s of serverThreads) {
    if (!s?.studentUid) continue;
    const f = map.get(s.studentUid);
    if (!f || (s.lastMessageAt || "") >= (f.lastMessageAt || "")) {
      map.set(s.studentUid, s);
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    (b.lastMessageAt || "").localeCompare(a.lastMessageAt || "")
  );
}

export function mergeSupportMessages(
  serverMsgs: SupportChatMessage[],
  fsMsgs: SupportChatMessage[]
): SupportChatMessage[] {
  const map = new Map<string, SupportChatMessage>();
  for (const m of fsMsgs) {
    if (m?.id) map.set(m.id, m);
  }
  for (const m of serverMsgs) {
    if (m?.id) map.set(m.id, m);
  }
  return Array.from(map.values()).sort((a, b) =>
    (a.createdAt || "").localeCompare(b.createdAt || "")
  );
}

export async function loadSupportThreadsFromFirestore(): Promise<SupportChatThread[]> {
  if (!auth.currentUser) return [];
  const path = "supportChats";
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const list: SupportChatThread[] = [];
    snap.forEach((docSnap) => {
      list.push(mapDocToSupportThread(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    return list.sort((a, b) => (b.lastMessageAt || "").localeCompare(a.lastMessageAt || ""));
  } catch (err) {
    logFirestoreIssue(err, OperationType.LIST, path);
    return [];
  }
}

export async function loadSupportMessagesFromFirestore(
  studentUid: string
): Promise<SupportChatMessage[]> {
  if (!auth.currentUser || !isValidFirestoreId(studentUid)) return [];
  const path = `supportChats/${studentUid}/messages`;
  try {
    const q = query(collection(db, "supportChats", studentUid, "messages"), limit(200));
    const snap = await getDocs(q);
    const list: SupportChatMessage[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        id: String(d.id || docSnap.id),
        studentUid: String(d.studentUid || studentUid),
        senderRole: d.senderRole === "admin" ? "admin" : "student",
        senderName: String(d.senderName || "Học viên"),
        text: String(d.text || ""),
        createdAt: toIsoString(d.createdAt),
      });
    });
    return list.sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  } catch (err) {
    logFirestoreIssue(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveSupportMessageToFirestore(
  thread: SupportChatThread,
  message: SupportChatMessage
): Promise<boolean> {
  if (
    !auth.currentUser ||
    !isValidFirestoreId(thread.studentUid) ||
    !isValidFirestoreId(message.id)
  ) {
    return false;
  }
  const threadPath = `supportChats/${thread.studentUid}`;
  const msgPath = `${threadPath}/messages/${message.id}`;
  const safeText = (message.text || "").trim().slice(0, 1500);
  if (!safeText) return false;

  const threadPayload: Record<string, unknown> = {
    studentName: (thread.studentName || "Học viên").trim().slice(0, 120) || "Học viên",
    lastMessageText: (thread.lastMessageText || safeText).trim().slice(0, 240),
    lastMessageRole: thread.lastSenderRole === "admin" ? "admin" : "student",
    lastMessageAt: serverTimestamp(),
    unreadByAdmin: clampInt(thread.unreadForAdmin, 0, 10_000, 0),
    unreadByStudent: clampInt(thread.unreadForStudent, 0, 10_000, 0),
    updatedAt: serverTimestamp(),
  };
  if (thread.studentEmail?.trim()) {
    threadPayload.studentEmail = thread.studentEmail.trim().slice(0, 254);
  }
  const safePhoto = sanitizeSafePhotoUrl(thread.studentPhotoURL);
  if (safePhoto) {
    threadPayload.studentPhotoUrl = safePhoto;
  }

  try {
    const threadRef = doc(db, "supportChats", thread.studentUid);
    const existingThread = await getDoc(threadRef);
    if (existingThread.exists()) {
      await updateDoc(threadRef, threadPayload);
    } else {
      await setDoc(threadRef, {
        studentUid: thread.studentUid,
        ...threadPayload,
      });
    }

    const msgRef = doc(db, "supportChats", thread.studentUid, "messages", message.id);
    const existingMsg = await getDoc(msgRef);
    if (!existingMsg.exists()) {
      await setDoc(msgRef, {
        id: message.id,
        studentUid: thread.studentUid,
        senderUid: auth.currentUser.uid,
        senderName: (message.senderName || "Học viên").trim().slice(0, 120) || "Học viên",
        senderRole: message.senderRole === "admin" ? "admin" : "student",
        text: safeText,
        createdAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    logFirestoreIssue(err, OperationType.WRITE, msgPath);
    return false;
  }
}

export async function markSupportThreadReadInFirestore(
  studentUid: string,
  role: "admin" | "student"
): Promise<boolean> {
  if (!auth.currentUser || !isValidFirestoreId(studentUid)) return false;
  const path = `supportChats/${studentUid}`;
  try {
    const ref = doc(db, "supportChats", studentUid);
    const existing = await getDoc(ref);
    if (!existing.exists()) return false;
    await updateDoc(ref, {
      ...(role === "admin" ? { unreadByAdmin: 0 } : { unreadByStudent: 0 }),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    logFirestoreIssue(err, OperationType.UPDATE, path);
    return false;
  }
}
