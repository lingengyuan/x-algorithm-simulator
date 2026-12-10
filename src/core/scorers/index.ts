import type { ContentDedupReason, FilterContext, ScorerResult, TweetCandidate, WeightConfig } from '@/core/types';
import { CACHED_POSTS_MIN_COUNT, PHOENIX_DEFAULTS, RANKING_CONSTANTS, RANKING_DEFAULTS } from '@/data/upstreamSnapshot';
import { computeWeightedScore, createSeededRandom, hashString } from '@/utils/scoring';
import { extractTimestampFromSnowflake } from '@/utils/snowflake';

const EPSILON = 1e-6;

export function compareRankedCandidates(left: TweetCandidate, right: TweetCandidate): number {
  const leftHasDpp = left.dppRank !== undefined;
  const rightHasDpp = right.dppRank !== undefined;
  if (leftHasDpp && rightHasDpp) {
    if (left.dppRank !== right.dppRank) {
      return left.dppRank! - right.dppRank!;
    }
  } else if (leftHasDpp !== rightHasDpp) {
    return leftHasDpp ? -1 : 1;
  }
  return (right.finalScore ?? 0) - (left.finalScore ?? 0);
}

export function runPhoenixScorer(candidates: TweetCandidate[]): ScorerResult {
  return {
    scorerId: 'phoenix',
    scorerName: 'PhoenixScorer (synthetic outputs)',
    summary: {
      outputHeadCount: PHOENIX_DEFAULTS.baseOutputHeadCount +
        (RANKING_DEFAULTS.homeExcursionScores ? PHOENIX_DEFAULTS.excursionOutputHeadCount : 0),
      outputContractHeadCount: PHOENIX_DEFAULTS.outputContractHeadCount,
      homeExcursionScoresEnabled: RANKING_DEFAULTS.homeExcursionScores,
      phoenixAggregationType: PHOENIX_DEFAULTS.aggregationType,
      fixtureOutputUnits: 'probabilities-and-continuous-seconds',
      productionModelInference: false,
    },
    candidateScores: candidates.map((candidate) => ({
      candidateId: candidate.id,
      scores: Object.fromEntries(Object.entries(candidate.phoenixScores).filter(([, value]) => value !== undefined)),
      finalScore: candidate.phoenixScores.favoriteScore,
    })),
  };
}

function getEffectiveOonFactor(context: FilterContext, weights: WeightConfig): number {
  if (context.topicIds.length > 0) {
    return weights.topicOonWeightFactor;
  }

  const isEligibleNewUser =
    weights.newUserAgeThresholdSecs > 0 &&
    context.userAccountAgeSeconds < weights.newUserAgeThresholdSecs &&
    context.followedCount >= weights.newUserMinFollowing;

  return isEligibleNewUser ? weights.newUserOonWeightFactor : weights.oonWeightFactor;
}

// Seeded Gamma/Beta draws make the public Thompson policy repeatable in local fixtures.
function gammaSample(shape: number, random: () => number): number {
  if (shape < 1) return gammaSample(shape + 1, random) * Math.max(random(), Number.EPSILON) ** (1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const normal = Math.sqrt(-2 * Math.log(Math.max(random(), Number.EPSILON))) * Math.cos(2 * Math.PI * random());
    const base = 1 + c * normal;
    if (base <= 0) continue;
    const v = base ** 3;
    const u = random();
    if (u < 1 - 0.0331 * normal ** 4 || Math.log(u) < normal ** 2 / 2 + d * (1 - v + Math.log(v))) return d * v;
  }
}

// Textless codes never identify a language, so they do not enable the viewer filter.
const TEXTLESS_LANGUAGES = new Set([
  'art', 'art-x-emoji', 'qam', 'qct', 'qht', 'qme', 'qst', 'und', 'zxx',
]);

// Tweet language codes that X maps to the language a viewer understands.
const TWEET_LANGUAGE_ALIASES = new Map<string, string>([
  ['ar-x-fm', 'ar'],
  ['en-gb', 'en'],
  ['en-ss', 'en'],
  ['en-xx', 'en'],
  ['eo', 'en'],
  ['fil', 'tl'],
  ['ga', 'en'],
  ['gl', 'sp'],
  ['he', 'iw'],
  ['hr', 'en'],
  ['id', 'in'],
  ['msa', 'ms'],
  ['sq', 'en'],
  ['xx-lc', 'en'],
  ['zh-cn', 'zh'],
  ['zh-tw', 'zh'],
]);

