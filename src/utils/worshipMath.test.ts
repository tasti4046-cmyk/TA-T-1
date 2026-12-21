import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOLD_NISAB_GRAMS,
  calculateFitreAndFidye,
  calculateHatimProgress,
  calculateKazaFromYears,
  calculateZekat,
  computeLast7DaysActivity,
  computePersonalBadges,
  countCompletedDailyPrayers,
  getTotalKazaPrayers,
} from './worshipMath';
import { createDefaultState } from '../data/academyAndQuiz';

test('zekat returns 0 when below nisab threshold', () => {
  const result = calculateZekat({
    cash: 10000,
    bankSavings: 5000,
    goldGrams: 10,
    silverGrams: 0,
    goldPricePerGram: 3000,
    silverPricePerGram: 40,
    investments: 0,
    receivables: 0,
    debts: 0,
    nisabStandard: 'gold',
  });
  assert.equal(result.isEligible, false);
  assert.equal(result.zekatAmount, 0);
  assert.equal(result.nisabThreshold, Number((GOLD_NISAB_GRAMS * 3000).toFixed(2)));
});

test('zekat computes 2.5 percent on net wealth when eligible', () => {
  const result = calculateZekat({
    cash: 400000,
    bankSavings: 100000,
    goldGrams: 0,
    silverGrams: 0,
    goldPricePerGram: 3000,
    silverPricePerGram: 40,
    investments: 0,
    receivables: 0,
    debts: 100000,
    nisabStandard: 'gold',
  });
  assert.equal(result.netWealth, 400000);
  assert.equal(result.isEligible, true);
  assert.equal(result.zekatAmount, 10000);
});

test('kaza calculation multiplies years accurately across all six prayers', () => {
  const kaza = calculateKazaFromYears(2, 5);
  assert.equal(kaza.sabah, 730);
  assert.equal(kaza.oruc, 5);
  assert.equal(getTotalKazaPrayers(kaza), 730 * 6);
});

test('hatim progress computes percent, remaining pages, and estimated days', () => {
  const res = calculateHatimProgress({
    completedPages: 151,
    totalPages: 604,
    dailyGoalPages: 4,
    completedJuz: [],
    startedAt: '2026-01-01',
    lastReadSurah: 1,
    lastReadAyah: 1,
  });
  assert.equal(res.percent, 25);
  assert.equal(res.remainingPages, 453);
  assert.equal(res.estimatedDaysRemaining, 114);
});

test('countCompletedDailyPrayers counts only five obligatory prayers', () => {
  const count = countCompletedDailyPrayers({
    date: '2026-12-20',
    fajr: true,
    dhuhr: true,
    asr: false,
    maghrib: true,
    isha: false,
    witr: true,
    duha: true,
    teheccud: true,
  });
  assert.equal(count, 3);
});

test('calculateFitreAndFidye multiplies people and missed days safely', () => {
  const res = calculateFitreAndFidye({
    peopleCount: 4,
    fitrePerPerson: 180,
    missedFastDays: 3,
    fidyePerDay: 180,
  });
  assert.equal(res.totalFitre, 720);
  assert.equal(res.totalFidye, 540);
  assert.equal(res.grandTotal, 1260);
});

test('computeLast7DaysActivity aggregates prayers and zikrs across 7 consecutive dates', () => {
  const ref = new Date(2026, 11, 20);
  const points = computeLast7DaysActivity(
    {
      prayerLogs: {
        '2026-12-20': { date: '2026-12-20', fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true, witr: false, duha: false, teheccud: false },
      },
      zikrLogs: [
        { id: '1', zikrTitle: 'Sübhanallah', count: 33, date: '2026-12-20T09:00:00Z' },
        { id: '2', zikrTitle: 'Elhamdülillah', count: 33, date: '2026-12-20T09:05:00Z' },
        { id: '3', zikrTitle: 'Sübhanallah', count: 10, date: '2026-12-18T12:00:00Z' },
      ],
    },
    ref
  );
  assert.equal(points.length, 7);
  assert.equal(points[6].iso, '2026-12-20');
  assert.equal(points[6].prayers, 5);
  assert.equal(points[6].zikrs, 66);
  assert.equal(points[4].iso, '2026-12-18');
  assert.equal(points[4].zikrs, 10);
});

test('computePersonalBadges unlocks earned milestones accurately', () => {
  const base = createDefaultState();
  base.zikrs = [{ ...base.zikrs[0], totalEver: 120 }];
  base.completedLessons = ['l1', 'l2', 'l3'];
  base.memorizedSurahs = [1];
  const badges = computePersonalBadges(base);
  const map = new Map(badges.map((b) => [b.id, b.earned]));
  assert.equal(badges.length, 8);
  assert.equal(map.get('first-zikr'), true);
  assert.equal(map.get('zikr-100'), true);
  assert.equal(map.get('academy-3'), true);
  assert.equal(map.get('ezber-1'), true);
  assert.equal(map.get('infak-1'), false);
});
