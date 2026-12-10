import type {
  AdFixture,
  FilterContext,
  RankingScenario,
  RelatedPostFixture,
  TweetCandidate,
  TweetInput,
  ViewerProfile,
} from '@/core/types';
import { FILTER_DEFAULTS, RANKING_CONSTANTS } from '@/data/upstreamSnapshot';
import {
  createSeededRandom,
  hashString,
  simulatePhoenixScores,
  type ViewerBias,
} from '@/utils/scoring';
import { generateSnowflakeIdFromAge } from '@/utils/snowflake';

const CURRENT_USER_ID = '999';

interface AuthorFixture {
  id: string;
  name: string;
  nameZh: string;
  followers: number;
  verified: boolean;
  avatar: string;
  nsfwAuthor?: boolean;
}

const AUTHORS: readonly AuthorFixture[] = [
  { id: '101', name: 'Tech News', nameZh: '科技前沿报', followers: 1_500_000, verified: true, avatar: '🤖' },
  { id: '102', name: 'Sarah Dev', nameZh: '莎拉工程笔记', followers: 45_000, verified: true, avatar: '👩‍💻' },
  { id: '103', name: 'AI Researcher', nameZh: 'AI 研究员林博士', followers: 250_000, verified: true, avatar: '🧪' },
  { id: '104', name: 'Alex Chen', nameZh: '陈晨吐槽号', followers: 1_200, verified: false, avatar: '👤' },
  { id: '105', name: 'Startup Founder', nameZh: '创业手记', followers: 85_000, verified: true, avatar: '🚀' },
  { id: '106', name: 'Crypto Analyst', nameZh: '链上观察员', followers: 500_000, verified: false, avatar: '📈' },
  { id: '107', name: 'Designer Pro', nameZh: '交互设计志', followers: 120_000, verified: true, avatar: '🎨' },
  { id: '108', name: 'Data Scientist', nameZh: '数据科学周刊', followers: 75_000, verified: true, avatar: '📊' },
  { id: '109', name: 'Meme Lab', nameZh: '梗图制造局', followers: 350_000, verified: false, avatar: '😂' },
  { id: '110', name: 'Indie Builder', nameZh: '独立开发日记', followers: 640, verified: false, avatar: '🧰' },
  { id: '111', name: 'Coldstart Maker', nameZh: '冷启动极客', followers: 600, verified: false, avatar: '🌱' },
  { id: '112', name: 'Frontier Lab', nameZh: '前沿智能实验室', followers: 3_200_000, verified: true, avatar: '🧬' },
  { id: '113', name: 'Sports Pulse', nameZh: '体育赛事速递', followers: 420_000, verified: true, avatar: '⚽' },
  { id: '114', name: 'Science Digest', nameZh: '科学探索简报', followers: 180_000, verified: true, avatar: '🔭' },
  { id: '115', name: 'DevTools Weekly', nameZh: '开发工具精选', followers: 28_000, verified: true, avatar: '🛠️' },
  { id: '116', name: 'Nightly Culture', nameZh: '夜间文化志', followers: 95_000, verified: false, avatar: '🌙', nsfwAuthor: true },
  { id: '14160928', name: 'News Anchor', nameZh: '全球新闻播报', followers: 2_000_000, verified: true, avatar: '📺' },
  { id: CURRENT_USER_ID, name: 'You', nameZh: '你自己', followers: 3_200, verified: false, avatar: '🙂' },
];

export const DEFAULT_FOLLOWED_AUTHOR_IDS = ['101', '102', '103', '105', '107', '110', '112', '115'] as const;
const FOLLOWED_AUTHOR_SET = new Set<string>(DEFAULT_FOLLOWED_AUTHOR_IDS);
const IN_NETWORK_AUTHORS = AUTHORS.filter((author) =>
  author.id === CURRENT_USER_ID || FOLLOWED_AUTHOR_SET.has(author.id)
);
const OUT_OF_NETWORK_AUTHORS = AUTHORS.filter((author) =>
  author.id !== CURRENT_USER_ID && !FOLLOWED_AUTHOR_SET.has(author.id)
);

export const TOPICS = {
  scienceTechnology: '1000000000000000001',
  entertainment: '1000000000000000002',
  businessFinanceCategory: '1000000000000000003',
  ai: '1925953013547450368',
  software: '1925953040130953216',
  businessFinance: '1925949659857530880',
  crypto: '1925949693290295298',
  moviesTv: '1925949788068909057',
  news: '1925949634972626944',
  mentalHealth: '1925953421338726400',
} as const;

interface TweetContentFixture {
  content: string;
  contentZh: string;
  hasImage: boolean;
  hasVideo: boolean;
  videoDurationMs?: number;
  topicHint?: string;
  languageCode?: string;
  softNsfwHint?: boolean;
  graphicViolence?: boolean;
  visibilityHint?: 'geo_denied' | 'protected_author' | 'stale' | 'exclusive';
}

