import type { WeightConfig } from '@/core/types';

/**
 * Published primary defaults from xai-org/x-algorithm at the pinned commit.
 * Experiments may override these values in production.
 */
export const UPSTREAM_SNAPSHOT = {
  repository: 'https://github.com/xai-org/x-algorithm',
  commit: '303c941ad2758d42e51c1224782d25782e9dcdb6',
  shortCommit: '303c941',
  releasedAt: '2026-12-24',
  paramsSyncedAt: '2026-12-23T16:00:33Z',
} as const;

export const PHOENIX_DEFAULTS = {
  aggregationType: 'DENSE_WITH_LONG_DWELL_HOME_EXCURSION_ALL_COVERED',
  // 26 probability heads plus dwell_time, click_dwell_time, and home_future_time_5m_secs; excursion adds 2.
  // Dormant in-network heads are read separately from ActionName columns 50, 51, 53, 54, 56, 57 (all weight 0).
  baseOutputHeadCount: 29,
  excursionOutputHeadCount: 2,
  outputContractHeadCount: 31,
  // Author engagement counts reach Phoenix only for these clusters.
  authorCountsClusters: ['Experiment12Fou', 'Experiment5Fou'] as const,
} as const;

export const SOURCE_DEFAULTS = {
  thunder: { enabled: true, maxResults: 1200 },
  popularPosts: { enabled: true, maxResults: 500 },
  tweetMixer: { enabled: false, maxResults: 800 },
  simclusters: { enabled: true, maxResults: 800 },
  phoenix: { enabled: true, maxResults: 1000, datasetTopK: '' },
  phoenixTopics: { enabled: true, maxResults: 1000 },
  phoenixMoe: { enabled: false, maxResults: 0 },
  // Popular-video carousel source; also requires the carousel itself to be on.
  popularVideo: { enabled: false, maxResults: 100, clusterId: 'Experiment26Fou' },
  sid: { enabled: false, maxResults: 800 },
  cachedPosts: { enabled: true, maxResults: 750 },
} as const;

/** CachedPostsQueryHydrator switches to the cached path at this many non-carousel-only posts. */
export const CACHED_POSTS_MIN_COUNT = 500;

export const HYDRATOR_DEFAULTS = {
  scoringSequence: true,
  retrievalSequence: true,
  contextFeatures: true,
  ipFeature: true,
  installedApps: true,
  explicitEngagementSignals: true,
  implicitEngagementSignals: true,
  inferredGender: true,
  immersiveScoringSequence: false,
  recentSearchQueries: false,
  recentViews: false,
  postEngagers: false,
  phoenixReplyAncestors: false,
  newUserSoftNsfw: false,
  nonNsfwConsumerSoftNsfw: false,
  bidirectionalFollow: true,
  allAuthorFollow: true,
  engagementCounts: true,
  authorEngagementCounts: true,
  extendedPostEngagementCounts: true,
  // Immersive author/post counts hydrate for video candidates; the switch is on.
  immersiveEngagementCounts: true,
  // Explicit refresh keeps the cached-posts path only when this is set.
  skipCachedPostsOnExplicitRefresh: false,
  // Always rescore cached posts and skip the cached-critic path when this is set.
  rescoreCachedPostsAlways: false,
  // Rescore cached posts if a HomeTimelineRanking "Don't like" impression happened after last_scored_at_ms.
  rescoreCachedPostsAfterDontLike: false,
  crossAccountSeenFilter: false,
  // 'none' | 'all' | 'original_posts'; applies only when crossAccountSeenFilter is enabled.
  crossAccountSeenInNetworkExemption: 'none' as const,
  // Sends the account age to Phoenix only when on.
  userSignupTime: true,
  semanticIds: true,
  followingRepliedUsers: false,
  mutualFollowJaccard: false,
  topicFeedbackContext: false,
  aiTrendFeedbackContext: false,
} as const;

export const FILTER_DEFAULTS = {
  maxPostAgeHours: 48,
  enableServedFilterAllRequests: true,
  servedHistory: { durationMinutes: 10, maxItems: 100, crossPlatformServedIds: false },
  fairShareRanking: { enabled: true, budget: 2800 },
  zeroFavCodivert: false,
  favHoldout: false,
  newUserSoftNsfw: false,
  nonNsfwConsumerSoftNsfw: false,
  // On upstream only for AU/GB viewers opted out of licensed gambling content.
  licensedGambling: { enabled: false },
  newUserMinEngagement: {
    enabled: false,
    // Explicit conditions replace the legacy metric/mode/threshold below when non-empty.
    conditions: [] as readonly string[],
    metric: 'fav' as const,
    useRatio: true,
    threshold: 0.004,
    maxAccountAgeSecs: 1800,
    maxScoringSeqLength: 0,
  },
  inventoryHoldout: {
    enabled: false,
    originalsPercent: 0,
    repliesPercent: 0,
    retweetsPercent: 0,
  },
} as const;

export const BLENDING_DEFAULTS = {
  resultSize: 35,
  feedModuleSlots: 5,
  maxJetfuelFramesPerResponse: 8,
  topKPosts: 50,
  whoToFollowPosition: 6,
  promptsPosition: 0,
  feedSurveyPosition: 12,
  enableAds: true,
  adsBlender: 'slot_spread',
  // Following-feed ad blender minimum organic posts.
  adsFollowingMinPosts: 2,
  enableWhoToFollow: true,
  enablePrompts: true,
  enableJetfuelFrames: false,
  enableFeedSurvey: false,
  enableAdAdjacentServedFilter: false,
  organicSameAuthorAdFilter: true,
} as const;

