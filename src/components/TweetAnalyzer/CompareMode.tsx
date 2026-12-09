import { useId, useState } from 'react';
import type { AnalysisResult, TweetInput } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  CONTINUOUS_OUTPUT_LABELS,
  SCORE_LABELS,
  analyzeTweetWithWeights,
} from '@/utils/scoring';
import { generateId, saveHistory } from '@/utils/storage';
import { buildTweetDiagnostics } from './Suggestions';
import {
  FileX,
  Flame,
  GitCompare,
  Image,
  Plus,
  Video,
  X,
} from 'lucide-react';

interface CompareModeProps {
  onClose?: () => void;
}

interface CompareItem {
  id: string;
  input: TweetInput;
  result?: AnalysisResult;
}

const COLORS = ['#283b43', '#1b6c80', '#596369', '#475e66'];

const DEFAULT_COMPARE_INPUT = (): TweetInput => ({
  content: '',
  hasMedia: 'none',
  authorType: 'normal',
  followerCount: 10_000,
});

export function CompareMode({ onClose }: CompareModeProps) {
  const { t, isZh } = useTranslation();
  const { weights, viewerProfile } = useSimulator();
  const baseId = useId();

  const [items, setItems] = useState<CompareItem[]>([
    { id: '1', input: DEFAULT_COMPARE_INPUT() },
    { id: '2', input: DEFAULT_COMPARE_INPUT() },
  ]);
  const [savedFlag, setSavedFlag] = useState(false);

  const addItem = () => {
    if (items.length >= 4) return;
    setSavedFlag(false);
    setItems((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        input: DEFAULT_COMPARE_INPUT(),
      },
    ]);
  };

  const removeItem = (id: string) => {
    if (items.length <= 2) return;
    setSavedFlag(false);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateItemInput = (id: string, patch: Partial<TweetInput>) => {
    setSavedFlag(false);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextInput = { ...item.input, ...patch };
        if (nextInput.hasMedia !== 'video') {
          nextInput.videoDurationMs = undefined;
        } else if (nextInput.videoDurationMs === undefined) {
          nextInput.videoDurationMs = 30_000;
        }
        if (!nextInput.content.trim()) {
          return { ...item, input: nextInput, result: undefined };
        }
        const analyzed = analyzeTweetWithWeights(
          nextInput,
          weights,
          viewerProfile.viewerFollowerCount
        );
        const diagnostics = buildTweetDiagnostics(
          nextInput,
          analyzed.phoenixScores,
          weights,
          viewerProfile
        );
        return {
          ...item,
          input: nextInput,
          result: item.result
            ? {
                phoenixScores: analyzed.phoenixScores,
                heatScore: analyzed.heatScore,
                weightedScore: analyzed.weightedScore,
                weightedBreakdown: analyzed.weightedBreakdown,
                suggestions: diagnostics.suggestions,
                filterRisks: diagnostics.filterRisks,
              }
            : undefined,
        };
      })
    );
  };

  const analyzeAll = () => {
    const validInputs: TweetInput[] = [];
    const validResults: AnalysisResult[] = [];

    const analyzed = items.map((item) => {
      if (!item.input.content.trim()) return { ...item, result: undefined };

      const trimmedInput: TweetInput = {
        ...item.input,
        content: item.input.content.trim(),
      };
      const scored = analyzeTweetWithWeights(
        trimmedInput,
        weights,
        viewerProfile.viewerFollowerCount
      );
      const diagnostics = buildTweetDiagnostics(
        trimmedInput,
        scored.phoenixScores,
        weights,
        viewerProfile
      );
      const fullResult: AnalysisResult = {
        phoenixScores: scored.phoenixScores,
        heatScore: scored.heatScore,
        weightedScore: scored.weightedScore,
        weightedBreakdown: scored.weightedBreakdown,
        suggestions: diagnostics.suggestions,
        filterRisks: diagnostics.filterRisks,
      };

      validInputs.push(trimmedInput);
      validResults.push(fullResult);

      return {
        ...item,
        result: fullResult,
      };
    });

    setItems(analyzed);

    if (validInputs.length >= 2) {
      saveHistory({
        id: generateId(),
        timestamp: Date.now(),
        type: 'compare',
        input: validInputs,
        result: validResults,
        weights: { ...weights },
      });
      setSavedFlag(true);
    }
  };

  const hasResults = items.some((item) => item.result);
  const validItems = items
    .map((item, originalIndex) => ({ item, originalIndex }))
    .filter(({ item }) => item.result !== undefined);

  const scoreKeys = Object.keys(SCORE_LABELS) as (keyof typeof SCORE_LABELS)[];
  const positiveKeys = scoreKeys.filter((key) => SCORE_LABELS[key].type === 'positive');
  const negativeKeys = scoreKeys.filter((key) => SCORE_LABELS[key].type === 'negative');
  const continuousKeys = Object.keys(
    CONTINUOUS_OUTPUT_LABELS
  ) as Array<keyof typeof CONTINUOUS_OUTPUT_LABELS>;

  const secondsUnit = isZh ? '秒' : 's';

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <GitCompare className="w-5 h-5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            {t('analyzer.compareMode')}
            <Badge variant="default">{items.length}</Badge>
          </CardTitle>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label={t('common.close')}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Input Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item, index) => {
            const letter = String.fromCharCode(65 + index);
            const postLabel = isZh ? `推文 ${letter}` : `Post ${letter}`;
            const textareaId = `${baseId}-text-${item.id}`;
            const authorId = `${baseId}-author-${item.id}`;
            const followersId = `${baseId}-followers-${item.id}`;
            const durationId = `${baseId}-duration-${item.id}`;
            const durationSecs = item.input.videoDurationMs
              ? Math.round(item.input.videoDurationMs / 1000)
              : 30;

            return (
              <div
                key={item.id}
                className="relative p-4 rounded-lg border-2 space-y-3"
                style={{ borderColor: COLORS[index] }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: COLORS[index] }}
                      aria-hidden="true"
                    >
                      {letter}
                    </div>
                    <label htmlFor={textareaId} className="text-sm font-medium text-[var(--text)]">
                      {postLabel}
                    </label>
                  </div>
                  {items.length > 2 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeItem(item.id)}
                      aria-label={
                        isZh ? `移除对比${postLabel}` : `Remove comparison ${postLabel}`
                      }
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>

                <div>
                  <Textarea
                    id={textareaId}
                    aria-label={
                      isZh ? `${postLabel} 正文内容` : `${postLabel} content`
                    }
                    placeholder={t('analyzer.inputPlaceholder')}
                    value={item.input.content}
                    onChange={(e) => updateItemInput(item.id, { content: e.target.value })}
                    className="min-h-[96px] resize-y"
                    maxLength={280}
                  />
                  <div className="flex justify-end text-xs text-[var(--muted)] mt-1 tabular-nums">
                    {item.input.content.length}/280
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                  <div className="media-options">
                    {(
                      [
                        { key: 'none', label: t('analyzer.noMedia'), icon: FileX },
                        { key: 'image', label: t('analyzer.image'), icon: Image },
                        { key: 'video', label: t('analyzer.video'), icon: Video },
                      ] as const
                    ).map(({ key, label, icon: Icon }) => (
                      <Button
                        key={key}
                        type="button"
                        variant={item.input.hasMedia === key ? 'default' : 'outline'}
                        size="sm"
                        aria-pressed={item.input.hasMedia === key}
                        aria-label={`${postLabel} ${label}`}
                        onClick={() => updateItemInput(item.id, { hasMedia: key })}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        {label}
                      </Button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor={authorId}
                        className="block text-xs text-[var(--muted)] mb-1"
                      >
                        {t('analyzer.authorType')}
                      </label>
                      <Select
                        value={item.input.authorType}
                        onValueChange={(next) =>
                          updateItemInput(item.id, {
                            authorType: next as TweetInput['authorType'],
                          })
                        }
                      >
                        <SelectTrigger
                          id={authorId}
                          aria-label={`${postLabel} ${t('analyzer.authorType')}`}
                          className="min-h-[34px] text-xs"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="normal">{t('analyzer.normalUser')}</SelectItem>
                          <SelectItem value="verified">{t('analyzer.verifiedUser')}</SelectItem>
                          <SelectItem value="influencer">{t('analyzer.influencer')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <label
                        htmlFor={followersId}
                        className="block text-xs text-[var(--muted)] mb-1"
                      >
                        {t('analyzer.followerCount')}
                      </label>
                      <Input
                        id={followersId}
                        type="number"
                        min={0}
                        max={50_000_000}
                        step={500}
                        aria-label={`${postLabel} ${t('analyzer.followerCount')}`}
                        value={item.input.followerCount}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            updateItemInput(item.id, { followerCount: Math.round(parsed) });
                          }
                        }}
                        className="min-h-[34px] text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  {item.input.hasMedia === 'video' && (
                    <div>
                      <label
                        htmlFor={durationId}
                        className="block text-xs text-[var(--muted)] mb-1"
                      >
                        {t('analyzer.videoDuration')}
                      </label>
                      <Input
                        id={durationId}
                        type="number"
                        min={5}
                        max={300}
                        step={5}
                        aria-label={`${postLabel} ${t('analyzer.videoDuration')}`}
                        value={durationSecs}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed) && parsed >= 1) {
                            updateItemInput(item.id, {
                              videoDurationMs: Math.min(300, Math.max(1, parsed)) * 1000,
                            });
                          }
                        }}
                        className="min-h-[34px] text-xs tabular-nums"
                      />
                    </div>
                  )}
                </div>

                {item.result && (
                  <div className="pt-3 border-t border-[var(--border)] space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span>{t('simulator.weightedScore')}</span>
                      <span className="font-semibold text-sm tabular-nums text-[var(--accent)]">
                        {(item.result.weightedScore ?? 0).toFixed(3)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                        <span className="text-sm text-[var(--muted)]">
                          {t('analyzer.heatScore')}
                        </span>
                      </div>
                      <span className="font-bold text-lg tabular-nums">
                        {Math.round(item.result.heatScore)}
                      </span>
                    </div>
                    <Progress value={item.result.heatScore} max={100} className="h-2" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Button */}
        {items.length < 4 && (
          <Button
            type="button"
            variant="outline"
            onClick={addItem}
            className="w-full border-dashed"
          >
            <Plus className="w-4 h-4 mr-2" aria-hidden="true" />
            {t('analyzer.addTweet')}
          </Button>
        )}

        {/* Analyze Button */}
        <div className="space-y-2">
          <Button
            type="button"
            onClick={analyzeAll}
            className="w-full"
            disabled={!items.some((item) => item.input.content.trim())}
          >
            <GitCompare className="w-4 h-4 mr-2" aria-hidden="true" />
            {t('analyzer.analyzeButton')}
          </Button>
          {savedFlag && (
            <p role="status" className="text-xs text-center text-[var(--positive)]">
              {isZh ? '已将本次对比分析保存至历史记录。' : 'Comparison saved to History.'}
            </p>
          )}
        </div>

        {hasResults && validItems.length >= 2 && (
          <div className="mt-6 pt-6 border-t border-[var(--border)]">
            <h3 className="text-sm font-semibold mb-4">
              {isZh ? '对比分析' : 'Comparison Analysis'}
            </h3>
            <div className="comparison-table-well">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <th scope="col" className="text-left py-2 pr-4">
                      {isZh ? '指标' : 'Metric'}
                    </th>
                    {validItems.map(({ item, originalIndex }) => (
                      <th
                        key={item.id}
                        scope="col"
                        className="text-right py-2 px-2"
                        style={{ color: COLORS[originalIndex] }}
                      >
                        {String.fromCharCode(65 + originalIndex)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[var(--border)]">
                    <th scope="row" className="text-left py-2 pr-4 font-semibold">
                      {t('simulator.weightedScore')}
                    </th>
                    {validItems.map(({ item, originalIndex }) => (
                      <td
                        key={item.id}
                        className="text-right py-2 px-2 font-semibold tabular-nums"
                        style={{ color: COLORS[originalIndex] }}
                      >
                        {item.result?.weightedScore !== undefined
                          ? item.result.weightedScore.toFixed(3)
                          : '-'}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-[var(--border)]">
                    <th scope="row" className="text-left py-2 pr-4 font-medium">
                      {t('analyzer.heatScore')}
                    </th>
                    {validItems.map(({ item, originalIndex }) => (
                      <td
                        key={item.id}
                        className="text-right py-2 px-2 font-medium tabular-nums"
                        style={{ color: COLORS[originalIndex] }}
                      >
                        {item.result ? `${Math.round(item.result.heatScore)} / 100` : '-'}
                      </td>
                    ))}
                  </tr>

                  <tr className="border-b border-[var(--border)] bg-[var(--raised)]">
                    <th
                      scope="colgroup"
                      colSpan={validItems.length + 1}
                      className="text-left py-1.5 px-2 text-xs font-semibold text-[var(--positive)]"
                    >
                      {t('analyzer.positiveSignals')}
                    </th>
                  </tr>
                  {positiveKeys.map((key) => (
                    <tr key={key} className="border-b border-[var(--border)]">
                      <th scope="row" className="text-left py-2 pr-4 font-normal text-[var(--muted)]">
                        {isZh ? SCORE_LABELS[key].nameZh : SCORE_LABELS[key].name}
                      </th>
                      {validItems.map(({ item }) => (
                        <td key={item.id} className="text-right py-2 px-2 tabular-nums">
                          {item.result
                            ? `${((item.result.phoenixScores[key] ?? 0) * 100).toFixed(1)}%`
                            : '-'}
                        </td>
                      ))}
                    </tr>
                  ))}

                  <tr className="border-b border-[var(--border)] bg-[var(--raised)]">
                    <th
                      scope="colgroup"
                      colSpan={validItems.length + 1}
                      className="text-left py-1.5 px-2 text-xs font-semibold text-[var(--negative)]"
                    >
                      {t('analyzer.negativeSignals')}
                    </th>
                  </tr>
                  {negativeKeys.map((key) => (
                    <tr key={key} className="border-b border-[var(--border)]">
                      <th scope="row" className="text-left py-2 pr-4 font-normal text-[var(--muted)]">
                        {isZh ? SCORE_LABELS[key].nameZh : SCORE_LABELS[key].name}
                      </th>
                      {validItems.map(({ item }) => (
                        <td
                          key={item.id}
                          className="text-right py-2 px-2 tabular-nums text-[var(--negative)]"
                        >
                          {item.result
                            ? `${((item.result.phoenixScores[key] ?? 0) * 100).toFixed(2)}%`
                            : '-'}
                        </td>
                      ))}
                    </tr>
                  ))}

                  <tr className="border-b border-[var(--border)] bg-[var(--raised)]">
                    <th
                      scope="colgroup"
                      colSpan={validItems.length + 1}
                      className="text-left py-1.5 px-2 text-xs font-semibold text-[var(--accent)]"
                    >
                      {isZh ? '连续输出' : 'Continuous outputs'}
                    </th>
                  </tr>
                  {continuousKeys.map((key) => (
                    <tr key={key} className="border-b border-[var(--border)]">
                      <th scope="row" className="text-left py-2 pr-4 font-normal text-[var(--muted)]">
                        {isZh
                          ? CONTINUOUS_OUTPUT_LABELS[key].nameZh
                          : CONTINUOUS_OUTPUT_LABELS[key].name}
                      </th>
                      {validItems.map(({ item }) => (
                        <td key={item.id} className="text-right py-2 px-2 tabular-nums">
                          {item.result && item.result.phoenixScores[key] !== undefined
                            ? `${item.result.phoenixScores[key].toFixed(3)} ${secondsUnit}`
                            : '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
