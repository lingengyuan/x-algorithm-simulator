import type { AnalysisHistory, ViewerProfile, WeightConfig } from '@/core/types';
import { DEFAULT_WEIGHTS } from '@/data/defaultWeights';
import { createDefaultViewerProfile } from '@/data/mockTweets';

const STORAGE_KEYS = {
  HISTORY: 'x-simulator-history',
  WEIGHTS: 'x-simulator-weights',
  LANGUAGE: 'x-simulator-language',
  VIEWER_PROFILE: 'x-simulator-viewer-profile',
  ACTIVE_PRESET: 'x-simulator-active-preset',
} as const;

const MAX_HISTORY_ITEMS = 50;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidHistoryItem(value: unknown): value is AnalysisHistory {
  if (!isPlainObject(value)) return false;
  const { id, timestamp, type, input, result } = value;
  if (typeof id !== 'string' || !id) return false;
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return false;
  if (type !== 'single' && type !== 'compare' && type !== 'ranking') return false;
  const inputOk = isPlainObject(input) || (Array.isArray(input) && input.every(isPlainObject));
  const resultOk = isPlainObject(result) || (Array.isArray(result) && result.every(isPlainObject));
  return inputOk && resultOk;
}

function normalizeWeightConfig(raw: Record<string, unknown>): WeightConfig {
  const normalized: Record<string, number | boolean> = { ...DEFAULT_WEIGHTS };
  const defaultsRecord = DEFAULT_WEIGHTS as unknown as Record<string, number | boolean>;

  for (const [key, defaultValue] of Object.entries(defaultsRecord)) {
    const candidate = raw[key];
    if (typeof defaultValue === 'number' && typeof candidate === 'number' && Number.isFinite(candidate)) {
      normalized[key] = candidate;
    } else if (typeof defaultValue === 'boolean' && typeof candidate === 'boolean') {
      normalized[key] = candidate;
    }
  }

  if (
    typeof raw.postVideoWeight !== 'number' &&
    typeof raw.reactWithVideoWeight === 'number' &&
    Number.isFinite(raw.reactWithVideoWeight)
  ) {
    normalized.postVideoWeight = raw.reactWithVideoWeight;
  }

  return normalized as unknown as WeightConfig;
}

function normalizeViewerProfile(raw: unknown): ViewerProfile {
  const defaults = createDefaultViewerProfile();
  if (!isPlainObject(raw)) return defaults;

  const nsfwConsumption =
    raw.viewerNsfwConsumption === 'non_consumer' ||
    raw.viewerNsfwConsumption === 'some_consumer' ||
    raw.viewerNsfwConsumption === 'heavy_consumer'
      ? raw.viewerNsfwConsumption
      : defaults.viewerNsfwConsumption;

  return {
    followedAuthorIds: isStringArray(raw.followedAuthorIds) ? raw.followedAuthorIds : defaults.followedAuthorIds,
    blockedUsers: isStringArray(raw.blockedUsers) ? raw.blockedUsers : defaults.blockedUsers,
    mutedUsers: isStringArray(raw.mutedUsers) ? raw.mutedUsers : defaults.mutedUsers,
    mutedKeywords: isStringArray(raw.mutedKeywords) ? raw.mutedKeywords : defaults.mutedKeywords,
    understoodLanguages: isStringArray(raw.understoodLanguages) ? raw.understoodLanguages : defaults.understoodLanguages,
    viewerCountryCode: typeof raw.viewerCountryCode === 'string' && raw.viewerCountryCode.trim()
      ? raw.viewerCountryCode
      : defaults.viewerCountryCode,
    viewerAllowsSensitiveMedia: typeof raw.viewerAllowsSensitiveMedia === 'boolean'
      ? raw.viewerAllowsSensitiveMedia
      : defaults.viewerAllowsSensitiveMedia,
    viewerNsfwConsumption: nsfwConsumption,
    viewerFollowerCount: typeof raw.viewerFollowerCount === 'number' && Number.isFinite(raw.viewerFollowerCount) && raw.viewerFollowerCount >= 0
      ? raw.viewerFollowerCount
      : defaults.viewerFollowerCount,
    userAccountAgeSeconds: typeof raw.userAccountAgeSeconds === 'number' && Number.isFinite(raw.userAccountAgeSeconds) && raw.userAccountAgeSeconds >= 0
      ? raw.userAccountAgeSeconds
      : defaults.userAccountAgeSeconds,
    excludeVideos: typeof raw.excludeVideos === 'boolean' ? raw.excludeVideos : defaults.excludeVideos,
    topicIds: isStringArray(raw.topicIds) ? raw.topicIds : defaults.topicIds,
    likedTweetIds: isStringArray(raw.likedTweetIds) ? raw.likedTweetIds : defaults.likedTweetIds,
    notInterestedTweetIds: isStringArray(raw.notInterestedTweetIds) ? raw.notInterestedTweetIds : defaults.notInterestedTweetIds,
    likedAuthorIds: isStringArray(raw.likedAuthorIds) ? raw.likedAuthorIds : defaults.likedAuthorIds,
    notInterestedAuthorIds: isStringArray(raw.notInterestedAuthorIds) ? raw.notInterestedAuthorIds : defaults.notInterestedAuthorIds,
    likedTopicIds: isStringArray(raw.likedTopicIds) ? raw.likedTopicIds : defaults.likedTopicIds,
    notInterestedTopicIds: isStringArray(raw.notInterestedTopicIds) ? raw.notInterestedTopicIds : defaults.notInterestedTopicIds,
  };
}

