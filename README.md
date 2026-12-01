# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/ilenium889/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/ilenium889/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Token Radar** — a launch radar for protocols that have no token yet. It reads a sealed DeFiLlama protocol snapshot, ranks every pre-token protocol by an implied token value derived from the snapshot's own figures, and shows a dashboard with a concrete farming plan for each one.

The board covers all 40 watchlist protocols (TVL ≥ $50M, no token on record) plus 158 more pre-token protocols below the floor — 198 rows in total. The value model ("radar-2") is `TVL × category multiple × growth × maturity × chain factor`, where the category multiple is computed from the snapshot's own live-token protocols (median market-cap/TVL per category, shrunk toward the global live median), not a hardcoded name list. Live-token protocols are kept apart and never ranked. Each row carries 7 concrete farm steps with cost and time, derived from the protocol's category, chains, TVL and age. The dashboard has search, category and chain filters, pre-token / live-token tabs, sortable columns, a per-protocol detail view with the full model breakdown, and a model panel showing the formula and the derived category multiples.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
# writes out/board.json, out/data.js, out/dashboard (3 files), out/screenshots (3 images) and out/dossier.json; run it twice and the bytes are identical
```

Node 22, standard library only, no network, no installs. The entrypoint reads `/input/snapshot.json` (or `--input`), writes `/output/board.json` + `data.js`, copies `dashboard/` and `screenshots/` to `/output`, and writes `/output/dossier.json` with the vendored make.fun library.

## Layout

- `main.ts` — the Node 22 entrypoint at the repo root.
- `lib/model.ts` — the value model and the farm plans, written from scratch.
- `dashboard/` — `index.html`, `app.css`, `app.js`: the dark-theme dashboard (search, filters, tabs, sortable table, detail dialog, model panel). Renders with no network.
- `screenshots/` — 3 real renders of the dashboard: `1-board.jpg` the ranked board, `2-detail.jpg` a protocol detail view, `3-filtered.jpg` a filtered view.
- `vendor/makefun-board.ts` — the make.fun dossier library, unmodified.
- `tools/validate.mjs` — a local replica of the seven gate checks (dashboard files, board file, sorted values, watchlist coverage, farm steps, screenshots, dossier match).

---

<sub>Entered on [make.fun](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
