import type { TweetCandidate } from '@/core/types';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/hooks/useI18n';
import { formatRelativeTime } from '@/utils/snowflake';
import { contributionLabel } from '@/utils/scoring';
import {
  Ban,
  Heart,
  Image,
  Search,
  ShieldAlert,
  ThumbsDown,
  UserCheck,
  UserPlus,
  Video,
  VolumeX,
} from 'lucide-react';

export interface TweetCardActions {
  isLiked: boolean;
  isNotInterested: boolean;
  isFollowed: boolean;
  isMuted: boolean;
  isBlocked: boolean;
  onToggleLike: () => void;
  onNotInterested: () => void;
  onToggleFollow: () => void;
  onToggleMute: () => void;
  onToggleBlock: () => void;
}

interface TweetCardProps {
  tweet: TweetCandidate;
  showScores?: boolean;
  showFiltered?: boolean;
  highlighted?: boolean;
  rank?: number;
  onClick?: () => void;
  onInspect?: () => void;
  actions?: TweetCardActions;
}

export function TweetCard({
  tweet,
  showScores = false,
  showFiltered = false,
  highlighted = false,
  rank,
  onClick,
  onInspect,
  actions,
}: TweetCardProps) {
  const { t, isZh } = useTranslation();
  const displayAuthor = isZh && tweet.authorNameZh ? tweet.authorNameZh : tweet.authorName;
  const displayContent = isZh && tweet.contentZh ? tweet.contentZh : tweet.content;
  const displayFilterReason = isZh && tweet.filterReasonZh ? tweet.filterReasonZh : tweet.filterReason;
  const followers = tweet.authorFollowers;
  const initials = displayAuthor.split(/\s+/).slice(0, 2).map((part) => part[0]).join('') || '?';
  const inspectHandler = onInspect ?? onClick;

  return (
    <article
      className="post-card"
      data-testid="tweet-card"
      data-tweet-id={tweet.id}
      data-selected={highlighted}
    >
      <div className="post-identity">
        <span className="author-initials" aria-hidden="true">{initials}</span>
        <div>
          <div className="post-author-line">
            {rank !== undefined && <span className="post-time">{rank}.</span>}
            <span className="post-author-name">{displayAuthor}</span>
            {tweet.isCustom && (
              <Badge className="badge-accent" data-testid="custom-tweet-badge">
                {isZh ? '自建' : 'Custom'}
              </Badge>
            )}
            <time className="post-time">{formatRelativeTime(tweet.id, isZh ? 'zh' : 'en')}</time>
          </div>
          <div className="post-metadata">
            <span>
              {followers === undefined
                ? '—'
                : Intl.NumberFormat(isZh ? 'zh-CN' : 'en', {
                    notation: 'compact',
                    maximumFractionDigits: 1,
                  }).format(followers)}{' '}
              {isZh ? '关注者' : 'followers'}
            </span>
            <span>
              {tweet.inNetwork === true
                ? t('simulator.inNetwork')
                : tweet.inNetwork === false
                  ? t('simulator.outOfNetwork')
                  : t('simulator.networkUnknown')}
            </span>
          </div>
        </div>
      </div>

      <p className="post-content">{displayContent}</p>

      {(tweet.hasImage || tweet.hasVideo) && (
        <div className="post-media">
          {tweet.hasImage && (
            <span>
              <Image size={12} aria-hidden="true" />
              {isZh ? '图片' : 'Image'}
            </span>
          )}
          {tweet.hasVideo && (
            <span>
              <Video size={12} aria-hidden="true" />
              {isZh ? '视频' : 'Video'}
            </span>
          )}
        </div>
      )}

      {tweet.visibilityAction === 'interstitial' && (
        <div data-testid="visibility-interstitial" className="feed-module">
          <Badge variant="negative">
            <ShieldAlert size={13} aria-hidden="true" />
            {isZh ? '敏感内容警示' : 'Sensitive content'}
          </Badge>
          <p>{tweet.visibilityDecidedBy || tweet.visibilityReason}</p>
        </div>
      )}

      {showScores && tweet.finalScore !== undefined && (
        <dl className="post-scores">
          {tweet.weightedScore !== undefined && (
            <>
              <dt>{t('simulator.weightedScore')}</dt>
              <dd>{tweet.weightedScore.toFixed(3)}</dd>
            </>
          )}
          {tweet.diversityAdjustedScore !== undefined && (
            <>
              <dt>{t('simulator.diversityScore')}</dt>
              <dd>{tweet.diversityAdjustedScore.toFixed(3)}</dd>
            </>
          )}
          <dt className="final-score">{t('simulator.finalScore')}</dt>
          <dd className="final-score">{tweet.finalScore.toFixed(3)}</dd>
        </dl>
      )}

      {showScores && Boolean(tweet.topHeads?.length) && (
        <details className="mt-3 text-xs" data-testid="score-contributions">
          <summary>{isZh ? '主要评分贡献' : 'Main score contributions'}</summary>
          <p className="field-note">
            {isZh
              ? '加权项贡献及其绝对值占比，不含多样性与关注外系数。'
              : 'Weighted contributions and absolute shares, before diversity and OON factors.'}
          </p>
          <dl className="post-scores">
            {tweet.topHeads!.map(({ head, contribution, share }) => {
              const label = contributionLabel(head);
              return (
                <div key={head} className="contents" data-head={head}>
                  <dt>{isZh ? label.nameZh : label.name}</dt>
                  <dd>
                    {contribution > 0 ? '+' : ''}
                    {contribution.toFixed(3)} · {(share * 100).toFixed(1)}%
                  </dd>
                </div>
              );
            })}
          </dl>
        </details>
      )}

      {showFiltered && tweet.filtered && (
        <p className="field-note" data-testid="tweet-filter-reason">
          {t('simulator.filtered')}: {displayFilterReason}
        </p>
      )}

      {(actions || inspectHandler) && (
        <div className="feed-action-bar">
          {actions && (
            <>
              <button
                type="button"
                className="feed-action-btn"
                data-tone="positive"
                data-testid="action-like"
                aria-pressed={actions.isLiked}
                onClick={actions.onToggleLike}
              >
                <Heart size={13} aria-hidden="true" />
                <span>{isZh ? '赞' : 'Like'}</span>
                <span className="visually-hidden"> {displayAuthor}</span>
              </button>
              <button
                type="button"
                className="feed-action-btn"
                data-tone="warning"
                data-testid="action-not-interested"
                aria-pressed={actions.isNotInterested}
                onClick={actions.onNotInterested}
              >
                <ThumbsDown size={13} aria-hidden="true" />
                <span>{isZh ? '不感兴趣' : 'Not interested'}</span>
                <span className="visually-hidden"> {displayAuthor}</span>
              </button>
              <button
                type="button"
                className="feed-action-btn"
                data-testid="action-follow"
                aria-pressed={actions.isFollowed}
                onClick={actions.onToggleFollow}
              >
                {actions.isFollowed ? (
                  <UserCheck size={13} aria-hidden="true" />
                ) : (
                  <UserPlus size={13} aria-hidden="true" />
                )}
                <span>
                  {actions.isFollowed
                    ? isZh ? '已关注' : 'Following'
                    : isZh ? '关注' : 'Follow'}
                </span>
                <span className="visually-hidden"> {displayAuthor}</span>
              </button>
              <button
                type="button"
                className="feed-action-btn"
                data-tone="warning"
                data-testid="action-mute"
                aria-pressed={actions.isMuted}
                onClick={actions.onToggleMute}
              >
                <VolumeX size={13} aria-hidden="true" />
                <span>{isZh ? '静音' : 'Mute'}</span>
                <span className="visually-hidden"> {displayAuthor}</span>
              </button>
              <button
                type="button"
                className="feed-action-btn"
                data-tone="negative"
                data-testid="action-block"
                aria-pressed={actions.isBlocked}
                onClick={actions.onToggleBlock}
              >
                <Ban size={13} aria-hidden="true" />
                <span>{isZh ? '屏蔽' : 'Block'}</span>
                <span className="visually-hidden"> {displayAuthor}</span>
              </button>
            </>
          )}
          {inspectHandler && (
            <button
              type="button"
              className="feed-action-btn"
              data-testid="action-inspect"
              aria-pressed={highlighted}
              onClick={inspectHandler}
            >
              <Search size={13} aria-hidden="true" />
              <span>{isZh ? '诊断' : 'Inspect'}</span>
              <span className="visually-hidden"> {displayAuthor}</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}
