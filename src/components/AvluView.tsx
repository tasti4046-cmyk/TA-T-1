import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  Compass,
  Eye,
  EyeOff,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppStateData,
  AvluCardConfig,
  BookmarkItem,
  DailyPrayerTimes,
  NavTab,
  PrayerName,
} from '../types/app';
import { DAILY_VERSES, SURAHS } from '../data/quranCatalog';
import { DUAS, ESMA_UL_HUSNA, HADITHS, RELIGIOUS_DAYS_2026_2027 } from '../data/spiritualLibrary';
import {
  PRAYER_LABELS,
  getGregorianDateString,
  getHijriDateString,
  getKerahatStatus,
  getNextPrayerCountdown,
  getTeheccudWindow,
  getUpcomingReligiousDays,
} from '../utils/prayerTimes';
import { calculateHatimProgress, countCompletedDailyPrayers } from '../utils/worshipMath';
import { ProgressRing, SafeImage, playTasbihTone } from './ui/Shared';

const HERO_IMG = '/src/assets/images/hero_kulliye_courtyard_1797830968146.jpg';

interface AvluViewProps {
  state: AppStateData;
  now: Date;
  prayerTimes: DailyPrayerTimes;
  announcements: { id: string; title: string; body: string; source: string }[];
  onNavigate: (tab: NavTab, subSection?: string) => void;
  onUpdateLayout: (layout: AvluCardConfig[]) => void;
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, category: string) => void;
  onDeleteTask: (id: string) => void;
  onOpenSurah: (surahNumber: number) => void;
  onIncrementZikr: (zikrId: string) => void;
  onRemoveBookmark: (id: string) => void;
  onOpenBookmark: (bookmark: BookmarkItem) => void;
  onOpenOutageMode: () => void;
}

const MODULE_NAV_MAP: Record<string, { tab: NavTab; sub?: string }> = {
  Avlu: { tab: 'avlu' },
  "Kur'an Okuma": { tab: 'kuran' },
  'Yapay Zekâ Asistan': { tab: 'kesfet', sub: 'asistan' },
  'Dua Kütüphanesi': { tab: 'kesfet', sub: 'dua' },
  'İslami Akademi': { tab: 'kesfet', sub: 'akademi' },
  Keşfet: { tab: 'kesfet' },
  'Kıble Pusulası': { tab: 'ibadet', sub: 'kible' },
  Zikirmatik: { tab: 'ibadet', sub: 'zikir' },
  'Namaz Vakitleri': { tab: 'ibadet', sub: 'namaz' },
  'Profil ve Ayarlar': { tab: 'profil' },
};

