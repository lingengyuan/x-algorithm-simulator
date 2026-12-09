import { useMemo } from 'react';
import type { FilterContext, TweetCandidate, WeightConfig } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  FILTERS,
  POST_SELECTION_FILTERS,
  PRE_SCORING_FILTERS,
  runFilter,
} from '@/core/filters';
import { runAllScorers } from '@/core/scorers';
import { hydrateVisibility } from '@/core/visibility';
import { TOPICS } from '@/data/mockTweets';
import { contributionLabel } from '@/utils/scoring';

interface LiveRankingProps {
  candidates: TweetCandidate[];
  baseContext: FilterContext;
  weights: WeightConfig;
  baselineWeights: WeightConfig;
  disabledFilterIds: string[];
  applyPipelineFilters: boolean;
  onToggleApplyPipelineFilters: (next: boolean) => void;
  topicRequestPreview: boolean;
  onToggleTopicRequestPreview: (next: boolean) => void;
}

interface RankedCandidate extends TweetCandidate {
  newScore: number;
  rankChange: number;
  scoreChange: number;
}

const PRE_SCORING_VISIBILITY_IDS = new Set(['vf', 'ancillary_vf', 'ancestor_video']);

export function LiveRanking({
  candidates,
  baseContext,
  weights,
  baselineWeights,
  disabledFilterIds,
  applyPipelineFilters,
  onToggleApplyPipelineFilters,
  topicRequestPreview,
  onToggleTopicRequestPreview,
}: LiveRankingProps) {
  const { t, isZh } = useTranslation();

  const { rankedCandidates, filteredCount } = useMemo(() => {
    const effectiveContext: FilterContext = topicRequestPreview
      ? {
          ...baseContext,
          topicIds: baseContext.topicIds.length ? baseContext.topicIds : [TOPICS.ai],
          isBottomRequest: true,
        }
      : {
          ...baseContext,
          topicIds: [],
        };

    const enabledFilters = FILTERS.filter((f) => !disabledFilterIds.includes(f.id)).map(
      (f) => f.id
    );

    let pool = candidates;
    let removedCount = 0;

    if (applyPipelineFilters) {
      for (const filter of PRE_SCORING_FILTERS) {
        const res = runFilter(filter.id, pool, effectiveContext, enabledFilters);
        removedCount += res.filteredCandidates.length;
        pool = res.passedCandidates;
      }
      pool = hydrateVisibility(pool, effectiveContext);
      for (const filter of POST_SELECTION_FILTERS) {
        if (!PRE_SCORING_VISIBILITY_IDS.has(filter.id)) continue;
        const res = runFilter(filter.id, pool, effectiveContext, enabledFilters);
        removedCount += res.filteredCandidates.length;
        pool = res.passedCandidates;
      }
    } else {
      pool = hydrateVisibility(pool, effectiveContext).map((candidate) => ({
        ...candidate,
        filtered: candidate.visibilityAction === 'drop',
      }));
    }

    const scorePool = (weightConfig: WeightConfig) => {
      const { finalCandidates } = runAllScorers(pool, weightConfig, effectiveContext);
      const deduped = applyPipelineFilters
        ? runFilter('dedup_conversation', finalCandidates, effectiveContext, enabledFilters)
            .passedCandidates
        : finalCandidates;

      return deduped.map((candidate) => ({
        ...candidate,
        newScore: candidate.finalScore || 0,
      }));
    };

    const sorted = scorePool(weights);
    const baselineSorted = scorePool(baselineWeights);
    const baselineIndexById = new Map<string, number>();
    const baselineScoreById = new Map<string, number>();
    baselineSorted.forEach((candidate, index) => {
      baselineIndexById.set(candidate.id, index);
      baselineScoreById.set(candidate.id, candidate.newScore);
    });

    const enriched: RankedCandidate[] = sorted.map((candidate, newRank) => {
      const prevIndex = baselineIndexById.get(candidate.id);
      const prevScore = baselineScoreById.get(candidate.id);
      return {
        ...candidate,
        rankChange: prevIndex !== undefined ? prevIndex - newRank : 0,
        scoreChange: prevScore !== undefined ? candidate.newScore - prevScore : 0,
      };
    });

    return { rankedCandidates: enriched, filteredCount: removedCount };
  }, [
    candidates,
    baseContext,
    weights,
    baselineWeights,
    disabledFilterIds,
    applyPipelineFilters,
    topicRequestPreview,
  ]);

  const topCandidates = rankedCandidates.slice(0, 15);

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{t('weightLab.liveRanking')}</CardTitle>
            <p className="field-note">
              {isZh
                ? `前 ${topCandidates.length} 条 · 分数与排名变化相对当前基准（已过滤 ${filteredCount} 条）`
                : `Top ${topCandidates.length} · deltas vs active baseline (${filteredCount} filtered)`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border)]">
          <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--raised)] px-3 py-2">
            <label
              htmlFor="switch-apply-filters"
              className="text-xs font-medium text-[var(--text)] cursor-pointer"
            >
              {applyPipelineFilters
                ? isZh
                  ? '应用过滤流水线'
                  : 'Apply pipeline filters'
                : isZh
                  ? '包含已过滤帖子'
                  : 'Include filtered posts'}
            </label>
            <Switch
              id="switch-apply-filters"
              checked={applyPipelineFilters}
              onCheckedChange={onToggleApplyPipelineFilters}
              aria-label={isZh ? '应用过滤流水线' : 'Apply pipeline filters'}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--raised)] px-3 py-2">
            <label
              htmlFor="switch-topic-preview"
              className="text-xs font-medium text-[var(--text)] cursor-pointer"
            >
              {isZh ? '话题请求预览' : 'Topic request preview'}
            </label>
            <Switch
              id="switch-topic-preview"
              checked={topicRequestPreview}
              onCheckedChange={onToggleTopicRequestPreview}
              aria-label={isZh ? '话题请求预览' : 'Topic request preview'}
            />
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="post-list">
          {topCandidates.map((candidate, index) => {
            const authorLabel =
              isZh && candidate.authorNameZh ? candidate.authorNameZh : candidate.authorName;
            const contentPreview =
              isZh && candidate.contentZh ? candidate.contentZh : candidate.content;
            const topTwoHeads = (candidate.topHeads ?? []).slice(0, 2);

            return (
              <div key={candidate.id} className="live-rank-row" data-testid="live-rank-row">
                <span className="text-xs text-[var(--muted)] tabular-nums pt-0.5">
                  {index + 1}.
                </span>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="live-rank-name">{authorLabel}</span>
                    <Badge variant={candidate.inNetwork ? 'positive' : 'default'}>
                      {candidate.inNetwork
                        ? t('simulator.inNetwork')
                        : t('simulator.outOfNetwork')}
                    </Badge>
                    {candidate.isCustom && (
                      <Badge variant="default" className="badge-accent">
                        {isZh ? '自定义' : 'Custom'}
                      </Badge>
                    )}
                    {candidate.hasVideo && (
                      <Badge variant="secondary">{t('analyzer.video')}</Badge>
                    )}
                    {candidate.hasImage && !candidate.hasVideo && (
                      <Badge variant="secondary">{t('analyzer.image')}</Badge>
                    )}
                    {!applyPipelineFilters &&
                      (candidate.filtered || candidate.visibilityAction === 'drop') && (
                        <Badge variant="negative">{t('simulator.filtered')}</Badge>
                      )}
                  </div>

                  <p className="live-rank-preview line-clamp-2">{contentPreview}</p>

                  {topTwoHeads.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {topTwoHeads.map((head) => {
                        const label = contributionLabel(head.head);
                        return (
                          <span
                            key={head.head}
                            className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--raised)] text-[var(--muted)] tabular-nums"
                          >
                            {isZh ? label.nameZh : label.name}{' '}
                            {head.contribution >= 0 ? '+' : ''}
                            {head.contribution.toFixed(3)}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="shrink-0 text-right space-y-0.5">
                  <div className="live-rank-score tabular-nums font-medium">
                    {candidate.newScore.toFixed(3)}
                  </div>
                  {Math.abs(candidate.scoreChange) > 0.001 && (
                    <div
                      className="live-rank-delta tabular-nums"
                      style={{
                        color:
                          candidate.scoreChange > 0
                            ? 'var(--positive)'
                            : 'var(--negative)',
                      }}
                    >
                      {candidate.scoreChange > 0 ? '+' : ''}
                      {candidate.scoreChange.toFixed(3)}
                    </div>
                  )}
                  {candidate.rankChange !== 0 && (
                    <div
                      className="live-rank-move text-xs tabular-nums"
                      style={{
                        color:
                          candidate.rankChange > 0
                            ? 'var(--positive)'
                            : 'var(--negative)',
                      }}
                    >
                      {candidate.rankChange > 0 ? '↑' : '↓'} {Math.abs(candidate.rankChange)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
