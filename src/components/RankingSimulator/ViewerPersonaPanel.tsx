import { useId, useState, type FormEvent } from 'react';
import { useSimulator } from '@/hooks/useSimulator';
import { useTranslation } from '@/hooks/useI18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { ViewerProfile } from '@/core/types';
import { RotateCcw, X } from 'lucide-react';

const KEY_CREATORS: ReadonlyArray<{ id: string; name: string; nameZh: string }> = [
  { id: '101', name: 'Tech News', nameZh: '科技前沿报' },
  { id: '102', name: 'Sarah Dev', nameZh: '莎拉工程笔记' },
  { id: '103', name: 'AI Researcher', nameZh: 'AI 研究员林博士' },
  { id: '104', name: 'Alex Chen', nameZh: '陈晨吐槽号' },
  { id: '105', name: 'Startup Founder', nameZh: '创业手记' },
  { id: '106', name: 'Crypto Analyst', nameZh: '链上观察员' },
  { id: '107', name: 'Designer Pro', nameZh: '交互设计志' },
  { id: '108', name: 'Data Scientist', nameZh: '数据科学周刊' },
  { id: '109', name: 'Meme Lab', nameZh: '梗图制造局' },
  { id: '110', name: 'Indie Builder', nameZh: '独立开发日记' },
  { id: '111', name: 'Coldstart Maker', nameZh: '冷启动极客' },
  { id: '112', name: 'Frontier Lab', nameZh: '前沿智能实验室' },
  { id: '115', name: 'DevTools Weekly', nameZh: '开发工具精选' },
];

const CREATOR_NAME_MAP = new Map(KEY_CREATORS.map((creator) => [creator.id, creator]));

interface ViewerPersonaPanelProps {
  id: string;
}

