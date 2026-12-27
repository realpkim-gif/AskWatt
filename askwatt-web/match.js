// Runs MiniLM (sentence-transformers/all-MiniLM-L6-v2) in a Web Worker, so matching a question stays on this computer.
// Ask with {id, text, tasks: [text]}; the answer is {id, scores: [similarity], seconds}. Ask with {id, all: [text]} to
// compare every sentence with the ones before it; then scores[i][j] is the similarity of i and an earlier j. Ask with {id, judge: [text]}
// for the closest example of each kind in effort-examples.json: scores[i] is [easy, hard, sensitive]. See make_model.py for the files.
// Ask with {id, pairs: [[kept, later, similarity]]} for the last two steps of EcoPrompt's full check: risk[i] is the estimated chance that
// deleting the later sentence loses something, and entail[i] the chance that the kept one already says everything in it (nli-MiniLM2-L6-H768).
const D = 384, MAX = 128, PAIR = 256;
let model, nli;

// dense.wat, compiled: the one slow step of both models, done four numbers at a time
const DENSE = new WebAssembly.Module(Uint8Array.from(atob("AGFzbQEAAAABCwFgB39/f39/f38AAgoBAW0DbWVtAgABAwIBAAcJAQVkZW5zZQAACosFAYgFBQV/AX0CewR/CHsgBEECdCEEIAVBAnQhBQNAIAMgCGoqAgAhDCAAIQ8gBiAIaiELIAIgBGohCkEAIQcDQCACIQkgDyAEaiEQIBAgBGohESARIARqIRL9DAAAAAAAAAAAAAAAAAAAAAAhE/0MAAAAAAAAAAAAAAAAAAAAACEX/QwAAAAAAAAAAAAAAAAAAAAAIRT9DAAAAAAAAAAAAAAAAAAAAAAhGP0MAAAAAAAAAAAAAAAAAAAAACEV/QwAAAAAAAAAAAAAAAAAAAAAIRn9DAAAAAAAAAAAAAAAAAAAAAAhFv0MAAAAAAAAAAAAAAAAAAAAACEaA0AgCf0ABAAhDSAJ/QAEECEOIA/9AAQAIA0gE/2FAiETIA/9AAQQIA4gF/2FAiEXIA9BIGohDyAQ/QAEACANIBT9hQIhFCAQ/QAEECAOIBj9hQIhGCAQQSBqIRAgEf0ABAAgDSAV/YUCIRUgEf0ABBAgDiAZ/YUCIRkgEUEgaiERIBL9AAQAIA0gFv2FAiEWIBL9AAQQIA4gGv2FAiEaIBJBIGohEiAJQSBqIgkgCkkNAAsgEyAX/eQBIRMgCyAMIBP9HwAgE/0fAZIgE/0fAiAT/R8DkpKSOAIAIAsgBWohCyAUIBj95AEhFCALIAwgFP0fACAU/R8BkiAU/R8CIBT9HwOSkpI4AgAgCyAFaiELIBUgGf3kASEVIAsgDCAV/R8AIBX9HwGSIBX9HwIgFf0fA5KSkjgCACALIAVqIQsgFiAa/eQBIRYgCyAMIBb9HwAgFv0fAZIgFv0fAiAW/R8DkpKSOAIAIAsgBWohCyASIQ8gB0EEaiIHIAFJDQALIAohAiAIQQRqIgggBUkNAAsLAIEBBG5hbWUCZAEAGwABeAEBbgIBdwMBYgQDaW5wBQNvdXQGAXkHAWkIAW8JAXEKAWULAXIMAWMNAXUOAXYPAnAwEAJwMRECcDISAnAzEwJhMBQCYTEVAmEyFgJhMxcCYjAYAmIxGQJiMhoCYjMDFAEAAwAEcm93cwEEZm91cgIDZG90"), c => c.charCodeAt(0)));

