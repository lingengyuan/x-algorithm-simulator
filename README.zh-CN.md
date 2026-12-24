# X 算法模拟器

用于交互式理解 X 公开推荐流程的本地模拟器。

固定在 [`xai-org/x-algorithm@7e15606`](https://github.com/xai-org/x-algorithm/tree/7e15606a396122627075f34345461fa9090c8ac2) · [English](README.md)

## 项目说明

项目在确定性中英文双语本地数据上运行公开的 Home Mixer 主默认路径，在浏览器内模拟召回、过滤、评分、DPP 重排与广告混排，不执行真实模型推理、远端服务或线上广告投放。

## 界面对比

当前截图来自完整端到端测试。更多截图与 `report.json` 位于 [`artifacts/e2e`](artifacts/e2e)；压缩流程轨迹（`.json.gz`）仅在本地运行 E2E 时生成并已加入 `.gitignore`。

| 页面 | 之前 | 当前 |
| --- | --- | --- |
| 发帖测试 | <img src="docs/screenshots/before-analyzer-zh.jpg" alt="发帖测试之前" width="420"> | <img src="artifacts/e2e/analyzer-zh.png" alt="发帖测试当前" width="420"> |
| 排序模拟器 | <img src="docs/screenshots/before-simulator-zh.jpg" alt="排序模拟器之前" width="420"> | <img src="artifacts/e2e/for-you-zh.png" alt="排序模拟器当前" width="420"> |

## 功能特性

- **交互式 For You 信息流闭环。** 对排序后的帖子执行点赞、不感兴趣、关注、静音、屏蔽操作，点击「刷新下一刷」进入下一轮去重与重排，并支持一键重置会话。
- **五阶段链路步进器。** 在召回、过滤、评分、重排、混排五个阶段间直接跳转，支持播放、暂停、重播与跳至结果，或开启「显示全部 Rust 节点」查看空操作节点。
- **查看者画像编辑器。** 实时调整关注列表、静音/屏蔽账号、中英文静音关键词、理解语言（`en`、`zh`）、NSFW 消费偏好、粉丝数及视频过滤偏好。
- **帖子诊断检查器。** 点击任意帖子即可查看召回来源、过滤去向、可见性判定、品牌安全等级、评分拆解、主要贡献输出头与 Phoenix 关键预测概率。
- **实时过滤开关与快速发帖。** 支持逐项启用或关闭过滤器、展开被过滤帖子列表，并通过快速发帖栏向候选池注入自定义帖子。
- **跨页面联动流程。** 在发帖测试页（`/analyzer`）生成或对比帖子后直接「投入排序模拟器试跑」，或在权重实验室（`/weights`）调参并跨页同步查看自定义权重横幅与排序变化。
- **统一加权评分引擎。** 发帖测试、权重实验室与排序模拟器共用同一套 `computeWeightedScore` 计算逻辑与 31 个 Phoenix 输出头。
- **双语语料与精简 JSON 导出。** 支持中英文界面与双语测试帖子切换，导出的流程追踪 JSON 自动剥离 1024 维向量、重复 `candidateScores` 与各步骤中间快照。

## 环境要求

- Node.js `^20.19.0 || >=22.12.0` 和 npm（Vite 7 要求）。
- 本地运行端到端测试需要 ego lite 和 `ego-browser` CLI。

项目不需要凭据或外部服务。子路径静态部署可选设置 `VITE_BASE_PATH`（默认 `/`）；SPA 路由重写配置见 [`vercel.json`](vercel.json) 与 [`public/_redirects`](public/_redirects)。

## 快速开始

```bash
git clone https://github.com/lingengyuan/x-algorithm-simulator.git
cd x-algorithm-simulator
npm install
npm run dev
```

打开 `http://localhost:5173`。

## 页面入口

| 路径 | 页面 |
| --- | --- |
| `/` | 排序模拟器（别名 `/simulator`）：交互式信息流、五阶段流水线步进、查看者画像编辑、快速发帖与流程 JSON 导出 |
| `/analyzer` | 发帖测试：单帖分析与多帖对比，覆盖 31 个 Phoenix 输出（含全部 5 个负向信号）、加权拆解与投入模拟器试跑 |
| `/weights` | 权重实验室：调节 Home Mixer 权重、多样性、关注外与 VMRanker 参数，支持带过滤实时排序、基准固定与预设管理 |
| `/history` | 分析历史：保存浏览器本地的单帖、对比与模拟记录，支持重新加载到发帖测试或投入模拟器 |

## 项目结构

| 文件 | 内容 |
| --- | --- |
| [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) | 固定的上游提交与已启用的 Home Mixer / VMRanker 默认参数 |
| [`src/hooks/useSimulator.tsx`](src/hooks/useSimulator.tsx) | 跨页面共享的权重、查看者画像、过滤器开关、自定义帖子与刷新轮次状态 |
| [`src/utils/scoring.ts`](src/utils/scoring.ts) | 统一的 `computeWeightedScore`、校准后的 Phoenix 模拟输出生成与标签定义 |
| [`src/core/pipeline.ts`](src/core/pipeline.ts) | 召回、水合、过滤、评分与混排流水线 |
| [`src/core/feed.ts`](src/core/feed.ts) | `slot_spread` 广告混排、品牌安全与信息流模块 |
| [`src/data/mockTweets.ts`](src/data/mockTweets.ts) | 中英文双语测试语料、运行场景与默认查看者画像 |
| [`scripts/e2e.mjs`](scripts/e2e.mjs) | 端到端浏览器检查、截图采集与流程校验 |

## 模拟范围

- **召回与预算。** 基于确定性本地数据模拟 Thunder、热门帖子、Simclusters（话题/向量相似度）、Phoenix、Phoenix 话题与缓存帖子（>= 500 条启用缓存路径），由 `FairShareRankingFilter` 执行 2,800 条评分预算截断。
- **过滤与可见性。** 覆盖时效、中英文静音关键词、静音/屏蔽作者、已读与已服务历史（上限 100 个 ID，排除视频轮播历史）、`NonNsfwConsumerSoftNsfwFilter`（公开默认关闭）、`OrganicSameAuthorAdFilter` 与可见性判定。
- **评分与 VMRanker。** 使用公开 Home Mixer 权重（默认 `share_via_copy_link = 20`、`bidirectional_follow_reply_boost = 15`、`quote = 7`、`post_video = 25`、`not_interested = -61.8`、`grok_analyze = 0`、`completion = 0`、`future_time_5m = 0`；将 `completion` 调大于 `0` 后对 >30 秒视频生效），应用基于查看者理解语言的冷启动加权、作者多样性衰减、关注外系数、DPP 前 VMRanker 内容去重（原帖/引用帖 ID、媒体 ID 与 MD5）、至少保留一个正向头的主要贡献头选择及 VMRanker DPP（`theta = 0.65`，话题请求自动跳过）。
- **混排。** 默认采用 `slot_spread` 广告混排，在 legacy 品牌安全路径下避免广告紧邻 `medium_risk` / `high_risk`（以及 `low`/`ias` 广告紧邻 `unspecified`）帖子，并插入推荐关注与提示模块。

## 开发与测试

```bash
npm run lint          # 校验 src/ 与 scripts/
npm run build         # TypeScript 检查（tsc -b）+ Vite 生产构建
npm run preview       # 本地预览 dist/
npm run check         # lint + build + 完整 ego-browser 端到端测试
```

其余端到端测试命令（预览服务启动在 `4173` 端口，报告与截图写入 `artifacts/e2e/`；本地 `.json.gz` 轨迹已忽略）：

- `npm run test:e2e`（别名 `npm test`）：运行完整端到端测试。
- `npm run test:fast`（或 `npm run check:fast`）：运行快速冒烟测试。
- `npm run test:dom-recovery`：运行页面翻译器 DOM 恢复专项测试。

GitHub Actions [`ci.yml`](.github/workflows/ci.yml) 在推送到 `main` 和发起 PR 时自动执行 `npm run lint` 与 `npm run build`。

## 维护指南

上游变更需将 [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) 与流水线实现同步更新并固定到具体提交。[`monitor-upstream.yml`](.github/workflows/monitor-upstream.yml) 每日检查上游提交，并自动过滤仅改动建模路径（`home-mixer/`、`vm-ranker/`、`candidate-pipeline/`、`thunder/`、`phoenix/`）之外的提交。

## 许可证

[MIT](LICENSE)
