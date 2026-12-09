import { useMemo } from 'react';
import type { FeedItem, TweetCandidate } from '@/core/types';
import { useSimulator } from '@/hooks/useSimulator';
import { useTranslation } from '@/hooks/useI18n';
import { createDefaultViewerProfile } from '@/data/mockTweets';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TweetCard } from '@/components/shared/TweetCard';
import { RefreshCw, RotateCcw } from 'lucide-react';

interface FinalRankingProps {
  feedItems: FeedItem[];
  selectedTweetId?: string;
  onInspectTweet?: (tweet: TweetCandidate) => void;
}

export function FinalRanking({
  feedItems,
  selectedTweetId,
  onInspectTweet,
}: FinalRankingProps) {
  const { t, isZh } = useTranslation();
  const {
    viewerProfile,
    feedRound,
    seenTweetIds,
    servedHistory,
    toggleLikeTweet,
    markNotInterested,
    toggleFollowAuthor,
    toggleMuteAuthor,
    toggleBlockAuthor,
    advanceFeedRound,
    resetFeedSession,
    resetViewerProfile,
  } = useSimulator();

  const organicPosts = useMemo(
    () =>
      feedItems
        .filter((item) => item.type === 'post' && Boolean(item.tweet))
        .map((item) => item.tweet!),
    [feedItems]
  );

  const defaultProfile = useMemo(() => createDefaultViewerProfile(), []);
  const hasViewerActions =
    viewerProfile.likedTweetIds.length > 0 ||
    viewerProfile.notInterestedTweetIds.length > 0 ||
    viewerProfile.likedAuthorIds.length > 0 ||
    viewerProfile.notInterestedAuthorIds.length > 0 ||
    viewerProfile.followedAuthorIds.join(',') !== defaultProfile.followedAuthorIds.join(',') ||
    viewerProfile.mutedUsers.join(',') !== defaultProfile.mutedUsers.join(',') ||
    viewerProfile.blockedUsers.join(',') !== defaultProfile.blockedUsers.join(',');

  const showResetSession =
    feedRound > 1 || seenTweetIds.length > 0 || servedHistory.length > 0 || hasViewerActions;

  const handleResetSession = () => {
    resetFeedSession();
    resetViewerProfile();
  };

  return (
    <Card data-testid="final-timeline">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            {t('simulator.finalRanking')}{' '}
            <span className="text-sm font-normal text-slate-600">{feedItems.length}</span>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => advanceFeedRound(organicPosts)}
              data-testid="next-refresh"
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>
                {isZh
                  ? `刷新下一刷 · 第 ${feedRound} 轮`
                  : `Next Refresh (Round ${feedRound})`}
              </span>
            </Button>
            {showResetSession && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetSession}
                data-testid="reset-session"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>{isZh ? '重置会话' : 'Reset session'}</span>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="post-list">
          {feedItems.map((item, index) => (
            <div key={item.id} className="timeline-row">
              <span className="timeline-rank">{index + 1}.</span>
              {item.type === 'post' && item.tweet ? (
                <TweetCard
                  tweet={item.tweet}
                  showScores
                  highlighted={item.tweet.id === selectedTweetId}
                  onInspect={() => onInspectTweet?.(item.tweet!)}
                  actions={{
                    isLiked: viewerProfile.likedTweetIds.includes(item.tweet.id),
                    isNotInterested: viewerProfile.notInterestedTweetIds.includes(item.tweet.id),
                    isFollowed: viewerProfile.followedAuthorIds.includes(item.tweet.authorId),
                    isMuted: viewerProfile.mutedUsers.includes(item.tweet.authorId),
                    isBlocked: viewerProfile.blockedUsers.includes(item.tweet.authorId),
                    onToggleLike: () => toggleLikeTweet(item.tweet!),
                    onNotInterested: () => markNotInterested(item.tweet!),
                    onToggleFollow: () => toggleFollowAuthor(item.tweet!.authorId),
                    onToggleMute: () => toggleMuteAuthor(item.tweet!.authorId),
                    onToggleBlock: () => toggleBlockAuthor(item.tweet!.authorId),
                  }}
                />
              ) : (
                <div className="feed-module" data-source={item.source}>
                  <Badge variant="secondary">{isZh ? item.labelZh : item.label}</Badge>
                  <h3>{isZh ? item.titleZh : item.title}</h3>
                  <p>{isZh ? item.descriptionZh : item.description}</p>
                </div>
              )}
            </div>
          ))}
          {!feedItems.length && (
            <p className="pipeline-empty">
              {isZh ? '当前请求没有返回信息流内容。' : 'This request returned no feed content.'}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
