"""Pack all-MiniLM-L6-v2 into two files for match.js: weights in 8 bits, word table in 4 bits.
A third file holds the vectors of the example messages in effort-examples.json (kind 0 easy, 1 hard, 2 sensitive) and of the tested tasks.
The nli-*.bin files hold the entailment model of the full check (nli-MiniLM2-L6-H768), packed the same way.

Run from the repository root: python askwatt-web/make_model.py
"""
import json
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer
from transformers import AutoModelForSequenceClassification, AutoTokenizer

OUT = Path(__file__).parent


def save(file, tensors, bits, **more):
    """[(name, array)] -> the length of a JSON header, the header {tensors: [[name, shape, kind, offset]], ...}, the numbers.
    Matrices get one scale per row."""
    index, blob = [], bytearray()
    for name, a in tensors:
        a = np.asarray(a, dtype="<f4")
        while len(blob) % 4:
            blob.append(0)
        if a.ndim == 1:
            index.append([name, list(a.shape), "f32", len(blob)])
            blob += a.tobytes()
            continue
        top = 2 ** (bits - 1) - 1
        scale = np.maximum(np.abs(a).max(1, keepdims=True), 1e-12) / top
        q = np.clip(np.round(a / scale), -top, top).astype(np.int8)
        index.append([name, list(a.shape), f"i{bits}", len(blob)])
        blob += scale.astype("<f4").tobytes()
        blob += q.tobytes() if bits == 8 else ((q[:, ::2] + 8) | ((q[:, 1::2] + 8) << 4)).astype(np.uint8).tobytes()
    head = json.dumps({"tensors": index, **more}, ensure_ascii=False).encode()
    head += b" " * (-len(head) % 4)                     # the numbers must start at a multiple of 4
    (OUT / file).write_bytes(len(head).to_bytes(4, "little") + head + blob)


m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
sd = {k: v.numpy() for k, v in m[0].auto_model.state_dict().items() if "pooler" not in k and "position_ids" not in k}
words = sd.pop("embeddings.word_embeddings.weight")
sd["embeddings.position_embeddings.weight"] = sd["embeddings.position_embeddings.weight"][:128]
vocab = [w for w, _ in sorted(m.tokenizer.get_vocab().items(), key=lambda x: x[1])]
save("minilm-words.bin", [("words", words)], 4, vocab=vocab)
save("minilm-layers.bin", sorted(sd.items()), 8)
examples = json.loads((OUT / "effort-examples.json").read_text(encoding="utf8"))
kind = [k for k, name in enumerate(("easy", "hard", "sensitive")) for _ in examples[name]]
vectors = m.encode([t for name in ("easy", "hard", "sensitive") for t in examples[name]], normalize_embeddings=True)
tasks = [t["task"] for t in json.loads((OUT.parent / "results" / "e17_effort_levels.json").read_text(encoding="utf8"))["tasks"]]
save("minilm-examples.bin", [("examples", vectors), ("tasks", m.encode(tasks, normalize_embeddings=True))], 8, kind=kind, tasks=tasks)

name = "cross-encoder/nli-MiniLM2-L6-H768"
tok = AutoTokenizer.from_pretrained(name)
sd = {k: v.numpy() for k, v in AutoModelForSequenceClassification.from_pretrained(name).state_dict().items() if "position_ids" not in k and "token_type" not in k}
words = sd.pop("roberta.embeddings.word_embeddings.weight")
sd["roberta.embeddings.position_embeddings.weight"] = sd["roberta.embeddings.position_embeddings.weight"][2:258]       # RoBERTa counts from 2
bpe = json.loads(tok.backend_tokenizer.to_str())["model"]
vocab = [w for w, _ in sorted(bpe["vocab"].items(), key=lambda x: x[1])]
merges = [m if isinstance(m, str) else " ".join(m) for m in bpe["merges"]]
save("nli-words.bin", [("words", words)], 4, vocab=vocab, merges=merges)
save("nli-layers.bin", sorted((k.removeprefix("roberta."), v) for k, v in sd.items()), 8)
