import type { CalculationMethod, CityLocation, DailyPrayerTimes, QuranAyah } from '../types/app';
import { VERIFIED_OFFLINE_SURAHS } from '../data/quranCatalog';
import { calculatePrayerTimes, formatDateISO } from './prayerTimes';

interface AlQuranAyahRaw {
  number: number;
  numberInSurah: number;
  text: string;
  page?: number;
  juz?: number;
}

interface AlQuranEditionRaw {
  ayahs: AlQuranAyahRaw[];
}

export async function fetchSurahWithTranslation(
  surahNumber: number,
  translationEdition: string
): Promise<{ ayahs: QuranAyah[]; sourceLabel: string; isOfflineFallback: boolean }> {
  try {
    const url = `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,${translationEdition},tr.transliteration`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);

    if (!res.ok) throw new Error('HTTP error');
    const json = (await res.json()) as { code: number; data?: AlQuranEditionRaw[] };
    if (json.code !== 200 || !Array.isArray(json.data) || json.data.length < 2) {
      throw new Error('Unexpected response');
    }

    const arabicEd = json.data[0].ayahs;
    const trEd = json.data[1].ayahs;
    const translitEd = json.data[2]?.ayahs ?? [];

    const ayahs: QuranAyah[] = arabicEd.map((item, idx) => ({
      numberInSurah: item.numberInSurah,
      globalNumber: item.number,
      arabic: item.text,
      translation: trEd[idx]?.text ?? '',
      transliteration: translitEd[idx]?.text ?? '',
      page: item.page,
      juz: item.juz,
    }));

    return {
      ayahs,
      sourceLabel: `AlQuran.cloud · Uthmani & ${translationEdition}`,
      isOfflineFallback: false,
    };
  } catch {
    const local = VERIFIED_OFFLINE_SURAHS[surahNumber];
    if (local) {
      return {
        ayahs: local,
        sourceLabel: 'Çevrimdışı Doğrulanmış Çekirdek Arşiv',
        isOfflineFallback: true,
      };
    }
    throw new Error(
      'Bu sûre şu an çevrimdışı arşivde bulunmuyor ve canlı Kur’an servisine ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.'
    );
  }
}

const EVERYAYAH_FOLDER_MAP: Record<string, string> = {
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.husary': 'Husary_128kbps',
  'ar.minshawi': 'Minshawy_Murattal_128kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps',
  'ar.abdulbasitmurattal': 'Abdul_Basit_Murattal_192kbps',
};

const MP3QURAN_SURAH_MIRROR_MAP: Record<string, string> = {
  'ar.alafasy': 'https://server8.mp3quran.net/afs',
  'ar.husary': 'https://server13.mp3quran.net/husr',
  'ar.minshawi': 'https://server10.mp3quran.net/minsh',
  'ar.abdurrahmaansudais': 'https://server11.mp3quran.net/sds',
  'ar.abdulbasitmurattal': 'https://server7.mp3quran.net/basit',
};

export function getSurahAudioMirrors(reciterId: string, surahNumber: number): string[] {
  const paddedSurah = String(Math.max(1, Math.min(114, surahNumber))).padStart(3, '0');
  const mirrors = [
    `https://cdn.islamic.network/quran/audio-surah/128/${reciterId}/${surahNumber}.mp3`,
    `https://cdn.islamic.network/quran/audio-surah/64/${reciterId}/${surahNumber}.mp3`,
  ];
  const mp3QuranBase = MP3QURAN_SURAH_MIRROR_MAP[reciterId] || MP3QURAN_SURAH_MIRROR_MAP['ar.alafasy'];
  mirrors.push(`${mp3QuranBase}/${paddedSurah}.mp3`);
  return mirrors;
}

export function getAyahAudioMirrors(
  reciterId: string,
  globalAyahNumber: number,
  surahNumber?: number,
  ayahInSurah?: number
): string[] {
  const mirrors = [
    `https://cdn.islamic.network/quran/audio/128/${reciterId}/${globalAyahNumber}.mp3`,
    `https://cdn.islamic.network/quran/audio/64/${reciterId}/${globalAyahNumber}.mp3`,
  ];
  if (surahNumber && ayahInSurah) {
    const folder = EVERYAYAH_FOLDER_MAP[reciterId] || EVERYAYAH_FOLDER_MAP['ar.alafasy'];
    const sss = String(surahNumber).padStart(3, '0');
    const aaa = String(ayahInSurah).padStart(3, '0');
    mirrors.push(`https://everyayah.com/data/${folder}/${sss}${aaa}.mp3`);
  }
  return mirrors;
}

export function getSurahAudioUrl(reciterId: string, surahNumber: number): string {
  return getSurahAudioMirrors(reciterId, surahNumber)[0];
}

export function getAyahAudioUrl(
  reciterId: string,
  globalAyahNumber: number,
  surahNumber?: number,
  ayahInSurah?: number
): string {
  return getAyahAudioMirrors(reciterId, globalAyahNumber, surahNumber, ayahInSurah)[0];
}

