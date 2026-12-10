import type { TweetCandidate } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { contributionLabel } from '@/utils/scoring';
import { X } from 'lucide-react';

interface PostInspectorProps {
  tweet: TweetCandidate;
  onClose: () => void;
}

export function PostInspector({ tweet, onClose }: PostInspectorProps) {
  const { t, isZh } = useTranslation();

  const authorName = isZh && tweet.authorNameZh ? tweet.authorNameZh : tweet.authorName;
  const content = isZh && tweet.contentZh ? tweet.contentZh : tweet.content;
  const filterReason = isZh && tweet.filterReasonZh ? tweet.filterReasonZh : tweet.filterReason;
  const sources = tweet.retrievalSources?.length
    ? tweet.retrievalSources
    : tweet.sourceType
      ? [tweet.sourceType]
      : [];

  const keyProbabilities: Array<{ label: string; value: string; negative?: boolean }> = [
    { label: isZh ? '点赞 (Favorite)' : 'Favorite', value: `${(tweet.phoenixScores.favoriteScore * 100).toFixed(1)}%` },
    { label: isZh ? '回复 (Reply)' : 'Reply', value: `${(tweet.phoenixScores.replyScore * 100).toFixed(1)}%` },
    { label: isZh ? '转发 (Repost)' : 'Repost', value: `${(tweet.phoenixScores.retweetScore * 100).toFixed(1)}%` },
    { label: isZh ? '停留 (Dwell)' : 'Dwell', value: `${(tweet.phoenixScores.dwellScore * 100).toFixed(1)}%` },
    { label: isZh ? '分享 (Share)' : 'Share', value: `${(tweet.phoenixScores.shareScore * 100).toFixed(1)}%` },
    { label: isZh ? '关注作者 (Follow)' : 'Follow author', value: `${(tweet.phoenixScores.followAuthorScore * 100).toFixed(1)}%` },
    { label: isZh ? '不感兴趣' : 'Not interested', value: `${(tweet.phoenixScores.notInterestedScore * 100).toFixed(1)}%`, negative: true },
    { label: isZh ? '静音作者' : 'Mute author', value: `${(tweet.phoenixScores.muteAuthorScore * 100).toFixed(1)}%`, negative: true },
    { label: isZh ? '屏蔽作者' : 'Block author', value: `${(tweet.phoenixScores.blockAuthorScore * 100).toFixed(1)}%`, negative: true },
    { label: isZh ? '举报' : 'Report', value: `${(tweet.phoenixScores.reportScore * 100).toFixed(1)}%`, negative: true },
    { label: isZh ? '预测停留时长' : 'Dwell time', value: `${tweet.phoenixScores.dwellTime.toFixed(2)}s` },
    { label: isZh ? '点击后停留' : 'Click dwell', value: `${tweet.phoenixScores.clickDwellTime.toFixed(2)}s` },
  ];

  return (
    <aside
      className="inspector-panel mb-5"
      aria-label={isZh ? '帖子诊断检查器' : 'Post diagnostic inspector'}
      data-testid="post-inspector"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="panel-title">
              {isZh ? '帖子诊断检查器' : 'Post Diagnostic Inspector'}
            </h2>
            {tweet.isCustom && (
              <Badge className="badge-accent">{isZh ? '自建' : 'Custom'}</Badge>
            )}
            <Badge variant={tweet.filtered ? 'negative' : 'positive'}>
              {tweet.filtered
                ? isZh ? `已过滤 (${tweet.filteredBy ?? 'unknown'})` : `Filtered (${tweet.filteredBy ?? 'unknown'})`
                : isZh ? '通过过滤' : 'Passed filters'}
            </Badge>
          </div>
          <p className="field-note mt-1">
            {authorName} · ID {tweet.id} ·{' '}
            {tweet.authorFollowers !== undefined
              ? `${Intl.NumberFormat(isZh ? 'zh-CN' : 'en', { notation: 'compact' }).format(tweet.authorFollowers)} ${isZh ? '关注者' : 'followers'}`
              : '—'}{' '}
            ·{' '}
            {tweet.inNetwork === true
              ? t('simulator.inNetwork')
              : tweet.inNetwork === false
                ? t('simulator.outOfNetwork')
                : t('simulator.networkUnknown')}
            {tweet.isMutualFollowAuthor ? (isZh ? ' · 互关' : ' · Mutual follow') : ''}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          data-testid="close-inspector"
          aria-label={t('common.close')}
        >
          <X size={14} aria-hidden="true" />
          <span>{t('common.close')}</span>
        </Button>
      </div>

      <p className="post-content mt-0">{content}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {isZh ? '召回、过滤与可见性' : 'Retrieval, Filter Fate & Visibility'}
          </h3>
          <dl className="configuration-list mt-2">
            <div>
              <dt>{isZh ? '召回来源' : 'Retrieval sources'}</dt>
              <dd>{sources.length ? sources.join(', ') : '—'}</dd>
            </div>
            <div>
              <dt>{isZh ? '服务类型' : 'Served type'}</dt>
              <dd>{tweet.servedType ?? '—'}</dd>
            </div>
            <div>
              <dt>{isZh ? '过滤结果' : 'Filter fate'}</dt>
              <dd>
                {tweet.filtered
                  ? `${tweet.filteredBy ?? 'filtered'}${filterReason ? `: ${filterReason}` : ''}`
                  : isZh ? '保留进入后续阶段' : 'Passed'}
              </dd>
            </div>
            <div>
              <dt>{isZh ? '可见性判定' : 'Visibility verdict'}</dt>
              <dd>
                {tweet.visibilityAction ?? 'allow'}
                {tweet.visibilityDecidedBy ? ` (${tweet.visibilityDecidedBy})` : ''}
                {tweet.visibilityReason ? ` — ${tweet.visibilityReason}` : ''}
              </dd>
            </div>
            <div>
              <dt>{isZh ? '品牌安全' : 'Brand safety'}</dt>
              <dd>{tweet.brandSafetyVerdict ?? 'unspecified'}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {isZh ? '评分拆解与主要贡献' : 'Score Breakdown & Top Heads'}
          </h3>
          <dl className="post-scores mt-2">
            {tweet.rawWeightedScore !== undefined && (
              <>
                <dt>{isZh ? '原始加权分' : 'Raw weighted'}</dt>
                <dd>{tweet.rawWeightedScore.toFixed(3)}</dd>
              </>
            )}
            {tweet.weightedScore !== undefined && (
              <>
                <dt>{t('simulator.weightedScore')}</dt>
                <dd>{tweet.weightedScore.toFixed(3)}</dd>
              </>
            )}
            {tweet.coldStartAdjustedScore !== undefined && (
              <>
                <dt>{isZh ? '冷启动调整分' : 'Cold-start score'}</dt>
                <dd>
                  {tweet.coldStartAdjustedScore.toFixed(3)}
                  {tweet.coldStartBoosted ? (isZh ? ' (已加权)' : ' (boosted)') : ''}
                </dd>
              </>
            )}
            {tweet.diversityAdjustedScore !== undefined && (
              <>
                <dt>{t('simulator.diversityScore')}</dt>
                <dd>{tweet.diversityAdjustedScore.toFixed(3)}</dd>
              </>
            )}
            {tweet.finalScore !== undefined && (
              <>
                <dt className="final-score">{t('simulator.finalScore')}</dt>
                <dd className="final-score">
                  {tweet.finalScore.toFixed(3)}
                  {tweet.vmRankerSelected ? ' · DPP' : ''}
                  {tweet.contentDedupReason
                    ? ` · ${isZh ? '去重' : 'Dedup'} (${tweet.contentDedupReason})`
                    : ''}
                </dd>
              </>
            )}
          </dl>
          {Boolean(tweet.topHeads?.length) && (
            <dl className="post-scores mt-3 border-t border-[var(--border)] pt-2">
              {tweet.topHeads!.map(({ head, contribution, share }) => {
                const label = contributionLabel(head);
                return (
                  <div key={head} className="contents">
                    <dt>{isZh ? label.nameZh : label.name}</dt>
                    <dd>
                      {contribution > 0 ? '+' : ''}
                      {contribution.toFixed(3)} ({(share * 100).toFixed(1)}%)
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </div>
      </div>

      <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          {isZh ? 'Phoenix 关键预测信号' : 'Key Phoenix Predictions'}
        </h3>
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 md:grid-cols-4">
          {keyProbabilities.map((item) => (
            <div key={item.label} className="flex items-baseline justify-between gap-2 border-b border-[var(--border)] pb-1">
              <span className="text-[var(--muted)]">{item.label}</span>
              <span className={item.negative ? 'font-medium text-[var(--negative)]' : 'font-medium text-[var(--text)]'}>
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
