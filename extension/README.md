# The AskWatt side panel

AskWatt opens beside your normal Claude chat and cuts wasted AI work. It finds repeated sentences before you send them, and
suggests a lower effort level when a similar task passed our tests. It is free, and everything runs on your own computer.

## Install (Chrome or Edge on a computer)

1. [Download askwatt-panel.zip](https://github.com/realpkim-gif/AskWatt/releases/latest/download/askwatt-panel.zip).
2. Unzip it into a folder that you will keep. On Windows, right-click it and choose **Extract All**.
3. Open `chrome://extensions` (in Edge, `edge://extensions`) and turn on **Developer mode**.
4. Click **Load unpacked** and pick the unzipped folder, the one with `manifest.json` in it.
5. Open or reload [claude.ai](https://claude.ai). The **AskWatt** button is by the message box.

To update, download the new zip, replace the files in the same folder and press the reload icon on the extensions page.
School or work computers may not allow Developer mode.

## How it works

1. Press **AskWatt** by Claude's message box. The panel opens beside that chat.
2. Write or paste your message in the panel. If you already typed it in Claude's box, press **Get my text**.
3. Press **Reduce**, click a repeat and press **Delete it**. It is gone at once, and **Undo** puts it back. **Done** closes the
   suggestions without sending anything. A dashed box says the same in other words. It passed our full check, but read it first.
   The panel always shows Claude's effort level. If a similar task passed at a lower level, or the message is clearly easy,
   press **Use low effort** to change it in Claude. AskWatt compares each sentence with example sentences: clearly easy
   messages get low, fairly easy ones get medium, and messages with a hard-task word such as "prove" or "essay"
   get high at most, and so do messages where AskWatt cannot tell. It never recommends max. It has no
   special rule for health, legal or safety questions, so decide for yourself there and check the answer. The level stays until you press **Back to max** (or back to your earlier level, if the model has no max), and the
   panel tells you when a later message looks harder. To choose the level yourself, press **Set it myself**. AskWatt then leaves the level alone until you
   change or send that message.
4. Press **Put in chat**. AskWatt looks for repeats (press the button again to skip this) and checks the effort level once more, and if another level is better it asks you first. Then
   press **Claude's own Send button**. The answer appears in your real chat.

**Automatic max:** the first time you open the panel, AskWatt asks whether it may set Claude to Max by itself. If you agree,
it does so when you open a chat and after each message you send, and then recommends less when less may be enough. It does not
ask again, and the switch **Set Claude to max for me** turns it off. Warning: Max can use 4 times or more of your Claude usage,
and more electricity, unless you lower it. Savings from effort are not counted while it is on.

**Modes:** *Suggest only* (the start setting) leaves every choice to you. *Automatic* deletes exact copies of
complete sentences when you put a message in the chat, never reworded ones, code, rows of data or list items. A chat that is new
to AskWatt starts with your last choice. *Off* leaves your text alone. Each chat has its own mode, draft, deletions and
savings. **Deleted text** at the bottom shows the last five deletions.

## Good to know

- AskWatt never presses Send and never copies Claude's answers. Anthropic's terms do not allow controlling claude.ai
  with a script, so the user stays in charge of every message.
- It changes Claude's effort level by clicking Claude's own menu, which needs Claude in English. It lowers the level only when
  you press the button. It raises it to Max by itself only if you agreed. Claude's terms limit automated use and do not mention
  a tool like this, so turn automatic max off if you want AskWatt to change the level only when you press a button.
- It loads nothing from the internet and sends nothing to us. See the [privacy policy](PRIVACY.md).
- The [shared task list](panel/tasks.js) has only five kinds of task so far (grammar, percentages, translating,
  converting units and sorting), with 30 questions each. To add a test, open an
  [issue](https://github.com/realpkim-gif/AskWatt/issues) with the task, the level, the tokens and whether it was right.
- Reworded repeats go through EcoPrompt's full check: word overlap, rules, cosine similarity, an entailment model and a risk
  formula. On the E04 test pairs 98.8% of the suggestions were safe (573 of 580), but only 10 of them were natural rewordings,
  and 7 of those were safe. So you decide. Texts over 1,000 sentences are checked only for exact copies.
- The download is about 70 MB because the two small AI models are inside. The first check of a message takes a second or two.
- Savings are estimates from published numbers and our test of 150 questions, not measurements.
- Code, links, quotations and numbered steps are skipped. Code pasted without ``` marks is recognized by its symbols and keywords,
  so an unusual line could be missed. Look before you delete.
- A long text may become an attachment in Claude, as with a normal paste.
- It does not work in the Claude desktop or phone apps. If Claude changes its website, the panel may need an update.
- AskWatt is a student project and is not made or approved by Anthropic.

## Build it yourself

```
python extension/panel/make_model.py
python extension/build.py
```

This makes the `extension/build` folder and `askwatt-panel.zip`. The models inside are described in
[THIRD-PARTY.txt](THIRD-PARTY.txt).
