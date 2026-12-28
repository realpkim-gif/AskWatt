# EcoPrompt: project status

*Last updated Dec 19, 2026. Read this first when picking the project up on another machine.*

## What we are building

EcoPrompt shortens LLM prompts by deleting sentences that repeat something already in the prompt, and it only
deletes when it can show the deletion is safe. Pipeline:

1. **Cleanup + exact deduplication.** Remove sentences that appear twice word for word (no neural model).
2. **Sentence embeddings (MPNet) + cosine matching.** Find each sentence's closest earlier sentence. This step is
   for speed: it filters out obvious non-duplicates so the expensive check runs only ~7 times per prompt.
3. **Hard vetoes.** Block deletions that change numbers, negation, names, units or constraints.
4. **NLI entailment model.** The actual safety check: does the kept sentence already imply the candidate?
5. **Logistic regression.** Combines cosine, entailment and length into one calibrated risk; delete if p ≤ 0.105.
   It was fitted once, offline, and costs 0.16% of the time.

The goal is safe token (API cost) reduction. Energy saving is a conditional side benefit (see below).

## Main results so far (details in [results/README.md](../results/README.md))

| Question | Answer |
|---|---|
| Are deletions safe? | 98.8% on 572 held-out deletions (lower bound 97.7%). Human labels: 150/151 safe; the one "unsafe" pair differs only in capitalization. 99% could not be certified; ≥ 95% is. |
| Does answer quality hold? | With Claude Opus 5.5: yes on 6 of 7 sets (retention 99.7–103%). Overlapping RAG chunks fell 6.6%, the same as exact deduplication alone. |
| How many tokens / how much money? | Tracks redundancy: ~0.5% on clean prompts, 6% on search results, 29% on overlapping RAG chunks (Claude cost −27.6%). |
| Energy? | Saved only on long, repetitive inputs: overlapping RAG chunks 11% net (E10). 300–3,000-token prompts cost 4–10% more; short prompts ±0.1%. Exact dedup alone never costs energy. E14b's overall figures (26% / 17%, RAG +61%) are inflated by a long-prompt slowdown and are not used (RESULTS §16). Modes (paper and plugin): **Eco** (default, best for the environment) removes exact duplicates from every prompt and runs the full check only on RAG context marked by the caller; **Super** (maximum token and cost savings) runs the full check on every prompt (0.6–3.3% cost saved on ordinary prompts, but total electricity rises 4–10%). |
| Is the logistic model needed? | Not for accuracy or speed. It matches a fixed threshold rule on 97.1% of decisions. Kept for its calibrated risk score. |
| Is cosine needed? | Yes, for speed: without it NLI would need ~13,000 calls per prompt instead of ~7. |

## Latest work (Dec 25): AskWatt paper, side panel and MiniLM

