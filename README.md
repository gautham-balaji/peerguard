# PeerGuard

**Before your agent trusts another site, get a second opinion.**

On the open agentic web, a site's assistant can call another site's assistant. Several free
tools already check whether an agent site is safe to call, and they can disagree. PeerGuard asks them for
you, shows their answers side by side, and turns them into one result with fixed rules in code.

Live page: https://gautham-balaji.github.io/peerguard/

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

## The checkers

Each one is somebody else's project. PeerGuard calls the read-only check it shares with every
site, and never changes its words.

| Checker | What it looks at |
| --- | --- |
| [Agent Customs](https://montbaga.github.io/agent-customs/) | Hidden or harmful instructions, and what the site can reach |
| [AgentGuard](https://ahmed-za55.github.io/agentguard/) | Prompt injection, risky actions and whom the site lets in |
| [Glassbox](https://glassbox.kittenlabs.dev/) | The published standard, plus eight trust checks |
| [Petri](https://petri-agents.vercel.app/) | How well the site would resist injection. Advice, not a verdict |
| [TrustDesk](https://ghea12.github.io/trustdesk/) | Whether the site's files load and are well formed |

The two example sites on the page are AgentGuard's public demos.

## Run it

There is nothing to install. With Node 22 or later, from this folder:

```shell
npm test
```

To open the page, serve `docs/` with the challenge's own server, which sends the headers other
sites need. `AGENTIC_WEB` is your clone of cognizant-ai-labs/agentic-web:

```shell
node AGENTIC_WEB/skills/agentify-website/scripts/serve_site.mjs docs --port 8085
node AGENTIC_WEB/conformance/check_site.mjs http://127.0.0.1:8085/ --local-site
```

After a change to `docs/peerguard.hocon` or `docs/agent-manifest.json`, build again from `docs/`:

```shell
node AGENTIC_WEB/skills/agentify-website/scripts/build_network.mjs peerguard.hocon --manifest agent-manifest.json
```

## Layout

| Folder | What it holds |
| --- | --- |
| `docs/` | The website, served by GitHub Pages |
| `docs/js/` | The page's own code: finding the site, asking, reading answers, deciding |
| `docs/runtime/` | The browser runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), copied unchanged (see its `LICENSE.txt`) |
| `tests/` | Tests for the rules, the answer readers and the agent network |
| `spike/` | The first test of whether the checkers answer, with their raw replies |

## Licence

Apache-2.0. See `LICENSE`. The Atkinson Hyperlegible fonts in `docs/fonts/` are under the SIL
Open Font License.
