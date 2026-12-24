import type { FilterConfig, FilterContext, FilterResult, TweetCandidate } from '@/core/types';
import {
  ALL_PRODUCTION_TOPIC_IDS,
  TOPIC_CATEGORY_MAP,
  expandSupertopic,
  expandTopicIds,
} from '@/data/upstreamPolicyData';
import { extractTimestampFromSnowflake } from '@/utils/snowflake';
import { containsKeywordSequence, tokenizePostText } from '@/utils/textTokens';
import { CACHED_POSTS_MIN_COUNT, FILTER_DEFAULTS } from '@/data/upstreamSnapshot';
import { hydrateServedTweetIds } from '@/core/servedHistory';

type FilterTuple = readonly [
  id: string,
  name: string,
  nameZh: string,
  description: string,
  descriptionZh: string,
];

const PRE_SCORING_SPECS: readonly FilterTuple[] = [
  [
    'drop_duplicates',
    'DropDuplicatesFilter',
    '重复帖子过滤器',
    'Deduplicate candidates with identical tweet IDs across retrieval sources while merging provenance.',
    '去除不同召回来源中重复的帖子 ID，并合并保留其召回来源标记。',
  ],
  [
    'core_data_hydration',
    'CoreDataHydrationFilter',
    '核心数据补全过滤器',
    'Drop candidates missing a valid non-zero authorId after core hydration.',
    '过滤在核心数据补全后仍缺少有效非零作者 ID 的候选帖子。',
  ],
  [
    'non_nsfw_consumer_soft_nsfw',
    'NonNsfwConsumerSoftNsfwFilter',
    '非敏感内容消费者软 NSFW 过滤器',
    'Disabled by published default; would otherwise drop out-of-network SOFT_NSFW posts when the viewer is not an NSFW consumer.',
    '公开默认关闭；开启时会在查看者非 NSFW 消费用户时过滤关注外带 SOFT_NSFW 标签的帖子。',
  ],
  [
    'age',
    'AgeFilter',
    '时效过滤器',
    'Drop posts older than maxTweetAgeHours (default 48h) or with invalid Snowflake timestamps.',
    '过滤超过 maxTweetAgeHours（默认 48 小时）或 Snowflake 时间戳无效的帖子。',
  ],
  [
    'self_tweet',
    'SelfTweetFilter',
    '自己帖子过滤器',
    'Drop posts authored by the current viewer (authorId === currentUserId).',
    '过滤当前查看者自己发布的帖子（authorId === currentUserId）。',
  ],
  [
    'oon_retweet_reply',
    'OONRetweetReplyFilter',
    '关注外转帖回复过滤器',
    'Drop out-of-network replies and reposts, as well as orphan replies missing ancestor IDs.',
    '过滤关注外回复和转帖，以及缺少祖先链路信息的孤立回复。',
  ],
  [
    'oon_nsfw_simclusters',
    'OONNsfwSimclustersFilter',
    'SimClusters 敏感内容过滤器',
    'Drop out-of-network candidates retrieved via SimclustersSource whose author is flagged nsfwAuthor.',
    '过滤来自 SimclustersSource 且作者标记为 nsfwAuthor 的关注外帖子。',
  ],
  [
    'retweet_deduplication',
    'RetweetDeduplicationFilter',
    '转帖去重过滤器',
    'Deduplicate multiple reposts pointing to the same originalTweetId while merging retrieval sources.',
    '对指向同一原帖的多条转帖去重，并合并其召回来源。',
  ],
  [
    'ineligible_subscription',
    'IneligibleSubscriptionFilter',
    '订阅资格过滤器',
    'Drop subscriber-only posts unless the viewer is subscribed to subscriptionAuthorId.',
    '过滤查看者未订阅作者的订阅专属帖子。',
  ],
  [
    'previously_seen_posts',
    'PreviouslySeenPostsFilter',
    '已看内容过滤器',
    'Drop posts whose ID, originalTweetId, or parent ID matches seenTweetIds or the impression Bloom filter.',
    '过滤帖子 ID、原帖 ID 或父帖 ID 已存在于已看列表或曝光布隆过滤器中的内容。',
  ],
  [
    'previously_seen_posts_backup',
    'PreviouslySeenPostsBackupFilter',
    '已曝光内容备用过滤器',
    'Drop posts whose ID or related IDs match the fallback impressedTweetIds list.',
    '使用备用已曝光帖子 ID 列表过滤近期已展示过的帖子。',
  ],
  [
    'previously_served_posts',
    'PreviouslyServedPostsFilter',
    '已下发内容过滤器',
    'Drop posts served in recent servedHistory (within 10 minutes, up to 100 IDs, excluding video carousels).',
    '过滤最近 10 分钟内已下发历史（最多 100 条 ID，不含视频轮播）中的帖子。',
  ],
  [
    'muted_keyword',
    'ViewerMutedKeywordFilter',
    '查看者静音关键词过滤器',
    'Drop posts matching any mutedKeywords phrase (exact token-sequence match for Latin words, substring match for CJK).',
    '过滤命中静音关键词的帖子（英文按词序匹配，中日韩字符按子串匹配）。',
  ],
  [
    'author_socialgraph',
    'AuthorSocialgraphFilter',
    '作者社交图过滤器',
    'Drop posts from blocked or muted authors, blocked quoted/reposted authors, or authors who block the viewer.',
    '过滤已屏蔽或静音作者、被屏蔽的原帖/引用作者，以及反向屏蔽查看者的帖子。',
  ],
  [
    'licensed_gambling_content',
    'LicensedGamblingContentFilter',
    '持牌赌博内容过滤器',
    'Disabled by published default; drops posts, reposts, quotes, and replies involving unfollowed licensed gambling accounts for opted-out viewers in AU/GB.',
    '公开默认关闭；开启时对 AU/GB 等选择退出的查看者过滤涉及未关注持牌赌博账号的帖子、转帖、引用及回复。',
  ],
  [
    'video',
    'VideoFilter',
    '视频过滤器',
    'When excludeVideos is enabled, drop posts containing direct or quoted video media.',
    '当启用 excludeVideos 时，过滤正文或引用内容包含视频的帖子。',
  ],
  [
    'topic_ids',
    'TopicIdsFilter',
    '话题过滤器',
    'Enforce requested topicIds inclusion and excludedTopicIds exclusion rules using topic and supertopic mappings.',
    '根据请求话题与屏蔽话题列表及超话题映射关系过滤候选帖子。',
  ],
  [
    'new_user_min_engagement',
    'NewUserMinEngagementFilter',
    '新用户最低互动过滤器',
    'For new accounts inside the configured age window and below the max scoring sequence length, drop out-of-network posts below the minimum engagement threshold.',
    '对处于新用户窗口期且评分序列长度低于上限的账号，过滤互动量低于最小阈值的关注外帖子。',
  ],
  [
    'inventory_holdout',
    'InventoryHoldoutFilter',
    '库存留出过滤器',
    'Deterministically hold out configured percentages of originals, replies, or reposts using u64 hash bucketing.',
    '通过 u64 哈希分桶，按配置比例留出指定百分比的原创、回复或转帖。',
  ],
  [
    'fair_share_ranking',
    'FairShareRankingFilter',
    '来源比例评分预算过滤器',
    'Cap candidates at the 2,800-post scoring budget using largest-remainder proportional allocation across sources.',
    '当候选超过 2,800 条评分预算时，按各召回来源占比以最大余数法截断。',
  ],
];

