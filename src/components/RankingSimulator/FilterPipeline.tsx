import type { FilterConfig, FilterResult, PipelineStep, TweetCandidate } from '@/core/types';
import { FILTERS } from '@/core/filters';
import { useTranslation } from '@/hooks/useI18n';
import { Badge } from '@/components/ui/badge';
import { Search } from 'lucide-react';

interface FilterPipelineProps {
  steps: PipelineStep[];
  currentStepIndex: number;
  disabledFilterIds?: string[];
  onStepClick?: (index: number) => void;
  onToggleFilter?: (filterId: string) => void;
  onInspectTweet?: (tweet: TweetCandidate) => void;
}

export function FilterPipeline({
  steps,
  currentStepIndex,
  disabledFilterIds = [],
  onStepClick,
  onToggleFilter,
  onInspectTweet,
}: FilterPipelineProps) {
  const { t, isZh } = useTranslation();

  const configurableIds = new Set(FILTERS.map((filter) => filter.id));
  const extraFilterSteps = steps.filter(
    (step) => step.type === 'filter' && !configurableIds.has(step.id)
  );

  const items: Array<{
    config: FilterConfig;
    configurable: boolean;
    step?: PipelineStep;
    stepIndex: number;
  }> = [
    ...FILTERS.map((config) => {
      const stepIndex = steps.findIndex((step) => step.id === config.id);
      return {
        config,
        configurable: true,
        step: stepIndex >= 0 ? steps[stepIndex] : undefined,
        stepIndex,
      };
    }),
    ...extraFilterSteps.map((step) => {
      const stepIndex = steps.indexOf(step);
      return {
        config: {
          id: step.id,
          name: step.name,
          nameZh: step.nameZh,
          description: step.description,
          descriptionZh: step.descriptionZh,
          enabled: true,
        },
        configurable: false,
        step,
        stepIndex,
      };
    }),
  ];

  const activeFilterCount = items.filter(
    ({ config }) => !disabledFilterIds.includes(config.id)
  ).length;

  return (
    <section className="pipeline-section" data-testid="filter-pipeline">
      <div className="section-heading">
        <h2>{t('simulator.filterStage')}</h2>
        <small>
          {activeFilterCount}/{items.length}
        </small>
      </div>
      <div className="pipeline-step-list">
        {items.map(({ config, configurable, step, stepIndex }) => {
          const isEnabled = !disabledFilterIds.includes(config.id);
          const details = step?.details as FilterResult | undefined;
          const dropped = details?.filteredCandidates ?? [];
          const active = stepIndex >= 0 && stepIndex === currentStepIndex;
          const displayName = isZh ? config.nameZh : config.name;
          const displayDescription = isZh ? config.descriptionZh : config.description;

          return (
            <div
              key={config.id}
              className="border-b border-[var(--border)] last:border-b-0"
              data-filter-row={config.id}
            >
              <div className="flex items-start gap-2 px-1 py-1">
                {configurable && onToggleFilter && (
                  <input
                    type="checkbox"
                    className="mt-3 h-4 w-4 shrink-0 accent-[var(--accent)]"
                    checked={isEnabled}
                    onChange={() => onToggleFilter(config.id)}
                    aria-label={isZh ? `启用 ${config.nameZh}` : `Enable ${config.name}`}
                    data-testid={`filter-toggle-${config.id}`}
                  />
                )}
                <button
                  type="button"
                  className="pipeline-step border-b-0"
                  aria-pressed={active}
                  disabled={stepIndex < 0}
                  data-step-id={step?.id ?? config.id}
                  data-input-count={step?.inputCount}
                  data-output-count={step?.outputCount}
                  data-kept-sources={
                    config.id === 'fair_share_ranking' && details
                      ? JSON.stringify(details.passedCandidates.map((candidate) => candidate.servedType))
                      : undefined
                  }
                  data-removed-sources={
                    config.id === 'fair_share_ranking' && details
                      ? JSON.stringify(details.filteredCandidates.map((candidate) => candidate.servedType))
                      : undefined
                  }
                  onClick={() => stepIndex >= 0 && onStepClick?.(stepIndex)}
                >
                  <span className="pipeline-step-main">
                    <span className="pipeline-step-name">
                      {displayName}
                      {dropped.length > 0 && (
                        <Badge variant="negative" className="ml-2">
                          -{dropped.length.toLocaleString()}
                        </Badge>
                      )}
                      {!isEnabled && (
                        <Badge variant="secondary" className="ml-2">
                          {isZh ? '已关闭' : 'Off'}
                        </Badge>
                      )}
                    </span>
                    <span className="pipeline-step-metric">
                      {step
                        ? `${step.inputCount.toLocaleString()} → ${step.outputCount.toLocaleString()}`
                        : isZh ? '未运行' : 'Skipped'}
                    </span>
                  </span>
                  {active && <p className="pipeline-step-description">{displayDescription}</p>}
                </button>
              </div>

              {active && dropped.length > 0 && (
                <div className="px-3 pb-3" data-testid={`filtered-list-${config.id}`}>
                  <details open>
                    <summary className="cursor-pointer text-xs font-medium text-[var(--accent)] mb-2">
                      {isZh
                        ? `查看被此过滤器移除的 ${dropped.length.toLocaleString()} 条帖子`
                        : `View ${dropped.length.toLocaleString()} posts dropped by this filter`}
                    </summary>
                    <ul className="filtered-list m-0 p-0 list-none">
                      {dropped.slice(0, 20).map((candidate, idx) => {
                        const author =
                          isZh && candidate.authorNameZh ? candidate.authorNameZh : candidate.authorName;
                        const content =
                          isZh && candidate.contentZh ? candidate.contentZh : candidate.content;
                        const reason =
                          isZh && candidate.filterReasonZh
                            ? candidate.filterReasonZh
                            : candidate.filterReason;
                        return (
                          <li
                            key={`${candidate.id}:${idx}`}
                            className="rounded border border-[var(--border)] bg-[var(--raised)] p-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="m-0 font-semibold text-[var(--text)]">{author}</p>
                                <p className="mt-1 mb-1 text-[var(--text)] line-clamp-2">{content}</p>
                                <p className="m-0 text-[var(--negative)]">
                                  {reason || displayDescription}
                                </p>
                              </div>
                              {onInspectTweet && (
                                <button
                                  type="button"
                                  className="feed-action-btn shrink-0"
                                  onClick={() => onInspectTweet(candidate)}
                                >
                                  <Search size={12} aria-hidden="true" />
                                  <span>{isZh ? '诊断' : 'Inspect'}</span>
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {dropped.length > 20 && (
                      <p className="field-note">
                        {isZh
                          ? `仅展示前 20 条，共 ${dropped.length.toLocaleString()} 条被过滤帖子。`
                          : `Showing first 20 of ${dropped.length.toLocaleString()} filtered posts.`}
                      </p>
                    )}
                  </details>
                </div>
              )}
            </div>
          );
        })}
        {!items.length && (
          <p className="pipeline-empty">
            {isZh ? '过滤决策会随流程逐步出现。' : 'Filter decisions appear as the pipeline advances.'}
          </p>
        )}
      </div>
    </section>
  );
}
