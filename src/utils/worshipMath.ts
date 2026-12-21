import type { AppStateData, DailyPrayerLog, HatimState, KazaState } from '../types/app';

export interface ZekatInput {
  cash: number;
  bankSavings: number;
  goldGrams: number;
  silverGrams: number;
  goldPricePerGram: number;
  silverPricePerGram: number;
  investments: number;
  receivables: number;
  debts: number;
  nisabStandard: 'gold' | 'silver';
}

export interface ZekatResult {
  totalAssets: number;
  netWealth: number;
  nisabThreshold: number;
  isEligible: boolean;
  zekatAmount: number;
}

export const GOLD_NISAB_GRAMS = 80.18;
export const SILVER_NISAB_GRAMS = 561.2;

export function calculateZekat(input: ZekatInput): ZekatResult {
  const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

  const goldValue = safe(input.goldGrams) * safe(input.goldPricePerGram);
  const silverValue = safe(input.silverGrams) * safe(input.silverPricePerGram);
  const totalAssets =
    safe(input.cash) +
    safe(input.bankSavings) +
    goldValue +
    silverValue +
    safe(input.investments) +
    safe(input.receivables);

  const netWealth = Math.max(0, totalAssets - safe(input.debts));
  const nisabThreshold =
    input.nisabStandard === 'gold'
      ? GOLD_NISAB_GRAMS * safe(input.goldPricePerGram)
      : SILVER_NISAB_GRAMS * safe(input.silverPricePerGram);

  const isEligible = nisabThreshold > 0 && netWealth >= nisabThreshold;
  const zekatAmount = isEligible ? Number((netWealth * 0.025).toFixed(2)) : 0;

  return {
    totalAssets: Number(totalAssets.toFixed(2)),
    netWealth: Number(netWealth.toFixed(2)),
    nisabThreshold: Number(nisabThreshold.toFixed(2)),
    isEligible,
    zekatAmount,
  };
}

export interface FitreFidyeInput {
  peopleCount: number;
  fitrePerPerson: number;
  missedFastDays: number;
  fidyePerDay: number;
}

export interface FitreFidyeResult {
  totalFitre: number;
  totalFidye: number;
  grandTotal: number;
}

export function calculateFitreAndFidye(input: FitreFidyeInput): FitreFidyeResult {
  const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  const totalFitre = Number((Math.floor(safe(input.peopleCount)) * safe(input.fitrePerPerson)).toFixed(2));
  const totalFidye = Number((Math.floor(safe(input.missedFastDays)) * safe(input.fidyePerDay)).toFixed(2));
  return {
    totalFitre,
    totalFidye,
    grandTotal: Number((totalFitre + totalFidye).toFixed(2)),
  };
}

export function calculateKazaFromYears(years: number, includeFastingDays = 0): KazaState {
  const safeYears = Math.max(0, Math.floor(Number.isFinite(years) ? years : 0));
  const days = safeYears * 365;
  return {
    sabah: days,
    ogle: days,
    ikindi: days,
    aksam: days,
    yatsi: days,
    vitir: days,
    oruc: Math.max(0, Math.floor(includeFastingDays)),
  };
}

export function getTotalKazaPrayers(kaza: KazaState): number {
  return kaza.sabah + kaza.ogle + kaza.ikindi + kaza.aksam + kaza.yatsi + kaza.vitir;
}

export function calculateHatimProgress(hatim: HatimState): {
  percent: number;
  remainingPages: number;
  estimatedDaysRemaining: number;
} {
  const total = Math.max(1, hatim.totalPages);
  const completed = Math.max(0, Math.min(total, hatim.completedPages));
  const percent = Number(((completed / total) * 100).toFixed(1));
  const remainingPages = Math.max(0, total - completed);
  const dailyGoal = Math.max(1, hatim.dailyGoalPages);
  const estimatedDaysRemaining = Math.ceil(remainingPages / dailyGoal);

  return {
    percent,
    remainingPages,
    estimatedDaysRemaining,
  };
}

