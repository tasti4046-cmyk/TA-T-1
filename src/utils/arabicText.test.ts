import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countArabicWords,
  hasTashkeel,
  normalizeArabicSearch,
  stripArabicDiacritics,
  validateArabicIntegrity,
} from './arabicText.ts';

test('stripArabicDiacritics removes hareke and tatweel cleanly', () => {
  assert.equal(stripArabicDiacritics('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ'), 'بسم ٱلله ٱلرحمن');
});

test('normalizeArabicSearch matches vocalized Uthmani text from plain Arabic query', () => {
  const ayah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
  const normalizedAyah = normalizeArabicSearch(ayah);
  assert.ok(normalizedAyah.includes(normalizeArabicSearch('الله')));
  assert.ok(normalizedAyah.includes(normalizeArabicSearch('الرحمن')));
  assert.ok(normalizedAyah.includes(normalizeArabicSearch('الرحيم')));
});

test('hasTashkeel detects vocalization marks accurately', () => {
  assert.equal(hasTashkeel('ٱلْحَمْدُ لِلَّهِ'), true);
  assert.equal(hasTashkeel('الحمد لله'), false);
});

test('validateArabicIntegrity reports clean integrity and catches replacement chars', () => {
  const ok = validateArabicIntegrity([
    { numberInSurah: 1, arabic: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ' },
    { numberInSurah: 2, arabic: 'ٱللَّهُ ٱلصَّمَدُ' },
  ]);
  assert.equal(ok.valid, true);
  assert.equal(ok.diacriticRatio, 100);
  assert.equal(ok.totalArabicWords, 6);
  assert.equal(countArabicWords('قُلْ هُوَ ٱللَّهُ أَحَدٌ'), 4);

  const bad = validateArabicIntegrity([{ numberInSurah: 1, arabic: 'abc \uFFFD' }]);
  assert.equal(bad.valid, false);
  assert.ok(bad.issues.length >= 1);
});