export function ViewerPersonaPanel({ id }: ViewerPersonaPanelProps) {
  const { isZh } = useTranslation();
  const {
    viewerProfile,
    updateViewerProfile,
    resetViewerProfile,
    toggleFollowAuthor,
    toggleMuteAuthor,
    toggleBlockAuthor,
    addMutedKeyword,
    removeMutedKeyword,
  } = useSimulator();

  const [keywordInput, setKeywordInput] = useState('');
  const keywordFieldId = useId();
  const followersFieldId = useId();
  const sensitiveFieldId = useId();
  const excludeVideosFieldId = useId();
  const langEnId = useId();
  const langZhId = useId();

  const handleAddKeyword = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = keywordInput.trim();
    if (!trimmed) return;
    addMutedKeyword(trimmed);
    setKeywordInput('');
  };

  const toggleLanguage = (code: 'en' | 'zh') => {
    const current = viewerProfile.understoodLanguages;
    const next = current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code];
    updateViewerProfile({ understoodLanguages: next });
  };

  const formatCreatorLabel = (authorId: string) => {
    const entry = CREATOR_NAME_MAP.get(authorId);
    if (!entry) return authorId;
    return isZh ? entry.nameZh : entry.name;
  };

  const nsfwModes: Array<{ value: ViewerProfile['viewerNsfwConsumption']; label: string; labelZh: string }> = [
    { value: 'non_consumer', label: 'Non-consumer', labelZh: '非敏感用户' },
    { value: 'some_consumer', label: 'Some', labelZh: '轻度偏好' },
    { value: 'heavy_consumer', label: 'Heavy', labelZh: '高频偏好' },
  ];

  return (
    <section
      id={id}
      className="inspector-panel mb-5"
      aria-label={isZh ? '查看者画像设置' : 'Viewer persona controls'}
      data-testid="viewer-persona-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="panel-title">{isZh ? '查看者画像与上下文' : 'Viewer Persona & Context'}</h2>
          <p className="field-note mt-0.5">
            {isZh
              ? '调整关注、静音/屏蔽、语言与敏感内容偏好，实时观察召回、过滤与排序变化。'
              : 'Adjust follows, mutes, blocks, languages, and media preferences to see retrieval, filters, and ranking adapt live.'}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={resetViewerProfile}
          data-testid="reset-persona"
        >
          <RotateCcw size={13} aria-hidden="true" />
          <span>{isZh ? '重置画像' : 'Reset persona'}</span>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {isZh ? '关注列表 (Thunder 关注内来源)' : 'Followed Authors (Thunder In-Network)'}
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {KEY_CREATORS.map((creator) => {
              const followed = viewerProfile.followedAuthorIds.includes(creator.id);
              return (
                <button
                  key={creator.id}
                  type="button"
                  className="feed-action-btn"
                  aria-pressed={followed}
                  data-testid={`persona-follow-${creator.id}`}
                  onClick={() => toggleFollowAuthor(creator.id)}
                >
                  {isZh ? creator.nameZh : creator.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 space-y-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              {isZh ? '已静音与已屏蔽作者' : 'Muted & Blocked Authors'}
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {viewerProfile.mutedUsers.map((authorId) => (
                <button
                  key={`muted-${authorId}`}
                  type="button"
                  className="feed-action-btn"
                  data-tone="warning"
                  data-active="true"
                  onClick={() => toggleMuteAuthor(authorId)}
                >
                  <span>
                    {isZh ? '静音: ' : 'Muted: '}
                    {formatCreatorLabel(authorId)}
                  </span>
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
              {viewerProfile.blockedUsers.map((authorId) => (
                <button
                  key={`blocked-${authorId}`}
                  type="button"
                  className="feed-action-btn"
                  data-tone="negative"
                  data-active="true"
                  onClick={() => toggleBlockAuthor(authorId)}
                >
                  <span>
                    {isZh ? '屏蔽: ' : 'Blocked: '}
                    {formatCreatorLabel(authorId)}
                  </span>
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
              {viewerProfile.mutedUsers.length === 0 && viewerProfile.blockedUsers.length === 0 && (
                <span className="text-xs text-[var(--muted)]">
                  {isZh ? '暂无静音或屏蔽账号' : 'No muted or blocked authors'}
                </span>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              {isZh ? '静音关键词' : 'Muted Keywords'}
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {viewerProfile.mutedKeywords.map((keyword) => (
                <button
                  key={keyword}
                  type="button"
                  className="feed-action-btn"
                  data-testid={`remove-keyword-${keyword}`}
                  aria-label={isZh ? `移除关键词 ${keyword}` : `Remove muted keyword ${keyword}`}
                  onClick={() => removeMutedKeyword(keyword)}
                >
                  <span>{keyword}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
            </div>
            <form className="mt-2 flex gap-2" onSubmit={handleAddKeyword}>
              <label htmlFor={keywordFieldId} className="visually-hidden">
                {isZh ? '添加静音关键词' : 'Add muted keyword'}
              </label>
              <Input
                id={keywordFieldId}
                value={keywordInput}
                onChange={(event) => setKeywordInput(event.target.value)}
                placeholder={isZh ? '输入静音关键词（如 ai、crypto）...' : 'Add muted keyword...'}
                data-testid="muted-keyword-input"
              />
              <Button type="submit" variant="outline" size="sm" data-testid="add-muted-keyword">
                {isZh ? '添加' : 'Add'}
              </Button>
            </form>
          </div>
        </div>
      </div>

      <div className="grid gap-4 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {isZh ? '理解语言' : 'Understood Languages'}
          </span>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            <label htmlFor={langEnId} className="inline-flex items-center gap-1.5">
              <input
                id={langEnId}
                type="checkbox"
                checked={viewerProfile.understoodLanguages.includes('en')}
                onChange={() => toggleLanguage('en')}
              />
              <span>English (en)</span>
            </label>
            <label htmlFor={langZhId} className="inline-flex items-center gap-1.5">
              <input
                id={langZhId}
                type="checkbox"
                checked={viewerProfile.understoodLanguages.includes('zh')}
                onChange={() => toggleLanguage('zh')}
              />
              <span>中文 (zh)</span>
            </label>
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {isZh ? 'NSFW 消费偏好' : 'NSFW Consumption'}
          </span>
          <div className="segmented-tabs mt-2">
            {nsfwModes.map((mode) => (
              <button
                key={mode.value}
                type="button"
                className="segmented-tab text-xs"
                data-state={viewerProfile.viewerNsfwConsumption === mode.value ? 'active' : 'inactive'}
                onClick={() => updateViewerProfile({ viewerNsfwConsumption: mode.value })}
              >
                {isZh ? mode.labelZh : mode.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor={followersFieldId} className="block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            {isZh ? '查看者粉丝数 (影响 VQV)' : 'Viewer Followers (VQV cap)'}
          </label>
          <Input
            id={followersFieldId}
            type="number"
            min={0}
            step={500}
            className="mt-2"
            value={viewerProfile.viewerFollowerCount}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              if (Number.isFinite(parsed) && parsed >= 0) {
                updateViewerProfile({ viewerFollowerCount: parsed });
              }
            }}
          />
        </div>

        <div className="flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={sensitiveFieldId} className="text-xs font-medium text-[var(--text)]">
              {isZh ? '允许敏感媒体' : 'Allow sensitive media'}
            </label>
            <Switch
              id={sensitiveFieldId}
              checked={viewerProfile.viewerAllowsSensitiveMedia}
              onCheckedChange={(checked) => updateViewerProfile({ viewerAllowsSensitiveMedia: checked })}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={excludeVideosFieldId} className="text-xs font-medium text-[var(--text)]">
              {isZh ? '排除视频帖子' : 'Exclude videos'}
            </label>
            <Switch
              id={excludeVideosFieldId}
              checked={viewerProfile.excludeVideos}
              onCheckedChange={(checked) => updateViewerProfile({ excludeVideos: checked })}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