const POST_SELECTION_SPECS: readonly FilterTuple[] = [
  [
    'vf',
    'VFFilter',
    '可见性过滤器',
    'Drop candidates whose VFCandidateHydrator visibility verdict is drop (safety labels, account state, geo, takedown, or NSFW policy).',
    '过滤可见性规则判定为 drop 的帖子（含安全标签、账号状态、地区屏蔽与合规限制）。',
  ],
  [
    'ancillary_vf',
    'AncillaryVFFilter',
    '附属内容可见性过滤器',
    'Drop replies, quotes, or reposts whose ancestor, quoted post, or original post fails visibility rules.',
    '过滤祖先帖、引用帖或原帖未通过可见性检查的衍生帖子。',
  ],
  [
    'ancestor_video',
    'AncestorVideoFilter',
    '祖先帖子视频过滤器',
    'When excludeVideos is enabled, drop replies whose displayed ancestor posts contain video.',
    '当启用 excludeVideos 时，过滤祖先帖子中包含视频的回复。',
  ],
  [
    'dedup_conversation',
    'DedupConversationFilter',
    '对话去重过滤器',
    'Keep only the highest-scoring post per conversation thread root (earliest ancestor or originalTweetId).',
    '同一对话线程仅保留最终得分最高的一条帖子。',
  ],
];

