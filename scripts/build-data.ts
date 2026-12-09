/**
 * Builds lib/generated/expansions.json from data/queries.jsonl.
 *
 * Only questions from the train_dev split are used. Test questions (N*, SV*)
 * never touch the index, so the reported test metrics are not inflated.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const lines = readFileSync(join(root, "data/queries.jsonl"), "utf8").split("\n").filter(Boolean);
const expansions: Record<string, { qid: string; query: string }[]> = {};

for (const line of lines) {
  const q = JSON.parse(line);
  if (q.split !== "train_dev" || !q.intent_id) continue;
  (expansions[q.intent_id] ??= []).push({ qid: q.qid, query: q.query });
}

mkdirSync(join(root, "lib/generated"), { recursive: true });
writeFileSync(join(root, "lib/generated/expansions.json"), JSON.stringify(expansions, null, 2) + "\n");
const n = Object.values(expansions).reduce((s, v) => s + v.length, 0);
console.log(`expansions.json: ${n} train_dev questions across ${Object.keys(expansions).length} passages`);
