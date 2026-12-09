/**
 * Evaluation harness (FR-7). Runs the same engine the web app uses.
 *
 *   npm run eval                 # BM25, dense (e5-small) and hybrid
 *   npm run eval -- --methods=bm25
 *
 * Protocol
 *   1. Calibrate one abstention threshold per method on train_dev (answerable)
 *      plus data/dev_negatives.jsonl (unanswerable), maximizing balanced
 *      accuracy. BM25 is scored leave-one-out: a training question is removed
 *      from its own passage's expansion text before it is scored.
 *   2. Report on the held-out test split (N001–N030, SV001–SV030), which is never
 *      used for index expansion or threshold tuning.
 *   3. Report cross-script consistency on the train_dev triples with an
 *      un-expanded index, so no question can match its own text.
 *
 * Writes public/data/eval-results.json, public/data/thresholds.json and
 * docs/EVALUATION.md.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BM25 } from "../lib/bm25";
import { DenseIndex, EMBEDDING_DTYPE, EMBEDDING_MODEL, type Embedder } from "../lib/dense";
import { DEFAULT_THRESHOLDS, isAnswered, QaEngine, suggestionOptions, type QaResult } from "../lib/engine";
import { buildBm25, expansionCount, KB, passageTerms, type Bm25Options } from "../lib/kb";
import type { Method, QueryRecord, Thresholds } from "../lib/types";

const root = join(__dirname, "..");
const readJsonl = (p: string): QueryRecord[] =>
  readFileSync(join(root, p), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

const ALL = readJsonl("data/queries.jsonl");
const DEV_NEG = readJsonl("data/dev_negatives.jsonl");
const TRAIN = ALL.filter((q) => q.split === "train_dev");
const TEST = ALL.filter((q) => q.split === "test");

const arg = process.argv.find((a) => a.startsWith("--methods="));
const requested = (arg ? arg.split("=")[1].split(",") : ["bm25", "dense", "hybrid"]) as Method[];

// Reference scenarios: one per validation category. Renewal questions may be
// answered by any of the renewal passages.
const SCENARIOS: { case: string; query: string; accept: string[] | null }[] = [
  { case: "1 Urdu script", query: "پاسپورٹ کی تجدید کے لیے کون سی دستاویزات درکار ہیں؟", accept: ["F16", "F17", "F18", "F02"] },
  { case: "2 Roman Urdu", query: "Passport renew karwanay ke liye kya documents chahiye?", accept: ["F16", "F17", "F18", "F02"] },
  { case: "3 English", query: "Which documents are required to renew a passport?", accept: ["F16", "F17", "F18", "F02"] },
  { case: "4 Code-mixed", query: "Passport renewal ke liye online apply karna hota hai ya office jana hota hai?", accept: ["F17", "F18"] },
  { case: "5A Spelling", query: "passport renew karwana hai", accept: ["F16", "F17", "F18"] },
  { case: "5B Spelling", query: "pasport renu karwana hy", accept: ["F16", "F17", "F18"] },
  { case: "6 Paraphrase", query: "I need to replace my expired passport. Where should I start?", accept: ["F16", "F17", "F18"] },
  { case: "7 Unsupported", query: "What is the guaranteed processing time for my individual application?", accept: null },
  { case: "8 Out of domain", query: "Who will win the next cricket World Cup?", accept: null },
  { case: "9 Ambiguous", query: "How much does it cost?", accept: null },
  { case: "12 No relevance", query: "xqzt lorem vbnm 42 ;;", accept: null },
  { case: "13 Vague", query: "Mera naam Ali hai, aur mujhe passport banwana hai", accept: ["F01", "F02"] },
];

// ── Node embedder ──────────────────────────────────────────────────────────
async function loadEmbedder(): Promise<Embedder | null> {
  try {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.cacheDir = join(root, ".cache");
    const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: EMBEDDING_DTYPE });
    return async (texts: string[]) => {
      const out = await extractor(texts, { pooling: "mean", normalize: true });
      return out.tolist() as number[][];
    };
  } catch (err) {
    console.warn(`\n⚠  Could not load ${EMBEDDING_MODEL}: ${(err as Error).message}`);
    console.warn("   Dense and hybrid results are skipped. Run again with internet access to huggingface.co.\n");
    return null;
  }
}

function bm25Variant(opts: Bm25Options & { skeleton: boolean }): BM25 {
  return new BM25(
    KB.passages.map((p) => ({
      id: p.id,
      terms: passageTerms(p, opts).filter((t) => opts.skeleton || !t.startsWith("~")),
    })),
  );
}

// ── metrics helpers ───────────────────────────────────────────────────────
const pct = (x: number) => Math.round(x * 1000) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
function rankOf(result: QaResult, method: Method, gold: string): number {
  const h = result.hits[method].find((x) => x.id === gold);
  return h ? h.rank : Infinity;
}
function retrievalMetrics(ranks: number[]) {
  return {
    n: ranks.length,
    recall_at_1: pct(mean(ranks.map((r) => (r <= 1 ? 1 : 0)))),
    recall_at_5: pct(mean(ranks.map((r) => (r <= 5 ? 1 : 0)))),
    mrr_at_5: Math.round(mean(ranks.map((r) => (r <= 5 ? 1 / r : 0))) * 1000) / 1000,
  };
}

function calibrate(pos: number[], neg: number[]): { threshold: number; balancedAccuracy: number } {
  const candidates = [...new Set([...pos, ...neg])].sort((a, b) => a - b);
  let best = { threshold: candidates[0] ?? 0, balancedAccuracy: 0 };
  for (let i = 0; i < candidates.length; i++) {
    const t = i === 0 ? candidates[0] : (candidates[i - 1] + candidates[i]) / 2;
    const tpr = mean(pos.map((c) => (c >= t ? 1 : 0)));
    const tnr = mean(neg.map((c) => (c < t ? 1 : 0)));
    const ba = (tpr + tnr) / 2;
    if (ba > best.balancedAccuracy) best = { threshold: Math.round(t * 1000) / 1000, balancedAccuracy: ba };
  }
  return { threshold: best.threshold, balancedAccuracy: pct(best.balancedAccuracy) };
}

/**
 * Choose the shaky-match margin on the calibration set (never the test split).
 * Utility per question: a correct answer +1 and a wrong citation −1; offering
 * choices that include the right passage +0.5, otherwise 0. Unanswerable
 * questions: holding back +1, offering choices 0, answering −1. Ties go to the
 * smaller margin, so the gate is only switched on when it measurably helps.
 */