function toFilterConfigs(specs: readonly FilterTuple[]): FilterConfig[] {
  return specs.map(([id, name, nameZh, description, descriptionZh]) => ({
    id,
    name,
    nameZh,
    description,
    descriptionZh,
    enabled: true,
  }));
}

export const PRE_SCORING_FILTERS: FilterConfig[] = toFilterConfigs(PRE_SCORING_SPECS);
export const POST_SELECTION_FILTERS: FilterConfig[] = toFilterConfigs(POST_SELECTION_SPECS);
export const FILTERS = [...PRE_SCORING_FILTERS, ...POST_SELECTION_FILTERS];

function getFilterConfig(filterId: string): FilterConfig | undefined {
  return FILTERS.find((filter) => filter.id === filterId);
}

function unchanged(filter: FilterConfig, candidates: TweetCandidate[]): FilterResult {
  return {
    filterId: filter.id,
    filterName: filter.name,
    inputCount: candidates.length,
    outputCount: candidates.length,
    filteredCandidates: [],
    passedCandidates: candidates,
  };
}

function markFiltered(candidate: TweetCandidate, filter: FilterConfig): TweetCandidate {
  return {
    ...candidate,
    filtered: true,
    filteredBy: filter.id,
    filterReason: filter.description,
    filterReasonZh: filter.descriptionZh,
  };
}

function runPredicateFilter(
  candidates: TweetCandidate[],
  filter: FilterConfig,
  keep: (candidate: TweetCandidate) => boolean
): FilterResult {
  const passedCandidates: TweetCandidate[] = [];
  const filteredCandidates: TweetCandidate[] = [];
  for (const candidate of candidates) {
    if (keep(candidate)) passedCandidates.push(candidate);
    else filteredCandidates.push(markFiltered(candidate, filter));
  }
  return {
    filterId: filter.id,
    filterName: filter.name,
    inputCount: candidates.length,
    outputCount: passedCandidates.length,
    filteredCandidates,
    passedCandidates,
  };
}

function relatedPostIds(candidate: TweetCandidate): string[] {
  return [candidate.id, candidate.originalTweetId, candidate.inReplyToTweetId]
    .filter((id): id is string => Boolean(id));
}

function originalPostId(candidate: TweetCandidate): string {
  return candidate.originalTweetId || candidate.id;
}

function scoreOf(candidate: TweetCandidate): number {
  return candidate.finalScore ?? candidate.diversityAdjustedScore ?? candidate.weightedScore ?? 0;
}

function compareIds(left: string, right: string): number {
  try {
    const leftId = BigInt(left);
    const rightId = BigInt(right);
    return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
  } catch {
    return left.localeCompare(right);
  }
}

function conversationKey(candidate: TweetCandidate): string {
  if (candidate.ancestors?.length) {
    return [...candidate.ancestors].sort(compareIds)[0];
  }
  return originalPostId(candidate);
}