// History storage
export function getHistory(): AnalysisHistory[] {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (!data) return [];
    const parsed: unknown = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidHistoryItem);
  } catch {
    return [];
  }
}

export function saveHistory(history: AnalysisHistory): void {
  try {
    let histories = getHistory();
    histories.unshift(history);

    if (histories.length > MAX_HISTORY_ITEMS) {
      histories = histories.slice(0, MAX_HISTORY_ITEMS);
    }

    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(histories));
  } catch (error) {
    console.error('Failed to save history:', error);
  }
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.HISTORY);
  } catch (error) {
    console.error('Failed to clear history:', error);
  }
}

export function deleteHistoryItem(id: string): void {
  try {
    const histories = getHistory().filter((item) => item.id !== id);
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(histories));
  } catch (error) {
    console.error('Failed to delete history item:', error);
  }
}

// Weight presets storage
export function getSavedWeights(): Record<string, WeightConfig> {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.WEIGHTS);
    if (!data) return {};
    const parsed: unknown = JSON.parse(data);
    if (!isPlainObject(parsed)) return {};

    const validated: Record<string, WeightConfig> = {};
    for (const [name, value] of Object.entries(parsed)) {
      if (isPlainObject(value)) {
        validated[name] = normalizeWeightConfig(value);
      }
    }
    return validated;
  } catch {
    return {};
  }
}

export function saveWeightPreset(name: string, weights: WeightConfig): void {
  try {
    const presets = getSavedWeights();
    presets[name] = normalizeWeightConfig(weights as unknown as Record<string, unknown>);
    localStorage.setItem(STORAGE_KEYS.WEIGHTS, JSON.stringify(presets));
  } catch (error) {
    console.error('Failed to save weight preset:', error);
  }
}

export function deleteWeightPreset(name: string): void {
  try {
    const presets = getSavedWeights();
    delete presets[name];
    localStorage.setItem(STORAGE_KEYS.WEIGHTS, JSON.stringify(presets));
  } catch (error) {
    console.error('Failed to delete weight preset:', error);
  }
}

export function getActivePresetName(): string | null {
  try {
    const value = localStorage.getItem(STORAGE_KEYS.ACTIVE_PRESET);
    return value && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export function saveActivePresetName(name: string | null): void {
  try {
    if (name && name.trim()) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PRESET, name);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_PRESET);
    }
  } catch (error) {
    console.error('Failed to save active preset name:', error);
  }
}

export function getViewerProfile(): ViewerProfile {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.VIEWER_PROFILE);
    if (!data) return createDefaultViewerProfile();
    const parsed: unknown = JSON.parse(data);
    return normalizeViewerProfile(parsed);
  } catch {
    return createDefaultViewerProfile();
  }
}

export function saveViewerProfile(profile: ViewerProfile): void {
  try {
    const normalized = normalizeViewerProfile(profile);
    localStorage.setItem(STORAGE_KEYS.VIEWER_PROFILE, JSON.stringify(normalized));
  } catch (error) {
    console.error('Failed to save viewer profile:', error);
  }
}

export function clearViewerProfile(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.VIEWER_PROFILE);
  } catch (error) {
    console.error('Failed to clear viewer profile:', error);
  }
}

// Language preference
export function getLanguage(): 'en' | 'zh' {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (stored === 'en' || stored === 'zh') return stored;
    if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
      return 'zh';
    }
    return 'en';
  } catch {
    return 'en';
  }
}

export function setLanguage(lang: string): void {
  try {
    const normalized = lang === 'zh' ? 'zh' : 'en';
    localStorage.setItem(STORAGE_KEYS.LANGUAGE, normalized);
  } catch (error) {
    console.error('Failed to save language:', error);
  }
}

// Generate unique ID
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}