export function AvluView({
  state,
  now,
  prayerTimes,
  announcements,
  onNavigate,
  onUpdateLayout,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onOpenSurah,
  onIncrementZikr,
  onRemoveBookmark,
  onOpenBookmark,
  onOpenOutageMode,
}: AvluViewProps) {
  const [editingLayout, setEditingLayout] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState('İbadet');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');

  const dayIndex = now.getDate() % DAILY_VERSES.length;
  const dailyVerse = DAILY_VERSES[dayIndex];
  const dailyHadith = HADITHS[now.getDate() % HADITHS.length];
  const dailyDua = DUAS[now.getDate() % DUAS.length];
  const dailyZikr = state.zikrs[now.getDate() % state.zikrs.length] || state.zikrs[0];

  const nextPrayer = useMemo(() => getNextPrayerCountdown(prayerTimes, now), [prayerTimes, now]);
  const kerahat = useMemo(() => getKerahatStatus(prayerTimes, now), [prayerTimes, now]);
  const teheccud = useMemo(() => getTeheccudWindow(prayerTimes), [prayerTimes]);
  const hatimProgress = useMemo(() => calculateHatimProgress(state.hatim), [state.hatim]);
  const upcomingReligiousDays = useMemo(
    () => getUpcomingReligiousDays(RELIGIOUS_DAYS_2026_2027, now, 4),
    [now]
  );

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLocaleLowerCase('tr-TR');
    if (q.length < 2) return { surahs: [], duas: [], hadiths: [], esma: [] };
    return {
      surahs: SURAHS.filter(
        (s) =>
          s.nameTurkish.toLocaleLowerCase('tr-TR').includes(q) ||
          s.meaningTurkish.toLocaleLowerCase('tr-TR').includes(q) ||
          String(s.number) === q
      ).slice(0, 6),
      duas: DUAS.filter(
        (d) =>
          d.title.toLocaleLowerCase('tr-TR').includes(q) ||
          d.meaning.toLocaleLowerCase('tr-TR').includes(q) ||
          d.category.toLocaleLowerCase('tr-TR').includes(q)
      ).slice(0, 4),
      hadiths: HADITHS.filter(
        (h) =>
          h.text.toLocaleLowerCase('tr-TR').includes(q) ||
          h.topic.toLocaleLowerCase('tr-TR').includes(q) ||
          h.source.toLocaleLowerCase('tr-TR').includes(q)
      ).slice(0, 4),
      esma: ESMA_UL_HUSNA.filter(
        (e) =>
          e.name.toLocaleLowerCase('tr-TR').includes(q) ||
          e.meaning.toLocaleLowerCase('tr-TR').includes(q)
      ).slice(0, 4),
    };
  }, [globalQuery]);

  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayPrayersCompleted = countCompletedDailyPrayers(state.prayerLogs[todayISO]);
  const todayZikrTotal = state.zikrLogs
    .filter((l) => l.date === todayISO)
    .reduce((acc, item) => acc + item.count, 0);

  const sortedLayout = useMemo(
    () => [...state.settings.avluLayout].sort((a, b) => a.order - b.order),
    [state.settings.avluLayout]
  );

  const toggleCardVisibility = (id: AvluCardConfig['id']) => {
    const next = sortedLayout.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c));
    onUpdateLayout(next);
  };

  const moveCard = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sortedLayout.length) return;
    const copy = [...sortedLayout];
    const tmp = copy[index];
    copy[index] = copy[target];
    copy[target] = tmp;
    onUpdateLayout(copy.map((item, idx) => ({ ...item, order: idx })));
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTaskTitle.trim();
    if (!cleaned) return;
    onAddTask(cleaned, newTaskCategory);
    setNewTaskTitle('');
  };

  const greetingText = (() => {
    const h = now.getHours();
    if (h < 6) return 'Huzurlu seherler';
    if (h < 12) return 'Hayırlı sabahlar';
    if (h < 17) return 'Hayırlı günler';
    if (h < 21) return 'Hayırlı akşamlar';
    return 'Huzurlu geceler';
  })();

  const prayerOrder: PrayerName[] = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];

  const renderSection = (card: AvluCardConfig) => {
    switch (card.id) {
      case 'prayer':
        return (
          <section key={card.id} className="surface-card rounded-2xl p-5 md:p-6">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <p className="text-xs text-[var(--ink-muted)] mb-1">
                  {state.settings.city.city}, {state.settings.city.district} · {prayerTimes.providerLabel}
                </p>
                <h2 className="font-display text-2xl md:text-3xl font-semibold">
                  Sıradaki Vakit: {nextPrayer.nextLabel} ({nextPrayer.nextTime})
                </h2>
              </div>
              <div className="text-left md:text-right">
                <p className="text-xs text-[var(--ink-muted)]">Kalan süre</p>
                <p className="font-display text-3xl font-semibold tracking-wide text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                  {nextPrayer.countdownText}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {prayerOrder.map((key) => {
                const isNext = nextPrayer.nextName === key && !nextPrayer.isTomorrow;
                const isCurrent = nextPrayer.currentName === key;
                return (
                  <div
                    key={key}
                    className={`rounded-xl px-3 py-3 text-center transition-colors border ${
                      isNext
                        ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/50'
                        : isCurrent
                        ? 'surface-elevated border-[#C8A96A]/35'
                        : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    <p
                      className={`text-xs mb-1 ${
                        isNext ? 'text-[#E5D3AC]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {PRAYER_LABELS[key]}
                    </p>
                    <p className="text-base font-semibold tabular-nums">{prayerTimes[key]}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
              <span>{kerahat.reason}</span>
              <span className="tabular-nums">Teheccüd vakti: {teheccud}</span>
            </div>
          </section>
        );

      case 'daily_wisdom':
        return (
          <section key={card.id} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <article className="surface-card rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-3">
                  Günün Ayeti · {dailyVerse.surah}
                </p>
                <p className="font-arabic text-2xl md:text-[26px] text-right mb-4 leading-loose">
                  {dailyVerse.arabic}
                </p>
                <p className="text-sm md:text-[15px] leading-relaxed text-[var(--ink-primary)]/90">
                  “{dailyVerse.translation}”
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between">
                <span className="text-xs text-[var(--ink-muted)]">Tefekkür ve okuma</span>
                <button
                  type="button"
                  onClick={() => onNavigate('kuran')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C6A2B] dark:text-[#C8A96A] hover:underline whitespace-nowrap"
                >
                  Mushaf’ta Aç <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            <div className="grid grid-cols-1 gap-4">
              <article className="surface-card rounded-2xl p-5">
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-2">
                  Günün Hadisi · {dailyHadith.grade} · {dailyHadith.source}
                </p>
                <p className="font-display text-xl leading-snug mb-2">“{dailyHadith.text}”</p>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{dailyHadith.explanation}</p>
              </article>

              <article className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
                    Günün Duası · {dailyDua.source}
                  </p>
                  <p className="text-sm font-medium mb-1">{dailyDua.title}</p>
                  <p className="text-xs text-[var(--ink-muted)] line-clamp-2">{dailyDua.meaning}</p>
                </div>
                <div className="shrink-0 sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-[var(--border-hairline)] space-y-1.5">
                  <p className="text-xs text-[var(--ink-muted)]">Günün Zikri</p>
                  <p className="text-sm font-semibold">{dailyZikr.title}</p>
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                    {dailyZikr.count} / {dailyZikr.target}
                  </p>
                  <div className="flex sm:justify-end items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onIncrementZikr(dailyZikr.id);
                        playTasbihTone(state.settings.soundOnZikr);
                        if (state.settings.vibrateOnZikr && typeof navigator !== 'undefined' && navigator.vibrate) {
                          navigator.vibrate(15);
                        }
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium hover:bg-[#14634C] tabular-nums"
                    >
                      +1 Çek
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('ibadet', 'zikir')}
                      className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] hover:underline"
                    >
                      Aç
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </section>
        );

      case 'worship_summary':
        return (
          <section key={card.id} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <ProgressRing
                value={todayPrayersCompleted}
                max={5}
                label={`${todayPrayersCompleted}/5`}
              />
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Günlük Namaz</p>
                <p className="text-base font-semibold">
                  {todayPrayersCompleted === 5 ? 'Tümü eda edildi' : `${5 - todayPrayersCompleted} vakit kaldı`}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('ibadet', 'namaz')}
                  className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] hover:underline mt-0.5"
                >
                  Namaz takibine git
                </button>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <ProgressRing
                value={todayZikrTotal}
                max={state.settings.dailyZikrGoal}
                label={`${todayZikrTotal}`}
              />
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Günlük Zikir</p>
                <p className="text-base font-semibold tabular-nums">
                  Hedef {state.settings.dailyZikrGoal}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('ibadet', 'zikir')}
                  className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] hover:underline mt-0.5"
                >
                  Zikirmatiği aç
                </button>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <ProgressRing
                value={state.completedLessons.length}
                max={8}
                label={`${state.completedLessons.length}/8`}
              />
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Akademi İlerlemesi</p>
                <p className="text-base font-semibold tabular-nums">
                  Test doğruluğu: {state.quizStats.answered > 0 ? Math.round((state.quizStats.correct / state.quizStats.answered) * 100) : 0}%
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('kesfet', 'akademi')}
                  className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] hover:underline mt-0.5"
                >
                  Derslere devam et
                </button>
              </div>
            </div>
          </section>
        );

      case 'quran_hatim':
        return (
          <section key={card.id} className="surface-card rounded-2xl p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--ink-muted)] mb-1">
                  Kur’an ve Hatim Takibi · {state.hatim.completedJuz.length}/30 Cüz tamamlandı
                </p>
                <h3 className="font-display text-2xl font-semibold">
                  {state.hatim.completedPages} / {state.hatim.totalPages} sayfa
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenSurah(state.hatim.lastReadSurah || 1)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium hover:bg-[#14634C] transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4" />
                Son Okunan Yerden Devam
              </button>
            </div>

            <div className="mt-4 h-2.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#C8A96A] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(1, hatimProgress.percent))}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
              <span>Tamamlanan: %{hatimProgress.percent}</span>
              <span>Kalan: {hatimProgress.remainingPages} sayfa</span>
              <span>
                Günlük {state.hatim.dailyGoalPages} sayfa ile tahmini {hatimProgress.estimatedDaysRemaining} gün
              </span>
            </div>
          </section>
        );

      case 'quick_actions':
        return (
          <section key={card.id}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Kıble Pusulası', desc: 'Kâbe yönü', icon: Compass, onClick: () => onNavigate('ibadet', 'kible') },
                { label: 'Zikirmatik', desc: 'Tesbihat', icon: Sparkles, onClick: () => onNavigate('ibadet', 'zikir') },
                { label: 'Dua Kütüphanesi', desc: 'Günlük dualar', icon: Heart, onClick: () => onNavigate('kesfet', 'dua') },
                { label: 'İslami Akademi', desc: 'Elif-Ba & Tecvid', icon: BookOpen, onClick: () => onNavigate('kesfet', 'akademi') },
                { label: 'İslami Asistan', desc: 'Kaynaklı soru', icon: MessageSquare, onClick: () => onNavigate('kesfet', 'asistan') },
                { label: 'Görsel Galeri', desc: 'Kart tasarla', icon: ImageIcon, onClick: () => onNavigate('kesfet', 'galeri') },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="surface-card rounded-xl p-4 text-left hover:border-[#C8A96A]/50 transition-colors min-h-[88px] flex flex-col justify-between"
                  >
                    <Icon className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
                    <div className="mt-3">
                      <p className="text-sm font-semibold leading-tight">{item.label}</p>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );

      case 'daily_tasks':
        return (
          <section key={card.id} className="surface-card rounded-2xl p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-2xl font-semibold">Günlük Manevi Görevler</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  {state.tasks.filter((t) => t.completed).length} / {state.tasks.length} tamamlandı
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {state.tasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex items-center gap-3 text-left flex-1 min-h-[36px]"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? 'bg-[#0F4C3A] border-[#0F4C3A] text-[#F2EFE9]'
                          : 'border-[var(--ink-muted)]/50'
                      }`}
                    >
                      {task.completed && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span
                      className={`text-sm ${
                        task.completed ? 'line-through text-[var(--ink-muted)]' : ''
                      }`}
                    >
                      {task.title}
                    </span>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-[var(--ink-muted)]">{task.category}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`${task.title} görevini sil`}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleTaskSubmit} className="mt-4 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Yeni manevi görev veya hedef ekle..."
                className="flex-1 rounded-lg px-3.5 py-2.5 text-sm surface-elevated focus:outline-none focus:ring-1 focus:ring-[#C8A96A]"
              />
              <select
                aria-label="Görev kategorisi"
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value)}
                className="rounded-lg px-3 py-2.5 text-sm surface-elevated focus:outline-none"
              >
                <option value="İbadet">İbadet</option>
                <option value="Kur'an">Kur'an</option>
                <option value="Dua">Dua</option>
                <option value="Zikir">Zikir</option>
                <option value="İlim">İlim</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium hover:bg-[#14634C] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Ekle
              </button>
            </form>
          </section>
        );

      case 'favorites':
        return (
          <section key={card.id} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <h3 className="font-display text-xl font-semibold mb-3">Favori İçerikler</h3>
              {state.bookmarks.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)] py-4">
                  Henüz favori eklemediniz. Kur’an, dua veya hadis ekranlarından beğendiklerinizi kaydedebilirsiniz.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {state.bookmarks.slice(0, 5).map((b) => (
                    <li key={b.id} className="py-2.5 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenBookmark(b)}
                        className="text-left min-w-0 flex-1 hover:text-[#C8A96A] transition-colors"
                      >
                        <p className="text-sm font-medium">{b.title}</p>
                        <p className="text-xs text-[var(--ink-muted)] mt-0.5 line-clamp-1">
                          {b.subtitle} · {b.source}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(b.id)}
                        aria-label={`${b.title} favoriden kaldır`}
                        className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-red-500 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="surface-card rounded-2xl p-5">
              <h3 className="font-display text-xl font-semibold mb-3">Son Kullanılan Modüller</h3>
              <div className="divide-y divide-[var(--border-hairline)]">
                {state.recentModules.slice(0, 5).map((mod, idx) => {
                  const target = MODULE_NAV_MAP[mod];
                  return (
                    <button
                      key={`${mod}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (target) onNavigate(target.tab, target.sub);
                        else onNavigate('avlu');
                      }}
                      className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#C8A96A] transition-colors text-left"
                    >
                      <span>{mod}</span>
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                        Aç <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'religious_days':
        return (
          <section key={card.id} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-xl font-semibold">Yaklaşan Dini Günler</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('kesfet', 'takvim')}
                  className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] hover:underline"
                >
                  Hicri Takvim
                </button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {upcomingReligiousDays.length === 0 ? (
                  <p className="text-sm text-[var(--ink-muted)] py-4">
                    Listelenen yaklaşan dini gün bulunmuyor.
                  </p>
                ) : (
                  upcomingReligiousDays.map(({ item: d, label }) => (
                    <div key={d.isoDate + d.title} className="py-2.5 flex items-baseline justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{d.title}</p>
                        <p className="text-xs text-[var(--ink-muted)] truncate">{d.desc}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] whitespace-nowrap tabular-nums">
                          {d.date}
                        </p>
                        <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">{label}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <h3 className="font-display text-xl font-semibold mb-3">Külliye Duyuruları</h3>
              {announcements.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)] py-4">Şu an aktif duyuru bulunmuyor.</p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {announcements.slice(0, 3).map((a) => (
                    <article key={a.id} className="py-2.5">
                      <p className="text-sm font-medium">{a.title}</p>
                      <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">{a.body}</p>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mt-1">{a.source}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Hero Banner */}
      <section className="relative rounded-3xl overflow-hidden min-h-[260px] md:min-h-[310px] flex items-end border border-[var(--border-hairline)]">
        <SafeImage
          src={HERO_IMG}
          alt="Osmanlı külliye avlusu gün batımı görünümü"
          fallbackTitle="Gönüllere Şifa"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B0A]/92 via-[#080B0A]/55 to-[#080B0A]/25" />

        <div className="relative z-10 w-full p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl text-[#F2EFE9]">
            <p className="text-xs text-[#E3C98D] mb-2">
              {getGregorianDateString(now)} · {getHijriDateString(now)}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold leading-tight text-balance">
              {greetingText}, {state.settings.displayName}
            </h1>
            <p className="text-sm md:text-[15px] text-[#E3E0D8]/85 mt-2 max-w-xl">
              Bilgiyle aydınlanan, ibadetle güzelleşen, gönüllere şifa olan bir dijital külliye.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenSurah(state.hatim.lastReadSurah || 1)}
              className="px-5 py-2.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-sm font-semibold hover:bg-[#D8BC83] transition-colors whitespace-nowrap shrink-0"
            >
              Kur’an’a Devam Et
            </button>
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/12 text-[#F2EFE9] border border-white/20 text-sm font-medium hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              Külliye’de Ara
            </button>
            <button
              type="button"
              onClick={() => setEditingLayout((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/12 text-[#F2EFE9] border border-white/20 text-sm font-medium hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              {editingLayout ? 'Düzeni Kaydet' : 'Avlu’yu Düzenle'}
            </button>
            <button
              type="button"
              onClick={onOpenOutageMode}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#0F4C3A]/85 text-[#F2EFE9] border border-[#C8A96A]/45 text-sm font-medium hover:bg-[#14634C] transition-colors whitespace-nowrap shrink-0"
            >
              Kesinti Modu
            </button>
          </div>
        </div>
      </section>

      {/* Global Search Modal ("Külliye'de Ara") */}
      {globalSearchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Külliye’de Ara"
          onClick={() => setGlobalSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl surface-card p-5 space-y-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">Külliye’de Ara</h2>
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(false)}
                aria-label="Aramayı kapat"
                className="p-2 rounded-lg surface-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                autoFocus
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Sûre, dua, hadis veya Esmaü’l-Hüsna ara (en az 2 harf)..."
                className="w-full pl-10 pr-4 py-3 rounded-xl surface-elevated text-sm focus:outline-none focus:ring-1 focus:ring-[#C8A96A]"
              />
            </div>

            <div className="overflow-y-auto space-y-4 pr-1">
              {globalQuery.trim().length < 2 ? (
                <p className="text-xs text-[var(--ink-muted)] py-4 text-center">
                  114 Sûre, Dua Kütüphanesi, Hadisler ve 99 Esmaü’l-Hüsna içinde anında arama yapabilirsiniz.
                </p>
              ) : searchResults.surahs.length === 0 &&
                searchResults.duas.length === 0 &&
                searchResults.hadiths.length === 0 &&
                searchResults.esma.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)] py-6 text-center">
                  “{globalQuery}” için sonuç bulunamadı.
                </p>
              ) : (
                <>
                  {searchResults.surahs.length > 0 && (
                    <div>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1.5">Sûreler</p>
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {searchResults.surahs.map((s) => (
                          <button
                            key={s.number}
                            type="button"
                            onClick={() => {
                              setGlobalSearchOpen(false);
                              onOpenSurah(s.number);
                            }}
                            className="w-full py-2 flex items-center justify-between text-left hover:text-[#C8A96A]"
                          >
                            <span className="text-sm font-medium">
                              {s.number}. {s.nameTurkish} ({s.meaningTurkish})
                            </span>
                            <span className="font-arabic text-lg text-[#8C6A2B] dark:text-[#C8A96A]">
                              {s.nameArabic}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.duas.length > 0 && (
                    <div>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1.5">Dualar</p>
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {searchResults.duas.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setGlobalSearchOpen(false);
                              onNavigate('kesfet', 'dua');
                            }}
                            className="w-full py-2 text-left hover:text-[#C8A96A]"
                          >
                            <p className="text-sm font-medium">{d.title}</p>
                            <p className="text-xs text-[var(--ink-muted)] line-clamp-1">{d.meaning}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.hadiths.length > 0 && (
                    <div>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1.5">Hadisler</p>
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {searchResults.hadiths.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              setGlobalSearchOpen(false);
                              onNavigate('kesfet', 'hadis');
                            }}
                            className="w-full py-2 text-left hover:text-[#C8A96A]"
                          >
                            <p className="text-sm line-clamp-1">“{h.text}”</p>
                            <p className="text-xs text-[var(--ink-muted)]">{h.source}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.esma.length > 0 && (
                    <div>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1.5">Esmaü’l-Hüsna</p>
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {searchResults.esma.map((e) => (
                          <button
                            key={e.number}
                            type="button"
                            onClick={() => {
                              setGlobalSearchOpen(false);
                              onNavigate('ibadet', 'zikir');
                            }}
                            className="w-full py-2 flex items-center justify-between text-left hover:text-[#C8A96A]"
                          >
                            <div>
                              <p className="text-sm font-medium">
                                {e.number}. {e.name}
                              </p>
                              <p className="text-xs text-[var(--ink-muted)]">{e.meaning}</p>
                            </div>
                            <span className="font-arabic text-lg text-[#8C6A2B] dark:text-[#C8A96A]">
                              {e.arabic}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customization Panel */}
      {editingLayout && (
        <section className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Ana Sayfa Kart Düzeni</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Kartları gizleyebilir veya yukarı/aşağı taşıyarak sırasını değiştirebilirsiniz.
              </p>
            </div>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {sortedLayout.map((card, idx) => (
              <div key={card.id} className="flex items-center justify-between py-2.5 gap-3">
                <span className={`text-sm ${card.visible ? '' : 'text-[var(--ink-muted)] line-through'}`}>
                  {card.label}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveCard(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`${card.label} yukarı taşı`}
                    className="p-2 rounded-md surface-elevated disabled:opacity-35"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveCard(idx, 1)}
                    disabled={idx === sortedLayout.length - 1}
                    aria-label={`${card.label} aşağı taşı`}
                    className="p-2 rounded-md surface-elevated disabled:opacity-35"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCardVisibility(card.id)}
                    aria-label={card.visible ? `${card.label} gizle` : `${card.label} göster`}
                    className="p-2 rounded-md surface-elevated"
                  >
                    {card.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Customizable Sections */}
      {sortedLayout.filter((c) => c.visible).map((c) => renderSection(c))}
    </div>
  );
}
