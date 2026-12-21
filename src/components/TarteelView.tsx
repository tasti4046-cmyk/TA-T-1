import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Lock,
  Mic,
  MicOff,
  Play,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import type {
  AppStateData,
  AyahNote,
  QuranAyah,
  TarteelMistakeEntry,
  TarteelReviewCard,
  TarteelStrength,
} from '../types/app';
import { RECITERS, SURAHS, VERIFIED_OFFLINE_SURAHS } from '../data/quranCatalog';
import { fetchSurahWithTranslation, getAyahAudioMirrors } from '../utils/quranApi';
import { triggerFileDownload } from '../utils/storage';
import { idbPut } from '../utils/idbCache';
import {
  applyNoiseGate,
  buildRabtPairs,
  buildSurahHeatmapScores,
  computeHifzProgress,
  computeReadingWpm,
  computeRmsLevel,
  detectAyahJump,
  detectMuteshabihHint,
  exportMistakesText,
  isLowMicSignal,
  isVoiceActive,
  maskArabicWord,
  matchRecitedWords,
  scanTajwidCues,
  scheduleTarteelReview,
  shuffleWordsDeterministic,
  splitArabicWords,
  type TarteelMaskMode,
} from '../utils/tarteelLogic';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface TarteelViewProps {
  state: AppStateData;
  onUpdateSettings?: (patch: Partial<AppStateData['settings']>) => void;
  onCacheSurah: (key: string, ayahs: QuranAyah[]) => void;
  onAddMistake: (entry: Omit<TarteelMistakeEntry, 'id' | 'createdAt'>) => void;
  onDeleteMistake: (id: string) => void;
  onClearMistakes: () => void;
  onSaveReviewCard: (card: TarteelReviewCard) => void;
  onSaveNote: (note: Omit<AyahNote, 'id' | 'updatedAt'>) => void;
}

type TarteelSubTab = 'live' | 'drill' | 'tajwid' | 'report';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

const MASK_OPTIONS: [TarteelMaskMode, string][] = [
  ['none', 'Açık'],
  ['p25', '%25'],
  ['p50', '%50'],
  ['p75', '%75'],
  ['full', '%100'],
  ['first_letter', 'İlk Harf'],
  ['last_word', 'Son Kelime'],
  ['blind', 'Kör Test'],
];

const MAHREC_GROUPS = [
  {
    region: 'Boğaz (Halk)',
    letters: 'ء ه ع ح غ خ',
    tip: 'Hâ (ح) ve Ayn (ع) boğaz ortasından; Hı (خ) ve Gayn (غ) boğaz üstünden pürüzlü/yumuşak çıkar.',
  },
  {
    region: 'Dil (Lisân)',
    letters: 'ق ك ج ش ي ض ل ن ر ط د ت ص ز س ظ ذ ث',
    tip: 'Peltek harfler (ث ذ ظ) dil ucunun üst ön diş kenarına temasıyla; kalın harfler (ص ض ط ظ ق) dil kökünün yükselmesiyle çıkar.',
  },
  {
    region: 'Dudak (Şefeteyn)',
    letters: 'ف و ب م',
    tip: 'Vâv (و) öne büzülerek, Bâ (ب) ve Mîm (م) iki dudağın kavuşmasıyla, Fâ (ف) üst dişlerin alt dudağa değmesiyle okunur.',
  },
  {
    region: 'Geniz (Hayşûm)',
    letters: 'نّ مّ (Gunne / İhfa)',
    tip: 'Şeddeli nûn-mîm ve ihfada ses yaklaşık 2 hareke (1 elif miktarı) genizden yumuşakça tutulur.',
  },
];

