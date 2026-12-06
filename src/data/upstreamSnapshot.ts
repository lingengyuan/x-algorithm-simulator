import type { WeightConfig } from '@/core/types';

/**
 * Published primary defaults from xai-org/x-algorithm at the pinned commit.
 * Experiments may override these values in production.
 */
export const UPSTREAM_SNAPSHOT = {
  repository: 'https://github.com/xai-org/x-algorithm',
  commit: 'e19d150d054046b0df526ebd21ac50d818167626',
  shortCommit: 'e19d150',
  releasedAt: '2026-12-05',
  paramsSyncedAt: '2026-12-04T16:00:31Z',
} as const;

export const PHOENIX_DEFAULTS = {
  aggregationType: 'DENSE_WITH_LONG_DWELL_HOME_EXCURSION_ALL_COVERED',
  // 26 probability heads plus dwell_time and click_dwell_time; excursion adds 2.
  baseOutputHeadCount: 28,
  excursionOutputHeadCount: 2,
  outputContractHeadCount: 30,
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

/** Switches that stay off at the pinned commit. */
export const DISABLED_FEATURE_DEFAULTS = {
  underTheHood: false,
  underTheHoodFrame: false,
  underTheHoodSetting: false,
  // Viewer trace limit gate; needs the master switch above.
  underTheHoodLimit: false,
  grokbotSuggestedTasksFrame: false,
  // Fatigue window in hours; the frame switch above stays off.
  grokbotSuggestedTasksFatigueHours: 6,
  // Served and dismissed frames are persisted under these Strato keys.
  grokbotSuggestedTasksServedKey: 'home.grokbot_suggested_tasks.served',
  grokbotSuggestedTasksDismissalKey: 'home.grokbot_suggested_tasks',
  // Black Friday frame replaces suggested tasks when on; both stay off.
  grokbotBlackFridayFrame: false,
  grokbotBlackFridayFatigueHours: 6,
  grokbotBlackFridayServedKey: 'home.grokbot_black_friday.served',
  grokbotBlackFridayDismissalKey: 'home.grokbot_black_friday',
} as const;

/** VMRanker post-topic inputs added in the 2026-11-10 sync. The switch stays off. */
export const POST_TOPICS_DEFAULTS = {
  sendPostTopics: false,
  maxCandidates: 200,
  timeoutMs: 80,
  // Recent views feed the same experiment payload.
  recentViewsRows: 64,
  recentViewsSequenceLength: 256,
} as const;

/**
 * VMRanker DPP history and ordering at the pinned commit.
 * For You history sending is off; the 50-item cap applies only when enabled.
 * The sliding window stays off because its size is 0; half distance and SID
 * lambda apply only after a non-zero window is configured.
 */
export const VM_RANKER_DPP_DEFAULTS = {
  sendDppHistory: false,
  historyMaxItems: 50,
  greedyOrder: false,
  window: 0,
  windowHalfDistance: 2.5,
  windowSidLambda: 0.5,
} as const;

/**
 * vm-ranker/params.rs defaults. Cached weighted scores skip head recomputation
 * and user debiasing unless the request asks for top heads.
 */
export const VM_RANKER_SERVICE_DEFAULTS = {
  computeValueModel: true,
  userDebias: true,
  videoContinuationWeight: 0.005,
  profileVisitSecsWeight: 0.01,
  postUnexploredIncludeOutOfNetwork: true,
} as const;

/** VMRanker safety labels added in the 2026-11-19 sync; negative sentiment joined in the 2026-12-02 sync. */
export const VM_RANKER_ENGAGEMENT_DEFAULTS = {
  sendEngagementIneligible: true,
  maxCandidates: 200,
  // Flagged candidates lose reply/share/click heads before ranker scoring.
  excludeIneligibleHeads: true,
  // Ranker-side demotion and content-dedup payloads stay off.
  negativityDemotion: false,
  sendContentDedupInputs: false,
} as const;

/** Value-model mode added in the 2026-11-17 upstream commit. Defaults keep the weighted path. */
export const VALUE_MODEL_DEFAULTS = {
  mode: 'weighted',
  notDwelledPowerExponent: 0,
  notDwelledPowerOffset: 0,
  multiplicativeVmEngageBias: 0,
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
  recentViews: POST_TOPICS_DEFAULTS.sendPostTopics,
  postEngagers: false,
  phoenixReplyAncestors: false,
  newUserSoftNsfw: false,
  // SoftNsfwLabelHydrator also serves this filter when it is on.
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
  servedHistory: { durationMinutes: 10, maxItems: 100 },
  fairShareRanking: { enabled: true, budget: 2800 },
  zeroFavCodivert: false,
  favHoldout: false,
  newUserSoftNsfw: false,
  nonNsfwConsumerSoftNsfw: false,
  newUserMinEngagement: {
    enabled: false,
    // Explicit conditions replace the legacy metric/mode/threshold below when non-empty.
    conditions: [] as readonly string[],
    metric: 'fav' as const,
    useRatio: true,
    threshold: 0.004,
    maxAccountAgeSecs: 1800,
    maxResurrectionAgeSecs: 1800,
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
  // Drops ads whose author also appears in the page's organic posts.
  organicSameAuthorAdFilter: false,
} as const;

export const ADS_DEFAULTS = {
  enablePageLogging: true,
  brandSafetyVerdictV2: false,
  // Cache-write TTL only. The simulator records the value and writes no Redis cache.
  historyCacheTtlSecs: 300,
  // Per-activity-state ad-load thinning stays off while both lists are empty.
  userStateKeepPct: [] as readonly number[],
  userStateSpacing: [] as readonly number[],
  // Page-score ad-load tiers also stay off while both lists are empty.
  pageScoreKeepPct: [] as readonly number[],
  pageScoreSpacing: [] as readonly number[],
  pageScoreLowThreshold: 0,
  pageScoreHighThreshold: 0,
  pageScoreTopK: 20,
  // Even spread needs a non-empty keep list to change the slot layout.
  userLoadEvenSpread: false,
  // Ads-only timelines stay off for every viewer.
  enableAdsOnlyTimeline: false,
  adsOnlyTimelineViewerIds: [] as readonly number[],
} as const;

/**
 * Teacher-score side effect enabled at the pinned commit.
 * It reuses served posts' Phoenix scores and writes external caches only.
 * Cached-post pages append to the existing request entry instead of writing a new one.
 */
export const TEACHER_SCORE_DEFAULTS = {
  enabled: true,
  actionIndices: [
    1, 4, 5, 6, 11, 12, 13, 14, 16, 17, 21, 23, 25, 29, 30,
    32, 33, 37, 38, 39, 59,
  ] as readonly number[],
  ttlSeconds: 10800,
} as const;

/** Followed-user payloads. Cache and ranker sizes stay zero; only shadow traffic is sized. */
export const PHOENIX_FOLLOWED_USERS_DEFAULTS = {
  requestCacheSize: 0,
  rankerSize: 0,
  shadowClusterSizes: ['Experiment7Fou:768'] as readonly string[],
} as const;

/** VMRanker class-factor overrides. Negative values leave the factor unset. */
export const CLASS_FACTOR_DEFAULTS = {
  oonEngagementWeightFactor: -1,
  oonDwellTimeWeightFactor: -1,
  inNetworkEngagementWeightFactor: -1,
  inNetworkDwellTimeWeightFactor: -1,
} as const;

export const VIDEO_CAROUSEL_DEFAULTS = {
  enabled: false,
  ctrModel: false,
  // The model is named upstream but stays unused while the carousel and CTR switch are off.
  ctrModelName: 'lr_v8_search_video_1_2026-11-03_no_high_risk',
  seenFilter: true,
  videoContinuationWeight: 0,
  // New header icon and not-interested weight stay off in the published defaults.
  headerIcon: false,
  notInterestedWeight: 0,
  highRiskFilter: true,
  mediumRiskFilter: true,
  // Removes carousel videos from the feed only when switched on.
  takeFromFeed: false,
  // The separate MoE carousel source stays off; Phoenix MoE is also off.
  moeSource: false,
  // Restricting the carousel to MoE candidates needs the carousel itself on.
  moeOnly: false,
  // Popular-video candidates and their popular-only restriction stay off.
  popularVideoSource: SOURCE_DEFAULTS.popularVideo.enabled,
  popularOnly: false,
  // "See less often" hides the carousel for this many hours after a tap.
  seeLessOften: false,
  seeLessOftenHideHours: 72,
  // Backoff needs a non-zero ignored count; it stays inert while the count is 0.
  backoffIgnoredCount: 0,
  backoffMinutes: 240,
  backoffViewsSinceMs: 0,
  // Carousel value model stays off; the weights apply only when switched on.
  valueModelWeight: 0,
  valueModelNotDwelledPowerExponent: -0.5,
  valueModelNotDwelledPowerOffset: 0.11,
  valueModelEngageBias: 0.1,
  valueModelDwellTimeWeight: 0.03,
  valueModelVideoContinuationWeight: 0.018,
  embeddingVersion: 'v8_search_1',
  fatigueMinutes: 60,
  position: 6,
  immersiveVqvWeight: 0,
  openTimesImmersiveDwellWeight: 0,
  weightedScoreWeight: 0,
  // Also caps cached carousel-only posts, which do not use the feed cache slots.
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
  quoteWeight: 5,
  quotedClickWeight: 0.05,
  quotedVqvWeight: 0,
  followAuthorWeight: 4,
  postUnexploredWeight: 0.015,
  postVideoWeight: 0,
  grokAnalyzeWeight: 0,
  completionWeight: 0,

  notInterestedWeight: -55.72,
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
} as const;

export const RANKING_DEFAULTS = {
  topicDppEnabled: false,
  pageDecodeRerank: false,
  pageRlExploration: false,
  // Phoenix-side VMRanker ranking stays off; eta and prior tau apply only when it runs.
  rankerVmRank: false,
  rankerVmRankEta: 0,
  rankerVmRankPriorTau: 0.2,
  // Only these Phoenix continuous outputs cross to VMRanker.
  vmRankerContinuousIndices: [] as readonly number[],
  homeExcursionScores: true,
  videoCarousel: VIDEO_CAROUSEL_DEFAULTS.enabled,
  coldStartThompsonSampling: true,
  coldStartBetaAlpha: 0.75,
  coldStartBetaBeta: 49.25,
  coldStartThompsonTopK: 2,
} as const;
