"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Square,
  Trash2,
} from "lucide-react";
import {
  SEGMENT_LANGUAGE_OPTIONS,
  SegmentLanguageCode,
  SpeakerRole,
  getSegmentLanguageLabel,
} from "@/types/intake";
import {
  ApiError,
  BatchJobStateDto,
  HealthStatusDto,
  PollBatchTranscriptionResponseDto,
  TranscribeAudioRequestPayload,
  TranscribeAudioResponseDto,
  fetchHealthApi,
} from "@/lib/api/intake-client";

const MAX_RECORDING_SECONDS = 180;
const REST_MAX_SECONDS = 30;
const BATCH_POLL_INTERVAL_MS = 2_000;
const BATCH_WAIT_TIMEOUT_MS = 120_000;

interface VoiceRecorderBarProps {
  consented: boolean;
  readOnly?: boolean;
  speaker: SpeakerRole;
  activeFollowupLabel?: string | null;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onTranscribeAudio: (
    payload: TranscribeAudioRequestPayload
  ) => Promise<TranscribeAudioResponseDto>;
  onPollBatchJob?: (
    jobId: string,
    params: {
      speaker: SpeakerRole;
      mode: "transcribe" | "codemix";
      previewOnly?: boolean;
    }
  ) => Promise<PollBatchTranscriptionResponseDto>;
  onSaveTranscribedSegment: (payload: {
    speaker: SpeakerRole;
    languageCode: SegmentLanguageCode;
    text: string;
    originalText: string;
    confidence: number;
    sourceType: "stt";
  }) => Promise<void>;
  onSaveAndAnalyzeSegment?: (payload: {
    speaker: SpeakerRole;
    languageCode: SegmentLanguageCode;
    text: string;
    originalText: string;
    confidence: number;
    sourceType: "stt";
  }) => Promise<void>;
}

interface PendingTranscriptPreview {
  originalText: string;
  draftText: string;
  languageCode: SegmentLanguageCode;
  confidence: number;
  provider: string;
  model: string;
  modeUsed: "transcribe" | "codemix";
  strategy: "single" | "chunked" | "batch";
  speaker: SpeakerRole;
}