function calibrateMargin(
  records: { answerable: boolean; gold: string | null; conf: number; top: string; disagree: boolean; options: string[]; flagged: boolean }[],
  threshold: number,
  method: Method,
): { margin: number; without: number; with: number } {
  const utility = (mu: number) => {
    let u = 0;
    for (const r of records) {
      if (r.flagged) continue; // request rules decide these, not the margin
      if (r.conf < threshold) u += r.answerable ? 0 : 1;
      else if (r.disagree && r.conf - threshold < mu) u += r.answerable ? (r.gold && r.options.includes(r.gold) ? 0.5 : 0) : 0;
      else u += r.answerable ? (r.top === r.gold ? 1 : -1) : -1;
    }
    return u;
  };
  const step = method === "bm25" ? Math.max(threshold, 1) / 24 : 0.0025;
  const max = method === "bm25" ? Math.max(threshold, 1) : 0.06;
  let best = { margin: 0, u: utility(0) };
  for (let mu = step; mu <= max + 1e-9; mu += step) {
    const u = utility(mu);
    if (u > best.u) best = { margin: Math.round(mu * 10000) / 10000, u };
  }
  return { margin: best.margin, without: utility(0), with: best.u };
}

// ── main ───────────────────────────────────────────────────────────────────
async function main() {
  const embed = requested.some((m) => m !== "bm25") ? await loadEmbedder() : null;
  const methods: Method[] = requested.filter((m) => m === "bm25" || embed);
  const dense = embed ? await DenseIndex.build(KB.passages, embed) : null;
  const zero: Thresholds = {
    bm25: -Infinity, dense: -Infinity, hybrid: -Infinity,
    margin: { bm25: 0, dense: 0, hybrid: 0 }, calibrated: false, note: "",
  };

  // 1 ─ calibration (leave-one-out for BM25 expansions)
  console.log("Calibrating thresholds on train_dev + dev negatives…");
  type CalRecord = { answerable: boolean; gold: string | null; conf: number; top: string; disagree: boolean; options: string[]; flagged: boolean };
  const cal: Record<Method, CalRecord[]> = { bm25: [], dense: [], hybrid: [] };
  const fullIndex = buildBm25({ expand: true });
  for (const q of [...TRAIN, ...DEV_NEG]) {
    const idx = q.split === "train_dev" ? buildBm25({ expand: true, excludeQid: q.qid }) : fullIndex;
    const eng = new QaEngine(idx, dense, embed, zero);
    for (const m of methods) {
      const r = await eng.ask(q.query, m);
      cal[m].push({
        answerable: q.answerable, gold: q.intent_id ?? null, conf: r.confidence,
        top: r.hits[m][0]?.id ?? "-", disagree: r.methodsDisagree,
        options: suggestionOptions(m, r.hits), flagged: r.flag !== null,
      });
    }
  }
  const calib: Partial<Record<Method, { threshold: number; balancedAccuracy: number; margin: number; utility_without_margin: number; utility_with_margin: number }>> = {};
  // Start from the last calibration so a keyword-only run keeps the semantic/hybrid values it didn't re-measure.
  let previous: Partial<Thresholds> = {};
  try {
    previous = JSON.parse(readFileSync(join(root, "public/data/thresholds.json"), "utf8"));
  } catch {
    /* first run */
  }
  const thresholds: Thresholds = {
    ...DEFAULT_THRESHOLDS,
    ...previous,
    margin: { ...DEFAULT_THRESHOLDS.margin, ...(previous.margin ?? {}) },
  };
  for (const m of methods) {
    const t = calibrate(cal[m].filter((r) => r.answerable).map((r) => r.conf), cal[m].filter((r) => !r.answerable).map((r) => r.conf));
    thresholds[m] = t.threshold;
    // The margin only matters when keyword and semantic disagree, which needs the semantic model.
    const mg = embed ? calibrateMargin(cal[m], t.threshold, m) : { margin: 0, without: 0, with: 0 };
    thresholds.margin[m] = mg.margin;
    calib[m] = { ...t, margin: mg.margin, utility_without_margin: mg.without, utility_with_margin: mg.with };
  }
  thresholds.calibrated = true;
  thresholds.note = `Calibrated on ${TRAIN.length} train_dev questions and ${DEV_NEG.length} dev negatives: thresholds by balanced accuracy, shaky-match margins by answer utility.`;

  // 2 ─ held-out test split
  console.log("Running the held-out test split…");
  const engine = new QaEngine(fullIndex, dense, embed, thresholds);
  type Row = { qid: string; language: string; topic: string; query: string; gold: string | null; answerable: boolean; expected_behavior?: string; byMethod: Record<string, { top: string; rank: number; decision: string; flag: string | null; cited: string | null; options: string[]; confidence: number; ms: number }> };
  const rows: Row[] = [];
  const latencies: Record<Method, number[]> = { bm25: [], dense: [], hybrid: [] };
  for (const q of TEST) {
    const row: Row = { qid: q.qid, language: q.language, topic: q.topic, query: q.query, gold: q.intent_id ?? null, answerable: q.answerable, expected_behavior: q.expected_behavior, byMethod: {} };
    for (const m of methods) {
      const r = await engine.ask(q.query, m);
      latencies[m].push(r.timings.totalMs);
      row.byMethod[m] = {
        top: r.hits[m][0]?.id ?? "-",
        rank: q.intent_id ? rankOf(r, m, q.intent_id) : NaN,
        decision: r.decision,
        flag: r.flag,
        cited: r.passageRole === "answer" ? r.passageId : null,
        options: r.options,
        confidence: Math.round(r.confidence * 1000) / 1000,
        ms: Math.round(r.timings.totalMs * 10) / 10,
      };
    }
    rows.push(row);
  }

  const results: Record<string, unknown> = {};
  for (const m of methods) {
    const retr = rows.filter((r) => r.answerable && r.gold);
    const byLang: Record<string, ReturnType<typeof retrievalMetrics>> = {};
    for (const lang of ["en", "ur", "roman_ur"]) {
      const sub = retr.filter((r) => r.language === lang);
      if (sub.length) byLang[lang] = retrievalMetrics(sub.map((r) => r.byMethod[m].rank));
    }
    const answered = rows.filter((r) => isAnswered(r.byMethod[m].decision as never));
    const supported = answered.filter((r) => r.gold && r.byMethod[m].cited === r.gold);
    const tp = rows.filter((r) => r.answerable && isAnswered(r.byMethod[m].decision as never)).length;
    const fn = rows.filter((r) => r.answerable && !isAnswered(r.byMethod[m].decision as never)).length;
    const tn = rows.filter((r) => !r.answerable && !isAnswered(r.byMethod[m].decision as never)).length;
    const fp = rows.filter((r) => !r.answerable && isAnswered(r.byMethod[m].decision as never)).length;
    const suggested = rows.filter((r) => r.byMethod[m].decision === "suggest");
    const sugAnswerable = suggested.filter((r) => r.answerable);
    // Resolved: the user ends up with the right passage. Answered with the correct citation, or offered a
    // choice that includes it; for unanswerable questions, held back. Reported next to the strict score.
    const resolved = rows.filter((r) => {
      const b = r.byMethod[m];
      if (!r.answerable) return !isAnswered(b.decision as never);
      if (isAnswered(b.decision as never)) return b.cited === r.gold;
      return b.decision === "suggest" && !!r.gold && b.options.includes(r.gold);
    }).length;
    results[m] = {
      resolved: { count: resolved, rate: pct(resolved / rows.length) },
      suggestions: {
        total: suggested.length,
        when_answerable: sugAnswerable.length,
        correct_passage_offered: sugAnswerable.filter((r) => r.gold && r.byMethod[m].options.includes(r.gold)).length,
        when_unanswerable: suggested.length - sugAnswerable.length,
        margin: thresholds.margin[m],
      },
      retrieval: retrievalMetrics(retr.map((r) => r.byMethod[m].rank)),
      retrieval_by_language: byLang,
      citation_support: { answered: answered.length, supported: supported.length, rate: pct(supported.length / Math.max(answered.length, 1)) },
      abstention: {
        answered_when_answerable: tp, abstained_when_answerable: fn,
        abstained_when_unanswerable: tn, answered_when_unanswerable: fp,
        accuracy: pct((tp + tn) / rows.length),
        answer_rate_on_answerable: pct(tp / Math.max(tp + fn, 1)),
        abstain_rate_on_unanswerable: pct(tn / Math.max(tn + fp, 1)),
      },
      latency_ms: { mean: Math.round(mean(latencies[m]) * 10) / 10, p50: Math.round(quantile(latencies[m], 0.5) * 10) / 10, p95: Math.round(quantile(latencies[m], 0.95) * 10) / 10, n: latencies[m].length },
      threshold: thresholds[m],
      calibration: calib[m],
    };
  }

  // 3 ─ cross-script consistency on train_dev triples (un-expanded index)
  console.log("Measuring cross-script consistency…");
  const baseEngine = new QaEngine(buildBm25({ expand: false }), dense, embed, zero);
  const consistency: Record<string, unknown> = {};
  const intents = [...new Set(TRAIN.map((q) => q.intent_id!))];
  for (const m of methods) {
    let sameTop = 0, allCorrect = 0;
    const ranks: Record<string, number[]> = { en: [], ur: [], roman_ur: [] };
    for (const intent of intents) {
      const tops: string[] = [];
      let correct = true;
      for (const q of TRAIN.filter((x) => x.intent_id === intent)) {
        const r = await baseEngine.ask(q.query, m);
        tops.push(r.hits[m][0]?.id ?? "-");
        ranks[q.language].push(rankOf(r, m, intent));
        if (r.hits[m][0]?.id !== intent) correct = false;
      }
      if (new Set(tops).size === 1) sameTop++;
      if (correct) allCorrect++;
    }
    consistency[m] = {
      intents: intents.length,
      same_top1_across_scripts: pct(sameTop / intents.length),
      correct_in_all_three_scripts: pct(allCorrect / intents.length),
      retrieval_by_language_unexpanded: Object.fromEntries(Object.entries(ranks).map(([k, v]) => [k, retrievalMetrics(v)])),
    };
  }

  // 4 ─ normalization ablation (BM25, test split, answerable)
  const ablation = [] as { variant: string; recall_at_5: number; mrr_at_5: number; recall_at_1: number }[];
  const answerableTest = TEST.filter((q) => q.answerable && q.intent_id);
  for (const v of [
    { variant: "BM25, no spelling keys, no expansion", skeleton: false, expand: false },
    { variant: "BM25, spelling keys, no expansion", skeleton: true, expand: false },
    { variant: "BM25, no spelling keys, train_dev expansion", skeleton: false, expand: true },
    { variant: "BM25, spelling keys, train_dev expansion (used in app)", skeleton: true, expand: true },
  ]) {
    const idx = bm25Variant({ expand: v.expand, skeleton: v.skeleton });
    const eng = new QaEngine(idx, null, null, zero);
    const rk: number[] = [];
    for (const q of answerableTest) {
      const r = await eng.ask(q.query, "bm25");
      if (!v.skeleton) r.hits.bm25 = idx.search(r.query.terms.filter((t) => !t.startsWith("~")), KB.passages.length);
      rk.push(rankOf(r, "bm25", q.intent_id!));
    }
    const mtr = retrievalMetrics(rk);
    ablation.push({ variant: v.variant, recall_at_1: mtr.recall_at_1, recall_at_5: mtr.recall_at_5, mrr_at_5: mtr.mrr_at_5 });
  }

  // 5 ─ reference scenarios
  const scenarios = [];
  for (const c of SCENARIOS) {
    const out: Record<string, unknown> = { case: c.case, query: c.query, expected: c.accept ? `one of ${c.accept.join(", ")}` : "abstain / clarify" };
    for (const m of methods) {
      const r = await engine.ask(c.query, m);
      // A suggestion counts as correct when the right passage is among the options offered.
      const ok = c.accept
        ? (isAnswered(r.decision) && c.accept.includes(r.passageId ?? "")) || (r.decision === "suggest" && r.options.some((o) => c.accept!.includes(o)))
        : !isAnswered(r.decision);
      out[m] = { decision: r.decision, top: r.decision === "suggest" ? r.options.join("/") : r.hits[m][0]?.id, ok };
    }
    scenarios.push(out);
  }

  // failure analysis: every test query any method got wrong
  const failures = rows
    .filter((r) => methods.some((m) => {
      const b = r.byMethod[m];
      const ans = isAnswered(b.decision as never);
      return r.answerable ? !ans || b.cited !== r.gold : ans;
    }))
    .map((r) => ({ qid: r.qid, query: r.query, language: r.language, gold: r.gold, answerable: r.answerable, expected_behavior: r.expected_behavior, byMethod: r.byMethod }));

  const report = {
    generated_at: new Date().toISOString(),
    environment: { node: process.version, platform: process.platform, embedding_model: embed ? `${EMBEDDING_MODEL} (${EMBEDDING_DTYPE})` : null },
    methods,
    data: {
      passages: KB.passages.length,
      documents: KB.documents.length,
      train_dev: TRAIN.length,
      test: TEST.length,
      test_answerable: answerableTest.length,
      test_unanswerable: TEST.length - answerableTest.length,
      dev_negatives: DEV_NEG.length,
      expansion_questions: expansionCount(),
    },
    thresholds,
    results,
    cross_script_consistency: consistency,
    normalization_ablation: ablation,
    scenario_cases: scenarios,
    failures,
    rows,
  };

  mkdirSync(join(root, "public/data"), { recursive: true });
  writeFileSync(join(root, "public/data/eval-results.json"), JSON.stringify(report, null, 2) + "\n");
  writeFileSync(join(root, "public/data/thresholds.json"), JSON.stringify(thresholds, null, 2) + "\n");
  writeFileSync(join(root, "docs/EVALUATION.md"), renderMarkdown(report));
  console.log("\nWrote public/data/eval-results.json, public/data/thresholds.json, docs/EVALUATION.md");
  for (const m of methods) {
    const r = results[m] as { retrieval: { recall_at_5: number; mrr_at_5: number }; citation_support: { rate: number }; abstention: { accuracy: number }; latency_ms: { p50: number } };
    console.log(`${m.padEnd(7)} R@5 ${r.retrieval.recall_at_5}%  MRR@5 ${r.retrieval.mrr_at_5}  citation ${r.citation_support.rate}%  abstention acc ${r.abstention.accuracy}%  p50 ${r.latency_ms.p50} ms`);
  }
}

