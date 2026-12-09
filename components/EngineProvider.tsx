"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { BrowserEmbedder } from "@/lib/browser-embedder";
import { DenseIndex } from "@/lib/dense";
import { DEFAULT_THRESHOLDS, QaEngine } from "@/lib/engine";
import { buildBm25, KB } from "@/lib/kb";
import type { Thresholds } from "@/lib/types";

export type ModelStatus = "loading" | "ready" | "error";

interface EngineState {
  engine: QaEngine;
  modelStatus: ModelStatus;
  progress: number;
  error: string | null;
}

const EngineContext = createContext<EngineState | null>(null);

/**
 * Keyword search is available immediately. The semantic model loads in a
 * worker; once the passages are embedded, the engine is swapped for one that
 * supports semantic and hybrid retrieval.
 */
export function EngineProvider({ children }: { children: ReactNode }) {
  const bm25 = useRef(buildBm25({ expand: true }));
  const [state, setState] = useState<EngineState>(() => ({
    engine: new QaEngine(bm25.current, null, null, DEFAULT_THRESHOLDS),
    modelStatus: "loading",
    progress: 0,
    error: null,
  }));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let thresholds: Thresholds = DEFAULT_THRESHOLDS;
      try {
        const res = await fetch("/data/thresholds.json");
        if (res.ok) thresholds = { ...DEFAULT_THRESHOLDS, ...(await res.json()) };
      } catch {
        /* defaults are fine */
      }
      if (cancelled) return;
      setState((s) => ({ ...s, engine: new QaEngine(bm25.current, null, null, thresholds) }));

      try {
        const embedder = new BrowserEmbedder((p) => !cancelled && setState((s) => ({ ...s, progress: p })));
        await embedder.load();
        const dense = await DenseIndex.build(KB.passages, embedder.embed);
        if (cancelled) return;
        setState((s) => ({
          ...s,
          engine: new QaEngine(bm25.current, dense, embedder.embed, thresholds),
          modelStatus: "ready",
          progress: 100,
        }));
      } catch (err) {
        if (!cancelled) setState((s) => ({ ...s, modelStatus: "error", error: err instanceof Error ? err.message : String(err) }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return <EngineContext.Provider value={state}>{children}</EngineContext.Provider>;
}

export function useEngine(): EngineState {
  const ctx = useContext(EngineContext);
  if (!ctx) throw new Error("useEngine must be used inside EngineProvider");
  return ctx;
}
