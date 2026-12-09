# Cross-Script Civic QA

Cross-script civic Q&A system for Pakistani e-governance. It takes Urdu, Roman Urdu and English questions and answers them with verified, citation-backed passages on passport services from official government sources.

Ask *"Passport gum ho jaye to kya chahiye?"*, *"اگر میرا پاسپورٹ گم ہو جائے تو کیا درکار ہے؟"* or *"What do I need if my passport is lost?"* and all three reach the same official passage. The answer shows its source text, document, link and passage ID. When the sources don't cover a question, the system says so instead of guessing.

The whole app runs in the browser. The multilingual embedding model is loaded locally with transformers.js, so no question is sent to an AI API, and the site deploys to Vercel as static files.

## What it does

| Requirement | How |
|---|---|
| Multilingual input | Accepts Urdu script, Roman Urdu, English and code-mixed text. Script is detected per query. |
| Query normalization | NFKC; removes zero-width and direction marks; folds Arabic and Urdu letter variants (ي→ی, ك→ک, ه→ہ); strips diacritics and tatweel; converts Urdu and Arabic-Indic digits; collapses whitespace and punctuation. Roman Urdu spelling keys (Soundex-style consonant skeletons) make `pasport` match `passport` and `chahye` match `chahiye`. |
| Retrieval, 2+ approaches | Keyword (BM25), semantic (multilingual-e5-small) and hybrid (Reciprocal Rank Fusion), compared side by side in the UI and in the evaluation. |
| Evidence-grounded answers | Answers are curated summaries of one retrieved passage, always shown with the source text and its URL. Nothing is generated freely. |
| Unanswerable queries | Calibrated confidence threshold, plus request rules for personal status, fee amounts, time-sensitive questions, conflicting sources, unsafe requests and prompt injection. When a match only just clears the threshold and keyword and semantic search disagree, the user is shown the top passages to choose from instead of a guessed answer. |
| Traceability | Every passage keeps its document ID, source URL and passage ID (for example `DGIP-ORD › F05`). |
| Evaluation | `npm run eval` reports Recall@1/@5, MRR@5, citation support, abstention, cross-script consistency, latency, a normalization ablation and every failure case. The results also appear on the Evaluation page. |
| Usability | Question box, answer-language choice (same as question, English, اردو), retrieval-method choice, a step-by-step trace, and a keyboard-accessible, responsive layout with right-to-left Nastaliq Urdu. |

## Architecture

```
question ─▶ normalize ─▶ request rules ─▶ retrieve ─────────────────▶ decide ─▶ answer slip
            (Unicode,      (unsafe,         BM25  (keyword + spelling     (threshold     (answer, source
             script,        injection,      keys, train-split          calibrated     text, document,
             spelling       personal,       expansion)                 on train_dev   URL, passage ID)
             keys)          fee, …)         e5-small (semantic)        + dev negs)
                                            RRF hybrid
```

- `lib/normalize.ts`: Unicode clean-up, script detection, spelling keys
- `lib/policy.ts`: request rules in English, Roman Urdu and Urdu
- `lib/bm25.ts`, `lib/dense.ts`, `lib/hybrid.ts`: the three retrievers
- `lib/engine.ts`: runs the pipeline and returns the decision plus a full trace
- `lib/embed.worker.ts`: runs e5-small in a Web Worker in the browser
- `scripts/evaluate.ts`: evaluation harness that uses the same engine as the app

**Model.** [`intfloat/multilingual-e5-small`](https://huggingface.co/intfloat/multilingual-e5-small) (MIT), 8-bit ONNX build [`Xenova/multilingual-e5-small`](https://huggingface.co/Xenova/multilingual-e5-small), run through [transformers.js](https://github.com/huggingface/transformers.js). Passages are embedded with the `passage:` prefix (English and Urdu text together) and queries with `query:`. Vectors are mean-pooled and L2-normalized.

**Keyword index expansion.** Each passage's BM25 text also includes the training-split (`train_dev`) questions written for it, a doc2query-style expansion. Test questions are never added.

## Data

| File | Contents |
|---|---|
| `data/knowledge_base.json` | 30 passages from 5 DGI&P pages, each with English and Urdu evidence, a curated answer in both languages, document ID and URL |
| `data/queries.jsonl` | 150 labelled queries: 90 `train_dev` (30 intents × English/Urdu/Roman Urdu) and 60 `test` (30 negative and edge cases N001–N030, 30 held-out Roman Urdu spelling variants SV001–SV030) |
| `data/dev_negatives.jsonl` | 12 out-of-domain and nonsense queries used only to calibrate thresholds |

Sources: [passport types](https://dgip.gov.pk/passport/types.php), [ordinary passport](https://dgip.gov.pk/passport/ordinary-passport.php), [FAQ](https://dgip.gov.pk/faq/faq.php), [online passport](https://www.dgip.gov.pk/eServices/online-passport.php), [application process](https://dgip.gov.pk/passport/process.php). Re-check these pages before relying on any answer.

## Run it locally

Requires Node 20 or later.

```bash
npm install
npm run dev          # http://localhost:3000
```

The first visit downloads the embedding model (about 120 MB, cached by the browser afterwards). Keyword search works immediately while it loads.

```bash
npm test             # normalization and request-rule checks (no model needed)
npm run eval         # full evaluation: BM25, e5-small and hybrid (downloads the model once into .cache/)
npm run eval:keyword # BM25 only, no download
npm run build        # static export into out/
```

`npm run eval` writes `public/data/eval-results.json`, `public/data/thresholds.json` (the calibrated thresholds the app uses) and `docs/EVALUATION.md`. Commit these after running it so the deployed Evaluation page matches.

## Evaluation protocol

1. **Calibration.** One abstention threshold per method, chosen to maximize balanced accuracy on the 90 `train_dev` questions (should answer) and the 12 dev negatives (should not). Then a shaky-match margin per method, chosen on the same questions to maximize answer utility (correct answer +1, wrong citation −1, right passage among offered choices +0.5). Keyword scores are computed leave-one-out: each training question is removed from its own passage's expansion before it is scored.
2. **Test.** All headline numbers are on the 60 `test` queries, which are never used for expansion or tuning.
3. **Cross-script consistency.** For each of the 30 training intents, checks whether the English, Urdu and Roman Urdu versions retrieve the same top passage, using an index without expansion.
4. **Citation support** is measured automatically: an answered query counts as supported when the cited passage is the gold passage for that query.

The request rules were written for categories of requests (personal status, fees, injection, …), not tuned to individual test queries. Still, some N-series test queries are close to typical examples of those categories, so treat the negative-case results as partly in-sample for the rules layer. See `docs/EVALUATION.md` for the latest numbers and failure cases.

## Deploy on Vercel

Import the repository in Vercel. `vercel.json` pins the Next.js preset and the `.next` output directory, overriding any dashboard setting. No environment variables or server functions are needed. Visitors' browsers fetch the model weights from the Hugging Face hub.

## Limitations

- Small knowledge base (30 passages, ordinary passports only). No fee amounts, NADRA services or visas.
- Passages are a dated snapshot. Official rules change.
- Answers are curated summaries picked by retrieval. A retrieval mistake produces an answer about a neighbouring topic, though the source text is always shown next to it.
- Request rules are hand-written patterns and can miss unusual phrasing.
- The held-out test set is mostly Roman Urdu, so English and Urdu-script test groups are small.

This is an independent research prototype, not an official government service.
