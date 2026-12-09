"use client";

import type { QaResult } from "@/lib/engine";
import { getPassage } from "@/lib/kb";
import type { Method } from "@/lib/types";

const SCRIPT_LABEL = { en: "English", ur: "Urdu script", roman_ur: "Roman Urdu / code-mixed" } as const;
const FLAG_LABEL: Record<string, string> = {
  unsafe: "Unsafe request: declined",
  injection: "Instruction to fabricate or drop sources: declined",
  conflict: "Asks to resolve conflicting sources",
  time_sensitive: "Asks whether information is still current",
  fee_amount: "Asks for a fee amount",
  personal: "About an individual case, status or booking",
};
const METHOD_LABEL: Record<Method, string> = { bm25: "Keyword (BM25)", dense: "Semantic (e5)", hybrid: "Hybrid (RRF)" };

export function Trace({ result }: { result: QaResult }) {
  const q = result.query;
  return (
    <section aria-labelledby="trace-heading" className="rounded-xl border border-line bg-sheet p-5">
      <h3 id="trace-heading" className="text-base font-bold">How this answer was found</h3>
      <ol className="mt-4 space-y-4 text-sm">
        <Step n={1} title="Script detected">{SCRIPT_LABEL[q.script]}</Step>
        <Step n={2} title="Normalized query">
          <span dir="auto" className={q.script === "ur" ? "urdu" : "font-normal"}>{q.normalized || "—"}</span>
        </Step>
        <Step n={3} title="Search terms">
          {q.terms.length ? (
            <span className="flex flex-wrap gap-1.5">
              {q.terms.map((t, i) =>
                t.startsWith("~") ? (
                  <span key={i} title="Spelling key: matches other spellings of the same word" className="rounded border border-dashed border-stamp/50 bg-stamp-tint px-1.5 py-0.5 text-stamp">
                    {t.slice(1)}
                  </span>
                ) : (
                  <span key={i} dir="auto" className={`rounded bg-green-tint px-1.5 py-0.5 text-green-deep ${/[؀-ۿ]/.test(t) ? "urdu leading-none" : ""}`}>
                    {t}
                  </span>
                ),
              )}
            </span>
          ) : (
            <span className="text-muted">No content words left after removing common words</span>
          )}
        </Step>
        <Step n={4} title="Request check">{result.flag ? FLAG_LABEL[result.flag] : "No special handling needed"}</Step>
        <Step n={5} title="Retrieval">
          {METHOD_LABEL[result.method]} in {result.timings.totalMs.toFixed(0)} ms
        </Step>
        <Step n={6} title="Do keyword and semantic agree?">
          {result.hits.dense.length === 0
            ? "Semantic model not loaded"
            : result.methodsDisagree
              ? `No: keyword picks ${result.hits.bm25[0]?.id ?? "nothing"}, semantic picks ${result.hits.dense[0]?.id}`
              : `Yes, both pick ${result.hits.bm25[0]?.id}`}
        </Step>
        <Step n={7} title="Decision">{decisionReason(result)}</Step>
      </ol>
    </section>
  );
}

function decisionReason(r: QaResult): string {
  const fmt = (v: number) => (r.method === "bm25" ? v.toFixed(1) : v.toFixed(3));
  const margin = r.confidence - r.threshold;
  if (r.chosenByUser) return `You picked ${r.passageId} from the suggestions`;
  if (r.flag) return "Set by the request check above";
  if (r.decision === "suggest")
    return `Asked you to choose: match ${fmt(r.confidence)} is only ${fmt(margin)} above the bar (${fmt(r.threshold)}) and the methods disagree`;
  if (r.decision === "answer") return `Answered: match ${fmt(r.confidence)} clears the bar (${fmt(r.threshold)})`;
  return `Held back: match ${fmt(r.confidence)} is below the bar (${fmt(r.threshold)})`;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[1.6rem_1fr] gap-x-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line text-xs text-muted">{n}</span>
      <div>
        <div className="text-muted">{title}</div>
        <div className="mt-0.5 font-bold">{children}</div>
      </div>
    </li>
  );
}

export function RetrievalCompare({ result, denseReady }: { result: QaResult; denseReady: boolean }) {
  const methods: Method[] = ["bm25", "dense", "hybrid"];
  return (
    <section aria-labelledby="compare-heading" className="mt-10">
      <h3 id="compare-heading" className="text-lg font-bold">Top passages by retrieval method</h3>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        The same query run through all three methods. The highlighted row is the passage shown above.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {methods.map((m) => {
          // BM25 gives 0 to passages sharing no term with the query; those aren't matches.
          const hits = result.hits[m].filter((h) => m !== "bm25" || h.score > 0).slice(0, 5);
          const active = m === result.method;
          const answered = result.passageRole === "answer";
          return (
            <div key={m} className={`rounded-xl border bg-sheet ${active ? "border-green" : "border-line"}`}>
              <div className="flex items-baseline justify-between border-b border-line px-4 py-2.5">
                <span className="font-bold">{METHOD_LABEL[m]}</span>
                {active && <span className="text-xs text-green">{answered ? "used for answer" : "selected method"}</span>}
              </div>
              {hits.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted">
                  {m === "bm25" || denseReady ? "No passage shares a word with this question." : "Available once the semantic model has loaded."}
                </p>
              ) : (
                <ol className="divide-y divide-line">
                  {hits.map((h) => {
                    const p = getPassage(h.id);
                    const hit = h.id === result.passageId;
                    return (
                      <li key={h.id} className={`grid grid-cols-[1.4rem_1fr_auto] items-baseline gap-2 px-4 py-2 text-sm ${hit ? "bg-green-tint" : ""}`}>
                        <span className="text-muted">{h.rank}</span>
                        <span className="min-w-0">
                          <span className="font-bold">{p.id}</span> <span className="text-ink/80">{p.title}</span>
                        </span>
                        <span className="tabular-nums text-muted">{m === "hybrid" ? h.score.toFixed(4) : m === "dense" ? h.score.toFixed(3) : h.score.toFixed(1)}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