export function TarteelView({
  state,
  onUpdateSettings,
  onCacheSurah,
  onAddMistake,
  onDeleteMistake,
  onClearMistakes,
  onSaveReviewCard,
  onSaveNote,
}: TarteelViewProps) {
  const [subTab, setSubTab] = useState<TarteelSubTab>('live');
  const [selectedSurah, setSelectedSurah] = useState<number>(
    VERIFIED_OFFLINE_SURAHS[1] ? 1 : state.hatim.lastReadSurah || 1
  );
  const [ayahs, setAyahs] = useState<QuranAyah[]>(() => VERIFIED_OFFLINE_SURAHS[1] || []);
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [surahError, setSurahError] = useState('');
  const [sourceLabel, setSourceLabel] = useState('Çevrimdışı Doğrulanmış Çekirdek Arşiv');

  const [ayahIdx, setAyahIdx] = useState(0);
  const [maskMode, setMaskMode] = useState<TarteelMaskMode>('none');
  const [revealOnRead, setRevealOnRead] = useState(true);
  const [revealedWordIndices, setRevealedWordIndices] = useState<number[]>([]);
  const [ignoredFalsePositives, setIgnoredFalsePositives] = useState<number[]>([]);
  const [sessionUndoIds, setSessionUndoIds] = useState<string[]>([]);

  // Live microphone STT + Web Audio RMS/VAD + Noise Gate
  const [sttListening, setSttListening] = useState(false);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [transcript, setTranscript] = useState('');
  const [micFallbackReason, setMicFallbackReason] = useState('');
  const [rmsLevel, setRmsLevel] = useState(0);
  const [noiseFloor, setNoiseFloor] = useState(0.025);
  const [noiseGateEnabled, setNoiseGateEnabled] = useState(true);
  const [calibrating, setCalibrating] = useState(false);
  const [vadActive, setVadActive] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [pauseSeconds, setPauseSeconds] = useState(0);

  // Reciter audio & A-B repeat loop
  const [reciterId, setReciterId] = useState(state.settings.reciterId || RECITERS[1].id);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [loopStartIdx, setLoopStartIdx] = useState(0);
  const [loopEndIdx, setLoopEndIdx] = useState(0);
  const [isPlayingReciter, setIsPlayingReciter] = useState(false);
  const reciterAudioRef = useRef<HTMLAudioElement | null>(null);
  const reciterMirrorsRef = useRef<string[]>([]);
  const reciterMirrorIndexRef = useRef<number>(0);

  // MediaRecorder self-recording
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recQualityLabel, setRecQualityLabel] = useState('Standart (~64 kbps Opus/WebM)');
  const [recError, setRecError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const selfAudioRef = useRef<HTMLAudioElement | null>(null);

  // Personal mnemonic note & coaching template synced to Defterim
  const [mnemonicDraft, setMnemonicDraft] = useState('');
  const [coachingNote, setCoachingNote] = useState({
    mahrec: '',
    nefes: '',
    hiz: '',
    tekrar: '',
  });

  // Word-order quiz state
  const [quizPicked, setQuizPicked] = useState<number[]>([]);

  // Web Speech / Web Audio refs for clean teardown
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const calibSamplesRef = useRef<number[]>([]);
  const calibratingRef = useRef(false);
  const noiseGateRef = useRef(noiseGateEnabled);
  noiseGateRef.current = noiseGateEnabled;
  const noiseFloorRef = useRef(noiseFloor);
  noiseFloorRef.current = noiseFloor;

  const surahInfo = useMemo(
    () => SURAHS.find((s) => s.number === selectedSurah) || SURAHS[0],
    [selectedSurah]
  );
  const currentAyah = ayahs[ayahIdx] || ayahs[0];
  const mistakes = state.tarteelMistakes || [];
  const cards = state.tarteelCards || {};

  const existingNote = useMemo(
    () =>
      currentAyah
        ? state.notes.find(
            (n) => n.surahNumber === selectedSurah && n.ayahNumber === currentAyah.numberInSurah
          )
        : undefined,
    [state.notes, selectedSurah, currentAyah]
  );

  useEffect(() => {
    setMnemonicDraft(existingNote?.text || '');
  }, [existingNote?.id, currentAyah?.numberInSurah, selectedSurah]);

  const sttSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  // Load selected surah (cache -> offline verified -> live AlQuran.cloud)
  useEffect(() => {
    let active = true;
    const cacheKey = `${selectedSurah}:${state.settings.translationEdition}`;
    const offline = VERIFIED_OFFLINE_SURAHS[selectedSurah];
    const cached = state.cachedSurahs[cacheKey];

    setSurahError('');
    setTranscript('');
    setRevealedWordIndices([]);
    setIgnoredFalsePositives([]);
    setQuizPicked([]);
    setAyahIdx(0);
    setLoopStartIdx(0);

    if (cached && cached.length > 0) {
      setAyahs(cached);
      setLoopEndIdx(Math.min(cached.length - 1, 2));
      setSourceLabel('Önbelleğe Alınmış Sûre (Çevrimdışı)');
      setLoadingSurah(false);
      return;
    }

    if (offline && offline.length > 0) {
      setAyahs(offline);
      setLoopEndIdx(Math.min(offline.length - 1, 2));
      setSourceLabel('Çevrimdışı Doğrulanmış Çekirdek Arşiv');
      setLoadingSurah(false);
      return;
    }

    setLoadingSurah(true);
    fetchSurahWithTranslation(selectedSurah, state.settings.translationEdition)
      .then((res) => {
        if (!active) return;
        setAyahs(res.ayahs);
        setLoopEndIdx(Math.min(res.ayahs.length - 1, 2));
        setSourceLabel(res.sourceLabel);
        if (!res.isOfflineFallback) {
          onCacheSurah(cacheKey, res.ayahs);
          idbPut('surahs', cacheKey, res.ayahs).catch(() => {});
        }
      })
      .catch((err) => {
        if (!active) return;
        setSurahError(err instanceof Error ? err.message : 'Sûre yüklenemedi.');
      })
      .finally(() => {
        if (active) setLoadingSurah(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSurah, state.settings.translationEdition]);

  useEffect(() => {
    if (reciterAudioRef.current) reciterAudioRef.current.playbackRate = playbackSpeed;
    if (selfAudioRef.current) selfAudioRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    return () => {
      stopListening();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matchResult = useMemo(
    () => matchRecitedWords(currentAyah?.arabic || '', transcript, ignoredFalsePositives),
    [currentAyah?.arabic, transcript, ignoredFalsePositives]
  );

  const jumpWarning = useMemo(
    () => detectAyahJump(ayahs, ayahIdx, transcript),
    [ayahs, ayahIdx, transcript]
  );

  const muteshabihHint = useMemo(
    () => (currentAyah ? detectMuteshabihHint(currentAyah.arabic) : null),
    [currentAyah]
  );

  const tajwidCues = useMemo(
    () => (currentAyah ? scanTajwidCues(currentAyah.arabic) : []),
    [currentAyah]
  );

  const rabtPairs = useMemo(() => buildRabtPairs(ayahs), [ayahs]);

  const quizSourceWords = useMemo(
    () => (currentAyah ? splitArabicWords(currentAyah.arabic) : []),
    [currentAyah]
  );
  const quizShuffled = useMemo(
    () =>
      shuffleWordsDeterministic(
        quizSourceWords.map((text, idx) => `${idx}||${text}`),
        (currentAyah?.numberInSurah || 1) + selectedSurah
      ).map((item) => {
        const sep = item.indexOf('||');
        return { origIdx: Number(item.slice(0, sep)), text: item.slice(sep + 2) };
      }),
    [quizSourceWords, currentAyah?.numberInSurah, selectedSurah]
  );

  const hifzProgress = useMemo(
    () => computeHifzProgress(cards, Math.max(ayahs.length, surahInfo.ayahCount)),
    [cards, ayahs.length, surahInfo.ayahCount]
  );

  const heatmap = useMemo(
    () =>
      buildSurahHeatmapScores(
        cards,
        state.memorizedSurahs,
        SURAHS.map((s) => ({ number: s.number, ayahCount: s.ayahCount }))
      ),
    [cards, state.memorizedSurahs]
  );

  const wpm = useMemo(() => {
    if (!sessionStartedAt || matchResult.matchedCount === 0) return 0;
    return computeReadingWpm(matchResult.matchedCount, (Date.now() - sessionStartedAt) / 1000);
  }, [sessionStartedAt, matchResult.matchedCount, transcript]);

  const currentCard = currentAyah ? cards[`${selectedSurah}:${currentAyah.numberInSurah}`] : undefined;
  const lowSignalWarning = sttListening && isLowMicSignal(rmsLevel, vadActive);

  const stopAudioMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setRmsLevel(0);
    setVadActive(false);
    setCalibrating(false);
    calibratingRef.current = false;
  };

  const startAudioMeter = async (forCalibration = false) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicFallbackReason(
        'Tarayıcınız mikrofon erişimini desteklemiyor. Güvenli manuel “Doğru Okundu / Hata Ekle” kontrolü aktiftir.'
      );
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);

      const buffer = new Float32Array(analyser.fftSize);
      if (forCalibration) {
        calibSamplesRef.current = [];
        calibratingRef.current = true;
        setCalibrating(true);
        window.setTimeout(() => {
          calibratingRef.current = false;
          setCalibrating(false);
          if (calibSamplesRef.current.length > 0) {
            const avg =
              calibSamplesRef.current.reduce((s, v) => s + v, 0) / calibSamplesRef.current.length;
            const nextFloor = Math.min(0.25, Math.max(0.015, Number((avg * 1.45).toFixed(3))));
            setNoiseFloor(nextFloor);
            setStatusNote(`3 sn ortam kalibrasyonu tamamlandı (gürültü kapısı eşiği: ${nextFloor.toFixed(3)}).`);
          }
          if (!sttListening) stopAudioMeter();
        }, 3000);
      }

      const lowPowerRef = Boolean(state.settings.lowPowerDspMode);
      let lastMeterUpdate = 0;
      const tick = (ts = 0) => {
        if (!lowPowerRef || ts - lastMeterUpdate >= 85) {
          lastMeterUpdate = ts;
          analyser.getFloatTimeDomainData(buffer);
          const rawRms = computeRmsLevel(buffer);
          const gated = applyNoiseGate(rawRms, noiseFloorRef.current, noiseGateRef.current);
          setRmsLevel(gated);
          setVadActive(isVoiceActive(gated, noiseFloorRef.current));
          if (calibratingRef.current) calibSamplesRef.current.push(rawRms);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      return true;
    } catch {
      setMicFallbackReason(
        'Mikrofon izni reddedildi veya cihaz bulunamadı. Manuel “Doğru Okundu / Hata Ekle” ve ezber kartlarına geçildi.'
      );
      return false;
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop error
      }
      recognitionRef.current = null;
    }
    stopAudioMeter();
    setSttListening(false);
  };

  const handleToggleListening = async () => {
    if (sttListening) {
      stopListening();
      setStatusNote('Canlı mikrofon dinleme durduruldu.');
      return;
    }
    setMicFallbackReason('');
    setTranscript('');
    setRevealedWordIndices([]);
    setIgnoredFalsePositives([]);

    const meterOk = await startAudioMeter(false);
    if (!meterOk) return;

    if (!sttSupported) {
      setMicFallbackReason(
        'Bu tarayıcı Arapça SpeechRecognition desteklemiyor. Ses/VAD göstergesi aktif; ayet doğrulama için manuel düğmeleri kullanabilirsiniz.'
      );
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          combined += ` ${ev.results[i][0]?.transcript || ''}`;
        }
        setTranscript(combined.trim());
      };
      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMicFallbackReason('Konuşma tanıma izni verilmedi. Manuel kontrol moduna geçildi.');
          stopListening();
        }
      };
      rec.onend = () => setSttListening(false);
      recognitionRef.current = rec;
      rec.start();
      setSessionStartedAt(Date.now());
      setSttListening(true);
      setStatusNote('Arapça canlı dinleme ve kelime takibi başlatıldı (ar-SA).');
    } catch {
      setMicFallbackReason('Konuşma tanıma başlatılamadı. Manuel kontrolü kullanabilirsiniz.');
      stopAudioMeter();
    }
  };

  const handleCalibrateNoise = async () => {
    if (calibrating) return;
    setStatusNote('3 saniyelik ortam gürültüsü testi başladı — lütfen sessiz kalın...');
    if (micStreamRef.current && audioCtxRef.current) {
      calibSamplesRef.current = [];
      calibratingRef.current = true;
      setCalibrating(true);
      window.setTimeout(() => {
        calibratingRef.current = false;
        setCalibrating(false);
        if (calibSamplesRef.current.length > 0) {
          const avg =
            calibSamplesRef.current.reduce((s, v) => s + v, 0) / calibSamplesRef.current.length;
          const nextFloor = Math.min(0.25, Math.max(0.015, Number((avg * 1.45).toFixed(3))));
          setNoiseFloor(nextFloor);
          setStatusNote(`Gürültü kalibrasyonu tamamlandı (eşik: ${nextFloor.toFixed(3)}).`);
        }
      }, 3000);
      return;
    }
    await startAudioMeter(true);
  };

  const handlePlayReciter = (overrideIdx?: number) => {
    const idx = typeof overrideIdx === 'number' ? overrideIdx : ayahIdx;
    const target = ayahs[idx];
    if (!target || !reciterAudioRef.current) return;
    if (overrideIdx !== undefined) setAyahIdx(idx);
    const el = reciterAudioRef.current;
    const mirrors = getAyahAudioMirrors(
      reciterId,
      target.globalNumber,
      selectedSurah,
      target.numberInSurah
    );
    reciterMirrorsRef.current = mirrors;
    reciterMirrorIndexRef.current = 0;
    el.src = mirrors[0];
    el.playbackRate = playbackSpeed;
    el.play()
      .then(() => {
        setIsPlayingReciter(true);
        setStatusNote(`Kâri okuyor: ${surahInfo.nameTurkish} ${target.numberInSurah}. ayet (${playbackSpeed}x)`);
      })
      .catch(() => {
        handleReciterAudioError();
      });
  };

  const handleReciterAudioError = () => {
    const nextIdx = reciterMirrorIndexRef.current + 1;
    if (!reciterAudioRef.current || nextIdx >= reciterMirrorsRef.current.length) {
      setIsPlayingReciter(false);
      setStatusNote('Ses akışı yedek aynalardan da başlatılamadı (çevrimdışı olabilirsiniz).');
      return;
    }
    reciterMirrorIndexRef.current = nextIdx;
    reciterAudioRef.current.src = reciterMirrorsRef.current[nextIdx];
    reciterAudioRef.current.playbackRate = playbackSpeed;
    reciterAudioRef.current
      .play()
      .then(() => {
        setIsPlayingReciter(true);
        setStatusNote(`Yedek ses aynası (#${nextIdx + 1}) üzerinden çalınıyor.`);
      })
      .catch(() => handleReciterAudioError());
  };

  const handleReciterEnded = () => {
    const delayMs = pauseSeconds * 1000;
    const advance = () => {
      if (loopEnabled && ayahs.length > 0) {
        const safeStart = Math.min(loopStartIdx, loopEndIdx);
        const safeEnd = Math.max(loopStartIdx, loopEndIdx);
        const nextIdx = ayahIdx < safeEnd ? ayahIdx + 1 : safeStart;
        handlePlayReciter(nextIdx);
      } else {
        setIsPlayingReciter(false);
      }
    };
    if (delayMs > 0) {
      window.setTimeout(advance, delayMs);
    } else {
      advance();
    }
  };

  const handleToggleRecord = async () => {
    setRecError('');
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecError('Bu tarayıcı MediaRecorder ses kaydını desteklemiyor.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      setRecQualityLabel(mr.mimeType?.includes('opus') ? 'HD (Opus/WebM)' : 'Standart (WebM)');
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        idbPut('recordings', `rec-${selectedSurah}-${currentAyah?.numberInSurah || 1}-${Date.now()}`, blob).catch(() => {});
        stream.getTracks().forEach((t) => t.stop());
        setStatusNote('Ses kaydı cihazınızın IndexedDB belleğinde saklandı (sunucuya gönderilmez).');
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setRecError('Mikrofon izni alınamadı; ses kaydı başlatılamadı.');
    }
  };

  const handleGradeAyah = (strength: TarteelStrength) => {
    if (!currentAyah) return;
    const card = scheduleTarteelReview(
      currentCard,
      selectedSurah,
      currentAyah.numberInSurah,
      strength
    );
    onSaveReviewCard(card);
    if (strength === 'zayif') {
      onAddMistake({
        surahNumber: selectedSurah,
        surahName: surahInfo.nameTurkish,
        ayahNumber: currentAyah.numberInSurah,
        reason: 'Tekrar işaretlendi (zayıf hatırlama)',
      });
    }
    setStatusNote(
      `${surahInfo.nameTurkish} ${currentAyah.numberInSurah}. ayet "${
        strength === 'saglam' ? 'Sağlam' : strength === 'orta' ? 'Orta' : 'Zayıf'
      }" kaydedildi (${card.intervalDays} gün sonra tekrar).`
    );
  };

  const handleUndoLastMistake = () => {
    const latest = mistakes[0];
    if (!latest) return;
    onDeleteMistake(latest.id);
    setSessionUndoIds((prev) => [latest.id, ...prev.slice(0, 10)]);
    setStatusNote(`Son hata kaydı geri alındı (${latest.surahName} ${latest.ayahNumber}. ayet).`);
  };

  const handleSaveMnemonicToNotebook = () => {
    if (!currentAyah || !mnemonicDraft.trim()) return;
    onSaveNote({
      surahNumber: selectedSurah,
      ayahNumber: currentAyah.numberInSurah,
      surahName: surahInfo.nameTurkish,
      text: mnemonicDraft.trim(),
    });
    setStatusNote('Çağrışım notu Defterim ile senkronize edildi.');
  };

  const handleSaveCoachingNote = () => {
    if (!currentAyah) return;
    const lines = [
      `[Tarteel Koçluk Özeti]`,
      `Mahreç: ${coachingNote.mahrec || '—'}`,
      `Nefes / Vakf: ${coachingNote.nefes || '—'}`,
      `Hız / Tempo: ${coachingNote.hiz || '—'}`,
      `Tekrar Planı: ${coachingNote.tekrar || '—'}`,
    ].join('\n');
    onSaveNote({
      surahNumber: selectedSurah,
      ayahNumber: currentAyah.numberInSurah,
      surahName: surahInfo.nameTurkish,
      text: lines,
    });
    setStatusNote('4’lü koçluk notu Defterim’e kaydedildi.');
  };

  const quizCorrect =
    quizPicked.length === quizSourceWords.length &&
    quizPicked.every((origIdx, pos) => origIdx === pos);

  return (
    <div id="tab-tarteel" className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
            #tab-tarteel · Canlı Sesli Ezber, Hıfz Zekâsı & Tecvit Koçluğu
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">
            Tarteel Ezber ve Tilavet Stüdyosu
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
          {(
            [
              ['live', 'Canlı Okuma'],
              ['drill', 'Ezber & Test'],
              ['tajwid', 'Tecvit & Mahreç'],
              ['report', 'Hata Defteri'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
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

      {/* Hıfz Summary & Overdue Alert */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-sm flex items-center gap-2">
            <Award className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
            Hıfz İlerlemesi & Günlük “3 Yeni Ayet + 15 Tekrar” Planı
          </span>
          <span className="tabular-nums text-[var(--ink-muted)]">
            Hıfz: <strong className="text-[#8C6A2B] dark:text-[#C8A96A]">%{hifzProgress.progressPercent}</strong> ·
            Sağlam: <strong className="text-emerald-500">{hifzProgress.strongCount}</strong> ·
            Orta: <strong className="text-[#C8A96A]">{hifzProgress.mediumCount}</strong> ·
            Zayıf: <strong className="text-red-400">{hifzProgress.weakCount}</strong> ·
            Hata: <strong>{mistakes.length}</strong>
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#0F4C3A] dark:bg-[#C8A96A] rounded-full transition-all duration-500"
            style={{ width: `${Math.max(2, hifzProgress.progressPercent)}%` }}
          />
        </div>
        {hifzProgress.overdueCount > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Ezber borcu uyarısı: <strong>{hifzProgress.overdueCount}</strong> ayetin tekrar günü geçmiş; küçük gruplar hâlinde tamamlayabilirsiniz.
          </p>
        )}
      </section>

      {/* Shared Surah & Ayah Picker */}
      <section className="surface-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
        <label className="md:col-span-6 space-y-1">
          <span className="text-[var(--ink-muted)]">Sûre Seç ({sourceLabel})</span>
          <select
            value={selectedSurah}
            onChange={(e) => setSelectedSurah(Number(e.target.value))}
            className="w-full rounded-lg px-3 py-2 text-sm surface-elevated"
          >
            {SURAHS.map((s) => (
              <option key={s.number} value={s.number}>
                {s.number}. {s.nameTurkish} ({s.ayahCount} ayet)
                {VERIFIED_OFFLINE_SURAHS[s.number] ? ' · Çevrimdışı' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="md:col-span-3 space-y-1">
          <span className="text-[var(--ink-muted)]">Ayet</span>
          <select
            value={ayahIdx}
            onChange={(e) => {
              setAyahIdx(Number(e.target.value));
              setTranscript('');
              setRevealedWordIndices([]);
              setIgnoredFalsePositives([]);
              setQuizPicked([]);
            }}
            className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
          >
            {ayahs.map((a, idx) => (
              <option key={a.numberInSurah} value={idx}>
                {a.numberInSurah}. Ayet
              </option>
            ))}
          </select>
        </label>
        <div className="md:col-span-3 flex items-end gap-2">
          <button
            type="button"
            disabled={ayahIdx <= 0}
            onClick={() => {
              setAyahIdx((i) => Math.max(0, i - 1));
              setTranscript('');
              setRevealedWordIndices([]);
              setIgnoredFalsePositives([]);
              setQuizPicked([]);
            }}
            className="flex-1 py-2 rounded-lg surface-elevated font-medium disabled:opacity-40"
          >
            Önceki
          </button>
          <button
            type="button"
            disabled={ayahIdx >= ayahs.length - 1}
            onClick={() => {
              setAyahIdx((i) => Math.min(ayahs.length - 1, i + 1));
              setTranscript('');
              setRevealedWordIndices([]);
              setIgnoredFalsePositives([]);
              setQuizPicked([]);
            }}
            className="flex-1 py-2 rounded-lg surface-elevated font-medium disabled:opacity-40"
          >
            Sonraki
          </button>
        </div>
      </section>

      {micFallbackReason && (
        <div role="alert" className="rounded-xl border border-amber-500/45 bg-amber-500/12 px-4 py-3 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <span>{micFallbackReason}</span>
        </div>
      )}
      {statusNote && (
        <div role="status" className="rounded-xl surface-card border border-[#C8A96A]/40 px-4 py-2.5 text-xs text-[#0F4C3A] dark:text-[#C8A96A]">
          {statusNote}
        </div>
      )}
      {surahError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-500">
          {surahError}
        </div>
      )}

      {/* SUBTAB 1: CANLI OKUMA */}
      {subTab === 'live' && (
        <div className="space-y-4">
          <section className="surface-card rounded-2xl p-6 space-y-5">
            {/* Progressive Mask Mode Chips */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap gap-1 p-1 rounded-xl surface-elevated">
                {MASK_OPTIONS.map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setMaskMode(mode);
                      setRevealedWordIndices([]);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap ${
                      maskMode === mode ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={revealOnRead}
                    onChange={(e) => setRevealOnRead(e.target.checked)}
                    className="accent-[#0F4C3A]"
                  />
                  <span>Sesli Oku → Açığa Çıkar</span>
                </label>
                {maskMode !== 'none' && (
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedWordIndices((prev) =>
                        prev.length === matchResult.words.length ? [] : matchResult.words.map((w) => w.index)
                      )
                    }
                    className="inline-flex items-center gap-1 text-[#8C6A2B] dark:text-[#C8A96A] font-medium"
                  >
                    {revealedWordIndices.length === matchResult.words.length ? (
                      <><EyeOff className="w-3.5 h-3.5" /> Gizle</>
                    ) : (
                      <><Eye className="w-3.5 h-3.5" /> Göster</>
                    )}
                  </button>
                )}
              </div>
            </div>

            {jumpWarning && (
              <div className="rounded-xl border border-amber-500/45 bg-amber-500/12 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>Ayet Sıçrama Uyarısı:</strong> Okuyuşunuz <strong>{jumpWarning.ayahNumber}. ayete</strong> geçmiş görünüyor.
                </span>
                <button
                  type="button"
                  onClick={() => setAyahIdx(jumpWarning.jumpedToIdx)}
                  className="px-2.5 py-1 rounded bg-amber-600 text-white font-medium"
                >
                  {jumpWarning.ayahNumber}. Ayete Geç
                </button>
              </div>
            )}

            {muteshabihHint && (
              <p className="text-xs rounded-lg surface-elevated px-3.5 py-2 text-[#8C6A2B] dark:text-[#C8A96A]">
                <strong>Benzer Ayet (Müteşâbih) Notu:</strong> {muteshabihHint}
              </p>
            )}

            {loadingSurah ? (
              <p className="text-center text-sm text-[var(--ink-muted)] py-8">Sûre yükleniyor...</p>
            ) : currentAyah ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-2">
                    <span className={metronomeOn ? 'inline-block w-2.5 h-2.5 rounded-full bg-[#C8A96A] animate-ping' : 'inline-block w-2.5 h-2.5 rounded-full bg-[#0F4C3A]'} />
                    {surahInfo.nameTurkish} · {currentAyah.numberInSurah}. Ayet
                  </span>
                  <span className="tabular-nums">
                    Doğru: <strong className="text-emerald-500">{matchResult.matchedCount}</strong> ·
                    Eksik: <strong className="text-amber-500">{matchResult.missedCount}</strong> ·
                    Doğruluk: <strong>%{matchResult.accuracyPercent}</strong> ·
                    Hız: <strong>{wpm} k/dk</strong>
                  </span>
                </div>

                {/* Word-by-word stage */}
                <div
                  dir="rtl"
                  className="flex flex-wrap items-center justify-center gap-x-3 gap-y-4 py-4 font-arabic text-3xl md:text-4xl leading-loose"
                >
                  {matchResult.words.map((w) => {
                    const isRevealed =
                      revealedWordIndices.includes(w.index) || (revealOnRead && w.status === 'matched');
                    const displayed = maskArabicWord(
                      w.text,
                      w.index,
                      matchResult.words.length,
                      maskMode,
                      isRevealed
                    );
                    const statusClass =
                      w.status === 'matched'
                        ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-500/45'
                        : w.status === 'missed'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/50'
                        : 'surface-elevated border-transparent hover:border-[#C8A96A]/45';
                    return (
                      <div key={w.index} className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedWordIndices((prev) =>
                              prev.includes(w.index) ? prev : [...prev, w.index]
                            )
                          }
                          className={`px-3 py-1 rounded-xl border transition-colors ${statusClass}`}
                        >
                          {displayed}
                        </button>
                        {w.status === 'missed' && (
                          <button
                            type="button"
                            dir="ltr"
                            onClick={() => setIgnoredFalsePositives((prev) => [...prev, w.index])}
                            className="text-[10px] text-[#8C6A2B] dark:text-[#C8A96A] hover:underline"
                          >
                            Doğruydu
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {maskMode === 'none' && (
                  <p className="text-center text-sm text-[var(--ink-muted)] max-w-2xl mx-auto">
                    {currentAyah.translation}
                  </p>
                )}

                {/* Mic + Noise Gate + Calibration + Tempo */}
                <div className="surface-elevated rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleListening}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold ${
                          sttListening ? 'bg-red-600 text-white' : 'bg-[#0F4C3A] text-[#F2EFE9]'
                        }`}
                      >
                        {sttListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        {sttListening ? 'Dinlemeyi Durdur' : 'Canlı Mikrofon Başlat'}
                      </button>
                      <button
                        type="button"
                        disabled={calibrating}
                        onClick={handleCalibrateNoise}
                        className="px-3 py-2 rounded-lg surface-card text-xs font-medium disabled:opacity-60"
                      >
                        {calibrating ? 'Kalibre Ediliyor (3s)...' : 'Kalibrasyon (3 sn)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoiseGateEnabled((v) => !v)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium ${
                          noiseGateEnabled ? 'bg-[#C8A96A]/25 text-[#8C6A2B] dark:text-[#C8A96A]' : 'surface-card text-[var(--ink-muted)]'
                        }`}
                      >
                        Noise Gate: {noiseGateEnabled ? 'Açık' : 'Kapalı'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMetronomeOn((v) => !v)}
                        className={`px-3 py-2 rounded-lg text-xs font-medium ${
                          metronomeOn ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-card text-[var(--ink-muted)]'
                        }`}
                      >
                        Tempo Nabzı
                      </button>
                      {onUpdateSettings && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ lowPowerDspMode: !state.settings.lowPowerDspMode })
                          }
                          aria-pressed={Boolean(state.settings.lowPowerDspMode)}
                          className={`px-3 py-2 rounded-lg text-xs font-medium ${
                            state.settings.lowPowerDspMode
                              ? 'bg-[#C8A96A] text-[#080B0A]'
                              : 'surface-card text-[var(--ink-muted)]'
                          }`}
                        >
                          Pil Tasarrufu DSP: {state.settings.lowPowerDspMode ? 'Açık' : 'Kapalı'}
                        </button>
                      )}
                    </div>
                    <span className="text-[11px] tabular-nums text-[var(--ink-muted)]">
                      VAD: <strong className={vadActive ? 'text-emerald-500' : ''}>{vadActive ? 'Ses Var' : 'Sessiz'}</strong> · RMS: {rmsLevel.toFixed(3)}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-75 ${vadActive ? 'bg-emerald-500' : 'bg-[#C8A96A]'}`}
                      style={{ width: `${Math.min(100, Math.round(rmsLevel * 320))}%` }}
                    />
                  </div>

                  {lowSignalWarning && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Düşük sinyal uyarısı: Mikrofon ses seviyesi düşük görünüyor, biraz daha yaklaşın.
                    </p>
                  )}

                  {transcript && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span dir="rtl" className="font-arabic text-base truncate">{transcript}</span>
                      <button
                        type="button"
                        onClick={() => setTranscript('')}
                        className="text-[#8C6A2B] dark:text-[#C8A96A] hover:underline shrink-0"
                      >
                        Temizle
                      </button>
                    </div>
                  )}
                </div>

                {/* Grade & Manual Fallback Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleGradeAyah('saglam')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Doğru Okundu (Sağlam)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGradeAyah('orta')}
                      className="px-3 py-1.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
                    >
                      Orta
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGradeAyah('zayif')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium"
                    >
                      Hata Ekle (Zayıf)
                    </button>
                    {mistakes.length > 0 && (
                      <button
                        type="button"
                        onClick={handleUndoLastMistake}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg surface-elevated text-xs"
                      >
                        <Undo2 className="w-3 h-3" /> Geri Al ({sessionUndoIds.length})
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </section>

          {/* Audio Player + MediaRecorder + Personal Mnemonic Note */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-6 surface-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
                <h2 className="font-display text-xl font-semibold">Kâri, A-B Tekrar & Boşluk</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <select
                  value={reciterId}
                  onChange={(e) => setReciterId(e.target.value)}
                  className="rounded-lg px-3 py-2 surface-elevated"
                >
                  {RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg surface-elevated">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setPlaybackSpeed(sp)}
                      className={`py-1 rounded text-[11px] font-medium tabular-nums ${
                        playbackSpeed === sp ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <select
                  value={loopStartIdx}
                  onChange={(e) => setLoopStartIdx(Number(e.target.value))}
                  aria-label="A-B döngü başlangıç"
                  className="rounded-lg px-2 py-1.5 surface-elevated tabular-nums"
                >
                  {ayahs.map((a, idx) => <option key={`a-${a.numberInSurah}`} value={idx}>A: {a.numberInSurah}</option>)}
                </select>
                <select
                  value={loopEndIdx}
                  onChange={(e) => setLoopEndIdx(Number(e.target.value))}
                  aria-label="A-B döngü bitiş"
                  className="rounded-lg px-2 py-1.5 surface-elevated tabular-nums"
                >
                  {ayahs.map((a, idx) => <option key={`b-${a.numberInSurah}`} value={idx}>B: {a.numberInSurah}</option>)}
                </select>
                <select
                  value={pauseSeconds}
                  onChange={(e) => setPauseSeconds(Number(e.target.value))}
                  aria-label="Ayet arası boşluk"
                  className="rounded-lg px-2 py-1.5 surface-elevated tabular-nums"
                >
                  <option value={0}>Boşluk: 0 sn</option>
                  <option value={2}>Boşluk: 2 sn</option>
                  <option value={4}>Boşluk: 4 sn</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handlePlayReciter()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5" /> {isPlayingReciter ? 'Tekrar Çal' : 'Dinle'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    reciterAudioRef.current?.pause();
                    setIsPlayingReciter(false);
                  }}
                  className="px-3 py-2 rounded-lg surface-elevated text-xs"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLoopEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium ${
                    loopEnabled ? 'bg-[#C8A96A] text-[#080B0A]' : 'surface-elevated'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" /> Döngü: {loopEnabled ? 'Açık' : 'Kapalı'}
                </button>
              </div>
              <audio
                ref={reciterAudioRef}
                onEnded={handleReciterEnded}
                onError={handleReciterAudioError}
                className="hidden"
              />
            </section>

            <section className="lg:col-span-6 surface-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
                  Ses Kaydı & Defterim Çağrışım Notu
                </h2>
                <span className="text-[11px] text-[var(--ink-muted)]">{recQualityLabel}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleToggleRecord}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
                    recording ? 'bg-red-600 text-white' : 'bg-[#C8A96A] text-[#080B0A]'
                  }`}
                >
                  {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {recording ? 'Kaydı Durdur' : 'Kendi Sesini Kaydet'}
                </button>
                {recordedUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(recordedUrl);
                      setRecordedUrl(null);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg surface-elevated text-xs text-red-500"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Kaydı Sil
                  </button>
                )}
              </div>
              {recError && <p className="text-xs text-red-500">{recError}</p>}
              {recordedUrl && (
                <audio ref={selfAudioRef} src={recordedUrl} controls className="w-full h-9" />
              )}
              <div className="pt-2 border-t border-[var(--border-hairline)] flex gap-2">
                <input
                  type="text"
                  value={mnemonicDraft}
                  onChange={(e) => setMnemonicDraft(e.target.value)}
                  placeholder="Bu ayet için çağrışım / hatırlatma notu (Defterim’e kaydedilir)..."
                  className="flex-1 rounded-lg px-3 py-2 text-xs surface-elevated"
                />
                <button
                  type="button"
                  onClick={handleSaveMnemonicToNotebook}
                  className="px-3 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium shrink-0"
                >
                  Kaydet
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SUBTAB 2: EZBER & TEST */}
      {subTab === 'drill' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Kelime Sırası Karıştırma Mini Quiz */}
            <section className="surface-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold">Kelime Sırası Mini Testi</h2>
                <button
                  type="button"
                  onClick={() => setQuizPicked([])}
                  className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] hover:underline"
                >
                  Sıfırla
                </button>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                {surahInfo.nameTurkish} {currentAyah?.numberInSurah}. ayetin kelimelerine doğru sırada dokunun.
              </p>
              <div dir="rtl" className="min-h-[52px] rounded-xl surface-elevated p-3 flex flex-wrap gap-2">
                {quizPicked.map((origIdx, pos) => (
                  <span
                    key={`${origIdx}-${pos}`}
                    className={`px-2.5 py-1 rounded-lg font-arabic text-xl ${
                      origIdx === pos ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {quizSourceWords[origIdx]}
                  </span>
                ))}
              </div>
              <div dir="rtl" className="flex flex-wrap gap-2">
                {quizShuffled.map((item) => {
                  const used = quizPicked.includes(item.origIdx);
                  return (
                    <button
                      key={item.origIdx}
                      type="button"
                      disabled={used}
                      onClick={() => setQuizPicked((prev) => [...prev, item.origIdx])}
                      className="px-3 py-1.5 rounded-lg surface-elevated border border-[var(--border-hairline)] font-arabic text-xl disabled:opacity-30"
                    >
                      {item.text}
                    </button>
                  );
                })}
              </div>
              {quizPicked.length === quizSourceWords.length && quizSourceWords.length > 0 && (
                <p className={`text-xs font-semibold ${quizCorrect ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {quizCorrect ? 'Tebrikler! Tüm kelimeler doğru sırada dizildi.' : 'Bazı kelimelerin sırası farklı; sıfırlayıp tekrar deneyebilirsiniz.'}
                </p>
              )}
            </section>

            {/* Bağlantı (Rabt) Çalışması */}
            <section className="surface-card rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-2xl font-semibold">Bağlantı (Rabt) Geçişleri</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Ayet sonu kelimesi → sonraki ayet başlangıç kelimesi bağlantısını güçlendirin.
              </p>
              <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto">
                {rabtPairs.slice(0, 12).map((p) => (
                  <div key={`${p.fromAyah}-${p.toAyah}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--ink-muted)] tabular-nums">
                      Ayet {p.fromAyah} → {p.toAyah}
                    </span>
                    <div dir="rtl" className="flex items-center gap-2 font-arabic text-xl">
                      <span>{p.endWord}</span>
                      <span className="text-[#C8A96A] text-sm">←</span>
                      <span className="text-[#0F4C3A] dark:text-[#C8A96A]">{p.startWord}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* 114 Sûre Hıfz Isı Haritası */}
          <section className="surface-card rounded-2xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold">114 Sûre Hıfz Isı Haritası</h2>
              <span className="text-xs text-[var(--ink-muted)]">
                Sûre numarasına tıklayarak doğrudan ezbere açabilirsiniz
              </span>
            </div>
            <div className="grid grid-cols-10 sm:grid-cols-12 md:grid-cols-19 gap-1.5">
              {heatmap.map((cell) => {
                const bg =
                  cell.score >= 80
                    ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                    : cell.score >= 40
                    ? 'bg-[#C8A96A]/55 text-[#080B0A]'
                    : cell.score > 0
                    ? 'bg-[#C8A96A]/25 text-[var(--ink-primary)]'
                    : 'surface-elevated text-[var(--ink-muted)]';
                return (
                  <button
                    key={cell.number}
                    type="button"
                    title={`${SURAHS[cell.number - 1]?.nameTurkish}: %${cell.score}`}
                    onClick={() => {
                      setSelectedSurah(cell.number);
                      setSubTab('live');
                    }}
                    className={`h-8 rounded-md text-[11px] font-medium tabular-nums transition-transform hover:scale-105 ${bg}`}
                  >
                    {cell.number}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: TECVİT & MAHREÇ */}
      {subTab === 'tajwid' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold">Aktif Ayette Tecvit İpuçları</h2>
            {tajwidCues.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">Bu ayette otomatik vurgulanan işaret bulunmadı.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {tajwidCues.map((c) => (
                  <div key={`${c.wordIndex}-${c.word}`} className="surface-elevated rounded-xl px-4 py-2.5 flex items-center justify-between gap-2">
                    <span dir="rtl" className="font-arabic text-2xl">{c.word}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {c.rules.map((r) => (
                        <span key={r} className="px-2 py-0.5 rounded bg-[#0F4C3A]/15 dark:bg-[#C8A96A]/20 text-[11px] font-medium text-[#0F4C3A] dark:text-[#C8A96A]">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              <h3 className="font-semibold text-sm">4’lü Koçluk Notu Şablonu (Defterim)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input placeholder="Mahreç notu" value={coachingNote.mahrec} onChange={(e) => setCoachingNote({ ...coachingNote, mahrec: e.target.value })} className="rounded-lg px-3 py-2 surface-elevated" />
                <input placeholder="Nefes / Vakf" value={coachingNote.nefes} onChange={(e) => setCoachingNote({ ...coachingNote, nefes: e.target.value })} className="rounded-lg px-3 py-2 surface-elevated" />
                <input placeholder="Hız / Tempo" value={coachingNote.hiz} onChange={(e) => setCoachingNote({ ...coachingNote, hiz: e.target.value })} className="rounded-lg px-3 py-2 surface-elevated" />
                <input placeholder="Tekrar planı" value={coachingNote.tekrar} onChange={(e) => setCoachingNote({ ...coachingNote, tekrar: e.target.value })} className="rounded-lg px-3 py-2 surface-elevated" />
              </div>
              <button
                type="button"
                onClick={handleSaveCoachingNote}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
              >
                <BookOpen className="w-3.5 h-3.5" /> Koçluk Notunu Defterim’e Kaydet
              </button>
            </div>
          </section>

          <section className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold">Mahreç Haritası</h2>
            <div className="space-y-3">
              {MAHREC_GROUPS.map((g) => (
                <div key={g.region} className="surface-elevated rounded-xl p-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">{g.region}</strong>
                    <span dir="rtl" className="font-arabic text-xl text-[#8C6A2B] dark:text-[#C8A96A]">
                      {g.letters}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{g.tip}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 4: HATA DEFTERİ & RAPOR */}
      {subTab === 'report' && (
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Hata Defteri ve Dışa Aktarım</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Defterim ile senkronize hata kayıtlarını JSON veya metin olarak indirebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => triggerFileDownload(exportMistakesText(mistakes), 'tarteel-hata-defteri.txt', 'text/plain;charset=utf-8')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg surface-elevated text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" /> TXT İndir
              </button>
              <button
                type="button"
                onClick={() => triggerFileDownload(JSON.stringify(mistakes, null, 2), 'tarteel-hata-defteri.json')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" /> JSON İndir
              </button>
              {mistakes.length > 0 && (
                <button
                  type="button"
                  onClick={onClearMistakes}
                  className="px-3 py-1.5 rounded-lg text-xs text-red-500 hover:underline"
                >
                  Temizle
                </button>
              )}
            </div>
          </div>

          {mistakes.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Henüz kayıtlı hata bulunmuyor. Canlı Okuma veya manuel fallback kontrollerinden ekleme yapabilirsiniz.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {mistakes.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSurah(m.surahNumber);
                      setSubTab('live');
                    }}
                    className="text-left flex-1"
                  >
                    <p className="font-semibold text-sm">
                      {m.surahName} Sûresi · {m.ayahNumber}. Ayet
                      {m.wordText && (
                        <span className="ml-2 font-arabic text-base text-[#8C6A2B] dark:text-[#C8A96A]">
                          {m.wordText}
                        </span>
                      )}
                    </p>
                    <p className="text-[var(--ink-muted)]">{m.reason}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMistake(m.id)}
                    aria-label="Hata kaydını sil"
                    className="p-2 rounded-lg hover:bg-red-500/10 text-[var(--ink-muted)] hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
