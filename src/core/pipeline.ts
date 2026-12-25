import type {
  FeedItem,
  FilterContext,
  FilterResult,
  PipelineStageGroup,
  PipelineStep,
  SideEffectResult,
  TweetCandidate,
  WeightConfig,
} from './types';
import { FILTERS, POST_SELECTION_FILTERS, PRE_SCORING_FILTERS, runFilter } from './filters';
import { buildForYouFeed, filterOrganicSameAuthorAds, hydrateBrandSafety } from './feed';
import { compareRankedCandidates, runPhoenixScorer, runRankingScorer, runVMRanker } from './scorers';
import { createTweetTypeMetrics } from './tweetTypeMetrics';
import { hydrateVisibility } from './visibility';
import {
  ADS_DEFAULTS,
  BLENDING_DEFAULTS,
  CACHED_POSTS_MIN_COUNT,
  HYDRATOR_DEFAULTS,
  SOURCE_DEFAULTS,
  UPSTREAM_SNAPSHOT,
  VIDEO_CAROUSEL_DEFAULTS,
} from '@/data/upstreamSnapshot';
import { hydrateServedTweetIds } from '@/core/servedHistory';

export interface PipelineConfig {
  enabledFilters: string[];
  weights: WeightConfig;
  topK: number;
}

export interface PipelineResult {
  steps: PipelineStep[];
  initialCount: number;
  afterFilterCount: number;
  finalCount: number;
  finalCandidates: TweetCandidate[];
  finalFeedItems: FeedItem[];
  allCandidates: TweetCandidate[];
}

export interface PipelineFrame {
  step: PipelineStep;
  candidates: TweetCandidate[];
  feedItems?: FeedItem[];
  trace?: PipelineTrace;
}

export interface PipelineTrace {
  upstream: typeof UPSTREAM_SNAPSHOT;
  rawCandidates: TweetCandidate[];
  context: FilterContext;
  config: PipelineConfig;
  result: PipelineResult;
}

type StepTemplate = Pick<
  PipelineStep,
  | 'id'
  | 'name'
  | 'nameZh'
  | 'description'
  | 'descriptionZh'
  | 'type'
  | 'stageGroup'
  | 'isNoOp'
  | 'disabledByDefault'
>;

const QUERY_HYDRATOR_NAMES = [
  'ScoringSequenceQueryHydrator',
  'ImmersiveScoringSequenceQueryHydrator',
  'RetrievalSequenceQueryHydrator',
  'RecentViewsQueryHydrator',
  'BlockedUserIdsQueryHydrator',
  'MutedUserIdsQueryHydrator',
  'FollowedUserIdsQueryHydrator',
  'SubscribedUserIdsQueryHydrator',
  'CachedPostsQueryHydrator',
  'MutualFollowQueryHydrator',
  'UnderstoodLanguagesQueryHydrator',
  'UserDemographicsQueryHydrator',
  'FollowedGrokTopicsQueryHydrator',
  'FollowedStarterPacksQueryHydrator',
  'UserInstalledAppsQueryHydrator',
  'RecentSearchQueriesQueryHydrator',
  'ExplicitEngagementSignalsQueryHydrator',
  'ImplicitEngagementSignalsQueryHydrator',
  'ImpressionBloomFilterQueryHydrator',
  'CrossAccountSeenQueryHydrator',
  'IpQueryHydrator',
  'UserInferredGenderQueryHydrator',
  'UserNsfwConsumptionQueryHydrator',
  // Upstream dependent_query_hydrators runs after the main query hydrators.
  'DontLikeRescoreQueryHydrator',
] as const;

const DISABLED_BY_DEFAULT_QUERY_HYDRATORS = new Set<string>([
  'ImmersiveScoringSequenceQueryHydrator',
  'RecentSearchQueriesQueryHydrator',
  'RecentViewsQueryHydrator',
  'MutualFollowQueryHydrator',
  'UserNsfwConsumptionQueryHydrator',
  'DontLikeRescoreQueryHydrator',
]);

const CANDIDATE_HYDRATORS = [
  'QuoteHydrator',
  'CoreDataCandidateHydrator',
  'PhoenixReplyAncestorsHydrator',
  'BidirectionalFollowHydrator',
  'SubscriptionHydrator',
  'MediaInfoHydrator',
  'BlockedByHydrator',
  'FilteredTopicsHydrator',
  'GizmoduckCandidateHydrator',
  'LanguageCodeHydrator',
  'EngagementCountsHydrator',
  'AuthorEngagementCountsHydrator',
  'SemanticIdHydrator',
  'PostEngagersHydrator',
  'SoftNsfwLabelHydrator',
  'InNetworkCandidateHydrator',
] as const;

const ACTIVE_CANDIDATE_HYDRATORS = new Set<string>([
  'InNetworkCandidateHydrator',
  'BidirectionalFollowHydrator',
  'SoftNsfwLabelHydrator',
]);

const POST_SELECTION_HYDRATORS = [
  'VFCandidateHydrator',
  'AdsBrandSafetyVfHydrator',
  'TweetTypeMetricsHydrator',
  'FollowingRepliedUsersHydrator',
  'MutualFollowJaccardHydrator',
  'TopicFeedbackContextHydrator',
  'AiTrendFeedbackContextHydrator',
  'VideoMediaHydrator',
  'VideoEmbeddingHydrator',
  'AncestorVideoHydrator',
  'ImmersiveAuthorEngagementCountsHydrator',
  'ImmersivePostEngagementCountsHydrator',
] as const;

const ACTIVE_POST_SELECTION_HYDRATORS = new Set<string>([
  'VFCandidateHydrator',
  'AdsBrandSafetyVfHydrator',
  'TweetTypeMetricsHydrator',
  'FollowingRepliedUsersHydrator',
  'MutualFollowJaccardHydrator',
  'TopicFeedbackContextHydrator',
  'AncestorVideoHydrator',
]);

