# X 算法模拟器

用于交互式理解 X 公开推荐流程的本地模拟器。

固定在 [`xai-org/x-algorithm@c0101e4`](https://github.com/xai-org/x-algorithm/tree/c0101e4d732a6dd950a7eddcb428405a01565365) · [English](README.md)

## 项目说明

项目在确定性本地测试数据上运行公开的 Home Mixer 主默认路径，展示召回、过滤、评分、重排与混排阶段，不执行真实模型推理、远端服务或生产广告投放。

## 界面对比

下表截图来自完整端到端测试。更多截图、报告和压缩流程记录见 [`artifacts/e2e`](artifacts/e2e)。

| 页面 | 之前 | 当前 |
| --- | --- | --- |
| 发帖测试 | <img src="docs/screenshots/before-analyzer-zh.jpg" alt="发帖测试之前" width="420"> | <img src="artifacts/e2e/analyzer-zh.png" alt="发帖测试当前" width="420"> |
| 排序模拟器 | <img src="docs/screenshots/before-simulator-zh.jpg" alt="排序模拟器之前" width="420"> | <img src="artifacts/e2e/for-you-zh.png" alt="排序模拟器当前" width="420"> |

## 功能特性

- **交互式 For You 信息流闭环。** 对信息流帖子执行点赞、不感兴趣、关注、静音、屏蔽操作，点击「刷新下一刷」进入第 N 轮去重与重排，并支持一键重置会话。
- **五阶段链路步进器。** 在召回、过滤、评分、重排、混排五个阶段间直接跳转，支持播放、暂停、重播与跳至结果，或开启「显示全部 Rust 节点」查看空操作节点。
- **查看者画像编辑器。** 实时调整关注列表、静音/屏蔽账号、中英文静音关键词、理解语言（`en`、`zh`）、NSFW 消费偏好、粉丝数及视频过滤偏好。
- **帖子诊断检查器。** 点击任意帖子即可查看召回来源、过滤去向、可见性判定、品牌安全等级、评分拆解、主要贡献输出头与 Phoenix 关键预测概率。
- **实时过滤开关与快速发帖。** 支持逐项启用或关闭过滤器、展开被过滤帖子列表，并通过快速发帖栏向候选池注入自定义帖子。
- **跨页面联动流程。** 在发帖测试页（`/analyzer`）生成或对比帖子后直接「投入排序模拟器试跑」，或在权重实验室（`/weights`）调参并同步查看跨页自定义权重横幅与排序变化。
- **统一加权评分引擎。** 发帖测试、权重实验室与排序模拟器共用同一套 `computeWeightedScore` 计算逻辑和 30 个 Phoenix 输出头。
- **双语语料与精简 JSON 导出。** 支持中英文界面与双语测试帖子切换，导出的流程追踪 JSON 自动剥离 1024 维向量与各步骤中间快照。

## 环境要求

- Node.js `^20.19.0 || >=22.12.0` 和 npm，这是 Vite 7 的要求。
- 端到端测试需要 ego lite 和 `ego-browser` CLI。

项目不需要环境变量、凭据或外部服务。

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
| `/` | 排序模拟器（别名 `/simulator`）：交互式信息流、五阶段流水线回放、查看者画像编辑与流程 JSON 导出 |
| `/analyzer` | 发帖测试：单帖分析与多帖对比，覆盖 30 个 Phoenix 输出头、加权拆解与投入模拟器试跑 |
| `/weights` | 权重实验室：调节 Home Mixer 权重、多样性、关注外与 VMRanker 参数，查看实时排序与预设管理 |
| `/history` | 分析历史：保存浏览器本地的单帖、对比与模拟记录，支持重新加载到发帖测试或模拟器 |

## 项目结构

| 文件 | 内容 |
| --- | --- |
| [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) | 固定的上游提交与公开默认参数 |
| [`src/utils/scoring.ts`](src/utils/scoring.ts) | 统一的 `computeWeightedScore`、Phoenix 输出头元数据与模拟分数生成 |
| [`src/core/pipeline.ts`](src/core/pipeline.ts) | 召回、水合、过滤、评分与混排流水线 |
| [`src/core/feed.ts`](src/core/feed.ts) | `slot_spread` 广告混排、品牌安全与信息流模块 |
| [`src/data/mockTweets.ts`](src/data/mockTweets.ts) | 中英文双语测试语料、运行场景与默认查看者画像 |
| [`scripts/e2e.mjs`](scripts/e2e.mjs) | 端到端浏览器检查、截图采集与流程校验 |

## 模拟范围

- **召回与预算。** 基于确定性本地测试数据模拟 Thunder、热门帖子、Simclusters、Phoenix、Phoenix 话题与缓存帖子（>= 500 条启用缓存路径），并由 `FairShareRankingFilter` 执行 2,800 条评分预算截断。
- **过滤与可见性。** 覆盖时效、静音关键词、静音/屏蔽作者、已读与已服务历史（上限 100 个 ID，排除视频轮播历史）、`NonNsfwConsumerSoftNsfwFilter`、`OrganicSameAuthorAdFilter` 与可见性判定。
- **评分与 VMRanker。** 使用公开 Home Mixer 权重（默认 `share_via_copy_link = 20`、`post_video = 0`、`grok_analyze = 0`、`completion = 0`），应用基于查看者理解语言的冷启动加权、作者多样性衰减、关注外系数及 VMRanker DPP（`theta = 0.65`，话题请求自动跳过）。
- **混排。** 默认采用 `slot_spread` 广告混排，在 legacy 品牌安全路径下避免广告紧邻 `medium_risk` / `high_risk` 帖子，并插入推荐关注与提示模块。

## 开发与测试

运行 ESLint、TypeScript、生产构建和 ego-browser 端到端测试：

```bash
npm run check
```

测试脚本在 `4173` 端口启动预览服务，并将报告、截图和压缩流程记录（`.json.gz`）写入 `artifacts/e2e/`。

- `npm run test:e2e`：运行完整端到端测试。
- `npm run test:fast`（或 `npm run check:fast`）：运行快速冒烟测试。
- `npm run test:dom-recovery`：运行页面翻译器 DOM 恢复专项测试。

## 维护指南

上游变更需将 [`src/data/upstreamSnapshot.ts`](src/data/upstreamSnapshot.ts) 与流水线实现同步更新并固定到具体提交。[`monitor-upstream`](.github/workflows/monitor-upstream.yml) 工作流每日检查上游提交。

## 许可证

[MIT](LICENSE)
