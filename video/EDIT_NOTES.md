# Notes for editing the video

## Cut one part of Edward's Scene 7 (Effort classification, 3:04-3:35)

AskWatt no longer has a special rule for health, legal and safety questions (removed December 27, 2026, version 0.9.0).
Edward's recording describes the old version, so this part is no longer true.

**Cut from the audio:**

> For unfamiliar prompts, a nearest-neighbor classifier compares each sentence with 124 labeled examples. On 60 test
> messages, our keyword rule wrongly lowered 18 hard or sensitive ones. The classifier lowered none, and still caught 17 of
> 20 easy ones.

**Keep:** everything before it, ending with "... 29 straight correct answers before we trust a level."

**Leave these off the screen too:**

- `extension/panel/match.js` beside `effort-examples.json` with "easy / hard / sensitive"
- "I smell gas in my apartment."
- "18 of 40 -> 0 of 40", "17 of 20" and "60 test messages written by Claude"

The cut saves about 15 seconds. Edward does not need to record again.

## Scene 8 (Patrick)

Do not use the small label "Newer test, 240 messages: lowered 71 of 80 easy, 22 of 80 hard, 1 of 80 sensitive". Those are the
numbers of 0.8.0. For the new version: 75 of 80 easy and 26 of 80 hard messages (RESULTS.md, Section 19).

## Smaller things

- Scene 3: leave out the label "The side panel runs gate 1 and lets the user decide." The panel now runs the full check.
- Scene 7: show only the totals (Low 291, Medium 294, Max 595), not the chart in the paper, which shows the newer 750 answers.
