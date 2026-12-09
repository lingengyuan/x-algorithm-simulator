import { useMemo } from 'react';
import type {
  FilterRisk,
  PhoenixScores,
  Suggestion,
  TweetInput,
  ViewerProfile,
  WeightConfig,
} from '@/core/types';
import { RANKING_CONSTANTS } from '@/data/upstreamSnapshot';
import { useTranslation } from '@/hooks/useI18n';
import { useSimulator } from '@/hooks/useSimulator';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertTriangle,
  CheckCircle,
  Info,
  Lightbulb,
  XCircle,
} from 'lucide-react';
import { containsKeywordSequence, tokenizePostText } from '@/utils/textTokens';

export interface TweetDiagnostics {
  suggestions: Suggestion[];
  filterRisks: FilterRisk[];
}

// eslint-disable-next-line react-refresh/only-export-components
export function buildTweetDiagnostics(
  input: TweetInput,
  scores: PhoenixScores,
  weights: WeightConfig,
  viewerProfile: ViewerProfile
): TweetDiagnostics {
  const suggestions: Suggestion[] = [
    {
      type: 'neutral',
      message:
        'Values are deterministic fixtures for the published Phoenix output heads, not production model inference.',
      messageZh: '这些数值只是公开 Phoenix 输出头的确定性测试数据，不是生产模型推理结果。',
      impact: 'high',
    },
  ];

  if (input.hasMedia === 'video') {
    const durationMs = input.videoDurationMs ?? 0;
    const minDurationSecs = Math.round(weights.minVideoDurationMs / 1000);
    const passesDuration = durationMs > weights.minVideoDurationMs;
    const passesFollowerGate =
      viewerProfile.viewerFollowerCount < RANKING_CONSTANTS.maxViewerFollowersForVqv;
    const vqvActive = weights.vqvWeight > 0;

    if (!vqvActive) {
      suggestions.push({
        type: 'neutral',
        message: `Video Quality View (VQV) weight is currently 0.0 in active weights, so VQV contributes 0 to ranking even ${
          passesDuration ? `though this clip passes the >${minDurationSecs}s duration gate` : `if it passed the >${minDurationSecs}s duration gate`
        }.`,
        messageZh: `当前激活权重中“视频质量观看”（VQV）权重为 0.0，因此即使${
          passesDuration ? `该视频通过了 >${minDurationSecs} 秒时长条件` : `后续调整为 >${minDurationSecs} 秒`
        }，VQV 对排名的实际贡献仍为 0。`,
        impact: 'medium',
      });
    } else if (passesDuration && passesFollowerGate) {
      suggestions.push({
        type: 'positive',
        message: `Video Quality View (VQV) is active (×${weights.vqvWeight}): this clip passes the >${minDurationSecs}s duration gate and the viewer has <${RANKING_CONSTANTS.maxViewerFollowersForVqv.toLocaleString()} followers.`,
        messageZh: `视频质量观看（VQV）当前生效（×${weights.vqvWeight}）：该视频通过了 >${minDurationSecs} 秒时长条件，且当前查看者粉丝数低于 ${RANKING_CONSTANTS.maxViewerFollowersForVqv.toLocaleString()}。`,
        impact: 'medium',
      });
    } else {
      suggestions.push({
        type: 'neutral',
        message: `Video Quality View (VQV) weight is ×${weights.vqvWeight}, but ${
          !passesDuration
            ? `video duration must exceed ${minDurationSecs}s`
            : `viewer follower count (${viewerProfile.viewerFollowerCount.toLocaleString()}) reaches the ${RANKING_CONSTANTS.maxViewerFollowersForVqv.toLocaleString()} cap`
        }.`,
        messageZh: `视频质量观看（VQV）权重为 ×${weights.vqvWeight}，但${
          !passesDuration
            ? `视频时长未超过 ${minDurationSecs} 秒条件`
            : `当前查看者粉丝数（${viewerProfile.viewerFollowerCount.toLocaleString()}）已达到 ${RANKING_CONSTANTS.maxViewerFollowersForVqv.toLocaleString()} 上限`
        }，因此该项未触发。`,
        impact: 'medium',
      });
    }
  } else {
    suggestions.push({
      type: 'neutral',
      message:
        'Video Quality View (VQV) applies only to video posts; switching media changes synthetic heads, while upstream publishes no reach guarantee.',
      messageZh:
        '视频质量观看（VQV）仅适用于视频帖子；切换媒体类型会改变模拟输出头，但上游代码不保证任何真实曝光。',
      impact: 'low',
    });
  }

  const hasQuestion = input.content.includes('?') || input.content.includes('？');
  if (hasQuestion && weights.replyWeight > 0) {
    suggestions.push({
      type: 'positive',
      message: `Question phrasing lifts predicted Reply (${Math.round(scores.replyScore * 100)}%) under active reply weight ×${weights.replyWeight}.`,
      messageZh: `问句表达提升了预测回复概率（${Math.round(scores.replyScore * 100)}%），当前回复权重为 ×${weights.replyWeight}。`,
      impact: 'medium',
    });
  } else {
    suggestions.push({
      type: 'neutral',
      message:
        'Text length, punctuation, author type, and follower count seed local fixture outputs, then active weights compute the ranking score.',
      messageZh: '文本长度、标点、作者类型和粉丝数用于生成本地输出头数值，随后由当前激活权重计算排序分。',
      impact: 'low',
    });
  }

  const filterRisks: FilterRisk[] = [];
  const contentTokens = tokenizePostText(input.content);
  const matchedKeywords = viewerProfile.mutedKeywords.filter((raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    return (
      containsKeywordSequence(input.content, trimmed) ||
      containsKeywordSequence(contentTokens, tokenizePostText(trimmed))
    );
  });

  if (matchedKeywords.length > 0) {
    const joined = matchedKeywords.map((kw) => `"${kw}"`).join(', ');
    filterRisks.push({
      filterId: 'muted_keyword',
      filterName: 'ViewerMutedKeywordFilter',
      risk: 'high',
      reason: `Matched viewer muted keyword ${joined} in ViewerMutedKeywordFilter; this post would be dropped for the current viewer.`,
      reasonZh: `命中当前查看者静音关键词 ${joined}（ViewerMutedKeywordFilter），该帖子会在过滤阶段被丢弃。`,
    });
  }

  if (viewerProfile.excludeVideos && input.hasMedia === 'video') {
    filterRisks.push({
      filterId: 'video',
      filterName: 'VideoFilter',
      risk: 'high',
      reason: 'The active viewer profile has "Exclude videos" enabled, so VideoFilter drops video posts.',
      reasonZh: '当前查看者配置开启了“排除视频”，VideoFilter 会直接过滤视频帖子。',
    });
  }

  return { suggestions, filterRisks };
}