export function verifySurahTextSync(
  ayahs: QuranAyah[],
  expectedAyahCount: number
): { synced: boolean; issue?: string } {
  if (!Array.isArray(ayahs) || ayahs.length === 0) {
    return { synced: false, issue: 'Sûre ayet paketi boş görünüyor.' };
  }
  if (ayahs.length !== expectedAyahCount) {
    return {
      synced: false,
      issue: `Ayet sayısı uyuşmuyor (beklenen ${expectedAyahCount}, yüklenen ${ayahs.length}).`,
    };
  }
  for (let i = 0; i < ayahs.length; i += 1) {
    const a = ayahs[i];
    if (a.numberInSurah !== i + 1 || !a.globalNumber || !a.arabic.trim()) {
      return {
        synced: false,
        issue: `${i + 1}. ayette sıra veya ses eşleme verisi eksik.`,
      };
    }
  }
  return { synced: true };
}

export async function fetchLivePrayerTimes(
  date: Date,
  city: CityLocation,
  method: CalculationMethod
): Promise<DailyPrayerTimes> {
  const localFallback = calculatePrayerTimes(date, city, method);
  const methodCode = method === 'diyanet' ? 13 : method === 'fazilet' ? 13 : 3;
  try {
    const dateStr = `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
    const url = `https://api.aladhan.com/v1/timings/${dateStr}?latitude=${city.lat}&longitude=${city.lon}&method=${methodCode}`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return localFallback;
    const json = (await res.json()) as {
      code: number;
      data?: { timings?: Record<string, string> };
    };
    const t = json.data?.timings;
    if (!t) return localFallback;

    const clean = (v?: string, fb = '00:00') => (v ? v.split(' ')[0].slice(0, 5) : fb);
    return {
      date: formatDateISO(date),
      imsak: clean(t.Fajr, localFallback.imsak),
      gunes: clean(t.Sunrise, localFallback.gunes),
      ogle: clean(t.Dhuhr, localFallback.ogle),
      ikindi: clean(t.Asr, localFallback.ikindi),
      aksam: clean(t.Maghrib, localFallback.aksam),
      yatsi: clean(t.Isha, localFallback.yatsi),
      source: method,
      verified: method !== 'astronomik',
      providerLabel: `AlAdhan API (${method === 'diyanet' ? 'Diyanet' : method === 'fazilet' ? 'Fazilet' : 'MWL Yedek'})`,
    };
  } catch {
    return localFallback;
  }
}

export interface QuranSearchHit {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  text: string;
  sourceLabel: string;
}

export async function searchQuranVerses(
  query: string,
  translationEdition: string
): Promise<{ hits: QuranSearchHit[]; sourceLabel: string; isOfflineFallback: boolean }> {
  const cleaned = query.trim();
  if (cleaned.length < 2) {
    return { hits: [], sourceLabel: '', isOfflineFallback: false };
  }

  try {
    const url = `https://api.alquran.cloud/v1/search/${encodeURIComponent(cleaned)}/all/${translationEdition}`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);

    if (!res.ok) throw new Error('HTTP error');
    const json = (await res.json()) as {
      code: number;
      data?: {
        matches?: {
          numberInSurah: number;
          text: string;
          surah?: { number: number; englishName?: string; name?: string };
        }[];
      };
    };

    const matches = json.data?.matches ?? [];
    return {
      hits: matches.slice(0, 30).map((m) => ({
        surahNumber: m.surah?.number ?? 1,
        surahName: m.surah?.englishName ?? m.surah?.name ?? `Sûre ${m.surah?.number ?? ''}`,
        ayahNumber: m.numberInSurah,
        text: m.text,
        sourceLabel: `AlQuran.cloud · ${translationEdition}`,
      })),
      sourceLabel: `AlQuran.cloud · ${translationEdition}`,
      isOfflineFallback: false,
    };
  } catch {
    const qLower = cleaned.toLocaleLowerCase('tr-TR');
    const hits: QuranSearchHit[] = [];
    for (const [surahStr, list] of Object.entries(VERIFIED_OFFLINE_SURAHS)) {
      const sNum = Number(surahStr);
      for (const a of list) {
        if (
          a.translation.toLocaleLowerCase('tr-TR').includes(qLower) ||
          (a.transliteration || '').toLocaleLowerCase('tr-TR').includes(qLower) ||
          a.arabic.includes(cleaned)
        ) {
          hits.push({
            surahNumber: sNum,
            surahName: `Sûre ${sNum}`,
            ayahNumber: a.numberInSurah,
            text: a.translation,
            sourceLabel: 'Çevrimdışı Doğrulanmış Arşiv',
          });
        }
      }
    }
    return {
      hits,
      sourceLabel: 'Çevrimdışı Doğrulanmış Çekirdek Arşiv',
      isOfflineFallback: true,
    };
  }
}
