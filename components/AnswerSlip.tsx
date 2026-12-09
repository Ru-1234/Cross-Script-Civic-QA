"use client";

import { useState } from "react";
import type { QaResult } from "@/lib/engine";
import { getDocument, getPassage } from "@/lib/kb";
import { DECISION_LABEL, messageFor, type Lang } from "@/lib/messages";
import type { Decision } from "@/lib/types";

const TONE: Record<Decision, string> = {
  answer: "bg-green-tint text-green-deep",
  partial: "bg-amber-tint text-amber",
  clarify: "bg-amber-tint text-amber",
  suggest: "bg-amber-tint text-amber",
  abstain: "bg-paper text-muted border border-line",
  decline: "bg-red-tint text-red",
};

function T({ lang, children, className = "" }: { lang: Lang; children: React.ReactNode; className?: string }) {
  return (
    <span lang={lang} dir={lang === "ur" ? "rtl" : "ltr"} className={`${lang === "ur" ? "urdu" : ""} ${className}`}>
      {children}
    </span>
  );
}

export function AnswerSlip({
  result,
  lang,
  onChoose,
}: {
  result: QaResult;
  lang: Lang;
  onChoose?: (passageId: string) => void;
}) {
  const msg = messageFor(result.decision, result.flag, lang, result.chosenByUser);
  const passage = result.passageId ? getPassage(result.passageId) : null;
  const doc = passage ? getDocument(passage.doc_id) : null;
  const isAnswer = result.passageRole === "answer" && passage;
  const other: Lang = lang === "en" ? "ur" : "en";
  const [showOther, setShowOther] = useState(false);

  return (
    <article
      aria-labelledby="answer-heading"
      className="relative overflow-hidden rounded-xl border border-line bg-sheet shadow-[0_1px_0_rgb(21_35_30/0.06),0_12px_32px_-18px_rgb(11_93_69/0.35)]"
    >
      <div className="flex flex-wrap items-center gap-3 px-6 pt-5 sm:px-8">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${TONE[result.decision]}`}>
          <T lang={lang}>{DECISION_LABEL[result.decision][lang]}</T>
        </span>
        {isAnswer && <span className="text-sm text-muted">Passage {passage!.id}: {passage!.title}</span>}
        {result.chosenByUser && <span className="text-sm text-amber">Picked by you from the suggestions</span>}
      </div>

      <div className={`px-6 pb-6 pt-3 sm:px-8 ${lang === "ur" ? "text-right" : ""}`} dir={lang === "ur" ? "rtl" : "ltr"}>
        <h2 id="answer-heading" className={`text-xl font-bold leading-snug ${lang === "ur" ? "urdu text-[1.2rem]" : ""}`} lang={lang}>
          {msg.heading}
        </h2>

        {isAnswer && (
          <p className={`mt-3 max-w-[68ch] text-[1.2rem] leading-relaxed ${lang === "ur" ? "urdu text-[1.25rem]" : ""}`} lang={lang}>
            {lang === "ur" ? passage!.answer_ur : passage!.answer_en}
          </p>
        )}

        {msg.body && (
          <p className={`mt-3 max-w-[68ch] text-[1.02rem] leading-relaxed text-ink/85 ${lang === "ur" ? "urdu" : ""}`} lang={lang}>
            {msg.body}
          </p>
        )}
        {result.decision === "suggest" && result.options.length > 0 && (
          <ul className="mt-4 grid max-w-[68ch] gap-2" aria-label={lang === "ur" ? "تجویز کردہ موضوعات" : "Suggested topics"}>
            {result.options.map((id) => {
              const p = getPassage(id);
              const d = getDocument(p.doc_id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onChoose?.(id)}
                    className="w-full rounded-lg border border-line bg-sheet px-4 py-3 text-start transition-colors hover:border-green hover:bg-green-tint"
                  >
                    <span className="flex items-baseline gap-2">
                      <span className="font-bold text-green-deep">{p.id}</span>
                      <span className="font-bold">{p.title}</span>
                    </span>
                    <span className={`mt-1 block text-sm text-muted ${lang === "ur" ? "urdu" : ""}`} lang={lang}>
                      {lang === "ur" ? p.answer_ur : p.answer_en.length > 110 ? p.answer_en.slice(0, 108) + "…" : p.answer_en}
                    </span>
                    <span className="mt-1 block text-xs text-muted" dir="ltr">{d.title} ({d.doc_id})</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {msg.next && (
          <p className={`mt-3 max-w-[68ch] text-[0.98rem] leading-relaxed text-muted ${lang === "ur" ? "urdu" : ""}`} lang={lang}>
            {msg.next}
          </p>
        )}

        {passage && (
          <figure className="mt-5 max-w-[72ch] border-s-4 border-green/60 ps-4">
            <figcaption className={`mb-1 text-sm text-muted ${lang === "ur" ? "urdu" : ""}`} lang={lang}>
              {isAnswer
                ? lang === "ur" ? "ماخذ کا متن" : "Text from the source"
                : lang === "ur" ? "قریب ترین سرکاری اقتباس (جواب کے طور پر استعمال نہیں کیا گیا)" : "Closest official passage (shown for context, not used as an answer)"}
            </figcaption>
            <blockquote>
              <T lang={lang} className="block text-[1rem] leading-relaxed">
                {lang === "ur" ? passage.evidence_ur : passage.evidence_en}
              </T>
            </blockquote>
            <button
              type="button"
              onClick={() => setShowOther((v) => !v)}
              className="mt-1 text-sm text-green underline decoration-green/40 underline-offset-4 hover:decoration-green"
              aria-expanded={showOther}
            >
              {showOther ? "Hide" : "Show"} {other === "ur" ? "Urdu" : "English"} version
            </button>
            {showOther && (
              <div className="mt-2 rounded-md bg-paper p-3" dir={other === "ur" ? "rtl" : "ltr"}>
                <T lang={other} className="block text-[0.98rem]">
                  {isAnswer ? (other === "ur" ? passage.answer_ur : passage.answer_en) : null}
                </T>
                <T lang={other} className="mt-1 block text-[0.95rem] text-muted">
                  {other === "ur" ? passage.evidence_ur : passage.evidence_en}
                </T>
              </div>
            )}
          </figure>
        )}
      </div>

      {passage && doc && (
        <>
          <div className="perforated" aria-hidden />
          <footer className="flex flex-wrap items-center gap-x-8 gap-y-4 bg-paper/70 px-6 py-5 sm:px-8">
            <div className={`stamp ${isAnswer ? "stamp-in" : "opacity-60"} px-3 py-1.5 text-center`} key={passage.id + result.query.original}>
              <span className="block text-[0.7rem] font-bold tracking-wide">{isAnswer ? "Cited source" : "Related source"}</span>
              <span className="block text-lg font-bold leading-none">{passage.id}</span>
            </div>
            <dl className="grid min-w-0 flex-1 basis-64 grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted">Document</dt>
              <dd className="mb-2 sm:mb-0">
                {doc.title} <span className="text-muted">({doc.doc_id})</span>
              </dd>
              <dt className="text-muted">Source</dt>
              <dd className="mb-2 min-w-0 break-all sm:mb-0">
                <a href={doc.url} target="_blank" rel="noreferrer" className="text-green underline decoration-green/40 underline-offset-4 hover:decoration-green">
                  {doc.url.replace(/^https?:\/\//, "")}
                </a>
              </dd>
              <dt className="text-muted">Match strength</dt>
              <dd>
                <MatchMeter value={result.confidence} threshold={result.threshold} method={result.method} />
              </dd>
            </dl>
          </footer>
        </>
      )}
    </article>
  );
}

function MatchMeter({ value, threshold, method }: { value: number; threshold: number; method: QaResult["method"] }) {
  // Cosine scores live in roughly 0.7–1.0; BM25 scores are unbounded, so scale against twice the threshold.
  const lo = method === "bm25" ? 0 : 0.7;
  const hi = method === "bm25" ? Math.max(threshold * 2.5, value) : 1;
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  const ok = value >= threshold;
  const fmt = (v: number) => (method === "bm25" ? v.toFixed(1) : v.toFixed(3));
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="relative h-2 w-36 shrink-0 rounded-full bg-line" aria-hidden>
        <span className={`absolute inset-y-0 left-0 rounded-full ${ok ? "bg-green" : "bg-amber"}`} style={{ width: pos(value) }} />
        <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: pos(threshold) }} />
      </span>
      <span>
        {fmt(value)} <span className="text-muted">(needs {fmt(threshold)}, {method === "bm25" ? "BM25 score" : "cosine"})</span>
      </span>
    </span>
  );
}
