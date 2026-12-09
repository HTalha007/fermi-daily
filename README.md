![Fermi Daily — Calibrate Your Uncertainty](assets/fermi-daily-fallback-1500x1000.jpg)

# 🎯 Fermi Daily

**Calibrate your uncertainty. Beat the herd. 7 daily Fermi estimates on a logarithmic slide rule — built natively for Reddit on Devvit Web.**

![Platform](https://img.shields.io/badge/Platform-Reddit%20Devvit%20Web-FF4500?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-React%2019%20%C2%B7%20TypeScript%20%C2%B7%20Hono%20%C2%B7%20Redis-0D9488?style=flat-square)
![Bank](https://img.shields.io/badge/Weekly%20Cycle-7%20Days%20%C3%97%207%20Questions%20(49)-18181B?style=flat-square)
![Privacy](https://img.shields.io/badge/External%20Network-Zero%20Calls-15803D?style=flat-square)

---

## Gameplay Gallery

| Inline Reddit Feed Card | Built-In Quick Calculator | Logarithmic Slide Rule |
| :---: | :---: | :---: |
| ![Splash Feed Card](assets/screenshots/01-splash-feed-card.png) | ![Quick Calculator](assets/screenshots/02-quick-calculator.png) | ![Log Slide Rule](assets/screenshots/03-log-slide-rule.png) |

| Instant Reveal (Dark Mode) | Instant Reveal (Light Mode) | Weekly Catch-Up Mode |
| :---: | :---: | :---: |
| ![Reveal Dark Mode](assets/screenshots/04-reveal-dark-mode.png) | ![Reveal Light Mode](assets/screenshots/05-reveal-light-mode.png) | ![Catch-Up Mode](assets/screenshots/06-catchup-mode-day2.png) |

---

## Why Fermi Daily?

Reddit thrives on bold single-number guesses and upvote bandwagons. **Fermi Daily** flips that dynamic into a fast, addicting daily calibration game:

- **Ranges, not lucky point guesses:** Place a `[min, max]` interval on an authentic **logarithmic slide rule** (up to `3.0` decades wide) or type human-friendly values (`384k`, `2.5M`, `4.3e19`, `10^6`).
- **True anti-herd gameplay:** The community histogram and crowd median stay **locked until you commit** — zero anchoring bias.
- **Rewarding risk–reward:** Narrower ranges earn higher base points; nailing a question most Redditors missed awards up to a **4× rarity multiplier**.
- **Built-in mental math:** Use the collapsible, `eval`-free **Quick Calculator** (`+`, `-`, `*`, `/`, `^`, `k/M/B`, scientific notation) with one-tap `Use as Min` / `Use as Max` transfer.

---

## Core Daily Loop

```mermaid
flowchart LR
  Feed["Reddit Feed Card<br/>(splash.html · 13.9 KB)<br/>7-Day Streak Circles"] -->|"Tap to Play"| Play["Expanded Game<br/>(game.html)<br/>7 Daily Questions"]
  Play -->|"0–30s: 100%<br/>30–90s: Soft Taper"| Range["Log Slide Rule +<br/>Quick Calculator"]
  Range -->|"Lock In"| Reveal["Instant Reveal<br/>Fixed-Color Crowd Plot +<br/>Fermi Shortcut"]
  Reveal -->|"All 7 Done"| Summary["Scorecard · Calibration<br/>Share · Subreddit Ranks"]
  Play <-->|"Missed Earlier Day?"| CatchUp["Weekly Catch-Up<br/>+pts ×0.5 · -pts ×2<br/>Half Circle ◐"]
```

---

## Visual 7-Day Streak & Catch-Up System

Every weekly cycle contains **49 curated questions** (`7 days × 7 questions`) spanning microscopic (`0.1 mm`) to astronomical (`4.33 × 10¹⁹`) scales.

| Day State | Circle Indicator | Scoring Rule | Availability |
|---|:---:|---|---|
| **Today (Live)** | **● Full Circle** | `1.0×` positive · `1.0×` negative | Open today |
| **Earlier This Week (Catch-Up)** | **◐ Half Circle** | **`×0.5` positive** · **`×2.0` negative** | Open for catch-up |
| **Unplayed / Future** | **○ Empty Circle** | — | Future days locked until release |

- **Order-independent streaks:** Catching up on missed days from the current week still builds your consecutive streak — transparently shown via full (`●`) vs. half (`◐`) circles.
- **Server-enforced catch-up:** Even if a player opens an older post from the subreddit feed, the server compares against the subreddit's published puzzle counter (`fd:meta:puzzleCounter`) so late scoring is always fair.

---

## Anti-Google Soft Timer (Zero Sudden-Death Frustration)

Scrolling past the Reddit feed card (`splash.html`) **never starts a clock**. When you open the game, each question's start timestamp is stamped once in Redis (`hSetNX`) — **refreshing cannot reset it**, while unvisited questions stay fresh until opened.

| Response Time | Positive Score | Negative Miss Penalty | Experience |
|---|---:|---:|---|
| **0 – 30 seconds** | **`100%`** (`1.00×`) | **`100%`** (`1.00×`) | Calm full-score window for reading & Quick Calculator |
| **30 – 90 seconds** | Smooth taper **`100% → 50%`** | Symmetric scale **`1.00× → 2.00×`** | Gently discourages tabbing away to search |
| **90+ seconds** | **`50%` floor** (`0.50×`) | **`2.00×`** *(stacks with catch-up)* | Never auto-forfeits or kicks you out |

---

## Continuous Calibration Scoring Formula

Given interval `[L, H]` (`0 < L ≤ H`, width `w = log10(H / L) ≤ 3`), truth `T`, and prior community stats `(n, hits)` recorded **strictly before** your submission:

| Component | Formula | Purpose |
|---|---|---|
| **Prior Hit Rate** | `p = (hits + 1) / (n + 2)` | Laplace-smoothed crowd difficulty (`p = 0.5 → 2×` for first estimator) |
| **Precision Base** | `base = max(10, 100 - 30w)` | Narrow intervals earn up to `100`; max 3-decade intervals earn `10` |
| **Miss Distance** | `d = 0` on hit, else `log10` gap outside `[L, H]` | Scale-invariant error across millimeters to light-years |
| **Closeness Decay** | `closeness = exp(-d / 0.08)` | Smooth near-miss reward — no brutal cliff right outside the boundary |
| **Rarity Multiplier** | `multiplier = min(4, 1 + log2(1 / p))` | Up to **4×** for nailing questions that stump the crowd |
| **Overconfidence Penalty** | `penalty = min(30, 20d / (w + 0.5))` | Penalizes narrow wild misses harder on easy questions |
| **Raw Score** | `round(base · closeness · multiplier - penalty · max(p, 0.25))` | Frozen forever at submission time |

---

## Key Features & Craft

- **Fixed Non-Colliding Chart Colors:** In the 2-track Reveal plot, **Answer** is always green, **You** is always yellow (dark mode) / red (light mode), and **Community** stays calm neutral slate — with tap/hover inspection on all 24 geometric-midpoint histogram bins.
- **Post-Reveal Fermi Shortcuts:** Every one of the 49 questions reveals a concise 1-line mental-math derivation (`How to estimate it`) after you lock in.
- **Personal Calibration Profile:** Persistent Redis stats track your overall accuracy, average spread, low/high bias direction, and style (`Well-calibrated` / `Overconfident` / `Cautious`).
- **Subreddit Leaderboards & Share Scorecard:** Live **Today / This month / All-time** rankings scoped honestly to each subreddit, plus 1-tap Share copy with a selectable iframe fallback.
- **Accessible & Mobile-First:** Dual dark/light themes (`☀ / ☾`), WCAG keyboard slider controls (`Arrow` / `Shift+Arrow` / `Home` / `End`), `44 px` touch targets, `inputMode="decimal"` + mobile operator toolbar, and `prefers-reduced-motion` support.

---

## Moderator Guide

1. **Install** **Fermi Daily** on your subreddit — **Fermi Daily #1** is posted automatically via `onAppInstall`.
2. **Automatic Daily Posts:** Devvit Scheduler publishes the next sequential puzzle every day at `00:00 UTC` (`0 0 * * *`).
3. **On-Demand Publishing:** Open your subreddit's moderator menu (`...`) and choose:
   - **Create Fermi Daily Post (Pick Day)** — pick any day (`Day 1 – Day 7`) from the modal form.
   - **Create Next Fermi Daily Post** — immediately publish the next puzzle in sequence.

---

## Architecture & Privacy Compliance

- **100% Native Devvit Web:** Zero external network calls (`http` disabled), zero external font requests, zero inline HTML scripts, zero third-party analytics.
- **Built-in Subreddit Redis Only:** Stores only subreddit-scoped gameplay state (`fd:` namespace: user ID, cached Reddit username, frozen submissions, per-question start timestamps, aggregate 24-bin histograms, calibration stats, and sorted-set leaderboards).
- **Zero Spam:** Never posts comments or messages on behalf of users.

---

## Local Development & Verification

```bash
# Install dependencies
npm install

# Run full unit & adversarial test suite (35 tests across all 49 questions)
npm run test:unit

# Typecheck, lint, and build production client/server bundles
npm run test:types
npm run lint
npm run build

# Authenticate & playtest live on Reddit
npm run login
npm run dev

# Upload & publish via Devvit CLI
npm run deploy
npm run launch
```
