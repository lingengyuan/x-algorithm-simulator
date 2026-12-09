import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { FilterContext, TweetCandidate } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { WeightSliders } from './WeightSliders';
import { LiveRanking } from './LiveRanking';
import { areWeightsEqual, DEFAULT_WEIGHTS } from '@/data/defaultWeights';
import {
  applyViewerAffinityToCandidates,
  applyViewerProfileToContext,
  generateMockTweets,
  getDefaultFilterContext,
} from '@/data/mockTweets';
import { Pin, RotateCcw, Save, Trash2 } from 'lucide-react';

export function WeightLab() {
  const { t, isZh } = useTranslation();
  const {
    weights,
    setWeights,
    resetWeights,
    baselineWeights,
    pinBaselineWeights,
    resetBaselineWeights,
    savedPresets,
    activePresetName,
    savePreset,
    loadPreset,
    deletePreset,
    viewerProfile,
    customTweets,
    disabledFilterIds,
  } = useSimulator();

  const [bootstrap] = useState(() => {
    try {
      const mockCandidates = generateMockTweets(90, 0.5);
      const baseContext = getDefaultFilterContext(mockCandidates);
      return {
        mockCandidates,
        baseContext,
        error: null as string | null,
      };
    } catch (err) {
      console.error('Failed to initialize WeightLab:', err);
      return {
        mockCandidates: [] as TweetCandidate[],
        baseContext: null as FilterContext | null,
        error: err instanceof Error ? err.message : null,
      };
    }
  });

  const [activeView, setActiveView] = useState<'weights' | 'ranking'>('weights');
  const [newPresetName, setNewPresetName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [applyPipelineFilters, setApplyPipelineFilters] = useState(true);
  const [topicRequestPreview, setTopicRequestPreview] = useState(false);

  const weightsTabRef = useRef<HTMLButtonElement | null>(null);
  const rankingTabRef = useRef<HTMLButtonElement | null>(null);

  const enrichedCandidates = useMemo(() => {
    const withAffinity = applyViewerAffinityToCandidates(
      bootstrap.mockCandidates,
      viewerProfile
    );
    return [...customTweets, ...withAffinity];
  }, [bootstrap.mockCandidates, customTweets, viewerProfile]);

  const effectiveBaseContext = useMemo(() => {
    if (!bootstrap.baseContext) return null;
    return applyViewerProfileToContext(bootstrap.baseContext, viewerProfile);
  }, [bootstrap.baseContext, viewerProfile]);

  const isBaselineCustom = useMemo(
    () => !areWeightsEqual(baselineWeights, DEFAULT_WEIGHTS),
    [baselineWeights]
  );

  const trimmedPresetName = newPresetName.trim();
  const willOverwritePreset =
    trimmedPresetName.length > 0 &&
    Object.prototype.hasOwnProperty.call(savedPresets, trimmedPresetName);

  const handleSavePreset = () => {
    if (!trimmedPresetName) return;
    savePreset(trimmedPresetName);
    setNewPresetName('');
    setShowSaveInput(false);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const order: Array<'weights' | 'ranking'> = ['weights', 'ranking'];
    const currentIdx = order.indexOf(activeView);
    let nextView: 'weights' | 'ranking' | null = null;

    if (event.key === 'ArrowRight') {
      nextView = order[(currentIdx + 1) % order.length];
    } else if (event.key === 'ArrowLeft') {
      nextView = order[(currentIdx - 1 + order.length) % order.length];
    } else if (event.key === 'Home') {
      nextView = order[0];
    } else if (event.key === 'End') {
      nextView = order[order.length - 1];
    }

    if (!nextView) return;
    event.preventDefault();
    setActiveView(nextView);
    if (nextView === 'weights') weightsTabRef.current?.focus();
    else rankingTabRef.current?.focus();
  };

  if (bootstrap.error || !effectiveBaseContext) {
    return (
      <div className="p-8 text-center" role="alert">
        <h2 className="text-xl font-bold text-[var(--negative)] mb-4">
          {isZh ? '权重实验室加载失败' : 'Failed to load Weight Lab'}
        </h2>
        <p className="mb-4 text-[var(--muted)]">
          {bootstrap.error ??
            (isZh ? '初始化模拟候选池时发生未知错误。' : 'Unknown initialization error.')}
        </p>
        <Button onClick={() => window.location.reload()}>
          {isZh ? '重新加载' : 'Reload'}
        </Button>
      </div>
    );
  }

  const presetNames = Object.keys(savedPresets);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="page-heading">
        <div>
          <h1 className="mt-1 text-2xl font-bold flex items-center gap-2 text-[var(--text)]">
            {t('weightLab.title')}
          </h1>
          <p className="text-[var(--muted)] text-sm mt-1">{t('weightLab.subtitle')}</p>
          <p className="mt-2 max-w-xl text-xs text-[var(--muted)]">
            {isZh
              ? '编辑 Home Mixer 加权参数。VMRanker 复用该加权分，再应用多样性、关注外系数和 DPP。'
              : 'Edit Home Mixer fusion weights. VMRanker reuses the weighted score, then applies diversity, OON, and DPP.'}
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {presetNames.length > 0 && (
              <Select value={activePresetName ?? ''} onValueChange={loadPreset}>
                <SelectTrigger
                  className="w-[160px]"
                  aria-label={t('weightLab.loadPreset')}
                >
                  <SelectValue placeholder={t('weightLab.loadPreset')} />
                </SelectTrigger>
                <SelectContent>
                  {presetNames.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {activePresetName && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => deletePreset(activePresetName)}
                aria-label={isZh ? '删除预设' : 'Delete preset'}
              >
                <Trash2 className="w-4 h-4 text-[var(--negative)]" aria-hidden="true" />
              </Button>
            )}

            {showSaveInput ? (
              <div className="flex items-center gap-2 flex-wrap">
                <Input
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder={t('weightLab.presetName')}
                  aria-label={t('weightLab.presetName')}
                  className="w-36"
                  onKeyDown={(e) => e.key === 'Enter' && handleSavePreset()}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSavePreset}
                  disabled={!trimmedPresetName}
                >
                  {t('common.save')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowSaveInput(false)}
                >
                  {t('common.close')}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowSaveInput(true)}
                className="gap-2"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {t('weightLab.savePreset')}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={pinBaselineWeights}
              className="gap-2"
            >
              <Pin className="w-4 h-4" aria-hidden="true" />
              {isZh ? '设为对比基准' : 'Pin current as baseline'}
            </Button>

            {isBaselineCustom && (
              <Button
                type="button"
                variant="ghost"
                onClick={resetBaselineWeights}
                className="gap-1.5"
              >
                {isZh ? '重置基准' : 'Reset baseline'}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={resetWeights}
              className="gap-2"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {t('weightLab.resetToDefault')}
            </Button>
          </div>

          {showSaveInput && willOverwritePreset && (
            <p role="status" className="text-xs text-[var(--warning)]">
              {isZh
                ? `预设“${trimmedPresetName}”已存在，保存将覆盖原有配置。`
                : `Preset "${trimmedPresetName}" already exists; saving will overwrite it.`}
            </p>
          )}
        </div>
      </div>

      <div
        className="workspace-tabs weight-view-tabs"
        role="tablist"
        aria-label={isZh ? '权重工作区视图' : 'Weight workspace view'}
        onKeyDown={handleTabKeyDown}
      >
        <button
          ref={weightsTabRef}
          id="tab-weights"
          type="button"
          role="tab"
          aria-selected={activeView === 'weights'}
          tabIndex={activeView === 'weights' ? 0 : -1}
          onClick={() => setActiveView('weights')}
        >
          {isZh ? '权重参数' : 'Weights'}
        </button>
        <button
          ref={rankingTabRef}
          id="tab-ranking"
          type="button"
          role="tab"
          aria-selected={activeView === 'ranking'}
          tabIndex={activeView === 'ranking' ? 0 : -1}
          onClick={() => setActiveView('ranking')}
        >
          {t('weightLab.liveRanking')}
        </button>
      </div>

      <div className="weight-workbench">
        <div
          className="weight-controls space-y-4"
          id="weight-controls"
          role="tabpanel"
          aria-labelledby="tab-weights"
          data-active={activeView === 'weights'}
        >
          <WeightSliders
            weights={weights}
            onChange={setWeights}
            topicRequestPreview={topicRequestPreview}
          />
        </div>

        <div
          className="weight-ranking"
          id="weight-ranking"
          role="tabpanel"
          aria-labelledby="tab-ranking"
          data-active={activeView === 'ranking'}
        >
          <LiveRanking
            candidates={enrichedCandidates}
            baseContext={effectiveBaseContext}
            weights={weights}
            baselineWeights={baselineWeights}
            disabledFilterIds={disabledFilterIds}
            applyPipelineFilters={applyPipelineFilters}
            onToggleApplyPipelineFilters={setApplyPipelineFilters}
            topicRequestPreview={topicRequestPreview}
            onToggleTopicRequestPreview={setTopicRequestPreview}
          />
        </div>
      </div>
    </div>
  );
}