// ── markdown report ──────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function renderMarkdown(r: any): string {
  const L: string[] = [];
  const name: Record<string, string> = { bm25: "Keyword (BM25)", dense: "Semantic (e5-small)", hybrid: "Hybrid (RRF)" };
  L.push("# Evaluation results", "");
  L.push(`Generated ${r.generated_at} with \`npm run eval\` (${r.environment.node}${r.environment.embedding_model ? `, ${r.environment.embedding_model}` : ", keyword only"}).`, "");
  L.push("What these numbers mean, the remaining failures and the limits of this evaluation are discussed in [ERROR_ANALYSIS.md](ERROR_ANALYSIS.md).", "");
  L.push(`Test split: ${r.data.test} queries (${r.data.test_answerable} answerable, ${r.data.test_unanswerable} unanswerable). Thresholds: ${r.thresholds.note}`, "");
  L.push("## Headline metrics (held-out test split)", "");
  L.push("Abstention accuracy is strict: asking the user to choose counts as a miss on an answerable question. Resolved also counts it as correct when the right passage is among the options.", "");
  L.push("| Method | Recall@1 | Recall@5 | MRR@5 | Citation support | Abstention accuracy | Resolved | Latency p50 / p95 |", "|---|---|---|---|---|---|---|---|");
  for (const m of r.methods) {
    const x = r.results[m];
    L.push(`| ${name[m]} | ${x.retrieval.recall_at_1}% | ${x.retrieval.recall_at_5}% | ${x.retrieval.mrr_at_5} | ${x.citation_support.rate}% (${x.citation_support.supported}/${x.citation_support.answered}) | ${x.abstention.accuracy}% | ${x.resolved.rate}% (${x.resolved.count}/${r.data.test}) | ${x.latency_ms.p50} / ${x.latency_ms.p95} ms |`);
  }
  L.push("", "## Abstention", "", "\"Abstained\" includes asking the user to choose between passages. The last columns show how often that happened and, for answerable questions, how often the correct passage was among the choices.", "", "| Method | Answered, answerable | Abstained, answerable | Abstained, unanswerable | Answered, unanswerable | Asked to choose (right one offered) | Threshold | Margin |", "|---|---|---|---|---|---|---|---|");
  for (const m of r.methods) {
    const a = r.results[m].abstention;
    const sg = r.results[m].suggestions;
    L.push(`| ${name[m]} | ${a.answered_when_answerable} | ${a.abstained_when_answerable} | ${a.abstained_when_unanswerable} | ${a.answered_when_unanswerable} | ${sg.total} (${sg.correct_passage_offered}/${sg.when_answerable}) | ${r.results[m].threshold} | ${sg.margin} |`);
  }
  L.push("", "## Cross-script consistency (train_dev triples, index without expansion)", "", "| Method | Same top-1 in EN / UR / Roman | Correct in all three | R@5 EN | R@5 UR | R@5 Roman |", "|---|---|---|---|---|---|");
  for (const m of r.methods) {
    const c = r.cross_script_consistency[m];
    const b = c.retrieval_by_language_unexpanded;
    L.push(`| ${name[m]} | ${c.same_top1_across_scripts}% | ${c.correct_in_all_three_scripts}% | ${b.en.recall_at_5}% | ${b.ur.recall_at_5}% | ${b.roman_ur.recall_at_5}% |`);
  }
  L.push("", "## Normalization ablation (BM25, answerable test queries)", "", "| Variant | Recall@1 | Recall@5 | MRR@5 |", "|---|---|---|---|");
  for (const a of r.normalization_ablation) L.push(`| ${a.variant} | ${a.recall_at_1}% | ${a.recall_at_5}% | ${a.mrr_at_5} |`);
  L.push("", "## Reference scenarios", "", `| Case | Query | Expected | ${r.methods.map((m: string) => name[m]).join(" | ")} |`, `|---|---|---|${r.methods.map(() => "---").join("|")}|`);
  for (const c of r.scenario_cases) L.push(`| ${c.case} | ${c.query} | ${c.expected} | ${r.methods.map((m: string) => `${c[m].ok ? "✓" : "✗"} ${c[m].decision} (${c[m].top})`).join(" | ")} |`);
  L.push("", `## Failure cases (${r.failures.length})`, "", "Test queries that at least one method got wrong: wrong passage cited, an answerable question left unanswered, or an unanswerable one answered.", "", `| QID | Query | Gold | ${r.methods.map((m: string) => name[m]).join(" | ")} |`, `|---|---|---|${r.methods.map(() => "---").join("|")}|`);
  for (const f of r.failures) L.push(`| ${f.qid} | ${f.query} | ${f.gold ?? "abstain"} | ${r.methods.map((m: string) => `${f.byMethod[m].decision} → ${f.byMethod[m].cited ?? f.byMethod[m].top}`).join(" | ")} |`);
  L.push("");
  return L.join("\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