- **Deadline:** December 28, 2026 (confirmed by Patrick on Dec 25).
- **Challenge entry:** `paper/` merges EcoPrompt with our mentor's AskWatt draft (title page + 10 pages).
- **Side panel:** `extension/` is the product, a browser extension beside a real Claude chat, separate for each
  chat. It removes exact copies, suggests reworded repeats (MiniLM + rules, 92% safe on the E04 test pairs, user decides)
  and suggests the lowest effort level that passed shared tests. One button switches Claude's level and another switches it
  back. The user presses Send. Version 0.5.0 deletes at the user's click, has Undo and Done, lists deletions at the bottom
  and always shows Claude's level. Version 0.5.1 always recommends a level: from the shared tests, or else from a simple rule
  (short and easy-looking: medium, otherwise stay). Since 0.5.2 it lowers only from High, Extra or Max, because low and
  medium wrote almost the same number of tokens in the pilot. On 200 new questions written by Claude the rule lowered 49 of
  50 easy and 0 of 50 hard ones. 0.5.3 reads the level on Max (Claude's label has extra words there, so 0.4.0 to 0.5.2 did
  not), asks about the level again at Put in chat, and has a "Start each message at max" switch, off by default. 0.5.4 replaces
  the word rule with MiniLM and 124 example sentences (`extension/panel/effort-examples.json`): on 60 new messages written by
  Claude it lowered 17 of 20 easy ones and 0 of 40 hard or sensitive ones; the word rule lowered 12, 10 and 8 of 20. It keeps
  the level when unsure, for other languages, files and follow-ups, recommends going back up for a harder message, and
  Automatic no longer deletes repeated code, data rows, list steps or text that the user wants counted or compared.
  Tested in Chrome and Edge on a stand-in page. On claude.ai, lowering the effort and the steps
  that fill the message box worked (Dec 25). Patrick confirmed that 0.5.4 works there (Dec 26).
  0.5.5 fixes a start-up error (the panel stopped loading when Claude was already on Extra or Max, in 0.5.4 and earlier) and
  replaces the "Start each message at max" switch with automatic max: after one notice that the user must accept, AskWatt sets
  Claude to max when a chat opens and after each message. Patrick confirmed that 0.5.5 works on claude.ai (Dec 26).
  0.6.0 runs EcoPrompt's full check on every message, at Reduce and at Put in chat: exact copies, word overlap (Jaccard of at
  least 0.3), the rules, MiniLM cosine similarity (at least 0.63), the entailment model and the risk formula (at most 0.105).
  Both models run in the browser with WebAssembly. 573 of 580 suggestions on the E04 test pairs were safe (98.8%, before: 668 of
  725). The user still decides about reworded repeats. Tested on a stand-in page and as a real extension in Edge, and
  Patrick confirmed that 0.6.0 works on claude.ai (Dec 27). RESULTS §18.
  0.7.0 leans toward less effort: low for clearly easy messages, also from Medium, medium for fairly easy ones, otherwise the
  user's level. On 90 new messages written by Claude it lowered 27 of 30 easy ones (23 to low), 4 of 30 hard ones (1 to low)
  and 1 of 30 health, legal or safety ones (to medium). Patrick confirmed that it works on claude.ai (Dec 27). RESULTS §19.
  0.8.0 has a task list of 150 questions tested at all five levels (all 750 answers correct, low wrote 27% of the tokens of max; RESULTS §20),
  uses real numbers for High and Extra, and no longer offers code that was pasted without ``` marks (before, Reduce offered such lines and
  Automatic could delete a few). It lowered 71 of 80 easy, 22 of 80 hard (1 to low) and 1 of 80 sensitive messages.
  Patrick confirmed that 0.8.0 works on claude.ai (Dec 27).
  0.9.0 (published Dec 27) has no special rule for health, legal and safety questions, as Patrick decided on Dec 27. It lowered 75 of 80
  easy, 26 of 80 hard (1 to low) and 58 of 80 health, legal or safety messages (16 to low). Patrick confirmed that 0.9.0 works on claude.ai (Dec 27). RESULTS §19.
  0.9.1 suggests high at most after a hard-task word such as "prove", instead of keeping max or extra. The low and medium counts did not
  change; 19 of 80 hard messages now go from max to high. 0.9.2 does the same when it cannot tell (54 of 80), so it never recommends max. Patrick confirmed that 0.9.1 and 0.9.2 work on claude.ai (Dec 27). 0.9.3 keeps long quotes, "1)" steps and links without www in Automatic mode, and 0.9.4 goes back to max faster after a message (about 1 s instead of 2.5 s on a copy of Claude's menu) and rewords one line. Patrick confirmed that both work there (Dec 27). 0.9.5 makes the button beside that line go to max, not to the earlier level; Patrick confirmed it (Dec 28). 0.9.6 only rewords that line. 0.9.7 adds a bold tip there about "Set Claude to max for me". 0.9.8 adds "Set it myself", which keeps the level the user chose until the message changes, and keeps the recommendation when the user goes lower by hand. 0.9.9 adds a button there that goes back to the recommended level. 0.9.10 only makes the recommended level bold after "Set it myself". 0.9.11 replaces the Undo button there with one that goes back to the recommended level.
- **Download:** `askwatt-panel.zip` on the GitHub releases page, made by `extension/build.py`.
- **Website:** dropped as a product (Dec 25). `extension/panel/` stays because the panel is built from its files.
- **Full check:** the panel only suggests reworded repeats. Deleting them without asking stays in the research code:
  `/askwatt` and `/askwatt-review`.
- **MiniLM (E16):** 60% less checker energy than MPNet. Equally safe at the same λ, but that needs new sentences to
  confirm (RESULTS §17), so MPNet is still the encoder of the Python package. The panel uses MiniLM.

## Earlier work (Dec 18–19): can we drop the NLI transformer?

- **Safety (E14):** without NLI, unsafe held-out deletions rise from 7 to 46 (precision 98.8% → 93.3%).
  The ≥ 95% claim fails.
- **Energy (E14b, fully measured):** removing NLI saves 4.5 J per prompt (95% CI 2.7–6.5), about 2% of total (1.4% against the inflated long-prompt baselines).
- **E14b caveat (found Dec 19):** original prompts over 5,000 tokens ran ~3× slower per token than the same prompts in E10, inflating savings on long prompts. On the 482 prompts where every version is under 5,000 tokens: exact +1.9%, EcoPrompt −9.3%, no-NLI −7.2%. The NLI comparison (compressed vs compressed) is unaffected. Paper now reports E10's 11% for RAG chunks.
- **Verdict:** NLI stays. Exact deduplication alone (what Eco runs on non-RAG prompts) saves the most energy and
  deletes nothing unsafe. The no-NLI variant is kept only as an ablation (`Policy(kind="learned_noent")`).
- **Runtime breakdown (E15):** embeddings 66.5%, NLI 25.4%, cosine 6.8%, cleanup 1.1%, logistic regression 0.16%.
- Paper updated: Figure I (measured energy), Figure R / Table R (runtime), NLI ablation, citation [22]
  (Matryoshka embeddings: shorter embeddings lose meaning).

## Where things are

| Item | Location |
|---|---|
| Method code | `askwatt/` |
| Experiments (run in order) | `experiments/e00`–`e16` |
| Results + caveats | `results/README.md`, `results/*.json`, `results/figures/` |
| Day-by-day log | `docs/LAB_NOTEBOOK.md` |
| Challenge entry, AskWatt (LaTeX + PDF) | `paper/AskWatt.tex`, `.pdf` |
| Claude Code plugin | `plugin/` |

## Setting up on a new laptop

```powershell
git clone https://github.com/realpkim-gif/AskWatt.git
cd AskWatt
git switch -c <your-new-branch>
conda create -n EcoPrompt python=3.12 -y
conda activate EcoPrompt
pip install -r requirements.txt
pip install -e .
python -m pytest -q
```

**Not in git (on purpose); copy these from the old laptop if you need them:**

| Folder | Size | Needed for | Without it |
|---|---|---|---|
| `data_cache/` | ~340 MB | rerunning experiments, scored pairs, Claude results | Rebuild with e00–e03 (hours of GPU time; e02 needs Qwen2.5-3B). Rerunning E12 costs ~$19. |
| `data/private/` | small | human labels (`labels_PK.json`), private Claude Code prompts | Label scoring (E11) cannot be redone |
| API credential | — | E12 only | `ant auth login` or set `ANTHROPIC_API_KEY` yourself. Never commit a key. |

Using the plugin or `askwatt compress FILE` needs none of the above: the frozen models ship in
`askwatt/assets/` and `results/models/`.

Building the paper PDF needs a LaTeX engine (we used `tectonic`): run it from `paper/`.

## Next steps

1. A green method for ordinary prompts (smaller encoder, batched server-side processing), re-tested for safety and net energy. Detect RAG context automatically so Eco mode does not rely on the caller's `is_rag` flag.
2. Confirm MiniLM at λ = 0.105 on new sentences, then switch the full check to it (RESULTS §17).
3. Scope-aware negation veto.
4. Measure energy with larger answering models (Qwen2.5-7B locally, then a 70B model on a data-center GPU) to test whether the break-even falls as model size grows, as per-token energy predicts.
5. More human annotators.
6. AskWatt title page: team leader and video link.
