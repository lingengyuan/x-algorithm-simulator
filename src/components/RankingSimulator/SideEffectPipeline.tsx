import type { PipelineStep, SideEffectResult } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';

interface SideEffectPipelineProps {
  steps: PipelineStep[];
  currentStepIndex: number;
  onStepClick?: (index: number) => void;
}

export function SideEffectPipeline({
  steps,
  currentStepIndex,
  onStepClick,
}: SideEffectPipelineProps) {
  const { isZh } = useTranslation();
  const effects = steps.filter((step) => step.type === 'side_effect');
  if (!effects.length) return null;

  const hasActiveEffect = effects.some((step) => steps.indexOf(step) === currentStepIndex);

  return (
    <details className="side-effects pipeline-section" open={hasActiveEffect || undefined}>
      <summary>
        {isZh ? '外部副作用检查点' : 'External side-effect checkpoints'} · {effects.length}
      </summary>
      <p className="field-note">
        {isZh
          ? '本地仅记录检查点，不执行外部写入。'
          : 'Local execution records checkpoints without external writes.'}
      </p>
      <div className="mt-2 space-y-2">
        {effects.map((step) => {
          const index = steps.indexOf(step);
          const active = index === currentStepIndex;
          const actions = (step.details as SideEffectResult | undefined)?.actions ?? [];
          return (
            <div key={step.id}>
              <button
                type="button"
                className="pipeline-step"
                aria-pressed={active}
                data-step-id={step.id}
                onClick={() => onStepClick?.(index)}
              >
                <span className="pipeline-step-main">
                  <span className="pipeline-step-name">{isZh ? step.nameZh : step.name}</span>
                  <span className="pipeline-step-metric">
                    {actions.length} {isZh ? '项' : 'hooks'}
                  </span>
                </span>
              </button>
              <ul>
                {actions.map((action) => (
                  <li key={action.name}>{action.name}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </details>
  );
}
