"use client";

// The site's one tool: text → narrated audiobook preview, run entirely in the
// visitor's browser. The engine lives in tts.worker.ts (Kokoro 82M via
// transformers.js, ONNX WASM); this component owns the state machine the
// platform observes (data-capability + data-operation + data-state) and the
// player (waveform, play/pause, seek, WAV download).
//
// DOM contract:
// - <section data-capability="text-to-audiobook-preview" data-operation="tool-spec"
//   data-state="idle|working|success|error" data-error?>
// - data-tool-input="passage" on the textarea; data-tool-input="voice" on the
//   fieldset holding the six radio chips (values are the Kokoro voice ids).
// - data-tool-output wraps the result area; data-state="success" when the
//   narration is ready. Before the first run it holds one instruction line.
// - the primary button matches `.capability-actions button.primary`.

import { useCallback, useEffect, useRef, useState } from "react";
import { formatMessage } from "@/lib/ui-strings";
import type { UiStrings } from "@/lib/ui-strings";

const SAMPLE_PASSAGE =
  "Chapter One\n\nThe lighthouse keeper counted the ships and wrote their names in his ledger.";

const VOICES = ["af_heart", "af_bella", "am_adam", "am_michael", "bf_emma", "bm_george"] as const;
type Voice = (typeof VOICES)[number];
const MAX_CHARS = 12000;

type ToolState = "idle" | "working" | "success" | "error";
type ErrorKey = "toolErrorModel" | "toolErrorGenerate" | "toolErrorBusy" | "toolErrorTooLong";

const ERROR_CODES: Record<ErrorKey, string> = {
  toolErrorModel: "model_load_failed",
  toolErrorGenerate: "generation_failed",
  toolErrorBusy: "busy",
  toolErrorTooLong: "too_long",
};

type Narration = { url: string; seconds: number; peaks: number[]; voice: Voice };
type Stage = { done: number; total: number; seconds: number };

/** A voice chip's visible text: "Amelia — warm storyteller" → name + note. */
function voiceParts(label: string): [string, string] {
  const at = label.indexOf(" — ");
  return at === -1 ? [label, ""] : [label.slice(0, at), label.slice(at + 3)];
}

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/**
 * Break a passage into narration chunks the model can voice in one pass
 * (~300 characters): paragraph breaks stay hard breaks, sentences stay
 * whole, and a sentence longer than the budget splits at a word boundary.
 */