export const ADS_DEFAULTS = {
  enablePageLogging: true,
  brandSafetyVerdictV2: false,
  brandSafetySfaScore: false,
  // Cache-write TTL only. The simulator records the value and writes no Redis cache.
  historyCacheTtlSecs: 300,
  // Upstream non-empty defaults enable AdsUserStateQueryHydrator on ForYou requests.
  userStateAdLoadEnabled: true,
  userStateKeepPct: [100, 100, 100, 100, 100, 100, 86, 86] as const,
  userStateSpacing: [0, 0, 0, 0, 0, 0, 3, 3] as const,
  userStateFirstAdAfterPosts: [0, 5, 5, 5, 5, 5, 0, 0] as const,
} as const;

export const VIDEO_CAROUSEL_DEFAULTS = {
  enabled: false,
  seenFilter: true,
  highRiskFilter: true,
  mediumRiskFilter: true,
  excludedSafetyLabels: [] as readonly string[],
  semanticIdDedupeLevels: 1,
  popularVideoSource: SOURCE_DEFAULTS.popularVideo.enabled,
  position: 6,
  fatigueMinutes: 60,
  extraCandidates: 30,
} as const;

export const UPSTREAM_DEFAULT_WEIGHTS: WeightConfig = {
  favoriteWeight: 0.708,
  replyWeight: 5,
  bidirectionalFollowReplyWeightBoost: 15,
  bidirectionalFollowDwellWeightBoost: 0,
  retweetWeight: 1,
  photoExpandWeight: 0.05,
  videoOpenWeight: 0,
  clickWeight: 0.274,
  openLinkWeight: 0.2,
  profileClickWeight: 0,
  vqvWeight: 0,
  shareWeight: 2.118,
  shareViaDmWeight: 5,
  shareViaCopyLinkWeight: 20,
  dwellWeight: 0.05,
  quoteWeight: 7,
  quotedClickWeight: 0.05,
  quotedVqvWeight: 0,
  followAuthorWeight: 4,
  postUnexploredWeight: 0.02,
  postVideoWeight: 25,
  grokAnalyzeWeight: 0,
  completionWeight: 0,

  notInterestedWeight: -61.8,
  blockAuthorWeight: -31.2,
  muteAuthorWeight: -58.8,
  reportWeight: -234,
  notDwelledWeight: -0.02,
  dwellTimeWeight: 0.0075,
  clickDwellTimeWeight: 0.385,

  minVideoDurationMs: 10_000,
  completionMinVideoDurationMs: 30_000,
  enableQuotedVqvDurationCheck: false,
  negativeScoresOffset: 0.001,
  postUnexploredInNetworkOnly: true,

  enableAuthorDiversity: true,
  authorDiversityDecay: 0.5,
  authorDiversityFloor: 0.25,

  oonWeightFactor: 0.75,
  topicOonWeightFactor: 0.5,
  newUserOonWeightFactor: 0.00001,
  newUserAgeThresholdSecs: 0,
  newUserMinFollowing: 5,
  enableOonRescoreForInNetworkRepliesRetweets: true,

  enableAuthorColdStart: true,
  coldStartImpressionThreshold: 200,
  coldStartSlotMin: 15,
  coldStartSlotMax: 16,
  coldStartFollowerCap: 50000,
  coldStartMaxPostAgeSecs: 7200,
  lowImpressionsMaxPositionRatio: 0.97,

  enableVMRanker: true,
  vmRankerTheta: 0.65,
  vmRankerTopK: 50,
  vmRankerMaxSelectedRank: 150,
};

export const RANKING_CONSTANTS = {
  maxViewerFollowersForVqv: 10_000,
  vmRankerEmbeddingDimension: 1_024,
} as const;

/** Hard-coded in home-mixer/scorers/value_model.rs, not feature-switch params. */
export const VALUE_MODEL_FIXED_WEIGHTS = {
  videoContinuation: 0,
  profileVisitSecs: 0,
  futureTime5m: 0,
  dormantInNetworkFavorite: 0,
  dormantInNetworkDwell: 0,
  dormantInNetworkLargeDwell: 0,
  dormantInNetworkLargeFavorite: 0,
  dormantInNetworkRetweet: 0,
  dormantInNetworkFavoriteOrRetweet: 0,
} as const;

export const RANKING_DEFAULTS = {
  topicDppEnabled: false,
  vmRankerSendContentDedupInputs: true,
  vmRankerPropagateQuotedPromotesShares: false,
  contentDedupEnabled: true,
  contentDedupUseMd5: true,
  pageDecodeRerank: false,
  pageRlExploration: false,
  postHeadsCard: false,
  exactPostHeads: false,
  postHeadsSupplementaryFrame: false,
  servedPostHeadOutputsSlots: [] as readonly string[],
  servedPostHeadOutputsWindowSeconds: 86_400,
  servedPostHeadOutputsMaxPages: 300,
  userDebiasUseAltArtifact: false,
  maxSeqLengthScoring: 2048,
  rankerVmRank: false,
  rankerVmRankEta: 0,
  rankerVmRankPriorTau: 0.2,
  cachedCritic: false,
  cachedCriticTopK: 300,
  // Only these Phoenix continuous outputs cross to VMRanker.
  vmRankerContinuousIndices: [] as readonly number[],
  homeExcursionScores: true,
  videoCarousel: VIDEO_CAROUSEL_DEFAULTS.enabled,
  coldStartThompsonSampling: true,
  coldStartBetaAlpha: 0.75,
  coldStartBetaBeta: 49.25,
  coldStartThompsonTopK: 2,
} as const;
