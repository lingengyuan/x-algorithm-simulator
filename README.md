# X Algorithm Simulator

Interactive simulator for the public X recommendation pipeline.

Pinned to [`xai-org/x-algorithm@c0101e4`](https://github.com/xai-org/x-algorithm/tree/c0101e4d732a6dd950a7eddcb428405a01565365) · [简体中文](README.zh-CN.md)

## Overview

The simulator runs the published primary Home Mixer path on deterministic local fixtures. It illustrates retrieval, filtering, scoring, reranking, and feed blending, and does not run model inference, remote services, or production ad delivery.

## Screenshots

Screenshots below come from the full E2E run. Additional screenshots, the report, and compressed traces live in [`artifacts/e2e`](artifacts/e2e).

| Page | Before | Current |
| --- | --- | --- |
| Post Lab | <img src="docs/screenshots/before-analyzer-en.jpg" alt="Post Lab before" width="420"> | <img src="artifacts/e2e/analyzer-en.png" alt="Post Lab current" width="420"> |
| For You Simulator | <img src="docs/screenshots/before-simulator-en.jpg" alt="For You Simulator before" width="420"> | <img src="artifacts/e2e/for-you-en.png" alt="For You Simulator current" width="420"> |

## Features

- **Interactive For You feed loop.** Trigger Like, Not Interested, Follow, Mute, and Block actions on timeline posts, advance across refresh rounds (`Next Refresh`), and reset the session cleanly.
- **5-stage pipeline stepper.** Jump between Retrieval, Filtering, Scoring, Reranking, and Blending, replay steps with Play/Pause/Restart, or toggle `Show all Rust nodes` to inspect no-op stages.
- **Viewer Persona editor.** Edit followed authors, muted and blocked users, English/CJK muted keywords, understood languages (`en`, `zh`), NSFW consumption mode, follower count, and video preferences.
- **Post Diagnostic Inspector.** Inspect any post's retrieval sources, filter fate, visibility verdict, brand-safety rating, score breakdown, top contributing heads, and Phoenix predictions.
- **Live filter toggles and Quick Compose.** Toggle individual filters on or off, expand dropped posts per filter, and inject custom posts directly into the candidate pool.
- **Cross-page Post Lab and Weight Lab flow.** Draft or compare posts on `/analyzer` and inject them into the simulator (`Inject into For You Simulator`), or tune fusion weights on `/weights` and observe the active banner and score deltas across pages.
- **Unified scoring engine.** `computeWeightedScore` drives Post Lab, Weight Lab, and the Ranking Simulator from the same Home Mixer fusion formula and 30 Phoenix output heads.
- **Bilingual corpus and lean trace export.** Switch UI and fixture content between English and Chinese, and export compact pipeline JSON traces without 1024-dim embeddings or per-step candidate snapshots.

## Requirements

- Node.js `^20.19.0 || >=22.12.0` and npm, as required by Vite 7.
- ego lite and the `ego-browser` CLI for end-to-end tests.

No environment variables, credentials, or external services are required.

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
| `/` | For You Simulator (alias: `/simulator`): interactive timeline, 5-stage pipeline walkthrough, persona editor, and JSON trace export |
| `/analyzer` | Post Lab: single-post and side-by-side comparison across 30 Phoenix heads with weighted score breakdown and simulator injection |
| `/weights` | Weight Lab: tune Home Mixer weights, diversity, OON, and VMRanker parameters with live ranking deltas and presets |
| `/history` | Analysis History: saved single, compare, and ranking runs in browser storage with reload into Post Lab or Simulator |

## Project Structure

| File | Contents |
| --- | --- |
| [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) | Pinned commit and published Home Mixer / VMRanker defaults |
| [`src/utils/scoring.ts`](src/utils/scoring.ts) | Unified `computeWeightedScore`, Phoenix head metadata, and synthetic output generator |
| [`src/core/pipeline.ts`](src/core/pipeline.ts) | Source, hydrator, filter, scorer, and feed-blending pipeline |
| [`src/core/feed.ts`](src/core/feed.ts) | `slot_spread` ad blending, brand safety, and feed modules |
| [`src/data/mockTweets.ts`](src/data/mockTweets.ts) | Bilingual (`en` / `zh`) fixture corpus, scenarios, and default viewer profile |
| [`scripts/e2e.mjs`](scripts/e2e.mjs) | End-to-end browser verification, screenshot capture, and trace checks |

## Simulator Scope

- **Retrieval and budget.** Deterministic local fixtures model Thunder, Popular Posts, Simclusters, Phoenix, Phoenix Topics, and Cached Posts (>= 500 cached posts), with `FairShareRankingFilter` enforcing the 2,800-post scoring budget.
- **Filtering and visibility.** Includes age, muted-keyword, mute/block, already-seen / served-history (`100` IDs max, excluding video-carousel history), `NonNsfwConsumerSoftNsfwFilter`, `OrganicSameAuthorAdFilter`, and visibility rules.
- **Scoring and VMRanker.** Computes weighted scores using published Home Mixer weights (`share_via_copy_link = 20`, `post_video = 0`, `grok_analyze = 0`, `completion = 0` by default), applies viewer-language-aware cold-start boost, author diversity decay, OON scaling, and VMRanker DPP (`theta = 0.65`, skipped on topic requests).
- **Blending.** Uses `slot_spread` ad placement avoiding adjacent `medium_risk` / `high_risk` posts under legacy brand-safety verdicts, plus Who-to-Follow and Prompt modules.

## Development and Testing

Run ESLint, TypeScript, the production build, and the ego-browser E2E suite:

```bash
npm run check
```

The E2E runner starts a preview server on port `4173` and writes reports, screenshots, and compressed pipeline traces (`.json.gz`) to `artifacts/e2e/`.

- `npm run test:e2e`: run the full E2E suite.
- `npm run test:fast` (or `npm run check:fast`): run the fast smoke subset.
- `npm run test:dom-recovery`: run the page-translator DOM recovery suite.

## Maintenance

Update [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) and the pipeline implementation together, pinned to a specific commit. Daily upstream checks run in [`monitor-upstream`](.github/workflows/monitor-upstream.yml).

## License

[MIT](LICENSE)
