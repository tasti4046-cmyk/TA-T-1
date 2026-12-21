import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALCULATION_METHOD_INFO,
  buildPrayerComparisonMatrix,
} from './prayerTimes';
import { CITIES } from '../data/cities';
import {
  DEFAULT_APK_CONFIG,
  FEATURE_CATALOG_MATRIX,
  buildApkShareSummary,
  computeBufferSha256Hex,
  generateBuildApkWorkflowYaml,
  generateBuildWorkerScript,
  generateCapacitorConfig,
  generateManifestJson,
  generateServiceWorkerJs,
  generateSqliteRoomSchemaSql,
  generateStandaloneServerJs,
  isSafeHttpUrl,
  sanitizePackageId,
  verifyDownloadedBufferIntegrity,
  verifyKeystoreCompatibility,
} from './apkTools';
import { migrateLegacyStateObject } from './storage';
import {
  buildQrSafeSyncCode,
  decodeDeviceSyncCode,
  encodeDeviceSyncCode,
} from './syncCode';
import {
  getAyahAudioMirrors,
  getSurahAudioMirrors,
  verifySurahTextSync,
} from './quranApi';
import { createDefaultState } from '../data/academyAndQuiz';
import { computeHatimChecksum, computePrayerStreak } from './worshipMath';
import { enqueueCommunityAction, mergeCommunityWithQueue } from './communityQueue';
import {
  applyNoiseGate,
  buildRabtPairs,
  buildSurahHeatmapScores,
  computeHifzProgress,
  computeReadingWpm,
  computeRmsLevel,
  detectAyahJump,
  detectMuteshabihHint,
  isVoiceActive,
  maskArabicWord,
  matchRecitedWords,
  scanTajwidCues,
  scheduleTarteelReview,
  shouldMaskWordAtIndex,
} from './tarteelLogic';
import { VERIFIED_OFFLINE_SURAHS } from '../data/quranCatalog';

test('prayer comparison matrix marks astronomik verified: false and never averages profiles', () => {
  assert.equal(CALCULATION_METHOD_INFO.diyanet.verified, true);
  assert.equal(CALCULATION_METHOD_INFO.fazilet.verified, true);
  assert.equal(CALCULATION_METHOD_INFO.astronomik.verified, false);

  const matrix = buildPrayerComparisonMatrix(
    new Date('2026-12-21T08:00:00Z'),
    CITIES[0],
    'fazilet',
    'standart',
    0
  );
  assert.equal(matrix.profiles.astronomik.verified, false);
  assert.equal(matrix.profiles.diyanet.verified, true);
  assert.equal(matrix.rows.length, 6);
  // Selected time must strictly equal selected profile (no averaging)
  for (const row of matrix.rows) {
    assert.equal(row.selectedTime, row.fazilet);
  }

  const shifted = buildPrayerComparisonMatrix(
    new Date('2026-12-21T08:00:00Z'),
    CITIES[0],
    'diyanet',
    'standart',
    5
  );
  assert.notEqual(shifted.rows[0].diyanet, matrix.rows[0].diyanet);
});

