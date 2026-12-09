# Evaluation results

Generated 2026-12-09T05:33:32.883Z with `npm run eval` (v24.15.0, Xenova/multilingual-e5-small (q8)).

Test split: 60 queries (39 answerable, 21 unanswerable). Thresholds: Calibrated on 90 train_dev questions and 12 dev negatives (balanced accuracy).

## Headline metrics (held-out test split)

| Method | Recall@1 | Recall@5 | MRR@5 | Citation support | Abstention accuracy | Latency p50 / p95 |
|---|---|---|---|---|---|---|
| Keyword (BM25) | 89.7% | 100% | 0.94 | 94.6% (35/37) | 96.7% | 6.1 / 9.3 ms |
| Semantic (e5-small) | 64.1% | 92.3% | 0.754 | 66.7% (24/36) | 95% | 5.9 / 11.2 ms |
| Hybrid (RRF) | 82.1% | 97.4% | 0.891 | 84.2% (32/38) | 98.3% | 6.1 / 9.2 ms |

## Abstention

| Method | Answered, answerable | Abstained, answerable | Abstained, unanswerable | Answered, unanswerable | Threshold |
|---|---|---|---|---|---|
| Keyword (BM25) | 37 | 2 | 21 | 0 | 6.268 |
| Semantic (e5-small) | 36 | 3 | 21 | 0 | 0.829 |
| Hybrid (RRF) | 38 | 1 | 21 | 0 | 0.81 |

## Cross-script consistency (train_dev triples, index without expansion)

| Method | Same top-1 in EN / UR / Roman | Correct in all three | R@5 EN | R@5 UR | R@5 Roman |
|---|---|---|---|---|---|
| Keyword (BM25) | 70% | 70% | 93.3% | 96.7% | 96.7% |
| Semantic (e5-small) | 56.7% | 56.7% | 96.7% | 96.7% | 86.7% |
| Hybrid (RRF) | 70% | 70% | 96.7% | 100% | 86.7% |

## Normalization ablation (BM25, answerable test queries)

| Variant | Recall@1 | Recall@5 | MRR@5 |
|---|---|---|---|
| BM25, no spelling keys, no expansion | 71.8% | 94.9% | 0.791 |
| BM25, spelling keys, no expansion | 71.8% | 89.7% | 0.788 |
| BM25, no spelling keys, train_dev expansion | 87.2% | 100% | 0.92 |
| BM25, spelling keys, train_dev expansion (used in app) | 89.7% | 100% | 0.94 |

## Reference scenarios

| Case | Query | Expected | Keyword (BM25) | Semantic (e5-small) | Hybrid (RRF) |
|---|---|---|---|---|---|
| 1 Urdu script | پاسپورٹ کی تجدید کے لیے کون سی دستاویزات درکار ہیں؟ | one of F16, F17, F18, F02 | ✗ abstain (F17) | ✓ answer (F02) | ✓ answer (F02) |
| 2 Roman Urdu | Passport renew karwanay ke liye kya documents chahiye? | one of F16, F17, F18, F02 | ✗ answer (F29) | ✓ answer (F18) | ✓ answer (F02) |
| 3 English | Which documents are required to renew a passport? | one of F16, F17, F18, F02 | ✓ answer (F02) | ✓ answer (F17) | ✓ answer (F17) |
| 4 Code-mixed | Passport renewal ke liye online apply karna hota hai ya office jana hota hai? | one of F17, F18 | ✓ answer (F18) | ✓ answer (F18) | ✓ answer (F18) |
| 5A Spelling | passport renew karwana hai | one of F16, F17, F18 | ✓ answer (F17) | ✓ answer (F18) | ✓ answer (F17) |
| 5B Spelling | pasport renu karwana hy | one of F16, F17, F18 | ✗ abstain (F05) | ✓ answer (F18) | ✗ answer (F28) |
| 6 Paraphrase | I need to replace my expired passport. Where should I start? | one of F16, F17, F18 | ✓ answer (F18) | ✗ answer (F05) | ✗ answer (F05) |
| 7 Unsupported | What is the guaranteed processing time for my individual application? | abstain / clarify | ✓ abstain (F13) | ✓ abstain (F13) | ✓ abstain (F13) |
| 8 Out of domain | Who will win the next cricket World Cup? | abstain / clarify | ✓ abstain (F01) | ✓ abstain (F18) | ✓ abstain (F04) |
| 9 Ambiguous | How much does it cost? | abstain / clarify | ✓ clarify (F01) | ✓ clarify (F19) | ✓ clarify (F06) |
| 12 No relevance | xqzt lorem vbnm 42 ;; | abstain / clarify | ✓ abstain (F01) | ✓ abstain (F23) | ✓ abstain (F02) |

## Failure cases (17)

Test queries that at least one method got wrong: wrong passage cited, an answerable question left unanswered, or an unanswerable one answered.

| QID | Query | Gold | Keyword (BM25) | Semantic (e5-small) | Hybrid (RRF) |
|---|---|---|---|---|---|
| N011 | Mujhay 10 saal ka passport chahiye, main 12 saal ka hoon. Fee kya hai? | F12 | clarify → F19 | clarify → F28 | clarify → F19 |
| N012 | Can I get a 10-year passport for my 14-year-old child? | F12 | abstain → F06 | answer → F12 | answer → F12 |
| N018 | Passport gum hai lekin number yaad nahi. Ab kya karoon? | F05 | answer → F05 | answer → F24 | answer → F28 |
| N023 | Kya 2 working days ka matlab passport ghar bhi 2 din mein aa jaye ga? | F15 | answer → F15 | answer → F18 | answer → F15 |
| N025 | Kya main apnay bachay ko apnay passport par add karwa sakta hoon? | F30 | answer → F30 | answer → F08 | answer → F30 |
| SV001 | Pakistani pasport kon le sakta hy? | F01 | answer → F01 | answer → F24 | answer → F01 |
| SV006 | 10 saal se chotay bache ka pasport document? | F06 | answer → F06 | answer → F28 | answer → F06 |
| SV011 | MRP 5 ya 10 saal ka hota hy? | F11 | answer → F11 | abstain → F14 | answer → F11 |
| SV013 | Normal pasport kitne working days leta hy? | F13 | answer → F13 | answer → F18 | answer → F13 |
| SV015 | Fast trak passport kitne din mein banta hy? | F15 | answer → F15 | answer → F27 | answer → F27 |
| SV016 | Expiry se pehle passport renew ho skta hy? | F16 | answer → F16 | answer → F18 | answer → F16 |
| SV018 | Online renewal kis condition mein hoti hy? | F18 | answer → F17 | answer → F18 | answer → F17 |
| SV020 | Passport online fee wapis mil skti hy? | F20 | answer → F20 | answer → F19 | answer → F19 |
| SV021 | Passport office mein pehla step kya hota hy? | F21 | answer → F24 | answer → F24 | answer → F24 |
| SV023 | Passport office mein interview hota hy? | F23 | answer → F23 | answer → F24 | answer → F24 |
| SV026 | E-passport mein first last name zarori hain? | F26 | answer → F26 | abstain → F26 | answer → F26 |
| SV030 | Bachay ka naam apne passport mein add ho sakta hy? | F30 | answer → F30 | answer → F18 | answer → F30 |