interface SuggestionsProps {
  input: TweetInput;
  scores?: PhoenixScores;
  weights?: WeightConfig;
  viewerProfile?: ViewerProfile;
  suggestions?: Suggestion[];
  filterRisks?: FilterRisk[];
}

export function Suggestions({
  input,
  scores,
  weights,
  viewerProfile,
  suggestions: providedSuggestions,
  filterRisks: providedFilterRisks,
}: SuggestionsProps) {
  const { t, isZh } = useTranslation();
  const simulator = useSimulator();

  const activeWeights = weights ?? simulator.weights;
  const activeProfile = viewerProfile ?? simulator.viewerProfile;

  const computed = useMemo(() => {
    if (providedSuggestions && providedFilterRisks) {
      return { suggestions: providedSuggestions, filterRisks: providedFilterRisks };
    }
    const fallbackScores: PhoenixScores = scores ?? {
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
    return buildTweetDiagnostics(input, fallbackScores, activeWeights, activeProfile);
  }, [
    providedSuggestions,
    providedFilterRisks,
    scores,
    input,
    activeWeights,
    activeProfile,
  ]);

  const { suggestions, filterRisks } = computed;

  const getSuggestionIcon = (type: Suggestion['type']) => {
    switch (type) {
      case 'positive':
        return <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--positive)' }} aria-hidden="true" />;
      case 'negative':
        return <XCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--negative)' }} aria-hidden="true" />;
      default:
        return <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />;
    }
  };

  const getImpactBadge = (impact: Suggestion['impact']) => {
    switch (impact) {
      case 'high':
        return <Badge variant="negative">{isZh ? '高' : 'High'}</Badge>;
      case 'medium':
        return <Badge variant="default">{isZh ? '中' : 'Med'}</Badge>;
      default:
        return <Badge variant="secondary">{isZh ? '低' : 'Low'}</Badge>;
    }
  };

  const getRiskBadge = (risk: FilterRisk['risk']) => {
    switch (risk) {
      case 'high':
        return <Badge variant="negative">{isZh ? '高风险' : 'High Risk'}</Badge>;
      case 'medium':
        return <Badge className="badge-warning">{isZh ? '中风险' : 'Med Risk'}</Badge>;
      default:
        return <Badge variant="default">{isZh ? '低风险' : 'Low Risk'}</Badge>;
    }
  };

  return (
    <div className="space-y-4">
      {/* Suggestions */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Lightbulb className="w-5 h-5" style={{ color: 'var(--warning)' }} aria-hidden="true" />
            {t('analyzer.suggestions')}
            <Badge variant="default">{suggestions.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {suggestions.length === 0 ? (
            <p className="text-[var(--muted)] text-sm">{t('common.noData')}</p>
          ) : (
            <div className="space-y-3">
              {suggestions.map((suggestion, index) => (
                <div
                  key={index}
                  className="flex items-start gap-3 p-3 rounded-lg border border-[var(--border)] bg-[var(--raised)]"
                >
                  {getSuggestionIcon(suggestion.type)}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[var(--text)]">
                      {isZh ? suggestion.messageZh : suggestion.message}
                    </p>
                  </div>
                  {getImpactBadge(suggestion.impact)}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filter Risks */}
      {filterRisks.length > 0 && (
        <Card style={{ borderColor: 'color-mix(in srgb, var(--warning) 45%, var(--border))' }}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2" style={{ color: 'var(--warning)' }}>
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              {t('analyzer.filterRisks')}
              <Badge variant="negative">{filterRisks.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {filterRisks.map((risk, index) => (
                <div
                  key={index}
                  className="flex items-start gap-3 p-3 rounded-lg border"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--warning) 35%, var(--border))',
                    backgroundColor: 'color-mix(in srgb, var(--warning) 8%, #fff)',
                  }}
                >
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--warning)' }} aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--text)]">
                      {risk.filterName}
                    </p>
                    <p className="text-sm text-[var(--muted)]">
                      {isZh ? risk.reasonZh : risk.reason}
                    </p>
                  </div>
                  {getRiskBadge(risk.risk)}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
