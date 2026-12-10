import { useState, useEffect, useCallback, useMemo, useRef, useId, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type {
  FilterContext,
  FilterResult,
  PipelineStageGroup,
  PipelineStep,
  RankingScenario,
  TweetCandidate,
  ViewerProfile,
} from '@/core/types';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CandidatePool } from './CandidatePool';
import { FilterPipeline } from './FilterPipeline';
import { ScorerPipeline } from './ScorerPipeline';
import { SideEffectPipeline } from './SideEffectPipeline';
import { FinalRanking } from './FinalRanking';
import { PostInspector } from './PostInspector';
import { ViewerPersonaPanel } from './ViewerPersonaPanel';
import { QuickComposeBar } from './QuickComposeBar';
import {
  RANKING_SCENARIOS,
  applyViewerAffinityToCandidates,
  applyViewerProfileToContext,
  createDefaultViewerProfile,
  generateScenarioTweets,
  getDefaultFilterContext,
} from '@/data/mockTweets';
import { FILTERS } from '@/core/filters';
import {
  ADS_DEFAULTS,
  BLENDING_DEFAULTS,
  RANKING_DEFAULTS,
  UPSTREAM_SNAPSHOT,
  VIDEO_CAROUSEL_DEFAULTS,
} from '@/data/upstreamSnapshot';
import { runPipelineStepByStep, type PipelineFrame } from '@/core/pipeline';
import { calculateHeatScore } from '@/utils/scoring';
import { generateId, saveHistory } from '@/utils/storage';
import {
  BookmarkCheck,
  Check,
  Download,
  FastForward,
  Pause,
  PenSquare,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  UserCog,
} from 'lucide-react';

const CUSTOM_TWEET_SCENARIOS = new Set(['for_you', 'following_feed', 'discovery', 'without_videos']);

const STAGE_ITEMS: ReadonlyArray<{
  id: PipelineStageGroup;
  num: number;
  en: string;
  zh: string;
}> = [
  { id: 'retrieval', num: 1, en: 'Retrieval', zh: '召回' },
  { id: 'filtering', num: 2, en: 'Filtering', zh: '过滤' },
  { id: 'scoring', num: 3, en: 'Scoring', zh: '评分' },
  { id: 'reranking', num: 4, en: 'Reranking', zh: '重排' },
  { id: 'blending', num: 5, en: 'Blending', zh: '混排' },
];

function isDefaultViewerProfile(profile: ViewerProfile): boolean {
  const baseline = createDefaultViewerProfile();
  return (
    profile.viewerAllowsSensitiveMedia === baseline.viewerAllowsSensitiveMedia &&
    profile.viewerNsfwConsumption === baseline.viewerNsfwConsumption &&
    profile.viewerFollowerCount === baseline.viewerFollowerCount &&
    profile.userAccountAgeSeconds === baseline.userAccountAgeSeconds &&
    profile.excludeVideos === baseline.excludeVideos &&
    profile.viewerCountryCode === baseline.viewerCountryCode &&
    profile.followedAuthorIds.join(',') === baseline.followedAuthorIds.join(',') &&
    profile.blockedUsers.join(',') === baseline.blockedUsers.join(',') &&
    profile.mutedUsers.join(',') === baseline.mutedUsers.join(',') &&
    profile.mutedKeywords.join(',') === baseline.mutedKeywords.join(',') &&
    profile.understoodLanguages.join(',') === baseline.understoodLanguages.join(',') &&
    profile.topicIds.join(',') === baseline.topicIds.join(',') &&
    profile.likedTweetIds.length === 0 &&
    profile.notInterestedTweetIds.length === 0 &&
    profile.likedAuthorIds.length === 0 &&
    profile.notInterestedAuthorIds.length === 0 &&
    profile.likedTopicIds.join(',') === baseline.likedTopicIds.join(',') &&
    profile.notInterestedTopicIds.join(',') === baseline.notInterestedTopicIds.join(',')
  );
}

