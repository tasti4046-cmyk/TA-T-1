import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPrayerOffset,
  calculateDistanceToKaabaKm,
  calculatePrayerTimes,
  calculateQiblaBearing,
  generateMonthlyCalendar,
  generateYearlyCalendarCsv,
  getKerahatStatus,
  getMethodDiffMinutes,
  getNextPrayerCountdown,
  getSahurIftarCountdown,
  getUpcomingReligiousDays,
  timeStringToMinutes,
} from './prayerTimes';

const ISTANBUL = {
  id: 'ist-fatih',
  city: 'İstanbul',
  district: 'Fatih',
  lat: 41.0166,
  lon: 28.9497,
  tzOffset: 3,
};

test('prayer times are strictly ordered for all three calculation methods', () => {
  const date = new Date(2026, 5, 15);
  for (const method of ['diyanet', 'fazilet', 'astronomik'] as const) {
    const t = calculatePrayerTimes(date, ISTANBUL, method);
    const imsak = timeStringToMinutes(t.imsak);
    const gunes = timeStringToMinutes(t.gunes);
    const ogle = timeStringToMinutes(t.ogle);
    const ikindi = timeStringToMinutes(t.ikindi);
    const aksam = timeStringToMinutes(t.aksam);
    const yatsi = timeStringToMinutes(t.yatsi);

    assert.ok(imsak < gunes, `${method}: imsak < gunes (${t.imsak} vs ${t.gunes})`);
    assert.ok(gunes < ogle, `${method}: gunes < ogle`);
    assert.ok(ogle < ikindi, `${method}: ogle < ikindi`);
    assert.ok(ikindi < aksam, `${method}: ikindi < aksam`);
    assert.ok(aksam < yatsi, `${method}: aksam < yatsi`);
  }
});

test('qibla bearing and distance from Istanbul match real geography', () => {
  const bearing = calculateQiblaBearing(ISTANBUL.lat, ISTANBUL.lon);
  assert.ok(bearing > 149 && bearing < 154, `Expected ~151.6 deg, got ${bearing}`);

  const distKm = calculateDistanceToKaabaKm(ISTANBUL.lat, ISTANBUL.lon);
  assert.ok(distKm > 2350 && distKm < 2450, `Expected ~2397 km, got ${distKm}`);
});

test('next prayer countdown rolls over to tomorrow imsak after yatsi', () => {
  const t = calculatePrayerTimes(new Date(2026, 5, 15), ISTANBUL, 'diyanet');
  const lateNight = new Date(2026, 5, 15, 23, 50, 0);
  const res = getNextPrayerCountdown(t, lateNight);
  assert.equal(res.nextName, 'imsak');
  assert.equal(res.isTomorrow, true);
  assert.ok(res.remainingSeconds > 600);
});

test('kerahat status detects sunrise window accurately', () => {
  const t = calculatePrayerTimes(new Date(2026, 5, 15), ISTANBUL, 'diyanet');
  const gunesMin = timeStringToMinutes(t.gunes) + 10;
  const inside = new Date(2026, 5, 15, Math.floor(gunesMin / 60), gunesMin % 60, 0);
  assert.equal(getKerahatStatus(t, inside).isKerahat, true);
});

test('monthly calendar returns exact number of days for June', () => {
  const cal = generateMonthlyCalendar(2026, 5, ISTANBUL, 'diyanet');
  assert.equal(cal.length, 30);
});

test('upcoming religious days filters out past entries and calculates remaining days', () => {
  const sample = [
    { isoDate: '2026-12-10', title: 'Past' },
    { isoDate: '2027-01-23', title: 'Berat' },
    { isoDate: '2026-12-21', title: 'Today' },
    { isoDate: '2027-01-05', title: 'Mirac' },
  ];
  const now = new Date(2026, 11, 21, 9, 0, 0);
  const res = getUpcomingReligiousDays(sample, now, 2);
  assert.equal(res.length, 2);
  assert.equal(res[0].item.title, 'Today');
  assert.equal(res[0].label, 'Bugün');
  assert.equal(res[1].item.title, 'Mirac');
  assert.equal(res[1].daysLeft, 15);
  assert.equal(res[1].label, '15 gün kaldı');
});

test('applyPrayerOffset shifts all prayer times safely and wraps midnight', () => {
  const base = calculatePrayerTimes(new Date(2026, 5, 15), ISTANBUL, 'diyanet');
  assert.equal(applyPrayerOffset(base, 0), base);

  const plusFive = applyPrayerOffset(base, 5);
  assert.equal(timeStringToMinutes(plusFive.ogle), timeStringToMinutes(base.ogle) + 5);
  assert.ok(plusFive.providerLabel.includes('+5 dk'));

  const midnight = { ...base, imsak: '00:02' };
  assert.equal(applyPrayerOffset(midnight, -10).imsak, '23:52');
});

test('sahur/iftar countdown detects daytime fasting and nighttime sahur phases', () => {
  const base = calculatePrayerTimes(new Date(2026, 5, 15), ISTANBUL, 'diyanet');
  const noon = new Date(2026, 5, 15, 12, 0, 0);
  const dayRes = getSahurIftarCountdown(base, noon);
  assert.equal(dayRes.phase, 'oruç');
  assert.equal(dayRes.targetTime, base.aksam);
  assert.ok(dayRes.progressPercent > 0 && dayRes.progressPercent < 100);

  const night = new Date(2026, 5, 15, 23, 30, 0);
  const nightRes = getSahurIftarCountdown(base, night);
  assert.equal(nightRes.phase, 'gece');
  assert.equal(nightRes.targetTime, base.imsak);
});

test('hanefi asr is strictly later than standard asr', () => {
  const date = new Date(2026, 5, 15);
  const std = calculatePrayerTimes(date, ISTANBUL, 'diyanet', 'standart');
  const han = calculatePrayerTimes(date, ISTANBUL, 'diyanet', 'hanefi');
  assert.ok(
    timeStringToMinutes(han.ikindi) > timeStringToMinutes(std.ikindi) + 20,
    `Expected Hanefi ikindi later than standard (${han.ikindi} vs ${std.ikindi})`
  );
  const diffs = getMethodDiffMinutes(std, han);
  assert.ok(diffs.ikindi > 20);
  assert.equal(diffs.ogle, 0);
});

test('generateYearlyCalendarCsv outputs 365 data rows plus BOM header for 2026', () => {
  const csv = generateYearlyCalendarCsv(2026, ISTANBUL, 'diyanet', 'standart');
  assert.ok(csv.startsWith('\uFEFFTarih,'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 366); // 1 header + 365 days
});
