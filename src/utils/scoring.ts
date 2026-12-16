import type {
  AnalysisResult,
  HeadContribution,
  PhoenixScores,
  TweetCandidate,
  TweetInput,
  WeightConfig,
} from '@/core/types';
import {
  RANKING_CONSTANTS,
  UPSTREAM_DEFAULT_WEIGHTS,
  VALUE_MODEL_FIXED_WEIGHTS,
} from '@/data/upstreamSnapshot';

export interface ViewerBias {
  authorAffinity?: number;
  topicAffinity?: number;
  isInNetwork?: boolean;
}

export type HeatTweetMeta = Partial<
  Pick<TweetInput, 'hasMedia' | 'videoDurationMs' | 'followerCount' | 'authorType'>
> & {
  inNetwork?: boolean;
  isMutualFollowAuthor?: boolean;
};

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

export function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function generateSeedFromInput(tweet: TweetInput): number {
  return hashString(
    `${tweet.content}|${tweet.hasMedia}|${tweet.authorType}|${tweet.followerCount}|${tweet.videoDurationMs || 0}`
  );
}

export function createSeededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

function jitter(base: number, rng: () => number, maxFraction = 0.06): number {
  return base * (1 + (rng() * 2 - 1) * maxFraction);
}

/**
 * Produces deterministic synthetic values for the published Phoenix output heads.
 * Uses smooth, unsaturated scaling so content, media, author tier, and viewer affinity
 * drive realistic action probabilities rather than saturating at 1.0.
 */
