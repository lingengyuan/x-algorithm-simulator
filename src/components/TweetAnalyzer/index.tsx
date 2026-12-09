import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AnalysisResult, TweetInput } from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { Button } from '@/components/ui/button';
import { InputForm } from './InputForm';
import { ScoreRadar } from './ScoreRadar';
import { HeatGauge } from './HeatGauge';
import { Suggestions, buildTweetDiagnostics } from './Suggestions';
import { CompareMode } from './CompareMode';
import {
  CONTINUOUS_OUTPUT_LABELS,
  SCORE_LABELS,
  analyzeTweetWithWeights,
} from '@/utils/scoring';
import { generateId, saveHistory } from '@/utils/storage';
import { ArrowLeft, GitCompare, Play } from 'lucide-react';

export function TweetAnalyzer() {
  const { t, isZh } = useTranslation();
  const navigate = useNavigate();
  const {
    draftInput,
    setDraftInput,
    weights,
    isWeightsModified,
    viewerProfile,
    injectCustomTweet,
  } = useSimulator();

  const [isCompareMode, setIsCompareMode] = useState(false);
  const [lastAnalyzed, setLastAnalyzed] = useState<{
    input: TweetInput;
    result: AnalysisResult;
  } | null>(null);
  const [savedMessage, setSavedMessage] = useState(false);

  const liveComputation = useMemo(() => {
    const trimmed = draftInput.content.trim();
    if (!trimmed) return null;

    const normalizedInput: TweetInput = {
      ...draftInput,
      content: trimmed,
    };
    const scored = analyzeTweetWithWeights(
      normalizedInput,
      weights,
      viewerProfile.viewerFollowerCount
    );
    const diagnostics = buildTweetDiagnostics(
      normalizedInput,
      scored.phoenixScores,
      weights,
      viewerProfile
    );
    const result: AnalysisResult = {
      phoenixScores: scored.phoenixScores,
      heatScore: scored.heatScore,
      weightedScore: scored.weightedScore,
      weightedBreakdown: scored.weightedBreakdown,
      suggestions: diagnostics.suggestions,
      filterRisks: diagnostics.filterRisks,
    };
    return { input: normalizedInput, result };
  }, [draftInput, weights, viewerProfile]);

  const activeView = liveComputation ?? lastAnalyzed;

  const handleInputChange = (next: TweetInput) => {
    setSavedMessage(false);
    setDraftInput(next);
  };

  const handleSaveAnalysis = (input: TweetInput) => {
    const scored = analyzeTweetWithWeights(
      input,
      weights,
      viewerProfile.viewerFollowerCount
    );
    const diagnostics = buildTweetDiagnostics(
      input,
      scored.phoenixScores,
      weights,
      viewerProfile
    );
    const analysisResult: AnalysisResult = {
      phoenixScores: scored.phoenixScores,
      heatScore: scored.heatScore,
      weightedScore: scored.weightedScore,
      weightedBreakdown: scored.weightedBreakdown,
      suggestions: diagnostics.suggestions,
      filterRisks: diagnostics.filterRisks,
    };

    setLastAnalyzed({ input, result: analysisResult });

    saveHistory({
      id: generateId(),
      timestamp: Date.now(),
      type: 'single',
      input,
      result: analysisResult,
      weights: { ...weights },
    });
    setSavedMessage(true);
  };

  const handleInjectToSimulator = () => {
    const source = draftInput.content.trim() ? draftInput : activeView?.input;
    if (!source || !source.content.trim()) return;
    injectCustomTweet({
      ...source,
      content: source.content.trim(),
    });
    navigate('/');
  };

  const hasInjectSource = Boolean(
    draftInput.content.trim() || activeView?.input.content.trim()
  );

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1>{t('common.tweetAnalyzer')}</h1>
          <p>
            {isZh
              ? '生成本地测试输出，使用当前激活权重实时查看加权得分、行为概率和停留时长。'
              : 'Generate local fixture outputs and inspect live weighted scores, probabilities, and dwell times under active weights.'}
          </p>
        </div>
        <div className="page-heading-actions">
          <Button
            type="button"
            variant={isCompareMode ? 'default' : 'outline'}
            onClick={() => setIsCompareMode(!isCompareMode)}
            className="gap-2"
          >
            {isCompareMode ? (
              <>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                {t('common.back')}
              </>
            ) : (
              <>
                <GitCompare className="w-4 h-4" aria-hidden="true" />
                {t('analyzer.compareMode')}
              </>
            )}
          </Button>
        </div>
      </div>

      {isWeightsModified && (
        <div className="weight-active-banner" role="status">
          <span>
            {isZh
              ? '当前正在使用自定义算法权重（已从默认参数修改），加权得分和排序指标将同步反映该配置。'
              : 'Active custom weights differ from published defaults; weighted scores reflect your Weight Lab settings.'}
          </span>
          <div className="weight-active-banner-actions">
            <Link to="/weights" className="button button-outline button-small">
              {isZh ? '前往权重实验室' : 'Open Weight Lab'}
            </Link>
          </div>
        </div>
      )}

      {isCompareMode ? (
        <div key="compare">
          <CompareMode onClose={() => setIsCompareMode(false)} />
        </div>
      ) : (
        <div key="single" className="analyzer-workbench">
          <div className="analyzer-input space-y-3">
            <InputForm
              value={draftInput}
              onChange={handleInputChange}
              onAnalyze={handleSaveAnalysis}
            />
            <Button
              type="button"
              data-testid="inject-to-simulator"
              onClick={handleInjectToSimulator}
              disabled={!hasInjectSource}
              className="w-full"
              size="lg"
            >
              <Play className="w-4 h-4 mr-2" aria-hidden="true" />
              {isZh ? '投入排序模拟器试跑' : 'Inject into For You Simulator'}
            </Button>
            {savedMessage && (
              <p role="status" className="text-xs text-center text-[var(--positive)]">
                {isZh ? '已保存本次分析及策略诊断到历史记录。' : 'Saved full analysis and diagnostics to History.'}
              </p>
            )}
          </div>

          <div className="analyzer-results">
            {activeView ? (
              <div className="space-y-6">
                <HeatGauge
                  score={activeView.result.heatScore}
                  weightedScore={activeView.result.weightedScore}
                  weightedBreakdown={activeView.result.weightedBreakdown}
                />

                <ScoreRadar scores={activeView.result.phoenixScores} weights={weights} />

                <Suggestions
                  input={activeView.input}
                  scores={activeView.result.phoenixScores}
                  weights={weights}
                  viewerProfile={viewerProfile}
                  suggestions={activeView.result.suggestions}
                  filterRisks={activeView.result.filterRisks}
                />
              </div>
            ) : (
              <div className="analyzer-empty">
                <h2>{isZh ? '输出结构' : 'Output contract'}</h2>
                <p>
                  {isZh
                    ? '填写测试帖子后，实时查看加权分数、每项行为概率和连续输出。下方是字段范围。'
                    : 'Draft a fixture post to inspect weighted scores, behavior probabilities, and continuous outputs. The field ranges are shown below.'}
                </p>
                <div className="contract-preview">
                  <section>
                    <h3>
                      {isZh ? '行为概率' : 'Behavior probabilities'} ·{' '}
                      {Object.keys(SCORE_LABELS).length}
                    </h3>
                    <dl>
                      {(
                        [
                          'favoriteScore',
                          'replyScore',
                          'retweetScore',
                          'shareViaCopyLinkScore',
                          'notInterestedScore',
                          'reportScore',
                        ] as const
                      ).map((key) => (
                        <div key={key} className="contents">
                          <dt>{isZh ? SCORE_LABELS[key].nameZh : SCORE_LABELS[key].name}</dt>
                          <dd>0–100%</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  <section>
                    <h3>
                      {isZh ? '连续值' : 'Continuous values'} ·{' '}
                      {Object.keys(CONTINUOUS_OUTPUT_LABELS).length}
                    </h3>
                    <dl>
                      {Object.values(CONTINUOUS_OUTPUT_LABELS).map((field) => (
                        <div key={field.name} className="contents">
                          <dt>{isZh ? field.nameZh : field.name}</dt>
                          <dd>{isZh ? '秒' : 'seconds'}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                </div>
                <p className="field-note">
                  {isZh
                    ? '数据来自本地模拟，不代表生产模型推理或真实曝光。'
                    : 'Local fixtures illustrate the public contract. They do not predict production reach.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
