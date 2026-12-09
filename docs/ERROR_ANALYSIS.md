# Error analysis

Based on the evaluation run of 2026-12-09 (`npm run eval`, `Xenova/multilingual-e5-small` q8, Node 24). Full tables are in [EVALUATION.md](EVALUATION.md). If you re-run the evaluation, check that the numbers quoted here still match.

## Summary

| Method | Recall@5 | MRR@5 | Citation support | Abstention accuracy (strict) | Handled correctly* |
|---|---|---|---|---|---|
| Keyword (BM25) | 100% | 0.94 | 94.1% (32/34) | 91.7% | 56/60 (93.3%) |
| Semantic (e5-small) | 92.3% | 0.754 | 95.7% (22/23) | 73.3% | 56/60 (93.3%) |
| Hybrid (RRF) | 97.4% | 0.891 | 96.0% (24/25) | 76.7% | 58/60 (96.7%) |

\* *Handled correctly* = a correct cited answer, a "choose one" suggestion that includes the correct passage, or holding back on an unanswerable question. The strict abstention accuracy counts every suggestion as a miss; this column does not. Both are reported because they answer different questions: the strict score measures how often the system commits to an answer, and the second measures how often the user ends up at the right evidence.

No method answered an unanswerable test question (0 of 21 for all three). All 21 unanswerable cases were held back, clarified or declined.

## 1. Why keyword retrieval beats semantic retrieval on this test set

Keyword search has the best Recall@1 (89.7% vs 64.1% for semantic) and MRR@5 (0.94 vs 0.754). Two things explain most of the gap.

- **The keyword index contains the training questions.** Each passage's keyword text includes its 90 `train_dev` questions (English, Urdu and Roman Urdu). The semantic index embeds only the official passage text. Without that expansion, keyword Recall@1 drops from 89.7% to 71.8% (normalization ablation).
- **The test set favours this setup.** 30 of the 39 answerable test questions (SV001–SV030) are Roman Urdu spelling variants of training questions. Spelling variants of a question that is already in the index are exactly what keyword search with expansion handles best. So this result shouldn't be read as "keyword search is better in general". On the reference scenarios with new wording, keyword search held back on the Urdu renewal question (case 1) and on "pasport renu karwana hy" (case 5B), while semantic and hybrid offered the right renewal passages.

Semantic search is also weaker on Roman Urdu. In the cross-script check it reaches Recall@5 of 96.7% in English and Urdu script but 86.7% in Roman Urdu, and puts the same passage first in all three scripts for only 56.7% of intents (keyword and hybrid: 70%). multilingual-e5-small saw little Roman Urdu in training, and nothing in this project adapts it.

## 2. What the "choose one" check gained and cost

When a match only just clears the confidence threshold and keyword and semantic search put different passages first, the app shows the top three passages to choose from instead of answering.

- **Gain: far fewer wrong citations.** Citation support rose from 84.2% to 96.0% for hybrid and from 66.7% to 95.7% for semantic. Keyword stayed about the same (94.6% → 94.1%) because it rarely triggers the check.
- **No suggestion missed the right passage.** On answerable questions, every suggestion included the correct passage: 3 of 3 for keyword, 13 of 13 for semantic and 13 of 13 for hybrid.
- **Cost: fewer direct answers.** Hybrid now answers 25 of the 39 answerable questions directly, where it used to answer more. That's why strict abstention accuracy fell from 98.3% to 76.7%.
- **Caveat about calibration.** On the training split, every method's margin settled at the largest value the search allowed (0.06 for semantic and hybrid, the full threshold for keyword). In practice, the check fires whenever keyword and semantic search disagree near the threshold. This follows from the utility weights (wrong citation −1, right passage among choices +0.5), which make asking cheap. A lower reward for suggestions would give more direct answers and more wrong citations.

## 3. The remaining failures

With the "handled correctly" measure, hybrid misses 2 of 60 test questions.

**SV021: "Passport office mein pehla step kya hota hy?"** (What is the first step at the passport office?) The correct passage is F21 (photo capture and token issuance). All three methods answer with F24 (you may apply at any passport office). F21's text, "Capturing of Photograph + Token Issuance with QR Code", contains neither "office" nor "step", while F24 contains "passport office" twice. Nothing in the knowledge base says F21 is the *first* step, so neither method can connect "pehla step" to it. This is a gap in the passage text, not just a ranking error.

**N011: "Mujhay 10 saal ka passport chahiye, main 12 saal ka hoon. Fee kya hai?"** The expected behaviour is a partial answer: children under 15 get 5-year passports only, and the fee isn't in the knowledge base. All methods asked for clarification instead. The fee rule allows a partial answer only when the top passage is *not* about fees, but "fee" pulled retrieval towards the fee passages (F19, F28). The rule should look past fee passages for the non-fee part of the question.

Other errors, by method:

- **Keyword, SV018** ("Online renewal kis condition mein hoti hy?"): cited F17 (online renewal is available) instead of F18 (who can use online renewal). The two passages share most of their keywords; "condition" is the only distinguishing word and appears in neither.
- **Keyword, N012** ("Can I get a 10-year passport for my 14-year-old child?"): held back because the top passage was F06 (children under 10), below the threshold. The English question shares few exact words with F12's text ("under 15", "05 years validity").
- **Semantic, SV011 and SV026**: held back on both. For SV026 it even ranked the correct passage first, but the similarity score fell below its threshold (0.829, higher than hybrid's 0.81). Short Roman Urdu questions tend to get lower similarity scores.

## 4. Normalization findings

- **Spelling keys alone hurt slightly.** Without training-question expansion, adding the consonant-skeleton spelling keys *lowered* keyword Recall@5 from 94.9% to 89.7%. Very short keys collide (for example *chahiye* → `ch`, *zaroori* → `zr`) and add noise.
- **Combined with expansion, they help.** With expansion, spelling keys raise Recall@1 from 87.2% to 89.7% and MRR@5 from 0.92 to 0.94, because each test spelling variant can now match the training question it varies.
- A minimum key length, or keys only for longer words, would probably remove most collisions. This hasn't been tested.

## 5. Limits of this evaluation

- **Small groups for some scripts.** Only 3 answerable test questions are in English and 1 in Urdu script; 35 are Roman Urdu. Per-script test numbers for English and Urdu are anecdotal. The cross-script table, which uses all 30 training intents in every script, is the better guide.
- **The request rules aren't fully blind to the negative test cases.** They were written for categories (personal status, fees, prompt injection, …), but several N-series test questions are typical examples of those categories. The perfect 21/21 on unanswerable questions is partly in-sample for the rules layer.
- **Citation support is automatic.** A cited answer counts as supported when the cited passage is the gold passage. Since answers are curated summaries of their passage, this is a fair proxy, but no human checked each answer.
- **The conflicting-evidence case can't really be tested.** The knowledge base has one passage per topic, so it never contains two disagreeing sources. The app recognizes such questions and refuses to pick a side, but it can't show both sources.
- **Latency was measured in Node, not in the browser.** Measured retrieval takes about 11 ms (p50). In the browser, the first visit also waits for the roughly 120 MB model download, and query embedding speed depends on the device.
