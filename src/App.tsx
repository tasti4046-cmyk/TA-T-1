import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Compass,
  Home,
  Mic,
  Moon,
  Smartphone,
  Sparkles,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppStateData,
  AssistantMessage,
  AvluCardConfig,
  AyahNote,
  BookmarkItem,
  CharityLog,
  CommunityItem,
  DailyPrayerLog,
  DailyPrayerTimes,
  FastingLog,
  HatimState,
  KazaState,
  NavTab,
  QuranAyah,
  TarteelMistakeEntry,
  TarteelReviewCard,
  VolunteerApplication,
  ZikrItem,
} from './types/app';
import { createDefaultState } from './data/academyAndQuiz';
import { loadStoredState, saveStoredState, clearStoredState } from './utils/storage';
import { applyPrayerOffset, calculatePrayerTimes, getNextPrayerCountdown } from './utils/prayerTimes';
import { fetchLivePrayerTimes } from './utils/quranApi';
import { BrandEmblem, ShareCardModal, type ShareCardPayload } from './components/ui/Shared';
import { AvluView } from './components/AvluView';
import { KuranView } from './components/KuranView';
import { KesfetView } from './components/KesfetView';
import { IbadetView } from './components/IbadetView';
import { TarteelView } from './components/TarteelView';
import { ApkShareView } from './components/ApkShareView';
import { ProfilView } from './components/ProfilView';
import { AdminPanel } from './components/AdminPanel';
import { OutageModeModal } from './components/OutageModeModal';
import type { DeviceSyncPayload } from './utils/syncCode';

const DESKTOP_NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'avlu', label: 'Avlu', icon: Home },
  { id: 'kuran', label: "Kur'an", icon: BookOpen },
  { id: 'kesfet', label: 'Keşfet', icon: Compass },
  { id: 'ibadet', label: 'İbadet', icon: Sparkles },
  { id: 'tarteel', label: 'Ezber', icon: Mic },
  { id: 'apk', label: 'APK', icon: Smartphone },
  { id: 'profil', label: 'Profil', icon: User },
];

const MOBILE_NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'avlu', label: 'Avlu', icon: Home },
  { id: 'kuran', label: "Kur'an", icon: BookOpen },
  { id: 'tarteel', label: 'Ezber', icon: Mic },
  { id: 'ibadet', label: 'İbadet', icon: Sparkles },
  { id: 'profil', label: 'Profil', icon: User },
];

const TAB_TO_HASH: Record<NavTab, string> = {
  avlu: '#avlu',
  kuran: '#kuran',
  kesfet: '#kesfet',
  ibadet: '#ibadet',
  tarteel: '#tab-tarteel',
  apk: '#tab-apk',
  profil: '#profil',
};

function parseTabFromHash(hash: string): NavTab | null {
  const clean = hash.trim().toLowerCase();
  if (clean === '#avlu' || clean === '#tab-avlu') return 'avlu';
  if (clean === '#kuran' || clean === '#tab-kuran') return 'kuran';
  if (clean === '#kesfet' || clean === '#tab-kesfet') return 'kesfet';
  if (clean === '#ibadet' || clean === '#tab-ibadet') return 'ibadet';
  if (clean === '#tab-tarteel' || clean === '#tarteel') return 'tarteel';
  if (clean === '#tab-apk' || clean === '#apk') return 'apk';
  if (clean === '#profil' || clean === '#tab-profil') return 'profil';
  return null;
}

