import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ServedHistoryEntry,
  TweetCandidate,
  TweetInput,
  ViewerProfile,
  WeightConfig,
} from '@/core/types';
import { areWeightsEqual, DEFAULT_WEIGHTS } from '@/data/defaultWeights';
import { createCustomTweetCandidate, createDefaultViewerProfile } from '@/data/mockTweets';
import {
  clearViewerProfile,
  deleteWeightPreset,
  getActivePresetName,
  getSavedWeights,
  getViewerProfile,
  saveActivePresetName,
  saveViewerProfile,
  saveWeightPreset,
} from '@/utils/storage';

// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_DRAFT_INPUT: TweetInput = {
  content: '',
  hasMedia: 'none',
  authorType: 'normal',
  followerCount: 10000,
};

function addUnique(list: readonly string[], items: readonly string[]): string[] {
  const next = [...list];
  for (const item of items) {
    if (item && !next.includes(item)) {
      next.push(item);
    }
  }
  return next;
}

function removeAll(list: readonly string[], items: readonly string[]): string[] {
  if (items.length === 0) return [...list];
  const excluded = new Set(items);
  return list.filter((item) => !excluded.has(item));
}

function toggleItem(list: readonly string[], item: string): string[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

function loadInitialSimulatorWeights(): {
  weights: WeightConfig;
  savedPresets: Record<string, WeightConfig>;
  activePresetName: string | null;
} {
  const savedPresets = getSavedWeights();
  const storedName = getActivePresetName();
  if (storedName && storedName in savedPresets) {
    return {
      weights: { ...DEFAULT_WEIGHTS, ...savedPresets[storedName] },
      savedPresets,
      activePresetName: storedName,
    };
  }
  return {
    weights: { ...DEFAULT_WEIGHTS },
    savedPresets,
    activePresetName: null,
  };
}

export interface SimulatorContextValue {
  weights: WeightConfig;
  baselineWeights: WeightConfig;
  savedPresets: Record<string, WeightConfig>;
  activePresetName: string | null;
  isWeightsModified: boolean;
  viewerProfile: ViewerProfile;
  customTweets: TweetCandidate[];
  disabledFilterIds: string[];
  seenTweetIds: string[];
  servedHistory: ServedHistoryEntry[];
  feedRound: number;
  draftInput: TweetInput;
  setWeights: (next: WeightConfig | ((prev: WeightConfig) => WeightConfig)) => void;
  updateWeight: (key: keyof WeightConfig, value: number | boolean) => void;
  resetWeights: () => void;
  pinBaselineWeights: () => void;
  resetBaselineWeights: () => void;
  savePreset: (name: string) => void;
  loadPreset: (name: string) => void;
  deletePreset: (name: string) => void;
  updateViewerProfile: (partial: Partial<ViewerProfile>) => void;
  resetViewerProfile: () => void;
  toggleLikeTweet: (tweet: TweetCandidate) => void;
  markNotInterested: (tweet: TweetCandidate) => void;
  toggleFollowAuthor: (authorId: string) => void;
  toggleMuteAuthor: (authorId: string) => void;
  toggleBlockAuthor: (authorId: string) => void;
  addMutedKeyword: (keyword: string) => void;
  removeMutedKeyword: (keyword: string) => void;
  injectCustomTweet: (input: TweetInput) => TweetCandidate;
  removeCustomTweet: (id: string) => void;
  clearCustomTweets: () => void;
  toggleFilter: (filterId: string) => void;
  resetFilters: () => void;
  advanceFeedRound: (shownTweets: TweetCandidate[]) => void;
  resetFeedSession: () => void;
  setDraftInput: (input: TweetInput) => void;
}

const SimulatorContext = createContext<SimulatorContextValue | null>(null);

export function SimulatorProvider({ children }: { children: ReactNode }) {
  const [initialWeightState] = useState(loadInitialSimulatorWeights);

  const [weights, setWeightsState] = useState<WeightConfig>(initialWeightState.weights);
  const [baselineWeights, setBaselineWeights] = useState<WeightConfig>(() => ({
    ...DEFAULT_WEIGHTS,
  }));
  const [savedPresets, setSavedPresets] = useState<Record<string, WeightConfig>>(
    initialWeightState.savedPresets
  );
  const [activePresetName, setActivePresetName] = useState<string | null>(
    initialWeightState.activePresetName
  );
  const [viewerProfile, setViewerProfile] = useState<ViewerProfile>(
    () => getViewerProfile() ?? createDefaultViewerProfile()
  );
  const [customTweets, setCustomTweets] = useState<TweetCandidate[]>([]);
  const [disabledFilterIds, setDisabledFilterIds] = useState<string[]>([]);
  const [seenTweetIds, setSeenTweetIds] = useState<string[]>([]);
  const [servedHistory, setServedHistory] = useState<ServedHistoryEntry[]>([]);
  const [feedRound, setFeedRound] = useState<number>(1);
  const [draftInput, setDraftInput] = useState<TweetInput>(() => ({ ...DEFAULT_DRAFT_INPUT }));

  const customTweetSeqRef = useRef(0);

  const isWeightsModified = useMemo(
    () => !areWeightsEqual(weights, DEFAULT_WEIGHTS),
    [weights]
  );

  const setWeights = useCallback(
    (next: WeightConfig | ((prev: WeightConfig) => WeightConfig)) => {
      setWeightsState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        return { ...DEFAULT_WEIGHTS, ...resolved };
      });
      setActivePresetName(null);
      saveActivePresetName(null);
    },
    []
  );

  const updateWeight = useCallback((key: keyof WeightConfig, value: number | boolean) => {
    setWeightsState((prev) => ({
      ...prev,
      [key]: value,
    }));
    setActivePresetName(null);
    saveActivePresetName(null);
  }, []);

  const resetWeights = useCallback(() => {
    setWeightsState({ ...DEFAULT_WEIGHTS });
    setActivePresetName(null);
    saveActivePresetName(null);
  }, []);

  const pinBaselineWeights = useCallback(() => {
    setBaselineWeights({ ...weights });
  }, [weights]);

  const resetBaselineWeights = useCallback(() => {
    setBaselineWeights({ ...DEFAULT_WEIGHTS });
  }, []);

  const savePreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const snapshot = { ...DEFAULT_WEIGHTS, ...weights };
      saveWeightPreset(trimmed, snapshot);
      saveActivePresetName(trimmed);
      setSavedPresets((prev) => ({
        ...prev,
        [trimmed]: snapshot,
      }));
      setActivePresetName(trimmed);
    },
    [weights]
  );

  const loadPreset = useCallback(
    (name: string) => {
      const preset = savedPresets[name];
      if (!preset) return;
      setWeightsState({ ...DEFAULT_WEIGHTS, ...preset });
      setActivePresetName(name);
      saveActivePresetName(name);
    },
    [savedPresets]
  );

  const deletePreset = useCallback(
    (name: string) => {
      deleteWeightPreset(name);
      setSavedPresets((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
      if (activePresetName === name) {
        setActivePresetName(null);
        saveActivePresetName(null);
      }
    },
    [activePresetName]
  );

  const applyViewerUpdate = useCallback((updater: (prev: ViewerProfile) => ViewerProfile) => {
    setViewerProfile((prev) => {
      const next = updater(prev);
      saveViewerProfile(next);
      return next;
    });
  }, []);

  const updateViewerProfile = useCallback(
    (partial: Partial<ViewerProfile>) => {
      applyViewerUpdate((prev) => ({ ...prev, ...partial }));
    },
    [applyViewerUpdate]
  );

  const resetViewerProfile = useCallback(() => {
    clearViewerProfile();
    setViewerProfile(createDefaultViewerProfile());
  }, []);

  const toggleLikeTweet = useCallback(
    (tweet: TweetCandidate) => {
      applyViewerUpdate((prev) => {
        const alreadyLiked = prev.likedTweetIds.includes(tweet.id);
        if (alreadyLiked) {
          return {
            ...prev,
            likedTweetIds: prev.likedTweetIds.filter((id) => id !== tweet.id),
          };
        }
        const topics = tweet.filteredTopicIds ?? [];
        return {
          ...prev,
          likedTweetIds: addUnique(prev.likedTweetIds, [tweet.id]),
          likedAuthorIds: addUnique(prev.likedAuthorIds, [tweet.authorId]),
          likedTopicIds: addUnique(prev.likedTopicIds, topics),
          notInterestedTweetIds: removeAll(prev.notInterestedTweetIds, [tweet.id]),
          notInterestedAuthorIds: removeAll(prev.notInterestedAuthorIds, [tweet.authorId]),
          notInterestedTopicIds: removeAll(prev.notInterestedTopicIds, topics),
        };
      });
    },
    [applyViewerUpdate]
  );

  const markNotInterested = useCallback(
    (tweet: TweetCandidate) => {
      applyViewerUpdate((prev) => {
        const topics = tweet.filteredTopicIds ?? [];
        return {
          ...prev,
          notInterestedTweetIds: addUnique(prev.notInterestedTweetIds, [tweet.id]),
          notInterestedAuthorIds: addUnique(prev.notInterestedAuthorIds, [tweet.authorId]),
          notInterestedTopicIds: addUnique(prev.notInterestedTopicIds, topics),
          likedTweetIds: removeAll(prev.likedTweetIds, [tweet.id]),
          likedAuthorIds: removeAll(prev.likedAuthorIds, [tweet.authorId]),
          likedTopicIds: removeAll(prev.likedTopicIds, topics),
        };
      });
    },
    [applyViewerUpdate]
  );

  const toggleFollowAuthor = useCallback(
    (authorId: string) => {
      applyViewerUpdate((prev) => ({
        ...prev,
        followedAuthorIds: toggleItem(prev.followedAuthorIds, authorId),
      }));
    },
    [applyViewerUpdate]
  );

  const toggleMuteAuthor = useCallback(
    (authorId: string) => {
      applyViewerUpdate((prev) => ({
        ...prev,
        mutedUsers: toggleItem(prev.mutedUsers, authorId),
      }));
    },
    [applyViewerUpdate]
  );

  const toggleBlockAuthor = useCallback(
    (authorId: string) => {
      applyViewerUpdate((prev) => ({
        ...prev,
        blockedUsers: toggleItem(prev.blockedUsers, authorId),
      }));
    },
    [applyViewerUpdate]
  );

  const addMutedKeyword = useCallback(
    (keyword: string) => {
      const trimmed = keyword.trim();
      if (!trimmed) return;
      applyViewerUpdate((prev) => {
        const exists = prev.mutedKeywords.some(
          (entry) => entry.toLowerCase() === trimmed.toLowerCase()
        );
        if (exists) return prev;
        return {
          ...prev,
          mutedKeywords: [...prev.mutedKeywords, trimmed],
        };
      });
    },
    [applyViewerUpdate]
  );

  const removeMutedKeyword = useCallback(
    (keyword: string) => {
      applyViewerUpdate((prev) => ({
        ...prev,
        mutedKeywords: prev.mutedKeywords.filter((entry) => entry !== keyword),
      }));
    },
    [applyViewerUpdate]
  );

  const injectCustomTweet = useCallback(
    (input: TweetInput): TweetCandidate => {
      const seq = customTweetSeqRef.current;
      customTweetSeqRef.current += 1;
      const candidate = createCustomTweetCandidate(input, viewerProfile, seq);
      setCustomTweets((prev) => [candidate, ...prev]);
      return candidate;
    },
    [viewerProfile]
  );

  const removeCustomTweet = useCallback((id: string) => {
    setCustomTweets((prev) => prev.filter((tweet) => tweet.id !== id));
  }, []);

  const clearCustomTweets = useCallback(() => {
    setCustomTweets([]);
  }, []);

  const toggleFilter = useCallback((filterId: string) => {
    setDisabledFilterIds((prev) => toggleItem(prev, filterId));
  }, []);

  const resetFilters = useCallback(() => {
    setDisabledFilterIds([]);
  }, []);

  const advanceFeedRound = useCallback((shownTweets: TweetCandidate[]) => {
    const shownIds = shownTweets.map((tweet) => tweet.id);
    if (shownIds.length > 0) {
      setSeenTweetIds((prev) => addUnique(prev, shownIds));
      setServedHistory((prev) => [
        ...prev,
        {
          entityType: 'post',
          items: shownTweets.map((tweet) => ({
            tweetId: tweet.id,
            ...(tweet.originalTweetId ? { sourceTweetId: tweet.originalTweetId } : {}),
          })),
          servedAt: Date.now(),
        },
      ]);
    }
    setFeedRound((prev) => prev + 1);
  }, []);

  const resetFeedSession = useCallback(() => {
    setSeenTweetIds([]);
    setServedHistory([]);
    setFeedRound(1);
  }, []);

  const value = useMemo<SimulatorContextValue>(
    () => ({
      weights,
      baselineWeights,
      savedPresets,
      activePresetName,
      isWeightsModified,
      viewerProfile,
      customTweets,
      disabledFilterIds,
      seenTweetIds,
      servedHistory,
      feedRound,
      draftInput,
      setWeights,
      updateWeight,
      resetWeights,
      pinBaselineWeights,
      resetBaselineWeights,
      savePreset,
      loadPreset,
      deletePreset,
      updateViewerProfile,
      resetViewerProfile,
      toggleLikeTweet,
      markNotInterested,
      toggleFollowAuthor,
      toggleMuteAuthor,
      toggleBlockAuthor,
      addMutedKeyword,
      removeMutedKeyword,
      injectCustomTweet,
      removeCustomTweet,
      clearCustomTweets,
      toggleFilter,
      resetFilters,
      advanceFeedRound,
      resetFeedSession,
      setDraftInput,
    }),
    [
      weights,
      baselineWeights,
      savedPresets,
      activePresetName,
      isWeightsModified,
      viewerProfile,
      customTweets,
      disabledFilterIds,
      seenTweetIds,
      servedHistory,
      feedRound,
      draftInput,
      setWeights,
      updateWeight,
      resetWeights,
      pinBaselineWeights,
      resetBaselineWeights,
      savePreset,
      loadPreset,
      deletePreset,
      updateViewerProfile,
      resetViewerProfile,
      toggleLikeTweet,
      markNotInterested,
      toggleFollowAuthor,
      toggleMuteAuthor,
      toggleBlockAuthor,
      addMutedKeyword,
      removeMutedKeyword,
      injectCustomTweet,
      removeCustomTweet,
      clearCustomTweets,
      toggleFilter,
      resetFilters,
      advanceFeedRound,
      resetFeedSession,
    ]
  );

  return <SimulatorContext.Provider value={value}>{children}</SimulatorContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSimulator(): SimulatorContextValue {
  const context = useContext(SimulatorContext);
  if (!context) {
    throw new Error('useSimulator must be used within SimulatorProvider');
  }
  return context;
}