const SCORED_POSTS_SIDE_EFFECTS = [
  'PhoenixExperimentsSideEffect',
  'RerankingKafkaSideEffect',
  'RetrievalCandidatesKafkaSideEffect',
  'RedisPostCandidateCacheSideEffect',
  'ScoredStatsSideEffect',
  'ResponseDiversityStatsSideEffect',
  'SerendipityStatsSideEffect',
  'AuthorServedMetricsSideEffect',
  'MutualFollowStatsSideEffect',
  'DebugSideEffect',
  'PhoenixRequestCacheSideEffect',
  // Enabled upstream by default; the simulator records the checkpoint without external writes.
  'TeacherScoreSideEffect',
  'ServedPostHeadOutputsCacheSideEffect',
  'RecordDeviceAccountSideEffect',
] as const;

const FOR_YOU_SIDE_EFFECTS = [
  'AdsInjectionLoggingSideEffect',
  'ServedAdHistoryCacheSideEffect',
  'PublishSeenIdsToKafkaSideEffect',
  'ServedCandidatesKafkaSideEffect',
  'ClientEventsKafkaSideEffect',
  'ResponseStatsSideEffect',
  'UpdatePastRequestTimestampsSideEffect',
  'UpdateServedHistorySideEffect',
  'TruncateServedHistorySideEffect',
] as const;

function slug(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/QueryHydrator$|CandidateHydrator$|Hydrator$|SideEffect$/g, '')
    .toLowerCase();
}

function template(
  id: string,
  name: string,
  nameZh: string,
  type: PipelineStep['type'],
  stageGroup: PipelineStageGroup,
  description?: string,
  descriptionZh?: string,
  flags?: { isNoOp?: boolean; disabledByDefault?: boolean }
): StepTemplate {
  return {
    id,
    name,
    nameZh,
    type,
    stageGroup,
    description: description || name,
    descriptionZh: descriptionZh || nameZh,
    ...(flags?.isNoOp !== undefined ? { isNoOp: flags.isNoOp } : {}),
    ...(flags?.disabledByDefault !== undefined ? { disabledByDefault: flags.disabledByDefault } : {}),
  };
}

function step(
  item: StepTemplate,
  inputCount: number,
  outputCount: number,
  details?: PipelineStep['details']
): PipelineStep {
  return { ...item, inputCount, outputCount, details };
}

function resetForSource(
  candidate: TweetCandidate,
  sourceType: NonNullable<TweetCandidate['sourceType']>,
  servedType: TweetCandidate['servedType']
): TweetCandidate {
  return {
    ...candidate,
    sourceType,
    servedType,
    retrievalSources: [sourceType],
    filtered: false,
    filteredBy: undefined,
    filterReason: undefined,
    filterReasonZh: undefined,
  };
}

function cosineSimilarity(left: readonly number[], right: readonly number[]): number {
  const length = Math.min(left.length, right.length);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }
  const denominator = Math.sqrt(leftNorm) * Math.sqrt(rightNorm);
  return denominator > 1e-6 ? dot / denominator : 0;
}

function selectSimclustersCandidates(
  raw: TweetCandidate[],
  context: FilterContext
): TweetCandidate[] {
  if (raw.some((candidate) => candidate.fixtureSources !== undefined)) {
    return raw.filter((candidate) => candidate.fixtureSources?.includes('simclusters'));
  }

  const interestTopics = new Set([
    ...context.topicIds,
    ...context.engagedSemanticIds,
  ]);
  const seedCandidates = raw.filter((candidate) => {
    const topics = [
      ...(candidate.filteredTopicIds || []),
      ...(candidate.semanticIds || []),
    ];
    return topics.some((topicId) => interestTopics.has(topicId)) ||
      context.followedAuthorIds.includes(candidate.authorId);
  });

  let centroid: number[] | undefined;
  const embeddedSeeds = seedCandidates.filter((c) => c.embedding && c.embedding.length > 0);
  if (embeddedSeeds.length > 0) {
    const dim = embeddedSeeds[0].embedding!.length;
    centroid = Array.from({ length: dim }, () => 0);
    for (const seed of embeddedSeeds) {
      for (let i = 0; i < dim; i += 1) {
        centroid[i] += seed.embedding![i];
      }
    }
  }

  const matched = raw.filter((candidate) => {
    const topics = [
      ...(candidate.filteredTopicIds || []),
      ...(candidate.unfilteredTopicIds || []),
      ...(candidate.semanticIds || []),
    ];
    if (topics.some((topicId) => interestTopics.has(topicId))) return true;
    if (centroid && candidate.embedding?.length) {
      return cosineSimilarity(candidate.embedding, centroid) >= 0.45;
    }
    return false;
  });

  if (matched.length > 0) return matched;
  return raw.filter((candidate) => candidate.inNetwork === false);
}

function selectPhoenixCandidates(
  raw: TweetCandidate[],
  context: FilterContext
): TweetCandidate[] {
  if (raw.some((candidate) => candidate.fixtureSources !== undefined)) {
    return raw.filter((candidate) => candidate.fixtureSources?.includes('phoenix'));
  }

  const followed = new Set(context.followedAuthorIds);
  const scored = raw
    .map((candidate) => ({
      candidate,
      isOon: candidate.inNetwork === false || (!followed.has(candidate.authorId) && candidate.authorId !== context.currentUserId),
      engagementSignal:
        candidate.phoenixScores.favoriteScore * 1.2 +
        candidate.phoenixScores.retweetScore * 1.5 +
        candidate.phoenixScores.dwellScore * 0.6,
    }))
    .sort((a, b) => b.engagementSignal - a.engagementSignal);

  const topCut = Math.max(15, Math.ceil(raw.length * 0.45));
  const topIds = new Set(scored.slice(0, topCut).map((item) => item.candidate.id));
  return raw.filter((candidate) => {
    const isOon = candidate.inNetwork === false ||
      (!followed.has(candidate.authorId) && candidate.authorId !== context.currentUserId);
    return isOon || topIds.has(candidate.id);
  });
}

