"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Monitor, Moon, PanelLeft, Sun } from "lucide-react";
import { ThemeMode } from "@/hooks/use-theme";

interface TopTitlebarProps {
  contextLabel?: string;
  sidebarCollapsed: boolean;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  onToggleSidebar: () => void;
}

export function TopTitlebar({
  contextLabel = "Casework Queue",
  sidebarCollapsed,
  themeMode,
  onChangeTheme,
  onToggleSidebar,
}: TopTitlebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  const themeOptions: Array<{
    id: ThemeMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
    { id: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> },
    { id: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="no-print sticky top-0 z-30 hidden h-10 shrink-0 items-center justify-between bg-[var(--bg-canvas)]/95 px-4 backdrop-blur-xs lg:flex">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label="Toggle sidebar"
          className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <span className="h-3.5 w-px bg-[var(--border-default)]" />

        <span className="type-meta font-medium text-[var(--text-secondary)]">
          {contextLabel}
        </span>
      </div>

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          title={`Theme: ${themeMode}`}
          aria-label="Change color theme"
          aria-expanded={menuOpen}
          className="inline-flex items-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-default)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          {themeMode === "dark" ? (
            <Moon className="h-3.5 w-3.5" />
          ) : (
            <Sun className="h-3.5 w-3.5" />
          )}
          <span className="capitalize">{themeMode}</span>
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Theme options"
            className="absolute right-0 top-9 z-50 w-36 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 shadow-lg"
          >
            {themeOptions.map((opt) => {
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onChangeTheme(opt.id);
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12.5px] transition-colors duration-150 ${
                    active
                      ? "bg-[var(--bg-secondary)] font-medium text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {opt.icon}
                    {opt.label}
                  </span>
                  {active && (
                    <Check className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
}