const TWEET_CONTENTS: readonly TweetContentFixture[] = [
  {
    content: 'Just shipped our v2 inference router! Latency dropped 42% in production. Architecture notes here: https://example.dev/router',
    contentZh: '刚上线 v2 推理路由！线上延迟直接降了 42%，架构拆解见链接：https://example.dev/router',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Breaking: Major cloud providers announced unified OpenTelemetry metrics across managed GPU clusters.',
    contentZh: '快讯：多家云厂商联合宣布在托管 GPU 集群中原生支持统一 OpenTelemetry 指标标准。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.news,
  },
  {
    content: 'The real leverage of AI agents is turning 4-hour debugging loops into 10-minute verifications. What bottleneck did AI unlock for you?',
    contentZh: 'AI Agent 真正的杠杆，是把 4 小时的排障变成 10 分钟验证。它帮你打通了哪个卡点？',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Full walkthrough: building a two-tower recommendation ranker from scratch in Rust + PyTorch.',
    contentZh: '完整视频教程：用 Rust + PyTorch 从零手写双塔召回与推荐排序系统。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 270_000,
    topicHint: TOPICS.ai,
  },
  {
    content: 'This chart tracks ocean heat anomalies over 40 years and why grid storage investment is accelerating.',
    contentZh: '这张图展示了近 40 年海洋热含量异常曲线，以及为什么电网储能投资正在加速。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.scienceTechnology,
  },
  {
    content: 'I reviewed 100 production TypeScript repos. Here are the 5 type-boundary habits that eliminated runtime crashes.',
    contentZh: '我审计了 100 个线上 TypeScript 仓库，总结出最能消灭运行时崩溃的 5 个边界类型习惯。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Open-sourced our lightweight SVG diagram renderer today—zero heavy DOM dependencies. Feedback welcome!',
    contentZh: '今天把我们的轻量 SVG 图表渲染器开源了，零重型 DOM 依赖，欢迎大家提建议！',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Q4 SaaS net dollar retention stabilized at 112% after six quarters of compression. Breakdown thread below.',
    contentZh: '经历六个季度回落后，Q4 SaaS 净留存率企稳在 112%。关键财务指标拆解如下。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.businessFinance,
  },
  {
    content: 'Why does this query run in 4ms locally and time out in production? Turn on connection pool wait metrics first.',
    contentZh: '为什么本地 4ms 的查询到线上就超时？先把连接池排队耗时指标打开看看。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Typography tip: tabular numerals keep live-updating scoreboards from jittering left and right.',
    contentZh: '界面设计细节：给实时刷新数字加上等宽数字属性，榜单才不会左右抖动。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'New AI paper demonstrates test-time verification scaling beats naive CoT sampling on coding benchmarks.',
    contentZh: '新 AI 论文证明：测试时验证扩展在编程基准测试上显著超越单纯 CoT 采样。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Quick code review checklist: check error boundaries, retry idempotency, and clock-skew assumptions.',
    contentZh: '代码评审速查清单：看边界校验、看重试幂等性、看对系统时钟单调性的隐含假设。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Anyone else taking an intentional offline Sunday after a sprint? Mental recovery beats forcing another commit.',
    contentZh: '冲刺周之后有人会刻意断网一天吗？精力恢复比硬撑着多写几行代码重要得多。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.mentalHealth,
  },
  {
    content: '48-second product walkthrough: interactive pipeline playback and counterfactual weight sliders.',
    contentZh: '48 秒产品演示：可交互的推荐链路回放与反事实权重调节滑块。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 48_000,
    topicHint: TOPICS.software,
  },
  {
    content: 'When the staging database silently points to production read replicas 😅',
    contentZh: '当你突然发现测试环境数据库悄悄连着线上只读副本时 😅',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Critical advisory: upgrade your lockfile parser before CI picks up the transitive dependency patch.',
    contentZh: '安全通告：请在 CI 拉取传递依赖前升级你的 lockfile 解析器补丁。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Crypto perp funding rates spiked overnight; disciplined position sizing matters more than leverage.',
    contentZh: '加密货币永续合约资金费率一夜飙升，仓位风控永远比盲目加杠杆重要。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.crypto,
  },
  {
    content: 'Giveaway alert! Reply with your favorite CLI tool to enter our mechanical keyboard draw.',
    contentZh: '抽奖福利来了！评论区分享你最常用的终端工具即可参与机械键盘抽奖。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.news,
  },
  {
    content: 'Spoiler alert: the season finale reveals the mission logs were simulated from day one.',
    contentZh: '剧透警告：本季大结局揭晓，任务日志从第一天起就是模拟生成的。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.moviesTv,
  },
  {
    content: 'Graphic violence footage from the incident is circulating—do not amplify unverified clips.',
    contentZh: '现场暴力画面正在流传，请勿转发未经核实的极端视频片段。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 18_000,
    topicHint: TOPICS.news,
    graphicViolence: true,
  },
  {
    content: 'Champions League tactical breakdown: how a high back-three traps wingbacks in transition.',
    contentZh: '欧冠战术复盘：高位三中卫如何在攻防转换时锁死对手边翼卫。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.entertainment,
  },
  {
    content: 'Short 16s clip: testing local MLX quantized decode speed on unified memory.',
    contentZh: '16 秒短视频实测：统一内存上本地 MLX 量化模型的解码吞吐表现。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 16_000,
    topicHint: TOPICS.ai,
  },
  {
    content: '38-second demo: how Determinantal Point Processes push redundant topic clusters down the slate.',
    contentZh: '38 秒演示：行列式点过程（DPP）如何把同质话题帖子自动往后排。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 38_000,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Why design systems fail when tokens encode colors by name instead of semantic role.',
    contentZh: '为什么设计系统常在后期失控？因为 token 绑定了色值名字而不是语义角色。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Bootstrapped to $18k MRR without paid ads: organic developer docs drove 74% of signups.',
    contentZh: '零广告投流做到 1.8 万美元月经常性收入：高质量技术文档贡献了 74% 注册量。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.businessFinance,
  },
  {
    content: 'JWST spectral observations reveal unexpected water-vapor signatures on a sub-Neptune exoplanet.',
    contentZh: '韦伯望远镜光谱观测在一颗亚海王星系外行星上发现了意料之外的水蒸气特征。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.scienceTechnology,
  },
  {
    content: 'How do you benchmark retrieval recall vs precision when your corpus shifts weekly?',
    contentZh: '当语料库每周都在变化时，你们如何做召回率与精确率的基准评测？',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Comparing Vite 7 cold-start HMR against custom esbuild workers on a 400-component monorepo.',
    contentZh: '在 400 组件的 Monorepo 上实测 Vite 7 冷启动与热更新响应时间。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Rate-cut expectations repriced bond yields across 2Y and 10Y maturities this morning.',
    contentZh: '降息预期重新定价，早盘 2 年期与 10 年期国债收益率曲线出现明显分化。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.businessFinance,
  },
  {
    content: 'A minimalist desk setup tour in 52 seconds—cable routing and monitor arm ergonomics.',
    contentZh: '52 秒极简桌面改造记录：隐形走线方案与显示器支架人体工学高度。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 52_000,
    topicHint: TOPICS.software,
  },
  {
    content: 'Why negative feedback weights (-55 to -234) dwarf single-like weights in modern feed rankers.',
    contentZh: '为什么现代信息流排序中，负向反馈权重（-55 到 -234）远大于单次点赞权重？',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Live telemetry from the marathon finish: negative splits won the final 5 km.',
    contentZh: '马拉松终点实时分段数据：最后 5 公里反向配速加速决定了冠军归属。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.entertainment,
  },
  {
    content: 'Link to our open dataset of 50k annotated tool-use traces: https://example.org/traces',
    contentZh: '分享我们开源的 5 万条带标注工具调用轨迹数据集：https://example.org/traces',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Behind-the-scenes photography from the indie sci-fi shoot—shot entirely on anamorphic lenses.',
    contentZh: '独立科幻短片幕后花絮剧照，全片采用变形宽银幕镜头实拍。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.moviesTv,
  },
  {
    content: 'Weekend project: built a Snowflake ID inspector that decodes timestamp bits right in the browser.',
    contentZh: '周末小作品：做了一个直接在浏览器解码 Snowflake ID 时间戳位段的调试工具。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'What is one engineering rule you used to defend strongly that you have since changed your mind on?',
    contentZh: '有没有一条你以前极力坚持的工程规范，如今彻底改变了看法？',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
  {
    content: 'Resumen rápido de arquitectura de sistemas distribuidos y colas de mensajes en tiempo real.',
    contentZh: '西班牙语技术简报：分布式实时消息队列架构要点速览。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
    languageCode: 'es',
  },
  {
    content: 'Late-night gallery photography series with mature artistic themes—viewer discretion advised.',
    contentZh: '深夜艺术摄影系列作品集，含成人审美主题，非敏感偏好用户默认折叠。',
    hasImage: true,
    hasVideo: false,
    topicHint: TOPICS.entertainment,
    softNsfwHint: true,
  },
  {
    content: 'Regional broadcast highlight clip restricted by local sports licensing.',
    contentZh: '受本地体育版权区域限制的赛事集锦视频。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 34_000,
    topicHint: TOPICS.entertainment,
    visibilityHint: 'geo_denied',
  },
  {
    content: 'Private notes shared only with approved followers on our internal design critique.',
    contentZh: '仅对已批准关注者可见的内部设计评审笔记。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
    visibilityHint: 'protected_author',
  },
  {
    content: 'Archived event thread marked stale by upstream freshness indexing.',
    contentZh: '已被上游时效索引标记为过期的旧活动帖。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.news,
    visibilityHint: 'stale',
  },
  {
    content: 'Subscriber-only deep dive: custom CUDA kernel fusion walkthrough.',
    contentZh: '订阅专属深度长文：手写 CUDA 算子融合实战拆解。',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.ai,
    visibilityHint: 'exclusive',
  },
  {
    content: 'How small creators break out of cold-start: high completion rate on 35s technical explainers.',
    contentZh: '中小创作者如何突破冷启动：35 秒精炼技术讲解视频的高完播率是关键。',
    hasImage: false,
    hasVideo: true,
    videoDurationMs: 35_000,
    topicHint: TOPICS.ai,
  },
  {
    content: 'Designing zero-latency optimistic UI updates without breaking server reconciliation.',
    contentZh: '如何在不破坏服务端状态对账的前提下，设计零延迟乐观更新交互？',
    hasImage: false,
    hasVideo: false,
    topicHint: TOPICS.software,
  },
];

function random(seed: number): number {
  return createSeededRandom(seed * 7_919 + 17)();
}

function inferTopicIds(content: string, contentZh?: string, topicHint?: string): string[] {
  const topics = new Set<string>();
  if (topicHint) topics.add(topicHint);

  const zh = contentZh ?? '';
  if (
    /\b(ai|llm|agent|agents|transformer|recommendation|neural|benchmark|cuda|mlx|dpp)\b/i.test(content) ||
    /人工智能|大模型|推荐|算子|智能/.test(zh)
  ) {
    topics.add(TOPICS.ai);
  }
  if (
    /\b(code|coding|npm|engineer|engineers|open[- ]?source|typescript|rust|devtools?|sdk|vite|esbuild|lockfile|ci|database|query|telemetry)\b/i.test(content) ||
    /开源|编程|工程|代码|开发|前端|架构|设计系统/.test(zh)
  ) {
    topics.add(TOPICS.software);
  }
  if (
    /\b(market|markets|saas|mrr|startup|bond|yields|rate-cut|q4)\b/i.test(content) ||
    /市场|财经|创业|营收|国债|降息/.test(zh)
  ) {
    topics.add(TOPICS.businessFinance);
  }
  if (/\bcrypto\b/i.test(content) || /加密货币|链上/.test(zh)) {
    topics.add(TOPICS.crypto);
  }
  if (
    /\b(episode|finale|sci-fi|shoot|anamorphic|cinema|movie)\b/i.test(content) ||
    /大结局|科幻|剧透|影视/.test(zh)
  ) {
    topics.add(TOPICS.moviesTv);
  }
  if (/\b(climate|ocean|jwst|exoplanet|spectral|science)\b/i.test(content) || /科学|海洋|望远镜|行星/.test(zh)) {
    topics.add(TOPICS.scienceTechnology);
  }
  if (/\b(mental|offline)\b/i.test(content) || /心理|精力恢复/.test(zh)) {
    topics.add(TOPICS.mentalHealth);
  }
  if (topics.size === 0) topics.add(TOPICS.news);
  return [...topics];
}

function topicEmbedding(topicIds: string[], seed: number): number[] {
  const anchors: Record<string, number[]> = {
    [TOPICS.ai]: [1, 0.78, 0.12, 0, 0, 0, 0, 0],
    [TOPICS.software]: [0.86, 1, 0.14, 0, 0, 0, 0, 0],
    [TOPICS.businessFinance]: [0, 0.12, 1, 0.75, 0, 0, 0, 0],
    [TOPICS.crypto]: [0, 0.1, 0.85, 1, 0, 0, 0, 0],
    [TOPICS.moviesTv]: [0, 0, 0, 0.1, 1, 0.72, 0, 0],
    [TOPICS.entertainment]: [0, 0, 0, 0.08, 0.8, 1, 0.15, 0],
    [TOPICS.scienceTechnology]: [0.35, 0.25, 0.1, 0, 0, 0.1, 0.9, 0.2],
    [TOPICS.news]: [0.15, 0.15, 0.3, 0.2, 0.2, 0.2, 1, 0.3],
    [TOPICS.mentalHealth]: [0, 0, 0, 0, 0.15, 0.2, 0.35, 1],
  };
  const base = anchors[topicIds[0]] || anchors[TOPICS.news];
  const rng = createSeededRandom(seed);
  const vector = Array.from(
    { length: RANKING_CONSTANTS.vmRankerEmbeddingDimension },
    (_, index) => (base[index] || 0) + (rng() - 0.5) * 0.02
  );
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return vector.map((value) => value / norm);
}

function computeEngagementMetrics(
  followers: number,
  ageHours: number,
  seed: number
): {
  viewCount: number;
  favoriteCount: number;
  replyCount: number;
  repostCount: number;
  quoteCount: number;
  bookmarkCount: number;
  viewCountOnHome: number;
} {
  const rng = createSeededRandom(seed);
  const ageFactor = Math.min(1, Math.max(0.03, ageHours / 24));
  const rawViews = (180 + Math.pow(Math.max(100, followers), 0.72) * (0.4 + rng() * 1.3)) * ageFactor;
  const viewCount = Math.max(25, Math.round(rawViews));
  const favoriteRate = 0.01 + rng() * 0.09;
  const favoriteCount = Math.min(viewCount, Math.round(viewCount * favoriteRate));
  const replyCount = Math.round(favoriteCount * (0.04 + rng() * 0.16));
  const repostCount = Math.round(favoriteCount * (0.07 + rng() * 0.22));
  const quoteCount = Math.round(favoriteCount * (0.02 + rng() * 0.07));
  const bookmarkCount = Math.round(favoriteCount * (0.05 + rng() * 0.20));
  const viewCountOnHome = Math.min(viewCount, Math.round(viewCount * (0.15 + rng() * 0.45)));

  return {
    viewCount,
    favoriteCount,
    replyCount,
    repostCount,
    quoteCount,
    bookmarkCount,
    viewCountOnHome,
  };
}

export function generateMockTweet(
  index: number,
  hoursAgo?: number,
  inNetwork?: boolean
): TweetCandidate {
  const networkMembership = inNetwork ?? random(index + 19) > 0.4;
  const authorPool = networkMembership ? IN_NETWORK_AUTHORS : OUT_OF_NETWORK_AUTHORS;
  const author = authorPool[index % authorPool.length];
  const tweetContent = TWEET_CONTENTS[index % TWEET_CONTENTS.length];
  const ageHours = hoursAgo ?? random(index + 7) * 96;
  const id = generateSnowflakeIdFromAge(ageHours, index * 4_099 + 97);
  const input: TweetInput = {
    content: tweetContent.content,
    hasMedia: tweetContent.hasVideo ? 'video' : tweetContent.hasImage ? 'image' : 'none',
    videoDurationMs: tweetContent.videoDurationMs,
    authorType: author.verified ? (author.followers > 100_000 ? 'influencer' : 'verified') : 'normal',
    followerCount: author.followers,
  };
  const viewerBias: ViewerBias = {
    isInNetwork: networkMembership,
    authorAffinity: networkMembership ? 0.25 : 0,
  };
  const phoenixScores = simulatePhoenixScores(input, index * 12_345 + 99, viewerBias);
  const filteredTopicIds = inferTopicIds(tweetContent.content, tweetContent.contentZh, tweetContent.topicHint);
  const isQuote = random(index + 31) > 0.84;
  const quotedAuthor = isQuote ? AUTHORS[(index + 3) % AUTHORS.length] : undefined;
  const risky = Boolean(tweetContent.graphicViolence);
  const isSoftNsfw = Boolean(tweetContent.softNsfwHint && !networkMembership);
  const isNsfwAuthor = Boolean(author.nsfwAuthor && !networkMembership);
  const lowRisk = !risky && !isSoftNsfw && random(index + 181) > 0.88;
  const safetyLabels = risky
    ? ['GROK_SFA', 'PTOS_REVIEWED', 'GORE_AND_VIOLENCE_HIGH_PRECISION']
    : isSoftNsfw
      ? ['GROK_SFA', 'PTOS_REVIEWED', 'SOFT_NSFW']
      : lowRisk
        ? ['GROK_SFA', 'PTOS_REVIEWED', 'NSFA_LIMITED_INVENTORY']
        : ['GROK_SFA', 'PTOS_REVIEWED'];

  const metrics = computeEngagementMetrics(author.followers, ageHours, index * 1_997 + 13);

  const visibilityFeatures: TweetCandidate['visibilityFeatures'] = risky
    ? { tweetNsfwAdmin: true }
    : tweetContent.visibilityHint === 'geo_denied'
      ? { authorState: 'active', geoDenyCountries: ['cn'] }
      : tweetContent.visibilityHint === 'protected_author' && !networkMembership
        ? { authorState: 'active', authorProtected: true }
        : tweetContent.visibilityHint === 'stale'
          ? { authorState: 'active', stale: true }
          : tweetContent.visibilityHint === 'exclusive'
            ? { authorState: 'active', exclusiveContent: true, viewerCanSeeExclusiveContent: false }
            : { authorState: 'active' };

  return {
    id,
    content: tweetContent.content,
    contentZh: tweetContent.contentZh,
    authorId: author.id,
    authorName: author.name,
    authorNameZh: author.nameZh,
    authorFollowers: author.followers,
    authorVerified: author.verified,
    authorAvatar: author.avatar,
    hasImage: tweetContent.hasImage,
    hasVideo: tweetContent.hasVideo,
    videoDurationMs: tweetContent.videoDurationMs,
    createdAt: Date.now() - ageHours * 3_600_000,
    inNetwork: networkMembership,
    conversationId: undefined,
    ancestors: [],
    ancestorUserIds: [],
    isRetweet: false,
    quotedTweetId: isQuote
      ? generateSnowflakeIdFromAge(ageHours + 12, index * 2_059 + 31)
      : undefined,
    quotedAuthorId: quotedAuthor?.id,
    visibilityAction: 'allow',
    dropAncillaryPosts: false,
    authorBlocksViewer: false,
    quotedAuthorBlocksViewer: false,
    filteredTopicIds,
    unfilteredTopicIds: [...new Set([...filteredTopicIds, TOPICS.news])],
    followingRepliedUserIds: [],
    languageCode: tweetContent.languageCode ?? 'en',
    ...metrics,
    isMutualFollowAuthor: FOLLOWED_AUTHOR_SET.has(author.id) && index % 8 === 0,
    authorFollowsViewer: index % 8 === 0,
    nsfwAuthor: risky || isNsfwAuthor,
    brandSafetyVerdict: risky ? 'high_risk' : lowRisk ? 'low_risk' : 'safe',
    safetyLabels,
    visibilityFeatures,
    semanticIds: filteredTopicIds,
    embedding: topicEmbedding(filteredTopicIds, index * 271 + 3),
    quotedVideoDurationMs: isQuote && random(index + 191) > 0.5 ? 45_000 : undefined,
    phoenixScores,
    filtered: false,
  };
}

function enrichRelationships(tweets: TweetCandidate[]): TweetCandidate[] {
  const enriched = tweets.map((tweet) => ({ ...tweet }));
  for (let index = 0; index < enriched.length; index += 1) {
    const rootIndex = Math.floor(index / 4) * 4;
    const root = enriched[rootIndex];
    if (index !== rootIndex && random(index + 41) > 0.35) {
      enriched[index].conversationId = root.id;
      enriched[index].ancestors = [root.id];
      enriched[index].ancestorUserIds = [root.authorId];
      enriched[index].inReplyToTweetId = root.id;
    }

    if (index > 2 && random(index + 53) > 0.87) {
      const original = enriched[Math.floor(random(index + 67) * index)];
      enriched[index].isRetweet = true;
      enriched[index].originalTweetId = original.id;
      enriched[index].retweetedAuthorId = original.authorId;
      enriched[index].inReplyToTweetId = undefined;
      enriched[index].conversationId = original.conversationId;
      enriched[index].ancestors = original.ancestors;
      enriched[index].ancestorUserIds = original.ancestorUserIds;
    }

    if (random(index + 79) > 0.93) enriched[index].subscriptionAuthorId = enriched[index].authorId;
    if (random(index + 109) > 0.985) enriched[index].authorBlocksViewer = true;
    if (enriched[index].quotedTweetId && random(index + 113) > 0.98) {
      enriched[index].quotedAuthorBlocksViewer = true;
    }
  }

  const byId = new Map(enriched.map((tweet) => [tweet.id, tweet]));
  for (const tweet of enriched) {
    const relatedIds = [
      ...(tweet.ancestors || []),
      tweet.quotedTweetId,
      tweet.originalTweetId,
    ].filter((id): id is string => Boolean(id));
    const relatedPosts: Record<string, RelatedPostFixture> = {};
    for (const id of relatedIds) {
      const related = byId.get(id);
      if (!related) {
        relatedPosts[id] = {
          id,
          authorId: id === tweet.quotedTweetId ? tweet.quotedAuthorId || '0' : '0',
          hasImage: false,
          hasVideo: false,
          isRetweet: false,
          safetyLabels: ['GROK_SFA', 'PTOS_REVIEWED'],
          visibilityFeatures: { authorState: 'active' },
        };
        continue;
      }
      relatedPosts[id] = {
        id: related.id,
        authorId: related.authorId,
        hasImage: related.hasImage,
        hasVideo: related.hasVideo,
        isRetweet: related.isRetweet,
        safetyLabels: related.safetyLabels,
        nsfwAuthor: related.nsfwAuthor,
        visibilityFeatures: related.visibilityFeatures,
      };
    }
    tweet.relatedPosts = relatedPosts;
  }
  return enriched;
}

export function generateMockTweets(count: number, inNetworkRatio = 0.6): TweetCandidate[] {
  const candidates = enrichRelationships(Array.from({ length: count }, (_, index) =>
    generateMockTweet(index, random(index + 149) * 96, random(index + 131) < inNetworkRatio)
  ));
  const popularLimit = Math.min(500, Math.max(1, Math.ceil(candidates.length * 0.3)));
  [...candidates]
    .sort((a, b) => (b.favoriteCount ?? 0) - (a.favoriteCount ?? 0))
    .slice(0, popularLimit)
    .forEach((candidate, index) => {
      candidate.popularPostRank = index;
    });
  return candidates;
}

export const RANKING_SCENARIOS: RankingScenario[] = [
  {
    id: 'following_feed',
    name: 'Ranked Following',
    nameZh: '关注内排序',
    description: 'Mostly posts from followed accounts',
    descriptionZh: '以关注账号内容为主',
    candidateCount: 60,
    inNetworkRatio: 0.82,
  },
  {
    id: 'for_you',
    name: 'For You default',
    nameZh: 'For You 默认',
    description: 'Published primary defaults with mixed inventory',
    descriptionZh: '公开主默认值与混合候选池',
    candidateCount: 90,
    inNetworkRatio: 0.45,
  },
  {
    id: 'discovery',
    name: 'Topic request',
    nameZh: '话题请求',
    description: 'Normal topic request using PhoenixTopicsSource',
    descriptionZh: '使用 PhoenixTopicsSource 的普通话题请求',
    candidateCount: 90,
    inNetworkRatio: 0.25,
  },
  {
    id: 'source_budget',
    name: 'Source budget (3,500 posts)',
    nameZh: '来源预算（3,500 帖子）',
    description: 'Disjoint local source fixtures exceed the 2,800-post scoring budget',
    descriptionZh: '互不重叠的本地来源超过 2,800 条评分预算',
    candidateCount: 3500,
    inNetworkRatio: 0.4,
  },
  {
    id: 'cached',
    name: 'Cached posts',
    nameZh: '缓存帖子',
    description: 'Reuse at least 500 cached posts without remote retrieval or Phoenix inference',
    descriptionZh: '复用至少 500 条缓存帖子，跳过远程召回和 Phoenix 推理',
    candidateCount: 520,
    inNetworkRatio: 0.5,
  },
  {
    id: 'without_videos',
    name: 'Exclude videos',
    nameZh: '排除视频',
    description: 'Exclude direct, quoted, and ancestor videos',
    descriptionZh: '排除正文、引用和祖先帖子中的视频',
    candidateCount: 90,
    inNetworkRatio: 0.5,
  },
];

export function generateScenarioTweets(scenario: RankingScenario): TweetCandidate[] {
  if (scenario.id === 'source_budget') {
    return Array.from({ length: scenario.candidateCount }, (_, index) => {
      const source = index < 1200 ? 'thunder' : index < 1700 ? 'popular_posts' : index < 2500 ? 'simclusters' : 'phoenix';
      const candidate = generateMockTweet(index, 1, source === 'thunder');
      return {
        ...candidate,
        authorId: source === 'thunder' ? '102' : '108',
        authorFollowers: source === 'thunder' ? 45_000 : 75_000,
        fixtureSources: [source] as TweetCandidate['fixtureSources'],
        popularPostRank: source === 'popular_posts' ? index - 1200 : undefined,
        content: `Source budget fixture ${index}`,
        contentZh: `来源预算测试帖 ${index}`,
        quotedTweetId: undefined,
        quotedAuthorId: undefined,
        videoDurationMs: undefined,
        quotedVideoDurationMs: undefined,
        hasVideo: false,
        nsfwAuthor: false,
        authorBlocksViewer: false,
        nsfwAuthorAds: index % 10 === 0,
        visibilityFeatures: { authorState: 'active' },
        safetyLabels: ['GROK_SFA', 'PTOS_REVIEWED'],
        relatedPosts: {},
      };
    });
  }

  const candidates = generateMockTweets(scenario.candidateCount, scenario.inNetworkRatio);
  if (scenario.id === 'for_you') {
    const markSoftNsfw = (inNetwork: boolean) => {
      const target = candidates.find((candidate, index) =>
        index >= 10 &&
        candidate.inNetwork === inNetwork &&
        !candidate.isRetweet &&
        !candidate.inReplyToTweetId &&
        !candidate.nsfwAuthor &&
        !['109', '104', CURRENT_USER_ID].includes(candidate.authorId) &&
        (Date.now() - candidate.createdAt) / 3_600_000 < 36
      );
      if (target) {
        target.safetyLabels = [...new Set([...(target.safetyLabels || []), 'SOFT_NSFW'])];
      }
    };
    markSoftNsfw(false);
    markSoftNsfw(true);

    const oonSimclustersNsfw = candidates.find((candidate, index) =>
      index >= 12 &&
      candidate.popularPostRank === undefined &&
      candidate.inNetwork === false &&
      !candidate.isRetweet &&
      !candidate.inReplyToTweetId &&
      !candidate.nsfwAuthor &&
      !candidate.safetyLabels?.includes('SOFT_NSFW') &&
      !['109', '104', CURRENT_USER_ID].includes(candidate.authorId) &&
      (Date.now() - candidate.createdAt) / 3_600_000 < 36
    );
    if (oonSimclustersNsfw) {
      oonSimclustersNsfw.nsfwAuthor = true;
      oonSimclustersNsfw.filteredTopicIds = [TOPICS.ai];
      oonSimclustersNsfw.semanticIds = [TOPICS.ai];
      oonSimclustersNsfw.embedding = topicEmbedding([TOPICS.ai], 9_911);
    }

    const techNewsAnchor = candidates.find((candidate, index) =>
      index >= 15 &&
      candidate.inNetwork === true &&
      !candidate.isRetweet &&
      !candidate.inReplyToTweetId &&
      !candidate.nsfwAuthor &&
      !candidate.safetyLabels?.includes('SOFT_NSFW') &&
      candidate.visibilityFeatures?.authorState === 'active' &&
      !candidate.visibilityFeatures?.geoDenyCountries?.length &&
      !candidate.visibilityFeatures?.stale &&
      !candidate.visibilityFeatures?.exclusiveContent
    );
    if (techNewsAnchor) {
      const techNews = AUTHORS[0];
      techNewsAnchor.id = generateSnowflakeIdFromAge(4, 101_001);
      techNewsAnchor.createdAt = Date.now() - 4 * 3_600_000;
      techNewsAnchor.authorId = techNews.id;
      techNewsAnchor.authorName = techNews.name;
      techNewsAnchor.authorNameZh = techNews.nameZh;
      techNewsAnchor.authorFollowers = techNews.followers;
      techNewsAnchor.authorVerified = techNews.verified;
      techNewsAnchor.authorAvatar = techNews.avatar;
      techNewsAnchor.content = TWEET_CONTENTS[0].content;
      techNewsAnchor.contentZh = TWEET_CONTENTS[0].contentZh;
      techNewsAnchor.filteredTopicIds = [TOPICS.ai, TOPICS.software];
      techNewsAnchor.semanticIds = [TOPICS.ai, TOPICS.software];
      techNewsAnchor.brandSafetyVerdict = 'safe';
      techNewsAnchor.safetyLabels = ['GROK_SFA', 'PTOS_REVIEWED'];
    }

    const dedupEligible = candidates.filter((candidate, index) =>
      index >= 15 &&
      candidate !== techNewsAnchor &&
      (candidate.hasImage || candidate.hasVideo) &&
      !candidate.isRetweet &&
      (!candidate.inReplyToTweetId ||
        (candidate.inNetwork === true && Boolean(candidate.ancestors?.length))) &&
      !candidate.quotedTweetId &&
      !candidate.nsfwAuthor &&
      !candidate.subscriptionAuthorId &&
      !candidate.authorBlocksViewer &&
      !candidate.quotedAuthorBlocksViewer &&
      !candidate.safetyLabels?.includes('SOFT_NSFW') &&
      !candidate.safetyLabels?.includes('GORE_AND_VIOLENCE_HIGH_PRECISION') &&
      !['109', '104', CURRENT_USER_ID].includes(candidate.authorId) &&
      !candidate.filteredTopicIds?.includes(TOPICS.crypto) &&
      candidate.languageCode !== 'es' &&
      !/crypto|giveaway|spoiler/i.test(candidate.content) &&
      (Date.now() - candidate.createdAt) / 3_600_000 < 47 &&
      candidate.visibilityFeatures?.authorState === 'active' &&
      !candidate.visibilityFeatures?.geoDenyCountries?.length &&
      !candidate.visibilityFeatures?.authorProtected &&
      !candidate.visibilityFeatures?.stale &&
      !candidate.visibilityFeatures?.exclusiveContent
    );
    const dedupFirst = dedupEligible[0];
    const firstRoot = dedupFirst?.ancestors?.[0] ?? dedupFirst?.id;
    const dedupSecond = dedupEligible.find(
      (candidate) => candidate !== dedupFirst && (candidate.ancestors?.[0] ?? candidate.id) !== firstRoot
    );
    if (dedupFirst && dedupSecond) {
      dedupFirst.contentMediaMd5s = ['fixture-dedup-md5-01'];
      dedupSecond.contentMediaMd5s = ['fixture-dedup-md5-01'];
    }
  }
  return candidates;
}

const DEFAULT_AD_TITLES: readonly {
  title: string;
  titleZh: string;
  description: string;
  descriptionZh: string;
  risk: AdFixture['brandSafetyRisk'];
  handles: string[];
  keywords: string[];
}[] = [
  {
    title: 'CloudGPU Serverless Inference',
    titleZh: 'CloudGPU 无服务器推理',
    description: 'Sub-50ms cold starts for custom LLM endpoints.',
    descriptionZh: '面向自定义大模型接口的 50ms 级冷启动推理服务。',
    risk: 'low',
    handles: ['109'],
    keywords: ['graphic violence'],
  },
  {
    title: 'LinearFlow Sprint Planner',
    titleZh: 'LinearFlow 研发排期看板',
    description: 'Automated triage and roadmap sync for engineering teams.',
    descriptionZh: '面向工程团队的自动化需求分诊与路线图同步工具。',
    risk: 'ias',
    handles: [],
    keywords: ['crypto', 'giveaway'],
  },
  {
    title: 'VectorDB Managed Cluster',
    titleZh: 'VectorDB 托管向量集群',
    description: 'Billion-scale ANN search with hybrid metadata filtering.',
    descriptionZh: '支持混合元数据过滤的十亿级近似最近邻向量检索。',
    risk: 'unknown',
    handles: [],
    keywords: [],
  },
  {
    title: 'CodeAudit AI Reviewer',
    titleZh: 'CodeAudit 智能代码评审',
    description: 'Catch type boundary regressions before merge.',
    descriptionZh: '在合并前自动识别类型边界退化与并发隐患。',
    risk: 'low',
    handles: [],
    keywords: ['spoiler'],
  },
  {
    title: 'EdgeCache Global CDN',
    titleZh: 'EdgeCache 全球边缘加速',
    description: 'Zero-config static asset and streaming edge delivery.',
    descriptionZh: '零配置的静态资源与流媒体全球边缘分发网络。',
    risk: 'unknown',
    handles: [],
    keywords: [],
  },
  {
    title: 'Chronos Metric Store',
    titleZh: 'Chronos 时序指标引擎',
    description: 'High-cardinality OpenTelemetry dashboards in milliseconds.',
    descriptionZh: '毫秒级查询高基数 OpenTelemetry 监控大盘。',
    risk: 'ias',
    handles: ['104'],
    keywords: ['加密货币'],
  },
  {
    title: 'StudioType Font Kit',
    titleZh: 'StudioType 界面字体套件',
    description: 'Precision tabular numerals built for data-dense UIs.',
    descriptionZh: '专为高密度数据看板设计的等宽数字系统字体。',
    risk: 'unknown',
    handles: [],
    keywords: [],
  },
  {
    title: 'DevVault Secret Manager',
    titleZh: 'DevVault 密钥与环境管理',
    description: 'Ephemeral OIDC tokens across CI runners and preview apps.',
    descriptionZh: '覆盖 CI 构建与预览环境的短时效 OIDC 凭证管理。',
    risk: 'low',
    handles: [],
    keywords: [],
  },
];

export function createDefaultViewerProfile(): ViewerProfile {
  return {
    followedAuthorIds: [...DEFAULT_FOLLOWED_AUTHOR_IDS],
    blockedUsers: ['109'],
    mutedUsers: ['104'],
    mutedKeywords: ['crypto', 'giveaway', 'spoiler', '加密货币', '抽奖', '剧透'],
    understoodLanguages: ['en', 'zh'],
    viewerCountryCode: 'cn',
    viewerAllowsSensitiveMedia: false,
    viewerNsfwConsumption: 'non_consumer',
    viewerFollowerCount: 3_200,
    userAccountAgeSeconds: 5 * 86_400,
    excludeVideos: false,
    topicIds: [],
    likedTweetIds: [],
    notInterestedTweetIds: [],
    likedAuthorIds: [],
    notInterestedAuthorIds: [],
    likedTopicIds: [TOPICS.ai, TOPICS.software],
    notInterestedTopicIds: [TOPICS.crypto],
  };
}

export function getDefaultFilterContext(
  candidates: TweetCandidate[] = [],
  scenario?: RankingScenario
): FilterContext {
  const isForYou = scenario?.id !== 'following_feed';
  const currentTime = Date.now();
  const servedTweetIds = candidates.slice(2, 4).map((candidate) => candidate.id);
  const servedItems = scenario?.id === 'source_budget'
    ? [
        ...servedTweetIds.map((tweetId) => ({ tweetId })),
        { tweetId: 'fixture-history-prefix' },
        ...Array.from({ length: 51 }, (_, index) => {
          const suffix = String(index + 1).padStart(3, '0');
          return {
            tweetId: `fixture-history-${suffix}-tweet`,
            sourceTweetId: `fixture-history-${suffix}-source`,
          };
        }),
      ]
    : servedTweetIds.map((tweetId) => ({ tweetId }));

  const adFixtures: AdFixture[] = isForYou
    ? [
        ...Array.from({ length: 8 }, (_, index) => {
          const template = DEFAULT_AD_TITLES[index % DEFAULT_AD_TITLES.length];
          const isBudget = scenario?.id === 'source_budget';
          return {
            id: `fixture-ad-${index}`,
            insertPosition: 1 + index * 3,
            brandSafetyRisk: isBudget ? ('unknown' as const) : template.risk,
            handles: isBudget ? [] : [...template.handles],
            keywords: isBudget ? [] : [...template.keywords],
            title: template.title,
            titleZh: template.titleZh,
            description: template.description,
            descriptionZh: template.descriptionZh,
          };
        }),
        ...(scenario?.id === 'for_you'
          ? [{
              id: 'fixture-ad-same-author',
              authorId: '101',
              insertPosition: 25,
              brandSafetyRisk: 'unknown' as const,
              handles: [],
              keywords: [],
              title: 'Tech News Sponsored Digest',
              titleZh: '科技前沿报赞助专栏',
              description: 'Weekly hardware and AI engineering roundup.',
              descriptionZh: '每周硬件与 AI 工程精选摘要。',
            }]
          : []),
      ]
    : [];

  return {
    currentUserId: CURRENT_USER_ID,
    blockedUsers: ['109'],
    mutedUsers: ['104'],
    mutedKeywords: ['crypto', 'giveaway', 'spoiler', '加密货币', '抽奖', '剧透'],
    followedAuthorIds: [...DEFAULT_FOLLOWED_AUTHOR_IDS],
    subscribedAuthorIds: ['101', '103', '14160928'],
    seenTweetIds: scenario?.id === 'source_budget' ? [] : candidates.slice(0, 2).map((candidate) => candidate.id),
    servedHistory: [
      {
        entityType: 'post',
        items: servedItems,
        servedAt: currentTime,
      },
      {
        entityType: 'video_carousel_module',
        items: candidates.slice(7, 9).map((candidate) => ({ tweetId: candidate.id })),
        servedAt: currentTime,
      },
    ],
    servedTweetIds,
    bloomSeenTweetIds: candidates.slice(4, 5).map((candidate) => candidate.id),
    cachedPostIds: scenario?.id === 'cached' ? candidates.map((candidate) => candidate.id) : [],
    inNetworkOnly: scenario?.id === 'following_feed',
    isBottomRequest: scenario?.id === 'discovery',
    hasPostEngagementSignals: true,
    currentTime,
    maxTweetAgeHours: FILTER_DEFAULTS.maxPostAgeHours,
    impressedTweetIds: candidates.slice(5, 7).map((candidate) => candidate.id),
    topicIds: scenario?.id === 'discovery' ? [TOPICS.ai] : [],
    excludedTopicIds: scenario?.id === 'for_you' ? [TOPICS.crypto] : [],
    understoodLanguages: ['en', 'zh'],
    isBulkTopicRequest: false,
    excludeVideos: scenario?.id === 'without_videos',
    userAccountAgeSeconds: scenario?.id === 'for_you' ? 5 * 86_400 : 180 * 86_400,
    followedCount: DEFAULT_FOLLOWED_AUTHOR_IDS.length,
    viewerFollowerCount: 3_200,
    enableServedFilterAllRequests: FILTER_DEFAULTS.enableServedFilterAllRequests,
    enableNewUserMinEngagementFilter: FILTER_DEFAULTS.newUserMinEngagement.enabled,
    newUserMinEngagementMetric: FILTER_DEFAULTS.newUserMinEngagement.metric,
    newUserMinEngagementUseRatio: FILTER_DEFAULTS.newUserMinEngagement.useRatio,
    newUserMinEngagementThreshold: FILTER_DEFAULTS.newUserMinEngagement.threshold,
    newUserMinEngagementMaxAccountAgeSecs: FILTER_DEFAULTS.newUserMinEngagement.maxAccountAgeSecs,
    newUserMinEngagementMaxResurrectionAgeSecs: FILTER_DEFAULTS.newUserMinEngagement.maxResurrectionAgeSecs,
    enableInventoryHoldout: FILTER_DEFAULTS.inventoryHoldout.enabled,
    inventoryHoldoutOriginalsPercent: FILTER_DEFAULTS.inventoryHoldout.originalsPercent,
    inventoryHoldoutRepliesPercent: FILTER_DEFAULTS.inventoryHoldout.repliesPercent,
    inventoryHoldoutRetweetsPercent: FILTER_DEFAULTS.inventoryHoldout.retweetsPercent,
    engagedSemanticIds: [TOPICS.ai, TOPICS.software],
    whoToFollowEligible: isForYou,
    feedSurveyEligible: isForYou,
    adFixtures,
    promptCount: isForYou ? 1 : 0,
    jetfuelFrameCount: 0,
    viewerLoggedOut: false,
    viewerAge: { status: 'known', age: 25 },
    viewerAccountCountryCode: 'cn',
    viewerCountryCode: 'cn',
    ipAddress: '',
    viewerAllowsSensitiveMedia: false,
    viewerNsfwConsumption: 'non_consumer',
  };
}

export function applyViewerProfileToContext(
  base: FilterContext,
  profile: ViewerProfile
): FilterContext {
  const followedAuthorIds = [...profile.followedAuthorIds];
  const engagedSemanticIds = profile.likedTopicIds.length
    ? [...profile.likedTopicIds]
    : base.engagedSemanticIds;
  return {
    ...base,
    followedAuthorIds,
    followedCount: followedAuthorIds.length,
    blockedUsers: [...profile.blockedUsers],
    mutedUsers: [...profile.mutedUsers],
    mutedKeywords: [...profile.mutedKeywords],
    understoodLanguages: [...profile.understoodLanguages],
    viewerCountryCode: profile.viewerCountryCode,
    viewerAccountCountryCode: profile.viewerCountryCode,
    viewerAllowsSensitiveMedia: profile.viewerAllowsSensitiveMedia,
    viewerNsfwConsumption: profile.viewerNsfwConsumption,
    viewerFollowerCount: profile.viewerFollowerCount,
    userAccountAgeSeconds: profile.userAccountAgeSeconds,
    excludeVideos: base.excludeVideos || profile.excludeVideos,
    topicIds: profile.topicIds.length ? [...profile.topicIds] : base.topicIds,
    excludedTopicIds: profile.notInterestedTopicIds.length
      ? [...profile.notInterestedTopicIds]
      : base.excludedTopicIds,
    engagedSemanticIds,
  };
}

export function applyViewerAffinityToCandidates(
  candidates: TweetCandidate[],
  profile: ViewerProfile
): TweetCandidate[] {
  const followed = new Set(profile.followedAuthorIds);
  const likedTweets = new Set(profile.likedTweetIds);
  const notInterestedTweets = new Set(profile.notInterestedTweetIds);
  const likedAuthors = new Set(profile.likedAuthorIds);
  const notInterestedAuthors = new Set(profile.notInterestedAuthorIds);
  const likedTopics = new Set([...profile.likedTopicIds, ...profile.topicIds]);
  const notInterestedTopics = new Set(profile.notInterestedTopicIds);

  return candidates.map((candidate) => {
    const isInNetwork = candidate.authorId === CURRENT_USER_ID || followed.has(candidate.authorId);
    let authorAffinity = isInNetwork ? 0.25 : 0;
    if (likedAuthors.has(candidate.authorId)) authorAffinity += 0.65;
    if (notInterestedAuthors.has(candidate.authorId)) authorAffinity -= 0.85;
    if (likedTweets.has(candidate.id)) authorAffinity += 0.35;
    if (notInterestedTweets.has(candidate.id)) authorAffinity -= 0.9;

    const topics = candidate.filteredTopicIds || [];
    let topicAffinity = 0;
    if (topics.some((topicId) => likedTopics.has(topicId))) topicAffinity += 0.55;
    if (topics.some((topicId) => notInterestedTopics.has(topicId))) topicAffinity -= 0.75;

    const input: TweetInput = {
      content: candidate.content,
      hasMedia: candidate.hasVideo ? 'video' : candidate.hasImage ? 'image' : 'none',
      videoDurationMs: candidate.videoDurationMs,
      authorType: candidate.authorVerified
        ? (candidate.authorFollowers ?? 0) > 100_000
          ? 'influencer'
          : 'verified'
        : 'normal',
      followerCount: candidate.authorFollowers ?? 1_000,
    };
    const seed = hashString(`${candidate.id}|${candidate.content}`) || 1;
    const phoenixScores = simulatePhoenixScores(input, seed, {
      authorAffinity,
      topicAffinity,
      isInNetwork,
    });

    return {
      ...candidate,
      inNetwork: isInNetwork,
      phoenixScores,
    };
  });
}

export function createCustomTweetCandidate(
  input: TweetInput,
  profile: ViewerProfile,
  index = 0
): TweetCandidate {
  const id = generateSnowflakeIdFromAge(0.05, 8_000 + index);
  const filteredTopicIds = inferTopicIds(input.content, input.content);
  const authorId = 'custom-author';
  const isInNetwork = profile.followedAuthorIds.includes(authorId);
  const likedTopics = new Set([...profile.likedTopicIds, ...profile.topicIds]);
  const notInterestedTopics = new Set(profile.notInterestedTopicIds);
  const topicAffinity = filteredTopicIds.some((t) => likedTopics.has(t))
    ? 0.55
    : filteredTopicIds.some((t) => notInterestedTopics.has(t))
      ? -0.75
      : 0;
  const phoenixScores = simulatePhoenixScores(input, hashString(`${id}|${input.content}`) || 1, {
    authorAffinity: isInNetwork ? 0.25 : 0,
    topicAffinity,
    isInNetwork,
  });
  const metrics = computeEngagementMetrics(input.followerCount, 0.05, hashString(id) || 1);

  return {
    id,
    content: input.content,
    contentZh: input.content,
    authorId,
    authorName: 'Custom Post',
    authorNameZh: '自定义帖子',
    authorFollowers: input.followerCount,
    authorVerified: input.authorType !== 'normal',
    authorAvatar: '✍️',
    isCustom: true,
    hasImage: input.hasMedia === 'image',
    hasVideo: input.hasMedia === 'video',
    videoDurationMs: input.hasMedia === 'video' ? input.videoDurationMs ?? 45_000 : undefined,
    createdAt: Date.now() - 180_000,
    inNetwork: isInNetwork,
    ancestors: [],
    ancestorUserIds: [],
    isRetweet: false,
    visibilityAction: 'allow',
    dropAncillaryPosts: false,
    authorBlocksViewer: false,
    quotedAuthorBlocksViewer: false,
    filteredTopicIds,
    unfilteredTopicIds: [...new Set([...filteredTopicIds, TOPICS.news])],
    followingRepliedUserIds: [],
    languageCode: /[\u4e00-\u9fff]/.test(input.content) ? 'zh' : 'en',
    ...metrics,
    isMutualFollowAuthor: false,
    authorFollowsViewer: false,
    nsfwAuthor: false,
    brandSafetyVerdict: 'safe',
    safetyLabels: ['GROK_SFA', 'PTOS_REVIEWED'],
    visibilityFeatures: { authorState: 'active' },
    semanticIds: filteredTopicIds,
    embedding: topicEmbedding(filteredTopicIds, hashString(input.content) || 7),
    phoenixScores,
    filtered: false,
  };
}
