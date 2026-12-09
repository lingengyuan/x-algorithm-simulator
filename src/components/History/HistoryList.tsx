import { useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AnalysisHistory, AnalysisResult, TweetInput } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { clearHistory, deleteHistoryItem, getHistory } from '@/utils/storage';
import { SCORE_LABELS, getHeatLevel } from '@/utils/scoring';
import {
  BarChart3,
  FileText,
  Flame,
  GitCompare,
  Play,
  SquarePen,
  Trash2,
} from 'lucide-react';

function getSingleScoreMetric(result: AnalysisResult): number {
  return result.weightedScore ?? result.heatScore;
}

export function HistoryList() {
  const { t, isZh } = useTranslation();
  const navigate = useNavigate();
  const { setDraftInput, injectCustomTweet } = useSimulator();
  const [histories, setHistories] = useState<AnalysisHistory[]>(() => getHistory());

  const clearDialogRef = useRef<HTMLDialogElement | null>(null);
  const clearDialogTitleId = useId();
  const clearDialogDescId = useId();

  const handleOpenClearDialog = () => {
    clearDialogRef.current?.showModal();
  };

  const handleClearDialogClose = () => {
    const dialog = clearDialogRef.current;
    if (!dialog) return;
    if (dialog.returnValue === 'confirm') {
      clearHistory();
      setHistories([]);
    }
    dialog.returnValue = '';
  };

  const handleDelete = (id: string) => {
    deleteHistoryItem(id);
    setHistories((prev) => prev.filter((h) => h.id !== id));
  };

  const handleOpenInPostLab = (input: TweetInput) => {
    setDraftInput({ ...input });
    navigate('/analyzer');
  };

  const handleRunInSimulator = (input: TweetInput) => {
    injectCustomTweet({ ...input });
    navigate('/');
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString(isZh ? 'zh-CN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getTypeIcon = (type: AnalysisHistory['type']) => {
    switch (type) {
      case 'single':
        return <FileText className="w-4 h-4" aria-hidden="true" />;
      case 'compare':
        return <GitCompare className="w-4 h-4" aria-hidden="true" />;
      case 'ranking':
        return <BarChart3 className="w-4 h-4" aria-hidden="true" />;
    }
  };

  const getTypeLabel = (type: AnalysisHistory['type']) => {
    switch (type) {
      case 'single':
        return t('history.single');
      case 'compare':
        return t('history.compare');
      case 'ranking':
        return t('history.ranking');
    }
  };

  const getPreviewContent = (history: AnalysisHistory): string => {
    if (Array.isArray(history.input)) {
      return history.input.map((i) => i.content).join(' | ');
    }
    return (history.input as TweetInput).content;
  };

  const recordCountLabel = isZh
    ? `${histories.length} 条记录`
    : histories.length === 1
      ? '1 record'
      : `${histories.length} records`;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="page-heading">
        <div>
          <h1 className="mt-1 text-2xl font-bold flex items-center gap-2 text-[var(--text)]">
            {t('history.title')}
          </h1>
          <p className="text-[var(--muted)] text-sm mt-1">{recordCountLabel}</p>
        </div>

        {histories.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={handleOpenClearDialog}
            className="gap-2 text-[var(--negative)]"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            {t('history.clearAll')}
          </Button>
        )}
      </div>

      <dialog
        ref={clearDialogRef}
        aria-labelledby={clearDialogTitleId}
        aria-describedby={clearDialogDescId}
        onClose={handleClearDialogClose}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)] shadow-xl backdrop:bg-slate-900/40"
      >
        <h1 id={clearDialogTitleId} className="text-lg font-semibold m-0">
          {isZh ? '清除全部历史记录？' : 'Clear all analysis history?'}
        </h1>
        <p id={clearDialogDescId} className="mt-2 text-sm text-[var(--muted)]">
          {isZh
            ? `此操作将删除本地保存的 ${histories.length} 条记录且无法撤销。`
            : `This will permanently delete all ${histories.length} locally saved history ${
                histories.length === 1 ? 'record' : 'records'
              }.`}
        </p>
        <form method="dialog" className="mt-5 flex justify-end gap-2">
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="button button-outline"
          >
            {isZh ? '取消' : 'Cancel'}
          </button>
          <button
            type="submit"
            value="confirm"
            className="button button-destructive"
          >
            {t('history.clearAll')}
          </button>
        </form>
      </dialog>

      {/* History List */}
      {histories.length === 0 ? (
        <div className="analyzer-empty">
          <h2>{t('history.noHistory')}</h2>
          <p>
            {isZh
              ? '在发帖测试中保存一次分析后，本浏览器会保留记录以便回溯和投入模拟器试跑。'
              : 'Save an analysis in Post Lab to revisit scores and inject drafts into the simulator.'}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Link to="/analyzer" className="button button-primary">
              {isZh ? '前往发帖测试' : 'Open Post Lab'}
            </Link>
            <Link to="/" className="button button-outline">
              {t('common.rankingSimulator')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {histories.map((history) => {
            const isSingle = history.type === 'single' && !Array.isArray(history.input) && !Array.isArray(history.result);
            const isCompare = history.type === 'compare' && Array.isArray(history.input) && Array.isArray(history.result);

            const singleInput = isSingle ? (history.input as TweetInput) : null;
            const singleResult = isSingle ? (history.result as AnalysisResult) : null;
            const heatScore = singleResult?.heatScore;
            const heatLevel = heatScore !== undefined ? getHeatLevel(heatScore) : null;

            const compareInputs = isCompare ? (history.input as TweetInput[]) : [];
            const compareResults = isCompare ? (history.result as AnalysisResult[]) : [];
            let compareWinnerIndex = -1;
            if (isCompare && compareResults.length > 0) {
              compareWinnerIndex = compareResults.reduce(
                (bestIdx, curr, idx) =>
                  getSingleScoreMetric(curr) > getSingleScoreMetric(compareResults[bestIdx])
                    ? idx
                    : bestIdx,
                0
              );
            }

            return (
              <Card key={history.id}>
                <CardContent className="py-4 space-y-3">
                  <div className="flex items-start gap-4">
                    <div className="mt-1 shrink-0 text-[var(--muted)]">
                      {getTypeIcon(history.type)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="default">{getTypeLabel(history.type)}</Badge>
                        {isCompare && (
                          <Badge variant="secondary">
                            {isZh
                              ? `${compareInputs.length} 条对比 · 胜出 ${String.fromCharCode(65 + compareWinnerIndex)}`
                              : `${compareInputs.length} posts · Winner ${String.fromCharCode(65 + compareWinnerIndex)}`}
                          </Badge>
                        )}
                        {singleInput && singleInput.hasMedia !== 'none' && (
                          <Badge variant="secondary">
                            {singleInput.hasMedia === 'video'
                              ? t('analyzer.video')
                              : t('analyzer.image')}
                          </Badge>
                        )}
                        <span className="text-xs text-[var(--muted)]">
                          {formatDate(history.timestamp)}
                        </span>
                      </div>

                      <p className="text-sm text-[var(--text)] line-clamp-2">
                        {getPreviewContent(history)}
                      </p>
                    </div>

                    {heatScore !== undefined && heatLevel && (
                      <div className="shrink-0 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                          <span
                            className="text-lg font-bold tabular-nums"
                            style={{ color: 'var(--accent)' }}
                          >
                            {Math.round(heatScore)}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--accent)]">
                          {isZh ? heatLevel.labelZh : heatLevel.label}
                        </div>
                        {singleResult?.weightedScore !== undefined && (
                          <div className="text-xs text-[var(--muted)] tabular-nums">
                            {t('simulator.weightedScore')}: {singleResult.weightedScore.toFixed(3)}
                          </div>
                        )}
                      </div>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(history.id)}
                      aria-label={isZh ? '删除记录' : 'Delete analysis'}
                      className="shrink-0"
                    >
                      <Trash2
                        className="w-4 h-4 text-[var(--muted)] hover:text-[var(--negative)]"
                        aria-hidden="true"
                      />
                    </Button>
                  </div>

                  {singleInput && singleResult && (
                    <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="history-open-post-lab"
                          onClick={() => handleOpenInPostLab(singleInput)}
                          className="gap-1.5"
                        >
                          <SquarePen className="w-3.5 h-3.5" aria-hidden="true" />
                          {isZh ? '加载到发帖测试' : 'Open in Post Lab'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleRunInSimulator(singleInput)}
                          className="gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          {isZh ? '投入模拟器' : 'Run in Simulator'}
                        </Button>
                      </div>

                      <details className="text-xs text-[var(--muted)]">
                        <summary className="cursor-pointer font-medium text-[var(--text)]">
                          {isZh ? '查看预测概率与诊断摘要' : 'Inspect predictions & diagnostics'}
                        </summary>
                        <div className="mt-2.5 space-y-2.5 rounded-lg border border-[var(--border)] bg-[var(--raised)] p-3">
                          <div className="flex flex-wrap gap-2 tabular-nums">
                            {(
                              [
                                'favoriteScore',
                                'replyScore',
                                'retweetScore',
                                'dwellScore',
                                'notInterestedScore',
                                'reportScore',
                              ] as const
                            ).map((key) => (
                              <Badge
                                key={key}
                                variant={
                                  SCORE_LABELS[key].type === 'negative'
                                    ? 'negative'
                                    : 'default'
                                }
                              >
                                {isZh ? SCORE_LABELS[key].nameZh : SCORE_LABELS[key].name}:{' '}
                                {((singleResult.phoenixScores[key] ?? 0) * 100).toFixed(1)}%
                              </Badge>
                            ))}
                          </div>

                          {singleResult.suggestions.length > 0 && (
                            <ul className="list-disc pl-4 space-y-1 text-[var(--text)]">
                              {singleResult.suggestions.map((sug, idx) => (
                                <li key={idx}>{isZh ? sug.messageZh : sug.message}</li>
                              ))}
                            </ul>
                          )}

                          {singleResult.filterRisks.length > 0 && (
                            <div className="space-y-1">
                              {singleResult.filterRisks.map((risk, idx) => (
                                <div key={idx} className="text-[var(--warning)] font-medium">
                                  {risk.filterName}: {isZh ? risk.reasonZh : risk.reason}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </details>
                    </div>
                  )}

                  {isCompare && compareResults.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border)]">
                      <details className="text-xs text-[var(--muted)]">
                        <summary className="cursor-pointer font-medium text-[var(--text)]">
                          {isZh ? '展开对比得分详情' : 'Expand comparison table'}
                        </summary>
                        <div className="mt-2.5 comparison-table-well">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-[var(--border)]">
                                <th scope="col" className="text-left py-1.5 pr-3">
                                  {isZh ? '推文' : 'Post'}
                                </th>
                                <th scope="col" className="text-right py-1.5 px-2">
                                  {t('simulator.weightedScore')}
                                </th>
                                <th scope="col" className="text-right py-1.5 px-2">
                                  {t('analyzer.heatScore')}
                                </th>
                                <th scope="col" className="text-right py-1.5 pl-2">
                                  {isZh ? '点赞 / 回复' : 'Like / Reply'}
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {compareInputs.map((inputItem, idx) => {
                                const res = compareResults[idx];
                                const letter = String.fromCharCode(65 + idx);
                                return (
                                  <tr key={idx} className="border-b border-[var(--border)]">
                                    <th scope="row" className="text-left py-1.5 pr-3 font-normal text-[var(--text)]">
                                      <span className="font-semibold mr-1.5">{letter}.</span>
                                      <span className="line-clamp-1">{inputItem.content}</span>
                                    </th>
                                    <td className="text-right py-1.5 px-2 tabular-nums">
                                      {res?.weightedScore !== undefined
                                        ? res.weightedScore.toFixed(3)
                                        : '—'}
                                    </td>
                                    <td className="text-right py-1.5 px-2 tabular-nums">
                                      {res ? Math.round(res.heatScore) : '—'}
                                    </td>
                                    <td className="text-right py-1.5 pl-2 tabular-nums">
                                      {res
                                        ? `${Math.round(res.phoenixScores.favoriteScore * 100)}% / ${Math.round(
                                            res.phoenixScores.replyScore * 100
                                          )}%`
                                        : '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    </div>
                  )}

                  {history.type === 'ranking' && (
                    <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[var(--muted)]">
                        {isZh
                          ? '已保存的排序模拟快照'
                          : 'Saved ranking simulation snapshot'}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate('/')}
                        className="gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        {isZh ? '打开排序模拟器' : 'Open For You Simulator'}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