export default function App() {
  const [state, setState] = useState<AppStateData>(() => {
    const def = createDefaultState();
    const loaded = loadStoredState<AppStateData>(def);
    return {
      ...def,
      ...loaded,
      settings: {
        ...def.settings,
        ...(loaded.settings || {}),
        avluLayout:
          loaded.settings?.avluLayout && loaded.settings.avluLayout.length > 0
            ? loaded.settings.avluLayout
            : def.settings.avluLayout,
      },
      hatim: { ...def.hatim, ...(loaded.hatim || {}) },
      kaza: { ...def.kaza, ...(loaded.kaza || {}) },
      quizStats: { ...def.quizStats, ...(loaded.quizStats || {}) },
      tarteelMistakes: Array.isArray(loaded.tarteelMistakes) ? loaded.tarteelMistakes : [],
      tarteelCards: loaded.tarteelCards && typeof loaded.tarteelCards === 'object' ? loaded.tarteelCards : {},
    };
  });

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window === 'undefined') return 'avlu';
    return parseTabFromHash(window.location.hash) || 'avlu';
  });
  const [subSection, setSubSection] = useState<string | undefined>(undefined);
  const [kuranSurah, setKuranSurah] = useState<number>(state.hatim.lastReadSurah || 1);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showOutageMode, setShowOutageMode] = useState(false);

  // Listen to browser hash navigation (#avlu, #tab-tarteel, #tab-apk, etc.)
  useEffect(() => {
    const onHashChange = () => {
      const target = parseTabFromHash(window.location.hash);
      if (target) {
        setShowAdmin(false);
        setActiveTab(target);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [announcements, setAnnouncements] = useState<
    { id: string; title: string; body: string; source: string }[]
  >([]);
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !window.location.search.includes('autostart=1');
  });

  // Live clock tick (1s for prayer countdown)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Dismiss opening splash smoothly
  useEffect(() => {
    if (!showSplash) return;
    const t = window.setTimeout(() => setShowSplash(false), 680);
    return () => window.clearTimeout(t);
  }, [showSplash]);

  // Sync Tailwind .dark, .oled, .high-contrast, and .reduced-motion classes
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark' || state.settings.theme === 'oled') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.classList.toggle('oled', state.settings.theme === 'oled');
    root.classList.toggle('high-contrast', Boolean(state.settings.highContrast));
    root.classList.toggle('reduced-motion', Boolean(state.settings.reducedMotion));
    root.dir = state.settings.rtlPreview ? 'rtl' : 'ltr';
    root.lang = state.settings.locale || 'tr';
  }, [
    state.settings.theme,
    state.settings.highContrast,
    state.settings.reducedMotion,
    state.settings.rtlPreview,
    state.settings.locale,
  ]);

  // Real browser offline/online state
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Persist state on every change
  useEffect(() => {
    saveStoredState(state);
  }, [state]);

  // Fetch published announcements from server
  useEffect(() => {
    fetch('/api/public/announcements')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items) setAnnouncements(d.items);
      })
      .catch(() => {});
  }, [showAdmin]);

  // Prayer times (local astronomical + optional live AlAdhan API sync)
  const localPrayerTimes = useMemo(
    () =>
      calculatePrayerTimes(
        now,
        state.settings.city,
        state.settings.calculationMethod,
        state.settings.asrMethod || 'standart'
      ),
    // recalculate once per day/city/method/asr change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [now.toDateString(), state.settings.city, state.settings.calculationMethod, state.settings.asrMethod]
  );
  const [livePrayerTimes, setLivePrayerTimes] = useState<DailyPrayerTimes | null>(null);

  useEffect(() => {
    if (!state.settings.useLivePrayerApi || state.settings.asrMethod === 'hanefi') {
      setLivePrayerTimes(null);
      return;
    }
    let active = true;
    fetchLivePrayerTimes(new Date(), state.settings.city, state.settings.calculationMethod).then(
      (res) => {
        if (active) setLivePrayerTimes(res);
      }
    );
    return () => {
      active = false;
    };
  }, [state.settings.city, state.settings.calculationMethod, state.settings.useLivePrayerApi, state.settings.asrMethod]);

  const prayerTimes = useMemo(
    () =>
      applyPrayerOffset(
        livePrayerTimes || localPrayerTimes,
        state.settings.prayerOffsetMinutes || 0
      ),
    [livePrayerTimes, localPrayerTimes, state.settings.prayerOffsetMinutes]
  );
  const [remindedPrayerKey, setRemindedPrayerKey] = useState<string>('');
  const [prayerBanner, setPrayerBanner] = useState<{ label: string; time: string; minutesLeft: number } | null>(null);

  // Trigger real in-app reminder (and browser Notification if granted) once per prayer inside azanReminderMinutes
  useEffect(() => {
    const next = getNextPrayerCountdown(prayerTimes, now);
    const minutesLeft = Math.ceil(next.remainingSeconds / 60);
    const reminderWindow = Math.max(1, state.settings.azanReminderMinutes || 15);
    const key = [
      prayerTimes.date,
      next.nextName,
      state.settings.city.id,
      state.settings.calculationMethod,
      state.settings.asrMethod || 'standart',
      state.settings.prayerOffsetMinutes || 0,
    ].join('-');
    if (
      !next.isTomorrow &&
      minutesLeft > 0 &&
      minutesLeft <= reminderWindow &&
      remindedPrayerKey !== key
    ) {
      setRemindedPrayerKey(key);
      const qStart = state.settings.quietHoursStart || '23:00';
      const qEnd = state.settings.quietHoursEnd || '06:00';
      const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const inQuietHours =
        qStart <= qEnd ? nowHHMM >= qStart && nowHHMM <= qEnd : nowHHMM >= qStart || nowHHMM <= qEnd;
      const title = `${next.nextLabel} Vakti Yaklaşıyor`;
      const body = `${next.nextLabel} vaktine (${next.nextTime}) yaklaşık ${minutesLeft} dakika kaldı.`;
      setPrayerBanner({ label: next.nextLabel, time: next.nextTime, minutesLeft });
      setState((prev) => ({
        ...prev,
        notificationLog: [
          {
            id: `ntf-${Date.now()}`,
            title,
            body,
            createdAt: new Date().toISOString(),
            category: 'Vakit',
          },
          ...(prev.notificationLog || []),
        ].slice(0, 20),
      }));
      if (
        !inQuietHours &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`Gönüllere Şifa · ${title}`, { body });
        } catch {
          // ignore notification error in sandboxed context
        }
      }
    }
  }, [
    now,
    prayerTimes,
    state.settings.azanReminderMinutes,
    state.settings.quietHoursStart,
    state.settings.quietHoursEnd,
    state.settings.city.id,
    state.settings.calculationMethod,
    state.settings.asrMethod,
    state.settings.prayerOffsetMinutes,
    remindedPrayerKey,
  ]);

  const navigateTo = (tab: NavTab, sub?: string) => {
    setShowAdmin(false);
    setActiveTab(tab);
    setSubSection(sub);
    if (typeof window !== 'undefined' && window.location.hash !== TAB_TO_HASH[tab]) {
      window.history.replaceState(null, '', TAB_TO_HASH[tab]);
    }
    const labelMap: Record<NavTab, string> = {
      avlu: 'Avlu',
      kuran: "Kur'an Okuma",
      kesfet: sub === 'asistan' ? 'Yapay Zekâ Asistan' : sub === 'dua' ? 'Dua Kütüphanesi' : sub === 'akademi' ? 'İslami Akademi' : 'Keşfet',
      ibadet: sub === 'kible' ? 'Kıble Pusulası' : sub === 'zikir' ? 'Zikirmatik' : 'Namaz Vakitleri',
      tarteel: 'Tarteel Ezber',
      apk: 'APK & Sürüm',
      profil: 'Profil ve Ayarlar',
    };
    const label = labelMap[tab];
    setState((prev) => ({
      ...prev,
      recentModules: [label, ...prev.recentModules.filter((m) => m !== label)].slice(0, 6),
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const updateSettings = (patch: Partial<AppStateData['settings']>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const toggleBookmark = (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
    setState((prev) => {
      const exists = prev.bookmarks.some((b) => b.refKey === item.refKey);
      return {
        ...prev,
        bookmarks: exists
          ? prev.bookmarks.filter((b) => b.refKey !== item.refKey)
          : [
              {
                ...item,
                id: `bm-${Date.now()}`,
                createdAt: new Date().toISOString(),
              },
              ...prev.bookmarks,
            ],
      };
    });
  };

  const saveNote = (note: Omit<AyahNote, 'id' | 'updatedAt'>) => {
    setState((prev) => {
      const filtered = prev.notes.filter(
        (n) => !(n.surahNumber === note.surahNumber && n.ayahNumber === note.ayahNumber)
      );
      return {
        ...prev,
        notes: [
          {
            ...note,
            id: `note-${Date.now()}`,
            updatedAt: new Date().toISOString(),
          },
          ...filtered,
        ],
      };
    });
  };

  const incrementZikr = (zikrId: string) => {
    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setState((prev) => {
      let targetTitle = 'Zikir';
      const zikrs = prev.zikrs.map((z) => {
        if (z.id !== zikrId) return z;
        targetTitle = z.title;
        return { ...z, count: z.count + 1, totalEver: z.totalEver + 1 };
      });
      return {
        ...prev,
        zikrs,
        zikrLogs: [
          { id: `zl-${Date.now()}`, zikrTitle: targetTitle, count: 1, date: todayISO },
          ...prev.zikrLogs.slice(0, 400),
        ],
      };
    });
  };

  const togglePrayerLog = (dateISO: string, field: keyof Omit<DailyPrayerLog, 'date'>) => {
    setState((prev) => {
      const current: DailyPrayerLog = prev.prayerLogs[dateISO] || {
        date: dateISO,
        fajr: false,
        dhuhr: false,
        asr: false,
        maghrib: false,
        isha: false,
        witr: false,
        duha: false,
        teheccud: false,
      };
      return {
        ...prev,
        prayerLogs: {
          ...prev.prayerLogs,
          [dateISO]: { ...current, [field]: !current[field] },
        },
      };
    });
  };

  const handleImportState = (rawJson: string): boolean => {
    try {
      const parsed = JSON.parse(rawJson);
      const data = parsed?.data || parsed;
      if (!data || typeof data !== 'object' || !data.settings || typeof data.settings !== 'object') {
        return false;
      }
      const def = createDefaultState();
      setState({
        ...def,
        ...data,
        settings: {
          ...def.settings,
          ...data.settings,
          avluLayout:
            Array.isArray(data.settings?.avluLayout) && data.settings.avluLayout.length > 0
              ? data.settings.avluLayout
              : def.settings.avluLayout,
        },
        hatim: { ...def.hatim, ...(data.hatim && typeof data.hatim === 'object' ? data.hatim : {}) },
        kaza: { ...def.kaza, ...(data.kaza && typeof data.kaza === 'object' ? data.kaza : {}) },
        quizStats: {
          ...def.quizStats,
          ...(data.quizStats && typeof data.quizStats === 'object' ? data.quizStats : {}),
        },
        zikrs: Array.isArray(data.zikrs) && data.zikrs.length > 0 ? data.zikrs : def.zikrs,
        bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : [],
        notes: Array.isArray(data.notes) ? data.notes : [],
        tasks: Array.isArray(data.tasks) ? data.tasks : def.tasks,
        fastingLogs: Array.isArray(data.fastingLogs) ? data.fastingLogs : [],
        charityLogs: Array.isArray(data.charityLogs) ? data.charityLogs : [],
        worshipJournal: Array.isArray(data.worshipJournal) ? data.worshipJournal : [],
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleResetAll = () => {
    clearStoredState();
    setState(createDefaultState());
    setActiveTab('avlu');
    setShowAdmin(false);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
      {/* Subtle branded opening splash (skipped via ?autostart=1) */}
      {showSplash && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080B0A] text-[#F2EFE9] animate-splash-fade pointer-events-none"
          aria-hidden="true"
        >
          <BrandEmblem className="w-12 h-12 text-[#F2EFE9] mb-4" />
          <p className="font-display text-3xl font-semibold tracking-wide">Gönüllere Şifa</p>
          <p className="text-xs text-[#C8A96A] mt-2">Dijital İslami Külliye</p>
        </div>
      )}

      {/* Top Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-30 glass-bar border-b h-14 px-4 lg:px-8">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => navigateTo('avlu')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <BrandEmblem className="w-6 h-6 text-[#0F4C3A] dark:text-[#F2EFE9]" />
            <span className="font-display text-xl font-semibold tracking-tight whitespace-nowrap shrink-0">
              Gönüllere Şifa
            </span>
          </button>

          {/* Zone 2: Desktop Single-line Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium" aria-label="Ana navigasyon">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const active = !showAdmin && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-[#C8A96A] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('kesfet', 'asistan')}
              className="px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium hover:bg-[#14634C] transition-colors whitespace-nowrap shrink-0"
            >
              Asistan
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-8 pt-6 pb-24 lg:pb-12">
        {isOffline && (
          <div
            role="status"
            className="mb-4 rounded-xl surface-card border border-[#C8A96A]/45 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[var(--ink-primary)]"
          >
            <div className="flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 text-[#C8A96A] shrink-0" />
              <span>
                Çevrimdışı moddasınız — kayıtlı içerikler, zikirmatik ve yerel vakit hesaplamaları çalışmaya devam eder.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowOutageMode(true)}
              className="px-3 py-1.5 rounded-lg bg-[#C8A96A] text-[#080B0A] font-semibold shrink-0"
            >
              Kesinti / Afet Modunu Aç
            </button>
          </div>
        )}
        {prayerBanner && (
          <div
            role="status"
            className="mb-5 rounded-xl surface-card border border-[#C8A96A]/50 px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 text-sm">
              <Bell className="w-4 h-4 text-[#C8A96A] shrink-0" />
              <span>
                <strong>{prayerBanner.label}</strong> vaktine ({prayerBanner.time}) yaklaşık{' '}
                <span className="tabular-nums font-semibold">{prayerBanner.minutesLeft} dakika</span> kaldı.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPrayerBanner(null)}
              aria-label="Hatırlatmayı kapat"
              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {showAdmin ? (
          <AdminPanel onBack={() => setShowAdmin(false)} />
        ) : activeTab === 'avlu' ? (
          <AvluView
            state={state}
            now={now}
            prayerTimes={prayerTimes}
            announcements={announcements}
            onNavigate={navigateTo}
            onUpdateLayout={(avluLayout: AvluCardConfig[]) => updateSettings({ avluLayout })}
            onToggleTask={(id) =>
              setState((prev) => ({
                ...prev,
                tasks: prev.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
              }))
            }
            onAddTask={(title, category) =>
              setState((prev) => ({
                ...prev,
                tasks: [
                  ...prev.tasks,
                  { id: `t-${Date.now()}`, title, category, completed: false },
                ],
              }))
            }
            onDeleteTask={(id) =>
              setState((prev) => ({
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== id),
              }))
            }
            onOpenSurah={(surahNum) => {
              setKuranSurah(surahNum);
              navigateTo('kuran');
            }}
            onIncrementZikr={incrementZikr}
            onRemoveBookmark={(id) =>
              setState((prev) => ({
                ...prev,
                bookmarks: prev.bookmarks.filter((b) => b.id !== id),
              }))
            }
            onOpenBookmark={(bookmark) => {
              if (bookmark.type === 'ayah' && bookmark.refKey.startsWith('ayah:')) {
                const surahNum = Number(bookmark.refKey.split(':')[1]) || 1;
                setKuranSurah(surahNum);
                navigateTo('kuran');
              } else if (bookmark.type === 'dua') {
                navigateTo('kesfet', 'dua');
              } else if (bookmark.type === 'hadith') {
                navigateTo('kesfet', 'hadis');
              } else if (bookmark.type === 'mosque') {
                navigateTo('ibadet', 'kible');
              }
            }}
            onOpenOutageMode={() => setShowOutageMode(true)}
          />
        ) : activeTab === 'kuran' ? (
          <KuranView
            state={state}
            initialSurahNumber={kuranSurah}
            onUpdateSettings={updateSettings}
            onCacheSurah={(key: string, ayahs: QuranAyah[]) =>
              setState((prev) => ({
                ...prev,
                cachedSurahs: { ...prev.cachedSurahs, [key]: ayahs },
              }))
            }
            onClearCachedSurahs={() =>
              setState((prev) => ({ ...prev, cachedSurahs: {} }))
            }
            onToggleBookmark={toggleBookmark}
            onSaveNote={saveNote}
            onDeleteNote={(id) =>
              setState((prev) => ({
                ...prev,
                notes: prev.notes.filter((n) => n.id !== id),
              }))
            }
            onUpdateHatim={(hatim: HatimState) => setState((prev) => ({ ...prev, hatim }))}
            onRecordHistory={(surahNumber, surahName, ayahNumber) =>
              setState((prev) => ({
                ...prev,
                hatim: { ...prev.hatim, lastReadSurah: surahNumber, lastReadAyah: ayahNumber },
                readingHistory: [
                  { surahNumber, surahName, ayahNumber, timestamp: new Date().toISOString() },
                  ...prev.readingHistory.filter((h) => h.surahNumber !== surahNumber),
                ].slice(0, 25),
              }))
            }
            onToggleMemorized={(surahNumber) =>
              setState((prev) => ({
                ...prev,
                memorizedSurahs: prev.memorizedSurahs.includes(surahNumber)
                  ? prev.memorizedSurahs.filter((n) => n !== surahNumber)
                  : [...prev.memorizedSurahs, surahNumber],
              }))
            }
            onAddReviewAyah={(label) =>
              setState((prev) => {
                const list = prev.reviewAyahList || [];
                if (list.includes(label)) return prev;
                return { ...prev, reviewAyahList: [label, ...list] };
              })
            }
            onRemoveReviewAyah={(label) =>
              setState((prev) => ({
                ...prev,
                reviewAyahList: (prev.reviewAyahList || []).filter((item) => item !== label),
              }))
            }
            onOpenShareCard={setShareCard}
          />
        ) : activeTab === 'kesfet' ? (
          <KesfetView
            state={state}
            now={now}
            initialSubTab={subSection}
            onToggleBookmark={toggleBookmark}
            onToggleLesson={(id) =>
              setState((prev) => ({
                ...prev,
                completedLessons: prev.completedLessons.includes(id)
                  ? prev.completedLessons.filter((l) => l !== id)
                  : [...prev.completedLessons, id],
              }))
            }
            onRecordQuizAnswer={(questionId, correct) =>
              setState((prev) => ({
                ...prev,
                quizStats: {
                  answered: prev.quizStats.answered + 1,
                  correct: prev.quizStats.correct + (correct ? 1 : 0),
                  streak: correct ? prev.quizStats.streak + 1 : 0,
                  wrongIds: correct
                    ? prev.quizStats.wrongIds.filter((id) => id !== questionId)
                    : Array.from(new Set([...prev.quizStats.wrongIds, questionId])),
                },
              }))
            }
            onAppendAssistantMessage={(msg: AssistantMessage) =>
              setState((prev) => ({
                ...prev,
                assistantHistory: [...prev.assistantHistory, msg].slice(-40),
              }))
            }
            onClearAssistantHistory={() =>
              setState((prev) => ({ ...prev, assistantHistory: [] }))
            }
            onJoinCommunity={(id) =>
              setState((prev) => ({
                ...prev,
                communityItems: prev.communityItems.map((c) => {
                  if (c.id !== id) return c;
                  const joined = !c.joined;
                  return { ...c, joined, count: Math.max(0, c.count + (joined ? 1 : -1)) };
                }),
              }))
            }
            onAddCommunityRequest={(item: Omit<CommunityItem, 'id' | 'createdAt'>) =>
              setState((prev) => ({
                ...prev,
                communityItems: [
                  { ...item, id: `com-${Date.now()}`, createdAt: new Date().toISOString() },
                  ...prev.communityItems,
                ],
              }))
            }
            onSubmitVolunteer={(app: Omit<VolunteerApplication, 'id' | 'submittedAt' | 'status'>) =>
              setState((prev) => ({
                ...prev,
                volunteerApplications: [
                  {
                    ...app,
                    id: `vol-${Date.now()}`,
                    submittedAt: new Date().toISOString(),
                    status: 'Alındı',
                  },
                  ...prev.volunteerApplications,
                ],
              }))
            }
            onOpenShareCard={setShareCard}
          />
        ) : activeTab === 'ibadet' ? (
          <IbadetView
            state={state}
            now={now}
            prayerTimes={prayerTimes}
            initialSubTab={subSection}
            onUpdateSettings={updateSettings}
            onIncrementZikr={incrementZikr}
            onResetZikr={(zikrId) =>
              setState((prev) => ({
                ...prev,
                zikrs: prev.zikrs.map((z) => (z.id === zikrId ? { ...z, count: 0 } : z)),
              }))
            }
            onAddCustomZikr={(item: Omit<ZikrItem, 'id' | 'count' | 'totalEver'>) =>
              setState((prev) => ({
                ...prev,
                zikrs: [
                  ...prev.zikrs,
                  { ...item, id: `z-${Date.now()}`, count: 0, totalEver: 0 },
                ],
              }))
            }
            onDeleteCustomZikr={(id: string) =>
              setState((prev) => ({
                ...prev,
                zikrs: prev.zikrs.filter((z) => !(z.id === id && z.isCustom)),
              }))
            }
            onTogglePrayerLog={togglePrayerLog}
            onUpdateKaza={(kaza: KazaState) => setState((prev) => ({ ...prev, kaza }))}
            onAddFasting={(entry: Omit<FastingLog, 'id'>) =>
              setState((prev) => ({
                ...prev,
                fastingLogs: [{ ...entry, id: `f-${Date.now()}` }, ...prev.fastingLogs],
              }))
            }
            onDeleteFasting={(id) =>
              setState((prev) => ({
                ...prev,
                fastingLogs: prev.fastingLogs.filter((f) => f.id !== id),
              }))
            }
            onAddCharity={(entry: Omit<CharityLog, 'id'>) =>
              setState((prev) => ({
                ...prev,
                charityLogs: [{ ...entry, id: `ch-${Date.now()}` }, ...prev.charityLogs],
              }))
            }
            onDeleteCharity={(id) =>
              setState((prev) => ({
                ...prev,
                charityLogs: prev.charityLogs.filter((c) => c.id !== id),
              }))
            }
            onAddJournal={(text) =>
              setState((prev) => ({
                ...prev,
                worshipJournal: [
                  { id: `j-${Date.now()}`, date: new Date().toISOString(), text },
                  ...prev.worshipJournal,
                ],
              }))
            }
            onDeleteJournal={(id: string) =>
              setState((prev) => ({
                ...prev,
                worshipJournal: prev.worshipJournal.filter((j) => j.id !== id),
              }))
            }
            onToggleFavoriteMosque={(id) =>
              setState((prev) => ({
                ...prev,
                favoriteMosques: prev.favoriteMosques.includes(id)
                  ? prev.favoriteMosques.filter((m) => m !== id)
                  : [...prev.favoriteMosques, id],
              }))
            }
            onToggleFavoriteEsma={(num) =>
              setState((prev) => {
                const list = prev.favoriteEsma || [];
                return {
                  ...prev,
                  favoriteEsma: list.includes(num)
                    ? list.filter((n) => n !== num)
                    : [...list, num],
                };
              })
            }
          />
        ) : activeTab === 'tarteel' ? (
          <TarteelView
            state={state}
            onUpdateSettings={updateSettings}
            onCacheSurah={(key: string, ayahs: QuranAyah[]) =>
              setState((prev) => ({
                ...prev,
                cachedSurahs: { ...prev.cachedSurahs, [key]: ayahs },
              }))
            }
            onAddMistake={(entry: Omit<TarteelMistakeEntry, 'id' | 'createdAt'>) =>
              setState((prev) => ({
                ...prev,
                tarteelMistakes: [
                  { ...entry, id: `tm-${Date.now()}-${Math.floor(Math.random() * 1000)}`, createdAt: new Date().toISOString() },
                  ...(prev.tarteelMistakes || []),
                ].slice(0, 200),
              }))
            }
            onDeleteMistake={(id: string) =>
              setState((prev) => ({
                ...prev,
                tarteelMistakes: (prev.tarteelMistakes || []).filter((m) => m.id !== id),
              }))
            }
            onClearMistakes={() =>
              setState((prev) => ({ ...prev, tarteelMistakes: [] }))
            }
            onSaveReviewCard={(card: TarteelReviewCard) =>
              setState((prev) => ({
                ...prev,
                tarteelCards: { ...(prev.tarteelCards || {}), [card.refKey]: card },
              }))
            }
            onSaveNote={saveNote}
          />
        ) : activeTab === 'apk' ? (
          <ApkShareView
            apkConfig={state.settings.apkConfig}
            onUpdateApkConfig={(apkConfig) => updateSettings({ apkConfig })}
          />
        ) : (
          <ProfilView
            state={state}
            onUpdateSettings={updateSettings}
            onImportState={handleImportState}
            onApplySyncPayload={(payload: DeviceSyncPayload) =>
              setState((prev) => {
                const incomingNotes = payload.notes || [];
                const mergedNotes = [
                  ...incomingNotes,
                  ...prev.notes.filter(
                    (pn) =>
                      !incomingNotes.some(
                        (inc) => inc.surahNumber === pn.surahNumber && inc.ayahNumber === pn.ayahNumber
                      )
                  ),
                ];
                const incomingBookmarks = payload.bookmarks || [];
                const mergedBookmarks = [
                  ...incomingBookmarks,
                  ...prev.bookmarks.filter(
                    (pb) => !incomingBookmarks.some((inc) => inc.refKey === pb.refKey)
                  ),
                ];
                const incomingTasks = payload.tasks || [];
                const mergedTasks = [
                  ...prev.tasks,
                  ...incomingTasks.filter(
                    (inc) => !prev.tasks.some((pt) => pt.id === inc.id || pt.title === inc.title)
                  ),
                ];
                const joinedSet = new Set(payload.joinedCommunityIds || []);
                const mergedCommunity = prev.communityItems.map((c) =>
                  joinedSet.has(c.id) && !c.joined
                    ? { ...c, joined: true, count: c.count + 1 }
                    : c
                );
                return {
                  ...prev,
                  settings: { ...prev.settings, ...payload.settings },
                  hatim: payload.hatim ? { ...prev.hatim, ...payload.hatim } : prev.hatim,
                  kaza: payload.kaza ? { ...prev.kaza, ...payload.kaza } : prev.kaza,
                  quizStats: payload.quizStats ? { ...prev.quizStats, ...payload.quizStats } : prev.quizStats,
                  completedLessons: Array.from(new Set([...prev.completedLessons, ...payload.completedLessons])),
                  memorizedSurahs: Array.from(new Set([...prev.memorizedSurahs, ...payload.memorizedSurahs])),
                  favoriteMosques: Array.from(new Set([...prev.favoriteMosques, ...payload.favoriteMosques])),
                  favoriteEsma: Array.from(new Set([...(prev.favoriteEsma || []), ...(payload.favoriteEsma || [])])),
                  notes: mergedNotes,
                  bookmarks: mergedBookmarks,
                  tasks: mergedTasks,
                  communityItems: mergedCommunity,
                };
              })
            }
            onNavigate={navigateTo}
            onResetAll={handleResetAll}
            onOpenAdmin={() => setShowAdmin(true)}
            onOpenOutageMode={() => setShowOutageMode(true)}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden lg:block border-t border-[var(--border-hairline)] py-6 px-8 text-xs text-[var(--ink-muted)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <span>Gönüllere Şifa · Reklamsız dijital İslami külliye</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  theme:
                    state.settings.theme === 'dark'
                      ? 'oled'
                      : state.settings.theme === 'oled'
                      ? 'light'
                      : 'dark',
                })
              }
              aria-label="Görünüm temasını değiştir"
              className="inline-flex items-center gap-1.5 hover:text-[var(--ink-primary)]"
            >
              <Moon className="w-3.5 h-3.5" />
              {state.settings.theme === 'dark'
                ? 'Tema: Koyu'
                : state.settings.theme === 'oled'
                ? 'Tema: OLED Siyah'
                : 'Tema: Açık'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdmin(true)}
              className="hover:text-[var(--ink-primary)]"
            >
              Yönetim Paneli
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed 5-Tab Bottom Navigation (total sticky height: 56 + 60 = 116px <= 15% of 844px!) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 glass-bar border-t pb-safe"
        aria-label="Alt navigasyon"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !showAdmin && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${
                  active ? 'text-[#8C6A2B] dark:text-[#C8A96A]' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1 whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Share Card Designer Modal */}
      <ShareCardModal payload={shareCard} onClose={() => setShareCard(null)} />

      {/* Kesinti / Afet Modu Modal */}
      <OutageModeModal
        open={showOutageMode}
        onClose={() => setShowOutageMode(false)}
        state={state}
        now={now}
        onSaveNote={saveNote}
      />
    </div>
  );
}