function sourceCandidates(
  raw: TweetCandidate[],
  context: FilterContext
): Array<{ template: StepTemplate; candidates: TweetCandidate[] }> {
  const topicSet = new Set(context.topicIds);
  const isNormalTopicRequest = topicSet.size > 0 && !context.isBulkTopicRequest;
  const hasCachedPosts = context.cachedPostIds.length >= CACHED_POSTS_MIN_COUNT;
  const noRemoteSources = context.inNetworkOnly || hasCachedPosts;

  const thunder = SOURCE_DEFAULTS.thunder.enabled && !hasCachedPosts
    ? raw.filter((candidate) => context.followedAuthorIds.includes(candidate.authorId) &&
        (!candidate.fixtureSources || candidate.fixtureSources.includes('thunder')))
        .slice(0, SOURCE_DEFAULTS.thunder.maxResults)
        .map((candidate) => resetForSource(
          candidate,
          'thunder',
          context.inNetworkOnly ? 'ranked_following' : 'for_you_in_network'
        ))
    : [];
  const popularPosts = SOURCE_DEFAULTS.popularPosts.enabled && !noRemoteSources
    ? raw.filter((candidate) => candidate.popularPostRank !== undefined)
        .sort((a, b) => a.popularPostRank! - b.popularPostRank!)
        .slice(0, SOURCE_DEFAULTS.popularPosts.maxResults)
        .filter((candidate) => !context.seenTweetIds.includes(candidate.id))
        .map((candidate) => resetForSource(candidate, 'popular_posts', 'for_you_popular_posts'))
    : [];
  const tweetMixer: TweetCandidate[] = [];
  const simclusters = SOURCE_DEFAULTS.simclusters.enabled &&
    context.hasPostEngagementSignals &&
    !noRemoteSources
    ? selectSimclustersCandidates(raw, context)
        .slice(0, SOURCE_DEFAULTS.simclusters.maxResults)
        .map((candidate) => resetForSource(candidate, 'simclusters', 'for_you_simclusters'))
    : [];
  const phoenix = SOURCE_DEFAULTS.phoenix.enabled &&
    !noRemoteSources &&
    (!isNormalTopicRequest || context.isBulkTopicRequest)
    ? selectPhoenixCandidates(raw, context)
        .slice(0, SOURCE_DEFAULTS.phoenix.maxResults)
        .map((candidate) => resetForSource(candidate, 'phoenix', 'for_you_phoenix_retrieval'))
    : [];
  const phoenixTopics = SOURCE_DEFAULTS.phoenixTopics.enabled &&
    !noRemoteSources &&
    isNormalTopicRequest
    ? raw.filter((candidate) =>
        [...(candidate.filteredTopicIds || []), ...(candidate.unfilteredTopicIds || [])]
          .some((topicId) => topicSet.has(topicId))
      ).slice(0, SOURCE_DEFAULTS.phoenixTopics.maxResults)
        .map((candidate) => resetForSource(candidate, 'phoenix_topics', 'for_you_phoenix_retrieval'))
    : [];
  const phoenixMoe: TweetCandidate[] = [];
  const popularVideo: TweetCandidate[] = [];
  const cachedIds = new Set(context.cachedPostIds);
  const cachedPosts = SOURCE_DEFAULTS.cachedPosts.enabled && hasCachedPosts
    ? raw.filter((candidate) => cachedIds.has(candidate.id))
        .slice(0, SOURCE_DEFAULTS.cachedPosts.maxResults)
        .map((candidate) => resetForSource(candidate, 'cached_posts', candidate.servedType))
    : [];

  return [
    {
      template: template('source_thunder', 'ThunderSource', 'Thunder 来源', 'source', 'retrieval', 'In-network real-time post retrieval', '关注内实时帖子召回', { isNoOp: thunder.length === 0 }),
      candidates: thunder,
    },
    {
      template: template('source_popular_posts', 'PopularPostsSource', '热门帖子来源', 'source', 'retrieval', 'Published default; local ranked popular-post fixture', '公开默认开启；使用本地热门帖子列表', { isNoOp: popularPosts.length === 0 }),
      candidates: popularPosts,
    },
    {
      template: template('source_tweet_mixer', 'TweetMixerSource', 'TweetMixer 来源（默认关闭）', 'source', 'retrieval', 'Disabled by published default', '公开默认关闭', { isNoOp: true, disabledByDefault: true }),
      candidates: tweetMixer,
    },
    {
      template: template('source_simclusters', 'SimclustersSource', 'Simclusters 来源', 'source', 'retrieval', 'Topic and embedding cluster similarity retrieval', '基于话题与向量聚类的相似内容召回', { isNoOp: simclusters.length === 0 }),
      candidates: simclusters,
    },
    {
      template: template('source_phoenix', 'PhoenixSource', 'Phoenix 来源', 'source', 'retrieval', 'Two-tower OON discovery & high-engagement retrieval', '双塔模型关注外探索与高互动内容召回', { isNoOp: phoenix.length === 0 }),
      candidates: phoenix,
    },
    {
      template: template('source_phoenix_topics', 'PhoenixTopicsSource', 'Phoenix 话题来源', 'source', 'retrieval', 'Topic-scoped Phoenix retrieval', '限定话题的 Phoenix 召回', { isNoOp: phoenixTopics.length === 0 }),
      candidates: phoenixTopics,
    },
    {
      template: template('source_phoenix_moe', 'PhoenixMOESource', 'Phoenix MOE 来源（默认关闭）', 'source', 'retrieval', 'Disabled by published default', '公开默认关闭', { isNoOp: true, disabledByDefault: true }),
      candidates: phoenixMoe,
    },
    {
      template: template('source_popular_video', 'PopularVideoSource', 'PopularVideo 来源（默认关闭）', 'source', 'retrieval', 'Disabled by published default', '公开默认关闭', { isNoOp: true, disabledByDefault: true }),
      candidates: popularVideo,
    },
    {
      template: template('source_sid', 'SidSource (disabled)', 'SID 来源（默认关闭）', 'source', 'retrieval', 'Disabled by published default', '公开默认关闭', { isNoOp: true, disabledByDefault: true }),
      candidates: [],
    },
    {
      template: template('source_cached_posts', 'CachedPostsSource', '缓存帖子来源', 'source', 'retrieval', 'Reuse cached scored candidates when >= 500 posts cached', '当缓存帖子数 >= 500 时复用缓存候选', { isNoOp: cachedPosts.length === 0 }),
      candidates: cachedPosts,
    },
  ];
}

