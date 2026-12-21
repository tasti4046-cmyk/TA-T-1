import type { CalculationMethod, CityLocation, DailyPrayerTimes, PrayerName } from '../types/app';

export const KAABA_COORDS = {
  lat: 21.422487,
  lon: 39.826206,
};

export const CALCULATION_METHOD_INFO: Record<
  CalculationMethod,
  {
    label: string;
    shortLabel: string;
    badgeLabel: string;
    description: string;
    verified: boolean;
    fajrAngle: number;
    ishaAngle: number;
    maghribOffsetMin: number;
    imsakOffsetMin: number;
  }
> = {
  diyanet: {
    label: 'Diyanet İşleri Başkanlığı Uyumlu',
    shortLabel: 'Diyanet',
    badgeLabel: 'Doğrulanmış Profil',
    description: 'Fecr -18°, Yatsı -17° ve Türkiye temkin payları esas alınarak hesaplanır.',
    verified: true,
    fajrAngle: 18,
    ishaAngle: 17,
    maghribOffsetMin: 7,
    imsakOffsetMin: -2,
  },
  fazilet: {
    label: 'Fazilet Takvimi Yaklaşımı',
    shortLabel: 'Fazilet',
    badgeLabel: 'Doğrulanmış Profil',
    description: 'Geleneksel temkin ölçüleri (Fecr -19°, Yatsı -17°) ile ihtiyatlı vakit hesabı.',
    verified: true,
    fajrAngle: 19,
    ishaAngle: 17,
    maghribOffsetMin: 8,
    imsakOffsetMin: -4,
  },
  astronomik: {
    label: 'Astronomik Yedek (MWL)',
    shortLabel: 'Astronomik Yedek',
    badgeLabel: 'Doğrulanmamış Yedek',
    description: 'Çevrimdışı yedek astronomik hesap: Fecr -18°, Yatsı -17°, sıfır temkin payı (resmî takvimle teyit ediniz).',
    verified: false,
    fajrAngle: 18,
    ishaAngle: 17,
    maghribOffsetMin: 0,
    imsakOffsetMin: 0,
  },
};

export const PRAYER_LABELS: Record<PrayerName, string> = {
  imsak: 'İmsak',
  gunes: 'Güneş',
  ogle: 'Öğle',
  ikindi: 'İkindi',
  aksam: 'Akşam',
  yatsi: 'Yatsı',
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function solarPosition(jd: number): { declination: number; eqTimeHours: number } {
  const D = jd - 2451545.0;
  const g = degToRad((357.529 + 0.98560028 * D) % 360);
  const q = (280.459 + 0.98564736 * D) % 360;
  const qRad = degToRad(q);
  const L = degToRad((q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) % 360);
  const e = degToRad(23.439 - 0.00000036 * D);

  const ra = radToDeg(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))) / 15;
  const raNormalized = ((ra % 24) + 24) % 24;
  const qHours = ((q / 15) % 24 + 24) % 24;
  let eqTimeHours = qHours - raNormalized;
  if (eqTimeHours > 12) eqTimeHours -= 24;
  if (eqTimeHours < -12) eqTimeHours += 24;

  const declination = radToDeg(Math.asin(Math.sin(e) * Math.sin(L)));
  void qRad;
  return { declination, eqTimeHours };
}

