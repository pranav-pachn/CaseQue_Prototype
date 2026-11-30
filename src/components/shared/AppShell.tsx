"use client";

import React, { useState } from "react";
import { Sidebar } from "@/components/shared/Sidebar";
import { TopTitlebar } from "@/components/shared/TopTitlebar";
import { useThemeMode } from "@/hooks/use-theme";

interface AppShellProps {
  children: React.ReactNode;
  activeCaseLabel?: string;
  onOpenNewCase?: () => void;
}

export function AppShell({
  children,
  activeCaseLabel,
  onOpenNewCase,
}: AppShellProps) {
  const { themeMode, setThemeMode } = useThemeMode();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const contextLabel = activeCaseLabel
    ? `Case Intake · ${activeCaseLabel}`
    : "Casework Queue";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopTitlebar
        contextLabel={contextLabel}
        sidebarCollapsed={sidebarCollapsed}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
        onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
      />

      <div className="flex flex-1 flex-col lg:flex-row">
        <Sidebar
          collapsed={sidebarCollapsed}
          themeMode={themeMode}
          onChangeTheme={setThemeMode}
          activeCaseLabel={activeCaseLabel}
          onOpenNewCase={onOpenNewCase}
        />

        <main className="min-w-0 flex-1 overflow-x-clip bg-[var(--bg-surface)] lg:rounded-tl-2xl lg:border-t lg:border-l lg:border-[var(--border-subtle)] print:rounded-none print:border-0">
          <div className="min-h-[calc(100vh-2.5rem)]">{children}</div>
        </main>
      </div>
    </div>
  );
}
