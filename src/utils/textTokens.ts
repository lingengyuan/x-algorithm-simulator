export interface TextToken {
  marker?: '#' | '@';
  value: string;
}

const CJK_REGEX = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/;

export function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLocaleLowerCase('und');
}

/**
 * Deterministic fixture tokenizer for the public TokenSequence call sites used by mute and ads.
 * The upstream xai_post_text implementation is not included in the public checkout.
 */
export function tokenizePostText(text: string): TextToken[] {
  return [...text.matchAll(/([#@]?)([\p{Letter}\p{Number}_]+)/gu)].map((match) => ({
    marker: match[1] === '#' || match[1] === '@' ? match[1] : undefined,
    value: normalizeText(match[2]),
  }));
}

function tokenMatches(keyword: TextToken, candidate: TextToken): boolean {
  return keyword.value === candidate.value &&
    (!keyword.marker || keyword.marker === candidate.marker);
}

function tokenSequenceMatches(
  candidateTokens: readonly TextToken[],
  keywordTokens: readonly TextToken[]
): boolean {
  if (!keywordTokens.length || keywordTokens.length > candidateTokens.length) return false;
  return candidateTokens.some((_, start) =>
    keywordTokens.every((keyword, offset) => {
      const candidate = candidateTokens[start + offset];
      return candidate !== undefined && tokenMatches(keyword, candidate);
    })
  );
}

/**
 * Matches keyword phrases against candidate text or pre-tokenized sequences.
 * CJK phrases use normalized substring matching so compound words without spaces match reliably;
 * non-CJK phrases use exact token-sequence matching to avoid false substring hits.
 */
export function containsKeywordSequence(
  candidate: string | readonly TextToken[],
  keyword: string | readonly TextToken[]
): boolean {
  const keywordTokens = typeof keyword === 'string' ? tokenizePostText(keyword) : keyword;
  if (!keywordTokens.length) {
    if (typeof keyword === 'string') {
      const normalizedKw = normalizeText(keyword).trim();
      if (!normalizedKw || !CJK_REGEX.test(normalizedKw)) return false;
      const normalizedText = typeof candidate === 'string'
        ? normalizeText(candidate)
        : candidate.map((token) => `${token.marker ?? ''}${token.value}`).join(' ');
      return normalizedText.includes(normalizedKw);
    }
    return false;
  }

  const hasCjk = typeof keyword === 'string'
    ? CJK_REGEX.test(keyword)
    : keywordTokens.some((token) => CJK_REGEX.test(token.value));

  if (hasCjk) {
    if (typeof keyword === 'string' && typeof candidate === 'string') {
      return normalizeText(candidate).includes(normalizeText(keyword).trim());
    }
    const candidateTokens = typeof candidate === 'string' ? tokenizePostText(candidate) : candidate;
    if (keywordTokens.length === 1 && keywordTokens[0].marker) {
      const target = keywordTokens[0];
      return candidateTokens.some((token) =>
        token.marker === target.marker && token.value.includes(target.value)
      );
    }
    const joinedKeyword = keywordTokens.map((token) => token.value).join('');
    const joinedCandidate = typeof candidate === 'string'
      ? normalizeText(candidate)
      : candidateTokens.map((token) => token.value).join('');
    return joinedCandidate.includes(joinedKeyword);
  }

  const candidateTokens = typeof candidate === 'string' ? tokenizePostText(candidate) : candidate;
  return tokenSequenceMatches(candidateTokens, keywordTokens);
}
