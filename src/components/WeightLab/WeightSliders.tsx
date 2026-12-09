import { useState } from 'react';
import type { WeightConfig } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { DEFAULT_WEIGHTS, formatWeight, WEIGHT_METADATA } from '@/data/defaultWeights';
import { cn } from '@/utils/cn';
import { Globe, ThumbsDown, ThumbsUp, Users } from 'lucide-react';

interface WeightSlidersProps {
  weights: WeightConfig;
  onChange: (weights: WeightConfig) => void;
  topicRequestPreview?: boolean;
}

interface WeightNumberInputProps {
  id: string;
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  tone?: 'positive' | 'negative' | 'neutral';
  onCommit: (next: number) => void;
}

function WeightNumberInput({
  id,
  ariaLabel,
  value,
  min,
  max,
  step,
  disabled = false,
  tone = 'neutral',
  onCommit,
}: WeightNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const formatted = formatWeight(value, step);

  const commitText = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    onCommit(clamped);
  };

  return (
    <input
      id={id}
      type="number"
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      value={draft ?? formatted}
      onFocus={() => setDraft(formatted)}
      onChange={(e) => {
        const nextText = e.target.value;
        setDraft(nextText);
        if (
          nextText.trim() !== '' &&
          nextText !== '-' &&
          !nextText.endsWith('.') &&
          Number.isFinite(Number(nextText))
        ) {
          commitText(nextText);
        }
      }}
      onBlur={() => {
        if (draft !== null && draft.trim() !== '') {
          commitText(draft);
        }
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          if (draft !== null && draft.trim() !== '') {
            commitText(draft);
          }
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      className={cn(
        'w-20 h-7 px-2 py-0.5 text-xs text-right tabular-nums rounded border border-[var(--control)] bg-[var(--surface)]',
        tone === 'negative' ? 'text-[var(--negative)]' : 'text-[var(--text)]',
        disabled && 'opacity-50 cursor-default bg-[var(--raised)]'
      )}
    />
  );
}

export function WeightSliders({
  weights,
  onChange,
  topicRequestPreview = false,
}: WeightSlidersProps) {
  const { t, isZh } = useTranslation();

  const handleWeightChange = (
    key: keyof WeightConfig,
    value: WeightConfig[keyof WeightConfig]
  ) => {
    onChange({
      ...weights,
      [key]: value,
    });
  };

  const positiveWeights = Object.entries(WEIGHT_METADATA)
    .filter(([, meta]) => meta.type === 'positive')
    .map(([key]) => key as keyof typeof WEIGHT_METADATA);

  const negativeWeights = Object.entries(WEIGHT_METADATA)
    .filter(([, meta]) => meta.type === 'negative')
    .map(([key]) => key as keyof typeof WEIGHT_METADATA);

  const renderSlider = (key: keyof typeof WEIGHT_METADATA) => {
    const meta = WEIGHT_METADATA[key];
    const value = weights[key as keyof WeightConfig] as number;
    const defaultValue = DEFAULT_WEIGHTS[key as keyof WeightConfig] as number;
    const isModified = Math.abs(value - defaultValue) >= meta.step / 2;
    const labelText = isZh ? meta.nameZh : meta.name;

    return (
      <div key={key} className="space-y-2" data-weight={key}>
        <div className="flex items-center justify-between gap-2">
          <label
            id={`label-${key}`}
            htmlFor={`input-${key}`}
            className="text-sm font-medium text-[var(--text)]"
          >
            {labelText}
          </label>
          <div className="flex items-center gap-2 shrink-0">
            {isModified && (
              <Badge variant={meta.type === 'negative' ? 'negative' : 'positive'} className="text-xs tabular-nums">
                {value > defaultValue ? '+' : ''}
                {formatWeight(value - defaultValue, meta.step)}
              </Badge>
            )}
            <WeightNumberInput
              id={`input-${key}`}
              ariaLabel={isZh ? `${labelText} 数值` : `${labelText} value`}
              value={value}
              min={meta.min}
              max={meta.max}
              step={meta.step}
              tone={meta.type}
              onCommit={(next) => handleWeightChange(key as keyof WeightConfig, next)}
            />
          </div>
        </div>
        <Slider
          aria-labelledby={`label-${key}`}
          value={[value]}
          onValueChange={([v]) => handleWeightChange(key as keyof WeightConfig, v)}
          min={meta.min}
          max={meta.max}
          step={meta.step}
          className={cn(
            '[&_[data-radix-slider-range]]:transition-colors',
            meta.type === 'positive'
              ? '[&_[data-radix-slider-range]]:bg-[var(--positive)] [&_[data-radix-slider-thumb]]:border-[var(--positive)]'
              : '[&_[data-radix-slider-range]]:bg-[var(--negative)] [&_[data-radix-slider-thumb]]:border-[var(--negative)]'
          )}
        />
        <p className="weight-help">
          {isZh ? meta.descriptionZh : meta.description}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <ThumbsUp className="w-5 h-5" style={{ color: 'var(--positive)' }} aria-hidden="true" />
            {t('weightLab.positiveWeights')}
            <Badge variant="positive">{positiveWeights.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {positiveWeights.map(renderSlider)}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <ThumbsDown className="w-5 h-5" style={{ color: 'var(--negative)' }} aria-hidden="true" />
            {t('weightLab.negativeWeights')}
            <Badge variant="negative">{negativeWeights.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {negativeWeights.map(renderSlider)}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-5 h-5 text-[var(--muted)]" aria-hidden="true" />
            {t('weightLab.diversityParams')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2" data-weight="authorDiversityDecay">
            <div className="flex items-center justify-between gap-2">
              <label
                id="label-authorDiversityDecay"
                htmlFor="input-authorDiversityDecay"
                className="text-sm font-medium text-[var(--text)]"
              >
                {t('weightLab.authorDiversityDecay')}
              </label>
              <WeightNumberInput
                id="input-authorDiversityDecay"
                ariaLabel={
                  isZh
                    ? `${t('weightLab.authorDiversityDecay')} 数值`
                    : `${t('weightLab.authorDiversityDecay')} value`
                }
                value={weights.authorDiversityDecay}
                min={0.1}
                max={1}
                step={0.05}
                onCommit={(v) => handleWeightChange('authorDiversityDecay', v)}
              />
            </div>
            <Slider
              aria-label={t('weightLab.authorDiversityDecay')}
              aria-labelledby="label-authorDiversityDecay"
              value={[weights.authorDiversityDecay]}
              onValueChange={([v]) => handleWeightChange('authorDiversityDecay', v)}
              min={0.1}
              max={1}
              step={0.05}
            />
          </div>

          <div className="space-y-2" data-weight="authorDiversityFloor">
            <div className="flex items-center justify-between gap-2">
              <label
                id="label-authorDiversityFloor"
                htmlFor="input-authorDiversityFloor"
                className="text-sm font-medium text-[var(--text)]"
              >
                {t('weightLab.authorDiversityFloor')}
              </label>
              <WeightNumberInput
                id="input-authorDiversityFloor"
                ariaLabel={
                  isZh
                    ? `${t('weightLab.authorDiversityFloor')} 数值`
                    : `${t('weightLab.authorDiversityFloor')} value`
                }
                value={weights.authorDiversityFloor}
                min={0}
                max={0.5}
                step={0.05}
                onCommit={(v) => handleWeightChange('authorDiversityFloor', v)}
              />
            </div>
            <Slider
              aria-label={t('weightLab.authorDiversityFloor')}
              aria-labelledby="label-authorDiversityFloor"
              value={[weights.authorDiversityFloor]}
              onValueChange={([v]) => handleWeightChange('authorDiversityFloor', v)}
              min={0}
              max={0.5}
              step={0.05}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="w-5 h-5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            {t('weightLab.oonParams')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2" data-weight="oonWeightFactor">
            <div className="flex items-center justify-between gap-2">
              <label
                id="label-oonWeightFactor"
                htmlFor="input-oonWeightFactor"
                className="text-sm font-medium text-[var(--text)]"
              >
                {t('weightLab.oonWeightFactor')}
              </label>
              <WeightNumberInput
                id="input-oonWeightFactor"
                ariaLabel={
                  isZh
                    ? `${t('weightLab.oonWeightFactor')} 数值`
                    : `${t('weightLab.oonWeightFactor')} value`
                }
                value={weights.oonWeightFactor}
                min={0.1}
                max={1}
                step={0.05}
                onCommit={(v) => handleWeightChange('oonWeightFactor', v)}
              />
            </div>
            <Slider
              aria-label={t('weightLab.oonWeightFactor')}
              aria-labelledby="label-oonWeightFactor"
              value={[weights.oonWeightFactor]}
              onValueChange={([v]) => handleWeightChange('oonWeightFactor', v)}
              min={0.1}
              max={1}
              step={0.05}
            />
            <p className="weight-help">
              {isZh
                ? '关注外内容的权重乘数（1 = 与关注内相同）'
                : 'Multiplier for out-of-network content (1 = same as in-network)'}
            </p>
          </div>

          <div className="space-y-2" data-weight="topicOonWeightFactor">
            <div className="flex items-center justify-between gap-2">
              <label
                id="label-topic-oon"
                htmlFor="input-topic-oon"
                className="text-sm font-medium text-[var(--text)]"
              >
                {isZh ? '话题请求关注外权重' : 'Topic OON Factor'}
              </label>
              <WeightNumberInput
                id="input-topic-oon"
                ariaLabel={
                  isZh ? '话题请求关注外权重数值' : 'Topic OON Factor value'
                }
                value={weights.topicOonWeightFactor}
                min={0.1}
                max={1.2}
                step={0.05}
                disabled={!topicRequestPreview}
                onCommit={(v) => handleWeightChange('topicOonWeightFactor', v)}
              />
            </div>
            <Slider
              aria-label={isZh ? '话题请求关注外权重' : 'Topic OON Factor'}
              aria-labelledby="label-topic-oon"
              aria-describedby="topic-oon-help"
              disabled={!topicRequestPreview}
              value={[weights.topicOonWeightFactor]}
              onValueChange={([v]) => handleWeightChange('topicOonWeightFactor', v)}
              min={0.1}
              max={1.2}
              step={0.05}
            />
            <p id="topic-oon-help" className="weight-help">
              {topicRequestPreview
                ? isZh
                  ? '已开启话题请求预览：此乘数正在参与关注外候选排序。'
                  : 'Topic request preview is active: this multiplier applies to out-of-network candidates.'
                : isZh
                  ? '仅适用于话题请求。当前为普通推荐预览，此参数不参与排序。'
                  : 'Only applies to topic requests. This standard feed preview does not use this parameter.'}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--raised)] p-3">
              <div>
                <label
                  htmlFor="switch-vm-ranker"
                  className="text-sm font-medium text-[var(--text)]"
                >
                  {isZh ? 'VMRanker 服务可用' : 'VMRanker service available'}
                </label>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {isZh
                    ? '正常路径应用多样性、关注外系数和 DPP。关闭后模拟 RPC 失败，仅保留本地加权评分与冷启动。'
                    : 'The service applies diversity, OON, and DPP. Disable it to simulate RPC failure with local fusion and cold-start only.'}
                </p>
              </div>
              <Switch
                id="switch-vm-ranker"
                checked={weights.enableVMRanker}
                onCheckedChange={(checked) => handleWeightChange('enableVMRanker', checked)}
                aria-label={isZh ? 'VMRanker 服务可用' : 'VMRanker service available'}
              />
            </div>

            <div
              className={cn('space-y-2', !weights.enableVMRanker && 'opacity-50')}
              data-weight="vmRankerTheta"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  id="label-vmRankerTheta"
                  htmlFor="input-vmRankerTheta"
                  className="text-sm font-medium text-[var(--text)]"
                >
                  DPP theta
                </label>
                <WeightNumberInput
                  id="input-vmRankerTheta"
                  ariaLabel={isZh ? 'DPP theta 数值' : 'DPP theta value'}
                  value={weights.vmRankerTheta}
                  min={0}
                  max={0.99}
                  step={0.01}
                  disabled={!weights.enableVMRanker}
                  onCommit={(v) => handleWeightChange('vmRankerTheta', v)}
                />
              </div>
              <Slider
                aria-label="DPP theta"
                aria-labelledby="label-vmRankerTheta"
                value={[weights.vmRankerTheta]}
                onValueChange={([v]) => handleWeightChange('vmRankerTheta', v)}
                min={0}
                max={0.99}
                step={0.01}
                disabled={!weights.enableVMRanker}
              />
              <p className="weight-help">
                {isZh
                  ? `选择 Top ${weights.vmRankerTopK}；候选池最多 ${weights.vmRankerMaxSelectedRank}`
                  : `Select Top ${weights.vmRankerTopK} from at most ${weights.vmRankerMaxSelectedRank} candidates`}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