function viewerLanguages(languages: string[]): Set<string> | undefined {
  return languages.some((language) => !TEXTLESS_LANGUAGES.has(language))
    ? new Set(languages)
    : undefined;
}

function readableByViewer(understood: Set<string>, candidate: TweetCandidate): boolean {
  if (candidate.languageCode === undefined) return true;
  const lowercase = candidate.languageCode.toLowerCase();
  return understood.has(TWEET_LANGUAGE_ALIASES.get(lowercase) ?? candidate.languageCode);
}

function candidateCreatedAtMs(candidate: TweetCandidate): number | undefined {
  try {
    return extractTimestampFromSnowflake(candidate.id);
  } catch {
    return undefined;
  }
}

function applyAuthorColdStart(
  candidates: TweetCandidate[],
  weights: WeightConfig,
  context: FilterContext
): TweetCandidate[] {
  if (!weights.enableAuthorColdStart || context.topicIds.length > 0 || candidates.length === 0) {
    return candidates.map((candidate) => ({
      ...candidate,
      coldStartAdjustedScore: candidate.weightedScore ?? 0,
    }));
  }

  const scores = candidates.map((candidate) => candidate.weightedScore ?? 0);
  const rankedAll = [...scores].sort((left, right) => right - left);
  const high = Math.min(Math.floor(weights.coldStartSlotMax), rankedAll.length);
  const low = Math.min(Math.floor(weights.coldStartSlotMin), high);
  if (low >= high) {
    return candidates.map((candidate) => ({
      ...candidate,
      coldStartAdjustedScore: candidate.weightedScore ?? 0,
    }));
  }

  const nonzeroOrder = scores
    .map((score, index) => ({ index, score }))
    .filter(({ score }) => score !== 0)
    .sort((left, right) => right.score - left.score || left.index - right.index);
  const positionByIndex = new Map(nonzeroOrder.map(({ index }, position) => [index, position]));
  const maxPosition = Math.floor(weights.lowImpressionsMaxPositionRatio * nonzeroOrder.length);
  const understood = viewerLanguages(context.understoodLanguages);

  const eligible = candidates
    .map((candidate, index) => ({ candidate, index, score: scores[index] }))
    .filter(({ candidate, index }) => {
      if (candidate.inReplyToTweetId || candidate.originalTweetId) return false;
      if (candidate.authorFollowers === undefined || candidate.authorFollowers > weights.coldStartFollowerCap) {
        return false;
      }
      if (candidate.viewCountOnHome === undefined || candidate.viewCountOnHome >= weights.coldStartImpressionThreshold) {
        return false;
      }
      const createdAtMs = candidateCreatedAtMs(candidate);
      if (
        createdAtMs === undefined ||
        context.currentTime < createdAtMs ||
        context.currentTime - createdAtMs > weights.coldStartMaxPostAgeSecs * 1000
      ) {
        return false;
      }
      if ((positionByIndex.get(index) ?? Number.MAX_SAFE_INTEGER) >= maxPosition) {
        return false;
      }
      return understood === undefined || readableByViewer(understood, candidate);
    })
    .sort((left, right) => right.score - left.score || right.index - left.index);

  if (!eligible.length) {
    return candidates.map((candidate) => ({
      ...candidate,
      coldStartAdjustedScore: candidate.weightedScore ?? 0,
    }));
  }

  const random = createSeededRandom(hashString(candidates.map((candidate) => candidate.content).join('|')) || 1);
  const slotIndex = high - low > 1 ? low + Math.floor(random() * (high - low)) : low;
  const target = rankedAll[slotIndex];

  const sampled = eligible.map((item) => {
    const views = item.candidate.viewCountOnHome ?? 0;
    const favorites = Math.min(Math.max(item.candidate.favoriteCount ?? 0, 0), views);
    const alpha = gammaSample(RANKING_DEFAULTS.coldStartBetaAlpha + favorites, random);
    const beta = gammaSample(RANKING_DEFAULTS.coldStartBetaBeta + views - favorites, random);
    return { ...item, reward: alpha / (alpha + beta) };
  }).sort((a, b) => b.reward - a.reward || a.index - b.index)
    .slice(0, RANKING_DEFAULTS.coldStartThompsonTopK)
    .sort((a, b) => b.score - a.score || b.index - a.index);
  const boostedIndex = sampled[0].index;
  return candidates.map((candidate, index) => index === boostedIndex
    ? {
        ...candidate,
        coldStartAdjustedScore: Math.max(candidate.weightedScore ?? 0, target),
        coldStartBoosted: true,
      }
    : {
        ...candidate,
        coldStartAdjustedScore: candidate.weightedScore ?? 0,
      }
  );
}

