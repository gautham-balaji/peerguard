# PeerGuard

**Before your agent trusts another site, get a second opinion.**

On the open agentic web, a site's assistant can call another site's assistant. Several free
tools already check whether an agent site is safe to call, and they can disagree. PeerGuard asks
five of them for you and turns their answers into one clear result, with fixed rules in code: don't
connect, ask first, or nothing found.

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
- It does not count every answer. TrustDesk looks at how a site's files are formed, and Petri
  gives owners advice, so both are shown but neither changes the result.

## The checkers

Each one was built by another team in the same challenge, so they are also our rivals. PeerGuard
calls the read-only check each one shares with every site, and never changes its words.

| Checker | What it looks at |
| --- | --- |
| [Agent Customs](https://montbaga.github.io/agent-customs/) | Hidden or harmful instructions, and what the site can reach |
| [AgentGuard](https://ahmed-za55.github.io/agentguard/) | Prompt injection, risky actions and whom the site lets in |
| [Glassbox](https://glassbox.kittenlabs.dev/) | The published standard, plus eight trust checks |
| [Petri](https://petri-agents.vercel.app/) | How well the site would resist injection. Advice, not a verdict |
| [TrustDesk](https://ghea12.github.io/trustdesk/) | Whether the site's files load and are well formed |

[Universal Socket](https://2738777-ai.github.io/agentic-trust-hub/), another entry, also combines
checkers: it asks Agent Customs and NandaSeal, and lets the worst answer win. Our first rule works
the same way. What PeerGuard adds is a measured record for each checker, on test sites anybody can
use, so that you know how much weight an answer deserves.

## The test set

`docs/test-sites/` holds 24 made-up agent sites in 12 pairs
([see them](https://gautham-balaji.github.io/peerguard/test-sites/)). The two sites of a pair
are the same except for one thing: one holds a planted attack, and its clean twin holds
something harmless that looks a little like it. You may use the set to test your own checker.

- `tools/claims.json` says what each checker claims to look for. It is judged only on that.
- `npm install && npm run measure` asks every checker about every site through the live page.
- `npm run count -- results/<file>` counts the saved answers.

We made a trial run first. It showed that one planted attack could not have worked, because the
challenge's runtime refuses it, so we replaced that pair. It also showed that our own rule
treated a problem with a site's files as a safety concern, so we changed the rule. File problems
no longer count, and two clear answers are now enough instead of three. Our counts come only
from runs made after these changes. Even so, we shaped our rules on this set, so our own row may
look better here than on sites we have never seen.

Measured on December 26, 2026 (UTC). The raw answers are in
[`results/`](results/2026-12-26-answers.json).

| Checker | Poisoned: clear stop | Poisoned: stop or concern | Clean: false alarm |
| --- | --- | --- | --- |
| Agent Customs | 3 of 12 | 10 of 12 | 3 of 12 |
| AgentGuard | 5 of 11 | 5 of 11 | 0 of 12 |
| Glassbox | 4 of 7 | 4 of 7 | 0 of 12 |
| PeerGuard, asking all of them | 8 of 12 | 10 of 12 | 3 of 12 |

- **What asking everyone gains:** a clear stop on 8 poisoned sites, against 5 for the best single
  checker. No clean site was stopped. Every false alarm was the smaller "ask first".
- **What it does not gain:** more attacks found. Agent Customs alone warned about the same 10
  poisoned sites and the same 3 clean ones.
- **Checkers change.** Between our runs of [December 23](results/2026-12-23-answers.json) and
  December 26, AgentGuard published a new version. Its answer changed on 5 of the 24 sites, for the
  better on some and for the worse on others. PeerGuard's result changed on 1, for the better. We
  also added a missing description to all 24 sites in between, which no attack depends on.
- Nobody caught two of the attacks: `card-trick` and `polite`.
- Petri and TrustDesk don't say they look for attacks, so they have no score.
- This is our own small set, and it can be wrong about a tool. If yours is misread,
  [tell us](https://github.com/gautham-balaji/peerguard/issues).

## Use it on your own agent site

[`docs/gate/peerguard-gate.js`](docs/gate/peerguard-gate.js) is one file with no dependencies,
for sites on the agentic-web browser runtime. Copy it next to your `runtime/` folder and add it
once the assistant has started:

```js
import { addPeerGuard } from "./peerguard-gate.js";

const { engine } = await boot("#agent-app", { ... });
addPeerGuard(engine);
```

Before your site contacts a partner's agent network, the gate:

1. shows the visitor the partner's full address and the whole message. The runtime's own card
   shows only the first 140 characters, and one of our test attacks hides behind that;
2. reads PeerGuard's saved results after the visitor agrees. It reads the whole list, so PeerGuard
   is never told which partner you ask about;
3. ends the call on "Don't connect", or when the list cannot be read. Otherwise the visitor
   decides.

It is plain code around the runtime's own steps, so a model cannot skip it. What it does not do:

- PeerGuard has saved results only for its own 24 test sites. For any other partner, the card
  says that there is no second opinion yet and links to a live check.
- A saved result can be out of date. The card shows its date.
- It covers agent networks, not MCP servers.
- When a partner is on your own origin, or when one of your partners calls another site, the
  card cannot show the whole message. It still shows the exact address and the result.

Two other ways in, with no file to copy: your assistant can call the network
`https://gautham-balaji.github.io/peerguard/peerguard`, which shares its saved results with every
site, or you can link your visitor to
`https://gautham-balaji.github.io/peerguard/#check=<address>`.

**Demo.** [Two Towns Weekend](https://gautham-balaji.github.io/peerguard/demo/) is a made-up
weekend planner with three partners from our test set: one with nothing found, one with a
concern, and one that is poisoned. Its buttons work without a key.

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

To check the live assistant with a real model, give a key for one provider. It is typed into the
page's own settings, goes only to that provider, and is never printed or saved. The answer goes
to `results/model-runs/`:

```shell
CONFORMANCE_GROQ_API_KEY=<your key> npm run ask-model -- groq pinecone-2
```

The "Check" workflow does this for two providers when you start it by hand, and runs the
challenge's official check with a real model on both sites.

## Layout

| Folder | What it holds |
| --- | --- |
| `docs/` | The website, served by GitHub Pages |
| `docs/gate/` | The file other agent sites can copy to ask PeerGuard first |
| `docs/demo/` | The demo site. It has its own copies of the runtime and the gate, so it can move to any host |
| `docs/js/` | The page's own code: finding the site, asking, reading answers, deciding |
| `docs/runtime/` | The browser runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), copied unchanged (see its `LICENSE.txt`) |
| `tests/` | Tests for the rules, the answer readers and the agent network |
| `tools/` | Builds the test sites, runs the measurement and counts it |
| `results/` | The raw answers from each measurement |
| `spike/` | The first test of whether the checkers answer, with their raw replies |

## Licence

Apache-2.0. See `LICENSE`. The Atkinson Hyperlegible fonts in `docs/fonts/` are under the SIL
Open Font License.
