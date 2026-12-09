import { useId, useState, type FormEvent } from 'react';
import type { FeedItem, TweetCandidate, TweetInput } from '@/core/types';
import { useSimulator } from '@/hooks/useSimulator';
import { useTranslation } from '@/hooks/useI18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Trash2, Search } from 'lucide-react';

interface QuickComposeBarProps {
  id: string;
  allCandidates: TweetCandidate[];
  finalFeedItems: FeedItem[];
  scenarioSupported: boolean;
  onInspectTweet?: (tweet: TweetCandidate) => void;
}

export function QuickComposeBar({
  id,
  allCandidates,
  finalFeedItems,
  scenarioSupported,
  onInspectTweet,
}: QuickComposeBarProps) {
  const { t, isZh } = useTranslation();
  const { customTweets, injectCustomTweet, removeCustomTweet, clearCustomTweets } = useSimulator();

  const [content, setContent] = useState('');
  const [hasMedia, setHasMedia] = useState<TweetInput['hasMedia']>('none');
  const [authorType, setAuthorType] = useState<TweetInput['authorType']>('normal');

  const contentId = useId();
  const mediaId = useId();
  const authorTypeId = useId();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    const followerCount =
      authorType === 'influencer' ? 250_000 : authorType === 'verified' ? 25_000 : 1_500;
    injectCustomTweet({
      content: trimmed,
      hasMedia,
      videoDurationMs: hasMedia === 'video' ? 45_000 : undefined,
      authorType,
      followerCount,
    });
    setContent('');
  };

  const getCustomTweetStatus = (customTweet: TweetCandidate) => {
    const feedIndex = finalFeedItems.findIndex(
      (item) => item.type === 'post' && item.tweet?.id === customTweet.id
    );
    if (feedIndex >= 0) {
      return {
        variant: 'positive' as const,
        label: isZh ? `已进入信息流 #${feedIndex + 1}` : `Ranked #${feedIndex + 1} in Feed`,
        resolvedTweet: finalFeedItems[feedIndex].tweet!,
      };
    }

    const tracked = allCandidates.find((candidate) => candidate.id === customTweet.id);
    if (tracked?.filtered) {
      const reason = isZh && tracked.filterReasonZh ? tracked.filterReasonZh : tracked.filterReason;
      return {
        variant: 'negative' as const,
        label: isZh
          ? `被 ${tracked.filteredBy} 过滤${reason ? `：${reason}` : ''}`
          : `Dropped by ${tracked.filteredBy}${reason ? `: ${reason}` : ''}`,
        resolvedTweet: tracked,
      };
    }

    return {
      variant: 'secondary' as const,
      label: scenarioSupported
        ? isZh ? '未进入当前场景召回池' : 'Not retrieved by active sources'
        : isZh ? '当前固定夹具场景不注入自建帖' : 'Not injected in fixed fixture scenario',
      resolvedTweet: tracked ?? customTweet,
    };
  };

  return (
    <section
      id={id}
      className="inspector-panel mb-5"
      aria-label={isZh ? '快速发帖测试' : 'Quick compose test post'}
      data-testid="quick-compose-bar"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="panel-title">{isZh ? '快速发帖注入候选池' : 'Quick Compose & Inject'}</h2>
          <p className="field-note mt-0.5">
            {isZh
              ? '写一条测试帖子投入当前候选池，立即查看最终排名或触发了哪个过滤器（如含 "crypto"、视频等）。'
              : 'Write a test post and inject it into the candidate pool to see where it ranks or which filter drops it.'}
          </p>
        </div>
        {customTweets.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={clearCustomTweets}>
            {isZh ? '清空自建帖' : 'Clear custom'}
          </Button>
        )}
      </div>

      <form className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:items-end" onSubmit={handleSubmit}>
        <div>
          <label htmlFor={contentId} className="block text-xs font-medium text-[var(--muted)] mb-1">
            {isZh ? '帖子内容' : 'Post content'}
          </label>
          <Input
            id={contentId}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={t('analyzer.inputPlaceholder')}
            data-testid="quick-compose-input"
          />
        </div>

        <div>
          <label htmlFor={mediaId} className="block text-xs font-medium text-[var(--muted)] mb-1">
            {t('analyzer.mediaType')}
          </label>
          <select
            id={mediaId}
            className="form-input"
            value={hasMedia}
            onChange={(event) => setHasMedia(event.target.value as TweetInput['hasMedia'])}
            data-testid="quick-compose-media"
          >
            <option value="none">{t('analyzer.noMedia')}</option>
            <option value="image">{t('analyzer.image')}</option>
            <option value="video">{t('analyzer.video')}</option>
          </select>
        </div>

        <div>
          <label htmlFor={authorTypeId} className="block text-xs font-medium text-[var(--muted)] mb-1">
            {t('analyzer.authorType')}
          </label>
          <select
            id={authorTypeId}
            className="form-input"
            value={authorType}
            onChange={(event) => setAuthorType(event.target.value as TweetInput['authorType'])}
            data-testid="quick-compose-author"
          >
            <option value="normal">{t('analyzer.normalUser')}</option>
            <option value="verified">{t('analyzer.verifiedUser')}</option>
            <option value="influencer">{t('analyzer.influencer')}</option>
          </select>
        </div>

        <Button
          type="submit"
          disabled={!content.trim()}
          data-testid="inject-tweet-btn"
        >
          <Send size={14} aria-hidden="true" />
          <span>{isZh ? '投入候选池' : 'Inject into Feed'}</span>
        </Button>
      </form>

      {customTweets.length > 0 && (
        <ul className="space-y-2 m-0 p-0 list-none" data-testid="custom-tweets-list">
          {customTweets.map((tweet) => {
            const status = getCustomTweetStatus(tweet);
            return (
              <li
                key={tweet.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="m-0 font-medium text-[var(--text)] break-words">{tweet.content}</p>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  {onInspectTweet && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onInspectTweet(status.resolvedTweet)}
                    >
                      <Search size={12} aria-hidden="true" />
                      <span>{isZh ? '诊断' : 'Inspect'}</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeCustomTweet(tweet.id)}
                    aria-label={isZh ? '移除自建帖子' : 'Remove custom post'}
                    data-testid={`remove-custom-${tweet.id}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
