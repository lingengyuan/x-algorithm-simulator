# X Algorithm Simulator

Interactive simulator for the public X recommendation pipeline.

Pinned to [`xai-org/x-algorithm@e19d150`](https://github.com/xai-org/x-algorithm/tree/e19d150d054046b0df526ebd21ac50d818167626) · [简体中文](README.zh-CN.md)

## Overview

The simulator visualizes the published primary default path on deterministic local fixtures. It cannot predict production reach or engagement.

It covers the published source, filter, scoring, and ranking stages, plus fixture-only feed blending. It does not run model training or inference, remote retrieval and hydration services, production ad delivery, or notification filtering.

## Screenshots

Screenshots below come from the last full E2E run. More screenshots, the report, and traces are in [`artifacts/e2e`](artifacts/e2e).

| Page | Before | Current |
| --- | --- | --- |
| Output Explorer | <img src="docs/screenshots/before-analyzer-en.jpg" alt="Output Explorer before" width="420"> | <img src="artifacts/e2e/analyzer-en.png" alt="Output Explorer current" width="420"> |
| Ranking Simulator | <img src="docs/screenshots/before-simulator-en.jpg" alt="Ranking Simulator before" width="420"> | <img src="artifacts/e2e/for-you-en.png" alt="Ranking Simulator current" width="420"> |

## Features

- Step through source, filter, scoring, ranking, and feed-blending stages.
- Expand a ranked post to see up to three weighted contributions, each with an absolute share of at least 10%.
- Inspect 30 Phoenix output heads, ranking weights, filters, visibility, brand safety, and VMRanker DPP.
- Switch the UI between English and Chinese.

## Requirements

- Node.js `^20.19.0 || >=22.12.0` and npm, as required by Vite 7.
- ego lite and the `ego-browser` CLI for the end-to-end tests.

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
| `/` | Output Explorer: 30 Phoenix output heads on local fixtures |
| `/simulator` | Ranking Simulator: pipeline walkthrough and final feed |
| `/weights` | Weight Lab: compare fixture outputs and tune weights |
| `/history` | Analysis history stored in the browser |

## Project Structure

| File | Contents |
| --- | --- |
| [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) | Pinned commit and published defaults |
| [`src/core/pipeline.ts`](src/core/pipeline.ts) | Source, filter, scoring, ranking, and feed-blending path |
| [`src/core/feed.ts`](src/core/feed.ts) | `slot_spread` ad blending, brand safety, and feed modules |
| [`scripts/e2e.mjs`](scripts/e2e.mjs) | End-to-end checks, screenshot capture, and trace export |

## Simulator Scope

- The default ad blender is `slot_spread`: it reserves spaced ad slots, fills each pair with the nearest compatible posts, and truncates the page.
- Per-activity-state ad-load thinning and page-score ad-load tiers stay off because their parameter lists are empty. Even-spread ad load stays off because `rust_home_mixer_ads_user_load_even_spread` is `false`, and ads-only timelines stay off because `rust_home_mixer_enable_ads_only_timeline` is `false`.
- Brand-safety verdicts use the legacy path because `rust_home_mixer_ads_bs_v2_exp_enabled` is `false`.
- The non-NSFW-consumer soft-NSFW filter stays off because `rust_home_mixer_enable_non_nsfw_consumer_soft_nsfw_filter` is `false`. The shared `SoftNsfwLabelHydrator` serves both soft-NSFW filters.
- The organic same-author ad filter stays off because `rust_home_mixer_enable_organic_same_author_ad_filter` is `false`.
- `post_video` and `grok_analyze` weights stay at `0.0`; `share_via_copy_link` uses its published weight `20`. `completion` also stays at `0.0` and multiplies the video-continuation term instead of adding a separate term. The video carousel and its CTR model are off; the popular-video carousel source and its popular-only restriction stay off too. Carousel backoff is inert because its ignored count is `0`.
- Value-model scoring uses `rust_home_mixer_value_model_mode = weighted`; the `multiplicative` path and its not-dwelled power terms are not modeled. Class-factor overrides stay unset because all four factors default to `-1`.
- The teacher-score side effect is enabled by default; it reuses served posts' Phoenix scores and writes external caches, so the simulator records the checkpoint without executing it.
- Author cold-start boost considers only posts whose language the viewer understands; the fixture viewer understands `en`, and textless codes stay eligible. The gate is `rust_home_mixer_enable_viewer_cold_start_boost`.
- Immersive author and post engagement counts are enabled because `rust_home_mixer_enable_immersive_engagement_counts` is `true`; they hydrate counts for video candidates and cached request entries. The simulator shows both hydrators but writes no cache. The request cache and ranker requests keep followed users at size `0`; shadow traffic sizes `Experiment7Fou` at `768`. VMRanker continuous inputs stay empty because `rust_home_mixer_vm_ranker_continuous_indices` defaults to `[]`.
- `vm-ranker/params.rs` enables value-model computation and user debiasing, sets video-continuation and profile-visit weights to `0.005` and `0.01`, and configures DPP window half distance `2.5` and SID lambda `0.5`. The window stays off because `rust_home_mixer_vm_ranker_dpp_window` is `0`. Default requests send cached weighted scores and do not request top heads, so VMRanker still uses the Home Mixer weighted score and skips head recomputation and debiasing.
- Home Mixer fusion weights for the home excursion heads stay `0.0`; the VMRanker service weights do not apply on the cached-score path. VMRanker post-topic and recent-view inputs stay off because `rust_home_mixer_vm_ranker_send_post_topics` is `false`. DPP-history inputs stay off because `rust_home_mixer_vm_ranker_send_dpp_history` is `false`. Engagement-ineligible and negative-sentiment labels are sent for the top candidates because `rust_home_mixer_vm_ranker_send_engagement_ineligible` is `true`. VMRanker drops reply, share, and click heads for candidates flagged ineligible in the experiment payload because `rust_home_mixer_vm_ranker_exclude_ineligible_engagement_heads` is `true`; local fixtures carry no experiment payload, so no head is dropped. Phoenix-side VMRanker ranking stays off because `rust_home_mixer_enable_ranker_vm_rank` is `false`.
- The public repository omits `xai_post_text`, so local multilingual tokenization may differ from production.

## Development and Testing

Run ESLint, TypeScript, the production build, and the ego-browser E2E suite:

```bash
npm run check
```

The E2E runner starts a preview server on port `4173`. Results, screenshots, and compressed pipeline traces (`.json.gz`) go to `artifacts/e2e/`. Each trace records the input fixtures, the request context, and the weights.

Run the E2E suite alone with `npm run test:e2e`, or the DOM recovery scenario with `npm run test:dom-recovery`.

## Maintenance

Update the snapshot and implementation together, and pin upstream changes to a specific commit. Keep these behaviors when changing the pipeline:

- The default path reuses Home Mixer weighted scores in VMRanker.
- Topic requests skip DPP.
- Remote retrieval, embeddings, and Thompson draws use repeatable local fixtures.

Daily upstream checks run in the [`monitor-upstream`](.github/workflows/monitor-upstream.yml) workflow.

## License

[MIT](LICENSE)