export function computeHatimChecksum(hatim: HatimState): string {
  const sortedJuz = Array.from(
    new Set(hatim.completedJuz.filter((n) => Number.isInteger(n) && n >= 1 && n <= 30))
  ).sort((a, b) => a - b);
  const canonical = `${Math.max(0, Math.floor(hatim.completedPages))}/${Math.max(1, Math.floor(hatim.totalPages))}|${sortedJuz.join(',')}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `HTM-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export function countCompletedDailyPrayers(log?: DailyPrayerLog): number {
  if (!log) return 0;
  return [log.fajr, log.dhuhr, log.asr, log.maghrib, log.isha].filter(Boolean).length;
}

export interface DailyActivityPoint {
  iso: string;
  label: string;
  prayers: number;
  zikrs: number;
}

export function computeLast7DaysActivity(
  state: Pick<AppStateData, 'prayerLogs' | 'zikrLogs'>,
  referenceDate: Date = new Date()
): DailyActivityPoint[] {
  const points: DailyActivityPoint[] = [];
  const zikrByDay = new Map<string, number>();

  for (const log of state.zikrLogs) {
    const dayKey = (log.date || '').slice(0, 10);
    if (!dayKey) continue;
    zikrByDay.set(dayKey, (zikrByDay.get(dayKey) || 0) + (Number(log.count) || 0));
  }

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - offset);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('tr-TR', { weekday: 'short' });
    points.push({
      iso,
      label,
      prayers: countCompletedDailyPrayers(state.prayerLogs[iso]),
      zikrs: zikrByDay.get(iso) || 0,
    });
  }

  return points;
}

export interface PersonalBadge {
  id: string;
  title: string;
  desc: string;
  current: number;
  target: number;
  earned: boolean;
}

export function computePersonalBadges(state: AppStateData): PersonalBadge[] {
  const totalZikrs = state.zikrs.reduce((sum, z) => sum + (z.totalEver || 0), 0);
  const fullPrayerDays = Object.values(state.prayerLogs).filter(
    (log) => countCompletedDailyPrayers(log) === 5
  ).length;
  const completedJuzCount = state.hatim.completedJuz.length;
  const totalCharity = state.charityLogs.reduce((sum, c) => sum + (c.amount || 0), 0);

  const list: Omit<PersonalBadge, 'earned'>[] = [
    { id: 'first-zikr', title: 'İlk Zikir', desc: 'İlk tesbih kaydınızı tamamlayın', current: totalZikrs, target: 1 },
    { id: 'zikr-100', title: 'Zikir Ehli', desc: 'Toplam 100 zikre ulaşın', current: totalZikrs, target: 100 },
    { id: 'prayer-5', title: 'Tam Vakit Günü', desc: 'Bir günde 5 farz namazı işaretleyin', current: fullPrayerDays, target: 1 },
    { id: 'hatim-juz', title: 'Kur’an Yolcusu', desc: 'En az 1 cüz tamamlayın', current: completedJuzCount, target: 1 },
    { id: 'ezber-1', title: 'Ezber Gayreti', desc: 'En az 1 sûreyi ezberde işaretleyin', current: state.memorizedSurahs.length, target: 1 },
    { id: 'academy-3', title: 'İlim Talebesi', desc: 'Akademide 3 dersi tamamlayın', current: state.completedLessons.length, target: 3 },
    { id: 'quiz-5', title: 'Bilgi Yarışmacısı', desc: 'Yarışmada 5 doğru cevaba ulaşın', current: state.quizStats.correct, target: 5 },
    { id: 'infak-1', title: 'İnfak Gönüllüsü', desc: 'İlk sadaka / fitre kaydınızı ekleyin', current: totalCharity > 0 ? 1 : 0, target: 1 },
  ];

  return list.map((b) => ({
    ...b,
    current: Math.min(b.current, b.target),
    earned: b.current >= b.target,
  }));
}

export function computePrayerStreak(
  prayerLogs: Record<string, DailyPrayerLog>,
  referenceDate: Date = new Date()
): { streakDays: number; graceProtected: boolean } {
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const todayISO = fmt(referenceDate);
  const todayCount = countCompletedDailyPrayers(prayerLogs[todayISO]);
  const graceProtected = todayCount === 0;
  let streakDays = 0;

  // Start checking from today if logged, or yesterday if today is still in progress (seri koruma)
  const startOffset = todayCount > 0 ? 0 : 1;
  for (let i = startOffset; i < 365; i += 1) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - i);
    const iso = fmt(d);
    if (countCompletedDailyPrayers(prayerLogs[iso]) > 0) {
      streakDays += 1;
    } else {
      break;
    }
  }

  return {
    streakDays,
    graceProtected: graceProtected && streakDays > 0,
  };
}

