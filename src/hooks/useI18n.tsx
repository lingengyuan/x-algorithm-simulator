import { useState, useCallback, useEffect, createContext, useContext, ReactNode } from 'react';
import { getLanguage, setLanguage as saveLanguage } from '@/utils/storage';

type Translations = Record<string, Record<string, string>>;

const DEFAULT_TRANSLATIONS: Record<string, Translations> = {
  'en-US': {
    common: {
      appName: 'X Algorithm Simulator',
      tweetAnalyzer: 'Post Lab',
      rankingSimulator: 'For You Simulator',
      weightLab: 'Weight Lab',
      history: 'History',
      reset: 'Reset',
      back: 'Back',
      close: 'Close',
      save: 'Save',
      loading: 'Loading...',
      noData: 'No data',
    },
    analyzer: {
      inputPlaceholder: 'Enter your post content...',
      mediaType: 'Media Type',
      noMedia: 'No Media',
      image: 'Image',
      video: 'Video',
      videoDuration: 'Video Duration (seconds)',
      authorType: 'Author Type',
      normalUser: 'Normal User',
      verifiedUser: 'Verified User',
      influencer: 'Influencer',
      followerCount: 'Follower Count',
      analyzeButton: 'Generate Fixture Outputs',
      compareMode: 'Compare Mode',
      addTweet: 'Add Post',
      positiveSignals: 'Positive Signals',
      negativeSignals: 'Negative Signals',
      heatScore: 'Synthetic Summary Index',
      suggestions: 'Fixture Notes',
      filterRisks: 'Policy Signals',
    },
    simulator: {
      title: 'For You Simulator',
      selectScenario: 'Select Scenario',
      candidatePool: 'Candidate Pool',
      filterStage: 'Filter Stage',
      scoringStage: 'Scoring Stage',
      finalRanking: 'Post Ranking',
      step: 'Step',
      of: 'of',
      play: 'Play',
      pause: 'Pause',
      speed: 'Speed',
      filtered: 'Filtered',
      inNetwork: 'In Network',
      outOfNetwork: 'Out of Network',
      networkUnknown: 'Network unknown',
      weightedScore: 'Weighted Score',
      diversityScore: 'Diversity Score',
      finalScore: 'Final Score',
    },
    weightLab: {
      title: 'Weight Laboratory',
      subtitle: 'Start from published defaults and inspect deterministic ranking changes',
      positiveWeights: 'Positive Weights',
      negativeWeights: 'Negative Weights',
      diversityParams: 'Diversity Parameters',
      oonParams: 'In/Out Network Balance',
      authorDiversityDecay: 'Author Diversity Decay',
      authorDiversityFloor: 'Author Diversity Floor',
      oonWeightFactor: 'OON Weight Factor',
      resetToDefault: 'Reset to Default',
      savePreset: 'Save Preset',
      loadPreset: 'Load Preset',
      presetName: 'Preset Name',
      liveRanking: 'Live Ranking',
    },
    history: {
      title: 'Analysis History',
      noHistory: 'No history yet',
      clearAll: 'Clear All',
      single: 'Single Analysis',
      compare: 'Comparison',
      ranking: 'Ranking Simulation',
    },
  },
  'zh-CN': {
    common: {
      appName: 'X 算法模拟器',
      tweetAnalyzer: '发帖测试',
      rankingSimulator: '排序模拟器',
      weightLab: '权重实验室',
      history: '历史记录',
      reset: '重置',
      back: '返回',
      close: '关闭',
      save: '保存',
      loading: '加载中...',
      noData: '暂无数据',
    },
    analyzer: {
      inputPlaceholder: '输入帖子内容...',
      mediaType: '媒体类型',
      noMedia: '无媒体',
      image: '图片',
      video: '视频',
      videoDuration: '视频时长（秒）',
      authorType: '作者类型',
      normalUser: '普通用户',
      verifiedUser: '认证用户',
      influencer: '大V',
      followerCount: '粉丝数量',
      analyzeButton: '生成测试输出',
      compareMode: '对比模式',
      addTweet: '添加帖子',
      positiveSignals: '正向信号',
      negativeSignals: '负向信号',
      heatScore: '模拟汇总指数',
      suggestions: '测试数据说明',
      filterRisks: '策略信号',
    },
    simulator: {
      title: '排序模拟器',
      selectScenario: '选择场景',
      candidatePool: '候选池',
      filterStage: '过滤阶段',
      scoringStage: '评分阶段',
      finalRanking: '帖子排序',
      step: '步骤',
      of: '/',
      play: '播放',
      pause: '暂停',
      speed: '速度',
      filtered: '已过滤',
      inNetwork: '关注内',
      outOfNetwork: '关注外',
      networkUnknown: '网络关系未知',
      weightedScore: '加权分数',
      diversityScore: '多样性分数',
      finalScore: '最终分数',
    },
    weightLab: {
      title: '权重实验室',
      subtitle: '从公开默认值出发，查看确定性的排序变化',
      positiveWeights: '正向权重',
      negativeWeights: '负向权重',
      diversityParams: '多样性参数',
      oonParams: '内外网平衡',
      authorDiversityDecay: '作者多样性衰减',
      authorDiversityFloor: '作者多样性下限',
      oonWeightFactor: '关注外权重因子',
      resetToDefault: '恢复默认',
      savePreset: '保存预设',
      loadPreset: '加载预设',
      presetName: '预设名称',
      liveRanking: '实时排序',
    },
    history: {
      title: '分析历史',
      noHistory: '暂无历史记录',
      clearAll: '清除全部',
      single: '单条分析',
      compare: '对比分析',
      ranking: '排序模拟',
    },
  },
};

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const [language, setLanguageState] = useState<string>(() => getLanguage());
  const locale = language === 'zh' ? 'zh-CN' : 'en-US';
  const translations = DEFAULT_TRANSLATIONS[locale] || DEFAULT_TRANSLATIONS['en-US'];
  const loading = false;

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLanguage = useCallback((lang: string) => {
    setLanguageState(lang);
    saveLanguage(lang);
  }, []);

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const parts = key.split('.');
      let value: unknown = translations;

      for (const part of parts) {
        if (value && typeof value === 'object' && part in value) {
          value = (value as Record<string, unknown>)[part];
        } else {
          return fallback || key;
        }
      }

      return typeof value === 'string' ? value : fallback || key;
    },
    [translations]
  );

  const toggleLanguage = useCallback(() => {
    const newLang = language === 'en' ? 'zh' : 'en';
    setLanguage(newLang);
  }, [language, setLanguage]);

  return {
    language,
    setLanguage,
    toggleLanguage,
    t,
    loading,
    isZh: language === 'zh',
    isEn: language === 'en',
  };
}

interface I18nContextType {
  language: string;
  setLanguage: (lang: string) => void;
  toggleLanguage: () => void;
  t: (key: string, fallback?: string) => string;
  loading: boolean;
  isZh: boolean;
  isEn: boolean;
}

// eslint-disable-next-line react-refresh/only-export-components
export const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const i18n = useI18n();

  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTranslation() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useTranslation must be used within I18nProvider');
  }
  return context;
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePageTitle(titleEn: string, titleZh: string) {
  const { isZh } = useTranslation();

  useEffect(() => {
    const appName = isZh ? 'X 算法模拟器' : 'X Algorithm Simulator';
    const pageTitle = isZh ? titleZh : titleEn;
    document.title = pageTitle ? `${pageTitle} | ${appName}` : appName;
  }, [isZh, titleEn, titleZh]);
}