test('apkTools enforces Drivesız Capacitor CI, rejects SHA-256 mismatches, checks keystore compatibility, and emits full artifacts', async () => {
  assert.equal(sanitizePackageId('com.gonulleresifa.app'), 'com.gonulleresifa.app');
  assert.equal(sanitizePackageId('INVALID!!'), DEFAULT_APK_CONFIG.packageId);
  assert.equal(isSafeHttpUrl('https://gonulleresifa.com/api/release/basim.apk'), true);
  assert.equal(isSafeHttpUrl('/api/release/basim.apk'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);

  const yamlDebug = generateBuildApkWorkflowYaml({
    ...DEFAULT_APK_CONFIG,
    targetProfile: 'debug',
  });
  assert.match(yamlDebug, /Capacitor/);
  assert.doesNotMatch(yamlDebug, /Kapasitör/i);
  assert.doesNotMatch(yamlDebug, /rclone|GOOGLE_DRIVE|GDRIVE/i);
  assert.match(yamlDebug, /APP_TARGET_PROFILE: 'debug'/);
  assert.match(yamlDebug, /assembleDebug/);
  assert.match(yamlDebug, /upload-artifact@v4/);
  assert.match(yamlDebug, /RELEASE_API_URL/);

  const yamlRelease = generateBuildApkWorkflowYaml({
    ...DEFAULT_APK_CONFIG,
    targetProfile: 'release',
  });
  assert.match(yamlRelease, /APP_TARGET_PROFILE: 'release'/);
  assert.match(yamlRelease, /default: 'release'/);

  const cap = generateCapacitorConfig(DEFAULT_APK_CONFIG);
  assert.match(cap, /Capacitor/);
  assert.match(cap, /com\.gonulleresifa\.app/);
  assert.match(generateBuildWorkerScript(DEFAULT_APK_CONFIG), /assembleDebug/);
  assert.match(generateStandaloneServerJs(), /\/api\/release\/latest/);
  assert.match(generateManifestJson(), /Gönüllere Şifa/);
  assert.match(generateServiceWorkerJs(), /gs-kulliye-shell-v2/);
  assert.match(generateSqliteRoomSchemaSql(), /tarteel_cards/);

  const data = new TextEncoder().encode('gonullere-sifa');
  const hex = await computeBufferSha256Hex(data.buffer);
  assert.equal(hex.length, 64);

  const okVerify = await verifyDownloadedBufferIntegrity(data.buffer, hex);
  assert.equal(okVerify.actualSha256, hex);
  await assert.rejects(
    verifyDownloadedBufferIntegrity(data.buffer, 'f'.repeat(64)),
    /SHA-256 bütünlük doğrulaması başarısız/
  );

  assert.equal(
    verifyKeystoreCompatibility({
      packageId: 'com.gonulleresifa.app',
      currentFingerprint: 'AAA',
      incomingFingerprint: 'BBB',
    }).compatible,
    false
  );
  assert.equal(
    verifyKeystoreCompatibility({
      packageId: 'com.gonulleresifa.app',
      currentFingerprint: 'AAA',
      incomingFingerprint: 'AAA',
    }).compatible,
    true
  );

  const summary = buildApkShareSummary(DEFAULT_APK_CONFIG, {
    fileName: 'basim.apk',
    sha256: hex,
  });
  assert.match(summary, /SHA-256:/);
  assert.ok(FEATURE_CATALOG_MATRIX.length >= 10);
});

test('migrateLegacyStateObject upgrades v1 data to gs_state_v2 without data loss and strips driveFolderId', () => {
  const def = createDefaultState() as unknown as Record<string, unknown>;
  const legacyV1 = {
    settings: {
      ...(def.settings as Record<string, unknown>),
      displayName: 'Eski Okur',
      apkConfig: {
        packageId: 'com.gonulleresifa.app',
        versionName: '1.0.2',
        versionCode: 3,
        driveFolderId: 'LEGACY_DRIVE_ID',
        downloadUrl: 'https://gonulleresifa.com/basim.apk',
        releaseNotes: 'Not',
      },
    },
  };
  const migrated = migrateLegacyStateObject(legacyV1, def);
  const migratedSettings = migrated.settings as Record<string, unknown>;
  const migratedApk = migratedSettings.apkConfig as Record<string, unknown>;
  assert.equal(migratedSettings.displayName, 'Eski Okur');
  assert.equal(migratedApk.versionName, '1.0.2');
  assert.equal('driveFolderId' in migratedApk, false);
});

test('device sync code GS2 encodes and decodes notes, bookmarks, reading circles, and keeps QR payload valid', () => {
  const def = createDefaultState();
  def.settings.displayName = 'Test Gönül';
  def.settings.prayerOffsetMinutes = -3;
  def.notes = [
    {
      id: 'n-1',
      surahNumber: 1,
      ayahNumber: 5,
      surahName: 'Fâtiha',
      text: 'İyyâke na’büdü tefekkürü',
      updatedAt: '2026-12-20T00:00:00Z',
    },
  ];
  def.bookmarks = [
    {
      id: 'b-1',
      type: 'ayah',
      refKey: 'ayah:1:1',
      title: 'Fâtiha 1',
      subtitle: 'Rahmân ve Rahîm',
      source: 'Arşiv',
      createdAt: '2026-12-20T00:00:00Z',
    },
  ];
  def.communityItems[0].joined = true;

  const code = encodeDeviceSyncCode(def);
  assert.equal(code.startsWith('GS2:'), true);
  const decoded = decodeDeviceSyncCode(code);
  assert.ok(decoded);
  assert.equal(decoded?.settings.displayName, 'Test Gönül');
  assert.equal(decoded?.settings.prayerOffsetMinutes, -3);
  assert.equal(decoded?.settings.apkConfig?.packageId, 'com.gonulleresifa.app');
  assert.equal(decoded?.notes?.length, 1);
  assert.equal(decoded?.bookmarks?.length, 1);
  assert.deepEqual(decoded?.joinedCommunityIds, ['com-1']);
  assert.equal(decodeDeviceSyncCode('INVALID_CODE'), null);

  // Oversized notes list triggers valid compact QR fallback (never sliced base64)
  for (let i = 0; i < 30; i += 1) {
    def.notes.push({
      id: `n-extra-${i}`,
      surahNumber: 2,
      ayahNumber: i + 1,
      surahName: 'Bakara',
      text: 'A'.repeat(200),
      updatedAt: '2026-12-20T00:00:00Z',
    });
  }
  const qrPack = buildQrSafeSyncCode(def);
  assert.equal(qrPack.isCompactQr, true);
  assert.ok(qrPack.qrCode.length < qrPack.fullCode.length);
  const decodedQr = decodeDeviceSyncCode(qrPack.qrCode);
  assert.ok(decodedQr);
  assert.equal(decodedQr?.settings.displayName, 'Test Gönül');
});

test('quranApi provides multi-mirror audio URLs and verifies ayah/text sync integrity', () => {
  const ayahMirrors = getAyahAudioMirrors('ar.alafasy', 1, 1, 1);
  assert.equal(ayahMirrors.length, 3);
  assert.match(ayahMirrors[0], /cdn\.islamic\.network\/quran\/audio\/128/);
  assert.match(ayahMirrors[2], /everyayah\.com\/data\/Alafasy_128kbps\/001001\.mp3/);

  const surahMirrors = getSurahAudioMirrors('ar.husary', 94);
  assert.equal(surahMirrors.length, 3);
  assert.match(surahMirrors[2], /094\.mp3$/);

  const fatiha = VERIFIED_OFFLINE_SURAHS[1];
  assert.equal(verifySurahTextSync(fatiha, 7).synced, true);
  assert.equal(verifySurahTextSync(fatiha.slice(0, 5), 7).synced, false);
});

test('tarteel word matching normalizes Arabic hareke and marks skipped words as missed', () => {
  const target = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
  const spokenSkipMiddle = 'بسم الله الرحيم';
  const res = matchRecitedWords(target, spokenSkipMiddle);
  assert.equal(res.words[0].status, 'matched');
  assert.equal(res.words[1].status, 'matched');
  assert.equal(res.words[2].status, 'missed');
  assert.equal(res.words[3].status, 'matched');
  assert.equal(res.missedCount, 1);

  // False-positive override flips missed word to matched
  const resOverride = matchRecitedWords(target, spokenSkipMiddle, [2]);
  assert.equal(resOverride.missedCount, 0);
  assert.equal(resOverride.accuracyPercent, 100);
});

test('tarteel progressive masking, muteshabih hints, tajwid cues, rabt pairs, and jump detection work', () => {
  assert.equal(shouldMaskWordAtIndex(0, 4, 'none'), false);
  assert.equal(shouldMaskWordAtIndex(0, 4, 'full'), true);
  assert.equal(shouldMaskWordAtIndex(3, 4, 'last_word'), false);
  assert.equal(shouldMaskWordAtIndex(0, 4, 'last_word'), true);
  assert.match(maskArabicWord('الرحمن', 0, 4, 'first_letter', false), /•••$/);

  const fatiha = VERIFIED_OFFLINE_SURAHS[1];
  assert.ok(fatiha && fatiha.length >= 4);
  const rabt = buildRabtPairs(fatiha);
  assert.equal(rabt.length, fatiha.length - 1);

  const hint = detectMuteshabihHint(fatiha[0].arabic);
  assert.ok(hint);

  const cues = scanTajwidCues(fatiha[0].arabic);
  assert.ok(cues.length > 0);

  const jump = detectAyahJump(fatiha, 0, fatiha[3].arabic);
  assert.ok(jump);
  assert.equal(jump?.jumpedToIdx, 3);
});

test('tarteel RMS/VAD, noise gate, WPM, SM-2 scheduler, and 114-surah heatmap work accurately', () => {
  const rms = computeRmsLevel([0.2, -0.2, 0.2, -0.2]);
  assert.ok(rms > 0.19 && rms < 0.21);
  assert.equal(applyNoiseGate(0.01, 0.03, true), 0);
  assert.equal(applyNoiseGate(0.05, 0.03, true), 0.05);
  assert.equal(isVoiceActive(0.08, 0.02), true);
  assert.equal(computeReadingWpm(15, 30), 30);

  const c1 = scheduleTarteelReview(undefined, 1, 1, 'saglam', new Date('2026-12-20T00:00:00Z'));
  assert.equal(c1.intervalDays, 7);
  const c2 = scheduleTarteelReview(c1, 1, 1, 'zayif', new Date('2026-12-27T00:00:00Z'));
  assert.equal(c2.intervalDays, 1);
  assert.equal(c2.lapses, 1);

  const progress = computeHifzProgress({ '1:1': c1 }, 7, new Date('2026-12-21T00:00:00Z').getTime());
  assert.equal(progress.strongCount, 1);
  assert.equal(progress.progressPercent, 14);

  const map = buildSurahHeatmapScores({ '1:1': c1 }, [112], [
    { number: 1, ayahCount: 7 },
    { number: 112, ayahCount: 4 },
  ]);
  assert.equal(map[0].reviewedCount, 1);
  assert.equal(map[1].score, 100);
});

test('computeHatimChecksum produces deterministic integrity tag invariant to juz order', () => {
  const def = createDefaultState();
  const cA = computeHatimChecksum({ ...def.hatim, completedPages: 40, completedJuz: [2, 1] });
  const cB = computeHatimChecksum({ ...def.hatim, completedPages: 40, completedJuz: [1, 2] });
  const cC = computeHatimChecksum({ ...def.hatim, completedPages: 41, completedJuz: [1, 2] });
  assert.match(cA, /^HTM-[0-9A-F]{8}$/);
  assert.equal(cA, cB);
  assert.notEqual(cA, cC);
});

test('computePrayerStreak preserves yesterday streak via grace window until today is logged', () => {
  const ref = new Date('2026-12-20T10:00:00Z');
  const logs = {
    '2026-12-19': { date: '2026-12-19', fajr: true, dhuhr: false, asr: false, maghrib: false, isha: false, witr: false, duha: false, teheccud: false },
    '2026-12-18': { date: '2026-12-18', fajr: true, dhuhr: true, asr: false, maghrib: false, isha: false, witr: false, duha: false, teheccud: false },
  };
  const streak = computePrayerStreak(logs, ref);
  assert.equal(streak.streakDays, 2);
  assert.equal(streak.graceProtected, true);
});

test('communityQueue deduplicates opposing toggles and reconciles offline counts safely', () => {
  let q = enqueueCommunityAction([], {
    id: 'q1',
    kind: 'join',
    itemId: 'com-s1',
    leave: false,
    queuedAt: '2026-12-20T10:00:00Z',
  });
  assert.equal(q.length, 1);

  const merged = mergeCommunityWithQueue(
    [
      {
        id: 'com-s1',
        type: 'grup_zikri',
        author: 'Halka',
        title: 'Salavat',
        description: 'Zikir',
        count: 100,
        createdAt: '2026-12-20T08:00:00Z',
      },
    ],
    [],
    q
  );
  assert.equal(merged[0].count, 101);
  assert.equal(merged[0].joined, true);

  // Opposing toggle cancels queued action
  q = enqueueCommunityAction(q, {
    id: 'q2',
    kind: 'join',
    itemId: 'com-s1',
    leave: true,
    queuedAt: '2026-12-20T10:01:00Z',
  });
  assert.equal(q.length, 0);
});


