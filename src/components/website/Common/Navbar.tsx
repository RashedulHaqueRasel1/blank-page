"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef, type ClipboardEvent as ReactClipboardEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  Menu, Ellipsis, Type, Maximize2, Palette,
  EyeOff, Eye, X, Plus, FileText, Trash2, ChevronLeft, Check, Clock,
  Pin, PinOff, Edit3, MoreVertical, ChevronRight, Volume2, VolumeX, Globe, ExternalLink,
  BookOpenText, NotebookPen, Library, User, ShieldCheck, LogOut, Send, SendHorizontal, PenSquare,
  CloudUpload,
  SquareChevronRight,
  SquarePen,
  Info,
  FileExclamationPoint,
  BellRing,
  Search,
  Pencil,
  Eraser,
  Keyboard,
  FileCode,
  Code,
  Download,
  QrCode,
  AlignLeft
} from "lucide-react";
import PublishModal from "@/components/website/PageSections/HomePage/Editor/PublishModal";
import QrCodeDisplayModal from "@/components/website/Common/QrCodeDisplayModal";
import { exportToPdf, exportToMarkdown, exportToPlainText } from "@/lib/export-utils";

const DB_NAME = "EditorDB";
const STORE_NAME = "Documents";
const DB_VERSION = 4;

interface EditorDocument {
  id: string;
  title: string;
  content: string;
  lastModified: number;
  pinned?: boolean;
  wasRenamed?: boolean;
  publishedUrl?: string;
}

interface PublishedPage {
  id: string;
  customUrl: string;
  title?: string | null;
  isEditable: boolean;
  expiresAt: string | null;
  oneTimeView?: boolean;
  pinned?: boolean;
}

const THEMES = [
  { id: "light", name: "Light Mode", color: "#ffffff" },
  { id: "dark", name: "Dark Mode", color: "#121212" },
  { id: "sepia", name: "Sepia Paper", color: "#f4ecd8" },
  { id: "midnight", name: "Midnight Sky", color: "#0f172a" },
  { id: "forest", name: "Forest Deep", color: "#111b1a" },
  { id: "ocean", name: "Ocean Depths", color: "#061e26" },
  { id: "rose", name: "Rose Noir", color: "#1c1114" },
  { id: "coffee", name: "Coffee House", color: "#1a1614" },
];

const FONTS = [
  { id: "draft", name: "Draft Sans" },
  { id: "classic", name: "Classic Serif" },
  { id: "modern", name: "Modern Mono" },
];

const DRAW_COLORS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#111827"];

const PRODUCT_UPDATES = [
  {
    date: "2026-07-15",
    area: "Published Page",
    title: "Published page header and actions refreshed",
    body: "Refined the published page controls, improved mobile copy behavior, and added a quicker path back to creating a new draft.",
  },
  {
    date: "2026-07-14",
    area: "Publishing",
    title: "Live update workflow improved",
    body: "Made it easier to update an already linked published page directly from the editor.",
  },
  {
    date: "2026-07-13",
    area: "Security",
    title: "Protected page experience upgraded",
    body: "Improved the unlock flow for protected pages with cleaner feedback and presentation.",
  },
  {
    date: "2026-07-12",
    area: "Editor",
    title: "Translation and collaboration polish",
    body: "Expanded selected-text tools and improved sync behavior for editable shared pages.",
  },
];

// --- DATABASE HELPERS ---
const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e: IDBVersionChangeEvent) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const fetchAllDocs = async (): Promise<EditorDocument[]> => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    return new Promise((resolve) => {
      request.onsuccess = () => {
        const docs = (request.result as EditorDocument[]).sort((a, b) => {
          if (a.pinned && !b.pinned) return -1;
          if (!a.pinned && b.pinned) return 1;
          return b.lastModified - a.lastModified;
        });
        resolve(docs);
      };
      request.onerror = () => resolve([]);
    });
  } catch (err) { return []; }
};

const getDocument = async (id: string): Promise<EditorDocument | null> => {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    return null;
  }
};

const updateDocInDB = async (id: string, updates: Partial<EditorDocument>): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const data = { ...getReq.result, ...updates, lastModified: Date.now() };
      store.put(data);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const createDocInDB = async (title: string): Promise<EditorDocument> => {
  const db = await openDB();
  const id = crypto.randomUUID();
  const now = Date.now();
  const newDoc: EditorDocument = { id, title, content: "", lastModified: now, pinned: false, wasRenamed: false };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.add(newDoc);
    tx.oncomplete = () => resolve(newDoc);
    tx.onerror = () => reject(tx.error);
  });
};

const removeDocFromDB = async (id: string): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const isDocEmpty = (doc: EditorDocument): boolean => {
  let content = doc.content || "";
  if (typeof window !== "undefined") {
    const activeIdInStorage = localStorage.getItem("active_doc_id");
    if (doc.id === activeIdInStorage) {
      const editorEl = document.querySelector('[contenteditable="true"]');
      if (editorEl) {
        content = editorEl.innerHTML || "";
      }
    }
  }
  if (!content || !content.trim()) return true;
  if (typeof window !== "undefined") {
    const parsed = new DOMParser().parseFromString(content, "text/html");
    const text = parsed.body.textContent || "";
    const hasMedia = parsed.body.querySelector("img, svg, canvas, iframe, video, audio") !== null;
    return text.trim() === "" && !hasMedia;
  }
  const text = content.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  return text === "";
};


const restoreDocsToDB = async (remoteDocs: EditorDocument[]): Promise<{ restoredCount: number; activeId: string | null }> => {
  if (remoteDocs.length === 0) return { restoredCount: 0, activeId: null };

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    let restoredCount = 0;
    let activeId: string | null = null;
    let newestRestoredAt = 0;

    const sanitizeDoc = (doc: EditorDocument): EditorDocument => ({
      id: String(doc.id),
      title: String(doc.title || "Note"),
      content: String(doc.content || ""),
      lastModified: Number(doc.lastModified || Date.now()),
      pinned: Boolean(doc.pinned),
      wasRenamed: Boolean(doc.wasRenamed),
      ...(doc.publishedUrl ? { publishedUrl: String(doc.publishedUrl) } : {}),
    });

    remoteDocs.forEach((remoteDoc) => {
      if (!remoteDoc?.id) return;
      const doc = sanitizeDoc(remoteDoc);
      const getReq = store.get(doc.id);
      getReq.onsuccess = () => {
        const localDoc = getReq.result as EditorDocument | undefined;
        if (!localDoc || Number(doc.lastModified || 0) >= Number(localDoc.lastModified || 0)) {
          store.put(doc);
          restoredCount += 1;
          if (doc.lastModified > newestRestoredAt) {
            activeId = doc.id;
            newestRestoredAt = doc.lastModified;
          }
        }
      };
    });

    tx.oncomplete = () => resolve({ restoredCount, activeId });
    tx.onerror = () => reject(tx.error);
  });
};

const formatTime = (timestamp: number) => {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
};