async function file(name, most) {                     // most: the longest input in tokens, which sets the room for one layer's numbers
  const r = await fetch(name);
  if (!r.ok) throw Error(name);
  const got = await r.arrayBuffer(), head = new DataView(got).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(got, 4, head)));
  const b = new Uint8Array(got, 4 + head);
  j.t = {};
  let put;
  if (most) {                                         // matrices live in WebAssembly memory
    const big = Math.max(...j.tensors.map(t => t[1][0])), all = j.tensors.reduce((n, [, sh]) => n + sh.reduce((a, c) => a * c), 0);
    const mem = new WebAssembly.Memory({ initial: Math.ceil((all + 3 * most * big + most) * 4 / 65536) + 1 }), f = new Float32Array(mem.buffer);
    let at = 0;
    put = n => { const a = f.subarray(at, at + n); at += n; return a; };
    j.f = f; j.kernel = new WebAssembly.Instance(DENSE, { m: { mem } }).exports.dense;
    j.x = put(most * big); j.y = put(most * big); j.w = put(most * big); j.zero = put(most);
  } else put = n => new Float32Array(n);
  for (const [n, shape, kind, at] of j.tensors) {
    if (kind === "f32") { (j.t[n] = put(shape[0])).set(new Float32Array(got, 4 + head + at, shape[0])); continue; }
    const [rows, cols] = shape, scale = new Float32Array(got, 4 + head + at, rows), from = at + rows * 4;
    if (kind === "i4") { j.t[n] = { cols, row(i, out, o) { for (let c = 0; c < cols; c += 2) { const v = b[from + (i * cols + c) / 2]; out[o + c] = ((v & 15) - 8) * scale[i]; out[o + c + 1] = ((v >> 4) - 8) * scale[i]; } } }; continue; }
    const q = new Int8Array(got, 4 + head + from, rows * cols), f = put(rows * cols);
    for (let r = 0, k = 0; r < rows; r++) for (let c = 0; c < cols; c++, k++) f[k] = q[k] * scale[r];
    j.t[n] = f;
  }
  return j;
}
const load = () => model ||= Promise.all([file("minilm-words.bin"), file("minilm-layers.bin", MAX)]).then(([w, l]) =>
  ({ ...l, ids: new Map(w.vocab.map((v, i) => [v, i])), words: w.t.words, D, eps: 1e-12 }));
// loaded only when a pair gets as far as the meaning check
const loadNli = () => nli ||= Promise.all([file("nli-words.bin"), file("nli-layers.bin", PAIR)]).then(([w, l]) =>
  ({ ...l, ids: new Map(w.vocab.map((v, i) => [v, i])), ranks: new Map(w.merges.map((v, i) => [v, i])), words: w.t.words, D: 768, eps: 1e-5 }));

// BERT's lower-case WordPiece
function tokens(text, ids) {
  const out = [ids.get("[CLS]")], clean = text.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  for (const w of clean.match(/[\p{P}$+<=>^`|~]|[\u3400-\u9fff]|[^\s\p{P}$+<=>^`|~\u3400-\u9fff]+/gu) || []) {
    const got = [];
    for (let a = 0; a < w.length;) {
      let b = w.length;
      while (b > a && !ids.has((a ? "##" : "") + w.slice(a, b))) b--;
      if (b === a) { got.length = 0; got.push(ids.get("[UNK]")); break; }
      got.push(ids.get((a ? "##" : "") + w.slice(a, b))); a = b;
    }
    out.push(...got);
  }
  return [...out.slice(0, MAX - 1), ids.get("[SEP]")];
}

// RoBERTa's byte-level word pieces
const BYTE = (() => {                                 // each byte has a printable stand-in
  const out = [];
  let extra = 256;
  for (let b = 0; b < 256; b++) out[b] = String.fromCharCode(b > 32 && b < 127 || b > 160 && b < 173 || b > 173 ? b : extra++);
  return out;
})();
function pieces(text, { ids, ranks }) {
  const out = [];
  for (const w of text.match(/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu) || []) {
    const p = Array.from(new TextEncoder().encode(w), b => BYTE[b]);
    for (;;) {
      let best = Infinity, at;
      for (let i = 0; i + 1 < p.length; i++) { const r = ranks.get(`${p[i]} ${p[i + 1]}`); if (r < best) { best = r; at = p[i] + " " + p[i + 1]; } }
      if (best === Infinity) break;
      for (let i = 0; i + 1 < p.length; i++) if (`${p[i]} ${p[i + 1]}` === at) p.splice(i, 2, p[i] + p[i + 1]);
    }
    out.push(...p.map(x => ids.get(x) ?? ids.get("<unk>")));
  }
  return out;
}

