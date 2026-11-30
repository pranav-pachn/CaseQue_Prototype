"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  Inbox,
  Menu,
  Monitor,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { ThemeMode } from "@/hooks/use-theme";

interface SidebarProps {
  collapsed: boolean;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  activeCaseLabel?: string;
  onOpenNewCase?: () => void;
}

export function Sidebar({
  collapsed,
  themeMode,
  onChangeTheme,
  activeCaseLabel,
  onOpenNewCase,
}: SidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isQueue = pathname === "/";
  const isWorkspace = pathname.startsWith("/cases/");

  const renderInner = () => (
    <>
      <div>
        <div className="mb-6 flex items-center justify-between px-2 pt-1">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/casecue-mark.png"
              alt="CaseCue"
              className="h-6 w-6 shrink-0 object-contain"
            />
            <span className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
              CaseCue
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Main navigation">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors duration-150 ${
              isQueue
                ? "bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            }`}
          >
            {isQueue && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[var(--accent-primary)]"
              />
            )}
            <Inbox className="h-4 w-4 shrink-0" />
            <span>Casework</span>
          </Link>

          {isWorkspace && (
            <div className="relative flex w-full items-center justify-between rounded-lg bg-[var(--bg-secondary)] px-3 py-2 text-[14px] font-medium text-[var(--text-primary)]">
              <span
                aria-hidden="true"
                className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[var(--accent-primary)]"
              />
              <span className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                <span className="truncate">Active Intake</span>
              </span>
              {activeCaseLabel && (
                <span className="type-case-number ml-2 shrink-0 text-[var(--text-muted)]">
                  #{activeCaseLabel}
                </span>
              )}
            </div>
          )}

          {onOpenNewCase && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenNewCase();
              }}
              className="mt-2 flex w-full items-center gap-2.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[14px] font-medium text-[var(--accent-primary)] transition-colors duration-150 hover:border-[var(--accent-primary-border)] hover:bg-[var(--accent-primary-soft)]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>New Case</span>
            </button>
          )}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex items-center gap-2.5 px-1.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border-default)]">
            PS
          </div>
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
              Priya Sharma
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Helpline Desk
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2 px-1.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
          <span>No audio stored; human approval required.</span>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5 lg:hidden">
          {(
            [
              { id: "light", label: "Light", icon: <Sun className="h-3 w-3" /> },
              { id: "dark", label: "Dark", icon: <Moon className="h-3 w-3" /> },
              {
                id: "system",
                label: "Auto",
                icon: <Monitor className="h-3 w-3" />,
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeTheme(opt.id)}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-[11.5px] font-medium transition-colors duration-150 ${
                themeMode === opt.id
                  ? "bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.icon}
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      <div className="no-print flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <img
            src="/casecue-mark.png"
            alt="CaseCue"
            className="h-5 w-5 object-contain"
          />
          <span className="text-[15px] font-semibold text-[var(--text-primary)]">
            CaseCue
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
          className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)]"
        >
          <Menu className="h-4 w-4" />
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col justify-between border-r border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 shadow-xl">
            {renderInner()}
          </aside>
        </div>
      )}

      {!collapsed && (
        <aside className="no-print hidden w-56 shrink-0 flex-col justify-between bg-[var(--bg-canvas)] px-3.5 pb-4 pt-2 lg:sticky lg:top-10 lg:flex lg:h-[calc(100vh-2.5rem)]">
          {renderInner()}
        </aside>
      )}
    </>
  );
}