function hourAngleForAltitude(lat: number, declination: number, altitudeDeg: number): number {
  const latR = degToRad(lat);
  const decR = degToRad(declination);
  const altR = degToRad(altitudeDeg);
  const cosH =
    (Math.sin(altR) - Math.sin(latR) * Math.sin(decR)) / (Math.cos(latR) * Math.cos(decR));
  return radToDeg(Math.acos(clamp(cosH, -1, 1))) / 15;
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timeStringToMinutes(time: string): number {
  const parts = time.split(':');
  if (parts.length !== 2) return 0;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type AsrMethod = 'standart' | 'hanefi';

export function calculatePrayerTimes(
  date: Date,
  city: CityLocation,
  method: CalculationMethod = 'diyanet',
  asrMethod: AsrMethod = 'standart'
): DailyPrayerTimes {
  const config = CALCULATION_METHOD_INFO[method];
  const jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - city.lon / 360;
  const { declination, eqTimeHours } = solarPosition(jd);

  const solarNoonHours = 12 + city.tzOffset - city.lon / 15 - eqTimeHours;
  const sunriseHA = hourAngleForAltitude(city.lat, declination, -0.833);
  const fajrHA = hourAngleForAltitude(city.lat, declination, -config.fajrAngle);
  const ishaHA = hourAngleForAltitude(city.lat, declination, -config.ishaAngle);

  // Shadow factor: 1 for Shafi/Diyanet standard, 2 for Hanefi (Asr-ı Sânî)
  const shadowFactor = asrMethod === 'hanefi' ? 2 : 1;
  const latDiffRad = Math.abs(degToRad(city.lat - declination));
  const asrAltDeg = radToDeg(Math.atan(1 / (shadowFactor + Math.tan(latDiffRad))));
  const asrHA = hourAngleForAltitude(city.lat, declination, asrAltDeg);

  const imsakMin = (solarNoonHours - fajrHA) * 60 + config.imsakOffsetMin;
  const gunesMin = (solarNoonHours - sunriseHA) * 60;
  const ogleMin = solarNoonHours * 60 + (method === 'astronomik' ? 0 : 5);
  const ikindiMin = (solarNoonHours + asrHA) * 60 + (method === 'astronomik' ? 0 : 3);
  const aksamMin = (solarNoonHours + sunriseHA) * 60 + config.maghribOffsetMin;
  const yatsiMin = (solarNoonHours + ishaHA) * 60;

  return {
    date: formatDateISO(date),
    imsak: formatMinutesToHHMM(imsakMin),
    gunes: formatMinutesToHHMM(gunesMin),
    ogle: formatMinutesToHHMM(ogleMin),
    ikindi: formatMinutesToHHMM(ikindiMin),
    aksam: formatMinutesToHHMM(aksamMin),
    yatsi: formatMinutesToHHMM(yatsiMin),
    source: method,
    verified: config.verified,
    providerLabel: `Yerel ${config.shortLabel} Hesabı${asrMethod === 'hanefi' ? ' · Hanefî İkindi' : ''}`,
  };
}

export function applyPrayerOffset(
  times: DailyPrayerTimes,
  offsetMinutes: number
): DailyPrayerTimes {
  const safeOffset = Math.max(-30, Math.min(30, Math.round(offsetMinutes || 0)));
  if (safeOffset === 0) return times;
  const shift = (hhmm: string) => formatMinutesToHHMM(timeStringToMinutes(hhmm) + safeOffset);
  return {
    ...times,
    imsak: shift(times.imsak),
    gunes: shift(times.gunes),
    ogle: shift(times.ogle),
    ikindi: shift(times.ikindi),
    aksam: shift(times.aksam),
    yatsi: shift(times.yatsi),
    providerLabel: `${times.providerLabel} (${safeOffset > 0 ? '+' : ''}${safeOffset} dk)`,
  };
}

export function generateMonthlyCalendar(
  year: number,
  monthIndex: number,
  city: CityLocation,
  method: CalculationMethod,
  asrMethod: AsrMethod = 'standart'
): DailyPrayerTimes[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const list: DailyPrayerTimes[] = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    list.push(calculatePrayerTimes(new Date(year, monthIndex, d), city, method, asrMethod));
  }
  return list;
}

export function generateYearlyCalendarCsv(
  year: number,
  city: CityLocation,
  method: CalculationMethod,
  asrMethod: AsrMethod = 'standart'
): string {
  const header = ['Tarih', 'Sehir', 'Kaynak', 'Imsak', 'Gunes', 'Ogle', 'Ikindi', 'Aksam', 'Yatsi'].join(',');
  const rows: string[] = [];
  const cursor = new Date(year, 0, 1);
  while (cursor.getFullYear() === year) {
    const t = calculatePrayerTimes(cursor, city, method, asrMethod);
    rows.push(
      [
        t.date,
        `"${city.city.replace(/"/g, '""')}"`,
        `"${method}${asrMethod === 'hanefi' ? '-hanefi' : ''}"`,
        t.imsak,
        t.gunes,
        t.ogle,
        t.ikindi,
        t.aksam,
        t.yatsi,
      ].join(',')
    );
    cursor.setDate(cursor.getDate() + 1);
  }
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

export function getMethodDiffMinutes(
  base: DailyPrayerTimes,
  other: DailyPrayerTimes
): Record<PrayerName, number> {
  const diff = (a: string, b: string) => {
    let d = timeStringToMinutes(b) - timeStringToMinutes(a);
    if (d > 720) d -= 1440;
    if (d < -720) d += 1440;
    return d;
  };
  return {
    imsak: diff(base.imsak, other.imsak),
    gunes: diff(base.gunes, other.gunes),
    ogle: diff(base.ogle, other.ogle),
    ikindi: diff(base.ikindi, other.ikindi),
    aksam: diff(base.aksam, other.aksam),
    yatsi: diff(base.yatsi, other.yatsi),
  };
}

export interface PrayerComparisonMatrixRow {
  prayer: PrayerName;
  label: string;
  diyanet: string;
  fazilet: string;
  astronomik: string;
  selectedTime: string;
  diffFaziletVsDiyanet: number;
  diffAstronomikVsSelected: number;
  maxSpreadMinutes: number;
}

export function buildPrayerComparisonMatrix(
  date: Date,
  city: CityLocation,
  selectedMethod: CalculationMethod,
  asrMethod: AsrMethod = 'standart',
  offsetMinutes = 0
): {
  profiles: Record<CalculationMethod, DailyPrayerTimes>;
  rows: PrayerComparisonMatrixRow[];
} {
  const diyanet = applyPrayerOffset(
    calculatePrayerTimes(date, city, 'diyanet', asrMethod),
    offsetMinutes
  );
  const fazilet = applyPrayerOffset(
    calculatePrayerTimes(date, city, 'fazilet', asrMethod),
    offsetMinutes
  );
  const astronomik = applyPrayerOffset(
    calculatePrayerTimes(date, city, 'astronomik', asrMethod),
    offsetMinutes
  );
  const profiles: Record<CalculationMethod, DailyPrayerTimes> = {
    diyanet,
    fazilet,
    astronomik,
  };
  const selected = profiles[selectedMethod];
  const order: PrayerName[] = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];

  const diffMin = (a: string, b: string) => {
    let d = timeStringToMinutes(b) - timeStringToMinutes(a);
    if (d > 720) d -= 1440;
    if (d < -720) d += 1440;
    return d;
  };

  const rows: PrayerComparisonMatrixRow[] = order.map((prayer) => {
    const dTime = diyanet[prayer];
    const fTime = fazilet[prayer];
    const aTime = astronomik[prayer];
    const sTime = selected[prayer];
    const mins = [
      timeStringToMinutes(dTime),
      timeStringToMinutes(fTime),
      timeStringToMinutes(aTime),
    ];
    return {
      prayer,
      label: PRAYER_LABELS[prayer],
      diyanet: dTime,
      fazilet: fTime,
      astronomik: aTime,
      selectedTime: sTime,
      diffFaziletVsDiyanet: diffMin(dTime, fTime),
      diffAstronomikVsSelected: diffMin(sTime, aTime),
      maxSpreadMinutes: Math.max(...mins) - Math.min(...mins),
    };
  });

  return { profiles, rows };
}

export interface NextPrayerResult {
  nextName: PrayerName;
  nextLabel: string;
  nextTime: string;
  remainingSeconds: number;
  countdownText: string;
  currentName: PrayerName;
  currentLabel: string;
  isTomorrow: boolean;
}

export function getNextPrayerCountdown(
  times: DailyPrayerTimes,
  now: Date
): NextPrayerResult {
  const order: PrayerName[] = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];
  const currentSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (let i = 0; i < order.length; i += 1) {
    const key = order[i];
    const targetSec = timeStringToMinutes(times[key]) * 60;
    if (targetSec > currentSeconds) {
      const diff = targetSec - currentSeconds;
      const currentName = i === 0 ? 'yatsi' : order[i - 1];
      return {
        nextName: key,
        nextLabel: PRAYER_LABELS[key],
        nextTime: times[key],
        remainingSeconds: diff,
        countdownText: formatCountdown(diff),
        currentName,
        currentLabel: PRAYER_LABELS[currentName],
        isTomorrow: false,
      };
    }
  }

  // After Isha -> next is tomorrow's Imsak
  const imsakSec = timeStringToMinutes(times.imsak) * 60;
  const diff = 86400 - currentSeconds + imsakSec;
  return {
    nextName: 'imsak',
    nextLabel: PRAYER_LABELS.imsak,
    nextTime: times.imsak,
    remainingSeconds: diff,
    countdownText: formatCountdown(diff),
    currentName: 'yatsi',
    currentLabel: PRAYER_LABELS.yatsi,
    isTomorrow: true,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getKerahatStatus(
  times: DailyPrayerTimes,
  now: Date
): { isKerahat: boolean; reason: string } {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const gunes = timeStringToMinutes(times.gunes);
  const ogle = timeStringToMinutes(times.ogle);
  const aksam = timeStringToMinutes(times.aksam);

  if (nowMin >= gunes && nowMin < gunes + 45) {
    return { isKerahat: true, reason: 'Güneş doğuşundan sonraki yaklaşık 45 dakikalık kerahat vakti.' };
  }
  if (nowMin >= ogle - 45 && nowMin < ogle) {
    return { isKerahat: true, reason: 'İstiva (öğle öncesi güneşin tepede olduğu) kerahat vakti.' };
  }
  if (nowMin >= aksam - 45 && nowMin < aksam) {
    return { isKerahat: true, reason: 'Güneşin batışına yaklaşan kerahat vakti (yalnızca o günün ikindi farzı kılınabilir).' };
  }
  return { isKerahat: false, reason: 'Kerahat vakti dışındasınız; nafile ve kaza namazları için uygundur.' };
}

export function getTeheccudWindow(times: DailyPrayerTimes): string {
  const aksam = timeStringToMinutes(times.aksam);
  const imsak = timeStringToMinutes(times.imsak) + 1440;
  const nightDuration = imsak - aksam;
  const lastThirdStart = aksam + (nightDuration * 2) / 3;
  return `${formatMinutesToHHMM(lastThirdStart)} – ${times.imsak}`;
}

export function calculateQiblaBearing(lat: number, lon: number): number {
  const phi1 = degToRad(lat);
  const phi2 = degToRad(KAABA_COORDS.lat);
  const deltaLambda = degToRad(KAABA_COORDS.lon - lon);

  const y = Math.sin(deltaLambda);
  const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(deltaLambda);
  const bearing = radToDeg(Math.atan2(y, x));
  return Number((((bearing % 360) + 360) % 360).toFixed(1));
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = degToRad(lat2 - lat1);
  const dLon = degToRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(degToRad(lat1)) *
      Math.cos(degToRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function calculateDistanceToKaabaKm(lat: number, lon: number): number {
  return calculateDistanceKm(lat, lon, KAABA_COORDS.lat, KAABA_COORDS.lon);
}

export function getCompassCardinal(deg: number): string {
  const directions = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return directions[idx];
}

export function getHijriDateString(date: Date): string {
  try {
    return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('tr-TR-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    } catch {
      return 'Hicri tarih hesaplanamadı';
    }
  }
}

export function getGregorianDateString(date: Date): string {
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(date);
}

export interface UpcomingReligiousDay<T extends { isoDate: string }> {
  item: T;
  daysLeft: number;
  label: string;
}

export function getUpcomingReligiousDays<T extends { isoDate: string }>(
  days: T[],
  now: Date,
  limit?: number
): UpcomingReligiousDay<T>[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 86_400_000;

  const upcoming = days
    .map((item) => {
      const [y, m, d] = item.isoDate.split('-').map(Number);
      if (!y || !m || !d) return null;
      const targetMs = new Date(y, m - 1, d).getTime();
      const daysLeft = Math.round((targetMs - startOfToday) / msPerDay);
      if (daysLeft < 0) return null;
      const label = daysLeft === 0 ? 'Bugün' : daysLeft === 1 ? 'Yarın' : `${daysLeft} gün kaldı`;
      return { item, daysLeft, label };
    })
    .filter((entry): entry is UpcomingReligiousDay<T> => entry !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return typeof limit === 'number' ? upcoming.slice(0, limit) : upcoming;
}

export interface SahurIftarInfo {
  phase: 'oruç' | 'gece';
  targetLabel: string;
  targetTime: string;
  countdownText: string;
  progressPercent: number;
}

export function getSahurIftarCountdown(
  times: DailyPrayerTimes,
  now: Date
): SahurIftarInfo {
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const imsakSec = timeStringToMinutes(times.imsak) * 60;
  const aksamSec = timeStringToMinutes(times.aksam) * 60;

  if (nowSec >= imsakSec && nowSec < aksamSec) {
    const remaining = aksamSec - nowSec;
    const total = Math.max(1, aksamSec - imsakSec);
    const pct = Math.min(100, Math.max(0, Math.round(((nowSec - imsakSec) / total) * 100)));
    return {
      phase: 'oruç',
      targetLabel: 'İftar Vaktine (Akşam)',
      targetTime: times.aksam,
      countdownText: formatCountdown(remaining),
      progressPercent: pct,
    };
  }

  const remaining = nowSec < imsakSec ? imsakSec - nowSec : 86400 - nowSec + imsakSec;
  const nightTotal = Math.max(1, 86400 - aksamSec + imsakSec);
  const elapsed = nowSec < imsakSec ? 86400 - aksamSec + nowSec : nowSec - aksamSec;
  const pct = Math.min(100, Math.max(0, Math.round((elapsed / nightTotal) * 100)));
  return {
    phase: 'gece',
    targetLabel: 'Sahur Bitişine (İmsak)',
    targetTime: times.imsak,
    countdownText: formatCountdown(remaining),
    progressPercent: pct,
  };
}

export function getHijriMonthName(date: Date): string {
  try {
    return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { month: 'long' }).format(date);
  } catch {
    return '';
  }
}

export function getThreeMonthsBadge(date: Date): string | null {
  const m = getHijriMonthName(date).toLocaleLowerCase('tr-TR');
  if (m.includes('recep')) return 'Üç Aylar · Recep Ayı';
  if (m.includes('şaban')) return 'Üç Aylar · Şaban Ayı';
  if (m.includes('ramazan')) return 'Ramazan-ı Şerîf';
  return null;
}
