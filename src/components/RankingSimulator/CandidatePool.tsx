import { useMemo, useState } from 'react';
import type { TweetCandidate } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TweetCard } from '@/components/shared/TweetCard';

type PoolView = 'passed' | 'filtered' | 'all';

interface CandidatePoolProps {
  candidates: TweetCandidate[];
  filteredCandidates?: TweetCandidate[];
  selectedId?: string;
  onSelect?: (tweet: TweetCandidate) => void;
}

export function CandidatePool({
  candidates,
  filteredCandidates = [],
  selectedId,
  onSelect,
}: CandidatePoolProps) {
  const { t, isZh } = useTranslation();
  const [view, setView] = useState<PoolView>('passed');

  const passedCandidates = useMemo(() => {
    const seen = new Set<string>();
    const unique: TweetCandidate[] = [];
    for (const candidate of candidates) {
      if (candidate.filtered || seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      unique.push(candidate);
    }
    return unique;
  }, [candidates]);

  const inNetwork = useMemo(
    () => passedCandidates.filter((candidate) => candidate.inNetwork === true).length,
    [passedCandidates]
  );
  const outNetwork = useMemo(
    () => passedCandidates.filter((candidate) => candidate.inNetwork === false).length,
    [passedCandidates]
  );

  const displayedCandidates = useMemo(() => {
    if (view === 'passed') return passedCandidates;
    if (view === 'filtered') return filteredCandidates;
    return [...passedCandidates, ...filteredCandidates];
  }, [view, passedCandidates, filteredCandidates]);

  const tabs: Array<{ id: PoolView; label: string; count: number }> = [
    { id: 'passed', label: isZh ? '通过' : 'Passed', count: passedCandidates.length },
    { id: 'filtered', label: t('simulator.filtered'), count: filteredCandidates.length },
    { id: 'all', label: isZh ? '全部' : 'All', count: passedCandidates.length + filteredCandidates.length },
  ];

  return (
    <Card data-testid="candidate-pool">
      <CardHeader>
        <CardTitle>
          {t('simulator.candidatePool')}{' '}
          <span className="text-sm font-normal text-slate-600">
            {displayedCandidates.length.toLocaleString()}
          </span>
        </CardTitle>
        <div className="pool-stats">
          <span>
            {isZh ? '通过' : 'Passed'} <strong>{passedCandidates.length.toLocaleString()}</strong>
          </span>
          <span>
            {t('simulator.filtered')} <strong>{filteredCandidates.length.toLocaleString()}</strong>
          </span>
          <span>
            {t('simulator.inNetwork')} <strong>{inNetwork.toLocaleString()}</strong>
          </span>
          <span>
            {t('simulator.outOfNetwork')} <strong>{outNetwork.toLocaleString()}</strong>
          </span>
        </div>
        <div className="segmented-tabs mt-2" role="group" aria-label={isZh ? '筛选候选池视图' : 'Filter candidate pool view'}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="segmented-tab text-xs"
              data-state={view === tab.id ? 'active' : 'inactive'}
              aria-pressed={view === tab.id}
              data-testid={`pool-filter-${tab.id}`}
              onClick={() => setView(tab.id)}
            >
              {tab.label} ({tab.count.toLocaleString()})
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <div className="post-list">
          {displayedCandidates.slice(0, 48).map((candidate, index) => (
            <TweetCard
              key={`${candidate.filtered ? 'f' : 'p'}:${candidate.sourceType ?? 'raw'}:${candidate.id}:${index}`}
              tweet={candidate}
              highlighted={candidate.id === selectedId}
              showFiltered={view !== 'passed'}
              onInspect={() => onSelect?.(candidate)}
            />
          ))}
          {!displayedCandidates.length && (
            <p className="pipeline-empty">
              {view === 'filtered'
                ? isZh ? '当前阶段尚无被过滤的帖子。' : 'No posts have been filtered at this stage yet.'
                : isZh ? '当前阶段没有候选帖子。' : 'No candidates remain at this stage.'}
            </p>
          )}
        </div>
        {displayedCandidates.length > 48 && (
          <p className="field-note">
            {isZh
              ? `预览前 48 条，共 ${displayedCandidates.length.toLocaleString()} 条。导出的流程数据包含完整候选池。`
              : `Previewing 48 of ${displayedCandidates.length.toLocaleString()} posts. The exported trace contains the full pool.`}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
