"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Shield, Edit, AlertCircle, Clock, ArrowLeft, Loader2, Check,
  Volume2, VolumeX, MoreHorizontal, Palette, Type, ChevronLeft,
  ChevronRight, Maximize2, Eye, EyeOff, Copy, SquarePen, FileText, Info, BellRing, X, Pencil, Eraser, Trash2, Download,
  QrCode, FileCode, AlignLeft
} from "lucide-react";
import Link from "next/link";
import { io, Socket } from "socket.io-client";
import { obfuscate, deobfuscate } from "@/utils/stealth";
import FloatingToolbar from "@/components/website/PageSections/HomePage/Editor/FloatingToolbar";
import TranslationModal from "@/components/website/PageSections/HomePage/Editor/TranslationModal";
import DrawOverlay from "@/components/website/Common/DrawOverlay";
import QrCodeDisplayModal from "@/components/website/Common/QrCodeDisplayModal";
import { TYPING_LANGUAGES } from "@/lib/typing-test";
import { copyCodeBlockFromTarget, createCodeBlockHtml, deleteCodeBlockFromTarget, handleCodeTabSwitch, initializeCodeBlocks, isLikelyCodeSnippet, syncCodeBlockScroll, updateCodeBlockPresentation } from "@/lib/code-blocks";
import { getTextareaSelectionRect } from "@/lib/textarea-selection";
import { exportToPdf, exportToMarkdown, exportToPlainText } from "@/lib/export-utils";

export interface ClientPublishedPageProps {
  customUrl: string;
  initialData: PublishedPageData | null;
}

export interface PublishedPageData {
  id: string;
  customUrl: string;
  content: string;
  title?: string | null;
  isEditable: boolean;
  expiresAt: string | null;
  isDeleted: boolean;
  authorId?: string | null;
  ip?: string | null;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  isProtected?: boolean;
  oneTimeView?: boolean;
}

