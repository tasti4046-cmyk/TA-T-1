import type { QuranAyah, TarteelMistakeEntry, TarteelReviewCard, TarteelStrength } from '../types/app';
import { stripArabicDiacritics } from './arabicText';

export type TarteelMaskMode =
  | 'none'
  | 'p25'
  | 'p50'
  | 'p75'
  | 'full'
  | 'first_letter'
  | 'last_word'
  | 'blind';

export type MatchedWordStatus = 'matched' | 'missed' | 'pending';

export interface MatchedWord {
  index: number;
  text: string;
  normalized: string;
  status: MatchedWordStatus;
}

export interface RecitationMatchResult {
  words: MatchedWord[];
  matchedCount: number;
  missedCount: number;
  pendingCount: number;
  accuracyPercent: number;
}

export interface TajwidCue {
  wordIndex: number;
  word: string;
  rules: ('Med' | 'Gunne' | 'Kalkale' | 'İdgam/İklab' | 'Vakf')[];
}

export function normalizeArabicWord(word: string): string {
  return stripArabicDiacritics(word)
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF]/g, '')
    .trim();
}

export function splitArabicWords(arabicText: string): string[] {
  return arabicText
    .replace(/[۝۞ۖۗۘۙۚۛۜ]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && normalizeArabicWord(w).length > 0);
}