function intersects(left: readonly string[] = [], right: readonly string[] = []): boolean {
  if (!left.length || !right.length) return false;
  const values = new Set(right);
  return left.some((value) => values.has(value));
}

function runTopicFilter(
  candidates: TweetCandidate[],
  filter: FilterConfig,
  context: FilterContext
): FilterResult {
  if (!context.topicIds.length && !context.excludedTopicIds.length) return unchanged(filter, candidates);

  let current = candidates;
  const removed: TweetCandidate[] = [];
  if (context.topicIds.length) {
    if (context.isBulkTopicRequest) {
      const expandedRequested = expandTopicIds(context.topicIds);
      const excluded = new Set(
        ALL_PRODUCTION_TOPIC_IDS.filter((topicId) => !expandedRequested.has(topicId))
      );
      const result = runPredicateFilter(current, filter, (candidate) => {
        const filtered = candidate.filteredTopicIds || [];
        return !filtered.length || !filtered.every((topicId) => excluded.has(topicId));
      });
      current = result.passedCandidates;
      removed.push(...result.filteredCandidates);
    } else {
      const result = runPredicateFilter(current, filter, (candidate) => {
        const filtered = candidate.filteredTopicIds || [];
        const unfiltered = candidate.unfilteredTopicIds || [];
        return context.topicIds.some((topicId) => {
          const categories = TOPIC_CATEGORY_MAP[topicId] || [topicId];
          if (intersects(filtered, categories)) return true;
          const supertopics = [...expandSupertopic(topicId)];
          return intersects(unfiltered, categories) && intersects(filtered, supertopics);
        });
      });
      current = result.passedCandidates;
      removed.push(...result.filteredCandidates);
    }
  }

  if (context.excludedTopicIds.length) {
    const excluded = expandTopicIds(context.excludedTopicIds);
    context.excludedTopicIds.forEach((topicId) => excluded.add(topicId));
    const result = runPredicateFilter(current, filter, (candidate) => {
      const filtered = candidate.filteredTopicIds || [];
      return filtered.length > 0 && !filtered.some((topicId) => excluded.has(topicId));
    });
    current = result.passedCandidates;
    removed.push(...result.filteredCandidates);
  }

  return {
    filterId: filter.id,
    filterName: filter.name,
    inputCount: candidates.length,
    outputCount: current.length,
    filteredCandidates: removed,
    passedCandidates: current,
  };
}

function engagementMetric(candidate: TweetCandidate, context: FilterContext): number | undefined {
  const metric = context.newUserMinEngagementMetric;
  let numerator: number | undefined;
  if (metric === 'fav') numerator = candidate.favoriteCount;
  else if (metric === 'view') return candidate.viewCount;
  else if (candidate.favoriteCount !== undefined) {
    numerator = candidate.favoriteCount +
      (candidate.replyCount || 0) +
      (candidate.repostCount || 0) +
      (candidate.quoteCount || 0);
  }
  if (numerator === undefined) return undefined;
  if (!context.newUserMinEngagementUseRatio) return numerator;
  return candidate.viewCount && candidate.viewCount > 0
    ? numerator / candidate.viewCount
    : undefined;
}

const U64_MASK = (1n << 64n) - 1n;
const wrapU64 = (value: bigint) => value & U64_MASK;

function rotateLeft32(value: bigint): bigint {
  return wrapU64((value << 32n) | (value >> 32n));
}

function holdoutBucket(postId: string, viewerId: string): number {
  let post: bigint;
  let viewer: bigint;
  try {
    post = BigInt(postId);
    viewer = BigInt(viewerId);
  } catch {
    // The production contract is u64. Non-numeric fixture IDs never participate in holdout.
    return 100;
  }
  let value = wrapU64(
    wrapU64(post * 0x9E37_79B9_7F4A_7C15n) +
    wrapU64(rotateLeft32(viewer) * 0xD1B5_4A32_D192_ED03n) +
    0x9E37_79B9_7F4A_7C15n
  );
  value = wrapU64((value ^ (value >> 30n)) * 0xBF58_476D_1CE4_E5B9n);
  value = wrapU64((value ^ (value >> 27n)) * 0x94D0_49BB_1331_11EBn);
  value ^= value >> 31n;
  return Number(value % 100n);
}