function applyAuthorDiversity(
  candidates: TweetCandidate[],
  weights: WeightConfig
): TweetCandidate[] {
  const sorted = candidates
    .map((candidate, index) => ({ candidate, index }))
    .sort((left, right) =>
      (right.candidate.coldStartAdjustedScore ?? 0) -
        (left.candidate.coldStartAdjustedScore ?? 0) ||
      left.index - right.index
    );
  const authorCounts = new Map<string, number>();
  const scoreById = new Map<string, number>();

  for (const { candidate } of sorted) {
    const occurrence = authorCounts.get(candidate.authorId) ?? 0;
    authorCounts.set(candidate.authorId, occurrence + 1);
    const preDiversityScore = candidate.coldStartAdjustedScore ?? 0;
    const multiplier = weights.enableAuthorDiversity
      ? (1 - weights.authorDiversityFloor) * Math.pow(weights.authorDiversityDecay, occurrence) +
        weights.authorDiversityFloor
      : 1;
    scoreById.set(candidate.id, preDiversityScore * multiplier);
  }

  return candidates.map((candidate) => ({
    ...candidate,
    diversityAdjustedScore: scoreById.get(candidate.id) ?? candidate.coldStartAdjustedScore ?? 0,
  }));
}

export function runRankingScorer(
  candidates: TweetCandidate[],
  weights: WeightConfig,
  context: FilterContext
): { result: ScorerResult; updatedCandidates: TweetCandidate[] } {
  const hasCachedPosts = context.cachedPostIds.length >= CACHED_POSTS_MIN_COUNT;
  const weightedCandidates = candidates.map((candidate) => {
    const breakdown = computeWeightedScore(candidate, weights, context.viewerFollowerCount);
    return {
      ...candidate,
      rawWeightedScore: breakdown.combined,
      topHeads: weights.enableVMRanker ? breakdown.topHeads : [],
      weightedScore: hasCachedPosts
        ? candidate.weightedScore ?? breakdown.score : breakdown.score,
    };
  });
  const coldStartedCandidates = applyAuthorColdStart(weightedCandidates, weights, context);
  const diversityCandidates = weights.enableVMRanker
    ? applyAuthorDiversity(coldStartedCandidates, weights)
    : coldStartedCandidates.map((candidate) => ({
        ...candidate,
        diversityAdjustedScore: candidate.coldStartAdjustedScore,
      }));
  const effectiveOonFactor = getEffectiveOonFactor(context, weights);
  const updatedCandidates = diversityCandidates.map((candidate) => {
    const oonApplies = weights.enableVMRanker && (candidate.inNetwork === false || (
      candidate.inNetwork === true &&
      weights.enableOonRescoreForInNetworkRepliesRetweets &&
      Boolean(candidate.inReplyToTweetId || candidate.originalTweetId)
    ));
    const finalScore = (candidate.diversityAdjustedScore ?? 0) * (
      oonApplies ? effectiveOonFactor : 1
    );

    return { ...candidate, finalScore };
  });

  return {
    result: {
      scorerId: 'vm_ranker',
      scorerName: weights.enableVMRanker ? 'VMRanker' : 'VMRanker (local fallback)',
      summary: {
        valueModelMode: weights.enableVMRanker ? 'cached-home-mixer-weighted' : 'local-weighted-fallback',
        weightSource: 'home-mixer/params/param.rs',
        coldStartPolicy: 'seeded-beta-thompson-top-2',
        mpnScoring: false,
        authorColdStartEnabled: weights.enableAuthorColdStart,
        authorColdStartBoosted: updatedCandidates.filter((candidate) => candidate.coldStartBoosted).length,
        authorDiversityEnabled: weights.enableVMRanker && weights.enableAuthorDiversity,
        effectiveOonFactor,
      },
      candidateScores: updatedCandidates.map((candidate) => ({
        candidateId: candidate.id,
        scores: {
          rawCombinedScore: candidate.rawWeightedScore ?? 0,
          weightedScore: candidate.weightedScore ?? 0,
          coldStartAdjustedScore: candidate.coldStartAdjustedScore ?? 0,
          coldStartBoosted: candidate.coldStartBoosted ? 1 : 0,
          diversityAdjustedScore: candidate.diversityAdjustedScore ?? 0,
          effectiveOonFactor: candidate.finalScore === candidate.diversityAdjustedScore
            ? 1
            : effectiveOonFactor,
        },
        finalScore: candidate.finalScore ?? 0,
      })),
    },
    updatedCandidates,
  };
}

