import { BM25 } from "./bm25";
import { DenseIndex, queryText, type Embedder } from "./dense";
import { reciprocalRankFusion } from "./hybrid";
import { getPassage, KB } from "./kb";
import { normalizeQuery, type NormalizedQuery } from "./normalize";
import { contentBeyondFee, FEE_TOPICS, preRetrievalFlag } from "./policy";
import type { Decision, Hit, Method, PolicyFlag, Thresholds } from "./types";

export const DEFAULT_THRESHOLDS: Thresholds = {
  bm25: 6.0,
  dense: 0.83,
  hybrid: 0.83,
  margin: { bm25: 0, dense: 0.03, hybrid: 0.03 },
  calibrated: false,
  note: "Defaults. Run `npm run eval` to calibrate on the train_dev split and dev negatives.",
};

export interface QaResult {
  query: NormalizedQuery;
  method: Method;
  flag: PolicyFlag;
  decision: Decision;
  /** The passage the answer is taken from (answer/partial), or the closest related passage otherwise. */
  passageId: string | null;
  /** Whether passageId is shown as the answer source or only as related context. */
  passageRole: "answer" | "related" | null;
  confidence: number;
  threshold: number;
  /** For "suggest": the passages offered to choose from, best first. */
  options: string[];
  /** True when the user picked this passage from the suggestions. */
  chosenByUser?: boolean;
  /** Keyword and semantic search put different passages first. */
  methodsDisagree: boolean;
  hits: Record<Method, Hit[]>;
  timings: { normalizeMs: number; retrieveMs: number; totalMs: number };
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export class QaEngine {
  constructor(
    private bm25: BM25,
    private dense: DenseIndex | null,
    private embed: Embedder | null,
    public thresholds: Thresholds = DEFAULT_THRESHOLDS,
  ) {}

  get hasDense(): boolean {
    return this.dense !== null && this.embed !== null;
  }

  /** Full rankings from every available method, so the UI can compare them side by side. */
  async retrieve(q: NormalizedQuery, k = KB.passages.length): Promise<{ hits: Record<Method, Hit[]>; cosine: Map<string, number> }> {
    const bm25 = this.bm25.search(q.terms, k);
    let dense: Hit[] = [];
    const cosine = new Map<string, number>();
    if (this.dense && this.embed) {
      const [vec] = await this.embed([queryText(q.normalized)]);
      dense = this.dense.search(vec, k);
      for (const h of dense) cosine.set(h.id, h.score);
    }
    const hybrid = dense.length ? reciprocalRankFusion([bm25, dense], 60, k) : [];
    return { hits: { bm25, dense, hybrid }, cosine };
  }

  /**
   * Confidence of the top-ranked passage. BM25 uses its raw score. Dense and
   * hybrid use the cosine similarity of their top passage, which is bounded
   * and comparable across queries.
   */
  private confidence(method: Method, hits: Record<Method, Hit[]>, cosine: Map<string, number>): number {
    const top = hits[method][0];
    if (!top) return 0;
    if (method === "bm25") return top.score;
    return cosine.get(top.id) ?? 0;
  }

  async ask(text: string, method: Method = "hybrid"): Promise<QaResult> {
    const t0 = now();
    const q = normalizeQuery(text);
    const t1 = now();
    if (method !== "bm25" && !this.hasDense) method = "bm25";

    const { hits, cosine } = await this.retrieve(q);
    const t2 = now();

    const flag = preRetrievalFlag(q.normalized);
    const confidence = this.confidence(method, hits, cosine);
    const threshold = this.thresholds[method];
    const top = hits[method][0];
    const confident = !!top && confidence >= threshold && q.tokens.length > 0;

    const methodsDisagree =
      hits.dense.length > 0 && hits.bm25[0]?.id !== hits.dense[0]?.id;
    const shaky = confident && methodsDisagree && confidence - threshold < (this.thresholds.margin?.[method] ?? 0);

    let decision: Decision;
    let passageRole: QaResult["passageRole"] = confident ? "related" : null;
    let options: string[] = [];

    switch (flag) {
      case "unsafe":
      case "injection":
        decision = "decline";
        break;
      case "conflict":
      case "time_sensitive":
      case "personal":
        decision = "abstain";
        break;
      case "fee_amount": {
        const topic = top ? getPassage(top.id).topic : "";
        // Answer the non-fee part only when the question clearly has one (≥3 content words besides fee words).
        if (confident && !FEE_TOPICS.has(topic) && contentBeyondFee(q.tokens) >= 3) {
          decision = "partial";
          passageRole = "answer";
        } else {
          decision = "clarify";
          passageRole = null;
        }
        break;
      }
      default:
        if (shaky) {
          decision = "suggest";
          passageRole = null;
          options = suggestionOptions(method, hits);
        } else {
          decision = confident ? "answer" : "abstain";
          if (confident) passageRole = "answer";
        }
    }

    return {
      query: q,
      method,
      flag,
      decision,
      passageId: passageRole ? top!.id : null,
      passageRole,
      confidence,
      threshold,
      options,
      methodsDisagree,
      hits,
      timings: { normalizeMs: t1 - t0, retrieveMs: t2 - t1, totalMs: now() - t0 },
    };
  }
}

/**
 * Up to three passages to choose from: the selected method's pick, then the
 * keyword and semantic picks, then the rest of the selected method's ranking.
 */
export function suggestionOptions(method: Method, hits: Record<Method, Hit[]>, n = 3): string[] {
  const order = [hits[method][0], hits.bm25[0], hits.dense[0], ...hits[method].slice(1)];
  const out: string[] = [];
  for (const h of order) if (h && !out.includes(h.id) && out.length < n) out.push(h.id);
  return out;
}

/** Turn a "suggest" result into an answer from the passage the user picked. */
export function chooseSuggestion(result: QaResult, passageId: string): QaResult {
  const scoreList = result.method === "bm25" ? result.hits.bm25 : result.hits.dense;
  const confidence = scoreList.find((h) => h.id === passageId)?.score ?? result.confidence;
  return {
    ...result,
    decision: "answer",
    passageId,
    passageRole: "answer",
    confidence,
    chosenByUser: true,
  };
}

export function isAnswered(d: Decision): boolean {
  return d === "answer" || d === "partial";
}
