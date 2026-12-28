# Shared files of the AskWatt side panel

**The product is the [side panel](../README.md).** This folder holds the page it is built from. It began as a
separate AskWatt website, which we no longer develop.

`index.html` and `style.css` are the page, `app.js` runs it, `repeats.js` finds exact copies, `rules.js` checks reworded ones
(from `askwatt/vetoes.py`), `match.js` runs the two models (its fast step is `dense.wat`), `tasks.js` is the shared task list and `import.js` is used only by the old
website. After changing a file, run `python extension/build.py`.

The model files (81 MB) are not in git. Make them first:

```
python extension/panel/make_model.py
```
