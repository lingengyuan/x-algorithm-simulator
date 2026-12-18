# X Algorithm Simulator

Interactive local simulator for the public X recommendation pipeline.

Pinned to [`xai-org/x-algorithm@309040d`](https://github.com/xai-org/x-algorithm/tree/309040d8cd96f381f322f477d33d231975821a98) · [简体中文](README.zh-CN.md)

## Overview

The simulator runs the published primary Home Mixer path on deterministic bilingual local fixtures. It models retrieval, filtering, scoring, DPP reranking, and ad blending in the browser, and does not run production model inference, remote services, or live ad delivery.

## Screenshots

Current screenshots come from the full E2E run. Additional screenshots and `report.json` live in [`artifacts/e2e`](artifacts/e2e); compressed `.json.gz` traces are written locally during E2E runs and gitignored.

| Page | Before | Current |
| --- | --- | --- |
| Post Lab | <img src="docs/screenshots/before-analyzer-en.jpg" alt="Post Lab before" width="420"> | <img src="artifacts/e2e/analyzer-en.png" alt="Post Lab current" width="420"> |
| For You Simulator | <img src="docs/screenshots/before-simulator-en.jpg" alt="For You Simulator before" width="420"> | <img src="artifacts/e2e/for-you-en.png" alt="For You Simulator current" width="420"> |

## Features

- **Interactive For You feed loop.** Trigger Like, Not Interested, Follow, Mute, and Block actions on ranked posts, advance across refresh rounds (`Next Refresh`), and reset the session cleanly.
- **5-stage pipeline stepper.** Jump directly across Retrieval, Filtering, Scoring, Reranking, and Blending, step with Play/Pause/Restart, or toggle `Show all Rust nodes` to inspect no-op nodes.
- **Viewer Persona editor.** Edit followed authors, muted and blocked accounts, English/CJK muted keywords, understood languages (`en`, `zh`), NSFW consumption mode, follower count, and video preferences.
- **Post Diagnostic Inspector.** Inspect retrieval sources, filter fate, visibility verdict, brand-safety rating, score breakdown, top contributing heads, and Phoenix predictions on any post.
- **Live filter toggles and Quick Compose.** Toggle individual filters on or off, expand dropped posts per filter, and inject custom posts into the candidate pool.
- **Cross-page Post Lab and Weight Lab flow.** Draft or compare posts on `/analyzer` and inject them into `/`, or tune fusion weights on `/weights` and see active weight banners and live deltas across pages.
- **Unified scoring engine.** `computeWeightedScore` drives Post Lab, Weight Lab, and the For You Simulator from the same Home Mixer fusion formula and 31 Phoenix output heads.
- **Bilingual corpus and lean trace export.** Switch UI and fixtures between English and Chinese, and export compact pipeline JSON traces without 1024-dim embeddings, duplicate `candidateScores`, or per-step candidate snapshots.

## Requirements

- Node.js `^20.19.0 || >=22.12.0` and npm (required by Vite 7).
- ego lite and the `ego-browser` CLI for local E2E tests.

No credentials or external services are required. Static subpath builds optionally accept `VITE_BASE_PATH` (default `/`); SPA rewrite configs are included in [`vercel.json`](vercel.json) and [`public/_redirects`](public/_redirects).

## Quick Start

```bash
git clone https://github.com/lingengyuan/x-algorithm-simulator.git
cd x-algorithm-simulator
npm install
npm run dev
```

Open `http://localhost:5173`.

## Routes

| Path | Page |
| --- | --- |
| `/` | For You Simulator (alias: `/simulator`): interactive timeline, 5-stage pipeline stepper, persona editor, quick compose, and JSON trace export |
| `/analyzer` | Post Lab: single-post and side-by-side comparison across 31 Phoenix outputs (including all 5 negative signals) with weighted breakdown and simulator injection |
| `/weights` | Weight Lab: tune Home Mixer weights, diversity, OON, and VMRanker parameters with pipeline-filtered live ranking, baseline pinning, and presets |
| `/history` | Analysis History: saved single, compare, and ranking runs in browser storage with reload into Post Lab or Simulator |

## Project Structure

| File | Contents |
| --- | --- |
| [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) | Pinned upstream commit and active Home Mixer / VMRanker defaults |
| [`src/hooks/useSimulator.tsx`](src/hooks/useSimulator.tsx) | Shared cross-page state for weights, viewer persona, filters, custom posts, and refresh rounds |
| [`src/utils/scoring.ts`](src/utils/scoring.ts) | Unified `computeWeightedScore`, calibrated Phoenix fixture generator, and head labels |
| [`src/core/pipeline.ts`](src/core/pipeline.ts) | Source, hydrator, filter, scorer, and feed-blending pipeline |
| [`src/core/feed.ts`](src/core/feed.ts) | `slot_spread` ad blending, brand safety, and feed modules |
| [`src/data/mockTweets.ts`](src/data/mockTweets.ts) | Bilingual (`en` / `zh`) fixture corpus, scenarios, and default viewer profile |
| [`scripts/e2e.mjs`](scripts/e2e.mjs) | End-to-end browser verification, screenshot capture, and trace checks |

## Simulator Scope

- **Retrieval and budget.** Deterministic local fixtures model Thunder, Popular Posts, Simclusters (topic/embedding similarity), Phoenix, Phoenix Topics, and Cached Posts (>= 500 cached posts), with `FairShareRankingFilter` enforcing the 2,800-post scoring budget.
- **Filtering and visibility.** Covers age, English/CJK muted keywords, mute/block, already-seen and served history (`100` IDs max, excluding video-carousel history), `NonNsfwConsumerSoftNsfwFilter` (disabled by published default), `OrganicSameAuthorAdFilter`, and visibility rules.
- **Scoring and VMRanker.** Applies published Home Mixer weights (`share_via_copy_link = 20`, `bidirectional_follow_reply_boost = 15`, `quote = 7`, `post_video = 25`, `not_interested = -61.8`, `grok_analyze = 0`, `completion = 0`, `future_time_5m = 0` by default; `completion` boosts >30s videos when raised above `0`), viewer-language-aware cold-start boost, author diversity decay, OON scaling, pre-DPP VMRanker content deduplication (original/quoted post ID, media ID, and MD5), top-head selection that keeps at least one positive head, and VMRanker DPP (`theta = 0.65`, skipped on topic requests).
- **Blending.** Uses `slot_spread` ad placement avoiding adjacent `medium_risk` / `high_risk` (and `unspecified` for `low`/`ias` ads) posts under legacy brand-safety verdicts, plus Who-to-Follow and Prompt modules.

## Development and Testing

```bash
npm run lint          # ESLint across src/ and scripts/
npm run build         # TypeScript check (tsc -b) + Vite production build
npm run preview       # Preview dist/ locally
npm run check         # lint + build + full ego-browser E2E suite
```

Additional E2E commands (preview server starts on port `4173` and writes reports/screenshots to `artifacts/e2e/`; local `.json.gz` traces are gitignored):

- `npm run test:e2e` (alias: `npm test`): run the full E2E suite.
- `npm run test:fast` (or `npm run check:fast`): run the fast smoke subset.
- `npm run test:dom-recovery`: run the page-translator DOM recovery suite.

GitHub Actions [`ci.yml`](.github/workflows/ci.yml) runs `npm run lint` and `npm run build` on pushes to `main` and pull requests.

## Maintenance

Update [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) and the pipeline implementation together, pinned to a specific commit. Daily upstream checks run in [`monitor-upstream.yml`](.github/workflows/monitor-upstream.yml) and filter commits to modeled upstream paths (`home-mixer/`, `vm-ranker/`, `candidate-pipeline/`, `thunder/`, `phoenix/`).

## License

[MIT](LICENSE)