function runConversationDedup(
  candidates: TweetCandidate[],
  filter: FilterConfig
): FilterResult {
  const passedCandidates: TweetCandidate[] = [];
  const filteredCandidates: TweetCandidate[] = [];
  const bestByConversation = new Map<string, { index: number; score: number }>();

  for (const candidate of candidates) {
    const key = conversationKey(candidate);
    const score = scoreOf(candidate);
    const best = bestByConversation.get(key);
    if (!best) {
      bestByConversation.set(key, { index: passedCandidates.length, score });
      passedCandidates.push(candidate);
    } else if (score > best.score) {
      filteredCandidates.push(markFiltered(passedCandidates[best.index], filter));
      passedCandidates[best.index] = candidate;
      bestByConversation.set(key, { index: best.index, score });
    } else {
      filteredCandidates.push(markFiltered(candidate, filter));
    }
  }

  return {
    filterId: filter.id,
    filterName: filter.name,
    inputCount: candidates.length,
    outputCount: passedCandidates.length,
    filteredCandidates,
    passedCandidates,
  };
}

function runDedup(
  candidates: TweetCandidate[],
  filter: FilterConfig,
  key: (candidate: TweetCandidate) => string
): FilterResult {
  const kept = new Map<string, TweetCandidate>();
  const removed: TweetCandidate[] = [];
  for (const candidate of candidates) {
    const id = key(candidate);
    const previous = kept.get(id);
    if (previous) {
      previous.retrievalSources = [...(previous.retrievalSources || []), ...(candidate.retrievalSources || [])];
      removed.push(markFiltered(candidate, filter));
    } else {
      kept.set(id, { ...candidate });
    }
  }
  return {
    filterId: filter.id,
    filterName: filter.name,
    inputCount: candidates.length,
    outputCount: kept.size,
    passedCandidates: [...kept.values()],
    filteredCandidates: removed,
  };
}

function runFairShare(candidates: TweetCandidate[], filter: FilterConfig, context: FilterContext): FilterResult {
  const budget = FILTER_DEFAULTS.fairShareRanking.budget;
  if (!FILTER_DEFAULTS.fairShareRanking.enabled ||
      context.cachedPostIds.length >= CACHED_POSTS_MIN_COUNT || candidates.length <= budget) {
    return unchanged(filter, candidates);
  }
  const groups = new Map<TweetCandidate['servedType'], { indexes: number[]; count: number; remainder: number }>();
  candidates.forEach((candidate, index) => {
    const group = groups.get(candidate.servedType) || { indexes: [], count: 0, remainder: 0 };
    group.indexes.push(index);
    groups.set(candidate.servedType, group);
  });
  const allocations = [...groups.values()];
  for (const group of allocations) {
    const product = group.indexes.length * budget;
    group.count = Math.floor(product / candidates.length);
    group.remainder = product % candidates.length;
  }
  const remaining = budget - allocations.reduce((sum, group) => sum + group.count, 0);
  [...allocations].sort((a, b) => b.remainder - a.remainder)
    .slice(0, remaining).forEach((group) => { group.count += 1; });
  const selected = new Set(allocations.flatMap((group) => group.indexes.slice(0, group.count)));
  let index = 0;
  return runPredicateFilter(candidates, filter, () => selected.has(index++));
}

