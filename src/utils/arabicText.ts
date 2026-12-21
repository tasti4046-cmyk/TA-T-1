// Arabic Unicode text engineering utilities for Quran search, normalization & integrity checks

const ARABIC_DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g;
const ARABIC_LETTER_REGEX = /[\u0621-\u064A\u0671]/;
const TATWEEL_REGEX = /\u0640/g;

export function stripArabicDiacritics(input: string): string {
  return (input || '').replace(ARABIC_DIACRITICS_REGEX, '').replace(TATWEEL_REGEX, '');
}

export function normalizeArabicSearch(input: string): string {
  return stripArabicDiacritics(input)
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627') // آ أ إ ٱ -> ا
    .replace(/\u0649/g, '\u064A') // ى -> ي
    .replace(/\u0629/g, '\u0647') // ة -> ه
    .replace(/\u0624/g, '\u0648') // ؤ -> و
    .replace(/\u0626/g, '\u064A') // ئ -> ي
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const ARABIC_DIACRITICS_TEST_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/;

export function hasTashkeel(input: string): boolean {
  return ARABIC_DIACRITICS_TEST_REGEX.test(input || '');
}

export function countArabicWords(input: string): number {
  const cleaned = (input || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter((token) => ARABIC_LETTER_REGEX.test(token)).length;
}

export interface ArabicIntegrityReport {
  valid: boolean;
  totalAyahs: number;
  withDiacritics: number;
  diacriticRatio: number;
  totalArabicWords: number;
  issues: string[];
}

export function validateArabicIntegrity(
  ayahs: { numberInSurah: number; arabic: string }[]
): ArabicIntegrityReport {
  const issues: string[] = [];
  let withDiacritics = 0;
  let totalArabicWords = 0;

  for (const ayah of ayahs) {
    const text = (ayah.arabic || '').trim();
    if (!text) {
      issues.push(`${ayah.numberInSurah}. ayette Arapça metin boş.`);
      continue;
    }
    if (text.includes('\uFFFD')) {
      issues.push(`${ayah.numberInSurah}. ayette bozuk karakter (\uFFFD) tespit edildi.`);
    }
    if (!ARABIC_LETTER_REGEX.test(text)) {
      issues.push(`${ayah.numberInSurah}. ayette geçerli Arapça harf bulunamadı.`);
    }
    if (/[\u0610-\u061A\u064B-\u065F\u0670]/.test(text)) {
      withDiacritics += 1;
    }
    totalArabicWords += countArabicWords(text);
  }

  const totalAyahs = ayahs.length;
  const diacriticRatio = totalAyahs > 0 ? Math.round((withDiacritics / totalAyahs) * 100) : 0;

  return {
    valid: totalAyahs > 0 && issues.length === 0,
    totalAyahs,
    withDiacritics,
    diacriticRatio,
    totalArabicWords,
    issues,
  };
}
