"use client";

import React, { useEffect, useState, useRef } from "react";
import QRCode from "qrcode";
import { X, Copy, Check, Download, ExternalLink, QrCode } from "lucide-react";

interface QrCodeDisplayModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  title?: string;
}

export default function QrCodeDisplayModal({
  isOpen,
  onClose,
  url,
  title = "Note",
}: QrCodeDisplayModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(true);

  const displayTitle = (() => {
    if (!title || title.toLowerCase() === "untitled" || title.toLowerCase() === "untitled note") {
      return "Note";
    }
    const words = title.trim().split(/\s+/).filter(Boolean);
    if (words.length > 4) {
      return words.slice(0, 4).join(" ") + "...";
    }
    return words.join(" ");
  })();

  useEffect(() => {
    if (!isOpen || !url) return;

    let isMounted = true;
    setIsGenerating(true);

    QRCode.toDataURL(url, {
      width: 400,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
      errorCorrectionLevel: "M",
    })
      .then((dataUrl) => {
        if (isMounted) {
          setQrDataUrl(dataUrl);
          setIsGenerating(false);
        }
      })
      .catch((err) => {
        console.error("QR Code Generation Error:", err);
        if (isMounted) setIsGenerating(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, url]);

  if (!isOpen) return null;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `blank-notes-qr-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-3xl border p-6 shadow-2xl flex flex-col items-center gap-5 transition-all text-center"
        style={{
          background: "var(--editor-bg)",
          borderColor: "var(--border-color)",
          color: "var(--editor-text)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full opacity-40 hover:opacity-100 transition-opacity cursor-pointer"
          style={{ background: "color-mix(in srgb, var(--editor-text) 8%, transparent)" }}
          aria-label="Close"
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center gap-2 pt-2">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-1"
            style={{
              background: "color-mix(in srgb, var(--accent-color) 12%, transparent)",
              color: "var(--accent-color)",
            }}
          >
            <QrCode size={24} />
          </div>
          <h3 className="text-[17px] font-bold tracking-tight text-center max-w-[280px] truncate" title={title}>
            {displayTitle}
          </h3>
          <p className="text-[12px] opacity-50 max-w-[260px] leading-relaxed">
            Scan this QR code with any mobile camera or scanner to instantly open this note.
          </p>
        </div>

        {/* QR Code Canvas / Image Container */}
        <div className="relative p-4 rounded-2xl bg-white shadow-inner flex items-center justify-center">
          {isGenerating ? (
            <div className="w-56 h-56 flex flex-col items-center justify-center gap-3 text-neutral-500">
              <span className="w-6 h-6 border-2 border-neutral-400 border-t-transparent rounded-full animate-spin" />
              <span className="text-[11px] font-medium">Generating QR...</span>
            </div>
          ) : qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt="Note QR Code"
              className="w-56 h-56 rounded-lg object-contain"
            />
          ) : (
            <div className="w-56 h-56 flex items-center justify-center text-[12px] text-red-500">
              Failed to load QR code
            </div>
          )}
        </div>

        {/* URL Box */}
        <div
          className="w-full flex items-center gap-2 rounded-xl px-3 py-2 border text-left"
          style={{
            background: "color-mix(in srgb, var(--editor-text) 4%, transparent)",
            borderColor: "var(--border-color)",
          }}
        >
          <span className="text-[11px] font-mono truncate flex-1 opacity-70 select-all">
            {url}
          </span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-lg opacity-50 hover:opacity-100 transition-opacity"
            title="Open link"
          >
            <ExternalLink size={13} />
          </a>
        </div>

        {/* Action Buttons */}
        <div className="w-full grid grid-cols-2 gap-2.5">
          <button
            onClick={handleCopyLink}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-[12px] font-bold transition-all active:scale-[0.98] cursor-pointer"
            style={{
              background: copied
                ? "color-mix(in srgb, var(--accent-color) 20%, transparent)"
                : "color-mix(in srgb, var(--editor-text) 10%, transparent)",
              color: copied ? "var(--accent-color)" : "var(--editor-text)",
            }}
          >
            {copied ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} />}
            <span>{copied ? "Copied!" : "Copy Link"}</span>
          </button>

          <button
            onClick={handleDownload}
            disabled={!qrDataUrl}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-[12px] font-bold transition-all active:scale-[0.98] cursor-pointer disabled:opacity-40"
            style={{
              background: "var(--accent-color)",
              color: "var(--editor-bg)",
            }}
          >
            <Download size={14} />
            <span>Save QR</span>
          </button>
        </div>
      </div>
    </div>
  );
}

