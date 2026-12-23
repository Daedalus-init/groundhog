# Groundhog

**You: "still broken." AI: "Fixed!" You: "still broken." AI: "Fixed!"**

Groundhog is a small Claude Code plugin that notices when you and the AI are
stuck on the same bug, and makes the AI stop and rethink instead of guessing
again.

## What it does

When the same bug survives three rounds, Groundhog tells the AI to:

1. list what it already tried and why each fix failed
2. question the assumption behind those fixes
3. find the real cause before touching any more code
4. explain to you, in plain English, what it was missing

If that doesn't work either, it gets firmer: go back to the last working
version, shrink the problem, or ask you for the one thing it can't see.

## Install

In Claude Code in a terminal:

```
/plugin install groundhog --marketplace Daedalus-init/groundhog
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, then
**Add marketplace**, and enter `Daedalus-init/groundhog`.

There is nothing to set up. You don't need Node or Python. Tested on Claude
Code 2.1.346; if nothing happens on an older version, update first.

### About the install warning

Claude Code warns that this plugin "may approve or rewrite every tool call".
You see that because Groundhog watches tool calls to spot repeated errors. It
never approves, blocks or changes a command. It only adds its note after the
same error keeps coming back. The code that does this is short, and you can
read it in [`hooks/register.ts`](hooks/register.ts).

## How it spots a loop

- **You keep saying so.** Three messages like "still broken", "same error" or
  "that didn't work". Two unrelated messages in a row, or "it works now", reset
  the count.
- **The same error keeps coming back.** A command fails with the same error
  three times, with code edits in between. Re-running it without changing
  anything doesn't count.

You'll see a short notice when it steps in.

Want to call it yourself? Type `/groundhog:rethink`.

## Good to know

- It gives the AI strong instructions. It doesn't lock your files, so the AI
  can still get it wrong.
- It understands English phrases only, for now.
- It can miss a loop, or mistake separate bugs for one. The AI is told to carry
  on as normal if that happens.
- It forgets everything when the session ends.

## Privacy

Groundhog makes no network requests, saves no files and collects nothing. Its
note goes into the conversation you're already having. It can quote your last
few "still broken" messages, the repeating error line and the names of the
files being edited.

## Contributing

The most useful contribution is a phrase it missed, or one that set it off by
mistake. The patterns are at the top of `hooks/detect.ts`, with tests in
`tests/`. Run them with:

```
claude plugin test .
```

## Licence

[MIT](LICENSE)