function deterministicFallbackEmbedding(
  candidate: TweetCandidate,
  dimension = RANKING_CONSTANTS.vmRankerEmbeddingDimension
): number[] {
  const seed = hashString(candidate.originalTweetId || candidate.id) || 1;
  const values = Array.from({ length: dimension }, (_, index) => {
    const value = hashString(`${seed}:${index}`) / 0x7fffffff;
    return value * 2 - 1;
  });
  const norm = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  if (norm <= EPSILON) {
    return [1, ...Array.from({ length: dimension - 1 }, () => 0)];
  }
  return values.map((value) => value / norm);
}

function cosine(left: number[], right: number[]): number {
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
  return denominator > EPSILON ? dot / denominator : 0;
}

function greedyDpp(kernel: number[][], topK: number): number[] {
  const size = kernel.length;
  if (size === 0 || topK === 0) return [];

  const maxItems = Math.min(topK, size);
  const selected: number[] = [];
  const available = Array.from({ length: size }, () => true);
  let first = 0;
  let firstValue = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < size; index += 1) {
    if (kernel[index][index] > firstValue) {
      firstValue = kernel[index][index];
      first = index;
    }
  }

  selected.push(first);
  available[first] = false;
  const cholesky = Array.from({ length: maxItems }, () => Array.from({ length: size }, () => 0));
  const firstRoot = Math.sqrt(firstValue);
  if (firstRoot > EPSILON) {
    for (let index = 0; index < size; index += 1) {
      cholesky[0][index] = kernel[first][index] / firstRoot;
    }
  }

  for (let selection = 1; selection < maxItems; selection += 1) {
    let bestIndex = 0;
    let bestVolume = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < size; index += 1) {
      if (!available[index]) continue;
      let conditionalVariance = kernel[index][index];
      for (let prior = 0; prior < selection; prior += 1) {
        conditionalVariance -= cholesky[prior][index] ** 2;
      }
      if (conditionalVariance > bestVolume) {
        bestVolume = conditionalVariance;
        bestIndex = index;
      }
    }

    if (bestVolume <= EPSILON) break;
    selected.push(bestIndex);
    available[bestIndex] = false;
    const root = Math.sqrt(bestVolume);
    for (let index = 0; index < size; index += 1) {
      let remainder = kernel[bestIndex][index];
      for (let prior = 0; prior < selection; prior += 1) {
        remainder -= cholesky[prior][bestIndex] * cholesky[prior][index];
      }
      cholesky[selection][index] = remainder / root;
    }
  }

  return selected;
}

interface ContentDedupPassResult {
  eligibleScores: Map<string, number>;
  droppedByReason: Record<ContentDedupReason, number>;
  droppedReasons: Map<string, ContentDedupReason>;
  totalDropped: number;
}

function addNonEmpty(target: Set<string>, values: ReadonlyArray<string | undefined>): void {
  for (const value of values) {
    if (value) target.add(value);
  }
}