function hydrateCandidateStage(
  name: typeof CANDIDATE_HYDRATORS[number],
  candidates: TweetCandidate[],
  context: FilterContext
): TweetCandidate[] {
  switch (name) {
    case 'InNetworkCandidateHydrator':
      return candidates.map((candidate) => ({
        ...candidate,
        inNetwork: candidate.authorId === context.currentUserId ||
          context.followedAuthorIds.includes(candidate.authorId),
      }));
    case 'BidirectionalFollowHydrator':
      return candidates.map((candidate) => ({
        ...candidate,
        isMutualFollowAuthor: Boolean(
          candidate.authorFollowsViewer && context.followedAuthorIds.includes(candidate.authorId)
        ),
      }));
    case 'SoftNsfwLabelHydrator':
      return candidates.map((candidate) => {
        const isInNetwork = candidate.authorId === context.currentUserId ||
          context.followedAuthorIds.includes(candidate.authorId);
        if (candidate.softNsfw !== undefined || isInNetwork) return candidate;
        return {
          ...candidate,
          softNsfw: Boolean(candidate.safetyLabels?.some((label) => label.toUpperCase() === 'SOFT_NSFW')),
        };
      });
    default:
      // External service fields are explicit fixture data. Missing values remain missing.
      return candidates;
  }
}

function queryHydratorEnabled(
  name: typeof QUERY_HYDRATOR_NAMES[number],
  context: FilterContext
): boolean {
  switch (name) {
    case 'ScoringSequenceQueryHydrator':
      return HYDRATOR_DEFAULTS.scoringSequence;
    case 'ImmersiveScoringSequenceQueryHydrator':
      return HYDRATOR_DEFAULTS.immersiveScoringSequence;
    case 'RecentSearchQueriesQueryHydrator':
      return HYDRATOR_DEFAULTS.recentSearchQueries;
    case 'RetrievalSequenceQueryHydrator':
      return HYDRATOR_DEFAULTS.retrievalSequence;
    case 'RecentViewsQueryHydrator':
      return HYDRATOR_DEFAULTS.recentViews && !context.inNetworkOnly &&
        context.topicIds.length === 0 && !context.isBulkTopicRequest;
    case 'FollowedUserIdsQueryHydrator':
      return context.followedAuthorIds.length === 0;
    case 'CachedPostsQueryHydrator':
      return SOURCE_DEFAULTS.cachedPosts.enabled;
    case 'MutualFollowQueryHydrator':
      return HYDRATOR_DEFAULTS.mutualFollowJaccard;
    case 'UserDemographicsQueryHydrator':
    case 'FollowedGrokTopicsQueryHydrator':
    case 'FollowedStarterPacksQueryHydrator':
      return HYDRATOR_DEFAULTS.contextFeatures;
    case 'UserInstalledAppsQueryHydrator':
      return HYDRATOR_DEFAULTS.installedApps;
    case 'ExplicitEngagementSignalsQueryHydrator':
      return HYDRATOR_DEFAULTS.explicitEngagementSignals;
    case 'ImplicitEngagementSignalsQueryHydrator':
      return HYDRATOR_DEFAULTS.implicitEngagementSignals;
    case 'ImpressionBloomFilterQueryHydrator':
      return context.bloomSeenTweetIds.length === 0;
    case 'CrossAccountSeenQueryHydrator':
      // Local fixtures carry no device-account state.
      return false;
    case 'IpQueryHydrator':
      return HYDRATOR_DEFAULTS.ipFeature && Boolean(context.ipAddress?.trim());
    case 'UserInferredGenderQueryHydrator':
      return HYDRATOR_DEFAULTS.inferredGender;
    case 'UserNsfwConsumptionQueryHydrator':
      return HYDRATOR_DEFAULTS.nonNsfwConsumerSoftNsfw &&
        !context.inNetworkOnly && context.topicIds.length === 0;
    case 'DontLikeRescoreQueryHydrator':
      // Dependent query hydrator; requires cached-score reuse and the feature switch.
      return HYDRATOR_DEFAULTS.rescoreCachedPostsAfterDontLike &&
        context.cachedPostIds.length >= CACHED_POSTS_MIN_COUNT;
    default:
      return true;
  }
}