const THEMES = [
  { id: "light", name: "Light Mode", color: "#ffffff" },
  { id: "dark", name: "Dark Mode", color: "#222222" },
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

const LANGUAGES = TYPING_LANGUAGES.map((language) => language.label);
const MODELS = [
  { id: "m1", label: "Fast Mode" },
  { id: "m2", label: "Pro Mode" }
];
const DRAW_COLORS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#111827"];
const API_SECRET = "blank_page_secret_token_2026_secure";
const PRODUCT_UPDATES = [
  {
    date: "2026-07-15",
    area: "Published Page",
    title: "Cleaner published reading experience",
    body: "Simplified the published page layout, refined top actions, added mobile-friendly copy behavior, and connected a quick new-document shortcut back to the home editor.",
  },
  {
    date: "2026-07-14",
    area: "Publishing Flow",
    title: "Live page update improvements",
    body: "Improved linked draft publishing so writers can push updates to an existing shared page more smoothly from the main workspace.",
  },
  {
    date: "2026-07-13",
    area: "Security",
    title: "Protected page access polish",
    body: "Upgraded the unlock experience for protected pages with clearer feedback and a cleaner verification flow.",
  },
  {
    date: "2026-07-12",
    area: "Editor",
    title: "Translation and collaboration support",
    body: "Expanded selected-text actions with translation tools and improved real-time syncing behavior for editable shared pages.",
  },
];

type CollaborativeOperation = {
  opId: string;
  customUrl: string;
  baseVersion: number;
  index: number;
  deleteCount: number;
  insertText: string;
};

type AppliedCollaborativeOperation = Omit<CollaborativeOperation, "baseVersion"> & {
  version: number;
  content: string;
};

const createStringOperation = (previousContent: string, nextContent: string) => {
  if (previousContent === nextContent) return null;

  let start = 0;
  while (
    start < previousContent.length &&
    start < nextContent.length &&
    previousContent[start] === nextContent[start]
  ) {
    start += 1;
  }

  let previousEnd = previousContent.length - 1;
  let nextEnd = nextContent.length - 1;
  while (
    previousEnd >= start &&
    nextEnd >= start &&
    previousContent[previousEnd] === nextContent[nextEnd]
  ) {
    previousEnd -= 1;
    nextEnd -= 1;
  }

  return {
    index: start,
    deleteCount: previousEnd - start + 1,
    insertText: nextContent.slice(start, nextEnd + 1),
  };
};

const applyStringOperation = (content: string, operation: Pick<CollaborativeOperation, "index" | "deleteCount" | "insertText">) => {
  const index = Math.max(0, Math.min(operation.index, content.length));
  const deleteCount = Math.max(0, Math.min(operation.deleteCount, content.length - index));
  return `${content.slice(0, index)}${operation.insertText}${content.slice(index + deleteCount)}`;
};

export default function ClientPublishedPage({ customUrl, initialData }: ClientPublishedPageProps) {
  const [pageData, setPageData] = useState<PublishedPageData | null>(initialData);
  const [content, setContent] = useState(initialData?.content || "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(!initialData);
  const [timeLeft, setTimeLeft] = useState<string>("");

  const [isLocked, setIsLocked] = useState(initialData?.isProtected || false);
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [authError, setAuthError] = useState("");
  const [isShaking, setIsShaking] = useState(false);

  // Premium Customizer States
  const [theme, setTheme] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("app-theme") || "light" : "light"));
  const [fontStyle, setFontStyle] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("font-style") || "classic" : "classic"));
  const [soundEnabled, setSoundEnabled] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("typewriter-sound") === "true" : false));
  const [wordCount, setWordCount] = useState(0);

  // AI Translation & Selection States
  const [toolbarPos, setToolbarPos] = useState<{ top: number; left: number; show: boolean }>({ top: 0, left: 0, show: false });
  const [copied, setCopied] = useState(false);
  const [pageCopied, setPageCopied] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationResult, setTranslationResult] = useState("");
  const [showTranslateOptions, setShowTranslateOptions] = useState(false);
  const [customInstruction, setCustomInstruction] = useState("");
  const [selectedText, setSelectedText] = useState("");
  const [selectedModel, setSelectedModel] = useState("m1");
  const [selectedLanguage, setSelectedLanguage] = useState("");
  const [resultCopied, setResultCopied] = useState(false);
  const [savedRange, setSavedRange] = useState<Range | null>(null);
  const [selectedCodeEditor, setSelectedCodeEditor] = useState<HTMLTextAreaElement | null>(null);

  // Settings Menu Dropdown States
  const [showDropdown, setShowDropdown] = useState(false);
  const [menuView, setMenuView] = useState("main");
  const [clientIp, setClientIp] = useState("");
  const [showSubscribeModal, setShowSubscribeModal] = useState(false);
  const [subscribeEmail, setSubscribeEmail] = useState("");
  const [subscribeError, setSubscribeError] = useState("");
  const [isSubscribeSubmitting, setIsSubscribeSubmitting] = useState(false);
  const [showSubscribeSuccess, setShowSubscribeSuccess] = useState(false);
  const [showUpdatesModal, setShowUpdatesModal] = useState(false);
  const [drawActive, setDrawActive] = useState(false);
  const [drawColor, setDrawColor] = useState("#ef4444");
  const [drawMode, setDrawMode] = useState<"draw" | "erase">("draw");
  const [drawClearSignal, setDrawClearSignal] = useState(0);
  const [showQrModal, setShowQrModal] = useState(false);

  const toggleDrawColor = (nextColor: string) => {
    if (drawActive && drawMode === "draw" && drawColor === nextColor) {
      setDrawActive(false);
      setDrawMode("draw");
      return;
    }

    setDrawColor(nextColor);
    setDrawMode("draw");
    setDrawActive(true);
  };

  const toggleEraserMode = () => {
    if (drawActive && drawMode === "erase") {
      setDrawActive(false);
      return;
    }

    setDrawMode("erase");
    setDrawActive(true);
  };

  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const audioPool = useRef<Record<string, HTMLAudioElement>>({});
  const hasLoadedRef = useRef(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const syncedContentRef = useRef(initialData?.content || "");
  const documentVersionRef = useRef(0);
  const localOperationIdsRef = useRef<Set<string>>(new Set());
  const isApplyingRemoteRef = useRef(false);

  const getCaretOffset = () => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !editorRef.current?.contains(selection.anchorNode)) {
      return null;
    }

    const range = selection.getRangeAt(0);
    const preCaretRange = range.cloneRange();
    preCaretRange.selectNodeContents(editorRef.current);
    preCaretRange.setEnd(range.endContainer, range.endOffset);
    return preCaretRange.toString().length;
  };

  const restoreCaretOffset = (offset: number | null) => {
    if (offset === null || !editorRef.current || !pageData?.isEditable) return;

    try {
      const range = document.createRange();
      const selection = window.getSelection();
      let currentOffset = 0;
      let found = false;

      const walk = (node: Node) => {
        if (found) return;
        if (node.nodeType === Node.TEXT_NODE) {
          const length = node.textContent?.length || 0;
          if (currentOffset + length >= offset) {
            range.setStart(node, Math.max(0, offset - currentOffset));
            range.collapse(true);
            found = true;
          } else {
            currentOffset += length;
          }
          return;
        }

        node.childNodes.forEach(walk);
      };

      walk(editorRef.current);
      if (found && selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
    } catch {
      // Cursor preservation is best-effort for rich HTML edits.
    }
  };

  const applyCollaborativeContent = (newContent: string, preserveCaret = true) => {
    const caretOffset = preserveCaret ? getCaretOffset() : null;
    isApplyingRemoteRef.current = true;
    setContent(newContent);
    syncedContentRef.current = newContent;
    if (editorRef.current && editorRef.current.innerHTML !== newContent) {
      editorRef.current.innerHTML = newContent;
      restoreCaretOffset(caretOffset);
    }
    queueMicrotask(() => {
      isApplyingRemoteRef.current = false;
    });
  };

  const sendCollaborativeEdit = (newContent: string) => {
    if (!pageData?.isEditable || isApplyingRemoteRef.current) return;
    if (!socketRef.current?.connected) return;

    if (syncedContentRef.current === newContent) return;

    setIsSaving(true);
    socketRef.current.emit("edit-page", {
      customUrl,
      content: newContent,
    });

    syncedContentRef.current = newContent;
  };

  // Setup Socket.IO for Live Tracking
  useEffect(() => {
    // Determine the server URL (ensure it matches the backend)
    const serverUrl = process.env.NEXT_PUBLIC_API_URL;

    // Skip connecting if serverUrl is local but the site is accessed from a public production domain
    const isLocalServer = serverUrl ? (serverUrl.includes('localhost') || serverUrl.includes('127.0.0.1')) : false;
    const isPublicDomain = typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';

    if (!serverUrl || (isLocalServer && isPublicDomain)) {
      // Do not connect if serverUrl is missing or local server is called from a public domain
      return;
    }

    let socketUrl = serverUrl;
    try {
      if (serverUrl.startsWith("http://") || serverUrl.startsWith("https://")) {
        socketUrl = new URL(serverUrl).origin;
      }
    } catch (e) {
      console.error("Invalid serverUrl for socket:", e);
    }

    const socket = io(socketUrl);
    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("🔌 Connected to Socket.IO server:", socket.id);
      socket.emit("join-page", customUrl);
    });

    socket.on("connect_error", (err) => {
      console.error("🔌 Socket.IO connection error:", err);
    });

    socket.on("disconnect", (reason) => {
      console.log("🔌 Disconnected from Socket.IO server:", reason);
    });

    socket.on("collab-state", (state: { customUrl: string; content: string; version: number }) => {
      if (state.customUrl !== customUrl) return;
      documentVersionRef.current = state.version;
      applyCollaborativeContent(state.content, false);
    });

    socket.on("collab-operation-applied", (operation: AppliedCollaborativeOperation) => {
      if (operation.customUrl !== customUrl) return;

      documentVersionRef.current = operation.version;
      setIsSaving(false);

      if (localOperationIdsRef.current.has(operation.opId)) {
        localOperationIdsRef.current.delete(operation.opId);
        if (localOperationIdsRef.current.size === 0 && editorRef.current) {
          syncedContentRef.current = editorRef.current.innerHTML;
        }
        return;
      }

      const nextContent = operation.content || applyStringOperation(syncedContentRef.current, operation);
      applyCollaborativeContent(nextContent);
    });

    socket.on("collab-rejected", (payload: { opId?: string; message?: string }) => {
      if (payload.opId) localOperationIdsRef.current.delete(payload.opId);
      if (payload.message) console.error(payload.message);
    });

    socket.on("page-updated", (newContent: string) => {
      applyCollaborativeContent(newContent);
    });

    return () => {
      socket.disconnect();
    };
  }, [customUrl, pageData?.isEditable, isLocked]);

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    setAuthError("");

    try {
      const res = await fetch(`/api/pages/${customUrl}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || "Incorrect secret key");

      setPageData(data.data);
      setContent(data.data.content || "");
      syncedContentRef.current = data.data.content || "";
      setIsLocked(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Incorrect secret key";
      setAuthError(errorMessage);
      setPasswordInput("");
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 600);
    } finally {
      setIsVerifying(false);
    }
  };

  const stripHtml = (html: string) => {
    if (typeof window === "undefined") return html;
    const doc = new DOMParser().parseFromString(html, "text/html");
    return doc.body.textContent || "";
  };

  const getWordCount = (html: string) => {
    const text = stripHtml(html);
    return text.trim() ? text.trim().split(/\s+/).length : 0;
  };

  // 1. Apply Theme Classes & Attributes Globally
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.removeAttribute('data-theme');
    } else if (theme === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  // 2. Click outside settings dropdown listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
        setMenuView("main");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 3. Dynamic Word Count Calculator & Fetch IP
  useEffect(() => {
    if (content) {
      setWordCount(getWordCount(content));
    }
  }, [content]);

  useEffect(() => {
    const fetchIp = async () => {
      try {
        const res = await fetch('/api/sync');
        const data = await res.json();
        if (data.session) {
          setClientIp(atob(data.session));
        }
      } catch (err) {
        console.error('Sync failed:', err);
      }
    };
    fetchIp();
  }, []);

  // Load content into editor when it is mounted and loaded
  useEffect(() => {
    if (editorRef.current && !hasLoadedRef.current && content && !isLocked) {
      editorRef.current.innerHTML = content;
      initializeCodeBlocks(editorRef.current, pageData?.isEditable ?? false);
      hasLoadedRef.current = true;
    }
  }, [content, isLocked]);

  // 5. Expiration Timer calculation
  useEffect(() => {
    if (!pageData || !pageData.expiresAt) return;

    const expiresAt = pageData.expiresAt;

    const updateTimer = () => {
      const difference = new Date(expiresAt).getTime() - Date.now();

      if (difference <= 0) {
        setTimeLeft("Expired");
        setError(true); // Treat as 404/Not Found once it expires in real-time!
        return;
      }

      const hours = Math.floor(difference / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

      if (hours > 0) {
        setTimeLeft(`${hours}h ${minutes}m`);
      } else if (minutes > 0) {
        setTimeLeft(`${minutes}m ${seconds}s`);
      } else {
        setTimeLeft(`${seconds}s`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [pageData]);

  // 6. Typewriter Sound System
  const playTypewriterSound = () => {
    if (!soundEnabled) return;
    const sounds = ["/sounds/kbs1.mp3", "/sounds/kbs2.mp3", "/sounds/kbs3.mp3", "/sounds/kbs4.mp3"];
    const randomSound = sounds[Math.floor(Math.random() * sounds.length)];
    if (!audioPool.current[randomSound]) {
      audioPool.current[randomSound] = new Audio(randomSound);
    }
    const audio = audioPool.current[randomSound];
    audio.currentTime = 0;
    audio.volume = 0.8;
    audio.play().catch(() => { });
  };

  // 7. Debounced Auto-save and sound trigger
  const triggerAutosave = (newContent: string) => {
    if (!pageData || !pageData.isEditable) return;
    if (socketRef.current?.connected) {
      setIsSaving(false);
      return;
    }

    // Clear existing timeout
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    setIsSaving(true);

    // Set new timeout to save after 1.5 seconds of silence
    saveTimeoutRef.current = setTimeout(async () => {
      try {
        await fetch(`/api/pages/${customUrl}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ content: newContent, ip: clientIp }),
        });
      } catch (err) {
        console.error("Auto-save failed:", err);
      } finally {
        setIsSaving(false);
      }
    }, 1500);
  };

  const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
    const newContent = e.currentTarget.innerHTML;
    setContent(newContent);
    playTypewriterSound();
    sendCollaborativeEdit(newContent);
    triggerAutosave(newContent);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    if (isLikelyCodeSnippet(text)) {
      document.execCommand("insertHTML", false, createCodeBlockHtml(text));
    } else {
      document.execCommand("insertText", false, text);
    }
    if (editorRef.current) {
      const newContent = editorRef.current.innerHTML;
      setContent(newContent);
      playTypewriterSound();
      sendCollaborativeEdit(newContent);
      triggerAutosave(newContent);
    }
  };

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  // Selection handling for toolbar
  useEffect(() => {
    const handleSelection = () => {
      if (document.activeElement?.tagName === "INPUT" || document.activeElement?.closest('.floating-toolbar')) {
        return;
      }

      const activeCodeEditor =
        document.activeElement instanceof HTMLTextAreaElement &&
        document.activeElement.matches("[data-code-editor]")
          ? document.activeElement
          : null;

      if (activeCodeEditor && editorRef.current?.contains(activeCodeEditor)) {
        const start = activeCodeEditor.selectionStart;
        const end = activeCodeEditor.selectionEnd;
        if (start === end) {
          setSelectedCodeEditor(null);
          setToolbarPos((prev) => ({ ...prev, show: false }));
          setShowTranslateOptions(false);
          return;
        }

        const text = activeCodeEditor.value.slice(start, end).trim();
        if (!text) {
          setSelectedCodeEditor(null);
          setToolbarPos((prev) => ({ ...prev, show: false }));
          setShowTranslateOptions(false);
          return;
        }

        setSelectedCodeEditor(activeCodeEditor);
        setSelectedText(text);
        setSavedRange(null);

        const rect = getTextareaSelectionRect(activeCodeEditor) || activeCodeEditor.getBoundingClientRect();
        const isMobile = window.innerWidth < 768;
        const toolbarTop = rect.top - 60 < 10 ? rect.bottom + 10 : rect.top - 60;

        setToolbarPos({
          top: isMobile ? 64 : toolbarTop,
          left: isMobile ? window.innerWidth / 2 : rect.left + rect.width / 2,
          show: true
        });
        return;
      }

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !editorRef.current?.contains(selection.anchorNode)) {
        setSelectedCodeEditor(null);
        setToolbarPos((prev) => ({ ...prev, show: false }));
        setShowTranslateOptions(false);
        return;
      }

      const text = selection.toString().trim();
      if (text) setSelectedText(text);
      setSelectedCodeEditor(null);

      const range = selection.getRangeAt(0);
      setSavedRange(range);
      const rect = range.getBoundingClientRect();
      const isMobile = window.innerWidth < 768;

      const toolbarTop = rect.top - 60 < 10 ? rect.bottom + 10 : rect.top - 60;

      setToolbarPos({
        top: isMobile ? 64 : toolbarTop,
        left: isMobile ? window.innerWidth / 2 : rect.left + rect.width / 2,
        show: true
      });
    };

    document.addEventListener("selectionchange", handleSelection);
    return () => document.removeEventListener("selectionchange", handleSelection);
  }, []);

  useEffect(() => {
    if (pageData?.isEditable || isLocked) return;

    const handleSelectAll = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "a") return;
      if (!editorRef.current) return;

      event.preventDefault();
      const selection = window.getSelection();
      if (!selection) return;

      const range = document.createRange();
      range.selectNodeContents(editorRef.current);
      selection.removeAllRanges();
      selection.addRange(range);
    };

    document.addEventListener("keydown", handleSelectAll);
    return () => document.removeEventListener("keydown", handleSelectAll);
  }, [pageData?.isEditable, isLocked]);

  // Visual Selection Highlight
  useEffect(() => {
    if (showTranslateOptions && selectedText) {
      try {
        document.execCommand("hiliteColor", false, "rgba(255, 230, 0, 0.3)");
      } catch (e) { }
    } else if (!showTranslateOptions && !isTranslating) {
      try {
        document.execCommand("hiliteColor", false, "transparent");
      } catch (e) { }
    }
  }, [showTranslateOptions, selectedText, isTranslating]);

  useEffect(() => {
    const editorNode = editorRef.current;
    if (!editorNode) return;

    initializeCodeBlocks(editorNode, pageData?.isEditable ?? false);

    const handleCodeActions = async (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      if (handleCodeTabSwitch(target)) {
        event.preventDefault();
        const nextContent = editorNode.innerHTML;
        setContent(nextContent);
        sendCollaborativeEdit(nextContent);
        triggerAutosave(nextContent);
        return;
      }

      const copyButton = target?.closest("[data-code-copy-button]") as HTMLElement | null;
      if (copyButton && editorNode.contains(copyButton)) {
        event.preventDefault();
        await copyCodeBlockFromTarget(copyButton);
        return;
      }

      const deleteButton = target?.closest("[data-code-delete-button]") as HTMLElement | null;
      if (!deleteButton || !editorNode.contains(deleteButton) || !pageData?.isEditable) return;

      event.preventDefault();
      if (!deleteCodeBlockFromTarget(deleteButton)) return;
      initializeCodeBlocks(editorNode, true);
      const nextContent = editorNode.innerHTML;
      setContent(nextContent);
      sendCollaborativeEdit(nextContent);
      triggerAutosave(nextContent);
      editorNode.focus();
    };

    const handleCodeInput = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const codeEditor = target?.closest("[data-code-editor]") as HTMLTextAreaElement | null;
      if (!codeEditor) return;

      const codeBlock = codeEditor.closest("[data-code-block]") as HTMLElement | null;
      if (!codeBlock) return;

      updateCodeBlockPresentation(codeBlock);
      const nextContent = editorNode.innerHTML;
      setContent(nextContent);
      sendCollaborativeEdit(nextContent);
      triggerAutosave(nextContent);
    };

    const handleCodeScroll = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const codeEditor = target?.closest("[data-code-editor]") as HTMLTextAreaElement | null;
      if (!codeEditor) return;
      syncCodeBlockScroll(codeEditor);
    };

    editorNode.addEventListener("click", handleCodeActions);
    editorNode.addEventListener("input", handleCodeInput, true);
    editorNode.addEventListener("scroll", handleCodeScroll, true);
    return () => {
      editorNode.removeEventListener("click", handleCodeActions);
      editorNode.removeEventListener("input", handleCodeInput, true);
      editorNode.removeEventListener("scroll", handleCodeScroll, true);
    };
  }, [isLocked, pageData?.isEditable]);

  const handleCopy = () => {
    if (selectedCodeEditor) {
      const selected = selectedCodeEditor.value.slice(selectedCodeEditor.selectionStart, selectedCodeEditor.selectionEnd);
      if (!selected) return;
      navigator.clipboard.writeText(selected);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      return;
    }

    const selection = window.getSelection();
    if (selection) {
      navigator.clipboard.writeText(selection.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePageCopy = async () => {
    const plainText = stripHtml(content);
    if (!plainText.trim()) return;

    await navigator.clipboard.writeText(plainText);
    setPageCopied(true);
    setTimeout(() => setPageCopied(false), 2000);
  };

  const handleCreateDocumentRedirect = () => {
    if (typeof window === "undefined") return;
    localStorage.setItem("create-new-doc-on-home", "true");
    window.location.href = "/";
  };

  const handleExportPdf = async () => {
    setShowDropdown(false);
    setMenuView("main");
    const content = pageData?.content || (editorRef.current ? editorRef.current.innerHTML : "");
    if (!content.trim()) return;
    const title = pageData?.title && pageData.title !== "Untitled" && pageData.title !== "Untitled Note" ? pageData.title : "Note";
    await exportToPdf(title, content);
  };

  const handleExportMarkdown = () => {
    setShowDropdown(false);
    setMenuView("main");
    const content = pageData?.content || (editorRef.current ? editorRef.current.innerHTML : "");
    if (!content.trim()) return;
    const title = pageData?.title && pageData.title !== "Untitled" && pageData.title !== "Untitled Note" ? pageData.title : "Note";
    exportToMarkdown(title, content);
  };

  const handleExportPlainText = () => {
    setShowDropdown(false);
    setMenuView("main");
    const content = pageData?.content || (editorRef.current ? editorRef.current.innerHTML : "");
    if (!content.trim()) return;
    const title = pageData?.title && pageData.title !== "Untitled" && pageData.title !== "Untitled Note" ? pageData.title : "Note";
    exportToPlainText(title, content);
  };

  const handleSubscribe = async () => {
    const email = subscribeEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSubscribeError("Enter a valid email address.");
      return;
    }

    setIsSubscribeSubmitting(true);
    setSubscribeError("");
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to subscribe");
      }

      setShowSubscribeSuccess(true);
      setSubscribeEmail("");
    } catch (err) {
      setSubscribeError(err instanceof Error ? err.message : "Failed to subscribe");
    } finally {
      setIsSubscribeSubmitting(false);
    }
  };

  const handleTranslate = async (targetLang: string) => {
    if (!selectedText) return;

    const text = selectedText;
    const currentInstruction = customInstruction;
    setCustomInstruction("");
    setSelectedLanguage(targetLang);
    setIsTranslating(true);
    setShowTranslateOptions(false);
    setTranslationResult("");

    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-m-id": selectedModel,
          "x-api-secret": API_SECRET
        },
        body: JSON.stringify({
          text,
          targetLang,
          customInstruction: currentInstruction
        })
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Server Error");
      }

      setTranslationResult(data.result || "Translation failed");
    } catch (error) {
      console.error("Translation Error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to translate";
      setTranslationResult(`Error: ${errorMessage}`);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleResultCopy = () => {
    if (!translationResult) return;
    navigator.clipboard.writeText(translationResult);
    setResultCopied(true);
    setTimeout(() => setResultCopied(false), 2000);
  };

  const applyTranslation = () => {
    if (!translationResult || !pageData?.isEditable) return;

    if (selectedCodeEditor) {
      const start = selectedCodeEditor.selectionStart;
      const end = selectedCodeEditor.selectionEnd;
      selectedCodeEditor.setRangeText(translationResult, start, end, "end");
      selectedCodeEditor.dispatchEvent(new Event("input", { bubbles: true }));
      setTranslationResult("");
      return;
    }

    if (savedRange) {
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(savedRange);
      }
    }

    document.execCommand("insertHTML", false, translationResult);
    if (editorRef.current) {
      const newContent = editorRef.current.innerHTML;
      setContent(newContent);
      sendCollaborativeEdit(newContent);
      triggerAutosave(newContent);
    }
    setTranslationResult("");
  };

  const applyColor = (color: string) => {
    if (!pageData?.isEditable) return;
    document.execCommand("foreColor", false, color);
    if (editorRef.current) {
      const newContent = editorRef.current.innerHTML;
      setContent(newContent);
      sendCollaborativeEdit(newContent);
      triggerAutosave(newContent);
    }
  };

  const plainTextContent = stripHtml(content);
  // Error/404 Page (Stealth deletion/expiration!)
  if (error || !pageData) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[var(--editor-bg)] text-[var(--editor-text)] px-6 text-center transition-colors duration-300">
        <div className="max-w-[400px] flex flex-col items-center gap-6">
          <div className="w-16 h-16 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center border border-red-500/20">
            <AlertCircle size={28} />
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="text-[20px] font-extrabold tracking-tight">Page Not Found</h1>
            <p className="text-[12px] opacity-45 leading-relaxed px-4">
              This page has expired, been removed, or the link is incorrect. It is no longer accessible.
            </p>
          </div>
          <Link
            href="/"
            className="flex items-center gap-2 px-5 py-3 rounded-xl text-[12px] font-bold shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
            style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
          >
            <ArrowLeft size={14} /> Create Your Own Page
          </Link>
        </div>
      </div>
    );
  }


  return (
    <main
      className="min-h-screen bg-[var(--editor-bg)] flex flex-col items-center cursor-text transition-colors duration-300 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && pageData?.isEditable) editorRef.current?.focus();
      }}
    >
      {/* Password Protection Modal Overlay */}
      {isLocked && (
        <div className="fixed inset-0 flex items-center justify-center z-[200] animate-in fade-in duration-300 px-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-2xl" />

          <style>{`
            @keyframes shake {
              0%, 100% { transform: translateX(0); }
              15% { transform: translateX(-8px); }
              30% { transform: translateX(8px); }
              45% { transform: translateX(-6px); }
              60% { transform: translateX(6px); }
              75% { transform: translateX(-3px); }
              90% { transform: translateX(3px); }
            }
            .shake { animation: shake 0.5s ease-in-out; }
          `}</style>

          <form
            onSubmit={handleVerifyPassword}
            className={`relative w-full max-w-[380px] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 ${isShaking ? 'shake' : ''}`}
            style={{ background: "var(--editor-bg)", border: "1px solid var(--border-color)" }}
          >
            {/* Top gradient accent bar */}
            <div className="h-1 w-full" style={{ background: "linear-gradient(90deg, var(--accent-color), color-mix(in srgb, var(--accent-color) 40%, transparent))" }} />

            <div className="p-8">
              {/* Icon + Title */}
              <div className="flex flex-col items-center text-center gap-4 mb-8">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center"
                  style={{ background: "color-mix(in srgb, var(--accent-color) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--accent-color) 25%, transparent)" }}
                >
                  <Shield size={24} style={{ color: "var(--accent-color)" }} />
                </div>
                <div>
                  <h2 className="text-[18px] font-extrabold tracking-tight mb-1" style={{ color: "var(--editor-text)" }}>Protected Page</h2>
                  <p className="text-[12px] leading-relaxed opacity-50" style={{ color: "var(--editor-text)" }}>Enter the secret key to unlock this page</p>
                </div>
              </div>

              {/* Input */}
              <div className="relative mb-2">
                <input
                  type={showPassword ? "text" : "password"}
                  value={passwordInput}
                  onChange={(e) => { setPasswordInput(e.target.value); setAuthError(""); }}
                  placeholder="Secret key..."
                  autoComplete="new-password"
                  className="w-full outline-none px-4 py-3.5 rounded-2xl text-[14px] font-medium pr-12 transition-all"
                  style={{
                    background: authError
                      ? "color-mix(in srgb, #ef4444 6%, transparent)"
                      : "color-mix(in srgb, var(--editor-text) 6%, transparent)",
                    border: authError ? "1.5px solid rgba(239,68,68,0.4)" : "1.5px solid transparent",
                    color: "var(--editor-text)",
                  }}
                  disabled={isVerifying}
                  autoFocus
                />
                {passwordInput && (
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 opacity-40 hover:opacity-100 transition-opacity cursor-pointer"
                    style={{ color: "var(--editor-text)" }}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                )}
              </div>

              {/* Error message */}
              {authError && (
                <div className="flex items-center gap-2 mt-2 mb-1 px-1 animate-in fade-in slide-in-from-top-1 duration-200">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                  <p className="text-red-500 text-[11px] font-semibold">{authError}</p>
                </div>
              )}

              {/* Buttons */}
              <div className="flex gap-3 mt-6">
                <Link
                  href="/"
                  className="flex-1 py-3 text-[13px] font-medium rounded-2xl cursor-pointer transition-all hover:opacity-70 text-center"
                  style={{ border: "1px solid var(--border-color)", color: "var(--editor-text)" }}
                >
                  Go Back
                </Link>
                <button
                  type="submit"
                  disabled={isVerifying || !passwordInput}
                  className="flex-1 py-3 text-[13px] font-bold rounded-2xl active:scale-[0.98] transition-all cursor-pointer disabled:opacity-40"
                  style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
                >
                  {isVerifying
                    ? <Loader2 size={15} className="animate-spin mx-auto" />
                    : "Unlock"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}


      {/* Top Header Bar */}
      <header
        className="w-full h-14 border-b flex items-center justify-between px-3 sm:px-6 lg:px-10 fixed top-0 left-0 backdrop-blur-md z-50 transition-colors duration-300"
        style={{
          background: "var(--navbar-bg)",
          borderColor: "var(--border-color)",
        }}
      >
        {/* Left Side: Navigation & New Document */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <Link
            href="/"
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 opacity-60 hover:opacity-100 transition-all cursor-pointer"
            title="Go to Blank Notes"
          >
            <ArrowLeft size={16} strokeWidth={2} className="text-[var(--editor-text)]" />
          </Link>

          <button
            onClick={handleCreateDocumentRedirect}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 opacity-60 hover:opacity-100 transition-all cursor-pointer"
            title="New document"
          >
            <SquarePen size={16} strokeWidth={1.8} className="text-[var(--editor-text)]" />
          </button>

          <span className="text-[12px] font-extrabold tracking-wider uppercase opacity-40 text-[var(--editor-text)] hidden md:inline ml-1">
            Blank Notes Shared
          </span>
        </div>

        {/* Action Controls & Metadata Tags */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 text-[#666] dark:text-[#aaa] shrink-0">
          {/* Copy Full Page Button */}
          <button
            onClick={handlePageCopy}
            disabled={!plainTextContent.trim()}
            className="h-8 px-2.5 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-[12px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
            style={{
              background: pageCopied
                ? "color-mix(in srgb, #22c55e 14%, transparent)"
                : "color-mix(in srgb, var(--editor-text) 6%, transparent)",
              color: pageCopied ? "#16a34a" : "var(--editor-text)",
              border: "1px solid color-mix(in srgb, var(--border-color) 92%, transparent)",
            }}
            title="Copy full page text"
          >
            {pageCopied ? <Check size={13} strokeWidth={2.5} /> : <Copy size={13} strokeWidth={1.8} />}
            <span className="hidden sm:inline">{pageCopied ? "Copied" : "Copy"}</span>
          </button>

          {/* QR Code Button */}
          <button
            onClick={() => setShowQrModal(true)}
            className="h-8 px-2.5 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-[12px] font-semibold transition-all cursor-pointer hover:opacity-90 shrink-0"
            style={{
              background: "color-mix(in srgb, var(--editor-text) 6%, transparent)",
              color: "var(--editor-text)",
              border: "1px solid color-mix(in srgb, var(--border-color) 92%, transparent)",
            }}
            title="Show note QR Code"
          >
            <QrCode size={13} strokeWidth={1.8} />
            <span className="hidden sm:inline">QR Code</span>
          </button>

          {/* Expiration Tag */}
          {pageData.expiresAt && (
            <div
              className="h-8 px-2.5 rounded-full bg-orange-500/10 text-orange-500 text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Time until this page expires"
            >
              <Clock size={11} strokeWidth={2} />
              <span className="whitespace-nowrap">{timeLeft || "Expiring"}</span>
            </div>
          )}

          {/* One-Time View Tag */}
          {pageData.oneTimeView && (
            <div
              className="h-8 px-2.5 rounded-full bg-red-500/10 text-red-500 text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="One-Time View"
            >
              <Shield size={11} strokeWidth={2} />
              <span className="hidden sm:inline whitespace-nowrap">One Time</span>
            </div>
          )}

          {/* Access Control & Sync Status Tag (Unified) */}
          <div
            className={`h-8 px-2.5 rounded-full text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              pageData.isEditable
                ? "bg-green-500/10 text-green-600 dark:text-green-400"
                : "bg-indigo-500/10 text-indigo-500"
            }`}
            title={pageData.isEditable ? (isSaving ? "Saving..." : "Editable (Synced)") : "View Only"}
          >
            {pageData.isEditable ? <Edit size={11} strokeWidth={2} /> : <Shield size={11} strokeWidth={2} />}
            <span className="hidden sm:inline">{pageData.isEditable ? "Editable" : "View Only"}</span>
            {pageData.isEditable && (
              isSaving ? (
                <Loader2 size={10} className="animate-spin text-green-600 dark:text-green-400" />
              ) : (
                <Check size={10} strokeWidth={2.5} className="opacity-70" />
              )
            )}
          </div>

          {/* Keyboard typewriter sound toggle (desktop / tablet) */}
          {pageData.isEditable && (
            <button
              onClick={() => {
                const val = !soundEnabled;
                setSoundEnabled(val);
                localStorage.setItem("typewriter-sound", String(val));
              }}
              className="hover:text-black dark:hover:text-white transition-colors cursor-pointer opacity-70 hover:opacity-100 text-[var(--editor-text)] hidden sm:flex items-center shrink-0 ml-0.5"
              title={soundEnabled ? "Disable sound" : "Enable sound"}
            >
              {soundEnabled ? <Volume2 size={16} strokeWidth={1.8} /> : <VolumeX size={16} strokeWidth={1.8} />}
            </button>
          )}

          {/* Word Count display */}
          <span className="text-[11px] sm:text-[12px] font-medium tracking-tight opacity-65 select-none text-[var(--editor-text)] whitespace-nowrap shrink-0 px-1">
            {wordCount}<span className="hidden sm:inline"> words</span><span className="inline sm:hidden">w</span>
          </span>

          {/* Settings/Themes/Fonts Dropdown */}
          <div className="relative shrink-0 flex items-center" ref={dropdownRef}>
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white transition-colors cursor-pointer text-[var(--editor-text)] opacity-70 hover:opacity-100"
              title="Settings & Themes"
            >
              <MoreHorizontal size={18} strokeWidth={1.5} />
            </button>
            {showDropdown && (
              <div
                className="absolute right-0 top-full mt-3.5 w-56 rounded-2xl border shadow-2xl py-2 z-[100] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                style={{
                  background: "var(--editor-bg)",
                  borderColor: "var(--border-color)",
                }}
              >
                {menuView === "main" ? (
                  <>
                    <button
                      onClick={() => {
                        if (!document.fullscreenElement) document.documentElement.requestFullscreen();
                        else document.exitFullscreen();
                        setShowDropdown(false);
                        setMenuView("main");
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Maximize2 size={15} /> Full screen</span>
                    </button>
                    <button
                      onClick={() => setMenuView("themes")}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Palette size={15} /> Themes</span>
                      <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                    </button>
                    <button
                      onClick={() => setMenuView("fonts")}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Type size={15} /> Font style</span>
                      <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                    </button>
                    <button
                      onClick={() => setMenuView("draw")}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Pencil size={15} /> Draw</span>
                      <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                    </button>
                    <button
                      onClick={() => setMenuView("export")}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Download size={15} /> Export</span>
                      <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                    </button>
                    <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                    <button
                      onClick={() => setMenuView("more")}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Info size={15} /> More</span>
                      <ChevronRight size={14} className="ml-auto opacity-30 group-hover:opacity-60 transition-opacity" />
                    </button>
                  </>
                ) : menuView === "themes" ? (
                  <>
                    <button
                      onClick={() => setMenuView("main")}
                      className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer text-[var(--editor-text)]"
                    >
                      <ChevronLeft size={14} /> Themes
                    </button>
                    <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                    {THEMES.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => { setTheme(t.id); localStorage.setItem("app-theme", t.id); setShowDropdown(false); setMenuView("main"); }}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between group cursor-pointer transition-colors"
                      >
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
                    <button
                      onClick={() => setMenuView("main")}
                      className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer text-[var(--editor-text)]"
                    >
                      <ChevronLeft size={14} /> Draw
                    </button>
                    <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                    <button
                      onClick={() => setDrawActive((value) => !value)}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Pencil size={15} /> {drawActive ? "Stop drawing" : "Start drawing"}</span>
                      {drawActive && drawMode === "draw" && <Check size={14} className="text-[var(--accent-color)]" />}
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
                      {drawActive && drawMode === "erase" && <Check size={14} className="text-[var(--accent-color)]" />}
                    </button>
                    <button
                      onClick={() => {
                        setDrawClearSignal((value) => value + 1);
                        setShowDropdown(false);
                        setMenuView("main");
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} /> Clear drawings
                    </button>
                  </>
                ) : menuView === "export" ? (
                  <>
                    <button
                      onClick={() => setMenuView("main")}
                      className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer text-[var(--editor-text)]"
                    >
                      <ChevronLeft size={14} /> Export
                    </button>
                    <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                    <button
                      onClick={handleExportPdf}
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
                      onClick={handleExportMarkdown}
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
                      onClick={handleExportPlainText}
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
                ) : menuView === "more" ? (
                  <>
                    <button
                      onClick={() => setMenuView("main")}
                      className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer text-[var(--editor-text)]"
                    >
                      <ChevronLeft size={14} /> More
                    </button>
                    <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                    <button
                      onClick={() => {
                        setShowDropdown(false);
                        setMenuView("main");
                        window.dispatchEvent(new CustomEvent("trigger-pwa-install"));
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Download size={15} /> Download App</span>
                    </button>
                    <Link
                      href="/about"
                      onClick={() => {
                        setShowDropdown(false);
                        setMenuView("main");
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Info size={15} /> About</span>
                    </Link>
                    <Link
                      href="/terms"
                      onClick={() => {
                        setShowDropdown(false);
                        setMenuView("main");
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><FileText size={15} /> Terms</span>
                    </Link>
                    <button
                      onClick={() => {
                        setShowSubscribeModal(true);
                        setShowDropdown(false);
                        setMenuView("main");
                        setShowSubscribeSuccess(false);
                        setSubscribeError("");
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><BellRing size={15} /> Subscriber</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowUpdatesModal(true);
                        setShowDropdown(false);
                        setMenuView("main");
                      }}
                      className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center group cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-3"><Clock size={15} /> Updates</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => setMenuView("main")}
                      className="w-full text-left px-4 py-2.5 text-[13px] font-bold opacity-30 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center gap-3 transition-all cursor-pointer text-[var(--editor-text)]"
                    >
                      <ChevronLeft size={14} /> Font style
                    </button>
                    <div className="h-[1px] bg-[var(--border-color)] my-1.5" />
                    {FONTS.map((font) => (
                      <button
                        key={font.id}
                        onClick={() => { setFontStyle(font.id); localStorage.setItem("font-style", font.id); setShowDropdown(false); setMenuView("main"); }}
                        className="w-full text-left px-4 py-2.5 text-[13px] text-[var(--editor-text)] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] flex items-center justify-between group cursor-pointer transition-colors"
                      >
                        {font.name} {fontStyle === font.id && <Check size={14} className="text-[var(--accent-color)]" />}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Floating Toolbar */}
      <DrawOverlay active={drawActive} color={drawColor} mode={drawMode} clearSignal={drawClearSignal} />
      <FloatingToolbar
        show={toolbarPos.show}
        top={toolbarPos.top}
        left={toolbarPos.left}
        copied={copied}
        isTranslating={isTranslating}
        showTranslateOptions={showTranslateOptions}
        selectedModel={selectedModel}
        models={MODELS}
        languages={LANGUAGES}
        onCopy={handleCopy}
        onToggleTranslate={() => setShowTranslateOptions(!showTranslateOptions)}
        onSetModel={setSelectedModel}
        onTranslate={handleTranslate}
        onApplyColor={pageData?.isEditable ? applyColor : () => { }}
      />

      {/* One-Time View Warning Banner */}
      {pageData.oneTimeView && (
        <div
          className="w-full fixed top-14 left-0 z-40 flex items-center justify-center gap-2.5 px-6 py-2.5 text-[11px] font-semibold animate-in slide-in-from-top-1 duration-300"
          style={{ background: "color-mix(in srgb, #ef4444 10%, transparent)", borderBottom: "1px solid color-mix(in srgb, #ef4444 20%, transparent)", color: "#ef4444" }}
        >
          <Shield size={13} className="shrink-0" />
          <span>This is a <strong>One Time View</strong> page — it has already been marked for deletion. Save what you need now.</span>
        </div>
      )}

      {/* Shared Document Content Viewport */}
      <div className={`w-full max-w-6xl px-5 md:px-10 lg:px-16 flex-1 ${pageData.oneTimeView ? 'pt-28 pb-12' : 'pt-22 pb-12'}`}>
        <div
          ref={editorRef}
          contentEditable={pageData.isEditable}
          onInput={handleInput}
          onPaste={handlePaste}
          suppressContentEditableWarning
          className={`mx-auto min-h-[calc(100vh-9rem)] w-full outline-none px-0 py-2 text-[18px] md:text-[22px] leading-[1.8] font-${fontStyle} text-[var(--editor-text)] whitespace-pre-wrap transition-all duration-500 selection:bg-[var(--accent-color)] selection:text-[var(--editor-bg)]`}
          style={{
            caretColor: 'var(--accent-color)',
          }}
          spellCheck="false"
          data-placeholder="Start writing..."
        />
      </div>

      {/* Translation Result Modal */}
      <TranslationModal
        translationResult={translationResult}
        resultCopied={resultCopied}
        onClose={() => { setTranslationResult(""); setIsTranslating(false); }}
        onCopy={handleResultCopy}
        onApply={pageData?.isEditable ? applyTranslation : undefined}
        customInstruction={customInstruction}
        onSetCustomInstruction={setCustomInstruction}
        onRetranslate={() => handleTranslate(selectedLanguage)}
        isTranslating={isTranslating}
      />

      {showSubscribeModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowSubscribeModal(false)} />
          <div
            className="relative w-full max-w-md rounded-[28px] border p-6 shadow-2xl"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
            }}
          >
            <button
              onClick={() => setShowSubscribeModal(false)}
              className="absolute right-4 top-4 opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
              style={{ color: "var(--editor-text)" }}
              aria-label="Close subscribe modal"
            >
              <X size={16} />
            </button>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] opacity-45 text-[var(--editor-text)]">Subscriber</p>
            <h3 className="mt-3 text-2xl font-black text-[var(--editor-text)]">Get updates in your inbox</h3>
            <p className="mt-2 text-sm leading-7 opacity-70 text-[var(--editor-text)]">
              Join the subscriber list to get new features, improvements, and product updates.
            </p>

            {showSubscribeSuccess ? (
              <div
                className="mt-6 rounded-2xl px-4 py-3 text-sm font-semibold"
                style={{
                  background: "color-mix(in srgb, #22c55e 12%, transparent)",
                  color: "#16a34a",
                }}
              >
                Subscription request sent successfully.
              </div>
            ) : (
              <>
                <input
                  type="email"
                  value={subscribeEmail}
                  onChange={(e) => {
                    setSubscribeEmail(e.target.value);
                    setSubscribeError("");
                  }}
                  placeholder="your@email.com"
                  className="mt-6 w-full rounded-2xl border px-4 py-3 text-sm outline-none"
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
                  onClick={handleSubscribe}
                  disabled={isSubscribeSubmitting}
                  className="mt-4 w-full rounded-2xl px-4 py-3 text-sm font-bold transition-opacity disabled:opacity-50 cursor-pointer"
                  style={{ background: "var(--accent-color)", color: "var(--editor-bg)" }}
                >
                  {isSubscribeSubmitting ? "Submitting..." : "Subscribe"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showUpdatesModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center px-4 py-8">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowUpdatesModal(false)} />
          <div
            className="relative w-full max-w-2xl rounded-[28px] border p-6 shadow-2xl"
            style={{
              background: "var(--editor-bg)",
              borderColor: "var(--border-color)",
            }}
          >
            <button
              onClick={() => setShowUpdatesModal(false)}
              className="absolute right-4 top-4 opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
              style={{ color: "var(--editor-text)" }}
              aria-label="Close updates modal"
            >
              <X size={16} />
            </button>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] opacity-45 text-[var(--editor-text)]">Updates</p>
            <h3 className="mt-3 text-2xl font-black text-[var(--editor-text)]">Recent product changes</h3>
            <p className="mt-2 text-sm leading-7 opacity-70 text-[var(--editor-text)]">
              Here you can see what features were added, when they were added, and which part of Blank Notes changed.
            </p>
            <div className="mt-6 max-h-[60vh] space-y-4 overflow-y-auto pr-1">
              {PRODUCT_UPDATES.map((item) => (
                <div
                  key={`${item.date}-${item.title}`}
                  className="rounded-2xl border p-4"
                  style={{
                    borderColor: "color-mix(in srgb, var(--border-color) 92%, transparent)",
                    background: "color-mix(in srgb, var(--editor-text) 3%, transparent)",
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-45 text-[var(--editor-text)]">
                      {item.date}
                    </span>
                    <span
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      style={{
                        background: "color-mix(in srgb, var(--editor-text) 6%, transparent)",
                        color: "var(--editor-text)",
                      }}
                    >
                      {item.area}
                    </span>
                  </div>
                  <h4 className="mt-3 text-base font-bold text-[var(--editor-text)]">{item.title}</h4>
                  <p className="mt-2 text-sm leading-7 opacity-70 text-[var(--editor-text)]">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* QR Code Display Modal */}
      <QrCodeDisplayModal
        isOpen={showQrModal}
        onClose={() => setShowQrModal(false)}
        url={typeof window !== "undefined" ? window.location.href : ""}
        title={
          pageData.title && pageData.title.toLowerCase() !== "untitled" && pageData.title.toLowerCase() !== "note"
            ? pageData.title
            : plainTextContent.trim().split("\n").map(l => l.trim()).filter(Boolean)[0] || "Note"
        }
      />

      <style jsx global>{`
        .font-draft { font-family: 'Inter', sans-serif; }
        .font-classic { font-family: 'Merriweather', serif; }
        .font-modern { font-family: 'Courier Prime', monospace; }
        .font-typewriter { font-family: 'Courier Prime', monospace; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        
        [contenteditable]:empty:before {
          content: attr(data-placeholder);
          color: var(--editor-text);
          opacity: 0.3;
          cursor: text;
        }
      `}</style>
    </main>
  );
}