export function runFilter(
  filterId: string,
  candidates: TweetCandidate[],
  context: FilterContext,
  enabledFilters?: readonly string[]
): FilterResult {
  const filter = getFilterConfig(filterId);
  if (!filter?.enabled || (enabledFilters && !enabledFilters.includes(filterId))) {
    const fallback: FilterConfig = filter || {
      id: filterId,
      name: filterId,
      nameZh: filterId,
      description: filterId,
      descriptionZh: filterId,
      enabled: false,
    };
    return unchanged(fallback, candidates);
  }

  if (filterId === 'dedup_conversation') return runConversationDedup(candidates, filter);
  if (filterId === 'fair_share_ranking') return runFairShare(candidates, filter, context);
  const mutedKeywords = context.mutedKeywords.filter((kw) => kw.trim().length > 0);
  const seenIds = new Set([...context.seenTweetIds, ...context.bloomSeenTweetIds]);
  const impressedIds = new Set(context.impressedTweetIds);
  const servedIds = new Set(hydrateServedTweetIds(context));

  switch (filterId) {
    case 'drop_duplicates':
      return runDedup(candidates, filter, (candidate) => candidate.id);
    case 'core_data_hydration':
      return runPredicateFilter(candidates, filter, (candidate) =>
        Boolean(candidate.authorId.trim()) && candidate.authorId !== '0'
      );
    case 'non_nsfw_consumer_soft_nsfw': {
      const enabled = FILTER_DEFAULTS.nonNsfwConsumerSoftNsfw &&
        !context.inNetworkOnly &&
        context.topicIds.length === 0 &&
        context.viewerNsfwConsumption !== 'some_consumer' &&
        context.viewerNsfwConsumption !== 'heavy_consumer';
      if (!enabled) return unchanged(filter, candidates);
      return runPredicateFilter(candidates, filter, (candidate) =>
        !(candidate.inNetwork === false && candidate.softNsfw === true)
      );
    }
    case 'age':
      return runPredicateFilter(candidates, filter, (candidate) => {
        try {
          const ageHours = (context.currentTime - extractTimestampFromSnowflake(candidate.id)) / 3_600_000;
          return ageHours >= 0 && ageHours <= context.maxTweetAgeHours;
        } catch {
          return false;
        }
      });
    case 'self_tweet':
      return runPredicateFilter(candidates, filter, (candidate) => candidate.authorId !== context.currentUserId);
    case 'oon_retweet_reply':
      return runPredicateFilter(candidates, filter, (candidate) => {
        const isReply = Boolean(candidate.inReplyToTweetId);
        const isRetweet = Boolean(candidate.originalTweetId);
        return !(
          (candidate.inNetwork === false && (isReply || isRetweet)) ||
          (isReply && !candidate.ancestors?.length)
        );
      });
    case 'oon_nsfw_simclusters':
      return runPredicateFilter(candidates, filter, (candidate) => !(
        candidate.servedType === 'for_you_simclusters' &&
        candidate.inNetwork === false &&
        candidate.nsfwAuthor === true
      ));
    case 'retweet_deduplication':
      return runDedup(candidates, filter, originalPostId);
    case 'ineligible_subscription':
      return runPredicateFilter(candidates, filter, (candidate) =>
        !candidate.subscriptionAuthorId || context.subscribedAuthorIds.includes(candidate.subscriptionAuthorId)
      );
    case 'previously_seen_posts':
      return runPredicateFilter(candidates, filter, (candidate) =>
        !relatedPostIds(candidate).some((id) => seenIds.has(id))
      );
    case 'previously_seen_posts_backup':
      if (!impressedIds.size) return unchanged(filter, candidates);
      return runPredicateFilter(candidates, filter, (candidate) =>
        !relatedPostIds(candidate).some((id) => impressedIds.has(id))
      );
    case 'previously_served_posts':
      if (!context.enableServedFilterAllRequests && !context.isBottomRequest) {
        return unchanged(filter, candidates);
      }
      return runPredicateFilter(candidates, filter, (candidate) =>
        !relatedPostIds(candidate).some((id) => servedIds.has(id))
      );
    case 'muted_keyword': {
      if (!mutedKeywords.length) return unchanged(filter, candidates);
      const preparedKeywords = mutedKeywords.map((raw) => ({
        raw,
        tokens: tokenizePostText(raw),
      }));
      return runPredicateFilter(candidates, filter, (candidate) => {
        const contentTokens = tokenizePostText(candidate.content);
        const zhText = candidate.contentZh || '';
        return !preparedKeywords.some(({ raw, tokens }) =>
          containsKeywordSequence(candidate.content, raw) ||
          containsKeywordSequence(contentTokens, tokens) ||
          (zhText ? containsKeywordSequence(zhText, raw) : false)
        );
      });
    }
    case 'author_socialgraph':
      return runPredicateFilter(candidates, filter, (candidate) =>
        !context.blockedUsers.includes(candidate.authorId) &&
        !context.mutedUsers.includes(candidate.authorId) &&
        !(candidate.quotedAuthorId && context.blockedUsers.includes(candidate.quotedAuthorId)) &&
        !(candidate.retweetedAuthorId && context.blockedUsers.includes(candidate.retweetedAuthorId)) &&
        !candidate.authorBlocksViewer &&
        !candidate.quotedAuthorBlocksViewer
      );
    case 'licensed_gambling_content':
      if (!FILTER_DEFAULTS.licensedGambling.enabled) return unchanged(filter, candidates);
      return unchanged(filter, candidates);
    case 'video':
      if (!context.excludeVideos) return unchanged(filter, candidates);
      return runPredicateFilter(candidates, filter, (candidate) =>
        candidate.videoDurationMs === undefined && candidate.quotedVideoDurationMs === undefined
      );
    case 'ancestor_video':
      if (!context.excludeVideos) return unchanged(filter, candidates);
      return runPredicateFilter(candidates, filter, (candidate) => !candidate.ancestorHasVideo);
    case 'topic_ids':
      return runTopicFilter(candidates, filter, context);
    case 'new_user_min_engagement': {
      const inAgeWindow = context.userAccountAgeSeconds < context.newUserMinEngagementMaxAccountAgeSecs;
      const belowMaxScoringSeqLength = context.newUserMinEngagementMaxScoringSeqLength === 0 ||
        context.scoringSeqLength === undefined ||
        context.scoringSeqLength < context.newUserMinEngagementMaxScoringSeqLength;
      if (!context.enableNewUserMinEngagementFilter || !inAgeWindow || !belowMaxScoringSeqLength) {
        return unchanged(filter, candidates);
      }
      const values = candidates.map((candidate) => engagementMetric(candidate, context));
      if (values.every((value) => value === undefined)) return unchanged(filter, candidates);
      return runPredicateFilter(candidates, filter, (candidate) => {
        if (candidate.inNetwork !== false) return true;
        const value = engagementMetric(candidate, context);
        return value === undefined || value >= context.newUserMinEngagementThreshold;
      });
    }
    case 'inventory_holdout': {
      const hasPercentage =
        context.inventoryHoldoutOriginalsPercent > 0 ||
        context.inventoryHoldoutRepliesPercent > 0 ||
        context.inventoryHoldoutRetweetsPercent > 0;
      if (!context.enableInventoryHoldout || !hasPercentage) return unchanged(filter, candidates);
      return runPredicateFilter(candidates, filter, (candidate) => {
        const percentage = Math.min(100, candidate.originalTweetId
          ? context.inventoryHoldoutRetweetsPercent
          : candidate.inReplyToTweetId
            ? context.inventoryHoldoutRepliesPercent
            : context.inventoryHoldoutOriginalsPercent
        );
        return holdoutBucket(originalPostId(candidate), context.currentUserId) >= percentage;
      });
    }
    case 'vf':
      return runPredicateFilter(candidates, filter, (candidate) => candidate.visibilityAction !== 'drop');
    case 'ancillary_vf':
      return runPredicateFilter(candidates, filter, (candidate) => !candidate.dropAncillaryPosts);
    default:
      return unchanged(filter, candidates);
  }
}