type RecorderCaptureState =
  | "idle"
  | "recording"
  | "paused"
  | "recorded"
  | "processing"
  | "waiting_batch"
  | "preview"
  | "failed";

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceRecorderBar({
  consented,
  readOnly = false,
  speaker,
  activeFollowupLabel = null,
  containerRef,
  onTranscribeAudio,
  onPollBatchJob,
  onSaveTranscribedSegment,
  onSaveAndAnalyzeSegment,
}: VoiceRecorderBarProps) {
  const [sttMode, setSttMode] = useState<"transcribe" | "codemix">("transcribe");
  const [languageHint, setLanguageHint] = useState<
    "auto" | SegmentLanguageCode
  >("auto");
  const [health, setHealth] = useState<HealthStatusDto | null>(null);

  const [captureState, setCaptureState] =
    useState<RecorderCaptureState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedClip, setRecordedClip] = useState<{
    blob: Blob;
    durationSeconds: number;
    previewUrl: string;
  } | null>(null);
  const [batchJobInfo, setBatchJobInfo] = useState<{
    jobId: string;
    state: BatchJobStateDto;
  } | null>(null);
  const [pendingPreview, setPendingPreview] =
    useState<PendingTranscriptPreview | null>(null);

  const [isSavingPreview, setIsSavingPreview] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>([
    0.2, 0.35, 0.5, 0.3, 0.6, 0.4, 0.25, 0.45, 0.32, 0.2,
  ]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const meterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const discardOnStopRef = useRef(false);
  const pausedRef = useRef(false);
  const accumulatedMsRef = useRef(0);
  const activeStartMsRef = useRef<number | null>(null);
  const pollCancelledRef = useRef(false);

  const canPause =
    typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.prototype.pause === "function";

  useEffect(() => {
    fetchHealthApi()
      .then((res) => setHealth(res))
      .catch(() => setHealth(null));
  }, []);

  const revokeRecordedClip = useCallback(
    (clip: { previewUrl: string } | null) => {
      if (clip?.previewUrl) {
        URL.revokeObjectURL(clip.previewUrl);
      }
    },
    []
  );

  const cleanupMedia = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
    activeStartMsRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      pollCancelledRef.current = true;
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const computeElapsedSeconds = useCallback((): number => {
    const runningMs =
      activeStartMsRef.current !== null
        ? Date.now() - activeStartMsRef.current
        : 0;
    return Math.min(
      MAX_RECORDING_SECONDS,
      Math.floor((accumulatedMsRef.current + runningMs) / 1000)
    );
  }, []);

  const stopRecording = useCallback(
    (discard = false) => {
      discardOnStopRef.current = discard;
      if (activeStartMsRef.current !== null) {
        accumulatedMsRef.current += Date.now() - activeStartMsRef.current;
        activeStartMsRef.current = null;
      }
      pausedRef.current = false;

      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      if (discard) {
        cleanupMedia();
        setCaptureState("idle");
        setElapsedSeconds(0);
        accumulatedMsRef.current = 0;
        setErrorNote(null);
        setStatusNote("Recording cancelled.");
      }
    },
    [cleanupMedia]
  );

  const pauseRecording = () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.pause();
      if (activeStartMsRef.current !== null) {
        accumulatedMsRef.current += Date.now() - activeStartMsRef.current;
        activeStartMsRef.current = null;
      }
      pausedRef.current = true;
      setCaptureState("paused");
    }
  };

  const resumeRecording = () => {
    if (recorderRef.current?.state === "paused") {
      recorderRef.current.resume();
      activeStartMsRef.current = Date.now();
      pausedRef.current = false;
      setCaptureState("recording");
    }
  };

  const resetToIdle = useCallback(
    (note?: string) => {
      pollCancelledRef.current = true;
      if (recordedClip) {
        revokeRecordedClip(recordedClip);
      }
      setRecordedClip(null);
      setPendingPreview(null);
      setBatchJobInfo(null);
      setCaptureState("idle");
      setElapsedSeconds(0);
      accumulatedMsRef.current = 0;
      setErrorNote(null);
      if (note !== undefined) {
        setStatusNote(note || null);
      }
    },
    [recordedClip, revokeRecordedClip]
  );

  const cancelBatchWait = () => {
    pollCancelledRef.current = true;
    setBatchJobInfo(null);
    setCaptureState(recordedClip ? "recorded" : "idle");
    setStatusNote(
      "Stopped waiting for batch job. Recording is preserved — retry or enter text manually."
    );
  };

  const submitRecordedClip = useCallback(async () => {
    if (
      !recordedClip ||
      captureState === "processing" ||
      captureState === "waiting_batch"
    ) {
      return;
    }

    const durationSeconds = Math.max(
      1,
      Math.round(recordedClip.durationSeconds)
    );
    const useAsyncBatch =
      durationSeconds > REST_MAX_SECONDS && Boolean(onPollBatchJob);

    pollCancelledRef.current = false;
    setCaptureState("processing");
    setBatchJobInfo(null);
    setErrorNote(null);
    setStatusNote(null);

    try {
      const initial = await onTranscribeAudio({
        audioBlobs: [recordedClip.blob],
        durationSeconds,
        speaker,
        mode: sttMode,
        languageCode: languageHint,
        previewOnly: true,
        asyncBatch: useAsyncBatch,
      });

      if (initial.preview) {
        setPendingPreview({
          originalText: initial.preview.text,
          draftText: initial.preview.text,
          languageCode: initial.preview.languageCode,
          confidence: initial.preview.confidence,
          provider: initial.stt.provider,
          model: initial.stt.model,
          modeUsed: initial.stt.modeUsed,
          strategy: initial.stt.strategy,
          speaker: initial.preview.speaker,
        });
        setCaptureState("preview");
        return;
      }

      if (initial.segment) {
        resetToIdle(
          `Saved transcribed segment (#${initial.segment.sequence}). Audio was not stored.`
        );
        return;
      }

      if (initial.job && onPollBatchJob) {
        setBatchJobInfo({
          jobId: initial.job.jobId,
          state: initial.job.state,
        });
        setCaptureState("waiting_batch");

        const deadline = Date.now() + BATCH_WAIT_TIMEOUT_MS;
        while (!pollCancelledRef.current && Date.now() <= deadline) {
          await new Promise((resolve) =>
            setTimeout(resolve, BATCH_POLL_INTERVAL_MS)
          );
          if (pollCancelledRef.current) return;

          const polled = await onPollBatchJob(initial.job.jobId, {
            speaker,
            mode: sttMode,
            previewOnly: true,
          });

          setBatchJobInfo({
            jobId: initial.job.jobId,
            state: polled.status,
          });

          if (polled.status === "Completed" && polled.preview) {
            setBatchJobInfo(null);
            setPendingPreview({
              originalText: polled.preview.text,
              draftText: polled.preview.text,
              languageCode: polled.preview.languageCode,
              confidence: polled.preview.confidence,
              provider: polled.stt?.provider ?? initial.stt.provider,
              model: polled.stt?.model ?? initial.stt.model,
              modeUsed: polled.stt?.modeUsed ?? initial.stt.modeUsed,
              strategy: "batch",
              speaker: polled.preview.speaker,
            });
            setCaptureState("preview");
            return;
          }

          if (polled.status === "Failed") {
            setBatchJobInfo(null);
            setCaptureState("failed");
            setErrorNote(
              polled.error ||
                "Batch transcription failed. Your recording is preserved — retry or enter text manually."
            );
            return;
          }
        }

        if (!pollCancelledRef.current) {
          setBatchJobInfo(null);
          setCaptureState("failed");
          setErrorNote(
            "Batch transcription timed out waiting for completion. Recording is preserved — retry or enter text manually."
          );
        }
        return;
      }

      setCaptureState("failed");
      setErrorNote(
        "Unexpected transcription response. Recording is preserved — retry or type manually."
      );
    } catch (err) {
      if (pollCancelledRef.current) return;
      setBatchJobInfo(null);
      setCaptureState("failed");
      if (err instanceof ApiError) {
        setErrorNote(err.message);
      } else {
        setErrorNote(
          err instanceof Error
            ? err.message
            : "Transcription failed. Replay audio, retry, or enter text manually."
        );
      }
    }
  }, [
    captureState,
    languageHint,
    onPollBatchJob,
    onTranscribeAudio,
    recordedClip,
    resetToIdle,
    speaker,
    sttMode,
  ]);

  const handleSavePreview = async () => {
    if (!pendingPreview || !pendingPreview.draftText.trim() || isSavingPreview) {
      return;
    }
    setIsSavingPreview(true);
    setErrorNote(null);
    try {
      const payload = {
        speaker: pendingPreview.speaker,
        languageCode: pendingPreview.languageCode,
        text: pendingPreview.draftText.trim(),
        originalText: pendingPreview.originalText,
        confidence: pendingPreview.confidence,
        sourceType: "stt" as const,
      };
      if (onSaveAndAnalyzeSegment) {
        await onSaveAndAnalyzeSegment(payload);
        resetToIdle("Saved transcript segment and updated case intelligence.");
      } else {
        await onSaveTranscribedSegment(payload);
        resetToIdle("Saved transcript segment (original STT text preserved).");
      }
    } catch (err) {
      setErrorNote(
        err instanceof Error
          ? err.message
          : "Failed to save transcript preview."
      );
    } finally {
      setIsSavingPreview(false);
    }
  };

  const startRecording = async () => {
    if (
      !consented ||
      readOnly ||
      captureState !== "idle" ||
      !sttConfigured ||
      isSavingPreview
    ) {
      return;
    }
    setErrorNote(null);
    setStatusNote(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorNote(
        "Microphone recording is unavailable in this browser. Type or paste the transcript manually below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      discardOnStopRef.current = false;
      pausedRef.current = false;
      accumulatedMsRef.current = 0;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupMedia();
        setCaptureState("failed");
        setErrorNote(
          "Recording was interrupted unexpectedly. Retry or use manual transcript entry below."
        );
      };

      recorder.onstop = () => {
        const wasDiscarded = discardOnStopRef.current;
        const durationSnapshot = Math.max(1, computeElapsedSeconds());
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const recordedBlob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        cleanupMedia();

        if (wasDiscarded) return;
        if (recordedBlob.size === 0) {
          setCaptureState("idle");
          setErrorNote(
            "Recorded audio was empty. Try again or enter text manually."
          );
          return;
        }

        const previewUrl = URL.createObjectURL(recordedBlob);
        setRecordedClip({
          blob: recordedBlob,
          durationSeconds: durationSnapshot,
          previewUrl,
        });
        setCaptureState("recorded");
      };

      recorder.start(250);
      activeStartMsRef.current = Date.now();
      setCaptureState("recording");
      setElapsedSeconds(0);

      // Attach lightweight Web Audio analyser for live waveform bars (non-fatal if unavailable)
      const AudioCtx =
        typeof window !== "undefined"
          ? window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext
          : undefined;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          source.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);

          meterTimerRef.current = setInterval(() => {
            if (pausedRef.current) return;
            analyser.getByteFrequencyData(bins);
            const nextLevels = Array.from({ length: 10 }, (_, idx) => {
              const raw = bins[idx % bins.length] ?? 0;
              return Math.min(1, Math.max(0.16, raw / 180));
            });
            setAudioLevels(nextLevels);
          }, 110);
        } catch {
          // Ignore visualizer errors; audio recording still proceeds normally
        }
      }

      timerRef.current = setInterval(() => {
        if (pausedRef.current) return;
        const nextSec = computeElapsedSeconds();
        setElapsedSeconds(nextSec);
        if (nextSec >= MAX_RECORDING_SECONDS) {
          stopRecording(false);
        }
      }, 250);
    } catch (err) {
      cleanupMedia();
      setCaptureState("idle");
      const rawMsg = err instanceof Error ? err.message : "";
      const isDenied =
        rawMsg.toLowerCase().includes("denied") ||
        rawMsg.toLowerCase().includes("permission") ||
        (err instanceof DOMException && err.name === "NotAllowedError");
      setErrorNote(
        isDenied
          ? "Microphone permission was denied. Allow mic access or type manually below."
          : "Microphone is unavailable. Use manual transcript entry below."
      );
    }
  };

  const sttConfigured = health?.providers.stt === "sarvam-configured";
  const isBusy =
    captureState === "processing" ||
    captureState === "waiting_batch" ||
    isSavingPreview;
  const canRecord = consented && !readOnly && sttConfigured && !isBusy;
  const isBatchLength =
    (recordedClip?.durationSeconds ?? 0) > REST_MAX_SECONDS;

  return (
    <div
      ref={containerRef}
      className="border-y border-[var(--border-default)] bg-[var(--bg-recessed)] px-5 py-3.5 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {captureState === "idle" && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 shadow-2xs">
              <button
                type="button"
                data-record-trigger="true"
                disabled={!canRecord}
                onClick={() => void startRecording()}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Mic className="h-4 w-4" />
                Record Response (up to 3 min)
              </button>

              <div
                aria-hidden="true"
                className="hidden h-5 items-center gap-[2.5px] px-1.5 sm:flex"
              >
                {[6, 11, 14, 9, 15, 10, 7, 13, 9, 6].map((h, idx) => (
                  <span
                    key={idx}
                    className={`w-[2px] rounded-full ${
                      canRecord
                        ? "bg-[var(--text-muted)]/60"
                        : "bg-[var(--border-strong)]/60"
                    }`}
                    style={{ height: `${h}px` }}
                  />
                ))}
              </div>
            </div>
          )}

          {(captureState === "recording" || captureState === "paused") && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`tabular-nums inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px] font-semibold ${
                  captureState === "recording"
                    ? "border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                    : "border-[var(--status-warning-border)] bg-[var(--status-warning-soft)] text-[var(--status-warning)]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    captureState === "recording"
                      ? "bg-[var(--status-danger)]"
                      : "bg-[var(--status-warning)]"
                  }`}
                />
                {captureState === "paused" ? "Paused" : "Recording"}{" "}
                {formatDuration(elapsedSeconds)} /{" "}
                {formatDuration(MAX_RECORDING_SECONDS)}
              </span>

              <div
                aria-hidden="true"
                className="hidden h-6 items-center gap-[3px] px-1 sm:flex"
              >
                {audioLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`w-[2.5px] rounded-full transition-all duration-100 ${
                      captureState === "recording"
                        ? "bg-[var(--accent-primary)]"
                        : "bg-[var(--text-muted)]/45"
                    }`}
                    style={{
                      height: `${
                        captureState === "recording"
                          ? Math.max(5, Math.round(lvl * 20))
                          : 6
                      }px`,
                    }}
                  />
                ))}
              </div>

              {canPause &&
                (captureState === "recording" ? (
                  <button
                    type="button"
                    onClick={pauseRecording}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeRecording}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[var(--accent-primary-hover)]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </button>
                ))}

              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--bg-surface)]"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>

              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
            </div>
          )}

          <select
            aria-label="STT mode"
            value={sttMode}
            disabled={
              !consented ||
              readOnly ||
              isBusy ||
              captureState === "recording" ||
              captureState === "paused"
            }
            onChange={(e) =>
              setSttMode(e.target.value as "transcribe" | "codemix")
            }
            className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
          >
            <option value="transcribe">Original script</option>
            <option value="codemix">Code-mixed</option>
          </select>

          <select
            aria-label="STT language hint"
            value={languageHint}
            disabled={
              !consented ||
              readOnly ||
              isBusy ||
              captureState === "recording" ||
              captureState === "paused"
            }
            onChange={(e) =>
              setLanguageHint(e.target.value as "auto" | SegmentLanguageCode)
            }
            className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
          >
            <option value="auto">Auto-detect language</option>
            {SEGMENT_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)]">
          <span className="capitalize">Speaker: {speaker}</span>
          {activeFollowupLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--status-warning)]">
                Answering: {activeFollowupLabel}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {health === null
              ? "Checking speech service..."
              : sttConfigured
              ? "Sarvam Saaras v4 · Audio not stored"
              : "Speech key not set · Manual entry active"}
          </span>
        </div>
      </div>

      {/* Mic Capture Scope & Duration Cue */}
      {consented && !readOnly && captureState === "idle" && sttConfigured && (
        <p className="type-meta mt-2 text-[var(--text-muted)]">
          Records microphone audio per response (face-to-face or speakerphone; does not record phone/WhatsApp call streams directly) · Up to 3 min per segment (unlimited segments).
        </p>
      )}

      {/* Missing key note */}
      {health !== null && !sttConfigured && (
        <p className="mt-2.5 text-[12.5px] text-[var(--status-warning)]">
          Voice transcription is unavailable because{" "}
          <code className="font-mono-code font-medium">SARVAM_API_KEY</code> is
          missing on the server. Casework and manual transcript entry below remain active.
        </p>
      )}

      {/* Duration cue while recording */}
      {(captureState === "recording" || captureState === "paused") && (
        <p className="mt-2 text-[12px] text-[var(--text-secondary)]">
          {elapsedSeconds <= REST_MAX_SECONDS
            ? `Short clip (${elapsedSeconds}s / ${REST_MAX_SECONDS}s): fast direct transcription.`
            : `Long segment (${elapsedSeconds}s / 03:00 max): asynchronous batch processing.`}
        </p>
      )}

      {/* Recorded Clip Replay & Submit */}
      {(captureState === "recorded" ||
        captureState === "processing" ||
        captureState === "waiting_batch" ||
        (captureState === "failed" && recordedClip)) &&
        recordedClip && (
          <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12.5px] text-[var(--text-secondary)]">
                <strong className="font-semibold text-[var(--text-primary)]">
                  Recorded clip ({formatDuration(recordedClip.durationSeconds)})
                </strong>{" "}
                ·{" "}
                {isBatchLength
                  ? "Long audio (>30s): async batch job"
                  : "Short audio (<=30s): direct REST"}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {captureState === "waiting_batch" ? (
                  <button
                    type="button"
                    onClick={cancelBatchWait}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  >
                    Cancel Wait
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={
                      captureState === "processing" ||
                      !consented ||
                      readOnly ||
                      !sttConfigured
                    }
                    onClick={() => void submitRecordedClip()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                  >
                    {captureState === "processing" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : captureState === "failed" || errorNote ? (
                      <RefreshCw className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    {captureState === "processing"
                      ? isBatchLength
                        ? "Submitting job..."
                        : "Transcribing..."
                      : captureState === "failed" || errorNote
                      ? "Retry Transcription"
                      : "Transcribe Audio"}
                  </button>
                )}

                <button
                  type="button"
                  disabled={captureState === "processing"}
                  onClick={() => resetToIdle("")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retake
                </button>
              </div>
            </div>

            {captureState === "waiting_batch" && batchJobInfo && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3 py-2 text-[12px] text-[var(--accent-primary)]"
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Waiting for batch job ({batchJobInfo.state}) — long recordings may take longer.
                </span>
                <span className="font-mono-code text-[11px] opacity-80">
                  {batchJobInfo.jobId}
                </span>
              </div>
            )}

            <audio
              controls
              src={recordedClip.previewUrl}
              aria-label="Replay recorded audio"
              className="h-8 w-full"
            />
          </div>
        )}

      {/* Editable Transcript Preview */}
      {captureState === "preview" && pendingPreview && (
        <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--accent-primary-border)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-semibold text-[var(--status-warning)]">
                Unsaved transcript preview
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-secondary)]">
                {getSegmentLanguageLabel(pendingPreview.languageCode)} ·{" "}
                {pendingPreview.provider} ({pendingPreview.model}) ·{" "}
                {pendingPreview.strategy === "batch" ? "Batch" : "REST"}
              </span>
            </div>

            {recordedClip && (
              <button
                type="button"
                disabled={isSavingPreview}
                onClick={() => void submitRecordedClip()}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" />
                Retry STT
              </button>
            )}
          </div>

          <textarea
            aria-label="Edit transcribed text before saving"
            value={pendingPreview.draftText}
            disabled={isSavingPreview}
            onChange={(e) =>
              setPendingPreview((prev) =>
                prev ? { ...prev, draftText: e.target.value } : prev
              )
            }
            rows={3}
            className="type-transcript w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-recessed)] p-3 text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="type-meta text-[var(--text-muted)]">
              Original transcription is preserved automatically. Audio is not stored.
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSavingPreview}
                onClick={() => resetToIdle("")}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] px-3 py-1.5 text-[14px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Retake
              </button>

              <button
                type="button"
                disabled={isSavingPreview || !pendingPreview.draftText.trim()}
                onClick={() => void handleSavePreview()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-1.5 text-[14px] font-medium text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
              >
                {isSavingPreview ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {isSavingPreview ? "Saving..." : "Save Segment"}
              </button>
            </div>
          </div>
        </div>
      )}

      {statusNote && (
        <p
          role="status"
          className="mt-2.5 text-[12.5px] font-medium text-[var(--accent-primary)]"
        >
          {statusNote}
        </p>
      )}

      {errorNote && (
        <div
          role="alert"
          className="mt-2.5 flex items-center gap-2 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] px-3 py-2 text-[12.5px] text-[var(--status-danger)]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorNote}</span>
        </div>
      )}
    </div>
  );
}