const ShortcutHint = ({ children }: { children: string }) => (
  <span className="text-[10px] opacity-40 font-mono border border-[var(--border-color)] px-1.5 py-0.5 rounded ml-auto group-hover:opacity-70 transition-opacity uppercase">
    {children}
  </span>
);

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const isHomeRoute = pathname === "/";
  const isTypingRoute = pathname === "/typing-test";
  const [theme, setTheme] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("app-theme") || "light" : "light"));
  const [showCounter, setShowCounter] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("show-counter") !== "false" : true));
  const [currentFont, setCurrentFont] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("font-style") || "draft" : "draft"));
  const [soundEnabled, setSoundEnabled] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("typewriter-sound") === "true" : false));

  const [wordCount, setWordCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showSubscribeModal, setShowSubscribeModal] = useState(false);
  const [showSubscribeSuccessModal, setShowSubscribeSuccessModal] = useState(false);
  const [showUpdatesModal, setShowUpdatesModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [profileStep, setProfileStep] = useState<"email" | "otp" | "pending">("email");
  const [profileEmail, setProfileEmail] = useState("");
  const [subscribeEmail, setSubscribeEmail] = useState("");
  const [subscribeError, setSubscribeError] = useState("");
  const [isSubscribeSubmitting, setIsSubscribeSubmitting] = useState(false);
  const [profileOtp, setProfileOtp] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileDevCode, setProfileDevCode] = useState("");
  const [isProfileSubmitting, setIsProfileSubmitting] = useState(false);
  const [backupEmail, setBackupEmail] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("backup-email") || "" : ""));
  const [backupEnabled, setBackupEnabled] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("backup-enabled") === "true" : false));
  const [isBackupSyncing, setIsBackupSyncing] = useState(false);
  const [lastBackupSyncAt, setLastBackupSyncAt] = useState<string | null>(() => (typeof window !== "undefined" ? localStorage.getItem("backup-last-sync") : null));
  const [sidebarSearch, setSidebarSearch] = useState("");
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [documents, setDocuments] = useState<EditorDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [menuView, setMenuView] = useState("main");
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [drawColor, setDrawColor] = useState("#ef4444");
  const [drawMode, setDrawMode] = useState<"draw" | "erase">("draw");
  const [showDrawPalette, setShowDrawPalette] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [renameModal, setRenameModal] = useState<{ isOpen: boolean; id: string; currentTitle: string; isPublished?: boolean }>({ isOpen: false, id: "", currentTitle: "", isPublished: false });
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    id: string;
    type: "draft" | "published";
    title?: string;
  }>({ isOpen: false, id: "", type: "draft", title: "" });
  const [pubActionsModal, setPubActionsModal] = useState<{ isOpen: boolean; page: PublishedPage | null; top: number; left: number }>({ isOpen: false, page: null, top: 0, left: 0 });
  const [newTitleValue, setNewTitleValue] = useState("");
  const [toast, setToast] = useState<{ show: boolean; message: string; type: "success" | "info" }>({ show: false, message: "", type: "success" });
  const [qrDisplayModal, setQrDisplayModal] = useState<{ isOpen: boolean; url: string; title: string }>({ isOpen: false, url: "", title: "" });
  const [exportModal, setExportModal] = useState<{ isOpen: boolean; docId: string; title: string; content: string }>({ isOpen: false, docId: "", title: "", content: "" });

  // Publish Modal States
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [publishContent, setPublishContent] = useState("");
  const isProfileEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileEmail.trim());
  const isSubscribeEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subscribeEmail.trim());
  const isProfileOtpValid = /^\d{6}$/.test(profileOtp);

  const updateOtpDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    const otp = profileOtp.padEnd(6, " ").slice(0, 6).split("");
    otp[index] = digit || " ";
    const newOtp = otp.join("");
    setProfileOtp(newOtp);
    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    const cleanOtp = newOtp.replace(/\s/g, "");
    if (/^\d{6}$/.test(cleanOtp)) {
      handleVerifyProfileEmail(cleanOtp);
    }
  };

  const handleOtpKeyDown = (index: number, e: ReactKeyboardEvent<HTMLInputElement>) => {
    const otp = profileOtp.padEnd(6, " ").slice(0, 6).split("");

    if (e.key === "Enter") {
      e.preventDefault();
      if (isProfileOtpValid) handleVerifyProfileEmail();
      return;
    }

    if (e.key === "Backspace") {
      e.preventDefault();
      if (otp[index] !== " ") {
        otp[index] = " ";
        setProfileOtp(otp.join(""));
        return;
      }
      if (index > 0) {
        otp[index - 1] = " ";
        setProfileOtp(otp.join(""));
        otpInputRefs.current[index - 1]?.focus();
      }
      return;
    }

    if (e.key === "Delete") {
      e.preventDefault();
      otp[index] = " ";
      setProfileOtp(otp.join(""));
      return;
    }

    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    }

    if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: ReactClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedOtp = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    setProfileOtp(pastedOtp.padEnd(6, " "));
    otpInputRefs.current[Math.min(pastedOtp.length, 5)]?.focus();

    if (/^\d{6}$/.test(pastedOtp)) {
      handleVerifyProfileEmail(pastedOtp);
    }
  };

  const handleSubmitProfileEmail = async () => {
    if (!isProfileEmailValid || isProfileSubmitting) return;

    setIsProfileSubmitting(true);
    setProfileError("");
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: profileEmail.trim() }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to send verification code");
      }

      setProfileEmail(data.data?.email || profileEmail.trim());
      setProfileDevCode(data.data?.devVerificationCode || "");
      setProfileOtp("");
      setProfileStep("otp");
      showToast(data.data?.devVerificationCode ? "Dev verification code generated" : "Verification code sent to your email");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to send verification code";
      setProfileError(message);
      showToast(message, "info");
    } finally {
      setIsProfileSubmitting(false);
    }
  };

  const handleVerifyProfileEmail = async (otpCodeOverride?: string | unknown) => {
    const codeToVerify = typeof otpCodeOverride === "string" ? otpCodeOverride.trim() : profileOtp.replace(/\s/g, "");
    if (!/^\d{6}$/.test(codeToVerify) || isProfileSubmitting) return;

    setIsProfileSubmitting(true);
    setProfileError("");
    try {
      const res = await fetch("/api/subscribers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: profileEmail.trim(), code: codeToVerify }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to verify email");
      }

      localStorage.setItem("backup-email", data.data?.email || profileEmail.trim());
      setBackupEmail(data.data?.email || profileEmail.trim());
      localStorage.setItem("backup-email-verified", "true");
      if (data.data?.backupToken) {
        localStorage.setItem("backup-token", data.data.backupToken);
      }
      setProfileDevCode("");
      setProfileStep("pending");
      await restoreBackupFromCloud(data.data?.email || profileEmail.trim(), data.data?.backupToken);
      showToast("Email verified successfully");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to verify email";
      setProfileError(message);
      showToast(message, "info");
    } finally {
      setIsProfileSubmitting(false);
    }
  };


  // Tab states: 'local' (drafts) or 'published' (pages in MongoDB)
  const [sidebarTab, setSidebarTab] = useState<"local" | "published">("local");
  const [publishedPages, setPublishedPages] = useState<PublishedPage[]>([]);
  const [isPublishedLoading, setIsPublishedLoading] = useState(false);
  const normalizedSidebarSearch = sidebarSearch.trim().toLowerCase();
  const filteredDocuments = documents.filter((doc) => {
    if (!normalizedSidebarSearch) return true;
    return (
      doc.title.toLowerCase().includes(normalizedSidebarSearch) ||
      doc.content.toLowerCase().includes(normalizedSidebarSearch)
    );
  });
  const filteredPublishedPages = publishedPages.filter((page) => {
    if (!normalizedSidebarSearch) return true;
    const title = (page.title || "Note").toLowerCase();
    return (
      title.includes(normalizedSidebarSearch) ||
      page.customUrl.toLowerCase().includes(normalizedSidebarSearch)
    );
  });

  const getOrCreateWriterId = (): string => {
    if (typeof window === "undefined") return "";
    let id = localStorage.getItem("writer-id");
    if (!id) {
      const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
      let randomStr = "";
      for (let i = 0; i < 6; i++) {
        randomStr += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      id = `user-${randomStr}`;
      localStorage.setItem("writer-id", id);
    }
    return id;
  };

  const fetchPublishedPages = async () => {
    const authorId = getOrCreateWriterId();
    if (!authorId) return;

    setIsPublishedLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pages/author/${authorId}/list`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setPublishedPages(data.data);
      }
    } catch (err) {
      console.error("Failed to fetch published pages:", err);
    } finally {
      setIsPublishedLoading(false);
    }
  };

  const [activeDocPublishedUrl, setActiveDocPublishedUrl] = useState<string | null>(null);

  useEffect(() => {
    const checkActiveDoc = async () => {
      if (activeDocId) {
        const doc = await getDocument(activeDocId) as EditorDocument | null;
        if (doc?.publishedUrl) {
          setActiveDocPublishedUrl(doc.publishedUrl);
        } else {
          setActiveDocPublishedUrl(null);
        }
      } else {
        setActiveDocPublishedUrl(null);
      }
    };
    checkActiveDoc();
  }, [activeDocId, documents]);

  const handlePublishSuccess = async (customUrl?: string) => {
    if (activeDocId && customUrl) {
      try {
        await updateDocInDB(activeDocId, { publishedUrl: customUrl });
        refreshDocs(true);
      } catch (err) {
        console.error(err);
      }
    }
    fetchPublishedPages();
  };

  const updateDrawState = (
    nextEnabled: boolean,
    nextColor = drawColor,
    nextMode: "draw" | "erase" = drawMode
  ) => {
    setDrawEnabled(nextEnabled);
    setDrawColor(nextColor);
    setDrawMode(nextMode);
    window.dispatchEvent(
      new CustomEvent("editor-draw-update", {
        detail: { active: nextEnabled, color: nextColor, mode: nextMode },
      })
    );
  };

  const clearDrawings = () => {
    window.dispatchEvent(new CustomEvent("editor-draw-clear"));
  };

  const getSidebarButtonStyle = (active = false) => ({
    color: "var(--editor-text)",
    background: active ? "color-mix(in srgb, var(--editor-text) 8%, transparent)" : "transparent",
    opacity: active ? 1 : 0.75,
  });

  const toggleDrawColor = (nextColor: string) => {
    setShowDrawPalette(true);
    if (drawEnabled && drawMode === "draw" && drawColor === nextColor) {
      updateDrawState(false, nextColor, "draw");
      return;
    }

    updateDrawState(true, nextColor, "draw");
  };

  const toggleEraserMode = () => {
    setShowDrawPalette(true);
    if (drawEnabled && drawMode === "erase") {
      updateDrawState(false, drawColor, "erase");
      return;
    }

    updateDrawState(true, drawColor, "erase");
  };

  const handleTogglePinPublished = async (e: React.MouseEvent, customUrl: string, currentPinned: boolean) => {
    e.stopPropagation();
    try {
      const authorId = getOrCreateWriterId();
      const res = await fetch(`/api/pages/${customUrl}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorId, pinned: !currentPinned }),
      });
      if (res.ok) {
        fetchPublishedPages();
        showToast(currentPinned ? "Page unpinned" : "Page pinned");
      } else {
        showToast("Failed to pin page");
      }
    } catch (err) {
      console.error(err);
      showToast("Error pinning page");
    }
  };

  const handleImportPublishedPage = async (e: React.MouseEvent, page: PublishedPage) => {
    e.stopPropagation();
    await importPublishedPage(page);
  };

  const importPublishedPage = async (page: PublishedPage) => {
    try {
      const docs = await fetchAllDocs();
      const existingDoc = docs.find(d => d.publishedUrl === page.customUrl);

      const authorId = getOrCreateWriterId();
      const res = await fetch(`/api/pages/author/fetch/${page.customUrl}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorId })
      });
      const data = await res.json();
      if (!data.success || !data.data) {
        showToast("Failed to fetch page content");
        return;
      }

      if (existingDoc) {
        await updateDocInDB(existingDoc.id, {
          title: page.title || existingDoc.title || "Note",
          content: data.data.content || "",
          wasRenamed: true,
          publishedUrl: page.customUrl,
        });
        handleSwitchDoc(existingDoc.id);
        showToast("Opened latest published page for editing");
        return;
      }

      const db = await openDB();
      const id = crypto.randomUUID();
      const now = Date.now();
      const newDoc = {
        id,
        title: page.title || "Note",
        content: data.data.content || "",
        lastModified: now,
        pinned: false,
        wasRenamed: true,
        publishedUrl: page.customUrl,
      };

      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.add(newDoc);

      tx.oncomplete = () => {
        handleSwitchDoc(id);
        showToast("Opened published page for editing");
      };
    } catch (err) {
      console.error(err);
      showToast("Error importing page");
    }
  };

  const handleSyncLivePage = async () => {
    if (!activeDocId || !activeDocPublishedUrl) return;
    const doc = await getDocument(activeDocId) as EditorDocument | null;
    if (!doc) return;

    try {
      showToast("Updating live page...", "info");
      const authorId = getOrCreateWriterId();

      let activeIp = "";
      try {
        const res = await fetch('/api/sync');
        const data = await res.json();
        if (data.session) activeIp = atob(data.session);
      } catch (err) { }

      const res = await fetch(`/api/pages/${activeDocPublishedUrl}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorId,
          content: doc.content,
          title: doc.title,
          ip: activeIp || undefined
        }),
      });

      if (res.ok) {
        showToast("Live page updated successfully!");
        fetchPublishedPages();
      } else {
        showToast("Failed to update live page", "info");
      }
    } catch (err) {
      console.error(err);
      showToast("Error updating live page", "info");
    }
  };

  const openDeleteDraftModal = (id: string, title?: string) => {
    setActiveMenuId(null);
    setDeleteModal({
      isOpen: true,
      id,
      type: "draft",
      title: title || "Note",
    });
  };

  const openDeletePublishedModal = (customUrl: string, title?: string) => {
    setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 });
    setDeleteModal({
      isOpen: true,
      id: customUrl,
      type: "published",
      title: title || "Page",
    });
  };

  const openDeleteModal = (customUrl: string, title?: string) => {
    openDeletePublishedModal(customUrl, title);
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;
    if (deleteModal.type === "draft") {
      try {
        await removeDocFromDB(deleteModal.id);
        if (activeDocId === deleteModal.id) localStorage.removeItem("active_doc_id");
        setActiveMenuId(null);
        refreshDocs(true);
        if (backupEnabled) setTimeout(() => syncBackupToCloud(false), 0);
        showToast("Note deleted", "info");
      } catch (err) {
        console.error(err);
        showToast("Error deleting note", "info");
      } finally {
        setDeleteModal({ isOpen: false, id: "", type: "draft", title: "" });
      }
    } else {
      try {
        const res = await fetch(`/api/pages/${deleteModal.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          showToast("Published page deleted successfully", "info");
          fetchPublishedPages();
          if (activeDocPublishedUrl === deleteModal.id) {
            setActiveDocPublishedUrl(null);
          }
        } else {
          showToast("Failed to delete published page", "info");
        }
      } catch (err) {
        console.error(err);
        showToast("Error deleting published page", "info");
      } finally {
        setDeleteModal({ isOpen: false, id: "", type: "draft", title: "" });
      }
    }
  };

  const getActiveNoteContent = async (): Promise<{ title: string; html: string }> => {
    const editorEl = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
    const html = editorEl ? editorEl.innerHTML : "";
    const currentDoc = activeDocId ? documents.find((d) => d.id === activeDocId) : null;
    let title = currentDoc?.title || "";
    if (!title || title === "Untitled" || title === "Untitled Note" || title === "First Draft") {
      const text = editorEl ? (editorEl.textContent || "") : "";
      const firstLine = text.trim().split("\n").map((l) => l.trim()).filter(Boolean)[0];
      if (firstLine) {
        const words = firstLine.split(/\s+/).filter(Boolean);
        title = words.length > 4 ? words.slice(0, 4).join(" ") + "..." : words.join(" ");
      } else {
        title = "Note";
      }
    }
    return { title, html };
  };

  const handleExportPdf = async (customHtml?: string, customTitle?: string) => {
    setShowDropdown(false);
    setMenuView("main");
    let title = customTitle;
    let html = customHtml;
    if (html === undefined) {
      const active = await getActiveNoteContent();
      title = active.title;
      html = active.html;
    }
    if (!html || !html.trim()) {
      showToast("Note is empty", "info");
      return;
    }
    showToast("Generating PDF...", "info");
    const success = await exportToPdf(title || "Note", html);
    if (success) {
      showToast("PDF downloaded", "success");
    } else {
      showToast("Failed to generate PDF", "info");
    }
  };

  const handleExportMarkdown = async (customHtml?: string, customTitle?: string) => {
    setShowDropdown(false);
    setMenuView("main");
    let title = customTitle;
    let html = customHtml;
    if (html === undefined) {
      const active = await getActiveNoteContent();
      title = active.title;
      html = active.html;
    }
    if (!html || !html.trim()) {
      showToast("Note is empty", "info");
      return;
    }
    exportToMarkdown(title || "Note", html);
    showToast("Markdown exported (.md)", "success");
  };

  const handleExportPlainText = async (customHtml?: string, customTitle?: string) => {
    setShowDropdown(false);
    setMenuView("main");
    let title = customTitle;
    let html = customHtml;
    if (html === undefined) {
      const active = await getActiveNoteContent();
      title = active.title;
      html = active.html;
    }
    if (!html || !html.trim()) {
      showToast("Note is empty", "info");
      return;
    }
    exportToPlainText(title || "Note", html);
    showToast("Plain text exported (.txt)", "success");
  };

  const handleOpenExportModal = async (docId: string, docTitle: string) => {
    setActiveMenuId(null);
    let content = "";
    if (docId === activeDocId) {
      const editorEl = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
      content = editorEl ? editorEl.innerHTML : "";
    } else {
      const doc = await getDocument(docId);
      content = doc?.content || "";
    }
    const title = docTitle && docTitle !== "Untitled" && docTitle !== "Untitled Note" ? docTitle : "Note";
    setExportModal({
      isOpen: true,
      docId,
      title,
      content,
    });
  };

  const handleOpenPublishedExportModal = async (page: PublishedPage) => {
    setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 });
    const authorId = getOrCreateWriterId();
    let content = "";
    try {
      const res = await fetch(`/api/pages/author/fetch/${page.customUrl}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorId }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        content = data.data.content || "";
      }
    } catch (e) {
      console.error(e);
    }
    const title = page.title && page.title !== "Untitled" && page.title !== "Untitled Note" ? page.title : "Note";
    setExportModal({
      isOpen: true,
      docId: page.customUrl,
      title,
      content,
    });
  };

  useEffect(() => {
    if (showSidebar && sidebarTab === "published") {
      fetchPublishedPages();
    }
  }, [showSidebar, sidebarTab]);

  const handleOpenPublishModal = async () => {
    if (!activeDocId) return;
    const doc = await getDocument(activeDocId) as EditorDocument | null;
    if (doc) {
      setPublishContent(doc.content || "");
      setIsPublishOpen(true);
    }
  };

  const dropdownRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const syncChannel = useRef<BroadcastChannel | null>(null);
  const hasRestoredBackupRef = useRef(false);

  useEffect(() => {
    syncChannel.current = new BroadcastChannel('editor-sync');
    syncChannel.current.onmessage = (event) => {
      if (event.data?.type === 'DOCS_UPDATED') {
        refreshDocs(showSidebar);
      }
    };
    return () => syncChannel.current?.close();
  }, [showSidebar]);

  const showToast = (message: string, type: "success" | "info" = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 3000);
  };

  const openProfileBackupModal = () => {
    const savedEmail = localStorage.getItem("backup-email") || backupEmail;
    const isVerified = localStorage.getItem("backup-email-verified") === "true";
    setProfileEmail(savedEmail);
    setProfileStep(isVerified && savedEmail ? "pending" : "email");
    setProfileOtp("");
    setProfileError("");
    setProfileDevCode("");
    setIsProfileSubmitting(false);
    setShowProfileModal(true);
  };

  const openSubscribeModal = () => {
    setSubscribeEmail("");
    setSubscribeError("");
    setIsSubscribeSubmitting(false);
    setShowSubscribeSuccessModal(false);
    setShowSubscribeModal(true);
  };

  const openSearchModal = () => {
    setShowSearchModal(true);
  };

  const handleSearchDocumentSelect = (id: string) => {
    handleSwitchDoc(id);
    setShowSearchModal(false);
  };

  const handleSearchPublishedSelect = async (page: PublishedPage) => {
    await importPublishedPage(page);
    setShowSearchModal(false);
    setShowSidebar(false);
  };

  const handleSubscribeSubmit = async () => {
    if (!isSubscribeEmailValid || isSubscribeSubmitting) return;

    setIsSubscribeSubmitting(true);
    setSubscribeError("");
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: subscribeEmail.trim() }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to subscribe");
      }

      setShowSubscribeModal(false);
      setShowSubscribeSuccessModal(true);
      setSubscribeEmail("");
      showToast("Subscribed successfully");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to subscribe";
      setSubscribeError(message);
    } finally {
      setIsSubscribeSubmitting(false);
    }
  };

  const restoreBackupFromCloud = async (emailOverride?: string, tokenOverride?: string | null, showResultToast = true) => {
    if (typeof window === "undefined") return false;

    const email = emailOverride || localStorage.getItem("backup-email") || "";
    let backupToken = tokenOverride || localStorage.getItem("backup-token");
    if (!email) return false;

    try {
      if (!backupToken) {
        const tokenRes = await fetch("/api/subscribers/backup-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const tokenData = await tokenRes.json();

        if (!tokenRes.ok || !tokenData.success || !tokenData.data?.backupToken) {
          throw new Error(tokenData.message || "Could not prepare backup access");
        }

        backupToken = String(tokenData.data.backupToken);
        localStorage.setItem("backup-token", backupToken);
      }

      const res = await fetch(`/api/backups/status?email=${encodeURIComponent(email)}&backupToken=${encodeURIComponent(backupToken)}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Could not load backup");
      }

      const remoteDocs = Array.isArray(data.data?.documents) ? data.data.documents as EditorDocument[] : [];
      if (data.data?.email) {
        localStorage.setItem("backup-email", data.data.email);
        setBackupEmail(data.data.email);
      }
      if (data.data?.lastSyncedAt) {
        localStorage.setItem("backup-last-sync", data.data.lastSyncedAt);
        setLastBackupSyncAt(data.data.lastSyncedAt);
      }
      if (data.data?.isEnabled) {
        localStorage.setItem("backup-enabled", "true");
        setBackupEnabled(true);
      }

      const { restoredCount, activeId } = await restoreDocsToDB(remoteDocs);
      await refreshDocs(true);
      if (activeId) {
        localStorage.setItem("active_doc_id", activeId);
        setActiveDocId(activeId);
        window.dispatchEvent(new CustomEvent('editor-switch-doc', { detail: { id: activeId } }));
        syncChannel.current?.postMessage({ type: 'DOCS_UPDATED' });
      }
      if (showResultToast && restoredCount > 0) {
        showToast(`Restored ${restoredCount} backed up ${restoredCount === 1 ? "draft" : "drafts"}`);
      }
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load backup";
      if (showResultToast) showToast(message, "info");
      return false;
    }
  };

  const syncBackupToCloud = async (showSuccessToast = false, forceEnable = false) => {
    if (typeof window === "undefined" || isBackupSyncing) return false;
    if (!forceEnable && localStorage.getItem("backup-enabled") !== "true") return false;

    const email = localStorage.getItem("backup-email");
    let backupToken = localStorage.getItem("backup-token");
    const isVerified = localStorage.getItem("backup-email-verified") === "true";

    if (!email || !isVerified) {
      showToast("Verify your email before enabling backup", "info");
      return false;
    }

    setIsBackupSyncing(true);
    try {
      if (!backupToken) {
        const tokenRes = await fetch("/api/subscribers/backup-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const tokenData = await tokenRes.json();

        if (!tokenRes.ok || !tokenData.success || !tokenData.data?.backupToken) {
          throw new Error(tokenData.message || "Could not prepare backup access");
        }

        backupToken = String(tokenData.data.backupToken);
        localStorage.setItem("backup-token", backupToken);
      }

      const docs = await fetchAllDocs();
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          backupToken,
          isEnabled: true,
          documents: docs,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Backup sync failed");
      }

      const syncedAt = data.data?.lastSyncedAt || new Date().toISOString();
      if (data.data?.email) {
        localStorage.setItem("backup-email", data.data.email);
        setBackupEmail(data.data.email);
      }
      localStorage.setItem("backup-last-sync", syncedAt);
      setLastBackupSyncAt(syncedAt);
      if (showSuccessToast) showToast("Backup synced to MongoDB");
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Backup sync failed";
      showToast(message, "info");
      return false;
    } finally {
      setIsBackupSyncing(false);
    }
  };

  const disableCloudBackup = async () => {
    if (typeof window === "undefined" || isBackupSyncing) return;

    const email = localStorage.getItem("backup-email");
    const backupToken = localStorage.getItem("backup-token");
    const isVerified = localStorage.getItem("backup-email-verified") === "true";

    if (!email || !backupToken || !isVerified) return;

    setIsBackupSyncing(true);
    try {
      await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          backupToken,
          isEnabled: false,
          documents: [],
        }),
      });
    } catch (err) {
      console.error("Failed to disable cloud backup:", err);
    } finally {
      setIsBackupSyncing(false);
    }
  };

  const handleLogoutBackupAccount = () => {
    localStorage.removeItem("backup-email");
    localStorage.removeItem("backup-token");
    localStorage.removeItem("backup-email-verified");
    localStorage.removeItem("backup-last-sync");
    localStorage.setItem("backup-enabled", "false");

    setBackupEmail("");
    setBackupEnabled(false);
    setLastBackupSyncAt(null);
    setProfileEmail("");
    setProfileOtp("");
    setProfileError("");
    setProfileDevCode("");
    setProfileStep("email");
    showToast("Logged out from backup account", "info");
  };

  const handleToggleBackup = async () => {
    if (backupEnabled) {
      localStorage.setItem("backup-enabled", "false");
      setBackupEnabled(false);
      disableCloudBackup();
      showToast("Backup turned off", "info");
      return;
    }

    localStorage.setItem("backup-enabled", "true");
    const synced = await syncBackupToCloud(true, true);
    if (synced) {
      setBackupEnabled(true);
    } else {
      localStorage.setItem("backup-enabled", "false");
    }
  };

  useEffect(() => {
    if (hasRestoredBackupRef.current) return;
    hasRestoredBackupRef.current = true;

    const email = localStorage.getItem("backup-email");
    const token = localStorage.getItem("backup-token");
    const isVerified = localStorage.getItem("backup-email-verified") === "true";
    const isLocalBackupOn = localStorage.getItem("backup-enabled") === "true";
    if (email && token && isVerified && isLocalBackupOn) {
      setBackupEmail(email);
      restoreBackupFromCloud(email, token, false);
    }
  }, []);

  useEffect(() => {
    const shouldCreateNewDoc = localStorage.getItem("create-new-doc-on-home") === "true";
    if (!shouldCreateNewDoc) return;

    localStorage.removeItem("create-new-doc-on-home");
    handleCreateNewDoc();
  }, []);

  useEffect(() => {
    if (!backupEnabled) return;

    let timeout: ReturnType<typeof setTimeout> | null = null;
    const queueBackupSync = () => {
      if (timeout) clearTimeout(timeout);
      timeout = setTimeout(() => {
        syncBackupToCloud(false);
      }, 1500);
    };

    window.addEventListener("editor-content-updated", queueBackupSync);
    return () => {
      if (timeout) clearTimeout(timeout);
      window.removeEventListener("editor-content-updated", queueBackupSync);
    };
  }, [backupEnabled, isBackupSyncing]);

  const flushCurrentEditorToDB = async () => {
    if (typeof window === "undefined") return;
    const activeId = activeDocId || localStorage.getItem("active_doc_id");
    if (!activeId) return;
    const editorEl = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
    if (editorEl) {
      const content = editorEl.innerHTML;
      if (content !== undefined) {
        try {
          const currentDoc = await getDocument(activeId);
          if (currentDoc) {
            const wasRenamed = currentDoc.wasRenamed || false;
            let nextTitle = currentDoc.title || "Note";
            if (!wasRenamed) {
              const text = editorEl.textContent || "";
              const firstLine = text.trim().split("\n").map((l) => l.trim()).filter(Boolean)[0];
              if (firstLine) {
                const words = firstLine.split(/\s+/).filter(Boolean);
                nextTitle = words.length > 4 ? words.slice(0, 4).join(" ") + "..." : words.join(" ");
              } else {
                nextTitle = "Note";
              }
            }
            await updateDocInDB(activeId, {
              content,
              title: nextTitle,
            });
            window.dispatchEvent(new CustomEvent('editor-content-updated'));
          }
        } catch (err) {
          console.error("Flush to DB Error in Navbar:", err);
        }
      }
    }
  };

  const refreshDocs = async (keepSidebarOpen = false) => {
    const docs = await fetchAllDocs();
    setDocuments(docs);
    const savedActiveId = localStorage.getItem("active_doc_id");
    if (docs.length === 0) {
      handleCreateNewDoc("First Draft", false);
    } else if (!savedActiveId || !docs.find(d => d.id === savedActiveId)) {
      setActiveDocId(docs[0].id);
      localStorage.setItem("active_doc_id", docs[0].id);
    } else {
      setActiveDocId(savedActiveId);
    }
  };

  const handleCreateNewDoc = async (title = "Note", navigateToEditor = true) => {
    try {
      await flushCurrentEditorToDB();
      const docs = await fetchAllDocs();
      const currentDoc = activeDocId ? docs.find((d) => d.id === activeDocId) : null;
      if (currentDoc && isDocEmpty(currentDoc)) {
        await handleSwitchDoc(currentDoc.id, false, navigateToEditor);
        return;
      }
      const newDoc = await createDocInDB(title);
      await handleSwitchDoc(newDoc.id, false, navigateToEditor);
      if (backupEnabled) setTimeout(() => syncBackupToCloud(false), 0);
    } catch (err) { console.error(err); }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      await removeDocFromDB(id);
      if (activeDocId === id) localStorage.removeItem("active_doc_id");
      setActiveMenuId(null);
      refreshDocs(true);
      if (backupEnabled) setTimeout(() => syncBackupToCloud(false), 0);
      showToast("Document deleted", "info");
    } catch (err) { console.error(err); }
  };

  const handleTogglePin = async (id: string, currentPinned: boolean) => {
    try {
      await updateDocInDB(id, { pinned: !currentPinned });
      setActiveMenuId(null);
      refreshDocs(true);
      if (backupEnabled) setTimeout(() => syncBackupToCloud(false), 0);
      showToast(currentPinned ? "Document unpinned" : "Document pinned");
    } catch (err) { console.error(err); }
  };

  const handleOpenRenameModal = (id: string, title: string) => {
    setRenameModal({ isOpen: true, id, currentTitle: title });
    setNewTitleValue(title);
    setActiveMenuId(null);
  };

  const handleSaveRename = async () => {
    if (newTitleValue.trim() && newTitleValue !== renameModal.currentTitle) {
      try {
        if (renameModal.isPublished) {
          const authorId = getOrCreateWriterId();
          const res = await fetch(`/api/pages/${renameModal.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ authorId, title: newTitleValue.trim() }),
          });
          if (res.ok) {
            setRenameModal({ isOpen: false, id: "", currentTitle: "" });
            fetchPublishedPages();
            showToast("Published page title updated");
          } else {
            showToast("Failed to update title");
          }
        } else {
          await updateDocInDB(renameModal.id, { title: newTitleValue.trim(), wasRenamed: true });
          setRenameModal({ isOpen: false, id: "", currentTitle: "" });
          refreshDocs(true);
          if (backupEnabled) setTimeout(() => syncBackupToCloud(false), 0);
          showToast("Title updated");
        }
      } catch (err) { console.error(err); }
    } else {
      setRenameModal({ isOpen: false, id: "", currentTitle: "" });
    }
  };

  const handleSwitchDoc = async (id: string, keepSidebarOpen = false, navigateToEditor = true) => {
    if (activeDocId && activeDocId !== id) {
      await flushCurrentEditorToDB();
    }
    setActiveDocId(id);
    localStorage.setItem("active_doc_id", id);
    window.dispatchEvent(new CustomEvent('editor-switch-doc', { detail: { id } }));
    syncChannel.current?.postMessage({ type: 'DOCS_UPDATED' });
    if (!keepSidebarOpen) setShowSidebar(false);
    if (navigateToEditor && pathname !== "/") {
      router.push("/");
      return;
    }
    refreshDocs(keepSidebarOpen);
  };

  const changeTheme = (newTheme: string, e?: React.MouseEvent) => {
    const performChange = () => {
      setTheme(newTheme);
      localStorage.setItem("app-theme", newTheme);

      if (newTheme === 'dark') {
        document.documentElement.classList.add('dark');
        document.documentElement.removeAttribute('data-theme');
      } else if (newTheme === 'light') {
        document.documentElement.classList.remove('dark');
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.setAttribute('data-theme', newTheme);
      }
    };

    if (!document.startViewTransition || !e) {
      performChange();
      setShowDropdown(false);
      setMenuView("main");
      return;
    }

    const x = e.clientX;
    const y = e.clientY;
    const endRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    const transition = document.startViewTransition(() => {
      performChange();
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`] },
        { duration: 500, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
      );
    });

    setShowDropdown(false);
    setMenuView("main");
  };

  const toggleSound = () => {
    const newVal = !soundEnabled;
    setSoundEnabled(newVal);
    localStorage.setItem("typewriter-sound", String(newVal));
    window.dispatchEvent(new CustomEvent("editor-sound-update", { detail: newVal }));
  };

  const changeFont = (font: string) => {
    setCurrentFont(font);
    localStorage.setItem("font-style", font);
    window.dispatchEvent(new CustomEvent("font-style-update", { detail: font }));
    setShowDropdown(false);
    setMenuView("main");
  };

  useEffect(() => {
    // Initial theme apply
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (theme !== 'light') {
      document.documentElement.setAttribute('data-theme', theme);
    }

    const dataTimer = setTimeout(() => refreshDocs(showSidebar), 0);
    const handleWordCount = (e: Event) => setWordCount((e as CustomEvent).detail || 0);
    const handleTitleUpdate = () => refreshDocs(showSidebar);

    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
        setMenuView("main");
      }
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node) && showSidebar) {
        if (!(event.target as HTMLElement).closest('.doc-menu-container')) {
          setShowSidebar(false);
        }
      }
      if (!(event.target as HTMLElement).closest('.doc-menu-container')) {
        setActiveMenuId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (renameModal.isOpen) {
        if (e.key === "Escape") setRenameModal({ isOpen: false, id: "", currentTitle: "" });
        return;
      }
      if (
        (e.target as HTMLElement).isContentEditable ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      ) return;
      const key = e.key.toLowerCase();
      if (key === "n" && e.shiftKey) { e.preventDefault(); handleCreateNewDoc(); }
      if (key === "m" && e.shiftKey) { e.preventDefault(); setShowSidebar(true); refreshDocs(true); }
      if (key === "escape") {
        setShowDropdown(false);
        setShowSidebar(false);
        setMenuView("main");
        setActiveMenuId(null);
      }
    };

    window.addEventListener("word-count-update", handleWordCount);
    window.addEventListener("title-updated", handleTitleUpdate);
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    // Prevent body scroll when sidebar is open (Mobile fix)
    if (showSidebar) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      clearTimeout(dataTimer);
      document.body.style.overflow = "unset";
      window.removeEventListener("word-count-update", handleWordCount);
      window.removeEventListener("title-updated", handleTitleUpdate);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showSidebar, theme, renameModal]);

  return (
    <>
      {/* Global Toast */}
      {toast.show && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[300] animate-in fade-in slide-in-from-bottom-5 duration-300 pointer-events-none">
          <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-white/80 dark:bg-[#1a1a1a]/80 backdrop-blur-xl border border-gray-100 dark:border-white/10 shadow-2xl">
            <div className={`w-2 h-2 rounded-full ${toast.type === 'success' ? 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]' : 'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]'}`} />
            <span className="text-[13px] font-medium text-[var(--editor-text)] whitespace-nowrap">{toast.message}</span>
            <Check size={14} className={toast.type === 'success' ? 'text-green-500' : 'text-blue-500'} />
          </div>
        </div>
      )}

      {showSidebar && <div className="fixed inset-0 bg-black/10 dark:bg-black/40 backdrop-blur-xl z-[90] transition-all duration-300" />}

      {showSubscribeModal && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center px-5 animate-in fade-in duration-200">
          <button
            className="absolute inset-0 bg-black/10 backdrop-blur-[2px] cursor-default"
            onClick={() => setShowSubscribeModal(false)}
            aria-label="Close subscribe modal"
          />
          <div
            className="relative w-full max-w-[390px] overflow-hidden rounded-2xl border p-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200 sm:p-6"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
              color: "var(--editor-text)",
            }}
          >
            <button
              onClick={() => setShowSubscribeModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 opacity-45 transition-opacity hover:opacity-100 cursor-pointer"
              aria-label="Close modal"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
            <div className="flex items-start gap-4 pr-8">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  background: "color-mix(in srgb, var(--editor-text) 7%, transparent)",
                  borderColor: "var(--border-color)",
                }}
              >
                <BellRing size={19} strokeWidth={1.8} />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight">Subscribe to Blank Notes</h2>
                <p className="mt-1.5 text-[13px] leading-5 opacity-60">
                  Get updates, announcements, and new feature news directly in your inbox.
                </p>
              </div>
            </div>
            <div
              className="mt-5 rounded-xl border px-4 py-3 text-[12px] leading-5"
              style={{
                background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                borderColor: "var(--border-color)",
              }}
            >
              Enter your email address to join our subscriber list.
            </div>
            <label className="mt-6 block text-[12px] font-semibold opacity-60" htmlFor="subscribe-email">
              Email address
            </label>
            <input
              id="subscribe-email"
              type="email"
              autoFocus
              value={subscribeEmail}
              onChange={(e) => {
                setSubscribeEmail(e.target.value);
                setSubscribeError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && isSubscribeEmailValid) handleSubscribeSubmit();
              }}
              placeholder="you@example.com"
              className="mt-2 w-full rounded-xl border px-4 py-3 text-[14px] outline-none transition-colors focus:border-current"
              style={{
                background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                borderColor: "var(--border-color)",
                color: "var(--editor-text)",
              }}
            />
            {subscribeError && (
              <p className="mt-2 text-[12px] font-semibold text-red-500">{subscribeError}</p>
            )}
            <button
              type="button"
              disabled={!isSubscribeEmailValid || isSubscribeSubmitting}
              onClick={handleSubscribeSubmit}
              className="mt-4 w-full rounded-xl py-3 text-[14px] font-bold transition-all active:scale-[0.98] disabled:scale-100 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
              style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
            >
              {isSubscribeSubmitting ? "Submitting..." : "Subscribe"}
            </button>
          </div>
        </div>
      )}

      {showSubscribeSuccessModal && (
        <div className="fixed inset-0 z-[215] flex items-center justify-center px-5 animate-in fade-in duration-200">
          <button
            className="absolute inset-0 bg-black/10 backdrop-blur-[2px] cursor-default"
            onClick={() => setShowSubscribeSuccessModal(false)}
            aria-label="Close subscribe success modal"
          />
          <div
            className="relative w-full max-w-[380px] overflow-hidden rounded-2xl border p-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200 sm:p-6"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
              color: "var(--editor-text)",
            }}
          >
            <button
              onClick={() => setShowSubscribeSuccessModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 opacity-45 transition-opacity hover:opacity-100 cursor-pointer"
              aria-label="Close modal"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
            <div className="flex items-start gap-4 pr-8">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  background: "color-mix(in srgb, var(--accent-color) 12%, transparent)",
                  borderColor: "var(--border-color)",
                }}
              >
                <Check size={20} strokeWidth={2} className="text-green-500" />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight">Subscription successful</h2>
                <p className="mt-1.5 text-[13px] leading-5 opacity-60">
                  Your email has been added successfully. We will keep you updated with important news and feature releases.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSubscribeSuccessModal(false)}
              className="mt-6 w-full rounded-xl py-3 text-[14px] font-bold transition-all active:scale-[0.98] cursor-pointer"
              style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {showUpdatesModal && (
        <div className="fixed inset-0 z-[216] flex items-center justify-center px-5 py-8 animate-in fade-in duration-200">
          <button
            className="absolute inset-0 bg-black/10 backdrop-blur-[2px] cursor-default"
            onClick={() => setShowUpdatesModal(false)}
            aria-label="Close updates modal"
          />
          <div
            className="relative w-full max-w-[720px] overflow-hidden rounded-2xl border p-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200 sm:p-6"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
              color: "var(--editor-text)",
            }}
          >
            <button
              onClick={() => setShowUpdatesModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 opacity-45 transition-opacity hover:opacity-100 cursor-pointer"
              aria-label="Close modal"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
            <div className="flex items-start gap-4 pr-8">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  background: "color-mix(in srgb, var(--editor-text) 7%, transparent)",
                  borderColor: "var(--border-color)",
                }}
              >
                <Clock size={18} strokeWidth={1.8} />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight">Recent Updates</h2>
                <p className="mt-1.5 text-[13px] leading-5 opacity-60">
                  See what changed, when it changed, and which part of Blank Notes was updated.
                </p>
              </div>
            </div>
            <div className="mt-5 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              {PRODUCT_UPDATES.map((item) => (
                <div
                  key={`${item.date}-${item.title}`}
                  className="rounded-2xl border p-4"
                  style={{
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                    borderColor: "var(--border-color)",
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-45">{item.date}</span>
                    <span
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      style={{ background: "color-mix(in srgb, var(--editor-text) 6%, transparent)" }}
                    >
                      {item.area}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[15px] font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-6 opacity-70">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showSearchModal && (
        <div className="fixed inset-0 z-[212] flex items-start justify-center px-5 pt-20 sm:pt-24 animate-in fade-in duration-200">
          <button
            className="absolute inset-0 bg-black/10 backdrop-blur-[2px] cursor-default"
            onClick={() => setShowSearchModal(false)}
            aria-label="Close search modal"
          />
          <div
            className="relative w-full max-w-[560px] overflow-hidden rounded-2xl border p-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200 sm:p-6"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
              color: "var(--editor-text)",
            }}
          >
            <button
              onClick={() => setShowSearchModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 opacity-45 transition-opacity hover:opacity-100 cursor-pointer"
              aria-label="Close modal"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
            <div className="flex items-start gap-4 pr-8">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  background: "color-mix(in srgb, var(--editor-text) 7%, transparent)",
                  borderColor: "var(--border-color)",
                }}
              >
                <Search size={18} strokeWidth={1.8} />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight">Search {sidebarTab === "local" ? "drafts" : "published pages"}</h2>
                <p className="mt-1.5 text-[13px] leading-5 opacity-60">
                  {sidebarTab === "local"
                    ? "Find drafts by title or content."
                    : "Find published pages by title or short URL."}
                </p>
              </div>
            </div>
            <div
              className="mt-5 flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-[0_14px_30px_rgba(0,0,0,0.04)]"
              style={{
                background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                borderColor: "var(--border-color)",
              }}
            >
              <Search size={15} className="shrink-0 opacity-45" />
              <input
                type="text"
                autoFocus
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder={sidebarTab === "local" ? "Search your drafts..." : "Search published pages..."}
                className="w-full bg-transparent text-[13px] outline-none placeholder:opacity-40"
                style={{ color: "var(--editor-text)" }}
              />
              {sidebarSearch && (
                <button
                  onClick={() => setSidebarSearch("")}
                  className="shrink-0 cursor-pointer rounded-full opacity-35 transition-opacity hover:opacity-100"
                  style={{ color: "var(--editor-text)" }}
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <div
              className="mt-4 rounded-xl border px-4 py-3 text-[12px] leading-5 opacity-65"
              style={{
                background: "color-mix(in srgb, var(--editor-text) 3%, transparent)",
                borderColor: "var(--border-color)",
              }}
            >
              {sidebarTab === "local"
                ? `${filteredDocuments.length} draft${filteredDocuments.length === 1 ? "" : "s"} matched your search.`
                : `${filteredPublishedPages.length} page${filteredPublishedPages.length === 1 ? "" : "s"} matched your search.`}
            </div>
            <div className="mt-4 max-h-[300px] overflow-y-auto no-scrollbar pr-1">
              {sidebarTab === "local" ? (
                filteredDocuments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed px-4 py-10 text-center opacity-45" style={{ borderColor: "var(--border-color)" }}>
                    <Search size={20} className="mx-auto mb-3" />
                    <span className="block text-[12px] font-bold">No drafts found</span>
                    <span className="mt-1 block text-[10px] leading-relaxed">Try another title or keyword.</span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {filteredDocuments.map((doc) => (
                      <button
                        key={doc.id}
                        onClick={() => handleSearchDocumentSelect(doc.id)}
                        className="w-full rounded-2xl border px-4 py-3 text-left transition-all hover:opacity-85 cursor-pointer"
                        style={{
                          background: activeDocId === doc.id ? "color-mix(in srgb, var(--editor-text) 6%, transparent)" : "color-mix(in srgb, var(--editor-text) 3%, transparent)",
                          borderColor: "var(--border-color)",
                          color: "var(--editor-text)",
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <FileText size={15} className="mt-0.5 shrink-0 opacity-55" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold">{doc.title}</p>
                            <p className="mt-1 text-[10px] opacity-45">{formatTime(doc.lastModified)}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : filteredPublishedPages.length === 0 ? (
                <div className="rounded-2xl border border-dashed px-4 py-10 text-center opacity-45" style={{ borderColor: "var(--border-color)" }}>
                  <Search size={20} className="mx-auto mb-3" />
                  <span className="block text-[12px] font-bold">No published page found</span>
                  <span className="mt-1 block text-[10px] leading-relaxed">Try another page title or short URL.</span>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {filteredPublishedPages.map((page) => (
                    <button
                      key={page.customUrl}
                      onClick={() => handleSearchPublishedSelect(page)}
                      className="w-full rounded-2xl border px-4 py-3 text-left transition-all hover:opacity-85 cursor-pointer"
                      style={{
                        background: "color-mix(in srgb, var(--editor-text) 3%, transparent)",
                        borderColor: "var(--border-color)",
                        color: "var(--editor-text)",
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <Globe size={15} className="mt-0.5 shrink-0 text-indigo-500 opacity-80" />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold">{page.title && page.title !== "Untitled" && page.title !== "Untitled Note" ? page.title : "Note"}</p>
                          <p className="mt-1 truncate text-[10px] opacity-45">/{page.customUrl}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showProfileModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center px-5 animate-in fade-in duration-200">
          <button
            className="absolute inset-0 bg-black/10 backdrop-blur-[2px] cursor-default"
            onClick={() => setShowProfileModal(false)}
            aria-label="Close profile sign in"
          />
          <div
            className="relative w-full max-w-[380px] overflow-hidden rounded-2xl border p-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)] animate-in zoom-in-95 duration-200 sm:p-6"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
              color: "var(--editor-text)",
            }}
          >
            <button
              onClick={() => setShowProfileModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 opacity-45 transition-opacity hover:opacity-100 cursor-pointer"
              aria-label="Close modal"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
            {profileStep === "email" ? (
              <>
                <div className="flex items-start gap-4 pr-8">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      background: "color-mix(in srgb, var(--editor-text) 7%, transparent)",
                      borderColor: "var(--border-color)",
                    }}
                  >
                    <User size={19} strokeWidth={1.8} />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-tight">Back up your work</h2>
                    <p className="mt-1.5 text-[13px] leading-5 opacity-60">
                      Sign in with email to save drafts, published pages, and recover them on any device.
                    </p>
                  </div>
                </div>
                <div
                  className="mt-5 rounded-xl border px-4 py-3 text-[12px] leading-5"
                  style={{
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                    borderColor: "var(--border-color)",
                  }}
                >
                  Your local writing stays here. Email backup keeps it safer for later.
                </div>
                <label className="mt-6 block text-[12px] font-semibold opacity-60" htmlFor="profile-email">
                  Your email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  autoFocus
                  value={profileEmail}
                  onChange={(e) => {
                    setProfileEmail(e.target.value);
                    setProfileError("");
                    setProfileDevCode("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && isProfileEmailValid) handleSubmitProfileEmail();
                  }}
                  placeholder="you@example.com"
                  className="mt-2 w-full rounded-xl border px-4 py-3 text-[14px] outline-none transition-colors focus:border-current"
                  style={{
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                    borderColor: "var(--border-color)",
                    color: "var(--editor-text)",
                  }}
                />
                {profileError && (
                  <p className="mt-2 text-[12px] font-semibold text-red-500">{profileError}</p>
                )}
                <button
                  type="button"
                  disabled={!isProfileEmailValid || isProfileSubmitting}
                  onClick={handleSubmitProfileEmail}
                  className="mt-4 w-full rounded-xl py-3 text-[14px] font-bold transition-all active:scale-[0.98] disabled:scale-100 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                  style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
                >
                  {isProfileSubmitting ? "Sending code..." : "Continue"}
                </button>
              </>
            ) : profileStep === "otp" ? (
              <>
                <div className="flex items-start gap-4 pr-8">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      background: "color-mix(in srgb, var(--editor-text) 7%, transparent)",
                      borderColor: "var(--border-color)",
                    }}
                  >
                    <ShieldCheck size={20} strokeWidth={1.8} />
                  </div>
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-tight">Enter verification code</h2>
                    <p className="mt-1.5 text-[13px] leading-5 opacity-60">
                      We sent a 6-digit code to <span className="font-semibold opacity-90">{profileEmail}</span>.
                    </p>
                  </div>
                </div>
                {profileDevCode && (
                  <div
                    className="mt-5 flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-[12px] leading-5"
                    style={{
                      background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                      borderColor: "var(--border-color)",
                    }}
                  >
                    <div>
                      Test OTP:{" "}
                      <span className="font-mono text-[14px] font-bold tracking-[0.2em]">{profileDevCode}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOtp(profileDevCode);
                        handleVerifyProfileEmail(profileDevCode);
                      }}
                      className="shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-100 cursor-pointer"
                      style={{ borderColor: "var(--border-color)" }}
                    >
                      Auto Fill
                    </button>
                  </div>
                )}
                <label className="mt-6 block text-[12px] font-semibold opacity-60" htmlFor="profile-otp">
                  Your OTP
                </label>
                <div className="mt-2 grid grid-cols-6 gap-2" id="profile-otp">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <input
                      key={index}
                      ref={(node) => {
                        otpInputRefs.current[index] = node;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoFocus={index === 0}
                      maxLength={1}
                      value={profileOtp[index] === " " ? "" : profileOtp[index] || ""}
                      onChange={(e) => {
                        setProfileError("");
                        updateOtpDigit(index, e.target.value);
                      }}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      onPaste={handleOtpPaste}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label={`OTP digit ${index + 1}`}
                      className="aspect-square w-full rounded-xl border text-center font-mono text-[20px] font-semibold outline-none transition-colors focus:border-current"
                      style={{
                        background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                        borderColor: "var(--border-color)",
                        color: "var(--editor-text)",
                      }}
                    />
                  ))}
                </div>
                {profileError && (
                  <p className="mt-2 text-[12px] font-semibold text-red-500">{profileError}</p>
                )}
                <button
                  type="button"
                  disabled={!isProfileOtpValid || isProfileSubmitting}
                  onClick={() => handleVerifyProfileEmail()}
                  className="mt-4 w-full rounded-xl py-3 text-[14px] font-bold transition-all active:scale-[0.98] disabled:scale-100 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                  style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
                >
                  {isProfileSubmitting ? "Verifying..." : "Verify and continue"}
                </button>
                <div className="mt-4 flex items-center justify-between text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileError("");
                      setProfileDevCode("");
                      setProfileStep("email");
                    }}
                    className="font-semibold opacity-55 transition-opacity hover:opacity-100 cursor-pointer"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={isProfileSubmitting}
                    onClick={handleSubmitProfileEmail}
                    className="font-semibold opacity-55 transition-opacity hover:opacity-100 cursor-pointer"
                  >
                    Resend code
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col items-center text-center">
                  <div
                    className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border"
                    style={{
                      background: "color-mix(in srgb, var(--editor-text) 6%, transparent)",
                      borderColor: "var(--border-color)",
                    }}
                  >
                    <ShieldCheck size={24} strokeWidth={1.8} />
                  </div>
                  <span
                    className="mb-3 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wide opacity-70"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    Verified email
                  </span>
                  {(backupEmail || profileEmail) && (
                    <span className="mb-3 max-w-[300px] truncate text-[12px] font-semibold opacity-55">
                      {backupEmail || profileEmail}
                    </span>
                  )}
                  <h2 className="text-[21px] font-semibold tracking-tight">Cloud backup</h2>
                  <p className="mt-2 max-w-[300px] text-[13px] leading-6 opacity-60">
                    Turn backup on to save all your local drafts and published draft links in MongoDB.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBackupSyncing}
                  onClick={handleToggleBackup}
                  className="mt-6 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  style={{
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                    borderColor: "var(--border-color)",
                  }}
                >
                  <span className="flex flex-col">
                    <span className="text-[13px] font-bold">{backupEnabled ? "Backup is on" : "Backup is off"}</span>
                    <span className="mt-0.5 text-[11px] opacity-50">
                      {isBackupSyncing
                        ? "Syncing..."
                        : lastBackupSyncAt
                          ? `Last synced ${new Date(lastBackupSyncAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`
                          : "Not synced yet"}
                    </span>
                  </span>
                  <span
                    className={`relative h-6 w-11 rounded-full transition-colors ${backupEnabled ? "bg-green-500" : "bg-black/20 dark:bg-white/20"}`}
                  >
                    <span
                      className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${backupEnabled ? "translate-x-6" : "translate-x-1"}`}
                    />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleLogoutBackupAccount}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border py-3 text-[14px] font-bold transition-all active:scale-[0.98] cursor-pointer"
                  style={{
                    borderColor: "var(--border-color)",
                    color: "var(--editor-text)",
                    background: "transparent",
                  }}
                >
                  <LogOut size={16} strokeWidth={1.8} />
                  Logout
                </button>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="mt-3 w-full rounded-xl py-3 text-[14px] font-bold transition-all active:scale-[0.98] cursor-pointer"
                  style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
                >
                  Done
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <aside className="fixed left-0 top-0 z-[80] hidden md:flex h-screen w-[52px] flex-col items-center border-r border-[var(--border-color)] bg-[var(--editor-bg)] text-[var(--editor-text)] shadow-[10px_0_30px_rgba(0,0,0,0.08)] transition-colors duration-300">
        <div className="flex w-full flex-col items-center gap-3 pt-3">
          <button
            onClick={() => { setShowSidebar(true); refreshDocs(true); }}
            className="group relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:opacity-90 cursor-pointer"
            style={getSidebarButtonStyle(isHomeRoute && showSidebar && sidebarTab === "local")}
            aria-label="Open sidebar"
          >
            <SquareChevronRight size={18} strokeWidth={1.7} />
            <span
              className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
              style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
            >
              Open sidebar
            </span>
          </button>
          <button
            onClick={() => handleCreateNewDoc()}
            className="group relative flex h-8 w-8 items-center justify-center rounded-lg opacity-75 transition-colors hover:opacity-100 cursor-pointer"
            style={{ color: "var(--editor-text)" }}
            aria-label="New document"
          >
            <SquarePen size={18} strokeWidth={1.7} />
            <span
              className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
              style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
            >
              New document
            </span>
          </button>
          <button
            onClick={openSearchModal}
            className="group relative flex h-8 w-8 items-center justify-center rounded-lg opacity-75 transition-colors hover:opacity-100 cursor-pointer"
            style={getSidebarButtonStyle(showSearchModal)}
            aria-label="Search"
          >
            <Search size={17} strokeWidth={1.8} />
            <span
              className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
              style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
            >
              Search
            </span>
          </button>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => {
                setShowDrawPalette(true);
                updateDrawState(!drawEnabled, drawColor, drawMode);
              }}
              className="group relative flex h-8 w-8 items-center justify-center rounded-lg opacity-75 transition-colors hover:opacity-100 cursor-pointer"
              style={{
                ...getSidebarButtonStyle(drawEnabled || showDrawPalette),
                color: drawEnabled && drawMode === "draw" ? drawColor : "var(--editor-text)",
              }}
              aria-label={drawEnabled ? "Stop drawing" : "Start drawing"}
            >
              <Pencil size={17} strokeWidth={1.8} />
              <span
                className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
                style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
              >
                {drawEnabled ? "Stop drawing" : "Start drawing"}
              </span>
            </button>
            {showDrawPalette && (
              <div
                className="flex flex-col items-center gap-2 rounded-2xl border px-2 py-2 shadow-xl"
                style={{
                  background: "color-mix(in srgb, var(--editor-bg) 88%, rgba(255,255,255,0.82) 10%)",
                  borderColor: "color-mix(in srgb, var(--border-color) 92%, transparent)",
                  backdropFilter: "blur(20px)",
                  WebkitBackdropFilter: "blur(20px)",
                }}
              >
                {DRAW_COLORS.map((color) => (
                  <button
                    key={`sidebar-draw-${color}`}
                    onClick={() => toggleDrawColor(color)}
                    className="h-5 w-5 rounded-full border transition-transform hover:scale-110 cursor-pointer"
                    style={{
                      backgroundColor: color,
                      borderColor: drawColor === color ? "var(--accent-color)" : "color-mix(in srgb, var(--border-color) 92%, transparent)",
                      boxShadow: drawColor === color ? "0 0 0 2px color-mix(in srgb, var(--accent-color) 18%, transparent)" : "none",
                    }}
                    title={`Use ${color} for drawing`}
                    aria-label={`Use ${color} for drawing`}
                  />
                ))}
                <button
                  onClick={toggleEraserMode}
                  className="flex h-7 w-7 items-center justify-center rounded-full border opacity-75 transition-colors hover:opacity-100 cursor-pointer"
                  style={{
                    color: drawMode === "erase" ? "#dc2626" : "var(--editor-text)",
                    borderColor: drawMode === "erase" ? "#dc2626" : "color-mix(in srgb, var(--border-color) 92%, transparent)",
                    background: drawMode === "erase" ? "color-mix(in srgb, #dc2626 10%, transparent)" : "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                  }}
                  title="Use eraser"
                  aria-label="Use eraser"
                >
                  <Eraser size={14} strokeWidth={1.8} />
                </button>
                <button
                  onClick={clearDrawings}
                  className="mt-1 flex h-7 w-7 items-center justify-center rounded-full border opacity-75 transition-colors hover:opacity-100 cursor-pointer"
                  style={{
                    color: "var(--editor-text)",
                    borderColor: "color-mix(in srgb, var(--border-color) 92%, transparent)",
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                  }}
                  title="Clear drawings"
                  aria-label="Clear drawings"
                >
                  <Trash2 size={14} strokeWidth={1.8} />
                </button>
                <button
                  onClick={() => setShowDrawPalette(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-full border opacity-75 transition-colors hover:opacity-100 cursor-pointer"
                  style={{
                    color: "var(--editor-text)",
                    borderColor: "color-mix(in srgb, var(--border-color) 92%, transparent)",
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                  }}
                  title="Close draw tools"
                  aria-label="Close draw tools"
                >
                  <X size={14} strokeWidth={1.8} />
                </button>
              </div>
            )}
          </div>
          <button
            onClick={handleOpenPublishModal}
            className="group relative flex h-8 w-8 items-center justify-center rounded-lg opacity-75 transition-colors hover:opacity-100 cursor-pointer"
            style={getSidebarButtonStyle(isPublishOpen)}
            aria-label="Publish"
          >
            <CloudUpload size={19} strokeWidth={1.8} />
            <span
              className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
              style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
            >
              Publish
            </span>
          </button>
          <button
            onClick={() => { setSidebarTab("published"); setShowSidebar(true); fetchPublishedPages(); }}
            className="group relative flex h-8 w-8 items-center justify-center rounded-lg opacity-75 transition-colors hover:opacity-100 cursor-pointer"
            style={getSidebarButtonStyle(isHomeRoute && showSidebar && sidebarTab === "published")}
            aria-label="Published pages"
          >
            <Send size={18} strokeWidth={1.7} />
            <span
              className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
              style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
            >
              Published pages
            </span>
          </button>
          <Link
            href="/typing-test"
            className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:opacity-100"
            style={getSidebarButtonStyle(isTypingRoute)}
            aria-label="Typing test"
          >
            <Keyboard size={17} strokeWidth={1.8} />
            <span
              className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
              style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
            >
              Typing test
            </span>
          </Link>
        </div>
        <button
          onClick={openProfileBackupModal}
          className="group relative mt-auto mb-4 flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:opacity-90 cursor-pointer"
          style={{
            color: "var(--editor-text)",
            background: showProfileModal ? "color-mix(in srgb, var(--editor-text) 8%, transparent)" : "transparent",
            border: "1px solid var(--border-color)",
            opacity: showProfileModal ? 1 : 0.75,
          }}
          aria-label="Profile"
        >
          <User size={16} strokeWidth={1.7} />
          <span
            className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border-color)] px-3 py-2 text-[12px] font-semibold opacity-0 shadow-xl backdrop-blur-xl transition-opacity group-hover:opacity-100 whitespace-nowrap"
            style={{ background: "var(--navbar-bg)", color: "var(--editor-text)" }}
          >
            Profile
          </span>
        </button>
      </aside>

      {/* Rename Modal */}
      {renameModal.isOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-[200] animate-in fade-in duration-300">
          <div className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-xl" onClick={() => setRenameModal({ isOpen: false, id: "", currentTitle: "" })} />
          <div className="relative w-full max-w-[320px] rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 duration-200" style={{ background: "var(--editor-bg)", border: "1px solid var(--border-color)" }}>
            <h3 className="text-[14px] font-bold opacity-30 mb-4 uppercase tracking-widest" style={{ color: "var(--editor-text)" }}>
              {renameModal.isPublished ? "Rename Published Page" : "Rename Draft"}
            </h3>
            <input
              autoFocus
              type="text"
              value={newTitleValue}
              onChange={(e) => setNewTitleValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveRename();
              }}
              className="w-full border-none outline-none px-4 py-3 rounded-xl text-[14px] mb-6"
              style={{ background: "color-mix(in srgb, var(--editor-text) 6%, transparent)", color: "var(--editor-text)" }}
              placeholder="Enter new title..."
            />
            <div className="flex gap-3">
              <button onClick={() => setRenameModal({ isOpen: false, id: "", currentTitle: "" })} className="flex-1 py-3 text-[13px] font-medium rounded-xl cursor-pointer transition-colors hover:opacity-80" style={{ border: "1px solid var(--border-color)", color: "var(--editor-text)" }}>Cancel</button>
              <button onClick={handleSaveRename} className="flex-1 py-3 text-[13px] font-bold rounded-xl active:scale-[0.98] transition-all cursor-pointer" style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-[200] animate-in fade-in duration-300">
          <div
            className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-xl"
            onClick={() => setDeleteModal({ isOpen: false, id: "", type: "draft", title: "" })}
          />
          <div
            className="relative w-full max-w-[340px] rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 duration-200"
            style={{ background: "var(--editor-bg)", border: "1px solid var(--border-color)" }}
          >
            <div className="flex items-center gap-3 mb-4">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-red-500"
                style={{ background: "color-mix(in srgb, #ef4444 12%, transparent)" }}
              >
                <Trash2 size={20} />
              </div>
              <div>
                <h3 className="text-[15px] font-bold" style={{ color: "var(--editor-text)" }}>
                  {deleteModal.type === "draft" ? "Delete Note?" : "Delete Published Page?"}
                </h3>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-red-500">
                  Permanent Action
                </span>
              </div>
            </div>

            <p className="text-[13px] leading-relaxed mb-6 opacity-75" style={{ color: "var(--editor-text)" }}>
              {deleteModal.type === "draft" ? (
                <>
                  Are you sure you want to delete{" "}
                  <span className="font-semibold opacity-100 underline decoration-red-400/50 underline-offset-2">
                    "{deleteModal.title && deleteModal.title.length > 25 ? deleteModal.title.slice(0, 25) + "..." : (deleteModal.title || "Note")}"
                  </span>
                  ? This note and all of its content will be permanently removed.
                </>
              ) : (
                <>
                  Are you sure you want to delete this published page from the web? The public link will no longer be accessible to anyone.
                </>
              )}
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setDeleteModal({ isOpen: false, id: "", type: "draft", title: "" })}
                className="flex-1 py-2.5 text-[13px] font-medium rounded-xl cursor-pointer transition-colors hover:opacity-80"
                style={{ border: "1px solid var(--border-color)", color: "var(--editor-text)" }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 text-[13px] font-bold rounded-xl active:scale-[0.98] transition-all cursor-pointer text-white bg-red-500 hover:bg-red-600 shadow-sm shadow-red-500/20"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export Note Modal */}
      {exportModal.isOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-[200] animate-in fade-in duration-300">
          <div
            className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-xl"
            onClick={() => setExportModal({ isOpen: false, docId: "", title: "", content: "" })}
          />
          <div
            className="relative w-full max-w-[360px] rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 duration-200"
            style={{ background: "var(--editor-bg)", border: "1px solid var(--border-color)" }}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-[16px] font-bold" style={{ color: "var(--editor-text)" }}>Export Note</h3>
                <p className="text-[12px] opacity-50 truncate max-w-[240px]" style={{ color: "var(--editor-text)" }}>
                  {exportModal.title}
                </p>
              </div>
              <button
                onClick={() => setExportModal({ isOpen: false, docId: "", title: "", content: "" })}
                className="p-1 rounded-lg opacity-40 hover:opacity-100 transition-opacity cursor-pointer"
                style={{ color: "var(--editor-text)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 my-5">
              <button
                onClick={async () => {
                  const title = exportModal.title;
                  const content = exportModal.content;
                  setExportModal({ isOpen: false, docId: "", title: "", content: "" });
                  await handleExportPdf(content, title);
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer group hover:scale-[1.01]"
                style={{ borderColor: "var(--border-color)", background: "color-mix(in srgb, var(--editor-text) 3%, transparent)" }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-red-500/10 text-red-500">
                    <FileText size={17} />
                  </div>
                  <div className="text-left">
                    <div className="text-[13px] font-semibold" style={{ color: "var(--editor-text)" }}>PDF Document</div>
                    <div className="text-[11px] opacity-45" style={{ color: "var(--editor-text)" }}>Formatted .pdf file</div>
                  </div>
                </div>
                <Download size={15} className="opacity-40 group-hover:opacity-100 transition-opacity" style={{ color: "var(--editor-text)" }} />
              </button>

              <button
                onClick={() => {
                  const title = exportModal.title;
                  const content = exportModal.content;
                  setExportModal({ isOpen: false, docId: "", title: "", content: "" });
                  handleExportMarkdown(content, title);
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer group hover:scale-[1.01]"
                style={{ borderColor: "var(--border-color)", background: "color-mix(in srgb, var(--editor-text) 3%, transparent)" }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-blue-500/10 text-blue-500">
                    <FileCode size={17} />
                  </div>
                  <div className="text-left">
                    <div className="text-[13px] font-semibold" style={{ color: "var(--editor-text)" }}>Markdown (.md)</div>
                    <div className="text-[11px] opacity-45" style={{ color: "var(--editor-text)" }}>GFM syntax with code blocks</div>
                  </div>
                </div>
                <Download size={15} className="opacity-40 group-hover:opacity-100 transition-opacity" style={{ color: "var(--editor-text)" }} />
              </button>

              <button
                onClick={() => {
                  const title = exportModal.title;
                  const content = exportModal.content;
                  setExportModal({ isOpen: false, docId: "", title: "", content: "" });
                  handleExportPlainText(content, title);
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer group hover:scale-[1.01]"
                style={{ borderColor: "var(--border-color)", background: "color-mix(in srgb, var(--editor-text) 3%, transparent)" }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/10 text-emerald-500">
                    <AlignLeft size={17} />
                  </div>
                  <div className="text-left">
                    <div className="text-[13px] font-semibold" style={{ color: "var(--editor-text)" }}>Plain Text (.txt)</div>
                    <div className="text-[11px] opacity-45" style={{ color: "var(--editor-text)" }}>Simple raw text</div>
                  </div>
                </div>
                <Download size={15} className="opacity-40 group-hover:opacity-100 transition-opacity" style={{ color: "var(--editor-text)" }} />
              </button>
            </div>

            <button
              onClick={() => setExportModal({ isOpen: false, docId: "", title: "", content: "" })}
              className="w-full py-2.5 text-[13px] font-medium rounded-xl cursor-pointer transition-colors hover:opacity-80"
              style={{ border: "1px solid var(--border-color)", color: "var(--editor-text)" }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Published Page Actions Dropdown (fixed-position to avoid sidebar overflow clipping) */}
      {(() => {
        const page = pubActionsModal.page;
        if (!pubActionsModal.isOpen || !page) return null;
        return (
          <>
            <div className="fixed inset-0 z-[150]" onClick={() => setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 })} />
            <div
              className="fixed w-44 rounded-xl shadow-2xl py-1.5 z-[160] animate-in fade-in zoom-in slide-in-from-top-1 duration-150"
              style={{ background: "var(--editor-bg)", border: "1px solid var(--border-color)", top: pubActionsModal.top, left: pubActionsModal.left }}
            >
              <button onClick={(e) => { handleTogglePinPublished(e, page.customUrl, !!page.pinned); setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 }); }} className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80" style={{ color: "var(--editor-text)" }}>
                {page.pinned ? <><PinOff size={14} className="opacity-60" /> Unpin</> : <><Pin size={14} className="opacity-60" /> Pin to top</>}
              </button>
              <button onClick={() => { setRenameModal({ isOpen: true, id: page.customUrl, currentTitle: page.title && page.title !== "Untitled" && page.title !== "Untitled Note" ? page.title : "Note", isPublished: true }); setNewTitleValue(page.title && page.title !== "Untitled" && page.title !== "Untitled Note" ? page.title : "Note"); setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 }); }} className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80" style={{ color: "var(--editor-text)" }}>
                <Edit3 size={14} className="opacity-60" /> Rename
              </button>
              <button onClick={(e) => { handleImportPublishedPage(e, page); setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 }); }} className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80 text-indigo-500">
                <FileText size={14} className="opacity-60" /> Import / Edit
              </button>
              <a href={`/${page.customUrl}`} target="_blank" rel="noopener noreferrer" onClick={() => setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 })} className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80" style={{ color: "var(--editor-text)" }}>
                <ExternalLink size={14} className="opacity-60" /> View Live Page
              </a>
              <button
                onClick={() => {
                  const origin = typeof window !== "undefined" ? window.location.origin : "";
                  setQrDisplayModal({
                    isOpen: true,
                    url: `${origin}/${page.customUrl}`,
                    title: page.title || "Shared Note",
                  });
                  setPubActionsModal({ isOpen: false, page: null, top: 0, left: 0 });
                }}
                className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80"
                style={{ color: "var(--editor-text)" }}
              >
                <QrCode size={14} className="opacity-60" /> View QR Code
              </button>
              <button
                onClick={() => handleOpenPublishedExportModal(page)}
                className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80"
                style={{ color: "var(--editor-text)" }}
              >
                <Download size={14} className="opacity-60" /> Export Note
              </button>
              <div className="h-[1px] my-1" style={{ background: "var(--border-color)" }} />
              <button
                onClick={() => {
                  openDeletePublishedModal(
                    page.customUrl,
                    page.title && page.title !== "Untitled" && page.title !== "Untitled Note" ? page.title : "Note"
                  );
                }}
                className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer text-red-500 hover:opacity-80"
              >
                <Trash2 size={14} className="opacity-60" /> Delete
              </button>
            </div>
          </>
        );
      })()}

      <div ref={sidebarRef} className={`fixed top-0 left-0 h-full w-[280px] bg-[var(--editor-bg)] border-r border-[var(--border-color)] z-[100] transform transition-transform duration-300 ease-out shadow-2xl ${showSidebar ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex flex-col h-full p-6">
          <div className="flex items-center justify-between mb-10">
            <span className="text-[14px] font-bold tracking-widest uppercase opacity-40" style={{ color: "var(--editor-text)" }}>Blank Notes</span>
            <button onClick={() => setShowSidebar(false)} className="transition-colors cursor-pointer opacity-50 hover:opacity-100" style={{ color: "var(--editor-text)" }}>
              <X size={20} strokeWidth={1.5} />
            </button>
          </div>

          {/* Tab Selector */}
          <div className="flex p-1 rounded-xl mb-6" style={{ background: "color-mix(in srgb, var(--editor-text) 5%, transparent)", border: "1px solid var(--border-color)" }}>
            <button
              onClick={() => setSidebarTab("local")}
              className="flex-1 py-2 text-[12px] font-bold rounded-lg transition-all cursor-pointer text-center"
              style={{
                background: sidebarTab === "local" ? "var(--editor-text)" : "transparent",
                color: sidebarTab === "local" ? "var(--editor-bg)" : "color-mix(in srgb, var(--editor-text) 50%, transparent)",
              }}
            >
              Local Drafts
            </button>
            <button
              onClick={() => setSidebarTab("published")}
              className="flex-1 py-2 text-[12px] font-bold rounded-lg transition-all cursor-pointer text-center"
              style={{
                background: sidebarTab === "published" ? "var(--editor-text)" : "transparent",
                color: sidebarTab === "published" ? "var(--editor-bg)" : "color-mix(in srgb, var(--editor-text) 50%, transparent)",
              }}
            >
              Published Pages
            </button>
          </div>

          {sidebarTab === "local" ? (
            <>
              <div className="mb-6 flex items-center gap-3">
                <button onClick={() => handleCreateNewDoc()} className="flex items-center justify-center gap-3 flex-1 py-3.5 rounded-xl text-[14px] font-semibold transition-all active:scale-[0.98] cursor-pointer group" style={{ border: "1px solid var(--border-color)", background: "var(--accent-color)10", color: "var(--editor-text) " }}>
                  <Plus size={18} className="opacity-60 group-hover:opacity-100 transition-opacity" /> New Document
                </button>
                <button
                  onClick={openSearchModal}
                  className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-xl border transition-all hover:opacity-85 cursor-pointer"
                  style={{
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                    borderColor: "var(--border-color)",
                    color: "var(--editor-text)",
                  }}
                  aria-label="Open search"
                >
                  <Search size={17} strokeWidth={1.8} />
                </button>
              </div>

              <div
                className="flex flex-col gap-1 overflow-y-auto no-scrollbar flex-1 pr-2"
                style={{ overscrollBehavior: 'contain' }}
              >
                <div className="flex items-center justify-between px-4 mb-4">
                  <span className="text-[14px] font-bold opacity-30" style={{ color: "var(--editor-text)" }}>Active Tabs</span>
                </div>
                {filteredDocuments.length === 0 ? (
                  <div className="mx-1 mt-2 flex flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-10 text-center opacity-45" style={{ borderColor: "var(--border-color)" }}>
                    <Search size={20} className="mb-3" />
                    <span className="text-[12px] font-bold">No drafts found</span>
                    <span className="mt-1 text-[10px] leading-relaxed">
                      Try a different title, keyword, or clear the search.
                    </span>
                  </div>
                ) : filteredDocuments.map((doc) => (
                  <div key={doc.id} className="group relative flex items-center mb-1 doc-menu-container">
                    <button
                      onClick={() => handleSwitchDoc(doc.id)}
                      className="flex items-start gap-3 px-4 py-3 rounded-xl text-[14px] transition-all text-left flex-1 min-w-0 pr-12 cursor-pointer"
                      style={{
                        background: activeDocId === doc.id
                          ? "color-mix(in srgb, var(--editor-text) 6%, transparent)"
                          : "transparent",
                        color: activeDocId === doc.id ? "var(--editor-text)" : "color-mix(in srgb, var(--editor-text) 50%, transparent)",
                        fontWeight: activeDocId === doc.id ? 500 : 400,
                      }}
                    >
                      <FileText size={16} className="shrink-0 mt-0.5" style={{ opacity: activeDocId === doc.id ? 1 : 0.35 }} />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`truncate flex-1 overflow-hidden whitespace-nowrap ${!doc.title || doc.title === "Note" || doc.title === "Untitled" || doc.title === "Untitled Note" ? "opacity-60 italic" : ""}`}>
                            {doc.title && doc.title !== "Untitled" && doc.title !== "Untitled Note" ? doc.title : "Note"}
                          </span>
                          {doc.pinned && <Pin size={10} className="opacity-40 fill-current" style={{ color: "var(--accent-color)" }} />}
                        </div>
                        <span className="text-[10px] opacity-40 mt-0.5 flex items-center gap-1">
                          <Clock size={10} /> {formatTime(doc.lastModified)}
                        </span>
                      </div>
                      {activeDocId === doc.id && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-8 rounded-r-full" style={{ background: "var(--accent-color)" }} />
                      )}
                    </button>

                    <div className="absolute right-2 flex items-center gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveMenuId(activeMenuId === doc.id ? null : doc.id); }}
                        className={`p-2 transition-all rounded-lg cursor-pointer opacity-40 hover:opacity-100 ${activeMenuId === doc.id ? 'opacity-100' : ''}`}
                        style={{ color: "var(--editor-text)", background: activeMenuId === doc.id ? "color-mix(in srgb, var(--editor-text) 6%, transparent)" : "transparent" }}
                      >
                        <MoreVertical size={14} />
                      </button>

                      {activeMenuId === doc.id && (
                        <div className="absolute right-full top-8 mr-2 w-44 rounded-xl shadow-2xl py-1.5 z-[110] animate-in fade-in zoom-in slide-in-from-right-2 duration-200" style={{ background: "var(--editor-bg)", border: "1px solid var(--border-color)" }}>
                          <button onClick={() => handleTogglePin(doc.id, !!doc.pinned)} className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80" style={{ color: "var(--editor-text)" }}>
                            {doc.pinned ? <><PinOff size={14} className="opacity-60" /> Unpin</> : <><Pin size={14} className="opacity-60" /> Pin to top</>}
                          </button>
                          <button onClick={() => handleOpenRenameModal(doc.id, doc.title)} className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80" style={{ color: "var(--editor-text)" }}>
                            <Edit3 size={14} className="opacity-60" /> Rename
                          </button>
                          <button
                            onClick={() => handleOpenExportModal(doc.id, doc.title)}
                            className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer hover:opacity-80"
                            style={{ color: "var(--editor-text)" }}
                          >
                            <Download size={14} className="opacity-60" /> Export Note
                          </button>
                          <div className="h-[1px] my-1" style={{ background: "var(--border-color)" }} />
                          <button
                            onClick={() => {
                              openDeleteDraftModal(
                                doc.id,
                                doc.title && doc.title !== "Untitled" && doc.title !== "Untitled Note" ? doc.title : "Note"
                              );
                            }}
                            className="w-full text-left px-4 py-2 text-[13px] flex items-center gap-3 transition-colors cursor-pointer text-red-500 hover:opacity-80"
                          >
                            <Trash2 size={14} className="opacity-60" /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div
              className="flex flex-col gap-1 overflow-y-auto no-scrollbar flex-1 pr-2"
              style={{ overscrollBehavior: 'contain' }}
            >
              <div className="flex items-center justify-between px-4 mb-4">
                <span className="text-[14px] font-bold opacity-30" style={{ color: "var(--editor-text)" }}>Published Pages</span>
                <button
                  onClick={openSearchModal}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all hover:opacity-85 cursor-pointer"
                  style={{
                    background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
                    borderColor: "var(--border-color)",
                    color: "var(--editor-text)",
                  }}
                  aria-label="Open search"
                >
                  <Search size={15} strokeWidth={1.8} />
                </button>
              </div>

              {isPublishedLoading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3 opacity-40">
                  <span className="w-5 h-5 border-2 border-[var(--editor-text)] border-t-transparent rounded-full animate-spin" />
                  <span className="text-[12px] font-semibold uppercase tracking-wider">Loading...</span>
                </div>
              ) : publishedPages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center gap-2 border border-dashed border-[var(--border-color)] rounded-2xl opacity-40">
                  <Globe size={24} />
                  <span className="text-[12px] font-bold">No published pages</span>
                  <span className="text-[10px] leading-relaxed">Publish a local draft to see it listed here!</span>
                </div>
              ) : filteredPublishedPages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center gap-2 border border-dashed border-[var(--border-color)] rounded-2xl opacity-40">
                  <Search size={22} />
                  <span className="text-[12px] font-bold">No published page found</span>
                  <span className="text-[10px] leading-relaxed">Try another page title or short URL.</span>
                </div>
              ) : (
                filteredPublishedPages.map((page) => (
                  <div key={page.customUrl} className="group relative flex items-center mb-1 doc-menu-container">
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        handleImportPublishedPage(e, page);
                      }}
                      className="flex items-start gap-3 px-4 py-3 rounded-xl text-[14px] transition-all text-left flex-1 min-w-0 pr-20 cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                      style={{
                        background: "transparent",
                        color: "color-mix(in srgb, var(--editor-text) 80%, transparent)",
                      }}
                    >
                      <Globe size={16} className="shrink-0 mt-0.5 text-indigo-500 opacity-80" />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`truncate flex-1 overflow-hidden whitespace-nowrap font-semibold ${!page.title || page.title === "Untitled" || page.title === "Untitled Note" || page.title === "Note" ? "opacity-60 italic" : ""}`}>
                            {page.title && page.title !== "Untitled" && page.title !== "Untitled Note" ? page.title : "Note"}
                          </span>
                          {page.pinned && (
                            <Pin size={10} className="text-[var(--accent-color)] rotate-45 shrink-0 animate-in zoom-in duration-200" />
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-md ${page.isEditable ? 'bg-green-500/10 text-green-500' : 'bg-indigo-500/10 text-indigo-500'}`}>
                            {page.isEditable ? "Editable" : "View Only"}
                          </span>
                          {page.expiresAt && (
                            <span className="text-[8px] opacity-40 font-semibold flex items-center gap-1">
                              <Clock size={8} /> Expiring
                            </span>
                          )}
                          <span className="text-[8px] opacity-35 font-semibold">
                            /{page.customUrl}
                          </span>
                        </div>
                      </div>
                    </button>

                    <div className="absolute right-2 flex items-center gap-1">
                      {/* View live page icon - appears on hover */}
                      <a
                        href={`/${page.customUrl}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-2 transition-all rounded-lg cursor-pointer opacity-0 group-hover:opacity-40 hover:!opacity-100"
                        style={{ color: "var(--editor-text)" }}
                        title="View live page"
                      >
                        <ExternalLink size={13} />
                      </a>

                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setPubActionsModal({ isOpen: true, page, top: rect.bottom + 6, left: rect.right - 176 });
                        }}
                        className="p-2 transition-all rounded-lg cursor-pointer opacity-40 hover:opacity-100"
                        style={{ color: "var(--editor-text)" }}
                      >
                        <MoreVertical size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
          {/* Profile/Backup section at the bottom of the sidebar */}
          <div className="mt-auto pt-4 border-t border-[var(--border-color)]">
            <button
              onClick={openProfileBackupModal}
              className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-[13px] font-semibold transition-all hover:bg-black/[0.03] dark:hover:bg-white/[0.03] cursor-pointer text-[var(--editor-text)]"
            >
              {backupEnabled ? (
                <ShieldCheck size={16} strokeWidth={1.7} className="shrink-0 text-green-500" />
              ) : (
                <User size={16} strokeWidth={1.7} className="shrink-0 opacity-60" />
              )}
              <span className="flex min-w-0 flex-col items-start">
                <span>Profile & Backup</span>
                {backupEnabled && backupEmail && (
                  <span className="mt-0.5 max-w-[190px] truncate text-[10px] font-medium opacity-45">{backupEmail}</span>
                )}
              </span>
            </button>
          </div>
        </div>
      </div>

      <nav className="w-full h-14 bg-[var(--navbar-bg)] backdrop-blur-md md:bg-transparent md:backdrop-blur-none flex items-center justify-between px-4 md:pl-20 md:pr-6 fixed top-0 left-0 z-50 transition-all duration-300 md:pointer-events-none">
        <div className="flex items-center gap-4 md:pointer-events-auto">
          <button onClick={() => { setShowSidebar(true); refreshDocs(true); }} className="flex md:hidden text-[#666] hover:text-black dark:hover:text-white transition-colors duration-200 cursor-pointer" title="Menu">
            <SquareChevronRight size={20} strokeWidth={1.8} />
          </button>
          <button onClick={() => handleCreateNewDoc()} className="flex md:hidden text-[#666] hover:text-black dark:hover:text-white transition-colors duration-200 cursor-pointer items-center justify-center" title="New document">
            <PenSquare size={18} strokeWidth={1.8} />
          </button>
          <button onClick={openSearchModal} className="flex md:hidden text-[#666] hover:text-black dark:hover:text-white transition-colors duration-200 cursor-pointer items-center justify-center" title="Search">
            <Search size={18} strokeWidth={1.8} />
          </button>
        </div>

        <div className="flex items-center gap-6 text-[#666] md:pointer-events-auto">
          {showCounter && (
            <div className="flex items-center gap-4">
              <button
                onClick={toggleSound}
                className="hover:text-black dark:hover:text-white transition-colors duration-200 cursor-pointer opacity-70 hover:opacity-100"
                title={soundEnabled ? "Disable sound" : "Enable sound"}
              >
                {soundEnabled ? <Volume2 size={18} strokeWidth={1.5} /> : <VolumeX size={18} strokeWidth={1.5} />}
              </button>
              <span className="text-[13px] font-medium tracking-tight opacity-70 select-none">{wordCount}<span className="hidden sm:inline"> words</span><span className="inline sm:hidden">w</span></span>
            </div>
          )}
          <div className="flex items-center gap-5 relative">
            {activeDocPublishedUrl && !publishedPages.find(p => p.customUrl === activeDocPublishedUrl)?.oneTimeView ? (
              <button
                onClick={handleSyncLivePage}
                className="text-green-500 hover:text-green-600 dark:text-green-400 dark:hover:text-green-300 transition-colors duration-200 cursor-pointer flex items-center gap-1.5 relative group"
                title="Update live published page"
              >
                <div className="absolute -inset-1 bg-green-500/20 rounded-full blur opacity-40 group-hover:opacity-75 transition duration-200" />
                <Send size={17} strokeWidth={2} className="relative animate-pulse" />
                <span className="text-[12px] font-bold hidden md:inline relative">Update Live</span>
              </button>
            ) : (
              <button
                onClick={handleOpenPublishModal}
                className="hover:text-black dark:hover:text-white transition-colors duration-200 cursor-pointer opacity-70 hover:opacity-100 flex items-center gap-1.5"
                title="Publish Page"
              >
                <CloudUpload size={17} strokeWidth={1.8} />
                <span className="text-[12px] font-semibold hidden md:inline">Publish</span>
              </button>
            )}
            <div className="relative" ref={dropdownRef}>
              <button onClick={() => setShowDropdown(!showDropdown)} className="hover:text-black dark:hover:text-white transition-colors duration-200 cursor-pointer">
                <Ellipsis size={19} strokeWidth={1.8} />
              </button>
              {showDropdown && (
                <div
                  className="absolute right-0 top-full mt-4 w-56 rounded-2xl border shadow-2xl py-2 z-[60] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                  style={{
                    background: "var(--editor-bg)",
                    borderColor: "color-mix(in srgb, var(--border-color) 92%, transparent)",
                  }}
                >
                  {menuView === "main" ? (
                    <>
                      <button onClick={() => { if (!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); setShowDropdown(false); }} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><Maximize2 size={15} /> Full screen</div>
                        <ShortcutHint>F</ShortcutHint>
                      </button>
                      <button onClick={() => { const val = !showCounter; setShowCounter(val); localStorage.setItem("show-counter", String(val)); }} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3">{showCounter ? <EyeOff size={15} /> : <Eye size={15} />} {showCounter ? "Hide counter" : "Show counter"}</div>
                        <ShortcutHint>C</ShortcutHint>
                      </button>
                      <button onClick={() => setMenuView("themes")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><Palette size={15} /> Themes</div>
                        <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                      </button>
                      <button onClick={() => setMenuView("fonts")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><Type size={15} /> Font style</div>
                        <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                      </button>
                      <button onClick={() => setMenuView("draw")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><Pencil size={15} /> Draw</div>
                        <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                      </button>
                      <button onClick={() => setMenuView("templates")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><FileCode size={15} /> Insert Template</div>
                        <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                      </button>

                      <button onClick={() => setMenuView("export")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><Download size={15} /> Export Note</div>
                        <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                      </button>

                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />

                      <button onClick={() => setMenuView("more")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors">
                        <div className="flex items-center gap-3"><Info size={15} /> More</div>
                        <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                      </button>
                    </>
                  ) : menuView === "export" ? (
                    <>
                      <button onClick={() => setMenuView("main")} className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer text-[var(--editor-text)]">
                        <ChevronLeft size={14} /> Export
                      </button>
                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                      <button
                        onClick={() => handleExportPdf()}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 bg-red-500/10 text-red-500">
                            <FileText size={14} />
                          </div>
                          <div>
                            <span className="font-medium text-[13px]">PDF Document</span>
                            <span className="text-[10px] block opacity-40">.pdf file</span>
                          </div>
                        </div>
                        <Download size={13} className="opacity-30 group-hover:opacity-80 transition-opacity" />
                      </button>
                      <button
                        onClick={() => handleExportMarkdown()}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 bg-blue-500/10 text-blue-500">
                            <FileCode size={14} />
                          </div>
                          <div>
                            <span className="font-medium text-[13px]">Markdown</span>
                            <span className="text-[10px] block opacity-40">.md file</span>
                          </div>
                        </div>
                        <Download size={13} className="opacity-30 group-hover:opacity-80 transition-opacity" />
                      </button>
                      <button
                        onClick={() => handleExportPlainText()}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors group"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 bg-emerald-500/10 text-emerald-500">
                            <AlignLeft size={14} />
                          </div>
                          <div>
                            <span className="font-medium text-[13px]">Plain Text</span>
                            <span className="text-[10px] block opacity-40">.txt file</span>
                          </div>
                        </div>
                        <Download size={13} className="opacity-30 group-hover:opacity-80 transition-opacity" />
                      </button>
                    </>
                  ) : menuView === "templates" ? (
                    <>
                      <button onClick={() => setMenuView("main")} className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer">
                        <ChevronLeft size={14} /> Templates
                      </button>
                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                      <button
                        onClick={() => {
                          window.dispatchEvent(new CustomEvent("insert-readme-template"));
                          setShowDropdown(false);
                          setMenuView("main");
                        }}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3"><FileCode size={15} /> README.md Template</div>
                      </button>
                      <button
                        onClick={() => {
                          window.dispatchEvent(new CustomEvent("insert-code-template"));
                          setShowDropdown(false);
                          setMenuView("main");
                        }}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3"><Code size={15} /> Code Block</div>
                      </button>
                    </>
                  ) : menuView === "themes" ? (
                    <>
                      <button onClick={() => setMenuView("main")} className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer">
                        <ChevronLeft size={14} /> Themes
                      </button>
                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                      {THEMES.map((t) => (
                        <button key={t.id} onClick={(e) => changeTheme(t.id, e)} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between group cursor-pointer transition-colors">
                          <div className="flex items-center gap-3">
                            <div className="w-3.5 h-3.5 rounded-full border border-[var(--border-color)] shadow-sm" style={{ background: t.color }} />
                            {t.name}
                          </div>
                          {theme === t.id && <Check size={14} className="text-[var(--accent-color)]" />}
                        </button>
                      ))}
                    </>
                  ) : menuView === "draw" ? (
                    <>
                      <button onClick={() => setMenuView("main")} className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer">
                        <ChevronLeft size={14} /> Draw
                      </button>
                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                      <button
                        onClick={() => updateDrawState(!drawEnabled, drawColor, drawMode)}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <span className="flex items-center gap-3"><Pencil size={15} /> {drawEnabled ? "Stop drawing" : "Start drawing"}</span>
                        {drawEnabled && drawMode === "draw" && <Check size={14} className="text-[var(--accent-color)]" />}
                      </button>
                      <div className="px-4 pt-2 pb-1">
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] opacity-35 text-[var(--editor-text)]">Color</span>
                      </div>
                      <div className="px-4 pb-2 flex items-center gap-2">
                        {DRAW_COLORS.map((color) => (
                          <button
                            key={color}
                            onClick={() => toggleDrawColor(color)}
                            className="h-6 w-6 rounded-full border transition-transform hover:scale-110 cursor-pointer"
                            style={{
                              backgroundColor: color,
                              borderColor: drawColor === color ? "var(--accent-color)" : "color-mix(in srgb, var(--border-color) 92%, transparent)",
                              boxShadow: drawColor === color ? "0 0 0 2px color-mix(in srgb, var(--accent-color) 18%, transparent)" : "none",
                            }}
                            title={`Set draw color ${color}`}
                          />
                        ))}
                      </div>
                      <button
                        onClick={toggleEraserMode}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <span className="flex items-center gap-3"><Eraser size={15} /> Eraser mode</span>
                        {drawEnabled && drawMode === "erase" && <Check size={14} className="text-[var(--accent-color)]" />}
                      </button>
                      <button
                        onClick={() => {
                          clearDrawings();
                          setShowDropdown(false);
                          setMenuView("main");
                        }}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <Trash2 size={15} /> Clear drawings
                      </button>
                    </>
                  ) : menuView === "more" ? (
                    <>
                      <button onClick={() => setMenuView("main")} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] font-bold  hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer">
                        <ChevronLeft size={14} /> More
                      </button>
                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                      <Link
                        href="/typing-test"
                        onClick={() => {
                          setShowDropdown(false);
                          setMenuView("main");
                        }}
                        className="w-full px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors"
                      >
                        <Keyboard size={15} /> Typing Test
                      </Link>
                      <button
                        onClick={() => {
                          setShowDropdown(false);
                          setMenuView("main");
                          window.dispatchEvent(new CustomEvent("trigger-pwa-install"));
                        }}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <Download size={15} /> Download App
                      </button>
                      <Link
                        href="/about"
                        onClick={() => {
                          setShowDropdown(false);
                          setMenuView("main");
                        }}
                        className="w-full px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors"
                      >
                        <FileExclamationPoint size={15} /> About
                      </Link>
                      <Link
                        href="/terms"
                        onClick={() => {
                          setShowDropdown(false);
                          setMenuView("main");
                        }}
                        className="w-full px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors"
                      >
                        <FileText size={15} /> Terms
                      </Link>
                      <button
                        onClick={() => {
                          setShowDropdown(false);
                          setMenuView("main");
                          openSubscribeModal();
                        }}
                        className="w-full px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <BellRing size={15} /> Subscribe
                      </button>
                      <button
                        onClick={() => {
                          setShowDropdown(false);
                          setMenuView("main");
                          setShowUpdatesModal(true);
                        }}
                        className="w-full px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <Clock size={15} /> Updates
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => setMenuView("main")} className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer">
                        <ChevronLeft size={14} /> Font style
                      </button>
                      <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                      {FONTS.map((font) => (
                        <button key={font.id} onClick={() => changeFont(font.id)} className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between group cursor-pointer transition-colors">
                          {font.name} {currentFont === font.id && <Check size={14} className="text-[var(--accent-color)]" />}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Publish Modal */}
      <PublishModal
        isOpen={isPublishOpen}
        onClose={() => setIsPublishOpen(false)}
        editorContent={publishContent}
        onPublishSuccess={handlePublishSuccess}
      />

      {/* QR Code Display Modal for published pages */}
      <QrCodeDisplayModal
        isOpen={qrDisplayModal.isOpen}
        onClose={() => setQrDisplayModal({ isOpen: false, url: "", title: "" })}
        url={qrDisplayModal.url}
        title={qrDisplayModal.title && qrDisplayModal.title !== "Untitled" ? qrDisplayModal.title : "Shared Note"}
      />
    </>
  );
}
