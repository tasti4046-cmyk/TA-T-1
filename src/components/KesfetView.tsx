import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Mic,
  Send,
  Share2,
  Volume2,
} from 'lucide-react';
import type {
  AppStateData,
  AssistantMessage,
  BookmarkItem,
  CommunityItem,
  VolunteerApplication,
} from '../types/app';
import {
  DUA_CATEGORIES,
  DUAS,
  HADITHS,
  LIBRARY_ENTRIES,
  RELIGIOUS_DAYS_2026_2027,
} from '../data/spiritualLibrary';
import { ACADEMY_LESSONS, ELIF_BA_LETTERS, QUIZ_QUESTIONS, type ElifBaLetter } from '../data/academyAndQuiz';
import { PRAYER_RAKATS, QURAN_VOCABULARY, TECVID_RULES } from '../data/islamicGlossary';
import {
  ISLAMIC_CONCEPTS,
  QURAN_PROPHETS,
  SIYER_TIMELINE,
  THREE_MONTHS_PLAN,
} from '../data/worshipGuides';
import { getHijriDateString, getThreeMonthsBadge, getUpcomingReligiousDays } from '../utils/prayerTimes';
import {
  enqueueCommunityAction,
  loadCommunityQueue,
  mergeCommunityWithQueue,
  saveCommunityQueue,
  type PendingCommunityAction,
} from '../utils/communityQueue';
import { SafeImage, speakArabicOrFallback, speakTurkish, type ShareCardPayload } from './ui/Shared';

type KesfetSubTab =
  | 'dua'
  | 'hadis'
  | 'akademi'
  | 'yarisma'
  | 'takvim'
  | 'asistan'
  | 'galeri'
  | 'topluluk';

interface KesfetViewProps {
  state: AppStateData;
  now: Date;
  initialSubTab?: string;
  onToggleBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => void;
  onToggleLesson: (id: string) => void;
  onRecordQuizAnswer: (questionId: string, correct: boolean) => void;
  onAppendAssistantMessage: (msg: AssistantMessage) => void;
  onClearAssistantHistory: () => void;
  onJoinCommunity: (id: string) => void;
  onAddCommunityRequest: (item: Omit<CommunityItem, 'id' | 'createdAt'>) => void;
  onSubmitVolunteer: (app: Omit<VolunteerApplication, 'id' | 'submittedAt' | 'status'>) => void;
  onOpenShareCard: (payload: ShareCardPayload) => void;
}

const GALLERY_ASSETS = [
  {
    src: '/src/assets/images/hero_kulliye_courtyard_1797830968146.jpg',
    title: 'Osmanlı Külliye Avlusu',
    category: 'İslami Mimari',
    caption: 'Kemerlerin gölgesinde gün batımı sükûneti.',
  },
  {
    src: '/src/assets/images/art_quran_manuscript_1797830968397.jpg',
    title: 'Tezhipli Mushaf Cildi',
    category: 'Hat & Tezhip',
    caption: 'Klasik Osmanlı cilt ve tezhip estetiğinden ilhamla.',
  },
  {
    src: '/src/assets/images/art_kaaba_dawn_1797830968173.jpg',
    title: 'Seher Vakti Revaklar',
    category: 'Cami Görselleri',
    caption: 'Mavi saatte simetrik mermer avlu ve kandil yansımaları.',
  },
  {
    src: '/src/assets/images/art_medina_arches_1797830968380.jpg',
    title: 'Sabah Nurunda Kemerler',
    category: 'Medine İlhamı',
    caption: 'Krem kalker taşları üzerinde geometrik sabah ışığı.',
  },
  {
    src: '/src/assets/images/art_geometric_calligraphy_1797830968465.jpg',
    title: 'Sekiz Köşeli Yıldız Motifi',
    category: 'İslami Motifler',
    caption: 'Selçuklu ve Osmanlı kündekâri geleneğinden mat altın kabartma.',
  },
];

