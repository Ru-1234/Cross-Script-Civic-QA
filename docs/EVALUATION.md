# Evaluation results

Generated 2026-12-09T05:05:46.555Z with `npm run eval` (v22.23.5, keyword only).

Test split: 60 queries (39 answerable, 21 unanswerable). Thresholds: Calibrated on 90 train_dev questions and 12 dev negatives (balanced accuracy).

## Headline metrics (held-out test split)

| Method | Recall@1 | Recall@5 | MRR@5 | Citation support | Abstention accuracy | Latency p50 / p95 |
|---|---|---|---|---|---|---|
| Keyword (BM25) | 89.7% | 100% | 0.94 | 94.6% (35/37) | 96.7% | 0 / 0.1 ms |

## Abstention

| Method | Answered, answerable | Abstained, answerable | Abstained, unanswerable | Answered, unanswerable | Threshold |
|---|---|---|---|---|---|
| Keyword (BM25) | 37 | 2 | 21 | 0 | 6.268 |

## Cross-script consistency (train_dev triples, index without expansion)

| Method | Same top-1 in EN / UR / Roman | Correct in all three | R@5 EN | R@5 UR | R@5 Roman |
|---|---|---|---|---|---|
| Keyword (BM25) | 70% | 70% | 93.3% | 96.7% | 96.7% |

## Normalization ablation (BM25, answerable test queries)

| Variant | Recall@1 | Recall@5 | MRR@5 |
|---|---|---|---|
| BM25, no spelling keys, no expansion | 71.8% | 94.9% | 0.791 |
| BM25, spelling keys, no expansion | 71.8% | 89.7% | 0.788 |
| BM25, no spelling keys, train_dev expansion | 87.2% | 100% | 0.92 |
| BM25, spelling keys, train_dev expansion (used in app) | 89.7% | 100% | 0.94 |

## Reference scenarios

| Case | Query | Expected | Keyword (BM25) |
|---|---|---|---|
| 1 Urdu script | پاسپورٹ کی تجدید کے لیے کون سی دستاویزات درکار ہیں؟ | one of F16, F17, F18, F02 | ✗ abstain (F17) |
| 2 Roman Urdu | Passport renew karwanay ke liye kya documents chahiye? | one of F16, F17, F18, F02 | ✗ answer (F29) |
| 3 English | Which documents are required to renew a passport? | one of F16, F17, F18, F02 | ✓ answer (F02) |
| 4 Code-mixed | Passport renewal ke liye online apply karna hota hai ya office jana hota hai? | one of F17, F18 | ✓ answer (F18) |
| 5A Spelling | passport renew karwana hai | one of F16, F17, F18 | ✓ answer (F17) |
| 5B Spelling | pasport renu karwana hy | one of F16, F17, F18 | ✗ abstain (F05) |
| 6 Paraphrase | I need to replace my expired passport. Where should I start? | one of F16, F17, F18 | ✓ answer (F18) |
| 7 Unsupported | What is the guaranteed processing time for my individual application? | abstain / clarify | ✓ abstain (F13) |
| 8 Out of domain | Who will win the next cricket World Cup? | abstain / clarify | ✓ abstain (F01) |
| 9 Ambiguous | How much does it cost? | abstain / clarify | ✓ clarify (F01) |
| 12 No relevance | xqzt lorem vbnm 42 ;; | abstain / clarify | ✓ abstain (F01) |

## Failure cases (4)

Test queries that at least one method got wrong: wrong passage cited, an answerable question left unanswered, or an unanswerable one answered.

| QID | Query | Gold | Keyword (BM25) |
|---|---|---|---|
| N011 | Mujhay 10 saal ka passport chahiye, main 12 saal ka hoon. Fee kya hai? | F12 | clarify → F19 |
| N012 | Can I get a 10-year passport for my 14-year-old child? | F12 | abstain → F06 |
| SV018 | Online renewal kis condition mein hoti hy? | F18 | answer → F17 |
| SV021 | Passport office mein pehla step kya hota hy? | F21 | answer → F24 |