function dense(m, x, n, name, inp, out) {
  const w = m.t[name + ".weight"], b = m.t[name + ".bias"];
  m.x.set(x);
  m.kernel(m.x.byteOffset, n, w.byteOffset, b.byteOffset, inp, out, m.y.byteOffset);
  return m.y.slice(0, n * out);
}
function times(m, x, n, w, inp, out) {                // the same without a bias, for numbers that are not weights
  m.x.set(x); m.w.set(w);
  m.kernel(m.x.byteOffset, n, m.w.byteOffset, m.zero.byteOffset, inp, out, m.y.byteOffset);
  return m.y.slice(0, n * out);
}
function norm({ t, D, eps }, x, n, name) {
  const g = t[name + ".weight"], b = t[name + ".bias"];
  for (let i = 0; i < n; i++) {
    let m = 0, v = 0;
    for (let k = 0; k < D; k++) m += x[i * D + k];
    m /= D;
    for (let k = 0; k < D; k++) v += (x[i * D + k] - m) ** 2;
    v = Math.sqrt(v / D + eps);
    for (let k = 0; k < D; k++) x[i * D + k] = (x[i * D + k] - m) / v * g[k] + b[k];
  }
  return x;
}
const GELU = Float32Array.from({ length: 4098 }, (_, i) => {       // x * the normal distribution, looked up from -8 to 8
  const x = i / 256 - 8, z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x * 0.5 * (1 + (x < 0 ? -erf : erf));
});
function gelu(x) {
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v >= 8) continue;
    if (v <= -8) { x[i] = 0; continue; }
    const at = (v + 8) * 256, k = at | 0;
    x[i] = GELU[k] + (GELU[k + 1] - GELU[k]) * (at - k);
  }
  return x;
}

// both models are the same six-layer transformer in different sizes; the result is one row of D numbers for each token
function layers(id, m) {
  const { D, t } = m, n = id.length, HEADS = 12, hd = D / HEADS, root = Math.sqrt(hd);
  let x = new Float32Array(n * D);
  id.forEach((v, i) => m.words.row(v, x, i * D));
  const pos = t["embeddings.position_embeddings.weight"], type = t["embeddings.token_type_embeddings.weight"];
  for (let i = 0; i < n * D; i++) x[i] += pos[i] + (type ? type[i % D] : 0);
  norm(m, x, n, "embeddings.LayerNorm");
  for (let l = 0; l < 6; l++) {
    const p = `encoder.layer.${l}.`, a = p + "attention.self.", d = (k, x, i, o) => dense(m, x, n, k, i, o);
    const q = d(a + "query", x, D, D), k = d(a + "key", x, D, D), v = d(a + "value", x, D, D), mix = new Float32Array(n * D);
    const wide = Math.ceil(n / 16) * 16, qh = new Float32Array(n * hd), kh = qh.slice(), vh = new Float32Array(hd * wide), share = new Float32Array(n * wide);
    for (let h = 0; h < HEADS; h++) {
      for (let i = 0; i < n; i++) for (let c = 0; c < hd; c++) { const at = i * D + h * hd + c; qh[i * hd + c] = q[at] / root; kh[i * hd + c] = k[at]; vh[c * wide + i] = v[at]; }
      const s = times(m, qh, n, kh, hd, n);           // how much each token looks at every other one
      for (let i = 0; i < n; i++) {
        let top = -Infinity, sum = 0;
        for (let j = 0; j < n; j++) top = Math.max(top, s[i * n + j]);
        for (let j = 0; j < n; j++) sum += share[i * wide + j] = Math.exp(s[i * n + j] - top);
        for (let j = 0; j < n; j++) share[i * wide + j] /= sum;
      }
      const got = times(m, share, n, vh, wide, hd);
      for (let i = 0; i < n; i++) for (let c = 0; c < hd; c++) mix[i * D + h * hd + c] = got[i * hd + c];
    }
    const o = d(p + "attention.output.dense", mix, D, D);
    for (let i = 0; i < n * D; i++) o[i] += x[i];
    norm(m, o, n, p + "attention.output.LayerNorm");
    const f = d(p + "output.dense", gelu(d(p + "intermediate.dense", o, D, 4 * D)), 4 * D, D);
    for (let i = 0; i < n * D; i++) f[i] += o[i];
    x = norm(m, f, n, p + "output.LayerNorm");
  }
  return x;
}
function embed(text, m) {                             // the average of the tokens, scaled to length 1, so a dot product is the cosine
  const id = tokens(text, m.ids), x = layers(id, m), e = new Float32Array(D);
  for (let i = 0; i < x.length; i++) e[i % D] += x[i];
  const len = Math.hypot(...e);
  return e.map(v => v / len);
}
// EcoPrompt's risk formula with the weights fitted for MiniLM (results/minilm/minilm/risk_model.json). A sentence may go when the risk is at most 0.105.
const risk = (s, e, length) => 1 / (1 + Math.exp(2.6804 * s + 3.9613 * e + 0.2477 * (length - 24.412) / 15.76 - 3.8408)), SAFE = 0.105;
function verify(kept, later, s, m) {
  const a = pieces(kept, m), b = pieces(later, m), id = [0, ...a, 2, 2, ...b, 2];       // <s> kept </s></s> later </s>
  if (id.length > PAIR || risk(s, 1, b.length) > SAFE) return { risk: 1 };       // too long to read whole, or even a perfect e could not pass: no need to run the model
  const first = layers(id, m).slice(0, m.D), z = dense(m, dense(m, first, 1, "classifier.dense", m.D, m.D).map(Math.tanh), 1, "classifier.out_proj", m.D, 3);
  const top = Math.max(...z), p = Array.from(z, v => Math.exp(v - top));
  const e = p[1] / (p[0] + p[1] + p[2]);              // contradiction, entailment, neutral
  return { e, risk: risk(s, e, b.length) };
}

