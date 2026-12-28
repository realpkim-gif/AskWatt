"""E18 - The side panel's own full check (extension/panel/rules.js and match.js), run in a real browser (headless Edge or Chrome).

  safety : AskWattVerify on the 1,773 E04 test pairs
  energy : the time it takes and the text it removes on the 340 E09 prompts, at 15 W for the computer and 0.8 J per token read

Run after extension/panel/make_model.py: python experiments/e18_panel_check.py     (about 7 minutes)
Writes results/e18_panel_check.json. The browser runs three workers at a time for safety and two for energy.
"""
import json
from pathlib import Path

import pandas as pd
import tiktoken
from scipy.stats import beta

from panel_browser import browse

ROOT = Path(__file__).resolve().parent.parent
DERIVED = ROOT / "data_cache" / "derived"
PAGE = """<!DOCTYPE html><meta charset=utf8><script src=/rules.js></script><script src=/repeats.js></script><script>
const post = x => fetch("/post", {method: "POST", body: JSON.stringify(x)});
const mk = () => { const w = new Worker("/match.js"), q = new Map(); let n = 0; w.onmessage = ({data: d}) => q.get(d.id)(d);
  return m => new Promise((r, no) => { q.set(++n, d => d.error ? no(Error(d.error)) : r(d)); w.postMessage({id: n, ...m}); }); };
const pool = (n, jobs, f) => Promise.all(Array.from({length: n}, async () => { const ask = mk(); for (let j; j = jobs.pop();) await f(j, ask); }));
(async () => {
  const {pairs, prompts} = await (await fetch("/data")).json(), safety = [], energy = [];
  await pool(3, pairs, async (p, ask) => safety.push({id: p.id, suggested: (await AskWattVerify([p.ref, p.cand], ask)).length}));
  await pool(2, prompts, async (p, ask) => {
    const u = AskWattRepeats.unique(p.text); let seconds = 0;
    const v = await AskWattVerify(u.map(x => x.text), async m => { const d = await ask(m); seconds += d.seconds; return d; });
    const size = l => l.reduce((s, f) => s + f.end - f.start, 0);
    energy.push({id: p.id, exact: size(AskWattRepeats.find(p.text, true)), reworded: size(v.map(x => u[x.later])), seconds});
  });
  return {safety, energy};
})().then(post, e => post({error: e.stack}));
</script>"""

pairs = pd.read_csv(DERIVED / "pairs_features.csv").set_index("pair_id").loc[pd.read_csv(DERIVED / "test_pairs_scored.csv").pair_id]
prompts = pd.read_csv(DERIVED / "redundant" / "prompts.csv").set_index("id")
r = browse(PAGE, {"pairs": [{"id": i, "ref": x.ref, "cand": x.cand} for i, x in pairs.iterrows()],
            "prompts": [{"id": i, "text": x.context} for i, x in prompts.iterrows()]})

out = {"safety": {}, "energy": {}}
hit = pairs.loc[[x["id"] for x in r["safety"] if x["suggested"]]]
for name, d in (("all", hit), ("synthetic", hit[hit.kind == "synthetic"]), ("natural", hit[hit.kind == "natural"])):
    n, safe = len(d), int((d.label == 0).sum())
    out["safety"][name] = {"suggested": n, "safe": safe, "precision": safe / n, "lower95": beta.ppf(0.05, safe, n - safe + 1)}
enc = tiktoken.get_encoding("cl100k_base")
e = pd.DataFrame(r["energy"]).set_index("id").join(prompts[["source", "context"]])
for source, d in e.groupby("source"):
    chars = d.context.str.len().sum() / sum(len(enc.encode(t, disallowed_special=())) for t in d.context)
    tokens, joules = (d.exact + d.reworded).mean() / chars, 15 * d.seconds.mean()
    out["energy"][source] = {"prompts": len(d), "tokens_removed": tokens, "of_them_reworded": d.reworded.mean() / chars, "seconds": d.seconds.mean(),
                             "saved_J": 0.8 * tokens, "check_J": joules, "net_J": 0.8 * tokens - joules, "break_even_tokens": joules / 0.8}
(ROOT / "results" / "e18_panel_check.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print(json.dumps(out, indent=2))
