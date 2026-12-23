# PeerGuard

**Before your agent trusts another site, get a second opinion.**

On the open agentic web, a site's assistant can call another site's assistant. Several free
tools already check whether an agent site is safe to call, and they can disagree. PeerGuard asks them for
you, shows their answers side by side, and turns them into one result with fixed rules in code.

An entry for the Cognizant Open Agentic Web Challenge. In progress.

## What it does

1. Paste the address of a partner agent site, or pick an example.
2. Choose which checkers to ask. PeerGuard names every site it will contact and sends
   nothing until you agree.
3. Read each checker's answer in plain words, disagreements first, and one result:
   don't connect, ask first, or nothing found.

## What it does not do

- It never says a site is safe. A clean answer means these checkers found nothing.
- It has not measured how often each checker is right yet. That test set is the next step,
  and until it exists the page says so.

## Layout

| Folder | What it holds |
| --- | --- |
| `docs/` | The website, served by GitHub Pages |
| `docs/runtime/` | The browser runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), copied unchanged (see its `LICENSE.txt`) |
| `spike/` | The first test of whether the checkers answer, with their raw replies |

## Licence

Apache-2.0. See `LICENSE`.