function wordsLikelyMatch(targetNorm: string, spokenNorm: string): boolean {
  if (!targetNorm || !spokenNorm) return false;
  if (targetNorm === spokenNorm) return true;

  // Strip Arabic definite article ال before comparing roots so الرحمن !== الرحيم
  const stripAl = (w: string) => (w.startsWith('ال') && w.length >= 4 ? w.slice(2) : w);
  const tRoot = stripAl(targetNorm);
  const sRoot = stripAl(spokenNorm);
  if (tRoot === sRoot) return true;

  // Allow tiny spelling differences only (e.g. الرحمن vs الرحمان -> 1 char difference in 5+ chars)
  const longer = Math.max(tRoot.length, sRoot.length);
  const shorter = Math.min(tRoot.length, sRoot.length);
  if (longer < 4 || longer - shorter > 1) return false;

  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < tRoot.length && j < sRoot.length) {
    if (tRoot[i] === sRoot[j]) {
      i += 1;
      j += 1;
    } else {
      diffs += 1;
      if (diffs > 1) return false;
      if (tRoot.length > sRoot.length) i += 1;
      else if (sRoot.length > tRoot.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  diffs += tRoot.length - i + (sRoot.length - j);
  // Only allow single insertion/deletion (e.g., dagger alif written as ا), not consonant substitution like م vs ن
  if (tRoot.length === sRoot.length && diffs > 0) return false;
  return diffs <= 1;
}

/**
 * Aligns spoken Arabic transcript tokens against target ayah words in order.
 * Applies hamza/alif-maqsura/ta-marbuta/hareke normalization and false-positive guard.
 */
export function matchRecitedWords(
  targetArabic: string,
  spokenTranscript: string,
  falsePositiveIgnoredIndices: number[] = []
): RecitationMatchResult {
  const targetTokens = splitArabicWords(targetArabic);
  const spokenTokens = splitArabicWords(spokenTranscript).map(normalizeArabicWord).filter(Boolean);
  const ignoredSet = new Set(falsePositiveIgnoredIndices);

  if (targetTokens.length === 0) {
    return { words: [], matchedCount: 0, missedCount: 0, pendingCount: 0, accuracyPercent: 0 };
  }

  let spokenCursor = 0;
  let lastMatchedIdx = -1;
  const statuses: MatchedWordStatus[] = new Array(targetTokens.length).fill('pending');

  for (let i = 0; i < targetTokens.length; i += 1) {
    if (ignoredSet.has(i)) {
      statuses[i] = 'matched';
      if (i > lastMatchedIdx) lastMatchedIdx = i;
      continue;
    }
    const targetNorm = normalizeArabicWord(targetTokens[i]);
    if (!targetNorm) continue;

    let foundAt = -1;
    const limit = Math.min(spokenTokens.length, spokenCursor + 4);
    for (let j = spokenCursor; j < limit; j += 1) {
      if (wordsLikelyMatch(targetNorm, spokenTokens[j])) {
        foundAt = j;
        break;
      }
    }

    if (foundAt !== -1) {
      statuses[i] = 'matched';
      spokenCursor = foundAt + 1;
      lastMatchedIdx = i;
    }
  }

  if (lastMatchedIdx >= 0) {
    for (let i = 0; i < lastMatchedIdx; i += 1) {
      if (statuses[i] === 'pending') {
        statuses[i] = 'missed';
      }
    }
  }

  const words: MatchedWord[] = targetTokens.map((text, index) => ({
    index,
    text,
    normalized: normalizeArabicWord(text),
    status: statuses[index],
  }));

  const matchedCount = words.filter((w) => w.status === 'matched').length;
  const missedCount = words.filter((w) => w.status === 'missed').length;
  const pendingCount = words.filter((w) => w.status === 'pending').length;
  const evaluated = matchedCount + missedCount;
  const accuracyPercent =
    evaluated > 0 ? Math.round((matchedCount / targetTokens.length) * 100) : 0;

  return { words, matchedCount, missedCount, pendingCount, accuracyPercent };
}

/**
 * Detects whether the spoken transcript appears to jump ahead to a different ayah inside the surah.
 */
export function detectAyahJump(
  ayahs: QuranAyah[],
  currentIdx: number,
  spokenTranscript: string
): { jumpedToIdx: number; ayahNumber: number } | null {
  const spokenNorm = splitArabicWords(spokenTranscript).map(normalizeArabicWord).filter(Boolean);
  if (spokenNorm.length < 2) return null;
  const spokenSet = new Set(spokenNorm);

  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < ayahs.length; i += 1) {
    if (i === currentIdx) continue;
    const words = splitArabicWords(ayahs[i].arabic).map(normalizeArabicWord).filter(Boolean);
    if (words.length < 2) continue;
    let hits = 0;
    for (const w of words) {
      if (spokenSet.has(w)) hits += 1;
    }
    const ratio = hits / words.length;
    if (hits >= 2 && ratio >= 0.6 && ratio > bestScore) {
      bestScore = ratio;
      bestIdx = i;
    }
  }

  if (bestIdx >= 0 && Math.abs(bestIdx - currentIdx) >= 2) {
    return { jumpedToIdx: bestIdx, ayahNumber: ayahs[bestIdx].numberInSurah };
  }
  return null;
}

const COMMON_MUTESHABIH_PATTERNS = [
  { norm: 'الرحمنالرحيم', note: '“Er-Rahmânir-Rahîm” kalıbı Fâtiha, Bakara, Neml ve Haşr sûrelerinde tekrarlanır.' },
  { norm: 'الحمدلله', note: '“Elhamdülillâh” başlangıcı Fâtiha, En’âm, Kehf, Sebe ve Fâtır sûrelerinde ortaktır.' },
  { norm: 'قلعوذبرب', note: '“Kul eûzü bi-Rabbi…” kalıbı Felak ve Nâs (Muavvizeteyn) sûrelerinde benzer başlar.' },
  { norm: 'اناانزلناه', note: 'Kadir ve Duhân sûrelerinde indirme vurgulu benzer ayet başlangıçları vardır.' },
  { norm: 'قلالله', note: 'İhlâs ve Kâfirûn gibi Kul-sûrelerinde ilk kelime benzerliğini ayırt ediniz.' },
];

export function detectMuteshabihHint(arabicText: string): string | null {
  const compact = normalizeArabicWord(arabicText).replace(/\s+/g, '');
  for (const p of COMMON_MUTESHABIH_PATTERNS) {
    if (compact.includes(p.norm)) return p.note;
  }
  return null;
}

/**
 * Deterministic progressive masking (25% / 50% / 75% / 100% / first_letter / last_word / blind).
 */
export function shouldMaskWordAtIndex(
  index: number,
  totalWords: number,
  mode: TarteelMaskMode
): boolean {
  if (mode === 'none') return false;
  if (mode === 'full' || mode === 'blind') return true;
  if (mode === 'first_letter') return true;
  if (mode === 'last_word') return index < totalWords - 1;
  // Progressive percentages using even modular spacing
  const ratio = mode === 'p25' ? 0.25 : mode === 'p50' ? 0.5 : 0.75;
  const countToHide = Math.max(1, Math.round(totalWords * ratio));
  if (countToHide >= totalWords) return true;
  const step = totalWords / countToHide;
  for (let k = 0; k < countToHide; k += 1) {
    if (Math.min(totalWords - 1, Math.floor(k * step)) === index) return true;
  }
  return false;
}

export function maskArabicWord(
  word: string,
  index: number,
  totalWords: number,
  mode: TarteelMaskMode,
  revealed: boolean
): string {
  if (revealed || mode === 'none') return word;
  if (!shouldMaskWordAtIndex(index, totalWords, mode)) return word;
  if (mode === 'first_letter') {
    const stripped = stripArabicDiacritics(word).trim();
    return `${stripped.slice(0, 1) || word.slice(0, 1)}•••`;
  }
  if (mode === 'blind') return '•••';
  const cleanLen = Math.max(2, Math.min(6, normalizeArabicWord(word).length));
  return 'ـ'.repeat(cleanLen);
}

/**
 * Heuristic tajwid cue scanner for visual coaching badges.
 */
export function scanTajwidCues(arabicText: string): TajwidCue[] {
  const words = arabicText.split(/\s+/).filter(Boolean);
  const cues: TajwidCue[] = [];

  words.forEach((word, idx) => {
    const rules = new Set<TajwidCue['rules'][number]>();
    if (/[ٰٓ]|ا(?=[ء-ي])|ُو|ِي/.test(word)) {
      if (/[ٰٓ]|َ[اٱ]|ُ[وۥ]|ِ[يۦ]/.test(word)) rules.add('Med');
    }
    if (/[نم]ّ/.test(word)) rules.add('Gunne');
    if (/[قطبجد]ْ/.test(word)) rules.add('Kalkale');
    if (/نْ|ً|ٍ|ٌ/.test(word)) rules.add('İdgam/İklab');
    if (/[ۖۗۘۙۚۛ]/.test(word)) rules.add('Vakf');

    if (rules.size > 0) {
      cues.push({ wordIndex: idx, word, rules: Array.from(rules) });
    }
  });

  return cues;
}

export function buildRabtPairs(
  ayahs: QuranAyah[]
): { fromAyah: number; toAyah: number; endWord: string; startWord: string }[] {
  const pairs: { fromAyah: number; toAyah: number; endWord: string; startWord: string }[] = [];
  for (let i = 0; i < ayahs.length - 1; i += 1) {
    const aWords = splitArabicWords(ayahs[i].arabic);
    const bWords = splitArabicWords(ayahs[i + 1].arabic);
    if (aWords.length > 0 && bWords.length > 0) {
      pairs.push({
        fromAyah: ayahs[i].numberInSurah,
        toAyah: ayahs[i + 1].numberInSurah,
        endWord: aWords[aWords.length - 1],
        startWord: bWords[0],
      });
    }
  }
  return pairs;
}

export function shuffleWordsDeterministic(words: string[], seed = 7): string[] {
  const copy = [...words];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = (seed * (i + 3) + 17) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function computeReadingWpm(matchedWords: number, elapsedSeconds: number): number {
  if (matchedWords <= 0 || elapsedSeconds < 2) return 0;
  return Math.round((matchedWords / elapsedSeconds) * 60);
}

export function computeRmsLevel(samples: Float32Array | number[]): number {
  if (!samples || samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumSq += samples[i] * samples[i];
  }
  return Math.min(1, Math.max(0, Math.sqrt(sumSq / samples.length)));
}

export function applyNoiseGate(rmsLevel: number, noiseFloor: number, enabled: boolean): number {
  if (!enabled) return rmsLevel;
  return rmsLevel < noiseFloor ? 0 : rmsLevel;
}

export function isVoiceActive(rmsLevel: number, noiseFloor: number, margin = 0.018): boolean {
  return rmsLevel >= Math.max(0.015, noiseFloor + margin);
}

export function isLowMicSignal(rmsLevel: number, vadActive: boolean): boolean {
  return !vadActive && rmsLevel > 0.002 && rmsLevel < 0.018;
}

export function scheduleTarteelReview(
  existing: TarteelReviewCard | undefined,
  surahNumber: number,
  ayahNumber: number,
  strength: TarteelStrength,
  nowDate = new Date()
): TarteelReviewCard {
  const prevInterval = existing?.intervalDays || 1;
  const prevReps = existing?.reps || 0;
  const prevLapses = existing?.lapses || 0;

  let nextIntervalDays = 1;
  let nextReps = prevReps + 1;
  let nextLapses = prevLapses;

  if (strength === 'zayif') {
    nextIntervalDays = 1;
    nextReps = 0;
    nextLapses = prevLapses + 1;
  } else if (strength === 'orta') {
    nextIntervalDays = existing ? Math.max(2, Math.round(prevInterval * 1.6)) : 3;
  } else {
    nextIntervalDays = existing ? Math.max(5, Math.round(prevInterval * 2.4)) : 7;
  }

  const nextReviewDate = new Date(nowDate.getTime() + nextIntervalDays * 86_400_000);

  return {
    refKey: `${surahNumber}:${ayahNumber}`,
    surahNumber,
    ayahNumber,
    strength,
    intervalDays: nextIntervalDays,
    reps: nextReps,
    lapses: nextLapses,
    lastReviewedAt: nowDate.toISOString(),
    nextReviewAt: nextReviewDate.toISOString(),
  };
}

export function computeHifzProgress(
  cards: Record<string, TarteelReviewCard>,
  totalAyahs: number,
  nowMs = Date.now()
): {
  strongCount: number;
  mediumCount: number;
  weakCount: number;
  dueCount: number;
  overdueCount: number;
  progressPercent: number;
} {
  const list = Object.values(cards);
  const strongCount = list.filter((c) => c.strength === 'saglam').length;
  const mediumCount = list.filter((c) => c.strength === 'orta').length;
  const weakCount = list.filter((c) => c.strength === 'zayif').length;
  const dueCount = list.filter((c) => new Date(c.nextReviewAt).getTime() <= nowMs).length;
  const overdueCount = list.filter(
    (c) => new Date(c.nextReviewAt).getTime() + 86_400_000 < nowMs
  ).length;

  const denom = Math.max(1, totalAyahs);
  const weighted = strongCount + mediumCount * 0.5 + weakCount * 0.15;
  const progressPercent = Math.min(100, Math.round((weighted / denom) * 100));

  return { strongCount, mediumCount, weakCount, dueCount, overdueCount, progressPercent };
}

export function buildSurahHeatmapScores(
  cards: Record<string, TarteelReviewCard>,
  memorizedSurahs: number[],
  surahCounts: { number: number; ayahCount: number }[]
): { number: number; score: number; reviewedCount: number; memorized: boolean }[] {
  const bySurah = new Map<number, TarteelReviewCard[]>();
  Object.values(cards).forEach((c) => {
    const arr = bySurah.get(c.surahNumber) || [];
    arr.push(c);
    bySurah.set(c.surahNumber, arr);
  });
  const memSet = new Set(memorizedSurahs);

  return surahCounts.map((s) => {
    const list = bySurah.get(s.number) || [];
    const memorized = memSet.has(s.number);
    const weighted = list.reduce(
      (sum, c) => sum + (c.strength === 'saglam' ? 1 : c.strength === 'orta' ? 0.5 : 0.2),
      0
    );
    const score = memorized
      ? 100
      : Math.min(100, Math.round((weighted / Math.max(1, s.ayahCount)) * 100));
    return { number: s.number, score, reviewedCount: list.length, memorized };
  });
}

export function exportMistakesText(mistakes: TarteelMistakeEntry[]): string {
  if (mistakes.length === 0) return 'Gönüllere Şifa — Ezber Hata Defteri\nKayıtlı hata yok.';
  const lines = [
    'Gönüllere Şifa — Ezber Hata Defteri',
    `Dışa Aktarım Tarihi: ${new Date().toLocaleString('tr-TR')}`,
    '---',
    ...mistakes.map(
      (m, i) =>
        `${i + 1}. ${m.surahName} Sûresi (${m.surahNumber}:${m.ayahNumber})${
          m.wordText ? ` | Kelime: ${m.wordText}` : ''
        } | ${m.reason}`
    ),
  ];
  return lines.join('\n');
}
