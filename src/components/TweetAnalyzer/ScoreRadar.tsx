import type { PhoenixScores, WeightConfig } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScoreBar } from '@/components/shared/ScoreBar';
import { CONTINUOUS_OUTPUT_LABELS, SCORE_LABELS } from '@/utils/scoring';
import { VALUE_MODEL_FIXED_WEIGHTS } from '@/data/upstreamSnapshot';

interface ScoreRadarProps {
  scores: PhoenixScores;
  weights?: WeightConfig;
}

type ScoreKey = keyof typeof SCORE_LABELS;
type ContinuousKey = keyof typeof CONTINUOUS_OUTPUT_LABELS;

const SCORE_WEIGHT_MAP: Record<ScoreKey, keyof WeightConfig> = {
  favoriteScore: 'favoriteWeight',
  replyScore: 'replyWeight',
  retweetScore: 'retweetWeight',
  photoExpandScore: 'photoExpandWeight',
  videoOpenScore: 'videoOpenWeight',
  clickScore: 'clickWeight',
  openLinkScore: 'openLinkWeight',
  profileClickScore: 'profileClickWeight',
  vqvScore: 'vqvWeight',
  shareScore: 'shareWeight',
  shareViaDmScore: 'shareViaDmWeight',
  shareViaCopyLinkScore: 'shareViaCopyLinkWeight',
  dwellScore: 'dwellWeight',
  quoteScore: 'quoteWeight',
  quotedClickScore: 'quotedClickWeight',
  quotedVqvScore: 'quotedVqvWeight',
  followAuthorScore: 'followAuthorWeight',
  postUnexploredScore: 'postUnexploredWeight',
  postVideoScore: 'postVideoWeight',
  grokAnalyzeScore: 'grokAnalyzeWeight',
  completionScore: 'completionWeight',
  notInterestedScore: 'notInterestedWeight',
  blockAuthorScore: 'blockAuthorWeight',
  muteAuthorScore: 'muteAuthorWeight',
  reportScore: 'reportWeight',
  notDwelledScore: 'notDwelledWeight',
};

function formatActiveWeightBadge(weight: number): string {
  if (weight === 0) return '0.0';
  const rounded = Number(weight.toFixed(4));
  return `×${rounded}`;
}

function getContinuousWeight(key: ContinuousKey, weights?: WeightConfig): number | undefined {
  if (!weights) return undefined;
  switch (key) {
    case 'dwellTime':
      return weights.dwellTimeWeight;
    case 'clickDwellTime':
      return weights.clickDwellTimeWeight;
    case 'homeVideoContinuationSecs':
      return VALUE_MODEL_FIXED_WEIGHTS.videoContinuation;
    case 'homeProfileVisitSecs':
      return VALUE_MODEL_FIXED_WEIGHTS.profileVisitSecs;
    case 'homeFutureTime5mSecs':
      return VALUE_MODEL_FIXED_WEIGHTS.futureTime5m;
  }
}

export function ScoreRadar({ scores, weights }: ScoreRadarProps) {
  const { t, isZh } = useTranslation();
  const keys = Object.keys(SCORE_LABELS) as ScoreKey[];
  const continuous = Object.keys(CONTINUOUS_OUTPUT_LABELS) as ContinuousKey[];

  return (
    <div className="output-groups output-distribution">
      <div className="output-probabilities">
        {(['positive', 'negative'] as const).map((type) => (
          <Card key={type} className={`probability-panel probability-${type}`}>
            <CardHeader>
              <CardTitle>
                {t(type === 'positive' ? 'analyzer.positiveSignals' : 'analyzer.negativeSignals')}
              </CardTitle>
              <p className="field-note">
                {isZh
                  ? '预测概率 · 0–100%（标注当前激活权重，0.0 表示当前未加权）'
                  : 'Predicted probability · 0–100% (shows active weights; 0.0 = inactive)'}
              </p>
            </CardHeader>
            <CardContent className={type === 'positive' ? 'probability-list' : undefined}>
              {keys
                .filter((key) => SCORE_LABELS[key].type === type)
                .map((key) => {
                  const weightKey = SCORE_WEIGHT_MAP[key];
                  const activeWeight = weights ? (weights[weightKey] as number) : undefined;
                  const isActive = activeWeight !== undefined && activeWeight !== 0;

                  return (
                    <div
                      key={key}
                      className={activeWeight === 0 ? 'opacity-65' : undefined}
                    >
                      {activeWeight !== undefined && (
                        <div className="flex items-center justify-end -mb-1 pt-1">
                          <Badge
                            variant={
                              !isActive
                                ? 'secondary'
                                : activeWeight < 0
                                  ? 'negative'
                                  : 'default'
                            }
                            className="text-[11px] leading-tight py-0 px-1.5 tabular-nums"
                          >
                            {isActive
                              ? formatActiveWeightBadge(activeWeight)
                              : isZh
                                ? '0.0 未加权'
                                : '0.0 inactive'}
                          </Badge>
                        </div>
                      )}
                      <ScoreBar
                        label={isZh ? SCORE_LABELS[key].nameZh : SCORE_LABELS[key].name}
                        value={scores[key] ?? 0}
                        type={type}
                      />
                    </div>
                  );
                })}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="continuous-panel" data-testid="continuous-phoenix-outputs">
        <CardHeader>
          <CardTitle>{isZh ? '连续输出' : 'Continuous outputs'}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="continuous-grid">
            {continuous.map((key) => {
              const label = CONTINUOUS_OUTPUT_LABELS[key];
              const activeWeight = getContinuousWeight(key, weights);
              const isActive = activeWeight !== undefined && activeWeight !== 0;

              return (
                <div key={key} className={activeWeight === 0 ? 'opacity-70' : undefined}>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="continuous-label">
                      {isZh ? label.nameZh : label.name}
                    </span>
                    {activeWeight !== undefined && (
                      <Badge
                        variant={isActive ? 'default' : 'secondary'}
                        className="text-[11px] leading-tight py-0 px-1.5 tabular-nums"
                      >
                        {isActive ? formatActiveWeightBadge(activeWeight) : '0.0'}
                      </Badge>
                    )}
                  </div>
                  <div className="continuous-value">
                    {scores[key] === undefined
                      ? '—'
                      : `${scores[key].toFixed(3)} ${isZh ? '秒' : label.unit}`}
                  </div>
                </div>
              );
            })}
          </div>
          {continuous.some((key) => scores[key] === undefined) && (
            <p className="field-note">
              — {isZh ? '未启用 / 未返回' : 'Disabled / not returned'}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
