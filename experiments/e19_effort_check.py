"""E19 - What effort level does the panel recommend for easy, hard and sensitive messages, when Claude is on max?

Runs the panel's own code (extension/panel/app.js, match.js, tasks.js) on experiments/effort_messages.json in a real browser.
Run after extension/panel/make_model.py: python experiments/e19_effort_check.py
Writes results/e19_effort_check.json with every answer.
"""
import json
from collections import Counter
from pathlib import Path

from panel_browser import WEB, browse

SETS, KINDS = ("tuning", "test", "blind"), ("easy", "hard", "sensitive", "other")
ROOT = Path(__file__).resolve().parent.parent
app = (WEB / "app.js").read_text(encoding="utf8")
part = app[app.index("const NEED = 29"):app.index("function hint()")]          # everything that decides about the level
PAGE = """<!DOCTYPE html><meta charset=utf8><script src=/tasks.js></script><script>
const LINK = {chat: "new", level: "max"}, S = {mode: "choose", effort: "max", tests: [], top: true};
""" + part + """
(async () => { const out = [];
  for (const m of await (await fetch("/data")).json()) { const a = await advice(m.text, "max"); out.push({...m, level: goal(a, "max"), why: a && Object.keys(a)[0]}); }
  return out;
})().catch(e => ({error: e.stack})).then(x => fetch("/post", {method: "POST", body: JSON.stringify(x)}));
</script>"""

messages = json.loads((ROOT / "experiments" / "effort_messages.json").read_text(encoding="utf8"))
got = browse(PAGE, [{"set": s, "kind": k, "text": t} for s in SETS for k in KINDS for t in messages[s].get(k, [])])
count = {s: {k: Counter(x["level"] for x in got if (x["set"], x["kind"]) == (s, k)) for k in KINDS if k in messages[s]} for s in SETS}
(ROOT / "results" / "e19_effort_check.json").write_text(json.dumps({"count": count, "messages": got}, indent=1, ensure_ascii=False), encoding="utf-8")
for s, c in count.items():
    print(s, {k: dict(v) for k, v in c.items()})
print(*[f"{x['set']:6} {x['kind']:9} {x['level']:6} {x['why']}  {x['text']}" for x in got if (x["level"] != "low" if x["kind"] in ("easy", "other") else x["level"] != "max")], sep="\n")
