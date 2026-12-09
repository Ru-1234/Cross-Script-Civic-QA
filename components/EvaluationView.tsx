"use client";

import { useEffect, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Report = any;

const NAME: Record<string, string> = { bm25: "Keyword (BM25)", dense: "Semantic (e5-small)", hybrid: "Hybrid (RRF)" };
const LANG: Record<string, string> = { en: "English", ur: "Urdu script", roman_ur: "Roman Urdu" };

export function EvaluationView() {
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/eval-results.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(setR)
      .catch((e) => setErr(String(e.message ?? e)));
  }, []);

  if (err)
    return (
      <Shell>
        <p className="mt-6 rounded-lg bg-amber-tint p-4 text-amber">No results file found ({err}). Run <code>npm run eval</code> to generate it.</p>
      </Shell>
    );
  if (!r) return <Shell><p className="mt-6 text-muted">Loading results…</p></Shell>;

  const methods: string[] = r.methods;
  const missing = ["dense", "hybrid"].filter((m) => !methods.includes(m));
  const best = (get: (m: string) => number, higher = true) => {
    const vals = methods.map(get);
    const target = higher ? Math.max(...vals) : Math.min(...vals);
    return (m: string) => methods.length > 1 && get(m) === target;
  };
  const bestR5 = best((m) => r.results[m].retrieval.recall_at_5);
  const bestMrr = best((m) => r.results[m].retrieval.mrr_at_5);
  const bestCit = best((m) => r.results[m].citation_support.rate);
  const bestAbs = best((m) => r.results[m].abstention.accuracy);
  const bestRes = best((m) => r.results[m].resolved?.rate ?? 0);

  return (
    <Shell>
      <p className="mt-3 max-w-[70ch] leading-relaxed text-ink/80">
        Every number below comes from <code className="rounded bg-sheet px-1">npm run eval</code>, which runs the same
        code as this page on the held-out test split: {r.data.test} queries ({r.data.test_answerable} answerable,{" "}
        {r.data.test_unanswerable} that should be declined, clarified or abstained). Test queries are never used for
        index expansion or threshold tuning.
      </p>
      <p className="mt-2 text-sm text-muted">
        Generated {new Date(r.generated_at).toLocaleString()} on Node {r.environment.node}
        {r.environment.embedding_model ? ` with ${r.environment.embedding_model}` : ", keyword retrieval only"}.{" "}
        <a className="text-green underline underline-offset-4" href="/data/eval-results.json">Download the raw results (JSON)</a>
      </p>
      <p className="mt-2 max-w-[70ch] text-sm text-muted">
        For what these numbers mean, the remaining failures and the limits of this evaluation, read the{" "}
        <a
          className="text-green underline underline-offset-4"
          href="https://github.com/Ru-1234/Cross-Script-Civic-QA/blob/main/docs/ERROR_ANALYSIS.md"
          target="_blank"
          rel="noreferrer"
        >
          error analysis
        </a>
        .
      </p>

      {missing.length > 0 && (
        <div className="mt-6 max-w-[70ch] rounded-lg border border-amber/30 bg-amber-tint p-4 text-[0.95rem] text-amber">
          <strong>Semantic and hybrid results haven&apos;t been generated yet.</strong> This file was produced without
          access to the embedding model. Run <code>npm run eval</code> on a machine that can reach huggingface.co to fill
          in the {missing.map((m) => NAME[m]).join(" and ")} columns.
        </div>
      )}

      <Section title="Headline metrics" note="Recall@k: share of answerable queries whose correct passage appears in the top k. MRR@5: mean reciprocal rank of the correct passage. Citation support: share of answered queries whose cited passage is the correct one. Abstention accuracy (strict): share of all test queries where the system answered when it should and held back when it should; asking the user to choose counts as a miss on an answerable question. Resolved: the same, but a choice that includes the right passage counts as correct.">
        <Table
          head={["Method", "Recall@1", "Recall@5", "MRR@5", "Citation support", "Abstention accuracy", "Resolved", "Latency p50 / p95"]}
          rows={methods.map((m) => {
            const x = r.results[m];
            return [
              NAME[m],
              `${x.retrieval.recall_at_1}%`,
              <B key="r5" on={bestR5(m)}>{x.retrieval.recall_at_5}%</B>,
              <B key="mrr" on={bestMrr(m)}>{x.retrieval.mrr_at_5}</B>,
              <B key="cit" on={bestCit(m)}>{`${x.citation_support.rate}% (${x.citation_support.supported}/${x.citation_support.answered})`}</B>,
              <B key="abs" on={bestAbs(m)}>{x.abstention.accuracy}%</B>,
              x.resolved ? <B key="res" on={bestRes(m)}>{`${x.resolved.rate}% (${x.resolved.count}/${r.data.test})`}</B> : "—",
              `${x.latency_ms.p50} / ${x.latency_ms.p95} ms`,
            ];
          })}
        />
      </Section>

      <Section title="Recall@5 by language" note="Answerable test queries only. Most held-out queries are Roman Urdu spelling variants, so the English and Urdu groups are small.">
        <Table
          head={["Method", ...["en", "ur", "roman_ur"].map((l) => LANG[l])]}
          rows={methods.map((m) => [
            NAME[m],
            ...["en", "ur", "roman_ur"].map((l) => {
              const x = r.results[m].retrieval_by_language[l];
              return x ? `${x.recall_at_5}% (n=${x.n})` : "—";
            }),
          ])}
        />
      </Section>

      <Section
        title="Answering vs holding back"
        note="Threshold and shaky-match margin are calibrated on training questions and separate dev negatives, never on the test split. Held back includes asking the user to choose between passages; the last column shows how often that happened and, for answerable questions, how often the right passage was among the choices."
      >
        <Table
          head={["Method", "Answered, should answer", "Held back, should answer", "Held back, should hold back", "Answered, should hold back", "Asked to choose (right one offered)", "Threshold / margin"]}
          rows={methods.map((m) => {
            const a = r.results[m].abstention;
            const s = r.results[m].suggestions;
            return [
              NAME[m],
              a.answered_when_answerable,
              a.abstained_when_answerable,
              a.abstained_when_unanswerable,
              a.answered_when_unanswerable,
              s ? `${s.total} (${s.correct_passage_offered}/${s.when_answerable})` : "—",
              s ? `${r.results[m].threshold} / ${s.margin}` : r.results[m].threshold,
            ];
          })}
        />
      </Section>

      <Section title="Cross-script consistency" note={`Each of the ${r.cross_script_consistency[methods[0]].intents} training questions exists in English, Urdu and Roman Urdu. Measured with an index that does not contain those questions.`}>
        <Table
          head={["Method", "Same top passage in all three", "Correct in all three", "Recall@5 EN", "Recall@5 UR", "Recall@5 Roman"]}
          rows={methods.map((m) => {
            const c = r.cross_script_consistency[m];
            const b = c.retrieval_by_language_unexpanded;
            return [NAME[m], `${c.same_top1_across_scripts}%`, `${c.correct_in_all_three_scripts}%`, `${b.en.recall_at_5}%`, `${b.ur.recall_at_5}%`, `${b.roman_ur.recall_at_5}%`];
          })}
        />
      </Section>

      <Section title="Does spelling normalization help?" note="Keyword retrieval on the answerable test queries with each normalization step switched on or off.">
        <Table
          head={["Variant", "Recall@1", "Recall@5", "MRR@5"]}
          rows={r.normalization_ablation.map((a: any) => [a.variant, `${a.recall_at_1}%`, `${a.recall_at_5}%`, a.mrr_at_5])}
        />
      </Section>

      <Section title="Reference scenarios" note="One hand-written query per validation category, including two spellings of the same renewal question (5A and 5B).">
        <Table
          head={["Case", "Query", "Expected", ...methods.map((m) => NAME[m])]}
          rows={r.scenario_cases.map((c: any) => [
            c.case,
            <span key="q" dir="auto" className={/[؀-ۿ]/.test(c.query) ? "urdu" : ""}>{c.query}</span>,
            c.expected,
            ...methods.map((m) => <Verdict key={m} ok={c[m].ok}>{`${c[m].decision} (${c[m].top})`}</Verdict>),
          ])}
        />
      </Section>

      <Section title={`Failure cases (${r.failures.length})`} note="Test queries that at least one method got wrong: the wrong passage cited, an answerable question left unanswered, or an unanswerable one answered.">
        <Table
          head={["ID", "Query", "Correct outcome", ...methods.map((m) => NAME[m])]}
          rows={r.failures.map((f: any) => [
            f.qid,
            <span key="q" dir="auto" className={/[؀-ۿ]/.test(f.query) ? "urdu" : ""}>{f.query}</span>,
            f.gold ? `answer from ${f.gold}` : "hold back",
            ...methods.map((m) => {
              const b = f.byMethod[m];
              const ok = f.answerable ? (b.decision === "answer" || b.decision === "partial") && b.cited === f.gold : !(b.decision === "answer" || b.decision === "partial");
              return <Verdict key={m} ok={ok}>{`${b.decision} → ${b.cited ?? b.top}`}</Verdict>;
            }),
          ])}
        />
      </Section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-4 lg:pt-10">
      <h1 className="text-[2.1rem] font-bold leading-tight tracking-tight">Evaluation</h1>
      {children}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold">{title}</h2>
      {note && <p className="mt-1 max-w-[75ch] text-sm leading-relaxed text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-sheet">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-paper/60">
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap px-4 py-2.5 font-bold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {row.map((cell, j) => (
                <td key={j} className={`px-4 py-2.5 align-top ${j === 0 ? "font-bold" : ""} tabular-nums`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function B({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <span className={on ? "rounded bg-green-tint px-1.5 py-0.5 font-bold text-green-deep" : ""}>{children}</span>;
}

function Verdict({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-baseline gap-1.5 ${ok ? "text-green-deep" : "text-red"}`}>
      <span aria-hidden>{ok ? "✓" : "✗"}</span>
      <span className="sr-only">{ok ? "Correct:" : "Wrong:"}</span>
      {children}
    </span>
  );
}
