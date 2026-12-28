// Finds exact copies of sentences. Same rules as ecoprompt/text.py: the first copy stays, and code, links,
// quotations and very short sentences are never removed. No AI model and no network. New here: code() also finds code that was pasted without ``` marks.
// "loose" is for repeats that the user looks at first: it also takes two-word sentences and ones that start in lower case.
// Without it, only complete sentences count, so a repeated row of data, item of a list,
// line of a song or line of a conversation is never deleted unasked. A step of a numbered list always stays.
const AskWattRepeats = (() => {
  const FENCE = /```[\s\S]*?(?:```|$)/g;
  const INLINE_CODE = /`[^`\n]+`/;
  const URL_PATH = /https?:\/\/\S+|www\.\S+|[A-Za-z]:\\\S+|(?:[\p{L}\p{N}_.\-]+\/){2,}/u;
  const QUOTE = /"[^"\n]{3,}"|“[^”\n]{3,}”/;
  // Never deleted unasked, however long: a quotation of several sentences (up to the next empty line), a short or ‘single’ one, a site without www,
  // and all of a numbered step ("1.", "2)", "(3)", "Step 4:")
  const KEEP = /(?<![\p{L}\p{N}])"(?=\S)(?:(?!\n\s*\n)[^"])+"|“(?:(?!\n\s*\n)[^”])+”|«(?:(?!\n\s*\n)[^»])+»|(?<![\p{L}\p{N}])‘[^‘\n]+?’(?![\p{L}\p{N}])|[\p{L}\p{N}-]\.(?:com|org|net|edu|gov|io)(?![\p{L}\p{N}])|^[ \t]*(?:\(?\d{1,3}[.)]|[Ss]tep \d+[.:)]?)\s.*$|(?<=\s)\(?\d{1,3}\)\s/gmu;
  const ABBR = ["Mr", "Mrs", "Ms", "Dr", "St", "Jr", "Sr", "vs", "No", "Fig", "al", "Vol", "pp", "Coll", "c", "b", "d",
    "e\\.g", "i\\.e", "etc", "Prof", "Inc", "Co", "Ltd", "Gen", "Sec", "Eq", "Ref", "approx", "[A-Z]"].join("|");
  const SENT_END = new RegExp(
    `(?<=[.!?])(?<!(?<![\\p{L}\\p{N}_])(?:${ABBR})\\.)["')\\]]?\\s+(?=["'(\\[A-Z0-9])|\\n+`, "gu");
  const LOOSE_END = new RegExp(SENT_END.source.replace(/\(\?=\[.*?\]\)/, "(?=\\S)"), "gu");
  const CODE = /[{}<>=]|;$|\(\)|^(?:return|import|from|def|class|else|elif|if|for|while|end|print|const|let|var|select|where|union)\b(?!.*[.!?]$)/, WHOLE = /[.!?]["'”’)\]]*$/, STEP = /^\(?\d{1,3}[.)]$/, SPEAKER = /^[-*•]\s|^[^\s:]{1,20}(?: [^\s:]{1,20})?:\s/;
  // Lines of code: comments, calls, names_like_this, commands, SQL in capitals, settings such as "port: 8080", and words that rarely start a sentence
  const LINE = [/^(?:\/\/|\/\*|\*\/|#(?!\d)|--|<!--|@\w|\$ |[)\]}])/, /[\p{L}_][\p{L}\p{N}_]*\((?!e?s\))[^()]*\)?[;:,]?$/u, /[\p{L}\p{N}]_[\p{L}\p{N}]/u,
    /^(?:sudo|npm|npx|yarn|pip3?|git|cd|ls|docker|brew|apt|apt-get|curl|wget|chmod|mkdir|rm|echo|conda|kubectl|cargo) \S/,
    /^(?:SELECT|FROM|WHERE|AND|OR|ORDER BY|GROUP BY|HAVING|LIMIT|(?:LEFT |RIGHT |INNER |OUTER |FULL )?JOIN|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|VALUES|SET|UNION|RUN|COPY|ENV|EXPOSE)\b/, /^Traceback\b|^File .*\bline \d|^\w*(?:Error|Exception|fault)\b/];
  const OPEN_LINE = /\w\[[^\]]*\]|^(?:-\s+)?[a-z][\w.-]*:(?:\s|$)|^(?:raise|assert|async|await|export|throw|lambda|global|nonlocal|const|func|fn|impl|try|except|finally)\b/;      // only without . ! or ? at the end
  const MIN_WORDS = 3, MAX_WORDS = 380 / 1.4;

  const norm = s => s.replace(/\s+/g, " ").trim();

  // Tells for each place in the text, asked from first to last, whether its line is code. When a quarter of a block is code, its other short lines count too, unless they are complete sentences. Long lines are text.
  function code(text) {
    const lines = []; let run = [], pos = 0, at = 0;
    const close = () => { const n = run.filter(l => l.code).length; if (n > 1 && n * 4 >= run.length || n * 2 >= run.length) for (const l of run) l.code ||= !l.whole && l.short; run = []; };
    for (const raw of text.split("\n")) {
      const t = raw.trim(), whole = WHOLE.test(t), l = { from: pos, whole, short: t.length <= 120, code: t.length <= 120 && (LINE.some(x => x.test(t)) || !whole && (CODE.test(t) && t.split(/\s+/).length <= 7 || OPEN_LINE.test(t))) };
      lines.push(l); pos += raw.length + 1;
      if (t) run.push(l); else close();
    }
    close();
    return p => { while (at + 1 < lines.length && lines[at + 1].from <= p) at++; return lines[at].code; };
  }

  function sentences(block, start, out, loose, isCode) {
    let last = 0;
    const first = out.length;
    const add = (a, b) => {
      const text = block.slice(a, b), core = text.trim();
      if (!text) return;
      if (!core && out.length > first) { out[out.length - 1].end = start + b; return; }
      const words = core ? core.split(/\s+/).length : 0;
      const step = out.length > first && STEP.test(block.slice(out.at(-1).start - start, out.at(-1).end - start).trim());
      out.push({ start: start + a, end: start + b, ok: words >= (loose ? 2 : MIN_WORDS) && words <= MAX_WORDS &&
        !step && !isCode(start + a + text.length - text.trimStart().length) && !CODE.test(core) && (loose || WHOLE.test(core) && !SPEAKER.test(core)) && !INLINE_CODE.test(core) && !URL_PATH.test(core) && !QUOTE.test(core) });
    };
    for (const m of block.matchAll(loose ? LOOSE_END : SENT_END)) { add(last, m.index + m[0].length); last = m.index + m[0].length; }
    add(last, block.length);
  }

  function segment(text, loose) {
    const out = [], isCode = code(text);
    let pos = 0;
    for (const m of text.matchAll(FENCE)) {
      sentences(text.slice(pos, m.index), pos, out, loose, isCode);
      pos = m.index + m[0].length;
      out.push({ start: m.index, end: pos, ok: false });
    }
    sentences(text.slice(pos), pos, out, loose, isCode);
    let i = 0;
    for (const m of loose ? [] : text.matchAll(KEEP)) {      // both lists are in order
      while (i < out.length && out[i].end <= m.index) i++;
      for (let k = i; k < out.length && out[k].start < m.index + m[0].length; k++) out[k].ok = false;
    }
    return out;
  }

  // [{start, end, text, first}] for every later copy, in order; first is where the copy that stays begins and ends
  function find(text, loose) {
    const seen = new Map(), found = [];
    for (const s of segment(text, loose)) {
      if (!s.ok) continue;
      const key = norm(text.slice(s.start, s.end));
      if (seen.has(key)) found.push({ start: s.start, end: s.end, text: key, first: seen.get(key) });
      else seen.set(key, s);
    }
    return found;
  }

  // the different sentences that may be compared by meaning
  function unique(text) {
    const copies = new Set(find(text, true).map(f => f.start));
    return segment(text, true).filter(s => s.ok && !copies.has(s.start)).map(s => ({ start: s.start, end: s.end, text: norm(text.slice(s.start, s.end)) }));
  }

  function remove(text, found) {
    let out = "", pos = 0;
    for (const f of found) { out += text.slice(pos, f.start); pos = f.end; }
    return out + text.slice(pos);
  }

  const tokens = found => Math.round(found.reduce((n, f) => n + f.end - f.start, 0) / 4); // about 4 letters each
  return { find, unique, remove, tokens, norm };
})();
