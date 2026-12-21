import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpenText,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Mic,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Share2,
  Square,
  StickyNote,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { AppStateData, AyahNote, BookmarkItem, HatimState, QuranAyah } from '../types/app';
import { RECITERS, SURAHS, TRANSLATION_EDITIONS, VERIFIED_OFFLINE_SURAHS } from '../data/quranCatalog';
import {
  fetchSurahWithTranslation,
  getAyahAudioMirrors,
  getSurahAudioMirrors,
  searchQuranVerses,
  verifySurahTextSync,
  type QuranSearchHit,
} from '../utils/quranApi';
import { calculateHatimProgress, computeHatimChecksum } from '../utils/worshipMath';
import { QURAN_TOPICS, REVELATION_RANK_BY_SURAH } from '../data/islamicGlossary';
import { normalizeArabicSearch, validateArabicIntegrity } from '../utils/arabicText';
import type { ShareCardPayload } from './ui/Shared';

interface KuranViewProps {
  state: AppStateData;
  initialSurahNumber: number;
  onUpdateSettings: (patch: Partial<AppStateData['settings']>) => void;
  onCacheSurah: (key: string, ayahs: QuranAyah[]) => void;
  onClearCachedSurahs: () => void;
  onToggleBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => void;
  onSaveNote: (note: Omit<AyahNote, 'id' | 'updatedAt'>) => void;
  onDeleteNote: (id: string) => void;
  onUpdateHatim: (hatim: HatimState) => void;
  onRecordHistory: (surahNumber: number, surahName: string, ayahNumber: number) => void;
  onToggleMemorized: (surahNumber: number) => void;
  onAddReviewAyah: (label: string) => void;
  onRemoveReviewAyah: (label: string) => void;
  onOpenShareCard: (payload: ShareCardPayload) => void;
}

interface MissingWordQuestion {
  id: string;
  surahLabel: string;
  promptArabic: string;
  hint: string;
  correct: string;
  options: string[];
  meaningNote: string;
}

const MISSING_WORD_QUESTIONS: MissingWordQuestion[] = [
  {
    id: 'mw-1',
    surahLabel: 'İnşirâh Sûresi, 5. Ayet',
    promptArabic: 'فَإِنَّ مَعَ ٱلْعُسْرِ ______',
    hint: '"Kolaylık" anlamındaki kelime',
    correct: 'يُسْرًا (yüsrâ)',
    options: ['يُسْرًا (yüsrâ)', 'صَبْرًا (sabrâ)', 'نُورًا (nûrâ)', 'خَيْرًا (hayrâ)'],
    meaningNote: 'Şüphesiz güçlükle beraber bir kolaylık (yüsrâ) vardır.',
  },
  {
    id: 'mw-2',
    surahLabel: 'Kadir Sûresi, 3. Ayet',
    promptArabic: 'لَيْلَةُ ٱلْقَدْرِ خَيْرٌ مِّنْ أَلْفِ ______',
    hint: '"Ay" anlamındaki kelime',
    correct: 'شَهْرٍ (şehr)',
    options: ['شَهْرٍ (şehr)', 'يَوْمٍ (yevm)', 'عَامٍ (âm)', 'نَجْمٍ (necm)'],
    meaningNote: 'Kadir gecesi bin aydan (elfi şehr) daha hayırlıdır.',
  },
  {
    id: 'mw-3',
    surahLabel: 'Asr Sûresi, 2. Ayet',
    promptArabic: 'إِنَّ ٱلْإِنسَـٰنَ لَفِى ______',
    hint: '"Ziyan / kayıp" anlamındaki kelime',
    correct: 'خُسْرٍ (husr)',
    options: ['خُسْرٍ (husr)', 'خَيْرٍ (hayr)', 'نَصْرٍ (nasr)', 'عَصْرٍ (asr)'],
    meaningNote: 'İnsan gerçekten ziyan (husr) içindedir.',
  },
  {
    id: 'mw-4',
    surahLabel: 'Kevser Sûresi, 1. Ayet',
    promptArabic: 'إِنَّآ أَعْطَيْنَـٰكَ ______',
    hint: 'Sûreye adını veren kelime',
    correct: 'ٱلْكَوْثَرَ (el-Kevser)',
    options: ['ٱلْكَوْثَرَ (el-Kevser)', 'ٱلْقَمَرَ (el-Kamer)', 'ٱلْقَدَرَ (el-Kader)', 'ٱلصَّبْرَ (es-Sabr)'],
    meaningNote: 'Şüphesiz biz sana Kevser’i verdik.',
  },
  {
    id: 'mw-5',
    surahLabel: 'İhlâs Sûresi, 2. Ayet',
    promptArabic: 'ٱللَّهُ ______',
    hint: 'Her şeyin O’na muhtaç olduğunu ifade eden isim',
    correct: 'ٱلصَّمَدُ (es-Samed)',
    options: ['ٱلصَّمَدُ (es-Samed)', 'ٱلْأَحَدُ (el-Ehad)', 'ٱلْمَلِكُ (el-Melik)', 'ٱلرَّحِيمُ (er-Rahîm)'],
    meaningNote: 'Allah Samed’dir (her şey O’na muhtaçtır).',
  },
  {
    id: 'mw-6',
    surahLabel: 'Fâtiha Sûresi, 5. Ayet',
    promptArabic: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ ______',
    hint: '"Yardım dileriz" anlamındaki fiil',
    correct: 'نَسْتَعِينُ (nesta’în)',
    options: ['نَسْتَعِينُ (nesta’în)', 'نُسَبِّحُ (nüsebbih)', 'نَهْتَدِى (nehtedî)', 'نَسْجُدُ (nescüd)'],
    meaningNote: 'Yalnız sana ibadet ederiz ve yalnız senden yardım dileriz.',
  },
];

const ORDERING_SURAH_CHOICES = [
  { number: 112, label: 'İhlâs (4 ayet)' },
  { number: 103, label: 'Asr (3 ayet)' },
  { number: 108, label: 'Kevser (3 ayet)' },
  { number: 97, label: 'Kadir (5 ayet)' },
  { number: 113, label: 'Felak (5 ayet)' },
];

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  // Ensure it's not identical to original order when length >= 2
  if (copy.length >= 2 && copy.every((item, idx) => item === arr[idx])) {
    [copy[0], copy[1]] = [copy[1], copy[0]];
  }
  return copy;
}

type KuranSubTab = 'oku' | 'sureler' | 'hatim' | 'ezber' | 'notlar';

