"""E17 - Is a lower effort level enough? 150 questions (5 types x 30), each asked once to Claude Opus 5.5 at five effort levels.

    python experiments/e17_effort_levels.py ask      # asks Claude through Claude Code; a stopped run continues where it was
    python experiments/e17_effort_levels.py sheet    # Grammar and Translate answers in random order, without the level, for grading
    python experiments/e17_effort_levels.py score    # results/e17_effort_levels.json and extension/panel/tasks.js (then run extension/panel/make_model.py)

Questions and keys: experiments/effort_level_questions.json, made before any answers. The last 10 of each type are harder.
No tools, a one-line system prompt. Percent, Convert and Sort are graded with computed keys. Grammar and Translate were graded by Claude
(Opus 5.6) from the sheet: experiments/effort_level_grades.json lists the answers it marked wrong. "extra" is what Claude Code calls xhigh.
"""
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HERE, CACHE = ROOT / "experiments", ROOT / "data_cache" / "derived" / "askwatt"
MODEL, SEED, WORKERS = "claude-opus-5-5", 17, 6
LEVELS = {"low": "low", "medium": "medium", "high": "high", "extra": "xhigh", "max": "max"}
KEYED = ("Percent", "Convert", "Sort")


class Limit(Exception):
    pass


def ask(prompt, effort, cached=False, tag="", system="You are a helpful assistant."):
    """One answer: {text, read, wrote}. read counts every input token, cached or not."""
    key = hashlib.sha256(json.dumps([MODEL, effort, system, prompt, tag]).encode()).hexdigest()[:24]
    f = CACHE / "answers" / f"{key}.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf8"))
    if cached:
        return None
    cwd = Path(tempfile.gettempdir()) / "askwatt-empty"
    cwd.mkdir(exist_ok=True)
    r = subprocess.run([os.environ.get("CLAUDE_CODE_EXECPATH") or shutil.which("claude"), "-p", "--model", MODEL, "--effort", effort, "--system-prompt", system, "--tools", "",
                        "--output-format", "json", "--no-session-persistence", "--setting-sources", "", "--strict-mcp-config"],
                       input=prompt, capture_output=True, encoding="utf8", cwd=cwd, timeout=600, env=os.environ)
    try:
        d = json.loads(r.stdout)
    except ValueError:
        raise Limit((r.stdout + r.stderr)[:300]) from None
    if d.get("is_error") or not d["usage"]["output_tokens"]:
        raise Limit(str(d.get("result"))[:300])
    u = d["usage"]
    a = {"text": d["result"], "wrote": u["output_tokens"], "models": sorted(d.get("modelUsage", {})),
         "read": u["input_tokens"] + u.get("cache_creation_input_tokens", 0) + u.get("cache_read_input_tokens", 0)}
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(a, ensure_ascii=False), encoding="utf8")
    return a


def right_by_key(q, text):
    t = re.sub(r"[*_`$\\]|\{,\}", "", text)
    if q["type"] == "Sort":
        found = [w for w in re.findall(r"[A-Za-z]+", t) if w in q["key"]]
        n = len(q["key"])
        return found[:n] == q["key"] or found[-n:] == q["key"]
    nums = [float(x.replace(",", "")) for x in re.findall(r"(?<![\w.])[-−]?\d[\d,]*(?:\.\d+)?", t.replace("−", "-"))]
    k = q["key"][0]
    return any(abs(x - k) <= max(0.012 * abs(k) if q["type"] == "Convert" else 0.006, 1e-9) for x in nums)


def ask_all():
    jobs, stop = [(q["question"], e) for q in QUESTIONS for e in LEVELS.values()], []

    def one(j):
        if not stop:
            try:
                ask(*j)
            except (Limit, subprocess.TimeoutExpired) as e:
                stop.append(str(e))
    with ThreadPoolExecutor(WORKERS) as ex:
        list(ex.map(one, jobs))
    print("answers:", {k: sum(ask(q["question"], e, True) is not None for q in QUESTIONS) for k, e in LEVELS.items()}, "stopped: " + stop[0] if stop else "")


def sheet():
    """The same answer at several levels is listed once."""
    rows = sorted({(q["id"], a["text"]) for q in QUESTIONS if q["type"] not in KEYED for e in LEVELS.values() if (a := ask(q["question"], e, True))})
    random.Random(SEED).shuffle(rows)
    byq = {q["id"]: q for q in QUESTIONS}
    return [{"n": n, "id": i, "question": byq[i]["question"], "key": byq[i]["key"], "answer": t} for n, (i, t) in enumerate(rows)]


def score():
    bad = {(x["id"], x["answer"]) for x in json.loads((HERE / "effort_level_grades.json").read_text(encoding="utf8"))["wrong"]}
    out = {"model": MODEL, "questions": len(QUESTIONS), "total": {}, "types": {}, "wrong": [], "tasks": []}
    for q in QUESTIONS:
        t = {"type": q["type"], "hard": q["hard"], "task": q["question"], "levels": {}}
        for k, e in LEVELS.items():
            a = ask(q["question"], e, True)
            if a is None:
                continue
            assert a["models"] == [MODEL], a["models"]
            ok = right_by_key(q, a["text"]) if q["type"] in KEYED else (q["id"], a["text"]) not in bad
            t["levels"][k] = {"right": int(ok), "tokens": a["wrote"]}
            for d in (out["total"], out["types"].setdefault(q["type"], {})):
                r = d.setdefault(k, {"n": 0, "right": 0, "tokens": 0})
                r["n"] += 1
                r["right"] += ok
                r["tokens"] += a["wrote"]
            if not ok:
                out["wrong"].append({"id": q["id"], "level": k, "question": q["question"], "answer": a["text"]})
        out["tasks"].append(t)
    (ROOT / "results" / "e17_effort_levels.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf8")
    rows = ",\n".join("  " + json.dumps([t["type"], t["task"], [r["tokens"] * (1 if r["right"] else -1) for r in t["levels"].values()]], ensure_ascii=False) for t in out["tasks"])
    (ROOT / "extension/panel" / "tasks.js").write_text(TASKS % (len(QUESTIONS), rows), encoding="utf8", newline="\n")
    for name, d in [("all", out["total"]), *out["types"].items()]:
        print(f"{name:10}", *[f"{k} {r['right']}/{r['n']} {r['tokens'] / r['n']:.0f}  " for k, r in d.items()])
    for w in out["wrong"]:
        print(w["id"], w["level"], w["question"], "->", w["answer"][:150].replace("\n", " "))


TASKS = """// The shared task list. "tests" counts different questions, "right" the correct answers, "tokens" what Claude wrote.
// Made by experiments/e17_effort_levels.py: %d questions from Section 3.5 of the paper (Claude Opus 5.5, one answer at each level).
// Each row: type, question, tokens at low, medium, high, extra and max. A negative number is a wrong answer.
const AskWattTasks = [
%s
].map(([type, task, tokens]) => ({ type, task, model: "Claude Opus 5.5",
  levels: Object.fromEntries(["low", "medium", "high", "extra", "max"].map((l, i) => [l, { tests: 1, right: +(tokens[i] > 0), tokens: Math.abs(tokens[i]) }])) }));
"""
QUESTIONS = json.loads((HERE / "effort_level_questions.json").read_text(encoding="utf8"))
if __name__ == "__main__":
    what = sys.argv[1]
    if what == "ask":
        ask_all()
    elif what == "sheet":
        (CACHE / "sheet.json").write_text(json.dumps(sheet(), indent=1, ensure_ascii=False), encoding="utf8")
    else:
        score()
