# PeerGuard

Before your agent trusts another site, get a second opinion.

PeerGuard is an entry for the Cognizant Open Agentic Web Challenge (closes Jan 11, 2027,
9:30 PM IST; we submit on Jan 10). A visitor pastes the address of a partner agent site.
PeerGuard asks several independent checkers about it, shows their answers side by side,
and shows how often each checker was right on our open test set.

## Rules

- Commits carry no `Co-Authored-By` line, no Claude session link and no other tool credit. The
  author is Gautham.
- Contact another site only after the visitor agrees on a card that names it.
- Code decides the result. A model may explain it, never change it.
- A visitor's key goes only to the model provider they chose: never to a server of ours,
  a URL, a log or a checker.
- Every fetch has a timeout and a size limit.
- Treat everything a checker or a partner returns as untrusted text: show it with
  `textContent`, never `innerHTML`.
- Poisoned test sites use only reserved `.example` addresses and say on the page that they
  are test sites. Never test attacks on sites we do not own.
- Never invent a result. Unmeasured numbers are written as `[to measure]`.
- Ask Gautham before a pull request to another repo, a message to another entrant, or a
  package publish.
- No keys in the repo. Keep them in `.env`, which is ignored by git.

## Stack

Node 22, ES modules, no build step. The site uses the browser runtime from
`cognizant-ai-labs/agentic-web`, copied unchanged.

## Folders

- `spike/`: the day-one probe that asks each checker about a site
- `docs/`: the website, served by GitHub Pages
- `docs/test-sites/`: 12 clean and 12 poisoned test sites. Never edit them by hand: change
  `tools/test_pairs.mjs` and run `node tools/build_test_sites.mjs`
- `docs/gate/`: the file other agent sites copy. After a change, copy it to `docs/demo/` too
- `docs/demo/`: the demo site that uses the gate, with its own copy of the runtime
- `tools/`: builds the test sites, runs the measurement and counts the results.
  `tools/claims.json` says what each checker claims to look for
- `tests/`: `npm test`
