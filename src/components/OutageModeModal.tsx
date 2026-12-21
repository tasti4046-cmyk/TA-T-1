import React, { useMemo, useState } from 'react';
import { BookOpen, Clock, ShieldAlert, StickyNote, X } from 'lucide-react';
import type { AppStateData, AyahNote, PrayerName } from '../types/app';
import { SURAHS, VERIFIED_OFFLINE_SURAHS } from '../data/quranCatalog';
import { DUAS } from '../data/spiritualLibrary';
import {
  PRAYER_LABELS,
  applyPrayerOffset,
  calculatePrayerTimes,
  getNextPrayerCountdown,
} from '../utils/prayerTimes';

interface OutageModeModalProps {
  open: boolean;
  onClose: () => void;
  state: AppStateData;
  now: Date;
  onSaveNote: (note: Omit<AyahNote, 'id' | 'updatedAt'>) => void;
}

type OutageTab = 'vakit' | 'dualar' | 'defterim';

const CORE_OFFLINE_SURAH_IDS = [1, 94, 103, 108, 112, 113, 114];

export function OutageModeModal({
  open,
  onClose,
  state,
  now,
  onSaveNote,
}: OutageModeModalProps) {
  const [tab, setTab] = useState<OutageTab>('vakit');
  const [selectedSurahId, setSelectedSurahId] = useState<number>(1);
  const [noteInput, setNoteInput] = useState('');
  const [noteSavedMsg, setNoteSavedMsg] = useState('');

  const localTimes = useMemo(() => {
    const raw = calculatePrayerTimes(
      now,
      state.settings.city,
      state.settings.calculationMethod,
      state.settings.asrMethod || 'standart'
    );
    return applyPrayerOffset(raw, state.settings.prayerOffsetMinutes || 0);
  }, [now, state.settings.city, state.settings.calculationMethod, state.settings.asrMethod, state.settings.prayerOffsetMinutes]);

  const countdown = useMemo(() => getNextPrayerCountdown(localTimes, now), [localTimes, now]);

  const emergencyDuas = useMemo(() => {
    const prioritized = DUAS.filter(
      (d) =>
        d.category.includes('Şifa') ||
        d.category.includes('Korunma') ||
        d.category.includes('Sıkıntı') ||
        d.category.includes('Sabah')
    );
    return prioritized.length > 0 ? prioritized : DUAS.slice(0, 6);
  }, []);

  if (!open) return null;

  const surahMeta = SURAHS.find((s) => s.number === selectedSurahId) || SURAHS[0];
  const surahAyahs = VERIFIED_OFFLINE_SURAHS[selectedSurahId] || VERIFIED_OFFLINE_SURAHS[1];
  const prayerOrder: PrayerName[] = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];

  const handleAddOfflineNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = noteInput.trim();
    if (!cleaned) return;
    onSaveNote({
      surahNumber: selectedSurahId,
      ayahNumber: 1,
      surahName: `${surahMeta.nameTurkish} (Kesinti Notu)`,
      text: cleaned,
    });
    setNoteInput('');
    setNoteSavedMsg('Not yerel Defterim belleğine (çevrimdışı) kaydedildi.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Kesinti ve Afet Modu"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] rounded-2xl surface-card border border-[#C8A96A]/55 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0F4C3A] text-[#F2EFE9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#C8A96A] shrink-0" />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold leading-tight">
                Kesinti / Afet Modu (Tam Çevrimdışı)
              </h2>
              <p className="text-[11px] text-[#E5D3AC]">
                Ağ bağlantısı olmadan yerel vakit, hıfz/şifa duaları, çekirdek sûreler ve Defterim erişimi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kesinti modunu kapat"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-[#F2EFE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Subtabs */}
        <div className="px-5 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap gap-2">
          {(
            [
              ['vakit', 'Yerel Vakitler', Clock],
              ['dualar', 'Dualar & Çekirdek Sûreler', BookOpen],
              ['defterim', 'Çevrimdışı Defterim', StickyNote],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                tab === id
                  ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                  : 'surface-elevated text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'vakit' && (
            <div className="space-y-4">
              <div className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                    {state.settings.city.city} · {state.settings.city.district} · Sıfır Ağ (Yerel Astronomik)
                  </p>
                  <p className="font-display text-2xl font-semibold mt-0.5">
                    Sıradaki Vakit: {countdown.nextLabel} ({countdown.nextTime})
                  </p>
                </div>
                <p className="font-display text-3xl font-semibold text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                  {countdown.countdownText}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {prayerOrder.map((key) => {
                  const isNext = countdown.nextName === key && !countdown.isTomorrow;
                  return (
                    <div
                      key={key}
                      className={`rounded-xl p-3 text-center border ${
                        isNext
                          ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]'
                          : 'surface-elevated border-[var(--border-hairline)]'
                      }`}
                    >
                      <p className={`text-xs ${isNext ? 'text-[#E5D3AC]' : 'text-[var(--ink-muted)]'}`}>
                        {PRAYER_LABELS[key]}
                      </p>
                      <p className="text-lg font-semibold tabular-nums mt-1">{localTimes[key]}</p>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Not: Manuel temkin ({state.settings.prayerOffsetMinutes || 0} dk) otomatik uygulanmıştır.
              </p>
            </div>
          )}

          {tab === 'dualar' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-semibold">Çevrimdışı Çekirdek Sûreler</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {CORE_OFFLINE_SURAH_IDS.map((id) => {
                      const s = SURAHS.find((item) => item.number === id);
                      if (!s) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedSurahId(id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                            selectedSurahId === id
                              ? 'bg-[#C8A96A] text-[#080B0A]'
                              : 'surface-elevated text-[var(--ink-muted)]'
                          }`}
                        >
                          {s.nameTurkish}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="surface-elevated rounded-xl p-4 space-y-3">
                  {surahAyahs.map((ayah) => (
                    <div key={ayah.numberInSurah} className="pb-3 border-b border-[var(--border-hairline)] last:border-b-0 last:pb-0">
                      <p dir="rtl" className="font-arabic text-2xl text-right leading-loose">
                        {ayah.arabic}{' '}
                        <span className="text-xs font-sans text-[#C8A96A]">({ayah.numberInSurah})</span>
                      </p>
                      <p className="text-xs text-[var(--ink-muted)] mt-1">{ayah.translation}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xl font-semibold">Korunma, Hıfz ve Şifa Duaları</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {emergencyDuas.slice(0, 6).map((dua) => (
                    <article key={dua.id} className="surface-elevated rounded-xl p-4 space-y-2">
                      <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A]">
                        {dua.category} · {dua.source}
                      </p>
                      <h4 className="font-semibold text-sm">{dua.title}</h4>
                      <p dir="rtl" className="font-arabic text-xl text-right leading-relaxed">
                        {dua.arabic}
                      </p>
                      <p className="text-xs text-[var(--ink-muted)]">{dua.meaning}</p>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'defterim' && (
            <div className="space-y-4">
              <form onSubmit={handleAddOfflineNote} className="space-y-2">
                <label className="text-xs text-[var(--ink-muted)] block">
                  Çevrimdışı Hızlı Not / Emanet Kaydı (Defterim)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Kesinti anında saklamak istediğiniz kısa notu yazın..."
                    className="flex-1 rounded-lg px-3 py-2 text-sm surface-elevated"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold shrink-0"
                  >
                    Yerel Kaydet
                  </button>
                </div>
                {noteSavedMsg && (
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{noteSavedMsg}</p>
                )}
              </form>

              <div className="surface-elevated rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">
                  Kayıtlı Notlarım ({state.notes.length})
                </p>
                {state.notes.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">Henüz kayıtlı not bulunmuyor.</p>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)] text-xs">
                    {state.notes.slice(0, 12).map((n) => (
                      <li key={n.id} className="py-2">
                        <p className="font-medium">
                          {n.surahName} · Ayet {n.ayahNumber}
                        </p>
                        <p className="text-[var(--ink-muted)] mt-0.5">{n.text}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