export function KesfetView({
  state,
  now,
  initialSubTab,
  onToggleBookmark,
  onToggleLesson,
  onRecordQuizAnswer,
  onAppendAssistantMessage,
  onClearAssistantHistory,
  onJoinCommunity,
  onAddCommunityRequest,
  onSubmitVolunteer,
  onOpenShareCard,
}: KesfetViewProps) {
  const allowed: KesfetSubTab[] = [
    'dua',
    'hadis',
    'akademi',
    'yarisma',
    'takvim',
    'asistan',
    'galeri',
    'topluluk',
  ];
  const [subTab, setSubTab] = useState<KesfetSubTab>(
    initialSubTab && allowed.includes(initialSubTab as KesfetSubTab)
      ? (initialSubTab as KesfetSubTab)
      : 'dua'
  );

  // Dua & Hadith filters
  const [duaCategory, setDuaCategory] = useState('Tümü');
  const [hadithCollection, setHadithCollection] = useState('Tümü');
  const [hadithSearch, setHadithSearch] = useState('');
  const [copiedHadithId, setCopiedHadithId] = useState<string | null>(null);

  // Quiz state
  const [quizDifficulty, setQuizDifficulty] = useState<'Tümü' | 'Kolay' | 'Orta' | 'Zor'>('Tümü');
  const [quizCategory, setQuizCategory] = useState<string>('Tümü');
  const [reviewWrongOnly, setReviewWrongOnly] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [timedMode, setTimedMode] = useState(false);
  const [quizSecondsLeft, setQuizSecondsLeft] = useState(60);

  // Elif-Ba selected letter & Academy glossary filters
  const [selectedLetter, setSelectedLetter] = useState<ElifBaLetter>(ELIF_BA_LETTERS[0]);
  const [tecvidCategory, setTecvidCategory] = useState<string>('Tümü');
  const [vocabQuery, setVocabQuery] = useState('');
  const [siyerPeriod, setSiyerPeriod] = useState<'Tümü' | 'Mekke' | 'Medine' | 'İslam Tarihi'>('Tümü');
  const [prophetQuery, setProphetQuery] = useState('');
  const [conceptQuery, setConceptQuery] = useState('');

  // Interactive Hijri calendar month cursor & converter
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [holidayFilter, setHolidayFilter] = useState<'Tümü' | 'Kandiller' | 'Bayramlar'>('Tümü');
  const [converterDate, setConverterDate] = useState(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });

  // AI Assistant state
  const [aiInput, setAiInput] = useState('');
  const [aiSearchQuery, setAiSearchQuery] = useState('');
  const [galleryCategory, setGalleryCategory] = useState('Tümü');
  const [aiMode, setAiMode] = useState<'soru' | 'ayet' | 'hadis' | 'ilmihal' | 'kelime' | 'ozet'>('soru');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Community & Volunteer forms (synced with Express server)
  const [communityFormType, setCommunityFormType] = useState<'dua_istegi' | 'hatim_grubu' | 'grup_zikri'>('dua_istegi');
  const [duaReqTitle, setDuaReqTitle] = useState('');
  const [duaReqDesc, setDuaReqDesc] = useState('');
  const [communityTarget, setCommunityTarget] = useState('');
  const [communityStatusMsg, setCommunityStatusMsg] = useState('');
  const [serverCommunityItems, setServerCommunityItems] = useState<CommunityItem[] | null>(null);
  const [joinedServerIds, setJoinedServerIds] = useState<string[]>([]);
  const [communityQueue, setCommunityQueue] = useState<PendingCommunityAction[]>(() =>
    loadCommunityQueue()
  );
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [volName, setVolName] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volRole, setVolRole] = useState('Kaynak Doğrulama');
  const [volNote, setVolNote] = useState('');
  const [volSubmitted, setVolSubmitted] = useState(false);
  const [volStatusMsg, setVolStatusMsg] = useState('');

  useEffect(() => {
    if (initialSubTab && allowed.includes(initialSubTab as KesfetSubTab)) {
      setSubTab(initialSubTab as KesfetSubTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSubTab]);

  const flushCommunityQueueNow = async (queueToFlush: PendingCommunityAction[] = communityQueue) => {
    if (queueToFlush.length === 0 || syncingQueue) return;
    setSyncingQueue(true);
    const remaining: PendingCommunityAction[] = [];
    for (const act of queueToFlush) {
      try {
        if (act.kind === 'join') {
          const res = await fetch(`/api/public/community/${act.itemId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ leave: act.leave }),
          });
          if (!res.ok) remaining.push(act);
        } else {
          const res = await fetch('/api/public/community', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(act.payload),
          });
          if (!res.ok) remaining.push(act);
        }
      } catch {
        remaining.push(act);
      }
    }
    setCommunityQueue(remaining);
    saveCommunityQueue(remaining);
    if (remaining.length === 0) {
      setCommunityStatusMsg('Bekleyen çevrimdışı topluluk/grup zikir kuyruğu sunucuyla eşitlendi.');
      try {
        const res = await fetch('/api/public/community');
        if (res.ok) {
          const data = await res.json();
          if (data?.items) setServerCommunityItems(data.items);
        }
      } catch {
        // ignore refresh error
      }
    }
    setSyncingQueue(false);
  };

  useEffect(() => {
    if (subTab !== 'topluluk') return;
    let active = true;
    fetch('/api/public/community')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.items) return;
        setServerCommunityItems(data.items);
      })
      .catch(() => {
        // Offline fallback gracefully uses local state.communityItems
      });
    const onOnline = () => {
      flushCommunityQueueNow(loadCommunityQueue());
    };
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab]);

  useEffect(() => {
    if (!timedMode || subTab !== 'yarisma' || selectedOpt !== null) return;
    if (quizSecondsLeft <= 0) return;
    const t = window.setTimeout(() => setQuizSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [timedMode, subTab, selectedOpt, quizSecondsLeft]);

  const filteredDuas = useMemo(
    () => (duaCategory === 'Tümü' ? DUAS : DUAS.filter((d) => d.category === duaCategory)),
    [duaCategory]
  );

  const filteredHadiths = useMemo(() => {
    const q = hadithSearch.trim().toLowerCase();
    return HADITHS.filter((h) => {
      if (hadithCollection !== 'Tümü' && h.collection !== hadithCollection) return false;
      if (!q) return true;
      return (
        h.text.toLowerCase().includes(q) ||
        h.topic.toLowerCase().includes(q) ||
        h.source.toLowerCase().includes(q)
      );
    });
  }, [hadithCollection, hadithSearch]);

  const activeQuizList = useMemo(() => {
    return QUIZ_QUESTIONS.filter((q) => {
      if (quizDifficulty !== 'Tümü' && q.difficulty !== quizDifficulty) return false;
      if (quizCategory !== 'Tümü' && q.category !== quizCategory) return false;
      if (reviewWrongOnly && !state.quizStats.wrongIds.includes(q.id)) return false;
      return true;
    });
  }, [quizDifficulty, quizCategory, reviewWrongOnly, state.quizStats.wrongIds]);

  const currentQuestion = activeQuizList[quizIndex % Math.max(1, activeQuizList.length)];

  const calendarGridData = useMemo(() => {
    const target = new Date(now.getFullYear(), now.getMonth() + calMonthOffset, 1);
    const year = target.getFullYear();
    const month = target.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekdayMon = (target.getDay() + 6) % 7; // Monday = 0
    const title = target.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
    const hijriFmt = (() => {
      try {
        return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric', month: 'short' });
      } catch {
        return new Intl.DateTimeFormat('tr-TR-u-ca-islamic', { day: 'numeric', month: 'short' });
      }
    })();

    const hijriDayFmt = (() => {
      try {
        return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric' });
      } catch {
        return new Intl.DateTimeFormat('tr-TR-u-ca-islamic', { day: 'numeric' });
      }
    })();

    const cells: ({
      day: number;
      iso: string;
      hijri: string;
      hijriDay: string;
      isToday: boolean;
      holidayTitle?: string;
    } | null)[] = [];
    for (let i = 0; i < firstWeekdayMon; i += 1) cells.push(null);

    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(year, month, d);
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const match = RELIGIOUS_DAYS_2026_2027.find((rd) => rd.isoDate === iso);
      cells.push({
        day: d,
        iso,
        hijri: hijriFmt.format(dateObj),
        hijriDay: hijriDayFmt.format(dateObj),
        isToday: iso === todayISO,
        holidayTitle: match?.title,
      });
    }
    return { title, cells };
  }, [now, calMonthOffset]);

  const convertedHijri = useMemo(() => {
    const [y, m, d] = converterDate.split('-').map(Number);
    if (!y || !m || !d) return 'Geçersiz tarih';
    return getHijriDateString(new Date(y, m - 1, d));
  }, [converterDate]);

  const handleAskAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = aiInput.trim();
    if (!prompt || aiLoading) return;

    setAiError('');
    const userMsg: AssistantMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };
    onAppendAssistantMessage(userMsg);
    setAiInput('');
    setAiLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: prompt,
          mode: aiMode,
          history: state.assistantHistory.slice(-6),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Yanıt alınamadı.');
      }
      const assistantMsg: AssistantMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: data.answer,
        citations: data.citations || [],
        madhhabNote: data.madhhabNote || '',
        uncertaintyNote: data.uncertaintyNote || '',
        createdAt: new Date().toISOString(),
      };
      onAppendAssistantMessage(assistantMsg);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Asistana ulaşılamadı.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleVoiceQuestion = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setAiError('Tarayıcınız sesle yazı girişini desteklemiyor.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'tr-TR';
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript;
      if (transcript) setAiInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setAiError('Ses algılanamadı.');
    rec.start();
  };

  return (
    <div className="space-y-5 animate-view-enter">
      <div className="flex flex-col gap-3">
        <div>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
            İlim, Sanat, Rehberlik ve Topluluk
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">Külliye’yi Keşfet</h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
          {(
            [
              ['dua', 'Dualar'],
              ['hadis', 'Hadis & Kütüphane'],
              ['akademi', 'Akademi'],
              ['yarisma', 'Yarışma'],
              ['takvim', 'Hicri Takvim'],
              ['asistan', 'Yapay Zekâ Asistan'],
              ['galeri', 'Görsel Galeri'],
              ['topluluk', 'Topluluk'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                subTab === id
                  ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* DUA KÜTÜPHANESİ */}
      {subTab === 'dua' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {DUA_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setDuaCategory(cat)}
                className={`px-3 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 border transition-colors ${
                  duaCategory === cat
                    ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/40'
                    : 'surface-card text-[var(--ink-muted)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredDuas.map((dua) => {
              const saved = state.bookmarks.some((b) => b.refKey === `dua:${dua.id}`);
              return (
                <article key={dua.id} className="surface-card rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div>
                        <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                          {dua.category} · {dua.source}
                        </p>
                        <h3 className="font-display text-2xl font-semibold mt-0.5">{dua.title}</h3>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => speakTurkish(`${dua.title}. ${dua.meaning}`)}
                          aria-label={`${dua.title} sesli dinle`}
                          className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <Volume2 className="w-4 h-4 text-[var(--ink-muted)]" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onToggleBookmark({
                              type: 'dua',
                              refKey: `dua:${dua.id}`,
                              title: dua.title,
                              subtitle: dua.meaning,
                              arabic: dua.arabic,
                              source: dua.source,
                            })
                          }
                          aria-label={`${dua.title} favorile`}
                          className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <Bookmark className={`w-4 h-4 ${saved ? 'fill-[#C8A96A] text-[#C8A96A]' : 'text-[var(--ink-muted)]'}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenShareCard({
                              kindLabel: dua.title,
                              arabic: dua.arabic,
                              text: dua.meaning,
                              source: dua.source,
                            })
                          }
                          aria-label={`${dua.title} paylaş`}
                          className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <Share2 className="w-4 h-4 text-[var(--ink-muted)]" />
                        </button>
                      </div>
                    </div>
                    <p className="font-arabic text-2xl text-right leading-loose mb-3">{dua.arabic}</p>
                    <p className="text-xs italic text-[var(--ink-muted)] mb-2">{dua.transliteration}</p>
                    <p className="text-sm leading-relaxed">{dua.meaning}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* HADİS & İSLAMİ KÜTÜPHANE */}
      {subTab === 'hadis' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={hadithSearch}
              onChange={(e) => setHadithSearch(e.target.value)}
              placeholder="Hadis konusu, metni veya kaynak ara..."
              className="flex-1 rounded-xl px-4 py-2.5 surface-card text-sm"
            />
            <div className="flex gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
              {['Tümü', 'Kırk Hadis', 'Riyâzü’s-Sâlihîn', 'Kütüb-i Sitte'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setHadithCollection(c)}
                  className={`px-3 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 ${
                    hadithCollection === c ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredHadiths.map((h) => {
              const saved = state.bookmarks.some((b) => b.refKey === `hadith:${h.id}`);
              return (
                <article key={h.id} className="surface-card rounded-2xl p-6">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                        {h.collection} · {h.topic}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          h.grade === 'Sahih' || h.grade === 'Mütevatir'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                        }`}
                      >
                        Sıhhat: {h.grade}
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleBookmark({
                            type: 'hadith',
                            refKey: `hadith:${h.id}`,
                            title: h.topic,
                            subtitle: h.text,
                            source: h.source,
                          })
                        }
                        aria-label={`${h.topic} hadisini favorile`}
                        className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Bookmark className={`w-4 h-4 ${saved ? 'fill-[#C8A96A] text-[#C8A96A]' : 'text-[var(--ink-muted)]'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const lockedCopy = `“${h.text}”\nTahric / Kaynak: ${h.source} · Sıhhat: ${h.grade} (${h.collection})`;
                          navigator.clipboard?.writeText(lockedCopy).catch(() => {});
                          setCopiedHadithId(h.id);
                          window.setTimeout(() => setCopiedHadithId((prev) => (prev === h.id ? null : prev)), 1800);
                        }}
                        aria-label={`${h.topic} hadisini kaynaklı kopyala`}
                        title="Kaynak & Sıhhat Bilgisiyle Kopyala"
                        className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        {copiedHadithId === h.id ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4 text-[var(--ink-muted)]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenShareCard({
                            kindLabel: `Hadîs-i Şerîf · ${h.grade}`,
                            text: h.text,
                            source: h.source,
                          })
                        }
                        aria-label={`${h.topic} hadisini paylaş`}
                        className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Share2 className="w-4 h-4 text-[var(--ink-muted)]" />
                      </button>
                    </div>
                  </div>
                  <p className="font-display text-2xl leading-snug mb-2">“{h.text}”</p>
                  <p className="text-xs text-[var(--ink-muted)] mb-2">{h.explanation}</p>
                  <p className="text-xs font-medium text-[#8C6A2B] dark:text-[#C8A96A]">
                    Tahric: <span className="text-[var(--ink-primary)]">{h.source}</span>
                  </p>
                </article>
              );
            })}
          </div>

          <section className="space-y-3">
            <h2 className="font-display text-2xl font-semibold">
              İslami Kütüphane · Siyer, Sahabe, İlmihal, Ahlak ve Sözlük
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {LIBRARY_ENTRIES.map((entry) => (
                <article key={entry.id} className="surface-card rounded-2xl p-5 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                      {entry.category} · {entry.readTime}
                    </p>
                    <h3 className="font-display text-xl font-semibold mt-1 mb-2">{entry.title}</h3>
                    <p className="text-sm text-[var(--ink-primary)]/85 leading-relaxed">{entry.content}</p>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] mt-4 pt-3 border-t border-[var(--border-hairline)]">
                    Kaynak: {entry.source}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* İSLAMİ AKADEMİ */}
      {subTab === 'akademi' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">
                Temel İslami Eğitim ve Elif-Ba Akademisi
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Tamamlanan ders: {state.completedLessons.length} / {ACADEMY_LESSONS.length}
              </p>
            </div>
            {state.completedLessons.length >= 4 && (
              <span className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">
                Rozet: İlim Yolcusu
              </span>
            )}
          </div>

          {/* Interactive 28-Letter Elif-Ba Board */}
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Etkileşimli Harf Tahtası</p>
                <h3 className="font-display text-2xl font-semibold">Elif-Ba 28 Harf ve Mahreç Rehberi</h3>
              </div>
              <button
                type="button"
                onClick={() => speakArabicOrFallback(selectedLetter.glyph, selectedLetter.name)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium shrink-0"
              >
                <Volume2 className="w-4 h-4" /> Seçili Harfi Seslendir ({selectedLetter.name})
              </button>
            </div>

            <div className="grid grid-cols-7 sm:grid-cols-7 md:grid-cols-14 gap-1.5" dir="rtl">
              {ELIF_BA_LETTERS.map((letter) => {
                const active = selectedLetter.name === letter.name;
                return (
                  <button
                    key={letter.name}
                    type="button"
                    onClick={() => {
                      setSelectedLetter(letter);
                      speakArabicOrFallback(letter.glyph, letter.name);
                    }}
                    className={`min-h-[48px] rounded-xl border font-arabic text-2xl flex items-center justify-center transition-colors ${
                      active
                        ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]'
                        : 'surface-elevated hover:border-[#C8A96A]/50'
                    }`}
                    aria-label={letter.name}
                  >
                    {letter.glyph}
                  </button>
                );
              })}
            </div>

            <div className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <span className="font-arabic text-5xl text-[#8C6A2B] dark:text-[#C8A96A] leading-none">
                  {selectedLetter.glyph}
                </span>
                <div>
                  <p className="text-base font-semibold">{selectedLetter.name}</p>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    Ses karşılığı: <strong className="text-[var(--ink-primary)]">{selectedLetter.sound}</strong> · {selectedLetter.joinRule}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    Mahreç: {selectedLetter.mahrec}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {ACADEMY_LESSONS.map((lesson) => {
              const done = state.completedLessons.includes(lesson.id);
              return (
                <article key={lesson.id} className="surface-card rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                        {lesson.module} · {lesson.duration}
                      </p>
                      <button
                        type="button"
                        onClick={() => onToggleLesson(lesson.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium ${
                          done
                            ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                            : 'surface-elevated text-[var(--ink-muted)]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {done ? 'Tamamlandı' : 'İşaretle'}
                      </button>
                    </div>
                    <h3 className="font-display text-2xl font-semibold mb-2">{lesson.title}</h3>
                    {lesson.arabicSample && (
                      <p className="font-arabic text-3xl text-center py-3 my-2 rounded-xl surface-elevated text-[#8C6A2B] dark:text-[#C8A96A]">
                        {lesson.arabicSample}
                      </p>
                    )}
                    <p className="text-sm text-[var(--ink-muted)] mb-3">{lesson.description}</p>
                    <ul className="space-y-1.5 text-sm">
                      {lesson.keyPoints.map((kp) => (
                        <li key={kp} className="flex items-start gap-2">
                          <BookOpen className="w-3.5 h-3.5 text-[#C8A96A] mt-1 shrink-0" />
                          <span>{kp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Tecvid Kuralları Rehberi */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Kıraat ve Talim</p>
                <h3 className="font-display text-2xl font-semibold">Tecvid Kuralları Rehberi (10 Temel Kural)</h3>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg surface-elevated overflow-x-auto no-scrollbar">
                {['Tümü', 'Nûn-ı Sâkin & Tenvîn', 'Med (Uzatma)', 'Diğer Kurallar'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTecvidCategory(cat)}
                    className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 ${
                      tecvidCategory === cat ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {TECVID_RULES.filter((r) => tecvidCategory === 'Tümü' || r.category === tecvidCategory).map((rule) => (
                <article key={rule.id} className="surface-elevated rounded-xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A]">{rule.category}</p>
                      <h4 className="text-sm font-semibold mt-0.5">{rule.name}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakArabicOrFallback(rule.exampleArabic.split('·')[0].trim(), rule.name)}
                      aria-label={`${rule.name} örneğini dinle`}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    </button>
                  </div>
                  <p className="font-arabic text-2xl text-right text-[#8C6A2B] dark:text-[#C8A96A]" dir="rtl">
                    {rule.exampleArabic}
                  </p>
                  <p className="text-[11px] font-medium">Harfler: {rule.letters}</p>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{rule.summary}</p>
                </article>
              ))}
            </div>
          </section>

          {/* Aranabilir Kur'an Kelime ve Kök Sözlüğü */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Sarf &amp; Nahiv Giriş</p>
                <h3 className="font-display text-2xl font-semibold">Kur’an Kelime ve Kök Sözlüğü</h3>
              </div>
              <input
                type="text"
                value={vocabQuery}
                onChange={(e) => setVocabQuery(e.target.value)}
                placeholder="Kelime, kök veya anlam ara (ör. rahmet)..."
                className="w-full sm:w-72 rounded-xl px-3.5 py-2 text-xs surface-elevated"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {QURAN_VOCABULARY.filter((v) => {
                const q = vocabQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  v.transliteration.toLowerCase().includes(q) ||
                  v.meaning.toLowerCase().includes(q) ||
                  v.arabic.includes(q) ||
                  v.root.includes(q) ||
                  v.exampleRef.toLowerCase().includes(q)
                );
              }).map((item) => (
                <div key={item.arabic} className="surface-elevated rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{item.transliteration}</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{item.meaning}</p>
                    <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A] mt-1 tabular-nums">
                      Kök: {item.root} · {item.exampleRef}
                    </p>
                  </div>
                  <span className="font-arabic text-2xl text-[#8C6A2B] dark:text-[#C8A96A] shrink-0">
                    {item.arabic}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Namaz Rekâtları Tablosu */}
          <section className="surface-card rounded-2xl p-6 space-y-3 overflow-x-auto">
            <div>
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">İlmihal Özeti</p>
              <h3 className="font-display text-2xl font-semibold">Namaz Rekâtları Tablosu</h3>
            </div>
            <table className="w-full text-left text-xs min-w-[560px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                  <th className="py-2 pr-3">Namaz</th>
                  <th className="py-2 px-2">İlk Sünnet</th>
                  <th className="py-2 px-2">Farz</th>
                  <th className="py-2 px-2">Son Sünnet / Ek</th>
                  <th className="py-2 pl-2">Not</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {PRAYER_RAKATS.map((r) => (
                  <tr key={r.name}>
                    <td className="py-2 pr-3 font-semibold">{r.name}</td>
                    <td className="py-2 px-2">{r.sunnahBefore}</td>
                    <td className="py-2 px-2 tabular-nums font-medium text-[#8C6A2B] dark:text-[#C8A96A]">{r.fard}</td>
                    <td className="py-2 px-2">{r.sunnahAfter}</td>
                    <td className="py-2 pl-2 text-[var(--ink-muted)]">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Siyer & İslam Tarihi Kronolojisi */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-semibold">Siyer ve İslam Tarihi Kronolojisi</h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Peygamber Efendimiz’in (s.a.v.) hayatı ve Mushaf’ın cem sürecinden 14 temel dönüm noktası.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['Tümü', 'Mekke', 'Medine', 'İslam Tarihi'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSiyerPeriod(p)}
                    className={`px-3 py-1 rounded-lg text-xs border transition-colors ${
                      siyerPeriod === p
                        ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/40'
                        : 'surface-elevated text-[var(--ink-muted)]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SIYER_TIMELINE.filter((ev) => siyerPeriod === 'Tümü' || ev.period === siyerPeriod).map((ev) => (
                <div key={ev.year + ev.title} className="rounded-xl p-4 surface-elevated space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">{ev.year}</span>
                    <span className="text-[11px] text-[var(--ink-muted)]">{ev.period}</span>
                  </div>
                  <p className="font-semibold text-sm">{ev.title}</p>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{ev.summary}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Kur'an'da Adı Geçen 25 Peygamber */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-semibold">Kur’an-ı Kerim’de Adı Geçen 25 Peygamber</h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">Arapça isim, Türkçe karşılık ve ayet referansları.</p>
              </div>
              <input
                type="text"
                value={prophetQuery}
                onChange={(e) => setProphetQuery(e.target.value)}
                placeholder="Peygamber ara..."
                className="rounded-lg px-3 py-1.5 text-xs surface-elevated w-44"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {QURAN_PROPHETS.filter((p) => {
                const q = prophetQuery.trim().toLowerCase();
                if (!q) return true;
                return p.nameTr.toLowerCase().includes(q) || p.note.toLowerCase().includes(q) || p.nameAr.includes(q);
              }).map((p) => (
                <div key={p.order} className="rounded-xl p-3 surface-elevated flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold tabular-nums">
                      {p.order}. {p.nameTr}
                    </p>
                    <p className="text-[var(--ink-muted)] mt-0.5">{p.note}</p>
                    <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A] mt-1">{p.ref}</p>
                  </div>
                  <span className="font-arabic text-xl text-[#8C6A2B] dark:text-[#C8A96A] shrink-0">{p.nameAr}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Temel İslami Kavramlar Sözlüğü */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-semibold">Temel İslami Kavramlar Sözlüğü</h3>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">Usûl, fıkıh hükümleri ve ahlak kavramları (20 madde).</p>
              </div>
              <input
                type="text"
                value={conceptQuery}
                onChange={(e) => setConceptQuery(e.target.value)}
                placeholder="Kavram ara..."
                className="rounded-lg px-3 py-1.5 text-xs surface-elevated w-44"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {ISLAMIC_CONCEPTS.filter((c) => {
                const q = conceptQuery.trim().toLowerCase();
                if (!q) return true;
                return c.term.toLowerCase().includes(q) || c.definition.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
              }).map((c) => (
                <div key={c.term} className="rounded-xl p-3 surface-elevated space-y-0.5">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm">{c.term}</strong>
                    <span className="text-[10px] text-[#8C6A2B] dark:text-[#C8A96A]">{c.category}</span>
                  </div>
                  <p className="text-[var(--ink-muted)] leading-relaxed">{c.definition}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* YARIŞMA & TEST */}
      {subTab === 'yarisma' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['Tümü', 'Kolay', 'Orta', 'Zor'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setQuizDifficulty(d);
                      setQuizIndex(0);
                      setSelectedOpt(null);
                    }}
                    className={`px-3 py-1.5 text-xs rounded-lg ${
                      quizDifficulty === d ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated text-[var(--ink-muted)]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
                <select
                  aria-label="Soru kategorisi"
                  value={quizCategory}
                  onChange={(e) => {
                    setQuizCategory(e.target.value);
                    setQuizIndex(0);
                    setSelectedOpt(null);
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg surface-elevated"
                >
                  {['Tümü', "Kur'an", 'Hadis', 'Siyer', 'Fıkıh', 'Akaid', 'İslam Tarihi'].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'Tümü' ? 'Tüm Kategoriler' : cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setReviewWrongOnly((v) => !v);
                    setQuizIndex(0);
                    setSelectedOpt(null);
                  }}
                  className={`px-3 py-1.5 text-xs rounded-lg border ${
                    reviewWrongOnly ? 'bg-[#C8A96A] text-[#080B0A] border-[#C8A96A] font-semibold' : 'surface-elevated'
                  }`}
                >
                  Yanlışları Tekrarla ({state.quizStats.wrongIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimedMode((v) => !v);
                    setQuizSecondsLeft(60);
                  }}
                  className={`px-3 py-1.5 text-xs rounded-lg border tabular-nums ${
                    timedMode ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]' : 'surface-elevated'
                  }`}
                >
                  {timedMode ? `Süreli: ${quizSecondsLeft} sn` : 'Süreli Sınav (60 sn)'}
                </button>
              </div>

              <div className="text-xs text-[var(--ink-muted)] tabular-nums">
                Havuz: {activeQuizList.length} soru · Doğru: {state.quizStats.correct}/{state.quizStats.answered} · Seri:{' '}
                {state.quizStats.streak}
              </div>
            </div>
            {quizIndex === 0 && !reviewWrongOnly && quizDifficulty === 'Tümü' && quizCategory === 'Tümü' && (
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                Günün Sorusu hazır — çoktan seçmeli ve Doğru/Yanlış karışık {QUIZ_QUESTIONS.length} kaynaklı soru havuzundan çözebilirsiniz.
              </p>
            )}
          </div>

          {!currentQuestion ? (
            <div className="surface-card rounded-2xl p-10 text-center">
              <p className="text-sm text-[var(--ink-muted)]">
                Bu filtrede gösterilecek soru kalmadı.
              </p>
            </div>
          ) : (
            <div className="surface-card rounded-2xl p-6 md:p-8 space-y-5">
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                {currentQuestion.category} · {currentQuestion.difficulty} · Kaynak:{' '}
                {currentQuestion.source}
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-semibold">
                {currentQuestion.question}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const timedOut = timedMode && quizSecondsLeft <= 0 && selectedOpt === null;
                  const answered = selectedOpt !== null || timedOut;
                  const isCorrect = idx === currentQuestion.correctIndex;
                  const isPicked = idx === selectedOpt;
                  let cls = 'surface-elevated hover:border-[#C8A96A]/50';
                  if (answered) {
                    if (isCorrect) cls = 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]';
                    else if (isPicked) cls = 'bg-red-500/15 border-red-500/40';
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => {
                        setSelectedOpt(idx);
                        onRecordQuizAnswer(currentQuestion.id, idx === currentQuestion.correctIndex);
                      }}
                      className={`p-4 rounded-xl text-left text-sm border transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {(selectedOpt !== null || (timedMode && quizSecondsLeft <= 0)) && (
                <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm text-[var(--ink-primary)]/90">
                    {selectedOpt === null
                      ? 'Süre doldu. '
                      : selectedOpt === currentQuestion.correctIndex
                      ? 'Doğru cevap. '
                      : 'Yanlış cevap. '}
                    {currentQuestion.explanation}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOpt(null);
                      setQuizSecondsLeft(60);
                      setQuizIndex((i) => i + 1);
                    }}
                    className="px-5 py-2.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    Sonraki Soru
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* HİCRİ TAKVİM */}
      {subTab === 'takvim' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Bugün</p>
                {getThreeMonthsBadge(now) && (
                  <span className="text-[11px] font-semibold text-[#F2EFE9] bg-[#0F4C3A] px-2.5 py-0.5 rounded-md">
                    {getThreeMonthsBadge(now)}
                  </span>
                )}
              </div>
              <h2 className="font-display text-3xl font-semibold mt-0.5">
                {getHijriDateString(now)}
              </h2>
              <p className="text-sm text-[var(--ink-muted)] mt-1">
                {now.toLocaleDateString('tr-TR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  weekday: 'long',
                })}
              </p>
            </div>
            <p className="text-xs text-[var(--ink-muted)] max-w-xs">
              Dini gün tarihleri hilal gözlemine göre 1 gün farklılık gösterebilir; resmi takvimde Diyanet İşleri Başkanlığı esas alınmalıdır.
            </p>
          </div>

          {/* Interactive Monthly Hijri-Gregorian Grid + Converter */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 surface-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl font-semibold capitalize">{calendarGridData.title}</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCalMonthOffset((o) => o - 1)}
                    className="px-3 py-1.5 rounded-lg surface-elevated text-xs"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalMonthOffset(0)}
                    className="px-3 py-1.5 rounded-lg surface-elevated text-xs"
                  >
                    Bugün
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalMonthOffset((o) => o + 1)}
                    className="px-3 py-1.5 rounded-lg surface-elevated text-xs"
                  >
                    Sonraki
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-[var(--ink-muted)]">
                {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((d) => (
                  <span key={d} className="py-1 font-medium">{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarGridData.cells.map((cell, idx) =>
                  !cell ? (
                    <div key={`empty-${idx}`} className="min-h-[54px]" />
                  ) : (
                    <div
                      key={cell.iso}
                      title={cell.holidayTitle || `${cell.iso} · ${cell.hijri}`}
                      className={`min-h-[54px] rounded-xl p-1.5 border flex flex-col justify-between text-center transition-colors ${
                        cell.isToday
                          ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]'
                          : cell.holidayTitle
                          ? 'bg-[#C8A96A]/15 border-[#C8A96A]/50'
                          : 'surface-elevated border-transparent'
                      }`}
                    >
                      <span className="text-xs font-semibold tabular-nums">{cell.day}</span>
                      <span
                        className={`text-[10px] leading-tight tabular-nums ${
                          cell.isToday ? 'text-[#E5D3AC]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        <span className="sm:hidden">{cell.hijriDay}</span>
                        <span className="hidden sm:inline truncate block">{cell.hijri}</span>
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <h3 className="font-display text-2xl font-semibold">Tarih Çevirici</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Herhangi bir Miladi tarihi anında Hicri karşılığına çevirin.
                </p>
                <input
                  type="date"
                  aria-label="Miladi tarih seç"
                  value={converterDate}
                  onChange={(e) => setConverterDate(e.target.value)}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm surface-elevated"
                />
                <div className="rounded-xl p-4 surface-elevated border border-[#C8A96A]/35 text-center">
                  <p className="text-xs text-[var(--ink-muted)] mb-1">Hicri Karşılığı</p>
                  <p className="font-display text-2xl font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">
                    {convertedHijri}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Hesaplamalar Ümmü’l-Kurâ (islamic-umalqura) astronomik takvim standardıyla tarayıcınızda çevrimdışı yapılır.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-2xl font-semibold">Yaklaşan Dini Gün ve Geceler</h3>
              <div className="flex items-center gap-1 p-1 rounded-lg surface-elevated">
                {(['Tümü', 'Kandiller', 'Bayramlar'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setHolidayFilter(f)}
                    className={`px-3 py-1 text-xs rounded-md font-medium ${
                      holidayFilter === f ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {getUpcomingReligiousDays(RELIGIOUS_DAYS_2026_2027, now)
                .filter(({ item: d }) => {
                  if (holidayFilter === 'Tümü') return true;
                  const t = d.title.toLocaleLowerCase('tr-TR');
                  if (holidayFilter === 'Kandiller') return t.includes('kandil') || t.includes('kadir') || t.includes('regaib') || t.includes('mirac') || t.includes('berat') || t.includes('mevlid');
                  return t.includes('bayram') || t.includes('arefe') || t.includes('ramazan başlangıcı') || t.includes('kurban');
                })
                .map(({ item: d, label }) => (
                <div key={d.isoDate + d.title} className="surface-card rounded-xl p-4 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">{d.date}</p>
                      <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">{label}</p>
                    </div>
                    <h4 className="font-display text-xl font-semibold mt-0.5">{d.title}</h4>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">{d.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenShareCard({
                        kindLabel: `Mübarek Gün · ${d.date}`,
                        text: `${d.title} — ${d.desc}`,
                        source: 'Gönüllere Şifa Hicri Takvim',
                      })
                    }
                    className="inline-flex items-center gap-1.5 self-start text-[11px] text-[#8C6A2B] dark:text-[#C8A96A] hover:underline pt-1"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Tebrik Kartı Paylaş
                  </button>
                </div>
              ))}
            </div>
          </div>

          <details className="surface-card rounded-xl p-4">
            <summary className="text-sm font-medium cursor-pointer text-[var(--ink-muted)]">
              2026 Yılı Tamamlanan Dini Gün Arşivi
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
              {RELIGIOUS_DAYS_2026_2027.filter((d) => {
                const [y, m, day] = d.isoDate.split('-').map(Number);
                const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                return new Date(y, m - 1, day).getTime() < startToday;
              }).map((d) => (
                <div key={d.isoDate + d.title} className="surface-elevated rounded-lg p-3 opacity-75">
                  <p className="text-xs text-[var(--ink-muted)] tabular-nums">{d.date} · Geçti</p>
                  <p className="text-sm font-medium mt-0.5">{d.title}</p>
                </div>
              ))}
            </div>
          </details>

          {/* Üç Aylar & Ramazan İbadet Planı */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-2xl font-semibold">Üç Aylar ve Ramazan İbadet Planı</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Recep, Şaban ve Ramazan aylarını bilinçli değerlendirmek için sade yol haritası.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {THREE_MONTHS_PLAN.map((plan) => (
                <div key={plan.month} className="rounded-xl p-4 surface-elevated space-y-2">
                  <div>
                    <p className="text-[#8C6A2B] dark:text-[#C8A96A] font-semibold">{plan.focus}</p>
                    <h4 className="font-display text-xl font-semibold mt-0.5">{plan.month}</h4>
                  </div>
                  <ul className="space-y-1.5 text-[var(--ink-muted)] list-disc list-inside">
                    {plan.actions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* YAPAY ZEKÂ İSLAMİ ASİSTAN */}
      {subTab === 'asistan' && (
        <div className="surface-card rounded-2xl p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
            <div>
              <h2 className="font-display text-2xl font-semibold">Kaynaklı İslami Bilgi Asistanı</h2>
              <p className="text-xs text-[var(--ink-muted)] mt-1 max-w-2xl">
                Bu asistan ayet veya hadis uydurmamaya, kesin bilinmeyen noktaları açıkça belirtmeye ve kendisini fetva makamı olarak tanıtmamaya programlanmıştır. Bağlayıcı fıkhi hükümler için yetkili bir âlime danışınız.
              </p>
            </div>
            {state.assistantHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearAssistantHistory}
                className="text-xs text-[var(--ink-muted)] hover:text-red-500"
              >
                Geçmişi Temizle
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
            {(
              [
                ['soru', 'Genel Soru'],
                ['ayet', 'Ayet Açıklama'],
                ['hadis', 'Hadis Açıklama'],
                ['ilmihal', 'İlmihal'],
                ['kelime', 'Arapça Kelime'],
                ['ozet', 'Metin Özetleme'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setAiMode(m)}
                className={`px-3 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 ${
                  aiMode === m ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={aiSearchQuery}
              onChange={(e) => setAiSearchQuery(e.target.value)}
              placeholder="Sohbet geçmişinde ara..."
              className="flex-1 rounded-xl px-3.5 py-2 text-xs surface-elevated"
            />
            {aiSearchQuery && (
              <button
                type="button"
                onClick={() => setAiSearchQuery('')}
                className="text-xs text-[var(--ink-muted)] hover:text-[#C8A96A]"
              >
                Temizle
              </button>
            )}
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {state.assistantHistory.length === 0 && (
              <div className="text-center py-8 text-sm text-[var(--ink-muted)]">
                Örnek sorular: “Tevekkül nedir?”, “İnşirâh Sûresi’nin ana mesajı nedir?”, “Hanefî ve Şâfiî mezhebinde abdestin farkı nedir?”
              </div>
            )}
            {state.assistantHistory
              .filter((m) => {
                const q = aiSearchQuery.trim().toLowerCase();
                if (!q) return true;
                return m.content.toLowerCase().includes(q);
              })
              .map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-4 ${
                  m.role === 'user'
                    ? 'bg-[#0F4C3A] text-[#F2EFE9] ml-auto max-w-2xl'
                    : 'surface-elevated mr-auto max-w-3xl space-y-2'
                }`}
              >
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>
                {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border-hairline)] text-xs space-y-1">
                    <p className="font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">Kaynaklar</p>
                    {m.citations.map((c, idx) => (
                      <p key={idx} className="text-[var(--ink-muted)]">
                        {c.type} · {c.title} — {c.reference}
                      </p>
                    ))}
                  </div>
                )}
                {m.madhhabNote && (
                  <p className="text-xs text-[var(--ink-muted)] pt-1">
                    <strong>Mezhep Notu:</strong> {m.madhhabNote}
                  </p>
                )}
                {m.uncertaintyNote && (
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] pt-1">
                    {m.uncertaintyNote}
                  </p>
                )}
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => speakTurkish(m.content)}
                    className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)] hover:text-[#C8A96A]"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Sesli Dinle
                  </button>
                )}
              </div>
            ))}
            {aiLoading && (
              <div className="p-4 rounded-2xl surface-elevated max-w-sm text-xs text-[var(--ink-muted)]">
                Kaynaklı yanıt hazırlanıyor...
              </div>
            )}
          </div>

          {aiError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
              {aiError}
            </div>
          )}

          <form onSubmit={handleAskAssistant} className="flex gap-2">
            <button
              type="button"
              onClick={handleVoiceQuestion}
              aria-label="Sesli soru sor"
              className="p-3 rounded-xl surface-elevated hover:border-[#C8A96A]/40 shrink-0"
            >
              <Mic className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
            </button>
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder="Kaynaklı İslami sorunuzu yazın..."
              className="flex-1 rounded-xl px-4 py-2.5 text-sm surface-elevated"
            />
            <button
              type="submit"
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C8A96A] text-[#080B0A] text-sm font-semibold disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" /> Gönder
            </button>
          </form>
        </div>
      )}

      {/* GÖRSEL GALERİ */}
      {subTab === 'galeri' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {['Tümü', ...Array.from(new Set(GALLERY_ASSETS.map((g) => g.category)))].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setGalleryCategory(cat)}
                className={`px-3 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 border transition-colors ${
                  galleryCategory === cat
                    ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/40'
                    : 'surface-card text-[var(--ink-muted)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {GALLERY_ASSETS.filter((item) => galleryCategory === 'Tümü' || item.category === galleryCategory).map((item) => (
              <article key={item.title} className="surface-card rounded-2xl overflow-hidden flex flex-col">
                <div className="aspect-[4/3] overflow-hidden">
                  <SafeImage
                    src={item.src}
                    alt={item.title}
                    fallbackTitle={item.title}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{item.category}</p>
                    <h3 className="font-display text-xl font-semibold mt-0.5">{item.title}</h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">{item.caption}</p>
                    <p className="text-[11px] text-[var(--ink-muted)]/75 mt-1">
                      Kaynak: Gönüllere Şifa Özgün Görsel Arşivi (Ticari olmayan kullanım)
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)]">
                    <a
                      href={item.src}
                      download
                      className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      Görseli İndir
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenShareCard({
                          kindLabel: item.category,
                          text: item.caption,
                          source: item.title,
                        })
                      }
                      className="text-xs font-medium text-[#8C6A2B] dark:text-[#C8A96A] hover:underline"
                    >
                      Kart Tasarla
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TOPLULUK & GÖNÜLLÜLER */}
      {subTab === 'topluluk' && (() => {
        const displayList = mergeCommunityWithQueue(
          serverCommunityItems || state.communityItems,
          joinedServerIds,
          communityQueue
        );
        const handleJoinCommunityItem = async (c: CommunityItem) => {
          const wasJoined = Boolean(c.joined);
          if (serverCommunityItems && !c.id.startsWith('queued-')) {
            try {
              const res = await fetch(`/api/public/community/${c.id}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ leave: wasJoined }),
              });
              if (res.ok) {
                const updated = await res.json();
                const nextJoined = wasJoined
                  ? joinedServerIds.filter((id) => id !== c.id)
                  : [...joinedServerIds, c.id];
                setJoinedServerIds(nextJoined);
                setServerCommunityItems((prev) =>
                  (prev || []).map((item) =>
                    item.id === c.id ? { ...updated, joined: !wasJoined } : item
                  )
                );
                return;
              }
            } catch {
              // queue offline action below
            }
          }
          const nextQ = enqueueCommunityAction(communityQueue, {
            id: `qj-${Date.now()}`,
            kind: 'join',
            itemId: c.id,
            leave: wasJoined,
            queuedAt: new Date().toISOString(),
          });
          setCommunityQueue(nextQ);
          saveCommunityQueue(nextQ);
          onJoinCommunity(c.id);
          setCommunityStatusMsg(
            'Çevrimdışı kuyruğa eklendi; ağ döndüğünde çakışmasız eşitlenecek.'
          );
        };

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-4">
            <div className="surface-card rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold">
                  Toplu Hatim, Grup Zikri ve Dua Halkası
                </h2>
                <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                  <span>{serverCommunityItems ? 'Sunucu ile eşitlendi' : 'Çevrimdışı yerel görünüm'}</span>
                  {communityQueue.length > 0 && (
                    <button
                      type="button"
                      disabled={syncingQueue}
                      onClick={() => flushCommunityQueueNow()}
                      className="px-2.5 py-1 rounded-md bg-[#C8A96A] text-[#080B0A] font-semibold"
                    >
                      {syncingQueue ? 'Eşitleniyor...' : `Kuyruğu Eşitle (${communityQueue.length})`}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-[var(--ink-muted)] surface-elevated rounded-xl px-3.5 py-2.5">
                Topluluk kuralları: Saygılı, kaynaklı ve hayra vesile paylaşımlar esastır. Uygunsuz içerikleri “Bildir” bağlantısıyla yönetime iletebilirsiniz.
              </p>
              <div className="divide-y divide-[var(--border-hairline)]">
                {displayList.map((c) => (
                  <div key={c.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                        {c.type === 'hatim_grubu'
                          ? 'Toplu Hatim'
                          : c.type === 'grup_zikri'
                          ? 'Grup Zikri'
                          : 'Dua İsteği'}{' '}
                        · {c.author}
                      </p>
                      <h4 className="text-base font-semibold mt-0.5">{c.title}</h4>
                      <p className="text-xs text-[var(--ink-muted)] mt-1">{c.description}</p>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch('/api/feedback', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              sender: state.settings.displayName,
                              category: 'Topluluk Şikâyeti',
                              message: `Bildirilen içerik (${c.id}): ${c.title}`,
                            }),
                          }).catch(() => {});
                          setCommunityStatusMsg(`“${c.title}” moderasyon incelemesine bildirildi.`);
                        }}
                        className="mt-1.5 text-[11px] text-[var(--ink-muted)] hover:text-red-500"
                      >
                        İçeriği Bildir
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinCommunityItem(c)}
                      className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums ${
                        c.joined ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'bg-[#C8A96A] text-[#080B0A]'
                      }`}
                    >
                      {c.type === 'dua_istegi'
                        ? `Âmin (${c.count})`
                        : c.joined
                        ? `Katıldınız (${c.count}${c.target ? `/${c.target}` : ''})`
                        : `Katıl (${c.count}${c.target ? `/${c.target}` : ''})`}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!duaReqTitle.trim() || !duaReqDesc.trim()) return;
                const parsedTarget = Number(communityTarget);
                const payload = {
                  type: communityFormType,
                  author: state.settings.displayName,
                  title: duaReqTitle.trim(),
                  description: duaReqDesc.trim(),
                  ...(Number.isFinite(parsedTarget) && parsedTarget > 0
                    ? { target: Math.round(parsedTarget) }
                    : {}),
                };
                setCommunityStatusMsg('');
                try {
                  const res = await fetch('/api/public/community', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                  });
                  if (res.ok) {
                    const created = await res.json();
                    setJoinedServerIds((prev) => [...prev, created.id]);
                    setServerCommunityItems((prev) => [{ ...created, joined: true }, ...(prev || [])]);
                    setCommunityStatusMsg('Paylaşımınız sunucu halkasına eklendi.');
                  } else {
                    throw new Error('offline');
                  }
                } catch {
                  const nextQ = enqueueCommunityAction(communityQueue, {
                    id: `queued-${Date.now()}`,
                    kind: 'create',
                    payload,
                    queuedAt: new Date().toISOString(),
                  });
                  setCommunityQueue(nextQ);
                  saveCommunityQueue(nextQ);
                  onAddCommunityRequest({ ...payload, count: 1, joined: true });
                  setCommunityStatusMsg('Çevrimdışı: Paylaşım kuyruğa eklendi, ağ gelince eşitlenecek.');
                }
                setDuaReqTitle('');
                setDuaReqDesc('');
                setCommunityTarget('');
              }}
              className="surface-card rounded-2xl p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-xl font-semibold">Yeni Topluluk Halkası / Dua İsteği</h3>
                <select
                  aria-label="Paylaşım türü"
                  value={communityFormType}
                  onChange={(e) =>
                    setCommunityFormType(e.target.value as 'dua_istegi' | 'hatim_grubu' | 'grup_zikri')
                  }
                  className="rounded-lg px-3 py-1.5 text-xs surface-elevated"
                >
                  <option value="dua_istegi">Dua İsteği</option>
                  <option value="hatim_grubu">Toplu Hatim</option>
                  <option value="grup_zikri">Grup Zikri</option>
                </select>
              </div>
              <input
                type="text"
                value={duaReqTitle}
                onChange={(e) => setDuaReqTitle(e.target.value)}
                placeholder="Başlık (ör. Sınav ve hayırlı rızık duası)"
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              />
              <textarea
                rows={2}
                value={duaReqDesc}
                onChange={(e) => setDuaReqDesc(e.target.value)}
                placeholder="Kısa açıklama veya niyetiniz..."
                className="w-full rounded-lg p-3 text-sm surface-elevated"
              />
              {communityFormType !== 'dua_istegi' && (
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={communityTarget}
                  onChange={(e) => setCommunityTarget(e.target.value)}
                  placeholder="Hedef sayı (ör. Hatim için 30 cüz, Zikir için 1000)"
                  className="w-full rounded-lg px-3.5 py-2 text-xs surface-elevated tabular-nums"
                />
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium"
                >
                  Halkada Paylaş
                </button>
                {communityStatusMsg && (
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{communityStatusMsg}</p>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-2xl font-semibold">Gönüllü Başvurusu</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Kaynak doğrulama, içerik düzenleme veya sesli arşiv hazırlığına gönüllü olarak destek olabilirsiniz. Başvurular Yönetim Paneli&apos;ndeki Gönüllüler sekmesine iletilir (kalıcı çok cihazlı saklama için PostgreSQL şeması hazırdır).
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!volName.trim() || !volEmail.includes('@')) return;
                const payload = {
                  fullName: volName.trim(),
                  email: volEmail.trim(),
                  roleInterest: volRole,
                  note: volNote.trim(),
                };
                onSubmitVolunteer(payload);
                setVolStatusMsg('');
                try {
                  const res = await fetch('/api/public/volunteers', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                  });
                  if (res.ok) {
                    setVolStatusMsg('Başvurunuz sunucuya ve Yönetim Paneli’ne iletildi. Teşekkür ederiz.');
                  } else {
                    setVolStatusMsg('Başvurunuz cihazınıza kaydedildi; sunucu yanıtı alınamadı.');
                  }
                } catch {
                  setVolStatusMsg('Çevrimdışı: Başvurunuz cihazınıza kaydedildi.');
                }
                setVolName('');
                setVolEmail('');
                setVolNote('');
                setVolSubmitted(true);
              }}
              className="space-y-3"
            >
              <input
                type="text"
                value={volName}
                onChange={(e) => setVolName(e.target.value)}
                placeholder="Ad Soyad"
                required
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              />
              <input
                type="email"
                value={volEmail}
                onChange={(e) => setVolEmail(e.target.value)}
                placeholder="E-posta adresi"
                required
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              />
              <select
                value={volRole}
                onChange={(e) => setVolRole(e.target.value)}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              >
                <option value="Kaynak Doğrulama">Kaynak Doğrulama</option>
                <option value="İçerik Editörlüğü">İçerik Editörlüğü</option>
                <option value="Sesli İçerik Hazırlığı">Sesli İçerik Hazırlığı</option>
                <option value="Moderasyon">Topluluk Moderasyonu</option>
              </select>
              <textarea
                rows={3}
                value={volNote}
                onChange={(e) => setVolNote(e.target.value)}
                placeholder="Katkı sunmak istediğiniz alanlar..."
                className="w-full rounded-lg p-3 text-sm surface-elevated"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-sm font-semibold"
              >
                Başvuruyu Gönder
              </button>
              {volSubmitted && (
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                  {volStatusMsg || 'Gönüllü başvurunuz kaydedildi. Teşekkür ederiz.'}
                </p>
              )}
            </form>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
}