function candidateHydratorEnabled(
  name: typeof CANDIDATE_HYDRATORS[number],
  context: FilterContext
): boolean {
  if (name === 'PhoenixReplyAncestorsHydrator') return HYDRATOR_DEFAULTS.phoenixReplyAncestors;
  if (name === 'PostEngagersHydrator') return HYDRATOR_DEFAULTS.postEngagers;
  if (name === 'SoftNsfwLabelHydrator') {
    const nonNsfwEnabled = HYDRATOR_DEFAULTS.nonNsfwConsumerSoftNsfw &&
      !context.inNetworkOnly &&
      context.topicIds.length === 0 &&
      context.viewerNsfwConsumption !== 'some_consumer' &&
      context.viewerNsfwConsumption !== 'heavy_consumer';
    return HYDRATOR_DEFAULTS.newUserSoftNsfw || nonNsfwEnabled;
  }
  if (name === 'FilteredTopicsHydrator') {
    return context.topicIds.length > 0 || context.excludedTopicIds.length > 0;
  }
  if (context.cachedPostIds.length < CACHED_POSTS_MIN_COUNT) return true;
  return ![
    'InNetworkCandidateHydrator',
    'BidirectionalFollowHydrator',
    'CoreDataCandidateHydrator',
    'QuoteHydrator',
    'MediaInfoHydrator',
    'SubscriptionHydrator',
    'GizmoduckCandidateHydrator',
    'BlockedByHydrator',
    'LanguageCodeHydrator',
    'SemanticIdHydrator',
  ].includes(name);
}

function hydratePostSelectionStage(
  name: typeof POST_SELECTION_HYDRATORS[number],
  candidates: TweetCandidate[],
  context: FilterContext
): TweetCandidate[] {
  switch (name) {
    case 'VFCandidateHydrator':
      return hydrateVisibility(candidates, context);
    case 'AdsBrandSafetyVfHydrator':
      return candidates.map((candidate) => {
        const brandSafety = hydrateBrandSafety(candidate);
        return {
          ...candidate,
          brandSafetyVerdict: brandSafety.verdict,
          safetyLabels: brandSafety.safetyLabels,
          dropAncillaryPosts: Boolean(candidate.dropAncillaryPosts),
        };
      });
    case 'TweetTypeMetricsHydrator':
      return candidates.map((candidate) => ({
        ...candidate,
        tweetTypeMetrics: createTweetTypeMetrics(candidate, context, candidates.length),
      }));
    case 'FollowingRepliedUsersHydrator':
      return candidates.map((candidate) => ({
        ...candidate,
        followingRepliedUserIds: candidate.followingRepliedUserIds || [],
      }));
    case 'MutualFollowJaccardHydrator':
      return candidates.map((candidate) => ({
        ...candidate,
        mutualFollowJaccard: candidate.mutualFollowJaccard ?? 0,
      }));
    case 'TopicFeedbackContextHydrator':
      return candidates.map((candidate) => {
        const matched = candidate.semanticIds?.find((id) => context.engagedSemanticIds.includes(id));
        return matched ? { ...candidate, topicFeedbackTopicId: matched } : candidate;
      });
    case 'AncestorVideoHydrator':
      return candidates.map((candidate) => ({
        ...candidate,
        ancestorHasVideo: candidate.ancestors?.some((id) => candidate.relatedPosts?.[id]?.hasVideo) ?? false,
      }));
    default:
      return candidates;
  }
}

function postSelectionHydratorEnabled(
  name: typeof POST_SELECTION_HYDRATORS[number],
  context: FilterContext
): boolean {
  switch (name) {
    case 'FollowingRepliedUsersHydrator':
      return HYDRATOR_DEFAULTS.followingRepliedUsers;
    case 'MutualFollowJaccardHydrator':
      return HYDRATOR_DEFAULTS.mutualFollowJaccard;
    case 'TopicFeedbackContextHydrator':
      return HYDRATOR_DEFAULTS.topicFeedbackContext;
    case 'AiTrendFeedbackContextHydrator':
      return HYDRATOR_DEFAULTS.aiTrendFeedbackContext;
    case 'VideoMediaHydrator':
    case 'VideoEmbeddingHydrator':
      return VIDEO_CAROUSEL_DEFAULTS.enabled;
    case 'AncestorVideoHydrator':
      return context.excludeVideos;
    case 'ImmersiveAuthorEngagementCountsHydrator':
    case 'ImmersivePostEngagementCountsHydrator':
      return HYDRATOR_DEFAULTS.immersiveEngagementCounts;
    default:
      return true;
  }
}

function sortByScore(candidates: TweetCandidate[]): TweetCandidate[] {
  return [...candidates].sort(compareRankedCandidates);
}

function sideEffects(
  id: string,
  name: string,
  nameZh: string,
  stageGroup: PipelineStageGroup,
  actionNames: readonly string[],
  candidates: TweetCandidate[],
  feedItems?: FeedItem[]
): { step: PipelineStep; details: SideEffectResult } {
  const itemCount = feedItems?.length ?? candidates.length;
  const details: SideEffectResult = {
    sideEffectId: id,
    sideEffectName: name,
    execution: 'registered_only',
    actions: actionNames.map((actionName) => ({
      name: actionName,
      nameZh: actionName,
      status: 'registered_only',
      description: 'Registered checkpoint; external side effect is not executed by the simulator',
      descriptionZh: '已登记检查点；模拟器不执行外部副作用',
    })),
  };
  return {
    details,
    step: step(
      template(
        id,
        name,
        nameZh,
        'side_effect',
        stageGroup,
        `Model ${actionNames.length} published side-effect checkpoints without external writes`,
        `模拟 ${actionNames.length} 个公开副作用检查点，不执行外部写入`,
        { isNoOp: true }
      ),
      itemCount,
      itemCount,
      details
    ),
  };
}

