// The part of AskWatt inside claude.ai: a button by the message box, and the link between that box and the panel.
// It reads the message box and checks whether your message was sent. It never presses Send and never copies answers.
// It changes Claude's effort level when you press a button in the panel, and sets it back to max by itself only if you agreed to that.
(() => {
  const norm = s => s.replace(/\s+/g, " ").trim(), wait = ms => new Promise(r => setTimeout(r, ms));
  const chatId = () => location.pathname.match(/\/(?:chat|code)\/([\w-]+)/)?.[1] || "new";
  const mine = () => [...document.querySelectorAll('[data-testid="user-message"]')];
  const findBox = () => document.querySelector('[data-testid="chat-input"][contenteditable="true"], div.ProseMirror[contenteditable="true"]');
  let level = "";                           // Claude's effort level, as the panel last heard it
  let box = null, port = null, id = chatId(), had = null;
  let put = null;                           // {text, chat, count, attached, until}: text from the panel that is not sent yet

  // ---------- the button ----------
  const host = document.createElement("div"), root = host.attachShadow({ mode: "open" }), css = new CSSStyleSheet();
  host.id = "askwatt";
  css.replaceSync(`:host { position: fixed; z-index: 2147483000; display: none; }
    button { font: 600 13px/1.4 system-ui, sans-serif; cursor: pointer; padding: 4px 13px; border-radius: 99px; border: 1px solid #1f6470;
      background: #1f6470; color: #fff; } button:hover { filter: brightness(1.12); }
    button:focus-visible { outline: 2px solid #7cc4cf; outline-offset: 2px; }`);
  root.adoptedStyleSheets = [css];
  const button = document.createElement("button");
  button.textContent = "AskWatt";
  button.title = "Open AskWatt beside this chat";
  button.onclick = () => {
    try { chrome.runtime.sendMessage("open"); }
    catch { button.textContent = "Reload this page to use AskWatt"; }   // the extension was updated since the page loaded
  };
  root.append(button);
  document.documentElement.append(host);

  function place() {
    if (!box?.isConnected) { host.style.display = "none"; return; }
    const r = (box.closest("fieldset, form") || box).getBoundingClientRect();
    host.style.display = "block";
    host.style.top = `${Math.max(8, r.top - 36)}px`;
    host.style.right = `${Math.max(8, innerWidth - r.right)}px`;
  }

  // ---------- the message box ----------
  // Its text. Paragraphs and line breaks count as new lines, and code stays marked as code.
  function read() {
    let text = "";
    const walk = n => {
      for (const k of n.childNodes) {
        if (k.nodeType === 3) text += k.data;
        else if (k.nodeName === "BR") { if (!k.classList.contains("ProseMirror-trailingBreak")) text += "\n"; }
        else if (k.nodeType === 1) {
          const block = /^(P|DIV|LI|H[1-6]|PRE|BLOCKQUOTE)$/.test(k.nodeName);
          if (block && text && !text.endsWith("\n")) text += "\n";
          if (k.nodeName === "PRE") text += "```\n";
          walk(k);
          if (k.nodeName === "PRE") text += "\n```";
          if (block) text += "\n";
        }
      }
    };
    if (box?.isConnected) walk(box);
    return text;
  }
  async function select(all) {
    box.focus();
    const range = document.createRange(), sel = getSelection();
    range.selectNodeContents(box);
    if (!all) range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    await wait(30);                         // let the editor notice the selection
  }
  // Hands the text over as if the user had pasted it, so a long text still becomes an attachment where it normally would.
  async function fill(text) {
    box = findBox();
    if (!box) return false;
    const old = norm(read()), again = put && !put.attached && old === norm(put.text);   // a second try replaces the first
    await select(again);
    const data = new DataTransfer();
    data.setData("text/plain", old && !again ? `\n${text}` : text);
    if (box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })))
      document.execCommand("insertText", false, data.getData("text/plain"));
    await wait(120);
    const now = norm(read()), there = now.includes(norm(text));
    put = { text, chat: chatId(), count: mine().length, attached: !there };
    return there || now === old;            // unchanged: Claude turned the paste into an attachment
  }
  async function take() {
    const text = read().trim();
    if (!text) return "";
    await select(true);
    document.execCommand("delete");
    return text;
  }

  // ---------- Claude's effort level ----------
  const NAMES = { low: "Low", medium: "Medium", high: "High", extra: "Extra", max: "Max" };
  const models = () => document.querySelector('[data-testid="model-selector-dropdown"]');
  // The button's label names the level, as in "Model: Opus 5.6 Medium" or "Model: Opus 5.6 Max 4× or more usage". "" when Claude shows no level.
  const effort = () => (models()?.getAttribute("aria-label") || "").match(/ (Low|Medium|High|Extra|Max)(?= |$)/)?.[1].toLowerCase() || "";
  async function until(find) {
    for (const end = Date.now() + 1500; Date.now() < end;) { const x = find(); if (x) return x; await wait(10); }
  }
  const item = (role, name) => [...document.querySelectorAll(`[role="menu"] [role="${role}"]`)].find(x => x.innerText.trim().split(/\s/)[0] === name);
  let line = Promise.resolve(), sentAt = 0, keyAt = 0, typing = false;      // line: one change at a time; typing: the cursor was in the message box
  addEventListener("keydown", e => { if (e.isTrusted) keyAt = e.key === "Enter" && !e.shiftKey ? 0 : Date.now(); }, true);      // Enter sends, so the typing is over
  const change = (level, auto) => {
    const now = line.then(async () => {
      while (auto && Date.now() < Math.max(sentAt + 600, keyAt + 1500)) await wait(50);    // the message has left, and the user is not typing
      return auto && put && (put.attached || norm(read())) ? undefined : await setEffort(level) || (await wait(400), setEffort(level));      // a message still waits to be sent, with the level the user chose
    }).catch(() => false);
    line = now.then(async () => { if (typing) { await wait(50); box?.focus(); } typing = false; });
    return now;
  };
  async function setEffort(level) {                 // the same clicks a person would make in Claude's menu
    const b = models();
    if (!b || !NAMES[level]) return false;
    if (effort() === level) return true;
    typing = !!box?.contains(document.activeElement);
    if (b.getAttribute("aria-expanded") !== "true") b.click();
    (await until(() => item("menuitem", "Effort")))?.click();
    (await until(() => item("menuitemradio", NAMES[level])))?.click();
    const done = !!await until(() => effort() === level);
    if (!done && b.getAttribute("aria-expanded") === "true") document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return done;
  }

  // ---------- the panel ----------
  const tell = m => { try { port?.postMessage(m); } catch { port = null; } };
  const hello = extra => tell({ chat: id, effort: level = effort(), ...extra });
  chrome.runtime.onConnect.addListener(p => {
    port = p;
    had = null;
    p.onDisconnect.addListener(() => { if (port === p) port = null; });
    p.onMessage.addListener(async m => {
      if (m.put) tell({ placed: await fill(m.put) });
      if (m.effort) { const set = await change(m.effort, m.auto); tell({ effort: level = effort(), set, auto: m.auto }); }
      if (m.take) tell({ taken: await take() });
    });
    hello();
  });

  // Sent when the text shows up as the newest message, or, if Claude's page looks different, when the box is empty again.
  function wasSent() {
    const all = mine(), grew = all.length > put.count || put.chat === "new" && id !== "new" && all.length === 1;
    if (put.attached) return grew;
    const end = norm(put.text).slice(-60), words = s => new Set(norm(s).toLowerCase().split(" "));
    const alike = () => { const a = words(put.text), b = words(all.at(-1).innerText); return [...a].filter(w => b.has(w)).length >= a.size / 2; };   // the user may have changed it a little
    return grew && (norm(all.at(-1).innerText).includes(end) || alike()) || !all.length && !!box?.isConnected && !norm(read());
  }
  function tick() {
    box = findBox();
    place();
    const now = chatId(), sent = put && (id = now, wasSent());
    if (sent) {
      const moved = put.chat === "new" && now !== "new";    // a new chat gets its own address with its first message
      put = null; sentAt = Date.now();
      hello({ sent: true, moved });
    } else if (put && put.chat !== now) {
      if (put.chat !== "new" || (put.until ||= Date.now() + 8000) < Date.now()) put = null;   // the user went to another chat
    }
    if (!put && now !== told) { id = now; hello(); }
    if (!put || put.chat === now) told = now;
    const has = !!norm(read()) && !(put && norm(read()) === norm(put.text));
    if (port && effort() !== level) tell({ effort: level = effort() });
    if (has !== had && port) { had = has; tell({ hasText: has }); }
  }
  let told = id;
  try { chrome.runtime.sendMessage("hello"); } catch {}
  setInterval(tick, 400);
  addEventListener("resize", place);
  addEventListener("scroll", place, true);
  tick();
})();