export function KuranView({
  state,
  initialSurahNumber,
  onUpdateSettings,
  onCacheSurah,
  onClearCachedSurahs,
  onToggleBookmark,
  onSaveNote,
  onDeleteNote,
  onUpdateHatim,
  onRecordHistory,
  onToggleMemorized,
  onAddReviewAyah,
  onRemoveReviewAyah,
  onOpenShareCard,
}: KuranViewProps) {
  const [subTab, setSubTab] = useState<KuranSubTab>('oku');
  const [selectedSurah, setSelectedSurah] = useState<number>(initialSurahNumber || 1);
  const [ayahs, setAyahs] = useState<QuranAyah[]>(VERIFIED_OFFLINE_SURAHS[initialSurahNumber] || VERIFIED_OFFLINE_SURAHS[1]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sourceLabel, setSourceLabel] = useState('Çevrimdışı Doğrulanmış Çekirdek Arşiv');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'Tümü' | 'Mekki' | 'Medeni' | 'Çevrimdışı'>('Tümü');
  const [selectedJuzFilter, setSelectedJuzFilter] = useState<'all' | number>('all');
  const [surahSortMode, setSurahSortMode] = useState<'mushaf' | 'nuzul'>('mushaf');
  const [verseSearch, setVerseSearch] = useState('');
  const [readingComfort, setReadingComfort] = useState(false);
  const [viewMode, setViewMode] = useState<'ayah' | 'page'>('ayah');
  const [autoScroll, setAutoScroll] = useState(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<1 | 2 | 3>(1);
  const [showSurahInfo, setShowSurahInfo] = useState(false);
  const [activeNoteAyah, setActiveNoteAyah] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteDraft, setEditingNoteDraft] = useState('');

  // Cross-Quran search
  const [quranSearchInput, setQuranSearchInput] = useState('');
  const [quranSearchLoading, setQuranSearchLoading] = useState(false);
  const [quranSearchHits, setQuranSearchHits] = useState<QuranSearchHit[] | null>(null);
  const [quranSearchSource, setQuranSearchSource] = useState('');

  // AI-assisted ayah explanation drawer
  const [tafsirAyahNum, setTafsirAyahNum] = useState<number | null>(null);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [tafsirCache, setTafsirCache] = useState<Record<string, { answer: string; citations?: { title: string; reference: string }[] }>>({});
  const [tafsirError, setTafsirError] = useState('');

  // Audio player state + multi-mirror fallback
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioMirrorsRef = useRef<string[]>([]);
  const audioMirrorIndexRef = useRef<number>(0);
  const [mirrorStatus, setMirrorStatus] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playingAyahNum, setPlayingAyahNum] = useState<number | null>(null);
  const [repeatTarget, setRepeatTarget] = useState(1);
  const [repeatCounter, setRepeatCounter] = useState(0);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);

  // Voice recording for Memorization
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState('');

  // Memorization Quiz (multi-question missing word)
  const [ezberQIndex, setEzberQIndex] = useState(0);
  const [ezberChoice, setEzberChoice] = useState<string | null>(null);
  const [ezberScore, setEzberScore] = useState({ correct: 0, answered: 0 });

  // Memorization Verse Ordering Test
  const [orderSurahNum, setOrderSurahNum] = useState<number>(112);
  const [orderSeed, setOrderSeed] = useState(17);
  const [orderPicked, setOrderPicked] = useState<number[]>([]);
  const [readingSeconds, setReadingSeconds] = useState(0);

  useEffect(() => {
    if (subTab !== 'oku') return;
    const interval = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        setReadingSeconds((s) => s + 1);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [subTab]);

  useEffect(() => {
    if (initialSurahNumber && initialSurahNumber !== selectedSurah) {
      setSelectedSurah(initialSurahNumber);
      setSubTab('oku');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSurahNumber]);

  useEffect(() => {
    if (!autoScroll || subTab !== 'oku') return;
    const stepPx = autoScrollSpeed === 1 ? 0.65 : autoScrollSpeed === 2 ? 1.3 : 2.3;
    let rafId = 0;
    let accum = 0;
    const tick = () => {
      accum += stepPx;
      if (accum >= 1) {
        const dy = Math.floor(accum);
        accum -= dy;
        window.scrollBy(0, dy);
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        setAutoScroll(false);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoScroll, autoScrollSpeed, subTab]);

  const currentSurah = useMemo(
    () => SURAHS.find((s) => s.number === selectedSurah) || SURAHS[0],
    [selectedSurah]
  );

  useEffect(() => {
    let active = true;
    const cacheKey = `${selectedSurah}_${state.settings.translationEdition}`;
    const cached = state.cachedSurahs[cacheKey];

    async function load() {
      setErrorMsg('');
      if (cached && cached.length > 0) {
        setAyahs(cached);
        setSourceLabel(`Önbelleğe Alındı · ${state.settings.translationEdition}`);
        return;
      }

      if (VERIFIED_OFFLINE_SURAHS[selectedSurah]) {
        setAyahs(VERIFIED_OFFLINE_SURAHS[selectedSurah]);
      }

      setLoading(true);
      try {
        const res = await fetchSurahWithTranslation(selectedSurah, state.settings.translationEdition);
        if (!active) return;
        setAyahs(res.ayahs);
        setSourceLabel(res.sourceLabel);
        if (!res.isOfflineFallback) {
          onCacheSurah(cacheKey, res.ayahs);
        }
      } catch (err: unknown) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Sûre yüklenemedi.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    onRecordHistory(selectedSurah, currentSurah.nameTurkish, 1);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSurah, state.settings.translationEdition]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (sleepMinutes <= 0) return;
    const timer = window.setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setSleepMinutes(0);
    }, sleepMinutes * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [sleepMinutes]);

  const filteredSurahs = useMemo(() => {
    const list = SURAHS.filter((s) => {
      if (filterType === 'Mekki' && s.revelationType !== 'Mekki') return false;
      if (filterType === 'Medeni' && s.revelationType !== 'Medeni') return false;
      if (filterType === 'Çevrimdışı' && !VERIFIED_OFFLINE_SURAHS[s.number]) return false;
      if (selectedJuzFilter !== 'all' && s.juzStart !== selectedJuzFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        s.nameTurkish.toLowerCase().includes(q) ||
        s.meaningTurkish.toLowerCase().includes(q) ||
        String(s.number).includes(q) ||
        s.nameArabic.includes(q)
      );
    });
    if (surahSortMode === 'nuzul') {
      return [...list].sort(
        (a, b) => (REVELATION_RANK_BY_SURAH[a.number] || 999) - (REVELATION_RANK_BY_SURAH[b.number] || 999)
      );
    }
    return list;
  }, [searchQuery, filterType, selectedJuzFilter, surahSortMode]);

  const visibleAyahs = useMemo(() => {
    const raw = verseSearch.trim();
    if (!raw) return ayahs;
    const q = raw.toLowerCase();
    const qAr = normalizeArabicSearch(raw);
    return ayahs.filter(
      (a) =>
        a.translation.toLowerCase().includes(q) ||
        (a.transliteration || '').toLowerCase().includes(q) ||
        String(a.numberInSurah) === q ||
        (qAr.length > 0 && normalizeArabicSearch(a.arabic).includes(qAr))
    );
  }, [ayahs, verseSearch]);

  const arabicIntegrity = useMemo(() => validateArabicIntegrity(ayahs), [ayahs]);
  const textAudioSync = useMemo(
    () => verifySurahTextSync(ayahs, currentSurah.ayahCount),
    [ayahs, currentSurah.ayahCount]
  );

  const arabicFontStyle =
    state.settings.arabicFontFamily === 'naskh'
      ? '"Noto Naskh Arabic", "Amiri Quran", serif'
      : state.settings.arabicFontFamily === 'system'
      ? 'serif'
      : '"Amiri Quran", "Noto Naskh Arabic", serif';

  const groupedByPage = useMemo(() => {
    const map = new Map<number, QuranAyah[]>();
    for (const a of visibleAyahs) {
      const p = a.page || 0;
      const list = map.get(p) || [];
      list.push(a);
      map.set(p, list);
    }
    return Array.from(map.entries()).map(([page, list]) => ({ page, ayahs: list }));
  }, [visibleAyahs]);

  const currentCacheKey = `${selectedSurah}_${state.settings.translationEdition}`;
  const isCurrentSurahCached = Boolean(state.cachedSurahs[currentCacheKey]?.length);
  const cachedSurahCount = Object.keys(state.cachedSurahs).length;

  const handleGlobalQuranSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quranSearchInput.trim().length < 2) return;
    setQuranSearchLoading(true);
    try {
      const res = await searchQuranVerses(quranSearchInput, state.settings.translationEdition);
      setQuranSearchHits(res.hits);
      setQuranSearchSource(res.sourceLabel);
    } finally {
      setQuranSearchLoading(false);
    }
  };

  const handleRequestTafsir = async (ayah: QuranAyah) => {
    const key = `${selectedSurah}:${ayah.numberInSurah}`;
    if (tafsirAyahNum === ayah.numberInSurah) {
      setTafsirAyahNum(null);
      return;
    }
    setTafsirAyahNum(ayah.numberInSurah);
    setTafsirError('');
    if (tafsirCache[key]) return;

    setTafsirLoading(true);
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: `${currentSurah.nameTurkish} Sûresi ${ayah.numberInSurah}. ayetin ("${ayah.translation}") ana mesajını, tefsir kaynaklarına sadık kalarak kısa ve berrak biçimde özetle. Yeni ayet veya hadis uydurma.`,
          context: `Ayet Açıklaması / Tefsir Özeti`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTafsirError(data?.error || 'Açıklama servisine şu an ulaşılamıyor.');
        return;
      }
      setTafsirCache((prev) => ({
        ...prev,
        [key]: { answer: data.answer, citations: data.citations },
      }));
    } catch {
      setTafsirError('Açıklama isteği gönderilemedi. Bağlantınızı veya sunucu anahtarını kontrol edin.');
    } finally {
      setTafsirLoading(false);
    }
  };

  const activeOrderAyahs = VERIFIED_OFFLINE_SURAHS[orderSurahNum] || VERIFIED_OFFLINE_SURAHS[112];
  const shuffledOrderAyahs = useMemo(
    () => deterministicShuffle(activeOrderAyahs, orderSeed + orderSurahNum),
    [activeOrderAyahs, orderSeed, orderSurahNum]
  );
  const orderCompleted = orderPicked.length === activeOrderAyahs.length;
  const orderAllCorrect =
    orderCompleted && orderPicked.every((num, idx) => num === activeOrderAyahs[idx].numberInSurah);

  const playWithMirrors = (mirrors: string[], failMsg: string) => {
    if (!audioRef.current || mirrors.length === 0) return;
    audioMirrorsRef.current = mirrors;
    audioMirrorIndexRef.current = 0;
    setMirrorStatus('');
    setErrorMsg('');
    audioRef.current.src = mirrors[0];
    audioRef.current.playbackRate = playbackRate;
    audioRef.current
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        if (audioMirrorIndexRef.current + 1 < audioMirrorsRef.current.length) {
          handleAudioError();
        } else {
          setErrorMsg(failMsg);
        }
      });
  };

  const handleAudioError = () => {
    const nextIdx = audioMirrorIndexRef.current + 1;
    if (!audioRef.current || nextIdx >= audioMirrorsRef.current.length) {
      setIsPlaying(false);
      setErrorMsg('Tüm ses sunucu aynalarında akış başlatılamadı. Çevrimdışı olabilirsiniz.');
      return;
    }
    audioMirrorIndexRef.current = nextIdx;
    const backupUrl = audioMirrorsRef.current[nextIdx];
    setMirrorStatus(`Ana ses sunucusu yanıt vermedi; yedek ayna (#${nextIdx + 1}) devrede.`);
    audioRef.current.src = backupUrl;
    audioRef.current.playbackRate = playbackRate;
    audioRef.current.play().then(() => setIsPlaying(true)).catch(() => handleAudioError());
  };

  const playSurahAudio = () => {
    if (!audioRef.current) return;
    if (isPlaying && playingAyahNum === null) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }
    setPlayingAyahNum(null);
    setRepeatCounter(0);
    const mirrors = getSurahAudioMirrors(state.settings.reciterId, selectedSurah);
    playWithMirrors(mirrors, 'Ses akışı başlatılamadı. İnternet bağlantınızı kontrol edin.');
  };

  const playSingleAyah = (ayah: QuranAyah) => {
    if (!audioRef.current) return;
    setPlayingAyahNum(ayah.numberInSurah);
    setRepeatCounter(0);
    const mirrors = getAyahAudioMirrors(
      state.settings.reciterId,
      ayah.globalNumber,
      selectedSurah,
      ayah.numberInSurah
    );
    playWithMirrors(mirrors, 'Ayet sesi oynatılamadı.');
  };

  const handleAudioEnded = () => {
    if (playingAyahNum !== null && repeatCounter + 1 < repeatTarget && audioRef.current) {
      setRepeatCounter((c) => c + 1);
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setIsPlaying(false));
      return;
    }
    setIsPlaying(false);
  };

  const startRecording = async () => {
    setRecordingError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsRecording(true);
    } catch {
      setRecordingError('Mikrofon izni verilmedi veya cihaz desteklemiyor.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const hatimProgress = calculateHatimProgress(state.hatim);
  const hatimChecksum = useMemo(() => computeHatimChecksum(state.hatim), [state.hatim]);
  const toggleJuz = (juzNum: number) => {
    const exists = state.hatim.completedJuz.includes(juzNum);
    const nextJuz = exists
      ? state.hatim.completedJuz.filter((j) => j !== juzNum)
      : [...state.hatim.completedJuz, juzNum].sort((a, b) => a - b);
    onUpdateHatim({
      ...state.hatim,
      completedJuz: nextJuz,
      completedPages: Math.min(state.hatim.totalPages, Math.max(state.hatim.completedPages, nextJuz.length * 20)),
    });
  };

  const isBookmarked = (surahNum: number, ayahNum: number) =>
    state.bookmarks.some((b) => b.refKey === `ayah:${surahNum}:${ayahNum}`);

  return (
    <div className="space-y-5 animate-view-enter">
      <audio ref={audioRef} onEnded={handleAudioEnded} onError={handleAudioError} className="hidden" />

      {/* Header & Sub Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
            Kur’an-ı Kerim · 114 Sûre · 30 Cüz
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">Dijital Mushaf ve Hatim</h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
          {(
            [
              ['oku', 'Okuma'],
              ['sureler', '114 Sûre'],
              ['hatim', 'Hatim'],
              ['ezber', 'Ezber'],
              ['notlar', 'Notlar'],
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

      {/* SubTab: OKU */}
      {subTab === 'oku' && (
        <div className="space-y-4">
          {/* Audio & Controls Bar */}
          <div className="surface-card rounded-2xl p-4 md:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSurah((s) => Math.max(1, s - 1))}
                  disabled={selectedSurah === 1}
                  aria-label="Önceki sûre"
                  className="p-2.5 rounded-lg surface-elevated disabled:opacity-35"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="px-2">
                  <p className="text-sm font-semibold">
                    {currentSurah.number}. {currentSurah.nameTurkish} ({currentSurah.meaningTurkish})
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {currentSurah.revelationType} · {currentSurah.ayahCount} ayet · Cüz {currentSurah.juzStart}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSurah((s) => Math.min(114, s + 1))}
                  disabled={selectedSurah === 114}
                  aria-label="Sonraki sûre"
                  className="p-2.5 rounded-lg surface-elevated disabled:opacity-35"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={playSurahAudio}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold hover:bg-[#D8BC83] transition-colors whitespace-nowrap shrink-0"
                >
                  {isPlaying && playingAyahNum === null ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Duraklat
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Sûreyi Dinle
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onCacheSurah(currentCacheKey, ayahs)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${
                    isCurrentSurahCached
                      ? 'bg-[#0F4C3A]/15 text-[#0F4C3A] dark:text-[#C8A96A] border-[#C8A96A]/40'
                      : 'surface-elevated'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  {isCurrentSurahCached ? 'Çevrimdışı Kayıtlı' : 'Çevrimdışı Kaydet'}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === 'ayah' ? 'page' : 'ayah'))}
                  className="px-3 py-2 rounded-lg text-xs font-medium border surface-elevated whitespace-nowrap shrink-0"
                >
                  {viewMode === 'ayah' ? 'Sayfa Görünümü' : 'Ayet Listesi'}
                </button>
                <button
                  type="button"
                  onClick={() => setReadingComfort((v) => !v)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${
                    readingComfort
                      ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/40'
                      : 'surface-elevated'
                  }`}
                >
                  {readingComfort ? 'Normal Görünüm' : 'Gece Okuma'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
              <select
                aria-label="Meal seçimi"
                value={state.settings.translationEdition}
                onChange={(e) =>
                  onUpdateSettings({
                    translationEdition: e.target.value as AppStateData['settings']['translationEdition'],
                  })
                }
                className="rounded-lg px-3 py-2 text-xs surface-elevated"
              >
                {TRANSLATION_EDITIONS.map((ed) => (
                  <option key={ed.id} value={ed.id}>
                    {ed.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Kâri seçimi"
                value={state.settings.reciterId}
                onChange={(e) => onUpdateSettings({ reciterId: e.target.value })}
                className="rounded-lg px-3 py-2 text-xs surface-elevated"
              >
                {RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 text-xs surface-elevated rounded-lg px-3 py-1.5">
                <span className="text-[var(--ink-muted)] shrink-0">Hız:</span>
                <select
                  aria-label="Ses hızı"
                  value={playbackRate}
                  onChange={(e) => setPlaybackRate(Number(e.target.value))}
                  className="bg-transparent flex-1 focus:outline-none"
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1.0x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
                <span className="text-[var(--ink-muted)] shrink-0">Tekrar:</span>
                <select
                  aria-label="Ayet tekrar sayısı"
                  value={repeatTarget}
                  onChange={(e) => setRepeatTarget(Number(e.target.value))}
                  className="bg-transparent focus:outline-none"
                >
                  <option value={1}>1x</option>
                  <option value={3}>3x</option>
                  <option value={5}>5x</option>
                  <option value={10}>10x</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs surface-elevated rounded-lg px-3 py-1.5">
                <span className="text-[var(--ink-muted)] shrink-0">Uyku:</span>
                <select
                  aria-label="Uyku zamanlayıcısı"
                  value={sleepMinutes}
                  onChange={(e) => setSleepMinutes(Number(e.target.value))}
                  className="bg-transparent flex-1 focus:outline-none"
                >
                  <option value={0}>Kapalı</option>
                  <option value={15}>15 dk</option>
                  <option value={30}>30 dk</option>
                  <option value={60}>60 dk</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ showTransliteration: !state.settings.showTransliteration })
                  }
                  className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                    state.settings.showTransliteration ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Okunuş
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
              <div className="flex flex-wrap items-center gap-2">
                <span>Kaynak: {sourceLabel}</span>
                {ayahs.length > 0 && (
                  <span
                    className={`tabular-nums ${
                      arabicIntegrity.valid && textAudioSync.synced
                        ? 'text-[#8C6A2B] dark:text-[#C8A96A]'
                        : 'text-amber-500'
                    }`}
                  >
                    ·{' '}
                    {arabicIntegrity.valid
                      ? `Metin & Ses Eşleme ✓ (${arabicIntegrity.diacriticRatio}% harekeli, ${arabicIntegrity.totalArabicWords} kelime)`
                      : `${arabicIntegrity.issues.length} metin uyarısı`}
                    {!textAudioSync.synced && textAudioSync.issue ? ` · ${textAudioSync.issue}` : ''}
                  </span>
                )}
                {mirrorStatus && (
                  <span className="text-[#8C6A2B] dark:text-[#C8A96A]">· {mirrorStatus}</span>
                )}
                <span className="tabular-nums text-[var(--ink-muted)]">
                  · Okuma Süresi: {String(Math.floor(readingSeconds / 60)).padStart(2, '0')}:
                  {String(readingSeconds % 60).padStart(2, '0')}
                  {readingSeconds >= 10 ? ' (Doğrulandı ✓)' : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Arapça yazı tipi"
                  value={state.settings.arabicFontFamily || 'amiri'}
                  onChange={(e) =>
                    onUpdateSettings({
                      arabicFontFamily: e.target.value as 'amiri' | 'naskh' | 'system',
                    })
                  }
                  className="rounded-lg px-2 py-1 surface-elevated text-xs"
                >
                  <option value="amiri">Amiri Quran</option>
                  <option value="naskh">Noto Naskh</option>
                  <option value="system">Klasik Serif</option>
                </select>
                <label className="inline-flex items-center gap-1.5 tabular-nums">
                  Yakınlaştırma (%{Math.round((state.settings.arabicFontSize / 28) * 100)}):
                  <input
                    type="range"
                    min={22}
                    max={42}
                    value={state.settings.arabicFontSize}
                    onChange={(e) => onUpdateSettings({ arabicFontSize: Number(e.target.value) })}
                    className="w-20 accent-[#C8A96A]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  Satır:
                  <input
                    type="range"
                    min={1.7}
                    max={2.9}
                    step={0.1}
                    value={state.settings.arabicLineHeight || 2.15}
                    onChange={(e) => onUpdateSettings({ arabicLineHeight: Number(e.target.value) })}
                    className="w-16 accent-[#C8A96A]"
                  />
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={verseSearch}
                    onChange={(e) => setVerseSearch(e.target.value)}
                    placeholder="Türkçe veya Arapça ara"
                    className="pl-8 pr-3 py-1.5 rounded-lg surface-elevated text-xs w-40 sm:w-48"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoScroll((v) => !v)}
                  aria-pressed={autoScroll}
                  className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                    autoScroll
                      ? 'bg-[#C8A96A] text-[#080B0A] border-[#C8A96A]'
                      : 'surface-elevated text-[var(--ink-muted)]'
                  }`}
                >
                  {autoScroll ? 'Otomatik Kaydırmayı Durdur' : 'Otomatik Kaydır'}
                </button>
                <div className="inline-flex rounded-lg p-0.5 surface-elevated">
                  {([
                    [1, 'Yavaş'],
                    [2, 'Orta'],
                    [3, 'Hızlı'],
                  ] as const).map(([spd, lbl]) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setAutoScrollSpeed(spd)}
                      className={`px-2 py-1 rounded-md text-[11px] ${
                        autoScrollSpeed === spd ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSurahInfo((v) => !v)}
                aria-expanded={showSurahInfo}
                className="px-3 py-1.5 rounded-lg surface-elevated text-[#8C6A2B] dark:text-[#C8A96A] font-medium hover:border-[#C8A96A]/40"
              >
                {showSurahInfo ? 'Sûre Bilgisini Gizle' : 'Sûre Künyesi ve İstatistik'}
              </button>
            </div>

            {showSurahInfo && (
              <div className="rounded-xl p-4 surface-elevated grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <p className="text-[var(--ink-muted)]">Mushaf / Nüzul Sırası</p>
                  <p className="font-semibold tabular-nums mt-0.5">
                    {currentSurah.number}. sûre · {REVELATION_RANK_BY_SURAH[currentSurah.number] || '—'}. sırada indi
                  </p>
                </div>
                <div>
                  <p className="text-[var(--ink-muted)]">İniş Dönemi</p>
                  <p className="font-semibold mt-0.5">{currentSurah.revelationType}</p>
                </div>
                <div>
                  <p className="text-[var(--ink-muted)]">Ayet / Cüz / Kelime</p>
                  <p className="font-semibold tabular-nums mt-0.5">
                    {currentSurah.ayahCount} ayet · {currentSurah.juzStart}. cüz · {arabicIntegrity.totalArabicWords} kelime
                  </p>
                </div>
                <div>
                  <p className="text-[var(--ink-muted)]">Anlamı ve Arapça Adı</p>
                  <p className="font-semibold mt-0.5">
                    {currentSurah.meaningTurkish} · <span className="font-arabic text-base">{currentSurah.nameArabic}</span>
                  </p>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl p-4 bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Reading Canvas */}
          <div
            className={`rounded-2xl p-5 md:p-8 border transition-colors ${
              readingComfort
                ? 'bg-[#060908] text-[#E9DFC9] border-[#C8A96A]/20'
                : 'surface-card'
            }`}
          >
            {selectedSurah !== 1 && selectedSurah !== 9 && (
              <p className="font-arabic text-center text-2xl md:text-3xl text-[#8C6A2B] dark:text-[#C8A96A] pb-6 mb-6 border-b border-[var(--border-hairline)]">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
              </p>
            )}

            {loading ? (
              <div className="space-y-4 py-6">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-24 rounded-xl bg-black/5 dark:bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : visibleAyahs.length === 0 ? (
              <p className="text-center text-sm text-[var(--ink-muted)] py-10">
                Aramanızla eşleşen ayet bulunamadı.
              </p>
            ) : viewMode === 'page' ? (
              <div className="space-y-8">
                {groupedByPage.map((group) => (
                  <section key={group.page} className="space-y-5">
                    <div className="flex items-center justify-between border-b border-[#C8A96A]/35 pb-2 text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                      <span>{group.page > 0 ? `Mushaf Sayfa ${group.page}` : currentSurah.nameTurkish}</span>
                      <span>Cüz {group.ayahs[0]?.juz || currentSurah.juzStart}</span>
                    </div>
                    <p
                      dir="rtl"
                      className="font-arabic text-justify"
                      style={{
                        fontFamily: arabicFontStyle,
                        fontSize: `${state.settings.arabicFontSize}px`,
                        lineHeight: state.settings.arabicLineHeight || 2.15,
                      }}
                    >
                      {group.ayahs.map((ayah) => (
                        <span key={ayah.numberInSurah}>
                          {ayah.arabic}{' '}
                          <button
                            type="button"
                            dir="ltr"
                            onClick={() => playSingleAyah(ayah)}
                            aria-label={`${ayah.numberInSurah}. ayeti dinle`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-[#C8A96A]/55 text-[#8C6A2B] dark:text-[#C8A96A] text-xs font-sans tabular-nums align-middle mx-1 hover:bg-[#C8A96A]/20"
                          >
                            {ayah.numberInSurah}
                          </button>{' '}
                        </span>
                      ))}
                    </p>
                    <div className="space-y-2 pt-3 border-t border-[var(--border-hairline)]">
                      {group.ayahs.map((ayah) => (
                        <p
                          key={`tr-${ayah.numberInSurah}`}
                          className="leading-relaxed text-[var(--ink-primary)]/90"
                          style={{ fontSize: `${Math.max(13, state.settings.translationFontSize - 1)}px` }}
                        >
                          <strong className="text-[#8C6A2B] dark:text-[#C8A96A] font-medium tabular-nums mr-1.5">
                            {ayah.numberInSurah}.
                          </strong>
                          {ayah.translation}
                        </p>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {visibleAyahs.map((ayah) => {
                  const saved = isBookmarked(selectedSurah, ayah.numberInSurah);
                  const existingNote = state.notes.find(
                    (n) => n.surahNumber === selectedSurah && n.ayahNumber === ayah.numberInSurah
                  );
                  const tafsirKey = `${selectedSurah}:${ayah.numberInSurah}`;
                  const tafsirData = tafsirCache[tafsirKey];
                  return (
                    <article key={ayah.numberInSurah} className="py-6 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <span className="text-xs font-medium text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                          {currentSurah.number}:{ayah.numberInSurah}
                          {ayah.page ? ` · Sayfa ${ayah.page}` : ''}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => playSingleAyah(ayah)}
                            aria-label={`${ayah.numberInSurah}. ayeti dinle`}
                            className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <Volume2 className="w-4 h-4 text-[var(--ink-muted)]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestTafsir(ayah)}
                            aria-label={`${ayah.numberInSurah}. ayet açıklaması`}
                            title="Tefsir / Açıklama Özeti"
                            className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <BookOpenText
                              className={`w-4 h-4 ${
                                tafsirAyahNum === ayah.numberInSurah ? 'text-[#C8A96A]' : 'text-[var(--ink-muted)]'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onToggleBookmark({
                                type: 'ayah',
                                refKey: `ayah:${selectedSurah}:${ayah.numberInSurah}`,
                                title: `${currentSurah.nameTurkish} ${ayah.numberInSurah}`,
                                subtitle: ayah.translation,
                                arabic: ayah.arabic,
                                source: sourceLabel,
                              })
                            }
                            aria-label={`${ayah.numberInSurah}. ayeti favorile`}
                            className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <Bookmark
                              className={`w-4 h-4 ${
                                saved
                                  ? 'fill-[#C8A96A] text-[#C8A96A]'
                                  : 'text-[var(--ink-muted)]'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNoteAyah(
                                activeNoteAyah === ayah.numberInSurah ? null : ayah.numberInSurah
                              );
                              setNoteDraft(existingNote?.text || '');
                            }}
                            aria-label={`${ayah.numberInSurah}. ayete not ekle`}
                            className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <StickyNote
                              className={`w-4 h-4 ${
                                existingNote ? 'text-[#C8A96A]' : 'text-[var(--ink-muted)]'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenShareCard({
                                kindLabel: "Kur'an-ı Kerim Ayeti",
                                arabic: ayah.arabic,
                                text: ayah.translation,
                                source: `${currentSurah.nameTurkish} Sûresi, ${ayah.numberInSurah}`,
                              })
                            }
                            aria-label={`${ayah.numberInSurah}. ayeti görsel kart olarak paylaş`}
                            className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <Share2 className="w-4 h-4 text-[var(--ink-muted)]" />
                          </button>
                        </div>
                      </div>

                      <p
                        className="font-arabic text-right mb-4"
                        style={{
                          fontFamily: arabicFontStyle,
                          fontSize: `${state.settings.arabicFontSize}px`,
                          lineHeight: state.settings.arabicLineHeight || 2.15,
                        }}
                      >
                        {ayah.arabic}{' '}
                        <span
                          dir="ltr"
                          className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-[#C8A96A]/50 text-[#8C6A2B] dark:text-[#C8A96A] text-xs font-sans tabular-nums align-middle mr-1"
                        >
                          {ayah.numberInSurah}
                        </span>
                      </p>

                      {state.settings.showTransliteration && ayah.transliteration && (
                        <p className="text-xs italic text-[var(--ink-muted)] mb-2">
                          {ayah.transliteration}
                        </p>
                      )}

                      <p
                        className="leading-relaxed"
                        style={{ fontSize: `${state.settings.translationFontSize}px` }}
                      >
                        {ayah.translation}
                      </p>

                      {tafsirAyahNum === ayah.numberInSurah && (
                        <div className="mt-4 rounded-xl p-4 surface-elevated border border-[#C8A96A]/30 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">
                              Ayet Açıklaması (Yapay Zekâ Destekli Özet)
                            </p>
                            <button
                              type="button"
                              onClick={() => setTafsirAyahNum(null)}
                              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                            >
                              Kapat
                            </button>
                          </div>
                          {tafsirLoading && !tafsirData ? (
                            <p className="text-xs text-[var(--ink-muted)]">Açıklama hazırlanıyor...</p>
                          ) : tafsirError ? (
                            <p className="text-xs text-red-500">{tafsirError}</p>
                          ) : tafsirData ? (
                            <>
                              <p className="text-sm leading-relaxed">{tafsirData.answer}</p>
                              {tafsirData.citations && tafsirData.citations.length > 0 && (
                                <p className="text-[11px] text-[var(--ink-muted)]">
                                  Kaynaklar: {tafsirData.citations.map((c) => `${c.title} (${c.reference})`).join(' · ')}
                                </p>
                              )}
                            </>
                          ) : null}
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            Not: Bu özet klasik tefsir külliyatının yerini tutmaz; ayrıntılı tefsir için Diyanet Kur’an Yolu veya Elmalılı tefsirine başvurunuz.
                          </p>
                        </div>
                      )}

                      {existingNote && activeNoteAyah !== ayah.numberInSurah && (
                        <p className="mt-3 text-xs text-[#8C6A2B] dark:text-[#C8A96A] surface-elevated rounded-lg px-3 py-2">
                          Kişisel Not: {existingNote.text}
                        </p>
                      )}

                      {activeNoteAyah === ayah.numberInSurah && (
                        <div className="mt-3 space-y-2">
                          <textarea
                            rows={2}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Bu ayetle ilgili tefekkür notunuzu yazın..."
                            className="w-full rounded-lg p-3 text-sm surface-elevated focus:outline-none focus:ring-1 focus:ring-[#C8A96A]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveNoteAyah(null)}
                              className="px-3 py-1.5 text-xs rounded-lg surface-elevated"
                            >
                              İptal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!noteDraft.trim()) return;
                                onSaveNote({
                                  surahNumber: selectedSurah,
                                  ayahNumber: ayah.numberInSurah,
                                  surahName: currentSurah.nameTurkish,
                                  text: noteDraft.trim(),
                                });
                                setActiveNoteAyah(null);
                              }}
                              className="px-3 py-1.5 text-xs rounded-lg bg-[#0F4C3A] text-[#F2EFE9] font-medium"
                            >
                              Notu Kaydet
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SubTab: 114 SÜRE */}
      {subTab === 'sureler' && (
        <div className="space-y-4">
          {/* Cross-Quran Verse Search */}
          <form onSubmit={handleGlobalQuranSearch} className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={quranSearchInput}
                  onChange={(e) => setQuranSearchInput(e.target.value)}
                  placeholder="Tüm Kur’an mealinde kelime veya konu ara (ör. sabır, rahmet, şükür)..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl surface-elevated text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={quranSearchLoading}
                className="px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {quranSearchLoading ? 'Aranıyor...' : 'Ayetlerde Ara'}
              </button>
            </div>
            {quranSearchHits !== null && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span>
                    {quranSearchHits.length} sonuç · {quranSearchSource}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuranSearchHits(null)}
                    className="hover:underline"
                  >
                    Temizle
                  </button>
                </div>
                {quranSearchHits.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-2">
                    Eşleşen ayet bulunamadı. Farklı bir kelime deneyin.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto pr-1">
                    {quranSearchHits.map((hit, idx) => (
                      <button
                        key={`${hit.surahNumber}-${hit.ayahNumber}-${idx}`}
                        type="button"
                        onClick={() => {
                          setSelectedSurah(hit.surahNumber);
                          setSubTab('oku');
                        }}
                        className="w-full py-2.5 text-left hover:text-[#C8A96A] transition-colors"
                      >
                        <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                          {SURAHS.find((s) => s.number === hit.surahNumber)?.nameTurkish || hit.surahName} Sûresi · {hit.ayahNumber}. Ayet
                        </p>
                        <p className="text-sm mt-0.5 line-clamp-2">{hit.text}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Surah Filters + 30 Cüz Selector + Offline Cache Summary */}
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Sûre adı, anlamı veya numarası ara..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl surface-card text-sm"
              />
            </div>
            <select
              aria-label="Cüz filtresi"
              value={selectedJuzFilter}
              onChange={(e) =>
                setSelectedJuzFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="rounded-xl px-3.5 py-2.5 surface-card text-xs font-medium"
            >
              <option value="all">Tüm Cüzler (1–30)</option>
              {Array.from({ length: 30 }, (_, i) => i + 1).map((juz) => (
                <option key={juz} value={juz}>
                  {juz}. Cüz başlangıçlı sûreler
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
              {(['Tümü', 'Mekki', 'Medeni', 'Çevrimdışı'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterType(f)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                    filterType === f ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)] px-1">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">
                {filteredSurahs.length} sûre listeleniyor · Cihazda {cachedSurahCount} sûre çevrimdışı önbellekte
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg surface-elevated">
                <button
                  type="button"
                  onClick={() => setSurahSortMode('mushaf')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    surahSortMode === 'mushaf' ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Mushaf Sırası
                </button>
                <button
                  type="button"
                  onClick={() => setSurahSortMode('nuzul')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    surahSortMode === 'nuzul' ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Nüzul Sırası
                </button>
              </div>
            </div>
            {cachedSurahCount > 0 && (
              <button
                type="button"
                onClick={onClearCachedSurahs}
                className="text-red-500 hover:underline"
              >
                Önbelleği Temizle ({cachedSurahCount})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredSurahs.map((s) => (
              <button
                key={s.number}
                type="button"
                onClick={() => {
                  setSelectedSurah(s.number);
                  setSubTab('oku');
                }}
                className="surface-card rounded-xl p-4 text-left hover:border-[#C8A96A]/50 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold tabular-nums">
                    {s.number}. {s.nameTurkish}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] truncate mt-0.5 tabular-nums">
                    {s.meaningTurkish} · {s.revelationType} · {s.ayahCount} ayet · Nüzul #{REVELATION_RANK_BY_SURAH[s.number] || '—'}
                  </p>
                  {VERIFIED_OFFLINE_SURAHS[s.number] && (
                    <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A] mt-1">
                      Çevrimdışı hazır
                    </p>
                  )}
                </div>
                <span className="font-arabic text-xl text-[#8C6A2B] dark:text-[#C8A96A] shrink-0">
                  {s.nameArabic}
                </span>
              </button>
            ))}
          </div>

          {/* Konularına Göre Ayetler */}
          <section className="pt-4 space-y-3">
            <div>
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Tematik Rehber</p>
              <h2 className="font-display text-2xl font-semibold">Konularına Göre Ayetler</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {QURAN_TOPICS.map((entry) => (
                <div key={entry.topic} className="surface-card rounded-2xl p-4 space-y-2.5">
                  <div>
                    <h3 className="font-display text-xl font-semibold">{entry.topic}</h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{entry.summary}</p>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {entry.refs.map((ref) => (
                      <button
                        key={`${entry.topic}-${ref.surahNumber}-${ref.ayahRange}`}
                        type="button"
                        onClick={() => {
                          setSelectedSurah(ref.surahNumber);
                          setSubTab('oku');
                        }}
                        className="w-full py-2 text-left flex items-center justify-between gap-2 hover:text-[#C8A96A] transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                            {ref.surahName}, {ref.surahNumber}/{ref.ayahRange}
                          </p>
                          <p className="text-xs text-[var(--ink-muted)] truncate">{ref.note}</p>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)]" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SubTab: HATİM */}
      {subTab === 'hatim' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-6">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Hatim Planı</p>
                <h2 className="font-display text-3xl font-semibold tabular-nums">
                  %{hatimProgress.percent} tamamlandı
                </h2>
                <p className="text-[11px] font-mono text-[#8C6A2B] dark:text-[#C8A96A] mt-1 tabular-nums">
                  Doğrulama Özeti: {hatimChecksum} · {state.hatim.completedPages}/{state.hatim.totalPages} sayfa
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs text-[var(--ink-muted)] flex items-center gap-2">
                  Günlük hedef sayfa:
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={state.hatim.dailyGoalPages}
                    onChange={(e) =>
                      onUpdateHatim({
                        ...state.hatim,
                        dailyGoalPages: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 rounded-lg px-2 py-1.5 surface-elevated text-sm tabular-nums"
                  />
                </label>
              </div>
            </div>

            <div className="h-3 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden mb-4">
              <div
                className="h-full bg-[#C8A96A] rounded-full transition-all"
                style={{ width: `${Math.max(1, hatimProgress.percent)}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4 text-xs">
              <div className="surface-elevated rounded-xl p-3">
                <p className="text-[var(--ink-muted)]">Haftalık Hedef</p>
                <p className="font-semibold tabular-nums mt-0.5">{state.hatim.dailyGoalPages * 7} sayfa</p>
              </div>
              <div className="surface-elevated rounded-xl p-3">
                <p className="text-[var(--ink-muted)]">Aylık Hedef</p>
                <p className="font-semibold tabular-nums mt-0.5">{state.hatim.dailyGoalPages * 30} sayfa</p>
              </div>
              <div className="surface-elevated rounded-xl p-3">
                <p className="text-[var(--ink-muted)]">Tahmini Bitiş</p>
                <p className="font-semibold tabular-nums mt-0.5">{hatimProgress.estimatedDaysRemaining} gün</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onUpdateHatim({
                    ...state.hatim,
                    completedPages: Math.min(state.hatim.totalPages, state.hatim.completedPages + 1),
                  })
                }
                className="px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
              >
                +1 Sayfa Ekle
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateHatim({
                    ...state.hatim,
                    completedPages: Math.min(state.hatim.totalPages, state.hatim.completedPages + state.hatim.dailyGoalPages),
                  })
                }
                className="px-4 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
              >
                Günlük Hedefi İşaretle (+{state.hatim.dailyGoalPages})
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateHatim({
                    ...state.hatim,
                    completedPages: 0,
                    completedJuz: [],
                    history: [
                      {
                        id: `htm-${Date.now()}`,
                        completedAt: new Date().toISOString(),
                        note: `${state.hatim.completedPages}/${state.hatim.totalPages} sayfa (${state.hatim.completedJuz.length} cüz)`,
                      },
                      ...(state.hatim.history || []),
                    ].slice(0, 20),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#C8A96A]/45 text-[#8C6A2B] dark:text-[#C8A96A] text-xs font-medium"
              >
                <Check className="w-3.5 h-3.5" /> Hatimi Arşivle ve Yeni Başlat
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateHatim({
                    ...state.hatim,
                    completedPages: 0,
                    completedJuz: [],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg surface-elevated text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Sıfırla
              </button>
            </div>

            {state.hatim.history && state.hatim.history.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] space-y-1.5">
                <p className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">
                  Kişisel Hatim Geçmişi ({state.hatim.history.length})
                </p>
                <ul className="space-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
                  {state.hatim.history.slice(0, 5).map((h) => (
                    <li key={h.id}>
                      {new Date(h.completedAt).toLocaleDateString('tr-TR')} · {h.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="surface-card rounded-2xl p-6">
            <h3 className="font-display text-2xl font-semibold mb-4">30 Cüz Takip Çizelgesi</h3>
            <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-2">
              {Array.from({ length: 30 }, (_, i) => i + 1).map((juz) => {
                const done = state.hatim.completedJuz.includes(juz);
                return (
                  <button
                    key={juz}
                    type="button"
                    onClick={() => toggleJuz(juz)}
                    className={`min-h-[48px] rounded-xl text-xs font-semibold tabular-nums flex flex-col items-center justify-center border transition-colors ${
                      done
                        ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/50'
                        : 'surface-elevated hover:border-[#C8A96A]/40'
                    }`}
                  >
                    <span>{juz}.</span>
                    <span className="text-[10px] font-normal opacity-80">Cüz</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SubTab: EZBER */}
      {subTab === 'ezber' && (() => {
        const currentQ = MISSING_WORD_QUESTIONS[ezberQIndex];
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Voice Studio & Memorized Tracker */}
              <div className="surface-card rounded-2xl p-6 space-y-4">
                <div>
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Sesli Tekrar Stüdyosu</p>
                  <h3 className="font-display text-2xl font-semibold">Kendi Sesini Kaydet ve Dinle</h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-1">
                    Kayıtlar yalnızca cihazınızın tarayıcı belleğinde işlenir; otomatik tecvid değerlendirmesi henüz entegre değildir ve tek başına tecvid doğruluğu garantisi olarak sunulmaz.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium"
                    >
                      <Mic className="w-4 h-4" /> Kaydı Başlat
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-medium"
                    >
                      <Square className="w-4 h-4" /> Kaydı Durdur
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleMemorized(selectedSurah)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm border ${
                      state.memorizedSurahs.includes(selectedSurah)
                        ? 'bg-[#C8A96A] text-[#080B0A] border-[#C8A96A] font-semibold'
                        : 'surface-elevated'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    {currentSurah.nameTurkish}:{' '}
                    {state.memorizedSurahs.includes(selectedSurah) ? 'Ezberlendi' : 'Ezberde İşaretle'}
                  </button>
                </div>

                {recordingError && <p className="text-xs text-red-500">{recordingError}</p>}
                {recordedUrl && (
                  <audio src={recordedUrl} controls className="w-full mt-2" />
                )}

                <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--ink-muted)]">Ezberlenen Sûre İlerlemesi</span>
                    <span className="font-semibold tabular-nums">
                      {state.memorizedSurahs.length} / 114
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#C8A96A] rounded-full transition-all"
                      style={{ width: `${Math.min(100, (state.memorizedSurahs.length / 114) * 100)}%` }}
                    />
                  </div>
                  {state.memorizedSurahs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {state.memorizedSurahs.map((num) => {
                        const s = SURAHS.find((item) => item.number === num);
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              setSelectedSurah(num);
                              setSubTab('oku');
                            }}
                            className="text-[11px] px-2.5 py-1 rounded-md surface-elevated hover:border-[#C8A96A]/50"
                          >
                            {num}. {s?.nameTurkish || 'Sûre'}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Multi-question Missing Word Quiz */}
              <div className="surface-card rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                      Eksik Kelime Testi · Soru {ezberQIndex + 1} / {MISSING_WORD_QUESTIONS.length}
                    </p>
                    <h3 className="font-display text-2xl font-semibold">{currentQ.surahLabel}</h3>
                  </div>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    Doğru: {ezberScore.correct}/{ezberScore.answered}
                  </span>
                </div>
                <p className="font-arabic text-2xl text-right leading-loose">
                  {currentQ.promptArabic}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {currentQ.options.map((opt) => {
                    const isPicked = ezberChoice === opt;
                    const isRight = opt === currentQ.correct;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={ezberChoice !== null}
                        onClick={() => {
                          setEzberChoice(opt);
                          setEzberScore((prev) => ({
                            correct: prev.correct + (opt === currentQ.correct ? 1 : 0),
                            answered: prev.answered + 1,
                          }));
                        }}
                        className={`p-3 rounded-xl text-sm border transition-colors ${
                          ezberChoice !== null && isRight
                            ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]'
                            : isPicked && !isRight
                            ? 'bg-red-500/15 border-red-500/40'
                            : 'surface-elevated hover:border-[#C8A96A]/40'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {ezberChoice && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--ink-muted)] flex-1">
                      {ezberChoice === currentQ.correct
                        ? `Doğru! ${currentQ.meaningNote}`
                        : `Doğru cevap: ${currentQ.correct}. İpucu: ${currentQ.hint}.`}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      {ezberChoice !== currentQ.correct && (
                        <button
                          type="button"
                          onClick={() => onAddReviewAyah(currentQ.surahLabel)}
                          className="px-3 py-1.5 rounded-lg surface-elevated border border-[#C8A96A]/45 text-xs font-medium"
                        >
                          Tekrar Listesine Ekle
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEzberChoice(null);
                          setEzberQIndex((idx) => (idx + 1) % MISSING_WORD_QUESTIONS.length);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
                      >
                        Sonraki Soru
                      </button>
                    </div>
                  </div>
                )}

                {(state.reviewAyahList || []).length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                    <p className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A]">
                      Tekrar Edilecek Ayetler ({(state.reviewAyahList || []).length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(state.reviewAyahList || []).map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md surface-elevated"
                        >
                          {item}
                          <button
                            type="button"
                            onClick={() => onRemoveReviewAyah(item)}
                            aria-label={`${item} tekrar listesinden çıkar`}
                            className="text-[var(--ink-muted)] hover:text-red-500"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Ayet Sıralama Testi */}
            <div className="surface-card rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Sıralama Alıştırması</p>
                  <h3 className="font-display text-2xl font-semibold">Ayet Sıralama Testi</h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    Karışık verilen ayetlere doğru sırayla tıklayarak sûreyi tamamlayın.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Sıralama sûresi seç"
                    value={orderSurahNum}
                    onChange={(e) => {
                      setOrderSurahNum(Number(e.target.value));
                      setOrderPicked([]);
                      setOrderSeed((s) => s + 13);
                    }}
                    className="rounded-lg px-3 py-2 text-xs surface-elevated"
                  >
                    {ORDERING_SURAH_CHOICES.map((ch) => (
                      <option key={ch.number} value={ch.number}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderPicked([]);
                      setOrderSeed((s) => s + 29);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg surface-elevated text-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Karıştır
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <p className="text-xs text-[var(--ink-muted)]">Karışık Ayetler</p>
                  {shuffledOrderAyahs.map((ayah) => {
                    const alreadyPicked = orderPicked.includes(ayah.numberInSurah);
                    return (
                      <button
                        key={ayah.numberInSurah}
                        type="button"
                        disabled={alreadyPicked}
                        onClick={() => setOrderPicked((p) => [...p, ayah.numberInSurah])}
                        className={`w-full p-3 rounded-xl border text-right transition-colors ${
                          alreadyPicked
                            ? 'opacity-35 surface-elevated'
                            : 'surface-elevated hover:border-[#C8A96A]/50'
                        }`}
                      >
                        <p className="font-arabic text-xl leading-relaxed">{ayah.arabic}</p>
                        <p className="text-xs text-[var(--ink-muted)] text-left mt-1">
                          {ayah.translation}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-[var(--ink-muted)]">Sizin Sıralamanız ({orderPicked.length}/{activeOrderAyahs.length})</p>
                  {orderPicked.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)] surface-elevated rounded-xl p-6 text-center">
                      Soldaki listeden 1. ayetten başlayarak sırayla seçin.
                    </p>
                  ) : (
                    orderPicked.map((num, idx) => {
                      const ayah = activeOrderAyahs.find((a) => a.numberInSurah === num);
                      const isCorrectPos = num === activeOrderAyahs[idx]?.numberInSurah;
                      return (
                        <div
                          key={`${num}-${idx}`}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            orderCompleted
                              ? isCorrectPos
                                ? 'bg-[#0F4C3A]/15 border-[#C8A96A]/50'
                                : 'bg-red-500/10 border-red-500/40'
                              : 'surface-elevated'
                          }`}
                        >
                          <span className="text-xs font-semibold tabular-nums text-[#8C6A2B] dark:text-[#C8A96A] shrink-0">
                            {idx + 1}.
                          </span>
                          <p className="font-arabic text-lg text-right flex-1">{ayah?.arabic}</p>
                        </div>
                      );
                    })
                  )}
                  {orderCompleted && (
                    <p
                      className={`text-xs font-medium pt-1 ${
                        orderAllCorrect ? 'text-[#0F4C3A] dark:text-[#C8A96A]' : 'text-red-500'
                      }`}
                    >
                      {orderAllCorrect
                        ? 'Tebrikler! Tüm ayetleri doğru sırayla dizdiniz.'
                        : 'Bazı ayetlerin sırası farklı oldu. “Karıştır” ile tekrar deneyebilirsiniz.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SubTab: NOTLAR & GEÇMİŞ */}
      {subTab === 'notlar' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-card rounded-2xl p-5">
            <h3 className="font-display text-2xl font-semibold mb-3">Kişisel Ayet Notları</h3>
            {state.notes.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] py-6">
                Henüz ayet notu eklemediniz. Okuma ekranındaki not simgesine tıklayarak kaydedebilirsiniz.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {state.notes.map((n) => (
                  <li key={n.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSurah(n.surahNumber);
                          setSubTab('oku');
                        }}
                        className="text-xs font-medium text-[#8C6A2B] dark:text-[#C8A96A] hover:underline"
                      >
                        {n.surahName} Sûresi · {n.ayahNumber}. Ayet
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setEditingNoteDraft(n.text);
                          }}
                          aria-label="Notu düzenle"
                          className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[#C8A96A]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(n.id)}
                          aria-label="Notu sil"
                          className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {editingNoteId === n.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editingNoteDraft}
                          onChange={(e) => setEditingNoteDraft(e.target.value)}
                          className="w-full rounded-lg p-2.5 text-sm surface-elevated"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-2.5 py-1 text-xs rounded surface-elevated"
                          >
                            İptal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!editingNoteDraft.trim()) return;
                              onSaveNote({
                                surahNumber: n.surahNumber,
                                ayahNumber: n.ayahNumber,
                                surahName: n.surahName,
                                text: editingNoteDraft.trim(),
                              });
                              setEditingNoteId(null);
                            }}
                            className="px-2.5 py-1 text-xs rounded bg-[#0F4C3A] text-[#F2EFE9]"
                          >
                            Kaydet
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm">{n.text}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="surface-card rounded-2xl p-5">
            <h3 className="font-display text-2xl font-semibold mb-3">Okuma Geçmişi</h3>
            <ul className="divide-y divide-[var(--border-hairline)]">
              {state.readingHistory.slice(0, 10).map((h, i) => (
                <li key={`${h.surahNumber}-${i}`} className="py-2.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSurah(h.surahNumber);
                      setSubTab('oku');
                    }}
                    className="text-sm font-medium hover:text-[#C8A96A] text-left"
                  >
                    {h.surahNumber}. {h.surahName} Sûresi
                  </button>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {new Date(h.timestamp).toLocaleDateString('tr-TR')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