const known = new Map();                              // the listed tasks come from the file, and the user's own are read only once
let kinds;
const recent = new Map();                             // sentences read lately, so typing on does not repeat the work
const proven = new Map();                             // the same for pairs of sentences
onmessage = async ({ data: { id, text, tasks, all, judge, pairs } }) => {
  try {
    if (pairs) {
      const start = performance.now(), m = await loadNli(), got = pairs.map(([a, b, s]) => {
        const key = `${a}\n${b}`;
        if (proven.size > 500) proven.clear();
        if (!proven.has(key)) proven.set(key, verify(a, b, s, m));
        return proven.get(key);
      });
      return postMessage({ id, risk: got.map(g => g.risk), entail: got.map(g => g.e), safe: got.map(g => g.risk <= SAFE), seconds: (performance.now() - start) / 1000 });
    }
    const start = performance.now(), m = await load(), read = s => {
      if (recent.size > 500) recent.clear();
      if (!recent.has(s)) recent.set(s, embed(s, m));
      return recent.get(s);
    };
    if (all) {
      const v = all.map(read), scores = v.map((a, i) => v.slice(0, i).map(b => a.reduce((n, x, k) => n + x * b[k], 0)));
      return postMessage({ id, scores, seconds: (performance.now() - start) / 1000 });
    }
    if (judge) {
      const x = await (kinds ||= file("minilm-examples.bin"));
      const scores = judge.map(s => {
        const v = read(s), best = [-1, -1, -1];
        x.kind.forEach((k, i) => { let n = 0; for (let c = 0; c < D; c++) n += v[c] * x.t.examples[i * D + c]; best[k] = Math.max(best[k], n); });
        return best;
      });
      // share of the words that MiniLM's English word list knows
      const list = judge.join(" ").toLowerCase().replace(/['’]/g, "").match(/\p{L}+/gu) || [];
      return postMessage({ id, scores, english: list.length < 3 || list.filter(w => m.ids.has(w)).length / list.length >= 0.65, seconds: (performance.now() - start) / 1000 });
    }
    if (!known.size) { const x = await (kinds ||= file("minilm-examples.bin")); x.tasks.forEach((s, i) => known.set(s, x.t.tasks.subarray(i * D, i * D + D))); }
    for (const s of tasks) if (!known.has(s)) known.set(s, embed(s, m));
    const e = read(text);
    postMessage({ id, scores: tasks.map(s => known.get(s).reduce((n, v, i) => n + v * e[i], 0)), seconds: (performance.now() - start) / 1000 });
  } catch (x) { postMessage({ id, error: String(x) }); }
};