export function applyContentDedup(
  candidates: TweetCandidate[],
  enabled: boolean,
  useMd5: boolean
): ContentDedupPassResult {
  const eligibleScores = new Map<string, number>();
  const droppedByReason: Record<ContentDedupReason, number> = { post: 0, media: 0, md5: 0 };
  const droppedReasons = new Map<string, ContentDedupReason>();

  const finiteCandidates = candidates
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.finalScore !== undefined && Number.isFinite(candidate.finalScore));

  if (!enabled) {
    for (const { candidate } of finiteCandidates) {
      eligibleScores.set(candidate.id, candidate.finalScore!);
    }
    return { eligibleScores, droppedByReason, droppedReasons, totalDropped: 0 };
  }

  const sorted = [...finiteCandidates].sort((left, right) =>
    right.candidate.finalScore! - left.candidate.finalScore! ||
    left.index - right.index
  );

  const seenPosts = new Set<string>();
  const seenMedia = new Set<string>();
  const seenMd5s = new Set<string>();
  let totalDropped = 0;

  for (const { candidate } of sorted) {
    const origPostId = candidate.originalTweetId || candidate.id;
    const quotedPostId = candidate.quotedTweetId;
    const sourcePostIds = candidate.contentMediaSourcePostIds ?? [];
    const mediaIds = candidate.contentMediaIds ?? [];
    const md5s = candidate.contentMediaMd5s ?? [];

    const postHit =
      Boolean(origPostId && seenPosts.has(origPostId)) ||
      Boolean(quotedPostId && seenPosts.has(quotedPostId)) ||
      sourcePostIds.some((id) => Boolean(id) && seenPosts.has(id));
    const mediaHit = !postHit && mediaIds.some((id) => Boolean(id) && seenMedia.has(id));
    const md5Hit = !postHit && !mediaHit && useMd5 && md5s.some((hash) => Boolean(hash) && seenMd5s.has(hash));

    if (postHit || mediaHit || md5Hit) {
      const reason: ContentDedupReason = postHit ? 'post' : mediaHit ? 'media' : 'md5';
      droppedReasons.set(candidate.id, reason);
      droppedByReason[reason] += 1;
      totalDropped += 1;
      continue;
    }

    eligibleScores.set(candidate.id, candidate.finalScore!);
    addNonEmpty(seenPosts, [origPostId, quotedPostId, ...sourcePostIds]);
    addNonEmpty(seenMedia, mediaIds);
    if (useMd5) {
      addNonEmpty(seenMd5s, md5s);
    }
  }

  return { eligibleScores, droppedByReason, droppedReasons, totalDropped };
}

