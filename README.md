# AskWatt

**A free browser extension that helps you use AI with less waste.** AskWatt opens beside your normal Claude chat and does two things:

- **Read less:** it finds repeated sentences in your message, and you decide what to delete.
- **Overthink less:** it suggests the lowest effort level that should be enough, and one button switches to it.

It runs on your own computer, and you always press Send yourself.

**[Install it](extension/README.md)** · **[Read the paper](paper/AskWatt.pdf)** · **[Watch the video](https://youtu.be/jqK3gqFHQbI)** · **[See the results](results/README.md)**

Made by Patrick Kim and Edward Tamas, Peddie School, for the 2027 Presidential SI Challenge.

## Results at a glance

| Question | Answer |
|---|---|
| How many deletions were safe? | 98.8% (573 of 580). Similarity alone: 57.8% |
| How much text can go? | 29% of the tokens on long overlapping passages, but less than 1% on ordinary prompts |
| Does the answer stay good? | On 6 of 7 sets of prompts. On overlapping passages the score fell by 6.6% |
| Does more effort help on everyday questions? | All 750 answers were correct at every level, but max wrote almost 4 times as many tokens as low |

What each number means, and its limits: [results/README.md](results/README.md).

## Project layout

```
AskWatt/
├── paper/          AskWatt.pdf and its LaTeX source
├── extension/      the product: the side panel for Chrome and Edge
│   └── panel/      the page inside it: checks, models and the shared task list
├── askwatt/        the method in Python (EcoPrompt): rules, similarity, entailment, risk score
├── experiments/    one script per experiment, e00 to e19, and small tools
├── results/        what the experiments found, explained in its README
│   ├── figures/    charts
│   └── models/     the trained risk model
├── plugin/         the same method as a Claude Code plugin
├── docs/           project status, lab notebook and worked examples
├── tests/          tests of the math and the Python API
└── video/          editing notes for the video
```

**EcoPrompt** is the name of our method for finding repeats that are safe to delete. AskWatt is the tool that uses it. In our video,
the `askwatt/` folder still has its old name, `ecoprompt/`.

| I want to... | Go to |
|---|---|
| use AskWatt | [extension/README.md](extension/README.md) |
| see how a message is checked | [Figure 2 and Section 3 of the paper](paper/AskWatt.pdf) |
| read the safety rules in code | [askwatt/vetoes.py](askwatt/vetoes.py) |
| see the tested questions | [extension/panel/tasks.js](extension/panel/tasks.js) |
| see before-and-after examples | [docs/showcase/](docs/showcase/README.md) |
| know what is done and what is next | [docs/STATUS.md](docs/STATUS.md) |

## Use the method without the extension

In Python:

```
pip install "askwatt @ git+https://github.com/realpkim-gif/AskWatt"
askwatt compress FILE --rag --show
```

In Claude Code (see [plugin/README.md](plugin/README.md)):

```
/plugin marketplace add realpkim-gif/AskWatt
/plugin install askwatt@askwatt
```

## Run the experiments again

```
pip install -r requirements.txt
python -m pytest -q
```

Then run the scripts in `experiments/` in order, from the main folder, for example `python experiments/e00_prepare_data.py`.
The comment at the top of each script says what it does and what it needs. Some need an NVIDIA graphics card, and e12 and e17 use Claude.
[results/README.md](results/README.md) explains what each one found.

## License

[MIT](LICENSE). The models inside the extension have their own licenses, listed in [THIRD-PARTY.txt](extension/THIRD-PARTY.txt).
