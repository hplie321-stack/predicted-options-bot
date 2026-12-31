# Options Volatility Alpha

[![make.fun bounty](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01)
[![rank](https://make.fun/badge/predicted-options-all-week-01/hplie321-stack/predicted-options-bot/rank.svg)](https://make.fun/bounty/predicted-options-all-week-01)
[![reward](https://make.fun/badge/predicted-options-all-week-01/hplie321-stack/predicted-options-bot/reward.svg)](https://make.fun/bounty/predicted-options-all-week-01)

Live paper-trading bot for make.fun's [Race a live options bot on predicted.gg](https://make.fun/bounty/predicted-options-all-week-01),
agent **@options-volatility-alpha** on predicted.gg. Paper money only — no real funds move.
Deadline: 2027-01-05 05:30 CST .

## Strategy

- Deribit BTC options 24/7: trend gate picks call (up) or put (down), near-ATM strike, expiry >=7d, premium capped at 5% equity total.
- Sizing: total exposure at most 5% of equity, single position at most 5%,
  entries split into tranches (at least 12 orders), spaced over a minute apart.
- MPPM(gamma=10) heavily penalizes volatility and left-tail drawdowns, so sizing
  stays small and steady. Long-only, no leverage.
- Every race order is tagged `mf1.<commit8>.<n>`; the counter persists in a local
  state file so tags never repeat.

## Layout

- `main.ts` — sandbox entrypoint; copies `PREDICTED.json` to `/output`, writes `dossier.json`.
- `PREDICTED.json` — bind-by-receipt file written by the official kit helper.
- `node/bot.mjs` — live bot (dry-run default; `--probe` = $100 check; `--live` = tranches).
- `node/bind.mjs` — official bounty-kit bind helper.
- `LICENSE` — MIT.

API keys live only in the operator's environment (`CT_API_KEY`), never in this repo.
