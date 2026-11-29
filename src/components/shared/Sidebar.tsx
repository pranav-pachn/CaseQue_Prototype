"use client";

import React, { useState } from "react";
import {
  FileCheck2,
  Home,
  Languages,
  Menu,
  Mic,
  Monitor,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { CaseRecord } from "@/core/types";
import { ThemeMode } from "@/hooks/use-theme";

export type NavTab = "queue" | "workspace" | "mic-languages" | "audit";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeCase: CaseRecord | null;
  onResetDemo: () => void;
  totalCases: number;
  collapsed?: boolean;
  themeMode?: ThemeMode;
  onChangeTheme?: (mode: ThemeMode) => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  activeCase,
  onResetDemo,
  totalCases,
  collapsed = false,
  themeMode = "system",
  onChangeTheme,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    {
      id: "queue",
      label: "Case Queue",
      icon: <Home className="h-4 w-4" />,
      badge: String(totalCases),
    },
    {
      id: "workspace",
      label: "Workspace",
      icon: <Mic className="h-4 w-4" />,
      badge: activeCase ? activeCase.caseNumber.slice(-4) : undefined,
    },
    {
      id: "mic-languages",
      label: "Languages & Mic",
      icon: <Languages className="h-4 w-4" />,
    },
    {
      id: "audit",
      label: "Audit & Export",
      icon: <FileCheck2 className="h-4 w-4" />,
    },
  ];

  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const renderSidebarInner = () => (
    <>
      <div>
        {/* Clean Wispr Flow-style Logo + Wordmark (no Copilot pill) */}
        <div className="mb-6 flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/casecue-mark.png"
              alt="caseQue"
              className="h-7 w-7 shrink-0 object-contain"
            />
            <span className="text-[17px] font-semibold tracking-tight text-[#1A1A1A] dark:text-[#F3F2EE]">
              caseQue
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1 text-[#6B6B6B] hover:bg-[#EAE6DC] dark:text-[#A1A09A] dark:hover:bg-[#2C2C2C] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] font-medium transition-colors duration-150 ${
                  isActive
                    ? "bg-[#EAE6DC] text-[#1A1A1A] dark:bg-[#2A2A2A] dark:text-[#F3F2EE]"
                    : "text-[#57544D] hover:bg-[#EFECE4] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#242424] dark:hover:text-[#F3F2EE]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={
                      isActive
                        ? "text-[#1A1A1A] dark:text-[#F3F2EE]"
                        : "text-[#6B6B6B] dark:text-[#8E8D87]"
                    }
                  >
                    {item.icon}
                  </span>
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {item.badge && (
                  <span className="tabular-nums rounded-full bg-white/85 px-2 py-0.5 text-[11px] font-medium text-[#6B6B6B] dark:bg-[#1E1E1E] dark:text-[#A1A09A]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Mobile Theme Switcher inside Drawer */}
        {onChangeTheme && (
          <div className="mt-5 rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] p-2.5 dark:border-[#2C2C2C] dark:bg-[#1E1E1E] lg:hidden">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B6B6B] dark:text-[#A1A09A]">
              Appearance
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
                  { id: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> },
                  { id: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" /> },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeTheme(m.id)}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11.5px] font-medium ${
                    themeMode === m.id
                      ? "bg-[#1A1A1A] text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
                      : "text-[#6B6B6B] hover:bg-[#EAE6DC] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A]"
                  }`}
                >
                  {m.icon}
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Trust, Caseworker Profile & Reset Controls */}
      <div className="mt-6 space-y-2.5 border-t border-[#E6E2D8] pt-3 pb-10 dark:border-[#2A2A2A] lg:pb-2">
        <div className="flex items-center gap-2.5 px-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1A1A1A] text-[11px] font-semibold text-white dark:bg-[#F3F2EE] dark:text-[#141414]">
            PS
          </div>
          <div className="min-w-0">
            <div className="truncate text-[12px] font-medium text-[#1A1A1A] dark:text-[#F3F2EE]">
              Priya Sharma
            </div>
            <div className="text-[10.5px] text-[#6B6B6B] dark:text-[#A1A09A]">
              Helpline Desk
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2 px-2 text-[11px] leading-snug text-[#6B6B6B] dark:text-[#A1A09A]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F5C4D] dark:text-[#48B89F]" />
          <span>No audio stored; human approval required.</span>
        </div>

        <button
          type="button"
          onClick={() => {
            onResetDemo();
            setMobileOpen(false);
          }}
          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-[#6B6B6B] transition-colors duration-150 hover:bg-[#EAE6DC] hover:text-[#1A1A1A] dark:text-[#A1A09A] dark:hover:bg-[#2A2A2A] dark:hover:text-[#F3F2EE]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset demo cases
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Compact Mobile Header (< lg) */}
      <div className="no-print flex items-center justify-between border-b border-[#E6E2D8] bg-[#F6F4EE] px-4 py-2.5 dark:border-[#2A2A2A] dark:bg-[#141414] lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-[#E2DDD2] bg-white p-1.5 text-[#1A1A1A] dark:border-[#333333] dark:bg-[#232323] dark:text-[#F3F2EE]"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <img
              src="/casecue-mark.png"
              alt="caseQue"
              className="h-6 w-6 shrink-0 object-contain"
            />
            <span className="text-[15px] font-semibold tracking-tight text-[#1A1A1A] dark:text-[#F3F2EE]">
              caseQue
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onChangeTheme && (
            <button
              type="button"
              onClick={() =>
                onChangeTheme(
                  themeMode === "light"
                    ? "dark"
                    : themeMode === "dark"
                    ? "system"
                    : "light"
                )
              }
              title={`Theme: ${themeMode}`}
              aria-label="Cycle theme"
              className="rounded-full bg-white p-1.5 text-[#4A463F] ring-1 ring-[#E2DDD2] dark:bg-[#232323] dark:text-[#F3F2EE] dark:ring-[#333333]"
            >
              {themeMode === "dark" ? (
                <Moon className="h-3.5 w-3.5" />
              ) : themeMode === "system" ? (
                <Monitor className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleNav("queue")}
            className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium ${
              activeTab === "queue"
                ? "bg-[#1A1A1A] text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
                : "bg-white text-[#4A463F] ring-1 ring-[#E2DDD2] dark:bg-[#232323] dark:text-[#A1A09A] dark:ring-[#333333]"
            }`}
          >
            Queue ({totalCases})
          </button>
          {activeCase && (
            <button
              type="button"
              onClick={() => handleNav("workspace")}
              className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium ${
                activeTab === "workspace"
                  ? "bg-[#1A1A1A] text-white dark:bg-[#F3F2EE] dark:text-[#141414]"
                  : "bg-white text-[#4A463F] ring-1 ring-[#E2DDD2] dark:bg-[#232323] dark:text-[#A1A09A] dark:ring-[#333333]"
              }`}
            >
              {activeCase.caseNumber.slice(-4)}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1A1A1A]/35 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-68 flex-col justify-between bg-[#F6F4EE] px-4 py-5 shadow-xl dark:bg-[#141414]">
            {renderSidebarInner()}
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      {!collapsed && (
        <aside className="no-print hidden w-56 shrink-0 flex-col justify-between bg-[#F6F4EE] px-3 pb-4 pt-1.5 dark:bg-[#141414] lg:flex">
          {renderSidebarInner()}
        </aside>
      )}
    </>
  );
}