function splitIntoChunks(text: string): string[] {
  const paragraphs = text
    .split(/\n\s*\n+/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const chunks: string[] = [];
  for (const paragraph of paragraphs) {
    const sentences = paragraph.match(/[^.!?…]+[.!?…]+["'”’)\]]*|[^.!?…]+$/g) ?? [paragraph];
    let current = "";
    for (const raw of sentences) {
      const sentence = raw.trim();
      if (!sentence) continue;
      if (sentence.length > 300) {
        if (current) {
          chunks.push(current);
          current = "";
        }
        let part = "";
        for (const word of sentence.split(" ")) {
          const candidate = part ? `${part} ${word}` : word;
          if (candidate.length > 300 && part) {
            chunks.push(part);
            part = word;
          } else {
            part = candidate;
          }
        }
        if (part) chunks.push(part);
        continue;
      }
      const candidate = current ? `${current} ${sentence}` : sentence;
      if (candidate.length <= 300) {
        current = candidate;
      } else {
        chunks.push(current);
        current = sentence;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

export default function AudioBookTool({ strings: t }: { strings: UiStrings }) {
  const [passage, setPassage] = useState(SAMPLE_PASSAGE);
  const [voice, setVoice] = useState<Voice>("af_heart");
  const [toolState, setToolState] = useState<ToolState>("idle");
  const [prepPct, setPrepPct] = useState<number | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [narration, setNarration] = useState<Narration | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [userSaved, setUserSaved] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const armedRef = useRef(false);
  const runIdRef = useRef(0);
  const runVoiceRef = useRef<Voice>("af_heart");
  const blobUrlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const passageRef = useRef<HTMLTextAreaElement | null>(null);

  const handleMessage = useCallback((event: MessageEvent) => {
    const data = event.data as
      | { type: "model-progress"; pct: number }
      | { type: "ready" }
      | { type: "model-error"; message: string }
      | { type: "progress"; id: number; done: number; total: number; seconds: number }
      | { type: "result"; id: number; wav: ArrayBuffer; seconds: number; peaks: number[] }
      | { type: "gen-error"; id: number; message: string };
    switch (data.type) {
      case "model-progress":
        setPrepPct((previous) => Math.max(previous ?? 0, Math.min(100, Math.round(data.pct))));
        break;
      case "ready":
        setModelReady(true);
        setPrepPct(100);
        break;
      case "model-error":
        setError("toolErrorModel");
        setToolState("error");
        break;
      case "progress":
        setStage({ done: data.done, total: data.total, seconds: data.seconds });
        break;
      case "result": {
        if (data.id !== runIdRef.current) return;
        if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
        const url = URL.createObjectURL(new Blob([data.wav], { type: "audio/wav" }));
        blobUrlRef.current = url;
        setNarration({ url, seconds: data.seconds, peaks: data.peaks, voice: runVoiceRef.current });
        setToolState("success");
        setError(null);
        setStage(null);
        setPrepPct(null);
        setPlaying(false);
        setCurrentTime(0);
        setDuration(data.seconds);
        break;
      }
      case "gen-error":
        if (data.id !== runIdRef.current) return;
        setError("toolErrorGenerate");
        setToolState("error");
        break;
    }
  }, []);

  const ensureWorker = useCallback(() => {
    if (!workerRef.current) {
      const worker = new Worker(new URL("./tts.worker.ts", import.meta.url));
      worker.addEventListener("message", handleMessage);
      workerRef.current = worker;
    }
    return workerRef.current;
  }, [handleMessage]);

  // The ~90 MB model and the WASM runtime download only once the visitor
  // starts using the tool (first focus or press inside it) — never on page
  // load. A quiet line in the tool already said the size.
  const armEngine = useCallback(() => {
    if (armedRef.current) return;
    armedRef.current = true;
    ensureWorker().postMessage({ type: "init" });
  }, [ensureWorker]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    };
  }, []);

  const runNarration = useCallback(
    (text: string, whichVoice: Voice) => {
      const worker = ensureWorker();
      runIdRef.current += 1;
      runVoiceRef.current = whichVoice;
      setToolState("working");
      setError(null);
      setPrepPct(null);
      setStage(null);
      setPlaying(false);
      setCurrentTime(0);
      worker.postMessage({ type: "generate", id: runIdRef.current, chunks: splitIntoChunks(text), voice: whichVoice });
    },
    [ensureWorker],
  );

  const trimmed = passage.trim();
  const overLimit = trimmed.length > MAX_CHARS;
  const ready = trimmed.length > 0 && !overLimit;

  const generate = () => {
    armEngine();
    if (!ready) {
      passageRef.current?.focus();
      return;
    }
    if (toolState === "working") return;
    runNarration(trimmed, voice);
  };

  const pickVoice = (next: Voice) => {
    setVoice(next);
    // With a narration already on the table, the same text is read again in
    // the new voice right away; the previous player stays until it lands.
    if (narration && toolState !== "working" && ready) {
      runNarration(trimmed, next);
    }
  };

  const retry = () => {
    if (ready && toolState !== "working") runNarration(trimmed, voice);
  };

  const trySample = () => {
    setUserSaved(passage);
    setPassage(SAMPLE_PASSAGE);
  };

  const undoSample = () => {
    setPassage(userSaved ?? "");
    setUserSaved(null);
  };

  const resetForAnother = () => {
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    blobUrlRef.current = null;
    setNarration(null);
    setToolState("idle");
    setError(null);
    setStage(null);
    setPrepPct(null);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    passageRef.current?.focus();
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {
        // a blocked or failed play keeps the paused state; nothing breaks
      });
    } else {
      audio.pause();
    }
  };

  const seekTo = (value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const displayDuration = duration || narration?.seconds || 0;
  const seekMax = displayDuration > 0 ? displayDuration : 1;
  const peaks = narration?.peaks ?? [];
  const pastCount = displayDuration > 0 ? Math.round((currentTime / displayDuration) * peaks.length) : 0;
  const playheadX = displayDuration > 0 ? (currentTime / displayDuration) * 224 : 0;
  const prepActive = toolState === "working" && !modelReady && !stage;
  const narratingActive = toolState === "working" && (modelReady || stage !== null);

  return (
    <div className="tool-stage">
      <section
        id="tool"
        className="tool-card"
        data-capability="text-to-audiobook-preview"
        data-operation="tool-spec"
        data-state={toolState}
        data-error={error ? ERROR_CODES[error] : undefined}
        aria-label={t.toolRegionLabel}
        onPointerDownCapture={armEngine}
        onFocusCapture={armEngine}
      >
        <div className="label-row">
          <label className="tool-label" htmlFor="passage">
            {t.toolPassageLabel}
          </label>
          {passage === SAMPLE_PASSAGE ? <span className="sample-tag">{t.toolSampleTag}</span> : null}
        </div>
        <textarea
          id="passage"
          data-tool-input="passage"
          className="field passage-field"
          value={passage}
          onChange={(event) => setPassage(event.target.value)}
          placeholder={t.toolPassagePlaceholder}
          spellCheck={false}
        />
        <div className="field-note">
          <span>{t.toolPassageHint}</span>
          <span className="num">{formatMessage(t.toolCharCount, { count: passage.length })}</span>
        </div>
        {overLimit ? (
          <p className="tool-quiet status-error" role="alert">
            {t.toolErrorTooLong}
          </p>
        ) : null}
        <div className="sample-row" data-shipsite-sample>
          {passage !== SAMPLE_PASSAGE && userSaved === null ? (
            <button type="button" className="quiet-link" onClick={trySample}>
              {t.toolSampleUse}
            </button>
          ) : null}
          {userSaved !== null ? (
            <button type="button" className="quiet-link" onClick={undoSample}>
              {t.toolSampleUndo}
            </button>
          ) : null}
        </div>
        <fieldset data-tool-input="voice" className="voice-picker-group">
          <legend className="tool-label">{t.toolVoiceLegend}</legend>
          <div className="voice-row">
            {VOICES.map((option) => {
              const [name, note] = voiceParts(t[`toolVoice_${option}`]);
              return (
                <label key={option} className="voice-chip">
                  <input
                    type="radio"
                    name="narrator-voice"
                    value={option}
                    checked={voice === option}
                    onChange={() => pickVoice(option)}
                  />
                  <span className="chip-name">{name}</span>
                  {note ? <span className="chip-sub">{note}</span> : null}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="capability-actions">
          <button
            type="button"
            className={`btn-primary act-btn primary${toolState === "working" ? " is-working" : ""}`}
            aria-disabled={!ready || undefined}
            aria-busy={toolState === "working" || undefined}
            onClick={generate}
          >
            {toolState === "working" ? t.toolGenerateWorking : ready ? t.toolGenerate : t.toolGenerateEmpty}
          </button>
        </div>
        <p className="tool-privacy">{t.toolPrivacyLine}</p>
        <div className="result" data-tool-output data-state={toolState}>
          {toolState === "idle" && !narration ? <p className="tool-quiet">{t.toolOutputEmpty}</p> : null}
          {prepActive ? (
            <div className="progress" role="status">
              <p className="prep-line">
                <span className="prep-spin" aria-hidden="true" />
                {t.toolPrepLine}
              </p>
              <div
                className="progress-track"
                role="progressbar"
                aria-label={t.toolPrepLine}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={prepPct ?? 0}
              >
                <div className="progress-fill" style={{ width: `${prepPct ?? 0}%` }} />
              </div>
              <p className="progress-meta">
                <span className="num">{formatMessage(t.toolPrepPct, { pct: prepPct ?? 0 })}</span>
              </p>
            </div>
          ) : null}
          {narratingActive ? (
            <div className="progress" role="status">
              <p className="stage-line">
                {stage ? formatMessage(t.toolStageSentence, { done: stage.done, total: stage.total }) : t.toolGenerateWorking}
              </p>
              <div
                className="progress-track"
                role="progressbar"
                aria-label={t.toolGenerateWorking}
                aria-valuemin={0}
                aria-valuemax={stage ? stage.total : 1}
                aria-valuenow={stage ? stage.done : 0}
              >
                <div
                  className="progress-fill"
                  style={{ width: stage && stage.total > 0 ? `${(stage.done / stage.total) * 100}%` : "0%" }}
                />
              </div>
              {stage ? (
                <p className="progress-meta">
                  <span className="num">{formatMessage(t.toolStageSeconds, { seconds: stage.seconds.toFixed(1) })}</span>
                </p>
              ) : null}
            </div>
          ) : null}
          {narration ? (
            <div className="player">
              <audio
                ref={audioRef}
                src={narration.url}
                preload="auto"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                  setPlaying(false);
                  setCurrentTime(0);
                }}
                onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                onLoadedMetadata={(event) => {
                  if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration);
                }}
              />
              <div className="result-head">
                <p className="result-title">{t.toolResultTitle}</p>
                <div className="result-meta">
                  <span>{formatMessage(t.toolNarratedBy, { name: voiceParts(t[`toolVoice_${narration.voice}`])[0] })}</span>
                  <span className="num">{formatMessage(t.toolDurationLine, { time: formatTime(displayDuration) })}</span>
                </div>
              </div>
              <svg className="waveform" viewBox="0 0 224 40" preserveAspectRatio="none" role="img" aria-label={t.toolWaveLabel}>
                {peaks.map((peak, index) => {
                  const height = Math.max(2, Math.round(peak * 36));
                  const y = Math.round((40 - height) / 2);
                  return (
                    <rect
                      key={index}
                      className={index < pastCount ? "past" : "future"}
                      x={index * 2}
                      y={y}
                      width={1.4}
                      height={height}
                      rx={0.7}
                    />
                  );
                })}
                {displayDuration > 0 ? <line className="playhead" x1={playheadX} x2={playheadX} y1={2} y2={38} /> : null}
              </svg>
              <div className="transport">
                <button
                  type="button"
                  className="play-btn"
                  onClick={togglePlay}
                  aria-label={playing ? t.toolPause : t.toolPlay}
                  aria-pressed={playing}
                >
                  {playing ? (
                    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                      <rect x="6" y="5" width="4" height="14" rx="1" />
                      <rect x="14" y="5" width="4" height="14" rx="1" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                      <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z" />
                    </svg>
                  )}
                </button>
                <span className="time num">
                  {formatTime(currentTime)} / {formatTime(displayDuration)}
                </span>
                <div className="seek">
                  <input
                    type="range"
                    min={0}
                    max={seekMax}
                    step={0.05}
                    value={Math.min(currentTime, seekMax)}
                    onChange={(event) => seekTo(Number(event.target.value))}
                    aria-label={t.toolSeekLabel}
                    aria-valuetext={`${formatTime(currentTime)} / ${formatTime(displayDuration)}`}
                  />
                </div>
              </div>
              <div className="download-row">
                <a
                  className="btn-secondary"
                  href={narration.url}
                  download={`ai-audio-book-${narration.voice}.wav`}
                  data-download
                >
                  {t.toolDownload}
                </a>
                <button type="button" className="quiet-link" onClick={resetForAnother}>
                  {t.toolAnother}
                </button>
              </div>
            </div>
          ) : null}
          {toolState === "error" && error && error !== "toolErrorTooLong" ? (
            <div className="error-row" role="alert">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="10" cy="10" r="8" />
                <path d="M10 6v4M10 13.4v.6" />
              </svg>
              <div>
                <p className="error-text">{t[error]}</p>
                <button type="button" className="quiet-link" onClick={retry}>
                  {t.toolRetry}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