export function runVMRanker(
  candidates: TweetCandidate[],
  weights: WeightConfig,
  context?: FilterContext
): { result: ScorerResult; updatedCandidates: TweetCandidate[] } {
  const contentDedupEnabled =
    RANKING_DEFAULTS.vmRankerSendContentDedupInputs && RANKING_DEFAULTS.contentDedupEnabled;
  const contentDedupUseMd5 = RANKING_DEFAULTS.contentDedupUseMd5;
  const dedup = applyContentDedup(candidates, contentDedupEnabled, contentDedupUseMd5);
  const dedupSummary = {
    contentDedupEnabled,
    contentDedupUseMd5,
    contentDedupDropped: dedup.totalDropped,
    contentDedupDroppedByPost: dedup.droppedByReason.post,
    contentDedupDroppedByMedia: dedup.droppedByReason.media,
    contentDedupDroppedByMd5: dedup.droppedByReason.md5,
  };

  if (context?.topicIds.length && !RANKING_DEFAULTS.topicDppEnabled) {
    const updatedCandidates = candidates.map((candidate) => {
      const reason = dedup.droppedReasons.get(candidate.id);
      if (reason) {
        return {
          ...candidate,
          finalScore: 0,
          vmRankerSelected: false,
          contentDedupReason: reason,
        };
      }
      return {
        ...candidate,
        contentDedupReason: undefined,
      };
    });
    return {
      updatedCandidates,
      result: {
        scorerId: 'vm_ranker',
        scorerName: 'VMRanker',
        summary: {
          dppEnabled: false,
          dppSkipReason: 'topic-request-default',
          ...dedupSummary,
        },
        candidateScores: updatedCandidates.map((candidate) => ({
          candidateId: candidate.id,
          scores: { contentDedupDropped: candidate.contentDedupReason ? 1 : 0 },
          finalScore: candidate.finalScore ?? 0,
        })),
      },
    };
  }

  const beforeById = new Map(candidates.map((item) => [item.id, item.finalScore ?? 0]));
  const pool = candidates
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => dedup.eligibleScores.has(candidate.id))
    .sort((left, right) =>
      dedup.eligibleScores.get(right.candidate.id)! - dedup.eligibleScores.get(left.candidate.id)! ||
      left.index - right.index
    )
    .slice(0, weights.vmRankerMaxSelectedRank);

  if (!pool.length) {
    const updatedCandidates = candidates.map((candidate) => ({
      ...candidate,
      finalScore: 0,
      vmRankerSelected: false,
      dppRank: undefined,
      contentDedupReason: dedup.droppedReasons.get(candidate.id),
    }));
    return {
      result: {
        scorerId: 'vm_ranker',
        scorerName: 'VMRanker DPP',
        summary: { poolSize: 0, selectedCount: 0, ...dedupSummary },
        candidateScores: updatedCandidates.map((candidate) => ({
          candidateId: candidate.id,
          scores: { beforeVM: beforeById.get(candidate.id) ?? 0, selected: 0 },
          finalScore: 0,
        })),
      },
      updatedCandidates,
    };
  }

  const theta = Math.min(Math.max(weights.vmRankerTheta, 0), 1 - EPSILON);
  const topK = Math.min(weights.vmRankerTopK, pool.length);
  let selectedPoolIndexes: number[];

  if (theta === 0) {
    selectedPoolIndexes = pool.slice(0, topK).map((_, index) => index);
  } else {
    const maxScore = Math.max(pool[0].candidate.finalScore ?? 0, EPSILON);
    const alpha = theta / (2 * (1 - theta));
    const embeddings = pool.map(({ candidate }) =>
      candidate.embedding?.length ? candidate.embedding : deterministicFallbackEmbedding(candidate)
    );
    const quality = pool.map(({ candidate }) =>
      Math.exp(alpha * ((candidate.finalScore ?? 0) / maxScore))
    );
    const kernel = pool.map((_, leftIndex) => pool.map((__, rightIndex) =>
      quality[leftIndex] * quality[rightIndex] * (
        leftIndex === rightIndex ? 1 : cosine(embeddings[leftIndex], embeddings[rightIndex])
      )
    ));
    selectedPoolIndexes = greedyDpp(kernel, topK);

    if (selectedPoolIndexes.length < topK) {
      const already = new Set(selectedPoolIndexes);
      for (let poolIndex = 0; poolIndex < pool.length && selectedPoolIndexes.length < topK; poolIndex += 1) {
        if (!already.has(poolIndex)) selectedPoolIndexes.push(poolIndex);
      }
    }
  }

  const dppRankById = new Map<string, number>();
  selectedPoolIndexes.forEach((poolIndex, rank) => {
    dppRankById.set(pool[poolIndex].candidate.id, rank);
  });

  const updatedCandidates = candidates.map((candidate) => {
    const dedupReason = dedup.droppedReasons.get(candidate.id);
    const dppRank = dppRankById.get(candidate.id);
    const selected = !dedupReason && dppRank !== undefined;
    return {
      ...candidate,
      finalScore: selected ? (candidate.finalScore ?? 0) : 0,
      vmRankerSelected: selected,
      dppRank: selected ? dppRank : undefined,
      contentDedupReason: dedupReason,
    };
  });

  return {
    result: {
      scorerId: 'vm_ranker',
      scorerName: 'VMRanker DPP',
      summary: {
        dppEnabled: true,
        theta,
        topK: weights.vmRankerTopK,
        maxSelectedRank: weights.vmRankerMaxSelectedRank,
        poolSize: pool.length,
        selectedCount: dppRankById.size,
        scoreRescaling: theta > 0 ? 'dpp-order-preserving' : 'unchanged-selected-zero-unselected',
        ...dedupSummary,
      },
      candidateScores: updatedCandidates.map((candidate) => ({
        candidateId: candidate.id,
        scores: {
          beforeVM: beforeById.get(candidate.id) ?? 0,
          selected: candidate.vmRankerSelected ? 1 : 0,
        },
        finalScore: candidate.finalScore ?? 0,
      })),
    },
    updatedCandidates,
  };
}

export function runAllScorers(
  candidates: TweetCandidate[],
  weights: WeightConfig,
  context: FilterContext
): { results: ScorerResult[]; finalCandidates: TweetCandidate[] } {
  const results: ScorerResult[] = [runPhoenixScorer(candidates)];
  const ranking = runRankingScorer(candidates, weights, context);
  const vm = weights.enableVMRanker
    ? runVMRanker(ranking.updatedCandidates, weights, context)
    : undefined;
  results.push({
    ...ranking.result,
    summary: { ...ranking.result.summary, ...vm?.result.summary },
    candidateScores: vm?.result.candidateScores ?? ranking.result.candidateScores,
  });

  const finalCandidates = [...(vm?.updatedCandidates ?? ranking.updatedCandidates)].sort(
    compareRankedCandidates
  );
  return { results, finalCandidates };
}
