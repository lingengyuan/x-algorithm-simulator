import type { AnalysisResult } from '@/core/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/useI18n';
import { contributionLabel, getHeatLevel } from '@/utils/scoring';

interface HeatGaugeProps {
  score: number;
  weightedScore?: number;
  weightedBreakdown?: AnalysisResult['weightedBreakdown'];
}

export function HeatGauge({ score, weightedScore, weightedBreakdown }: HeatGaugeProps) {
  const { t, isZh } = useTranslation();
  const level = getHeatLevel(score);
  const resolvedWeighted = weightedScore ?? weightedBreakdown?.score;
  const topHeads = weightedBreakdown?.topHeads ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('analyzer.heatScore')}</CardTitle>
          <Badge variant={score >= 60 ? 'positive' : score >= 40 ? 'default' : 'secondary'}>
            {isZh ? level.labelZh : level.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="summary-index">
          <strong>
            {Math.round(score)}
            <span className="text-sm text-[var(--muted)]"> / 100</span>
          </strong>
          <div>
            <p>
              {isZh
                ? '由当前激活权重与本地测试输出共同推导，不代表真实曝光。'
                : 'Derived from active weights and local fixture outputs. This does not predict reach.'}
            </p>
            <div className="score-track" aria-hidden="true">
              <div className="score-fill" style={{ width: `${Math.min(Math.max(score, 0), 100)}%` }} />
            </div>
          </div>
        </div>

        {resolvedWeighted !== undefined && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--raised)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-[var(--muted)]">
                {t('simulator.weightedScore')}
              </span>
              <span className="text-base font-semibold tabular-nums text-[var(--accent)]" data-testid="analyzer-weighted-score">
                {resolvedWeighted.toFixed(3)}
              </span>
            </div>

            {weightedBreakdown && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted)] tabular-nums">
                <span>
                  {isZh ? '正向贡献' : 'Positive'}:{' '}
                  <strong className="font-medium text-[var(--positive)]">
                    +{weightedBreakdown.positive.toFixed(3)}
                  </strong>
                </span>
                <span>
                  {isZh ? '负向惩罚' : 'Negative'}:{' '}
                  <strong className="font-medium text-[var(--negative)]">
                    -{weightedBreakdown.negative.toFixed(3)}
                  </strong>
                </span>
              </div>
            )}

            {topHeads.length > 0 && (
              <div className="pt-1 border-t border-[var(--border)]">
                <div className="text-xs text-[var(--muted)] mb-1.5">
                  {isZh ? '主要贡献输出头' : 'Top active head contributions'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topHeads.map((item) => {
                    const label = contributionLabel(item.head);
                    const isNegative = item.contribution < 0;
                    return (
                      <Badge
                        key={item.head}
                        variant={isNegative ? 'negative' : 'positive'}
                        className="tabular-nums"
                      >
                        {isZh ? label.nameZh : label.name}:{' '}
                        {item.contribution >= 0 ? '+' : ''}
                        {item.contribution.toFixed(3)} ({Math.round(item.share * 100)}%)
                      </Badge>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
