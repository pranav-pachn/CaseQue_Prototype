"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/shared/AppShell";
import { CaseListView } from "@/components/intake/CaseListView";
import { NewCaseModal } from "@/components/intake/NewCaseModal";
import { FeedbackState } from "@/components/shared/StatusBanner";
import {
  createCaseApi,
  deleteCaseApi,
  fetchCases,
  seedDemoCasesApi,
} from "@/lib/api/intake-client";
import { CaseSummaryDto, IntakeLanguage } from "@/types/intake";

export default function CasesPage() {
  const router = useRouter();
  const [cases, setCases] = useState<CaseSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<FeedbackState>({
    kind: "idle",
  });
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [creatingCase, setCreatingCase] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadCases = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const items = await fetchCases();
      setCases(items);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Failed to load saved cases."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const handleSeedDemoCases = async () => {
    setSeeding(true);
    setActionStatus({
      kind: "loading",
      message: "Seeding synthetic demo cases...",
    });
    try {
      const result = await seedDemoCasesApi();
      const refreshed = await fetchCases();
      setCases(refreshed);
      setActionStatus({
        kind: "success",
        message:
          result.insertedCases > 0
            ? `Loaded ${result.insertedCases} synthetic demo ${
                result.insertedCases === 1 ? "case" : "cases"
              }.`
            : "All 3 synthetic demo cases are already loaded.",
      });
    } catch (error) {
      setActionStatus({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Failed to seed demo cases.",
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateCase = async (payload: {
    title?: string;
    caseworkerName?: string;
    language: IntakeLanguage;
  }) => {
    setCreatingCase(true);
    setCreateError(null);
    try {
      const created = await createCaseApi(payload);
      setNewCaseOpen(false);
      router.push(`/cases/${created.id}`);
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : "Failed to create case."
      );
    } finally {
      setCreatingCase(false);
    }
  };

  const handleDeleteCase = async (caseId: string) => {
    setDeletingId(caseId);
    setActionStatus({ kind: "loading", message: "Deleting case..." });
    try {
      await deleteCaseApi(caseId);
      setCases((prev) => prev.filter((item) => item.id !== caseId));
      setActionStatus({
        kind: "success",
        message: "Case removed from SQLite.",
      });
    } catch (error) {
      setActionStatus({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Failed to delete case.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell
      onOpenNewCase={() => {
        setCreateError(null);
        setNewCaseOpen(true);
      }}
    >
      <CaseListView
        cases={cases}
        loading={loading}
        seeding={seeding}
        loadError={loadError}
        actionStatus={actionStatus}
        deletingId={deletingId}
        onRetryLoad={() => void loadCases()}
        onSeedDemoCases={() => void handleSeedDemoCases()}
        onDismissActionStatus={() => setActionStatus({ kind: "idle" })}
        onOpenNewCaseModal={() => {
          setCreateError(null);
          setNewCaseOpen(true);
        }}
        onDeleteCase={(id) => void handleDeleteCase(id)}
      />

      <NewCaseModal
        open={newCaseOpen}
        submitting={creatingCase}
        errorMessage={createError}
        onClose={() => setNewCaseOpen(false)}
        onCreate={handleCreateCase}
      />
    </AppShell>
  );
}
