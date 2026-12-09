import { useId, type FormEvent } from 'react';
import type { TweetInput } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FileX, Image, Sparkles, Video } from 'lucide-react';

interface InputFormProps {
  value: TweetInput;
  onChange: (next: TweetInput) => void;
  onAnalyze: (input: TweetInput) => void;
}

export function InputForm({ value, onChange, onAnalyze }: InputFormProps) {
  const { t, isZh } = useTranslation();
  const baseId = useId();

  const contentId = `${baseId}-content`;
  const videoDurationLabelId = `${baseId}-video-duration-label`;
  const videoDurationId = `${baseId}-video-duration`;
  const authorTypeId = `${baseId}-author-type`;
  const followerLabelId = `${baseId}-follower-label`;
  const followerSliderId = `${baseId}-follower-count`;

  const videoDuration = value.videoDurationMs ? Math.round(value.videoDurationMs / 1000) : 30;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.content.trim()) return;

    onAnalyze({
      ...value,
      content: value.content.trim(),
      videoDurationMs: value.hasMedia === 'video' ? videoDuration * 1000 : undefined,
    });
  };

  const formatFollowerCount = (count: number): string => {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(0)}K`;
    return count.toString();
  };

  const mediaOptions: Array<{
    key: TweetInput['hasMedia'];
    label: string;
    icon: typeof FileX;
  }> = [
    { key: 'none', label: t('analyzer.noMedia'), icon: FileX },
    { key: 'image', label: t('analyzer.image'), icon: Image },
    { key: 'video', label: t('analyzer.video'), icon: Video },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {isZh ? '测试帖子' : 'Fixture post'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label htmlFor={contentId} className="block text-sm font-medium text-[var(--text)]">
              {isZh ? '帖子正文' : 'Post content'}
            </label>
            <Textarea
              id={contentId}
              name="content"
              placeholder={t('analyzer.inputPlaceholder')}
              value={value.content}
              onChange={(e) => onChange({ ...value, content: e.target.value })}
              className="min-h-[140px]"
              maxLength={280}
            />
            <div className="flex justify-end text-xs text-[var(--muted)] tabular-nums">
              {value.content.length}/280
            </div>
          </div>

          <fieldset className="space-y-2 border-0 p-0 m-0">
            <legend className="text-sm font-medium text-[var(--text)] mb-2">
              {t('analyzer.mediaType')}
            </legend>
            <div className="media-options">
              {mediaOptions.map(({ key, label, icon: Icon }) => (
                <Button
                  key={key}
                  type="button"
                  variant={value.hasMedia === key ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={value.hasMedia === key}
                  onClick={() =>
                    onChange({
                      ...value,
                      hasMedia: key,
                      videoDurationMs: key === 'video' ? videoDuration * 1000 : undefined,
                    })
                  }
                  className="flex-1"
                >
                  <Icon className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>

          {value.hasMedia === 'video' && (
            <div className="space-y-2">
              <div className="flex justify-between">
                <label
                  id={videoDurationLabelId}
                  htmlFor={videoDurationId}
                  className="text-sm font-medium text-[var(--text)]"
                >
                  {t('analyzer.videoDuration')}
                </label>
                <span className="text-sm text-[var(--muted)] tabular-nums">
                  {videoDuration}
                  {isZh ? ' 秒' : 's'}
                </span>
              </div>
              <Slider
                id={videoDurationId}
                aria-label={t('analyzer.videoDuration')}
                aria-labelledby={videoDurationLabelId}
                value={[videoDuration]}
                onValueChange={([secs]) =>
                  onChange({ ...value, videoDurationMs: secs * 1000 })
                }
                min={5}
                max={300}
                step={5}
              />
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor={authorTypeId} className="block text-sm font-medium text-[var(--text)]">
              {t('analyzer.authorType')}
            </label>
            <Select
              value={value.authorType}
              onValueChange={(next) =>
                onChange({ ...value, authorType: next as TweetInput['authorType'] })
              }
            >
              <SelectTrigger id={authorTypeId} aria-label={t('analyzer.authorType')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="normal">{t('analyzer.normalUser')}</SelectItem>
                <SelectItem value="verified">{t('analyzer.verifiedUser')}</SelectItem>
                <SelectItem value="influencer">{t('analyzer.influencer')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between">
              <label
                id={followerLabelId}
                htmlFor={followerSliderId}
                className="text-sm font-medium text-[var(--text)]"
              >
                {t('analyzer.followerCount')}
              </label>
              <span className="text-sm text-[var(--muted)] tabular-nums">
                {formatFollowerCount(value.followerCount)}
              </span>
            </div>
            <Slider
              id={followerSliderId}
              aria-label={t('analyzer.followerCount')}
              aria-labelledby={followerLabelId}
              value={[Math.log10(value.followerCount + 1)]}
              onValueChange={([logVal]) =>
                onChange({
                  ...value,
                  followerCount: Math.max(0, Math.round(Math.pow(10, logVal) - 1)),
                })
              }
              min={0}
              max={7}
              step={0.1}
            />
          </div>

          <Button
            type="submit"
            data-testid="analyzer-submit"
            className="w-full"
            size="lg"
            disabled={!value.content.trim()}
          >
            <Sparkles className="w-4 h-4 mr-2" aria-hidden="true" />
            {isZh ? '生成并保存分析' : 'Generate / Save Analysis'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