export function RankingSimulator() {
  const { t, isZh } = useTranslation();
  const {
    weights,
    activePresetName,
    isWeightsModified,
    viewerProfile,
    customTweets,
    disabledFilterIds,
    seenTweetIds,
    servedHistory,
    feedRound,
    updateWeight,
    resetWeights,
    toggleFilter,
  } = useSimulator();

  const [selectedScenario, setSelectedScenario] = useState<RankingScenario>(
    () => RANKING_SCENARIOS.find((scenario) => scenario.id === 'for_you') || RANKING_SCENARIOS[0]
  );
  const [selectedStepId, setSelectedStepId] = useState<string>('final_ranking');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const [showAllRustNodes, setShowAllRustNodes] = useState(false);
  const [selectedTweetId, setSelectedTweetId] = useState<string | undefined>();
  const [activePane, setActivePane] = useState('timeline');
  const [showPersonaPanel, setShowPersonaPanel] = useState(false);
  const [showComposePanel, setShowComposePanel] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const personaPanelId = useId();
  const composePanelId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const enabledFilters = useMemo(
    () => FILTERS.filter((filter) => !disabledFilterIds.includes(filter.id)).map((filter) => filter.id),
    [disabledFilterIds]
  );

  const scenarioFixtures = useMemo(() => {
    try {
      return {
        candidates: generateScenarioTweets(selectedScenario),
        error: null as string | null,
      };
    } catch (err) {
      return {
        candidates: [] as TweetCandidate[],
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }, [selectedScenario]);

  const pipelineRun = useMemo(() => {
    if (scenarioFixtures.error) {
      return {
        frames: [] as PipelineFrame[],
        error: scenarioFixtures.error,
      };
    }

    try {
      const baseCandidates = scenarioFixtures.candidates;
      const baseContext = getDefaultFilterContext(baseCandidates, selectedScenario);
      const isSourceBudget = selectedScenario.id === 'source_budget';
      const defaultProfile = isDefaultViewerProfile(viewerProfile);
      const hasSessionHistory = seenTweetIds.length > 0 || servedHistory.length > 0;
      const keepCleanSourceBudget = isSourceBudget && defaultProfile && !hasSessionHistory;

      const allowCustom = CUSTOM_TWEET_SCENARIOS.has(selectedScenario.id);
      const pooledCandidates =
        allowCustom && customTweets.length > 0
          ? [...customTweets, ...baseCandidates]
          : baseCandidates;

      const preparedCandidates = keepCleanSourceBudget
        ? baseCandidates
        : isSourceBudget && defaultProfile
          ? pooledCandidates
          : applyViewerAffinityToCandidates(pooledCandidates, viewerProfile);

      let resolvedContext: FilterContext;
      if (keepCleanSourceBudget) {
        resolvedContext = baseContext;
      } else {
        const profileContext =
          isSourceBudget && defaultProfile
            ? baseContext
            : applyViewerProfileToContext(baseContext, viewerProfile);
        resolvedContext = {
          ...profileContext,
          seenTweetIds: [...new Set([...profileContext.seenTweetIds, ...seenTweetIds])],
          servedHistory: [...profileContext.servedHistory, ...servedHistory],
        };
      }

      const frames = Array.from(
        runPipelineStepByStep(preparedCandidates, resolvedContext, {
          enabledFilters,
          weights,
          topK: BLENDING_DEFAULTS.topKPosts,
        })
      );

      return {
        frames,
        error: null as string | null,
      };
    } catch (err) {
      console.error('Failed to execute pipeline:', err);
      return {
        frames: [] as PipelineFrame[],
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }, [
    scenarioFixtures,
    selectedScenario,
    viewerProfile,
    customTweets,
    seenTweetIds,
    servedHistory,
    enabledFilters,
    weights,
  ]);

  const frames = pipelineRun.frames;
  const steps = useMemo<PipelineStep[]>(() => frames.map((frame) => frame.step), [frames]);
  const trace = frames[frames.length - 1]?.trace;
  const pipelineResult = trace?.result;

  const currentStepIndex = useMemo(() => {
    if (!steps.length) return 0;
    const found = steps.findIndex((step) => step.id === selectedStepId);
    return found >= 0 ? found : steps.length - 1;
  }, [steps, selectedStepId]);

  const playableIndices = useMemo(() => {
    if (showAllRustNodes) {
      return steps.map((_, index) => index);
    }
    const active = steps
      .map((step, index) => (!step.isNoOp ? index : -1))
      .filter((index) => index >= 0);
    return active.length > 0 ? active : steps.map((_, index) => index);
  }, [steps, showAllRustNodes]);

  const playableSteps = useMemo(
    () => playableIndices.map((index) => steps[index]).filter(Boolean),
    [playableIndices, steps]
  );

  const currentFrame = frames[currentStepIndex];
  const currentStep = currentFrame?.step;
  const currentCandidates = useMemo(() => currentFrame?.candidates ?? [], [currentFrame]);
  const currentFeedItems = currentFrame?.feedItems;
  const isComplete = currentStep?.id === 'final_ranking';

  const selectedStepIdRef = useRef(selectedStepId);
  useEffect(() => {
    selectedStepIdRef.current = selectedStepId;
  }, [selectedStepId]);

  useEffect(() => {
    if (!isPlaying || playableSteps.length === 0) return;
    const intervalId = window.setInterval(() => {
      const pos = playableSteps.findIndex((step) => step.id === selectedStepIdRef.current);
      const next = pos >= 0 ? playableSteps[pos + 1] : playableSteps[0];
      if (!next) {
        setIsPlaying(false);
        setActivePane('timeline');
        return;
      }
      selectedStepIdRef.current = next.id;
      setSelectedStepId(next.id);
      if (next.id === 'final_ranking') {
        setIsPlaying(false);
        setActivePane('timeline');
      }
    }, 1500 / playSpeed);
    return () => clearInterval(intervalId);
  }, [isPlaying, playSpeed, playableSteps]);

  const displayProgress = useMemo(() => {
    if (!steps.length) return { current: 0, total: 0 };
    if (showAllRustNodes) {
      return { current: currentStepIndex + 1, total: steps.length };
    }
    const exact = playableIndices.indexOf(currentStepIndex);
    if (exact >= 0) {
      return { current: exact + 1, total: playableIndices.length };
    }
    let nearest = 0;
    for (let i = 0; i < playableIndices.length; i += 1) {
      if (playableIndices[i] <= currentStepIndex) nearest = i;
    }
    return { current: nearest + 1, total: playableIndices.length };
  }, [steps.length, showAllRustNodes, currentStepIndex, playableIndices]);

  const reset = useCallback(() => {
    setIsPlaying(false);
    setSelectedStepId('candidate_pool');
    setSelectedTweetId(undefined);
    setActivePane('candidates');
  }, []);

  const prevStep = useCallback(() => {
    setIsPlaying(false);
    setActivePane('pipeline');
    if (showAllRustNodes) {
      if (currentStepIndex > 0) {
        setSelectedStepId(steps[currentStepIndex - 1].id);
      }
      return;
    }
    const prior = [...playableIndices].reverse().find((index) => index < currentStepIndex);
    if (prior !== undefined) {
      setSelectedStepId(steps[prior].id);
    }
  }, [showAllRustNodes, currentStepIndex, steps, playableIndices]);

  const nextStep = useCallback(() => {
    setIsPlaying(false);
    if (showAllRustNodes) {
      if (currentStepIndex < steps.length - 1) {
        const target = steps[currentStepIndex + 1];
        setSelectedStepId(target.id);
        setActivePane(target.id === 'final_ranking' ? 'timeline' : 'pipeline');
      }
      return;
    }
    const following = playableIndices.find((index) => index > currentStepIndex);
    if (following !== undefined) {
      const target = steps[following];
      setSelectedStepId(target.id);
      setActivePane(target.id === 'final_ranking' ? 'timeline' : 'pipeline');
    }
  }, [showAllRustNodes, currentStepIndex, steps, playableIndices]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (isComplete && playableSteps.length > 0) {
      setSelectedStepId(playableSteps[0].id);
      setActivePane('pipeline');
    } else {
      setActivePane('pipeline');
    }
    setIsPlaying(true);
  }, [isPlaying, isComplete, playableSteps]);

  const skipToEnd = useCallback(() => {
    setIsPlaying(false);
    setSelectedStepId('final_ranking');
    setActivePane('timeline');
  }, []);

  const handleStepClick = useCallback(
    (index: number) => {
      const target = steps[index];
      if (!target) return;
      setIsPlaying(false);
      setSelectedStepId(target.id);
      if (target.id === 'final_ranking') {
        setActivePane('timeline');
      }
    },
    [steps]
  );

  const handleToggleAllRustNodes = useCallback(
    (checked: boolean) => {
      setShowAllRustNodes(checked);
      if (!checked && currentStep?.isNoOp) {
        const activeFallback =
          steps.slice(currentStepIndex).find((step) => !step.isNoOp) ??
          [...steps.slice(0, currentStepIndex)].reverse().find((step) => !step.isNoOp);
        if (activeFallback) {
          setSelectedStepId(activeFallback.id);
        }
      }
    },
    [currentStep?.isNoOp, steps, currentStepIndex]
  );

  const handleStageSelect = useCallback(
    (stageId: PipelineStageGroup) => {
      setIsPlaying(false);
      const stageSteps = steps.filter((step) => step.stageGroup === stageId);
      if (!stageSteps.length) return;
      const activeStageSteps = stageSteps.filter((step) => !step.isNoOp);
      const target =
        stageId === 'retrieval'
          ? stageSteps.find((step) => step.id === 'source_merge') ??
            activeStageSteps[activeStageSteps.length - 1] ??
            stageSteps[stageSteps.length - 1]
          : activeStageSteps[activeStageSteps.length - 1] ?? stageSteps[stageSteps.length - 1];
      setSelectedStepId(target.id);
      if (stageId === 'blending') setActivePane('timeline');
      else if (stageId === 'retrieval') setActivePane('candidates');
      else setActivePane('pipeline');
    },
    [steps]
  );

  const handleScenarioChange = useCallback((id: string) => {
    const scenario = RANKING_SCENARIOS.find((item) => item.id === id);
    if (!scenario) return;
    setIsPlaying(false);
    setSelectedScenario(scenario);
    setSelectedStepId('final_ranking');
    setSelectedTweetId(undefined);
    setActivePane('timeline');
  }, []);

  const exportTrace = useCallback(() => {
    if (!trace) return;
    const compact = JSON.stringify(trace, (key, value) =>
      key === 'embedding' ||
      key === 'candidateScores' ||
      ['allCandidates', 'passedCandidates', 'filteredCandidates'].includes(key)
        ? undefined
        : value
    );
    const url = URL.createObjectURL(new Blob([compact], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `x-pipeline-${selectedScenario.id}-${trace.upstream.shortCommit}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [trace, selectedScenario.id]);

  const handleSaveRun = useCallback(() => {
    const finalPosts = (pipelineResult?.finalFeedItems ?? [])
      .filter((item) => item.type === 'post' && Boolean(item.tweet))
      .map((item) => item.tweet!);
    const topPost = finalPosts[0];
    const scenarioLabel = isZh ? selectedScenario.nameZh : selectedScenario.name;
    const summaryContent = topPost
      ? `[${scenarioLabel} · ${isZh ? `第 ${feedRound} 轮` : `Round ${feedRound}`}] ${finalPosts.length} ${
          isZh ? '条结果 · 榜首：' : 'posts · Top: '
        }${(isZh && topPost.contentZh ? topPost.contentZh : topPost.content).slice(0, 100)}`
      : `[${scenarioLabel} · ${isZh ? `第 ${feedRound} 轮` : `Round ${feedRound}`}] 0 ${
          isZh ? '条结果' : 'posts'
        }`;

    const phoenixScores = topPost?.phoenixScores ?? {
      favoriteScore: 0,
      replyScore: 0,
      retweetScore: 0,
      photoExpandScore: 0,
      videoOpenScore: 0,
      clickScore: 0,
      openLinkScore: 0,
      profileClickScore: 0,
      vqvScore: 0,
      shareScore: 0,
      shareViaDmScore: 0,
      shareViaCopyLinkScore: 0,
      dwellScore: 0,
      quoteScore: 0,
      quotedClickScore: 0,
      quotedVqvScore: 0,
      followAuthorScore: 0,
      postUnexploredScore: 0,
      notInterestedScore: 0,
      blockAuthorScore: 0,
      muteAuthorScore: 0,
      reportScore: 0,
      notDwelledScore: 0,
      dwellTime: 0,
      clickDwellTime: 0,
    };

    saveHistory({
      id: generateId(),
      timestamp: Date.now(),
      type: 'ranking',
      input: {
        content: summaryContent,
        hasMedia: topPost?.hasVideo ? 'video' : topPost?.hasImage ? 'image' : 'none',
        authorType: topPost?.authorVerified ? 'verified' : 'normal',
        followerCount: viewerProfile.viewerFollowerCount,
      },
      result: {
        phoenixScores,
        heatScore: topPost ? calculateHeatScore(topPost.phoenixScores, weights) : 0,
        weightedScore: topPost?.finalScore,
        suggestions: [],
        filterRisks: [],
      },
      weights: { ...weights },
    });

    setSavedNotice(true);
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
    }, 2200);
  }, [pipelineResult, isZh, selectedScenario, feedRound, viewerProfile.viewerFollowerCount, weights]);

  const handleInspectTweet = useCallback((tweet: TweetCandidate) => {
    setSelectedTweetId((prev) => (prev === tweet.id ? undefined : tweet.id));
  }, []);

  const inspectedTweet = useMemo(() => {
    if (!selectedTweetId) return undefined;
    return (
      currentCandidates.find((candidate) => candidate.id === selectedTweetId) ??
      pipelineResult?.allCandidates.find((candidate) => candidate.id === selectedTweetId) ??
      customTweets.find((candidate) => candidate.id === selectedTweetId)
    );
  }, [selectedTweetId, currentCandidates, pipelineResult, customTweets]);

  const filteredUpToStep = useMemo(() => {
    const collected: TweetCandidate[] = [];
    for (const step of steps.slice(0, currentStepIndex + 1)) {
      if (step.type === 'filter' && step.details) {
        const details = step.details as FilterResult;
        collected.push(...details.filteredCandidates);
      } else if (
        (step.id === 'selector_top_k' || step.id === 'result_size_selector') &&
        pipelineResult
      ) {
        collected.push(
          ...pipelineResult.allCandidates.filter((candidate) => candidate.filteredBy === step.id)
        );
      }
    }
    return collected;
  }, [steps, currentStepIndex, pipelineResult]);

  const panes = useMemo(
    () => [
      { id: 'candidates', label: t('simulator.candidatePool') },
      { id: 'pipeline', label: isZh ? '流程与决策' : 'Pipeline decisions' },
      { id: 'timeline', label: isZh ? '最终信息流' : 'Final timeline' },
    ],
    [t, isZh]
  );

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % panes.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + panes.length) % panes.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = panes.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      setActivePane(panes[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  if (pipelineRun.error) {
    return (
      <div className="p-8 text-center" role="alert" data-testid="simulator-error">
        <h2 className="text-xl font-bold text-[var(--negative)] mb-3">
          {isZh ? '模拟流程运行失败' : 'Simulation failed'}
        </h2>
        <p className="mb-4 text-slate-600">{pipelineRun.error}</p>
        <Button type="button" onClick={() => window.location.reload()}>
          {isZh ? '重新加载' : 'Reload'}
        </Button>
      </div>
    );
  }

  const feedModuleCounts = currentFeedItems?.reduce(
    (counts, item) => ({
      ...counts,
      [item.type]: counts[item.type] + 1,
    }),
    {
      post: 0,
      ad: 0,
      who_to_follow: 0,
      prompt: 0,
      push_to_home: 0,
      frame: 0,
      feed_survey: 0,
    }
  );

  const lastFilteringIndex = steps.reduce(
    (last, step, index) => (step.stageGroup === 'filtering' ? index : last),
    -1
  );
  const afterFilters =
    lastFilteringIndex >= 0 && currentStepIndex >= lastFilteringIndex
      ? pipelineResult?.afterFilterCount
      : undefined;

  const currentStage = currentStep?.stageGroup ?? 'blending';
  const currentStageOrder = STAGE_ITEMS.findIndex((stage) => stage.id === currentStage);
  const atFirstPlayable =
    showAllRustNodes
      ? currentStepIndex === 0
      : playableIndices.length === 0 || currentStepIndex <= playableIndices[0];

  return (
    <div>
      <div className="page-heading simulator-heading">
        <div>
          <h1>{t('simulator.title')}</h1>
          <p>
            {isZh
              ? '逐步查看候选帖子如何进入 For You 信息流，并通过互动即时影响推荐排序。'
              : 'Follow candidates from retrieval to the final For You timeline and interact with the feed live.'}
          </p>
        </div>
        <div className="page-heading-actions">
          <Select value={selectedScenario.id} onValueChange={handleScenarioChange}>
            <SelectTrigger className="w-[240px]" aria-label={t('simulator.selectScenario')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANKING_SCENARIOS.map((scenario) => (
                <SelectItem key={scenario.id} value={scenario.id}>
                  {isZh ? scenario.nameZh : scenario.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            onClick={handleSaveRun}
            data-testid="save-run"
          >
            {savedNotice ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <BookmarkCheck size={14} aria-hidden="true" />
            )}
            <span>
              {savedNotice
                ? isZh ? '已保存' : 'Saved'
                : isZh ? '保存本次模拟' : 'Save run'}
            </span>
          </Button>
          {isComplete && (
            <Button
              type="button"
              variant="outline"
              onClick={exportTrace}
              data-testid="export-trace"
            >
              <Download size={14} aria-hidden="true" />
              <span>{isZh ? '导出流程 JSON' : 'Export pipeline JSON'}</span>
            </Button>
          )}
        </div>
      </div>

      {isWeightsModified && (
        <div className="weight-active-banner" data-testid="weight-active-banner">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>
              {activePresetName
                ? isZh
                  ? `当前权重预设：${activePresetName}`
                  : `Active weight preset: ${activePresetName}`
                : isZh
                  ? '当前正在使用自定义权重配置'
                  : 'Custom weights active in simulator'}
            </span>
          </div>
          <div className="weight-active-banner-actions">
            <Link to="/weights" className="button button-outline button-small">
              {isZh ? '调整权重' : 'Tweak weights'}
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetWeights}
              data-testid="banner-reset-weights"
            >
              {isZh ? '恢复默认权重' : 'Reset weights'}
            </Button>
          </div>
        </div>
      )}

      <nav
        className="stage-stepper"
        aria-label={isZh ? '五阶段推荐链路' : '5-stage recommendation pipeline'}
        data-testid="stage-stepper"
      >
        {STAGE_ITEMS.map((stage, idx) => {
          const isCurrent = currentStage === stage.id;
          const isCompleted = currentStageOrder > idx;
          return (
            <button
              key={stage.id}
              type="button"
              className="stage-stepper-pill"
              aria-current={isCurrent ? 'step' : undefined}
              data-active={isCurrent}
              data-completed={isCompleted}
              data-stage={stage.id}
              onClick={() => handleStageSelect(stage.id)}
            >
              <span>
                {stage.num}. {isZh ? stage.zh : stage.en}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="simulator-toolbar">
        <div className="playback-buttons">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={reset}
            aria-label={isZh ? '重新开始' : 'Restart'}
            data-testid="restart-pipeline"
          >
            <RotateCcw size={15} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={prevStep}
            disabled={atFirstPlayable}
            aria-label={isZh ? '上一步' : 'Previous step'}
          >
            <SkipBack size={15} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            data-testid="playback-toggle"
            onClick={togglePlay}
          >
            {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            <span>{isPlaying ? t('simulator.pause') : t('simulator.play')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={nextStep}
            disabled={isComplete}
            aria-label={isZh ? '下一步' : 'Next step'}
          >
            <SkipForward size={15} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-testid="skip-to-end"
            onClick={skipToEnd}
            disabled={isComplete}
            aria-label={isZh ? '跳至结果' : 'Jump to final'}
            title={isZh ? '跳至结果' : 'Jump to final'}
          >
            <FastForward size={15} aria-hidden="true" />
          </Button>
        </div>

        <div className="playback-progress" aria-live="polite">
          <span data-testid="pipeline-progress" data-step={currentStep?.id}>
            {t('simulator.step')} {displayProgress.current} {t('simulator.of')} {displayProgress.total}
          </span>
          <span className="current-step-name">
            {isZh ? currentStep?.nameZh : currentStep?.name}
          </span>
        </div>

        <div className="speed-control">
          <span>{t('simulator.speed')}</span>
          <Slider
            aria-label={t('simulator.speed')}
            value={[playSpeed]}
            onValueChange={([value]) => setPlaySpeed(value)}
            min={0.5}
            max={3}
            step={0.5}
          />
          <span>{playSpeed}×</span>
        </div>

        <label className="service-control">
          <Switch
            checked={showAllRustNodes}
            onCheckedChange={handleToggleAllRustNodes}
            aria-label={isZh ? '显示全部 Rust 节点' : 'Show all Rust nodes'}
            data-testid="show-all-nodes-toggle"
          />
          <span>{isZh ? '显示全部 Rust 节点' : 'Show all Rust nodes'}</span>
        </label>

        <label className="service-control">
          <Switch
            checked={weights.enableVMRanker}
            onCheckedChange={(checked) => updateWeight('enableVMRanker', checked)}
            aria-label={isZh ? 'VMRanker 服务可用' : 'VMRanker service available'}
          />
          <span>
            VMRanker
            <br />
            <span className="text-slate-600">
              {weights.enableVMRanker
                ? isZh ? '服务正常' : 'Service available'
                : isZh ? '本地回退' : 'Local fallback'}
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showPersonaPanel ? 'default' : 'outline'}
            size="sm"
            aria-expanded={showPersonaPanel}
            aria-controls={personaPanelId}
            onClick={() => setShowPersonaPanel((prev) => !prev)}
            data-testid="persona-toggle"
          >
            <UserCog size={14} aria-hidden="true" />
            <span>{isZh ? '查看者画像' : 'Viewer Persona'}</span>
          </Button>
          <Button
            type="button"
            variant={showComposePanel ? 'default' : 'outline'}
            size="sm"
            aria-expanded={showComposePanel}
            aria-controls={composePanelId}
            onClick={() => setShowComposePanel((prev) => !prev)}
            data-testid="compose-toggle"
          >
            <PenSquare size={14} aria-hidden="true" />
            <span>{isZh ? '发帖测试' : 'Quick Compose'}</span>
          </Button>
        </div>
      </div>

      {showPersonaPanel && <div className="mt-4"><ViewerPersonaPanel id={personaPanelId} /></div>}

      {showComposePanel && (
        <div className="mt-4">
          <QuickComposeBar
            id={composePanelId}
            allCandidates={pipelineResult?.allCandidates ?? []}
            finalFeedItems={pipelineResult?.finalFeedItems ?? []}
            scenarioSupported={CUSTOM_TWEET_SCENARIOS.has(selectedScenario.id)}
            onInspectTweet={handleInspectTweet}
          />
        </div>
      )}

      <dl className="pipeline-summary" aria-label={isZh ? '推荐流程概况' : 'Pipeline overview'}>
        <div data-current={afterFilters === undefined}>
          <dt>{isZh ? '输入候选' : 'Input candidates'}</dt>
          <dd>
            {(pipelineResult?.initialCount ?? selectedScenario.candidateCount).toLocaleString()}
            <small>{isZh ? '本地测试帖子' : 'fixture posts'}</small>
          </dd>
        </div>
        <div data-current={afterFilters !== undefined && !isComplete}>
          <dt>{isZh ? '进入评分' : 'Ready for scoring'}</dt>
          <dd>
            {afterFilters?.toLocaleString() ?? '—'}
            <small>{isZh ? '过滤后保留' : 'after filtering'}</small>
          </dd>
        </div>
        <div data-current={isComplete}>
          <dt>{isZh ? '最终信息流' : 'Final timeline'}</dt>
          <dd>
            {currentFeedItems?.length ?? '—'}
            <small>
              {isComplete
                ? isZh
                  ? `${feedModuleCounts?.post ?? 0} 帖子 · ${feedModuleCounts?.ad ?? 0} 广告`
                  : `${feedModuleCounts?.post ?? 0} posts · ${feedModuleCounts?.ad ?? 0} ads`
                : isZh ? '等待混排' : 'awaiting blending'}
            </small>
          </dd>
        </div>
      </dl>

      {inspectedTweet && (
        <PostInspector
          tweet={inspectedTweet}
          onClose={() => setSelectedTweetId(undefined)}
        />
      )}

      <div
        className="workspace-tabs"
        role="tablist"
        aria-label={isZh ? '工作区视图' : 'Workspace view'}
      >
        {panes.map((pane, index) => (
          <button
            key={pane.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            id={`tab-${pane.id}`}
            type="button"
            role="tab"
            aria-selected={activePane === pane.id}
            tabIndex={activePane === pane.id ? 0 : -1}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            onClick={() => setActivePane(pane.id)}
          >
            {pane.label}
          </button>
        ))}
      </div>

      <div className="simulator-panes">
        <div
          className="simulator-pane"
          id="pane-candidates"
          role="tabpanel"
          aria-labelledby="tab-candidates"
          data-active={activePane === 'candidates'}
        >
          <CandidatePool
            candidates={currentCandidates}
            filteredCandidates={filteredUpToStep}
            selectedId={selectedTweetId}
            onSelect={handleInspectTweet}
          />
        </div>

        <section
          className="simulator-pane"
          id="pane-pipeline"
          role="tabpanel"
          aria-labelledby="tab-pipeline"
          data-active={activePane === 'pipeline'}
        >
          <div className="current-stage">
            <h2>{isZh ? '当前阶段' : 'Current stage'}</h2>
            <p>{isZh ? currentStep?.nameZh : currentStep?.name}</p>
            <div className="stage-counts">
              {currentStep?.inputCount.toLocaleString()} <span>→</span>{' '}
              {currentStep?.outputCount.toLocaleString()} <span>{isZh ? '条' : 'posts'}</span>
            </div>
          </div>
          <FilterPipeline
            steps={steps}
            currentStepIndex={currentStepIndex}
            disabledFilterIds={disabledFilterIds}
            onStepClick={handleStepClick}
            onToggleFilter={toggleFilter}
            onInspectTweet={handleInspectTweet}
          />
          <ScorerPipeline
            steps={steps}
            currentStepIndex={currentStepIndex}
            onStepClick={handleStepClick}
          />
          <SideEffectPipeline
            steps={steps}
            currentStepIndex={currentStepIndex}
            onStepClick={handleStepClick}
          />
        </section>

        <div
          className="simulator-pane"
          id="pane-timeline"
          role="tabpanel"
          aria-labelledby="tab-timeline"
          data-active={activePane === 'timeline'}
        >
          {isComplete && currentFeedItems ? (
            <FinalRanking
              feedItems={currentFeedItems}
              selectedTweetId={selectedTweetId}
              onInspectTweet={handleInspectTweet}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{isZh ? '最终信息流' : 'Final timeline'}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="timeline-empty">
                  {isZh
                    ? '完成评分和混排后，查看帖子顺序及插入的模块。'
                    : 'Finish scoring and blending to inspect post order and inserted modules.'}
                </p>
                <div className="section-heading">
                  <h2>{isZh ? '当前配置' : 'Current configuration'}</h2>
                </div>
                <dl className="configuration-list">
                  <div>
                    <dt>{isZh ? '上游提交' : 'Upstream commit'}</dt>
                    <dd>{UPSTREAM_SNAPSHOT.shortCommit}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '点赞权重' : 'Like weight'}</dt>
                    <dd>{weights.favoriteWeight}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '回复权重' : 'Reply weight'}</dt>
                    <dd>{weights.replyWeight}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '点击后停留权重' : 'Click-dwell weight'}</dt>
                    <dd>{weights.clickDwellTimeWeight}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '发布视频权重' : 'Post-video weight'}</dt>
                    <dd>{weights.postVideoWeight}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '广告混排' : 'Ads blender'}</dt>
                    <dd>{BLENDING_DEFAULTS.adsBlender}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '品牌安全路径' : 'Brand-safety path'}</dt>
                    <dd>{ADS_DEFAULTS.brandSafetyVerdictV2 ? 'V2' : 'Legacy'}</dd>
                  </div>
                  <div>
                    <dt>{isZh ? '页面日志' : 'Page logging'}</dt>
                    <dd>
                      {ADS_DEFAULTS.enablePageLogging
                        ? isZh ? '开启，仅记录配置' : 'Enabled, config only'
                        : isZh ? '关闭' : 'Disabled'}
                    </dd>
                  </div>
                  <div>
                    <dt>{isZh ? '视频轮播' : 'Video carousel'}</dt>
                    <dd>
                      {VIDEO_CAROUSEL_DEFAULTS.enabled
                        ? isZh ? '开启' : 'Enabled'
                        : isZh ? '关闭' : 'Disabled'}
                    </dd>
                  </div>
                  <div>
                    <dt>{isZh ? 'VMRanker 内容去重' : 'VMRanker content dedup'}</dt>
                    <dd>
                      {RANKING_DEFAULTS.contentDedupEnabled
                        ? isZh ? '开启（原帖/媒体/MD5）' : 'Enabled (post/media/MD5)'
                        : isZh ? '关闭' : 'Disabled'}
                    </dd>
                  </div>
                  <div>
                    <dt>{isZh ? '单次信息流帖子数' : 'Feed post limit'}</dt>
                    <dd>{BLENDING_DEFAULTS.resultSize}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
