"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  Minus,
  Monitor,
  Moon,
  PanelLeft,
  ShieldCheck,
  Square,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { ThemeMode } from "@/hooks/use-theme";

interface TopTitlebarProps {
  sidebarCollapsed: boolean;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  onToggleSidebar: () => void;
  onOpenAudit: () => void;
  onOpenSettings: () => void;
}

export function TopTitlebar({
  sidebarCollapsed,
  themeMode,
  onChangeTheme,
  onToggleSidebar,
  onOpenAudit,
  onOpenSettings,
}: TopTitlebarProps) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsDesktop(Boolean(window.casecueDesktop?.isDesktop));
  }, []);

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
    <div className="no-print app-drag hidden h-10 shrink-0 items-center justify-between bg-[#F6F4EE] px-3.5 dark:bg-[#141414] lg:flex">
      {/* Left side: Wispr Flow sidebar toggle + profile icon */}
      <div className="app-no-drag flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label="Toggle sidebar"
          className="rounded-lg p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
        >
          <PanelLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Caseworker profile & mic setup"
          aria-label="Caseworker profile"
          className="rounded-lg p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
        >
          <UserCircle2 className="h-4 w-4" />
        </button>
      </div>

      {/* Right side: Wispr Flow lavender pill + Theme Switcher + Bell + Windows controls */}
      <div className="app-no-drag flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenAudit}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE7FF] px-3 py-1 text-[11.5px] font-medium text-[#5B469E] transition-colors duration-150 hover:bg-[#E5D9FF] dark:bg-[#5E35B1] dark:text-white dark:hover:bg-[#6D42C7]"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Deterministic · Local
        </button>

        {/* Wispr Flow Theme Toggle Dropdown (Light / Dark / System) */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            title={`Theme: ${themeMode}`}
            aria-label="Change color theme"
            aria-expanded={menuOpen}
            className="rounded-lg p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
          >
            {themeMode === "dark" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : themeMode === "system" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Theme options"
              className="absolute right-0 top-9 z-50 w-36 rounded-xl border border-[#ECE9E2] bg-white p-1 shadow-xl dark:border-[#343434] dark:bg-[#232323]"
            >
              {themeOptions.map((opt) => {
                const selected = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      onChangeTheme(opt.id);
                      setMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors duration-150 ${
                      selected
                        ? "bg-[#F3F0E8] text-[#1A1A1A] dark:bg-[#323232] dark:text-[#F3F2EE]"
                        : "text-[#57544D] hover:bg-[#FAF9F6] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2B2B2B] dark:hover:text-[#F3F2EE]"
                    }`}
                  >
                    <span className="w-3.5 shrink-0">
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className="text-[#6B6B6B] dark:text-[#A1A09A]">
                      {opt.icon}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAudit}
          title="Audit trail & export"
          aria-label="Audit trail"
          className="rounded-lg p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
        >
          <Bell className="h-3.5 w-3.5" />
        </button>

        {isDesktop && (
          <div className="ml-1 flex items-center border-l border-[#E2DDD2] pl-1.5 dark:border-[#2E2E2E]">
            <button
              type="button"
              onClick={() => window.casecueDesktop?.minimizeWindow?.()}
              aria-label="Minimize window"
              className="rounded-md p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.casecueDesktop?.maximizeWindow?.()}
              aria-label="Maximize window"
              className="rounded-md p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => window.casecueDesktop?.closeWindow?.()}
              aria-label="Close window"
              className="rounded-md p-1.5 text-[#57544D] transition-colors duration-150 hover:bg-[#FDEBEB] hover:text-[#B42318] dark:text-[#A1A09A] dark:hover:bg-[#3A1E1E] dark:hover:text-[#F28B82]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
