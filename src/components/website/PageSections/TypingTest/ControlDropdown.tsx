"use client";

import React, { useEffect, useRef } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface ControlDropdownOption {
  value: string;
  label: string;
}

interface ControlDropdownProps {
  label: string;
  value: string;
  options: ControlDropdownOption[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (value: string) => void;
  icon?: React.ReactNode;
}

/**
 * Theme-aware dropdown pill that stays open on click until an option is chosen or clicked outside.
 */
export default function ControlDropdown({
  label,
  value,
  options,
  isOpen,
  onToggle,
  onClose,
  onSelect,
  icon,
}: ControlDropdownProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const selectedOption = options.find((option) => option.value === value);

  return (
    <div
      ref={containerRef}
      className="relative"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={`inline-flex items-center gap-2 rounded-full border bg-[var(--navbar-bg)] px-4 py-2.5 text-sm backdrop-blur-xl transition-colors cursor-pointer ${
          isOpen
            ? "border-[var(--accent-color)]/45 ring-2 ring-[var(--accent-color)]/10"
            : "border-[var(--border-color)] hover:border-[var(--accent-color)]/30"
        }`}
      >
        {icon}
        <span className="opacity-55">{label}</span>
        <span className="font-medium">{selectedOption?.label ?? value}</span>
        <ChevronDown
          size={15}
          className={`opacity-65 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute left-0 top-full z-[120] mt-2 min-w-[180px] max-h-64 overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--editor-bg)] p-1.5 text-[var(--editor-text)] shadow-[0_18px_45px_rgba(0,0,0,0.18)]"
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(option.value);
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[var(--accent-color)]/10 font-semibold text-[var(--editor-text)]"
                    : "text-[var(--editor-text)]/80 hover:bg-[var(--accent-color)]/6 hover:text-[var(--editor-text)]"
                }`}
              >
                <span>{option.label}</span>
                {isSelected && (
                  <Check size={14} className="shrink-0 text-[var(--accent-color)]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
