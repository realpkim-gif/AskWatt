"""Build the AskWatt side panel, and the zip that people download, from the shared page files in askwatt-web.

Run from the repository root after askwatt-web/make_model.py: python askwatt-extension/build.py
Load askwatt-extension/build in the browser to try it (see README.md). askwatt-panel.zip holds the same files.
"""
import re
import shutil
import zipfile
from pathlib import Path

HERE = Path(__file__).parent
WEB, OUT = HERE.parent / "askwatt-web", HERE / "build"
OUT.mkdir(exist_ok=True)
for f in OUT.iterdir():                              # nothing old may end up in the zip
    f.unlink()
for f in ("style.css", "app.js", "import.js", "repeats.js", "rules.js", "tasks.js", "match.js", "minilm-words.bin", "minilm-layers.bin", "minilm-examples.bin", "nli-words.bin", "nli-layers.bin", "effort-examples.json"):
    shutil.copy(WEB / f, OUT)
for f in ("manifest.json", "background.js", "content.js", "link.js", "panel.css", "icon16.png", "icon48.png", "icon128.png", "THIRD-PARTY.txt"):
    shutil.copy(HERE / f, OUT)
shutil.copy(HERE.parent / "LICENSE", OUT / "LICENSE.txt")

html = (WEB / "index.html").read_text(encoding="utf8")


def swap(old, new, regex=False):
    global html
    n = len(re.findall(old, html, re.S)) if regex else html.count(old)
    if n != 1:
        raise SystemExit(f"index.html changed: found {n} of {old!r}")
    html = re.sub(old, lambda m: new, html, flags=re.S) if regex else html.replace(old, new)


swap(r'<meta name="claude:search".*?>\n', "", True)
swap(r'<link rel="stylesheet" href="https://fonts[^>]*>\n', "", True)        # the panel loads nothing from the internet
swap("</header>", """</header>
<section id="first" aria-label="Automatic max effort" hidden><b>AskWatt can set Claude to max effort by itself</b>
<p>It does this when you open a chat and after each message you send, so every question starts at the top. Then it recommends less when less may be enough, and one button lowers it.</p>
<p><b>Warning:</b> Max can use 4 times or more of your Claude usage, and more electricity, unless you lower it. You see this message only once. You can turn it off below at any time.</p>
<div><button id="maxYes" class="yes">OK, set it for me</button><button id="maxNo">No thanks</button></div></section>""")
html = re.sub(r'<script defer src="https://[^>]*></script>\n', "", html)
swap("<claude-share></claude-share>", "")
swap("<title>AskWatt chat</title>", "<title>AskWatt</title>")
swap('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n<link rel="stylesheet" href="panel.css">')
swap("<header>\n", '<header>\n    <strong>AskWatt</strong>\n')
swap('<button id="reduce">Reduce</button>', '<button id="reduce">Reduce</button>\n        <button id="take" hidden title="Move the text in Claude\'s message box here">Get my text</button>')
swap('placeholder="Message Claude, or paste long text to reduce"', 'placeholder="Write or paste your message here"')
swap('<svg><use href="#i-up"/></svg></button>\n', "Put in chat</button>\n")
swap("<span>You, this week</span>", "<span>This chat, this week</span>")
swap('    <button id="saved" hidden title="See what was deleted"></button>\n', "")
swap("<span>This answer</span>", "<span>Last message</span>")
swap('<div class="sum"><span>500', '<div class="sum only-site"><span>500')
swap(" If you press Try harder, the first answer counts against you.", "")
swap(r'  <button id="openTasks">.*?</button>\n', "", True)
swap('    <section id="cuts" aria-label="What was deleted" hidden></section>\n', "")          # in the panel it opens at the bottom
swap("</aside>", '</aside>\n<button id="saved" title="See the last five deletions in this chat">Deleted text</button>\n<section id="cuts" aria-label="What was deleted" hidden></section>\n<button id="openTasks" class="only-site"></button>\n'
     '<div id="offline" role="status" hidden><b>No Claude chat here</b>Open or reload a chat on claude.ai in this tab.</div>')
swap('<aside id="save"', '''<div id="topBox" hidden><label><input type="checkbox" id="top" aria-describedby="topNote"> <b>Set Claude to max for me</b></label>
<p id="topNote">AskWatt sets Claude to max when you open a chat and after each message you send. Then it recommends less when less may be enough. Savings from effort are not counted while this is on.</p></div>
<details id="steps"><summary>How to use AskWatt</summary><ol>
  <li>Write or paste your message here. If it is already in Claude's box, press <b>Get my text</b>.</li>
  <li>Press <b>Reduce</b>, then click a repeat and choose <b>Delete it</b>. <b>Undo</b> puts it back, and <b>Done</b> closes the suggestions without sending anything.</li>
  <li>AskWatt shows Claude's effort level. When less may be enough, one button lowers it. It checks once more when you press <b>Put in chat</b>.</li>
  <li>Press <b>Put in chat</b>, then press Claude's own Send. If you agreed to automatic max, AskWatt then sets Claude back to max for your next message.</li></ol></details>

<aside id="save"''')
swap('<script src="app.js"></script>', '<script src="link.js"></script>')
if "https://" in html:
    raise SystemExit("panel.html still loads something from the internet")
(OUT / "panel.html").write_text(html, encoding="utf8", newline="\n")
with zipfile.ZipFile(HERE / "askwatt-panel.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(OUT.iterdir()):
        z.write(f, f.name)