function filterStep(filterId: string, stageGroup: PipelineStageGroup, result: FilterResult): PipelineStep {
  const filter = FILTERS.find((item) => item.id === filterId);
  return step(
    template(
      filterId,
      filter?.name || result.filterName,
      filter?.nameZh || result.filterName,
      'filter',
      stageGroup,
      filter?.description,
      filter?.descriptionZh,
      { isNoOp: false }
    ),
    result.inputCount,
    result.outputCount,
    result
  );
}

function executePipeline(
  rawCandidates: TweetCandidate[],
  context: FilterContext,
  config: PipelineConfig
): { frames: PipelineFrame[]; result: PipelineResult } {
  const frames: PipelineFrame[] = [];
  const filteredCandidates: TweetCandidate[] = [];
  let candidates = [...rawCandidates];
  const add = (pipelineStep: PipelineStep, snapshot = candidates, items?: FeedItem[]) => {
    frames.push({ step: pipelineStep, candidates: [...snapshot], feedItems: items ? [...items] : undefined });
  };

  add(step(
    template('candidate_pool', 'Candidate Pool', '候选池', 'source', 'retrieval', 'Input fixture corpus', '输入测试候选集', { isNoOp: false }),
    candidates.length,
    candidates.length
  ));

  for (const name of QUERY_HYDRATOR_NAMES) {
    const enabled = queryHydratorEnabled(name, context);
    const disabledByDefault = DISABLED_BY_DEFAULT_QUERY_HYDRATORS.has(name);
    const disabledDescription = disabledByDefault
      ? `${name} (disabled by published default)`
      : `${name} (disabled for this request)`;
    const disabledDescriptionZh = disabledByDefault
      ? `${name}（公开默认关闭）`
      : `${name}（当前请求未启用）`;
    add(step(
      template(
        `query_hydrator_${slug(name)}`,
        name,
        name,
        'query_hydrator',
        'retrieval',
        enabled ? name : disabledDescription,
        enabled ? name : disabledDescriptionZh,
        { isNoOp: true, disabledByDefault }
      ),
      candidates.length,
      candidates.length
    ));
  }

  const sources = sourceCandidates(rawCandidates, context);
  for (const source of sources) {
    add(step(source.template, rawCandidates.length, source.candidates.length), source.candidates);
  }
  candidates = sources.flatMap((source) => source.candidates);
  add(step(
    template('source_merge', 'Candidate source merge', '候选来源合并', 'source', 'retrieval', 'Merge retrieved candidates from active sources', '合并各活跃来源召回的候选帖子', { isNoOp: false }),
    candidates.length,
    candidates.length
  ));

  for (const name of CANDIDATE_HYDRATORS) {
    const inputCount = candidates.length;
    const enabled = candidateHydratorEnabled(name, context);
    const disabledByDefault =
      name === 'PhoenixReplyAncestorsHydrator' ||
      name === 'PostEngagersHydrator' ||
      (name === 'SoftNsfwLabelHydrator' &&
        !HYDRATOR_DEFAULTS.newUserSoftNsfw &&
        !HYDRATOR_DEFAULTS.nonNsfwConsumerSoftNsfw);
    if (enabled) candidates = hydrateCandidateStage(name, candidates, context);
    const mutatesCandidates = enabled && ACTIVE_CANDIDATE_HYDRATORS.has(name);
    const disabledDescription = disabledByDefault
      ? `${name} (disabled by published default)`
      : `${name} (disabled for this request)`;
    const disabledDescriptionZh = disabledByDefault
      ? `${name}（公开默认关闭）`
      : `${name}（当前请求未启用）`;
    add(step(
      template(
        `hydrator_${slug(name)}`,
        name,
        name,
        'hydrator',
        'retrieval',
        enabled ? name : disabledDescription,
        enabled ? name : disabledDescriptionZh,
        { isNoOp: !mutatesCandidates, disabledByDefault }
      ),
      inputCount,
      candidates.length
    ));
  }

  for (const filter of PRE_SCORING_FILTERS) {
    if (!config.enabledFilters.includes(filter.id)) continue;
    const result = runFilter(filter.id, candidates, context, config.enabledFilters);
    candidates = result.passedCandidates;
    filteredCandidates.push(...result.filteredCandidates);
    add(filterStep(filter.id, 'filtering', result));
  }
  const afterFilterCount = candidates.length;

  if (context.cachedPostIds.length < CACHED_POSTS_MIN_COUNT) {
    const phoenix = runPhoenixScorer(candidates);
    add(step(
      template('phoenix', 'PhoenixScorer (synthetic outputs)', 'Phoenix 评分器（模拟输出）', 'scorer', 'scoring', 'Score candidates across 31 Phoenix engagement, dwell, and future-time outputs', '基于 31 个 Phoenix 互动、停留与未来时长输出头计算候选预测分数', { isNoOp: false }),
      candidates.length,
      candidates.length,
      phoenix
    ));
  }

  const ranking = runRankingScorer(candidates, config.weights, context);
  const vmRanker = config.weights.enableVMRanker
    ? runVMRanker(ranking.updatedCandidates, config.weights, context)
    : undefined;
  candidates = vmRanker?.updatedCandidates ?? ranking.updatedCandidates;
  add(step(
    template(
      'vm_ranker',
      ranking.result.scorerName,
      config.weights.enableVMRanker ? 'VMRanker 价值评分与重排' : 'VMRanker（本地回退）',
      'scorer',
      'scoring',
      config.weights.enableVMRanker ? 'Cached weighted score → diversity/OON → content dedup → DPP (off for topics)' : 'RPC failure fixture: local weighted score and cold-start only',
      config.weights.enableVMRanker ? '复用加权分 → 多样性与关注外系数 → 内容去重 → DPP（话题请求关闭）' : 'RPC 失败测试数据：仅本地加权评分与冷启动',
      { isNoOp: false }
    ),
    candidates.length,
    candidates.length,
    {
      ...ranking.result,
      summary: { ...ranking.result.summary, dppEnabled: false, ...vmRanker?.result.summary },
      candidateScores: vmRanker?.result.candidateScores ?? ranking.result.candidateScores,
    }
  ));

  const sortedForTopK = sortByScore(candidates);
  candidates = sortedForTopK.slice(0, config.topK);
  const topKDropped = sortedForTopK.slice(config.topK).map((candidate) => ({
    ...candidate,
    filtered: true,
    filteredBy: 'selector_top_k',
    filterReason: `Outside Top-${config.topK} scoring cutoff`,
    filterReasonZh: `超出 Top-${config.topK} 粗排截断上限`,
  }));
  filteredCandidates.push(...topKDropped);
  add(step(
    template(
      'selector_top_k',
      'TopKScoreSelector',
      'TopK 选择器',
      'selector',
      'reranking',
      `Select the top ${config.topK} scored posts; video carousel is ${VIDEO_CAROUSEL_DEFAULTS.enabled ? 'enabled' : 'disabled'}`,
      `选择评分最高的 ${config.topK} 个帖子；视频轮播${VIDEO_CAROUSEL_DEFAULTS.enabled ? '已启用' : '默认关闭'}`,
      { isNoOp: false }
    ),
    ranking.updatedCandidates.length,
    candidates.length
  ));

  for (const name of POST_SELECTION_HYDRATORS) {
    const inputCount = candidates.length;
    const enabled = postSelectionHydratorEnabled(name, context);
    const disabledByDefault =
      name === 'FollowingRepliedUsersHydrator' ||
      name === 'MutualFollowJaccardHydrator' ||
      name === 'TopicFeedbackContextHydrator' ||
      name === 'AiTrendFeedbackContextHydrator' ||
      name === 'VideoMediaHydrator' ||
      name === 'VideoEmbeddingHydrator';
    if (enabled) {
      candidates = hydratePostSelectionStage(name, candidates, context);
    }
    const mutatesCandidates = enabled && ACTIVE_POST_SELECTION_HYDRATORS.has(name);
    add(step(
      template(
        `post_hydrator_${slug(name)}`,
        name,
        name,
        'hydrator',
        'reranking',
        enabled ? name : `${name} (disabled by published default)`,
        enabled ? name : `${name}（公开默认关闭）`,
        { isNoOp: !mutatesCandidates, disabledByDefault }
      ),
      inputCount,
      candidates.length
    ));
  }

  for (const filter of POST_SELECTION_FILTERS) {
    if (!config.enabledFilters.includes(filter.id)) continue;
    const result = runFilter(filter.id, candidates, context, config.enabledFilters);
    candidates = result.passedCandidates;
    filteredCandidates.push(...result.filteredCandidates);
    add(filterStep(filter.id, 'reranking', result));
  }

  const beforeResultSizeCount = candidates.length;
  const sortedAfterPostFilters = sortByScore(candidates);
  candidates = sortedAfterPostFilters.slice(0, BLENDING_DEFAULTS.resultSize);
  const resultSizeDropped = sortedAfterPostFilters
    .slice(BLENDING_DEFAULTS.resultSize)
    .map((candidate) => ({
      ...candidate,
      filtered: true,
      filteredBy: 'result_size_selector',
      filterReason: `Exceeded For You page resultSize limit (${BLENDING_DEFAULTS.resultSize})`,
      filterReasonZh: `超出单次响应条数上限（${BLENDING_DEFAULTS.resultSize}）`,
    }));
  filteredCandidates.push(...resultSizeDropped);
  add(step(
    template(
      'result_size_selector',
      'ResultSizeSelector',
      '结果条数截断选择器',
      'selector',
      'reranking',
      `Keep top ${BLENDING_DEFAULTS.resultSize} posts for For You blending (${resultSizeDropped.length} dropped)`,
      `保留评分最高的 ${BLENDING_DEFAULTS.resultSize} 条帖子进入 For You 混排（截断 ${resultSizeDropped.length} 条）`,
      { isNoOp: resultSizeDropped.length === 0 }
    ),
    beforeResultSizeCount,
    candidates.length
  ));

  const scoredEffects = sideEffects(
    'scored_posts_side_effects',
    'Scored Posts Side Effects',
    '帖子排序副作用',
    'reranking',
    SCORED_POSTS_SIDE_EFFECTS,
    candidates
  );
  add(scoredEffects.step);

  const forYouQueryHydrators: Array<[string, boolean, boolean]> = [
    ['ServedHistoryQueryHydrator', true, false],
    ['PastRequestTimestampsQueryHydrator', true, false],
    ['FrameDismissalQueryHydrator', false, true],
    ['UnderTheHoodSettingQueryHydrator', false, true],
    ['AdsUserStateQueryHydrator', ADS_DEFAULTS.userStateAdLoadEnabled, !ADS_DEFAULTS.userStateAdLoadEnabled],
  ];
  for (const [name, enabled, disabledByDefault] of forYouQueryHydrators) {
    add(step(
      template(
        `for_you_query_hydrator_${slug(name)}`,
        name,
        name,
        'query_hydrator',
        'blending',
        enabled ? name : `${name} (disabled by published default)`,
        enabled ? name : `${name}（公开默认关闭）`,
        { isNoOp: true, disabledByDefault }
      ),
      candidates.length,
      candidates.length
    ));
  }

  const rawAds = BLENDING_DEFAULTS.enableAds ? context.adFixtures : [];
  const forYouSources: Array<[string, string, number]> = [
    ['ScoredPostsSource', '帖子排序来源', candidates.length],
    ['AdsSource', '广告来源', rawAds.length],
    ['WhoToFollowSource', '推荐关注来源', BLENDING_DEFAULTS.enableWhoToFollow && context.whoToFollowEligible ? 1 : 0],
    ['PromptsSource', '提示来源', BLENDING_DEFAULTS.enablePrompts ? context.promptCount : 0],
    ['PushToHomeSource', '置顶回流来源', context.pushToHomeTweetId ? 1 : 0],
    ['JetfuelFrameSource', 'Jetfuel 框架来源', BLENDING_DEFAULTS.enableJetfuelFrames ? context.jetfuelFrameCount : 0],
    ['FeedSurveySource', '信息流问卷来源', BLENDING_DEFAULTS.enableFeedSurvey && context.feedSurveyEligible ? 1 : 0],
  ];
  for (const [name, nameZh, outputCount] of forYouSources) {
    add(step(
      template(
        `for_you_source_${slug(name)}`,
        name,
        nameZh,
        'source',
        'blending',
        name,
        nameZh,
        { isNoOp: outputCount === 0 }
      ),
      candidates.length,
      outputCount
    ));
  }
  let forYouSourceCount = forYouSources.reduce((total, source) => total + source[2], 0);

  if (context.pushToHomeTweetId) {
    const inputCount = candidates.length;
    const removed = candidates.filter((candidate) =>
      candidate.id === context.pushToHomeTweetId || candidate.originalTweetId === context.pushToHomeTweetId
    ).map((candidate) => ({
      ...candidate,
      filtered: true,
      filteredBy: 'push_to_home_dedup',
      filterReason: 'Deduplicated against PushToHomeSource pinned post',
      filterReasonZh: '与置顶回流帖子重复，已去重移除',
    }));
    const removedIds = new Set(removed.map((item) => item.id));
    candidates = candidates.filter((candidate) => !removedIds.has(candidate.id));
    filteredCandidates.push(...removed);
    forYouSourceCount -= removed.length;
    const result: FilterResult = {
      filterId: 'push_to_home_dedup',
      filterName: 'PushToHomeDedupFilter',
      inputCount,
      outputCount: candidates.length,
      filteredCandidates: removed,
      passedCandidates: candidates,
    };
    add(step(
      template(
        'push_to_home_dedup',
        'PushToHomeDedupFilter',
        '置顶回流去重过滤器',
        'filter',
        'blending',
        'Remove organic duplicates matching the pinned push-to-home post',
        '移除与置顶回流帖重复的自然帖子',
        { isNoOp: false }
      ),
      inputCount,
      candidates.length,
      result
    ));
  }

  let keptAds = rawAds;
  if (BLENDING_DEFAULTS.organicSameAuthorAdFilter) {
    const { kept, removed: removedAds } = filterOrganicSameAuthorAds(candidates, rawAds);
    keptAds = kept;
    const inputCount = forYouSourceCount;
    forYouSourceCount -= removedAds.length;
    add(step(
      template(
        'organic_same_author_ad',
        'OrganicSameAuthorAdFilter',
        '自然帖同作者广告过滤器',
        'filter',
        'blending',
        `Drop ads whose author appears in an organic post, repost, or ancestor (${removedAds.length} removed)`,
        `移除作者与本页自然帖、转帖或祖先帖作者重复的广告（移除 ${removedAds.length} 条）`,
        { isNoOp: false }
      ),
      inputCount,
      forYouSourceCount
    ));
  }

  const feed = buildForYouFeed(candidates, context, keptAds);
  const feedItems = feed.feedItems;
  add(step(
    template(
      'for_you_blender',
      'BlenderSelector / SlotSpreadAdsBlender',
      '最终混排 / SlotSpread 广告混排',
      'blender',
      'blending',
      'Blend organic posts, brand-safe ads, and feed modules',
      '按品牌安全间隔混排自然帖子、广告与信息流模块',
      { isNoOp: false }
    ),
    forYouSourceCount,
    feedItems.length,
    feed
  ), candidates, feedItems);

  if (BLENDING_DEFAULTS.enableAdAdjacentServedFilter) {
    add(step(
      template(
        'ad_adjacent_served',
        'AdAdjacentServedFilter',
        '广告相邻已服务过滤器',
        'filter',
        'blending',
        'Filter posts adjacent to recently served ad impressions',
        '过滤与近期已下发广告相邻的帖子',
        { isNoOp: false }
      ),
      feedItems.length,
      feedItems.length
    ), candidates, feedItems);
  }

  const forYouEffects = sideEffects(
    'for_you_side_effects',
    'For You Side Effects',
    'For You 副作用',
    'blending',
    FOR_YOU_SIDE_EFFECTS,
    candidates,
    feedItems
  );
  add(forYouEffects.step, candidates, feedItems);

  add(step(
    template(
      'final_ranking',
      'Final For You Timeline',
      '最终 For You 首页流',
      'ranker',
      'blending',
      'Final ranked For You timeline output',
      '最终生成的 For You 推荐时间线',
      { isNoOp: false }
    ),
    feedItems.length,
    feedItems.length,
    feed
  ), candidates, feedItems);

  const result: PipelineResult = {
    steps: frames.map((frame) => frame.step),
    initialCount: rawCandidates.length,
    afterFilterCount,
    finalCount: feedItems.length,
    finalCandidates: candidates,
    finalFeedItems: feedItems,
    allCandidates: [...candidates, ...filteredCandidates],
  };
  frames[frames.length - 1].trace = {
    upstream: UPSTREAM_SNAPSHOT,
    rawCandidates,
    context: { ...context, servedTweetIds: hydrateServedTweetIds(context) },
    config,
    result,
  };
  return { frames, result };
}

export function* runPipelineStepByStep(
  rawCandidates: TweetCandidate[],
  context: FilterContext,
  config: PipelineConfig
): Generator<PipelineFrame> {
  yield* executePipeline(rawCandidates, context, config).frames;
}