export function simulatePhoenixScores(
  tweet: TweetInput,
  seed?: number,
  viewerBias?: ViewerBias
): PhoenixScores {
  const rng = createSeededRandom(seed ?? generateSeedFromInput(tweet));

  const followerSignal = clamp(Math.log10(Math.max(10, tweet.followerCount)) / 8, 0.12, 0.85);
  let contentSignal = 0;
  if (tweet.content.length > 200) contentSignal += 0.10;
  else if (tweet.content.length > 100) contentSignal += 0.06;
  else if (tweet.content.length > 40) contentSignal += 0.02;
  else if (tweet.content.length < 20) contentSignal -= 0.05;

  const hasQuestion = tweet.content.includes('?') || tweet.content.includes('？');
  if (hasQuestion) contentSignal += 0.06;

  let contentQuality = 0;
  if (/[!！]{2,}/.test(tweet.content)) contentQuality -= 0.04;
  if ((tweet.content.match(/@\w+/g)?.length || 0) > 3) contentQuality -= 0.06;
  if ((tweet.content.match(/#\w+/g)?.length || 0) > 5) contentQuality -= 0.08;

  const emojiCount = (tweet.content.match(/[\u{1F300}-\u{1F9FF}]/gu) || []).length;
  if (emojiCount > 0 && emojiCount <= 3) contentQuality += 0.02;
  else if (emojiCount > 5) contentQuality -= 0.04;

  const mediaSignal = tweet.hasMedia === 'video' ? 0.14 : tweet.hasMedia === 'image' ? 0.10 : 0;
  const authorTierSignal = tweet.authorType === 'influencer'
    ? 0.08
    : tweet.authorType === 'verified'
      ? 0.04
      : 0;

  const authorAffinity = clamp(viewerBias?.authorAffinity ?? 0, -1, 1);
  const topicAffinity = clamp(viewerBias?.topicAffinity ?? 0, -1, 1);
  const inNetworkBoost = viewerBias?.isInNetwork ? 0.07 : 0;
  const affinityShift = authorAffinity * 0.18 + topicAffinity * 0.14 + inNetworkBoost;

  const signal = clamp(
    0.16 + followerSignal * 0.36 + contentSignal + contentQuality + mediaSignal + authorTierSignal + affinityShift,
    0.05,
    0.95
  );

  const favoriteScore = clamp(jitter(0.03 + signal * 0.38, rng), 0.03, 0.42);
  const replyScore = clamp(
    jitter(0.006 + signal * 0.08 + (hasQuestion ? 0.024 : 0), rng),
    0.006,
    0.11
  );
  const retweetScore = clamp(jitter(0.008 + signal * 0.125, rng), 0.008, 0.14);
  const photoExpandScore = tweet.hasMedia === 'image'
    ? clamp(jitter(0.16 + signal * 0.36, rng), 0.12, 0.56)
    : clamp(jitter(0.012, rng), 0.005, 0.02);
  const videoOpenScore = tweet.hasMedia === 'video'
    ? clamp(jitter(0.18 + signal * 0.36, rng), 0.14, 0.58)
    : clamp(jitter(0.006, rng), 0.002, 0.012);
  const clickScore = clamp(
    jitter(0.03 + signal * 0.25 + (tweet.hasMedia !== 'none' ? 0.03 : 0), rng),
    0.03,
    0.32
  );
  const openLinkScore = clamp(jitter(clickScore * 0.44, rng), 0.01, 0.15);
  const profileClickScore = clamp(
    jitter(0.01 + signal * 0.105 + authorTierSignal * 0.28, rng),
    0.01,
    0.14
  );

  let vqvDurationBoost = 0;
  if (tweet.hasMedia === 'video' && tweet.videoDurationMs) {
    const durationSeconds = tweet.videoDurationMs / 1_000;
    if (durationSeconds >= 30 && durationSeconds <= 60) vqvDurationBoost = 0.09;
    else if (durationSeconds <= 180) vqvDurationBoost = 0.06;
    else vqvDurationBoost = 0.03;
  }

  const vqvScore = tweet.hasMedia === 'video'
    ? clamp(jitter(0.08 + signal * 0.28 + vqvDurationBoost, rng), 0.08, 0.48)
    : 0.006;
  const shareScore = clamp(jitter(0.006 + signal * 0.092, rng), 0.006, 0.10);
  const shareViaDmScore = clamp(jitter(0.003 + signal * 0.05, rng), 0.003, 0.055);
  const shareViaCopyLinkScore = clamp(jitter(0.003 + signal * 0.045, rng), 0.003, 0.05);
  const dwellScore = clamp(
    jitter(0.10 + signal * 0.44 + Math.min(tweet.content.length / 600, 0.12), rng),
    0.10,
    0.68
  );
  const quoteScore = clamp(
    jitter(0.003 + signal * 0.05 + (hasQuestion ? 0.007 : 0), rng),
    0.003,
    0.06
  );
  const quotedClickScore = clamp(jitter(0.04 + signal * 0.14, rng), 0.03, 0.22);
  const quotedVqvScore = tweet.hasMedia === 'video'
    ? clamp(jitter(vqvScore * 0.38, rng), 0.02, 0.20)
    : clamp(jitter(quoteScore * 0.22, rng), 0.002, 0.02);
  const followAuthorScore = clamp(
    jitter(0.002 + signal * 0.044 * (viewerBias?.isInNetwork ? 0.35 : 1), rng),
    0.002,
    0.05
  );
  const postUnexploredScore = clamp(jitter(0.58 - followerSignal * 0.46, rng), 0.08, 0.72);

  const negativeBase = clamp(
    0.011 - contentQuality * 0.14 - authorAffinity * 0.007 - topicAffinity * 0.005 - (viewerBias?.isInNetwork ? 0.003 : 0),
    0.002,
    0.028
  );
  const notInterestedScore = clamp(jitter(negativeBase, rng), 0.002, 0.030);
  const muteAuthorScore = clamp(jitter(negativeBase * 0.19, rng), 0.0004, 0.006);
  const blockAuthorScore = clamp(jitter(negativeBase * 0.12, rng), 0.0002, 0.004);
  const reportScore = clamp(jitter(negativeBase * 0.036, rng), 0.00005, 0.0012);
  const notDwelledScore = clamp(jitter(0.38 - dwellScore * 0.42, rng), 0.06, 0.38);

  // Upstream scoring consumes these continuous outputs in seconds.
  const dwellTime = Math.max(
    0.8,
    jitter(1.2 + tweet.content.length * 0.045 + (tweet.hasMedia !== 'none' ? 2.4 : 0) + signal * 2.5, rng)
  );
  const clickDwellTime = Math.max(0.3, jitter(dwellTime * clickScore * 1.15, rng));
  const grokAnalyzeScore = clamp(jitter(0.008 + signal * 0.055, rng), 0.005, 0.075);
  const completionScore = tweet.hasMedia === 'video'
    ? clamp(jitter(0.08 + signal * 0.24 + vqvDurationBoost * 0.75, rng), 0.08, 0.42)
    : 0;
  // Home excursion heads are continuous seconds returned only for the home request.
  const homeVideoContinuationSecs = tweet.hasMedia === 'video'
    ? dwellTime * videoOpenScore * (0.7 + rng() * 0.5)
    : 0;
  const homeProfileVisitSecs = dwellTime * profileClickScore * (0.6 + rng() * 0.6);
  // Drawn last so existing seeded fixture scores stay stable.
  const homeFutureTime5mSecs = Math.max(0.5, jitter(dwellTime * (0.5 + rng() * 0.9), rng));

  return {
    favoriteScore,
    replyScore,
    retweetScore,
    photoExpandScore,
    videoOpenScore,
    clickScore,
    openLinkScore,
    profileClickScore,
    vqvScore,
    shareScore,
    shareViaDmScore,
    shareViaCopyLinkScore,
    dwellScore,
    quoteScore,
    quotedClickScore,
    quotedVqvScore,
    followAuthorScore,
    postUnexploredScore,
    postVideoScore: tweet.hasMedia === 'video' ? clamp(jitter(replyScore * 0.16, rng), 0.002, 0.025) : 0,
    grokAnalyzeScore,
    completionScore,
    notInterestedScore,
    blockAuthorScore,
    muteAuthorScore,
    reportScore,
    notDwelledScore,
    dwellTime,
    clickDwellTime,
    homeVideoContinuationSecs,
    homeProfileVisitSecs,
    homeFutureTime5mSecs,
  };
}

export interface WeightedScoreBreakdown {
  positive: number;
  negative: number;
  combined: number;
  score: number;
  vqvEligible: boolean;
  quotedVqvEligible: boolean;
  bidirectionalBoostEligible: boolean;
  topHeads: HeadContribution[];
}

function apply(value: number | undefined, weight: number): number {
  return (value ?? 0) * weight;
}

const TOP_HEADS = 3;
const MIN_HEAD_SHARE = 0.1;

/** Mirrors Home Mixer value_model::weighted_score and xai-value-model fusion. */
export function computeWeightedScore(
  candidate: TweetCandidate,
  weights: WeightConfig,
  viewerFollowerCount: number
): WeightedScoreBreakdown {
  const scores = candidate.phoenixScores;
  const bidirectionalBoostEligible =
    !candidate.inReplyToTweetId &&
    !candidate.originalTweetId &&
    candidate.isMutualFollowAuthor === true;
  const replyWeight = weights.replyWeight + (
    bidirectionalBoostEligible ? weights.bidirectionalFollowReplyWeightBoost : 0
  );
  const dwellWeight = weights.dwellWeight + (
    bidirectionalBoostEligible ? weights.bidirectionalFollowDwellWeightBoost : 0
  );
  const vqvEligible =
    viewerFollowerCount < RANKING_CONSTANTS.maxViewerFollowersForVqv &&
    (candidate.videoDurationMs ?? 0) > weights.minVideoDurationMs;
  const quotedVqvEligible =
    !weights.enableQuotedVqvDurationCheck ||
    (candidate.quotedVideoDurationMs ?? 0) > weights.minVideoDurationMs;
  const completionEligible =
    (candidate.videoDurationMs ?? 0) > weights.completionMinVideoDurationMs;
  const completion = completionEligible && Number.isFinite(scores.completionScore)
    ? Math.min(Math.max(scores.completionScore ?? 0, 0), 1)
    : 0;
  const postUnexploredActive = !weights.postUnexploredInNetworkOnly || candidate.inNetwork;

  const videoContinuationTerm = VALUE_MODEL_FIXED_WEIGHTS.videoContinuation > 0
    ? apply(
        (scores.videoOpenScore ?? 0) * (scores.homeVideoContinuationSecs ?? 0),
        VALUE_MODEL_FIXED_WEIGHTS.videoContinuation
      ) * (1 + weights.completionWeight * completion)
    : 0;
  const completionTerm = VALUE_MODEL_FIXED_WEIGHTS.videoContinuation === 0 && weights.completionWeight > 0
    ? weights.completionWeight * completion
    : 0;

  const terms: Array<[string, number]> = [
    ['favorite', apply(scores.favoriteScore, weights.favoriteWeight)],
    ['reply', apply(scores.replyScore, replyWeight)],
    ['retweet', apply(scores.retweetScore, weights.retweetWeight)],
    ['photo_expand', apply(scores.photoExpandScore, weights.photoExpandWeight)],
    ['video_open', apply(scores.videoOpenScore, weights.videoOpenWeight)],
    ['click', apply(scores.clickScore, weights.clickWeight)],
    ['open_link', apply(scores.openLinkScore, weights.openLinkWeight)],
    ['profile_click', apply(scores.profileClickScore, weights.profileClickWeight)],
    ['vqv', apply(scores.vqvScore, vqvEligible ? weights.vqvWeight : 0)],
    ['share', apply(scores.shareScore, weights.shareWeight)],
    ['share_via_dm', apply(scores.shareViaDmScore, weights.shareViaDmWeight)],
    ['share_via_copy_link', apply(scores.shareViaCopyLinkScore, weights.shareViaCopyLinkWeight)],
    ['dwell', apply(scores.dwellScore, dwellWeight)],
    ['quote', apply(scores.quoteScore, weights.quoteWeight)],
    ['quoted_click', apply(scores.quotedClickScore, weights.quotedClickWeight)],
    ['quoted_vqv', apply(scores.quotedVqvScore, quotedVqvEligible ? weights.quotedVqvWeight : 0)],
    ['dwell_time', apply(scores.dwellTime, weights.dwellTimeWeight)],
    ['click_dwell_time', apply(scores.clickDwellTime, weights.clickDwellTimeWeight)],
    ['video_continuation', videoContinuationTerm],
    ['completion', completionTerm],
    ['profile_visit_secs',
      apply((scores.profileClickScore ?? 0) * (scores.homeProfileVisitSecs ?? 0), VALUE_MODEL_FIXED_WEIGHTS.profileVisitSecs)],
    ['follow_author', apply(scores.followAuthorScore, weights.followAuthorWeight)],
    ['not_interested', apply(scores.notInterestedScore, weights.notInterestedWeight)],
    ['block_author', apply(scores.blockAuthorScore, weights.blockAuthorWeight)],
    ['mute_author', apply(scores.muteAuthorScore, weights.muteAuthorWeight)],
    ['report', apply(scores.reportScore, weights.reportWeight)],
    ['not_dwelled', apply(scores.notDwelledScore, weights.notDwelledWeight)],
    ['post_unexplored', apply(scores.postUnexploredScore, postUnexploredActive ? weights.postUnexploredWeight : 0)],
    ['post_video', apply(scores.postVideoScore, weights.postVideoWeight)],
    ['grok_analyze', apply(scores.grokAnalyzeScore, weights.grokAnalyzeWeight)],
    ['future_time_5m', apply(scores.homeFutureTime5mSecs, VALUE_MODEL_FIXED_WEIGHTS.futureTime5m)],
  ];

  let positive = 0;
  let negative = 0;
  for (const [, term] of terms) {
    if (term >= 0) positive += term;
    else negative -= term;
  }

  const combined = positive - negative;
  const configuredPositiveWeightSum =
    weights.favoriteWeight +
    weights.replyWeight +
    (bidirectionalBoostEligible
      ? weights.bidirectionalFollowReplyWeightBoost + weights.bidirectionalFollowDwellWeightBoost
      : 0) +
    weights.retweetWeight +
    weights.photoExpandWeight +
    weights.videoOpenWeight +
    weights.clickWeight +
    weights.openLinkWeight +
    weights.profileClickWeight +
    weights.vqvWeight +
    weights.shareWeight +
    weights.shareViaDmWeight +
    weights.shareViaCopyLinkWeight +
    weights.dwellWeight +
    weights.quoteWeight +
    weights.quotedClickWeight +
    weights.quotedVqvWeight +
    weights.followAuthorWeight +
    weights.dwellTimeWeight +
    weights.clickDwellTimeWeight +
    weights.completionWeight +
    weights.postUnexploredWeight +
    weights.postVideoWeight +
    weights.grokAnalyzeWeight;
  const configuredNegativeWeightSum = -(
    weights.notInterestedWeight +
    weights.blockAuthorWeight +
    weights.muteAuthorWeight +
    weights.reportWeight +
    weights.notDwelledWeight
  );
  const totalWeightSum = configuredPositiveWeightSum + configuredNegativeWeightSum;
  const score = totalWeightSum === 0
    ? Math.max(combined, 0)
    : combined < 0
      ? ((combined + configuredNegativeWeightSum) / totalWeightSum) * weights.negativeScoresOffset
      : combined + weights.negativeScoresOffset;

  const totalContribution = positive + negative;
  const headShare = (contribution: number) =>
    totalContribution > 0 ? Math.abs(contribution) / totalContribution : 0;
  const sortedTerms = terms.sort((left, right) => Math.abs(right[1]) - Math.abs(left[1]));
  const top = sortedTerms
    .slice(0, TOP_HEADS)
    .filter(([, contribution]) => headShare(contribution) >= MIN_HEAD_SHARE);
  if (!top.some(([, contribution]) => contribution > 0)) {
    const positiveTerm = sortedTerms.find(([, contribution]) => contribution > 0);
    if (positiveTerm) {
      top.splice(TOP_HEADS - 1);
      top.push(positiveTerm);
    }
  }
  top.sort((left, right) => Number(left[1] <= 0) - Number(right[1] <= 0));
  const topHeads = top.map(([head, contribution]) => ({
    head,
    contribution,
    share: headShare(contribution),
  }));

  return {
    topHeads,
    positive,
    negative,
    combined,
    score,
    vqvEligible,
    quotedVqvEligible,
    bidirectionalBoostEligible,
  };
}

function buildSyntheticCandidate(
  scores: PhoenixScores,
  tweetMeta?: HeatTweetMeta
): TweetCandidate {
  return {
    id: 'synthetic-analyzer-candidate',
    content: '',
    authorId: 'synthetic-author',
    authorName: 'Synthetic',
    authorFollowers: tweetMeta?.followerCount ?? 1_000,
    authorVerified: tweetMeta?.authorType === 'verified' || tweetMeta?.authorType === 'influencer',
    hasImage: tweetMeta?.hasMedia === 'image',
    hasVideo: tweetMeta?.hasMedia === 'video',
    videoDurationMs: tweetMeta?.videoDurationMs ?? (tweetMeta?.hasMedia === 'video' ? 45_000 : undefined),
    createdAt: 0,
    isRetweet: false,
    inNetwork: tweetMeta?.inNetwork ?? true,
    isMutualFollowAuthor: tweetMeta?.isMutualFollowAuthor ?? false,
    phoenixScores: scores,
    filtered: false,
  };
}

function mapWeightedBreakdownToHeat(
  breakdown: WeightedScoreBreakdown,
  weights: WeightConfig
): number {
  const offset = Math.max(weights.negativeScoresOffset, 0);
  const centeredSignal = breakdown.score > offset
    ? breakdown.score - offset
    : breakdown.combined;
  const logistic = 100 / (1 + Math.exp(-(centeredSignal - (offset + 1.15)) / 1.45));
  return clamp(Math.round(logistic * 10) / 10, 0, 100);
}

export function calculateHeatScore(
  scores: PhoenixScores,
  weights?: WeightConfig,
  tweetMeta?: HeatTweetMeta
): number {
  const activeWeights = weights ?? UPSTREAM_DEFAULT_WEIGHTS;
  const candidate = buildSyntheticCandidate(scores, tweetMeta);
  const breakdown = computeWeightedScore(candidate, activeWeights, 1_000);
  return mapWeightedBreakdownToHeat(breakdown, activeWeights);
}

export function analyzeTweetWithWeights(
  input: TweetInput,
  weights?: WeightConfig,
  viewerFollowerCount = 1_000
): {
  phoenixScores: PhoenixScores;
  heatScore: number;
  weightedScore: number;
  weightedBreakdown: NonNullable<AnalysisResult['weightedBreakdown']>;
} {
  const activeWeights = weights ?? UPSTREAM_DEFAULT_WEIGHTS;
  const phoenixScores = simulatePhoenixScores(input);
  const candidate = buildSyntheticCandidate(phoenixScores, {
    hasMedia: input.hasMedia,
    videoDurationMs: input.videoDurationMs,
    followerCount: input.followerCount,
    authorType: input.authorType,
  });
  const breakdown = computeWeightedScore(candidate, activeWeights, viewerFollowerCount);
  const heatScore = mapWeightedBreakdownToHeat(breakdown, activeWeights);
  return {
    phoenixScores,
    heatScore,
    weightedScore: breakdown.score,
    weightedBreakdown: {
      positive: breakdown.positive,
      negative: breakdown.negative,
      combined: breakdown.combined,
      score: breakdown.score,
      topHeads: breakdown.topHeads,
    },
  };
}

export function getHeatLevel(score: number): {
  level: 'low' | 'medium' | 'high' | 'viral';
  label: string;
  labelZh: string;
  color: string;
} {
  if (score >= 80) return { level: 'viral', label: 'High synthetic score', labelZh: '高模拟分', color: '#EF4444' };
  if (score >= 60) return { level: 'high', label: 'Above average', labelZh: '偏高', color: '#F97316' };
  if (score >= 40) return { level: 'medium', label: 'Average', labelZh: '中等', color: '#EAB308' };
  return { level: 'low', label: 'Below average', labelZh: '偏低', color: '#22C55E' };
}

type DisplayScoreKey = Exclude<
  keyof PhoenixScores,
  'dwellTime' | 'clickDwellTime' | 'homeVideoContinuationSecs' | 'homeProfileVisitSecs' | 'homeFutureTime5mSecs' | 'activeSecs5mResidualNorm'
>;

export const SCORE_LABELS: Record<DisplayScoreKey, {
  name: string;
  nameZh: string;
  type: 'positive' | 'negative';
}> = {
  favoriteScore: { name: 'Like', nameZh: '点赞', type: 'positive' },
  replyScore: { name: 'Reply', nameZh: '回复', type: 'positive' },
  retweetScore: { name: 'Repost', nameZh: '转帖', type: 'positive' },
  photoExpandScore: { name: 'Photo Expand', nameZh: '图片展开', type: 'positive' },
  videoOpenScore: { name: 'Video Open', nameZh: '打开视频', type: 'positive' },
  clickScore: { name: 'Post Click', nameZh: '点击帖子', type: 'positive' },
  openLinkScore: { name: 'Open Link', nameZh: '打开链接', type: 'positive' },
  profileClickScore: { name: 'Profile Click', nameZh: '点击主页', type: 'positive' },
  vqvScore: { name: 'Video Quality View', nameZh: '视频质量观看', type: 'positive' },
  shareScore: { name: 'Share', nameZh: '分享', type: 'positive' },
  shareViaDmScore: { name: 'Share via DM', nameZh: '私信分享', type: 'positive' },
  shareViaCopyLinkScore: { name: 'Copy Link', nameZh: '复制链接', type: 'positive' },
  dwellScore: { name: 'Dwell', nameZh: '停留', type: 'positive' },
  quoteScore: { name: 'Quote', nameZh: '引用', type: 'positive' },
  quotedClickScore: { name: 'Quoted Click', nameZh: '点击引用', type: 'positive' },
  quotedVqvScore: { name: 'Quoted VQV', nameZh: '引用视频观看', type: 'positive' },
  followAuthorScore: { name: 'Follow', nameZh: '关注', type: 'positive' },
  postUnexploredScore: { name: 'Post Unexplored', nameZh: '未充分探索', type: 'positive' },
  postVideoScore: { name: 'Post Video', nameZh: '发布视频', type: 'positive' },
  grokAnalyzeScore: { name: 'Grok Analyze', nameZh: 'Grok 分析', type: 'positive' },
  completionScore: { name: 'Video Completion', nameZh: '视频完播', type: 'positive' },
  notInterestedScore: { name: 'Not Interested', nameZh: '不感兴趣', type: 'negative' },
  blockAuthorScore: { name: 'Block', nameZh: '屏蔽', type: 'negative' },
  muteAuthorScore: { name: 'Mute', nameZh: '静音', type: 'negative' },
  reportScore: { name: 'Report', nameZh: '举报', type: 'negative' },
  notDwelledScore: { name: 'Not Dwelled', nameZh: '未停留', type: 'negative' },
};

export const CONTINUOUS_OUTPUT_LABELS = {
  dwellTime: { name: 'Continuous Dwell', nameZh: '连续停留时长', unit: 's' },
  clickDwellTime: { name: 'Click Dwell', nameZh: '点击后停留时长', unit: 's' },
  homeVideoContinuationSecs: { name: 'Home Video Continuation', nameZh: '首页视频续看时长', unit: 's' },
  homeProfileVisitSecs: { name: 'Home Profile Visit', nameZh: '首页主页访问时长', unit: 's' },
  homeFutureTime5mSecs: { name: 'Home Future Time 5m', nameZh: '首页未来 5 分钟时长', unit: 's' },
} as const;

export function contributionLabel(head: string): { name: string; nameZh: string } {
  const key = head.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return SCORE_LABELS[(key + 'Score') as keyof typeof SCORE_LABELS]
    ?? CONTINUOUS_OUTPUT_LABELS[key as keyof typeof CONTINUOUS_OUTPUT_LABELS]
    ?? { name: head, nameZh: head };
}
