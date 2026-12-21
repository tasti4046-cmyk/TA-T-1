import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Compass,
  Copy,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  AppStateData,
  CalculationMethod,
  CharityLog,
  DailyPrayerLog,
  DailyPrayerTimes,
  FastingLog,
  KazaState,
  PrayerName,
  ZikrItem,
} from '../types/app';
import {
  CALCULATION_METHOD_INFO,
  PRAYER_LABELS,
  buildPrayerComparisonMatrix,
  calculateDistanceKm,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  generateMonthlyCalendar,
  generateYearlyCalendarCsv,
  getCompassCardinal,
  getKerahatStatus,
  getSahurIftarCountdown,
  getTeheccudWindow,
} from '../utils/prayerTimes';
import {
  calculateFitreAndFidye,
  calculateKazaFromYears,
  calculateZekat,
  computeLast7DaysActivity,
  computePrayerStreak,
  countCompletedDailyPrayers,
  getTotalKazaPrayers,
} from '../utils/worshipMath';
import { triggerFileDownload } from '../utils/storage';
import { HISTORIC_MOSQUES } from '../data/cities';
import { ESMA_UL_HUSNA } from '../data/spiritualLibrary';
import { ABDEST_GUIDES, NAMAZ_STEPS, TESBIHAT_SEQUENCE } from '../data/worshipGuides';
import { PRAYER_RAKATS } from '../data/islamicGlossary';
import { ProgressRing, playTasbihTone, speakArabicOrFallback } from './ui/Shared';

type IbadetSubTab = 'vakitler' | 'kible' | 'zikir' | 'namaz' | 'zekat';

interface IbadetViewProps {
  state: AppStateData;
  now: Date;
  prayerTimes: DailyPrayerTimes;
  initialSubTab?: string;
  onUpdateSettings: (patch: Partial<AppStateData['settings']>) => void;
  onIncrementZikr: (zikrId: string) => void;
  onResetZikr: (zikrId: string) => void;
  onAddCustomZikr: (item: Omit<ZikrItem, 'id' | 'count' | 'totalEver'>) => void;
  onDeleteCustomZikr: (id: string) => void;
  onTogglePrayerLog: (dateISO: string, field: keyof Omit<DailyPrayerLog, 'date'>) => void;
  onUpdateKaza: (kaza: KazaState) => void;
  onAddFasting: (entry: Omit<FastingLog, 'id'>) => void;
  onDeleteFasting: (id: string) => void;
  onAddCharity: (entry: Omit<CharityLog, 'id'>) => void;
  onDeleteCharity: (id: string) => void;
  onAddJournal: (text: string) => void;
  onDeleteJournal: (id: string) => void;
  onToggleFavoriteMosque: (id: string) => void;
  onToggleFavoriteEsma: (num: number) => void;
}

export function IbadetView({
  state,
  now,
  prayerTimes,
  initialSubTab,
  onUpdateSettings,
  onIncrementZikr,
  onResetZikr,
  onAddCustomZikr,
  onDeleteCustomZikr,
  onTogglePrayerLog,
  onUpdateKaza,
  onAddFasting,
  onDeleteFasting,
  onAddCharity,
  onDeleteCharity,
  onAddJournal,
  onDeleteJournal,
  onToggleFavoriteMosque,
  onToggleFavoriteEsma,
}: IbadetViewProps) {
  const allowed: IbadetSubTab[] = ['vakitler', 'kible', 'zikir', 'namaz', 'zekat'];
  const [subTab, setSubTab] = useState<IbadetSubTab>(
    initialSubTab && allowed.includes(initialSubTab as IbadetSubTab)
      ? (initialSubTab as IbadetSubTab)
      : 'vakitler'
  );

  // Confirm calculation method switch
  const [pendingMethod, setPendingMethod] = useState<CalculationMethod | null>(null);
  const [copiedMosqueId, setCopiedMosqueId] = useState<string | null>(null);

  // Qibla compass
  const [heading, setHeading] = useState(0);
  const [calibrationOffset, setCalibrationOffset] = useState(0);
  const [compassLive, setCompassLive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);

  // Zikr state
  const [activeZikrId, setActiveZikrId] = useState(state.zikrs[0]?.id || 'z-subhanallah');
  const [showEsma, setShowEsma] = useState(false);
  const [tesbihatMode, setTesbihatMode] = useState(false);
  const [tesbihatIdx, setTesbihatIdx] = useState(0);
  const [tesbihatCount, setTesbihatCount] = useState(0);
  const [tesbihatDone, setTesbihatDone] = useState(false);
  const [esmaQuery, setEsmaQuery] = useState('');
  const [esmaFavOnly, setEsmaFavOnly] = useState(false);
  const [newZikrTitle, setNewZikrTitle] = useState('');
  const [newZikrTarget, setNewZikrTarget] = useState(33);

  // Kaza / Fasting / Charity / Journal drafts
  const [kazaYears, setKazaYears] = useState(1);
  const [fastDate, setFastDate] = useState(() => now.toISOString().slice(0, 10));
  const [fastType, setFastType] = useState<FastingLog['type']>('nafile');
  const [fastNote, setFastNote] = useState('');
  const [autoDeductKazaFast, setAutoDeductKazaFast] = useState(true);
  const [charityAmount, setCharityAmount] = useState('');
  const [charityCategory, setCharityCategory] = useState<CharityLog['category']>('Sadaka');
  const [charityNote, setCharityNote] = useState('');
  const [journalDraft, setJournalDraft] = useState('');

  // Zekat & Fitre/Fidye calculator state
  const [zekatForm, setZekatForm] = useState({
    cash: 0,
    bankSavings: 0,
    goldGrams: 0,
    silverGrams: 0,
    goldPricePerGram: 3400,
    silverPricePerGram: 42,
    investments: 0,
    receivables: 0,
    debts: 0,
    nisabStandard: 'gold' as 'gold' | 'silver',
  });
  const [fitreForm, setFitreForm] = useState({
    peopleCount: 1,
    fitrePerPerson: 180,
    missedFastDays: 0,
    fidyePerDay: 180,
  });
  const [fitreSavedMsg, setFitreSavedMsg] = useState('');

  const activity7 = useMemo(() => computeLast7DaysActivity(state, now), [state, now]);
  const fitreResult = useMemo(() => calculateFitreAndFidye(fitreForm), [fitreForm]);
  const maxZikr7 = Math.max(10, ...activity7.map((d) => d.zikrs));

  useEffect(() => {
    if (initialSubTab && allowed.includes(initialSubTab as IbadetSubTab)) {
      setSubTab(initialSubTab as IbadetSubTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSubTab]);

  useEffect(() => {
    if (!compassLive || typeof window === 'undefined') return;
    const handler = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha === 'number') {
        setHeading(Math.round((360 - e.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [compassLive]);

  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(state.settings.city.lat, state.settings.city.lon),
    [state.settings.city.lat, state.settings.city.lon]
  );
  const kaabaDistance = useMemo(
    () => calculateDistanceToKaabaKm(state.settings.city.lat, state.settings.city.lon),
    [state.settings.city.lat, state.settings.city.lon]
  );
  const needleRotation = qiblaBearing - heading + calibrationOffset;

  const asrMethod = state.settings.asrMethod || 'standart';

  const monthlyCalendar = useMemo(
    () =>
      generateMonthlyCalendar(
        now.getFullYear(),
        now.getMonth(),
        state.settings.city,
        state.settings.calculationMethod,
        asrMethod
      ),
    [now, state.settings.city, state.settings.calculationMethod, asrMethod]
  );

  const mosquesWithDistance = useMemo(
    () =>
      HISTORIC_MOSQUES.map((m) => ({
        ...m,
        distanceKm: calculateDistanceKm(state.settings.city.lat, state.settings.city.lon, m.lat, m.lon),
      })).sort((a, b) => a.distanceKm - b.distanceKm),
    [state.settings.city.lat, state.settings.city.lon]
  );

  const kerahat = useMemo(() => getKerahatStatus(prayerTimes, now), [prayerTimes, now]);
  const teheccud = useMemo(() => getTeheccudWindow(prayerTimes), [prayerTimes]);
  const sahurIftar = useMemo(() => getSahurIftarCountdown(prayerTimes, now), [prayerTimes, now]);

  const handleUseGpsLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Tarayıcınız konum servisini desteklemiyor.');
      return;
    }
    setGpsBusy(true);
    setGpsStatus('Konum alınıyor...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        onUpdateSettings({
          city: {
            id: 'gps-live',
            city: 'GPS Konumu',
            district: `${lat}, ${lon}`,
            lat,
            lon,
            tzOffset: -new Date().getTimezoneOffset() / 60,
          },
        });
        setGpsStatus(`Kıble açısı canlı GPS koordinatlarına göre güncellendi (${lat}, ${lon}).`);
        setGpsBusy(false);
      },
      (err) => {
        setGpsStatus(
          err.code === err.PERMISSION_DENIED
            ? 'Konum izni reddedildi; seçili şehir kullanılmaya devam ediyor.'
            : 'Konum alınamadı. Lütfen daha sonra tekrar deneyin.'
        );
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayLog: DailyPrayerLog = state.prayerLogs[todayISO] || {
    date: todayISO,
    fajr: false,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
    witr: false,
    duha: false,
    teheccud: false,
  };

  const activeZikr = state.zikrs.find((z) => z.id === activeZikrId) || state.zikrs[0];
  const zekatResult = useMemo(() => calculateZekat(zekatForm), [zekatForm]);

  const comparisonMatrix = useMemo(
    () =>
      buildPrayerComparisonMatrix(
        now,
        state.settings.city,
        state.settings.calculationMethod,
        asrMethod,
        state.settings.prayerOffsetMinutes || 0
      ),
    [now, state.settings.city, state.settings.calculationMethod, asrMethod, state.settings.prayerOffsetMinutes]
  );
  const selectedMethodInfo = CALCULATION_METHOD_INFO[state.settings.calculationMethod];
  const prayerOffsetVal = state.settings.prayerOffsetMinutes || 0;

  const filteredEsma = useMemo(() => {
    const q = esmaQuery.trim().toLowerCase();
    const favs = state.favoriteEsma || [];
    return ESMA_UL_HUSNA.filter((e) => {
      if (esmaFavOnly && !favs.includes(e.number)) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.meaning.toLowerCase().includes(q) ||
        String(e.number) === q
      );
    });
  }, [esmaQuery, esmaFavOnly, state.favoriteEsma]);

  const handleTapZikr = () => {
    playTasbihTone(state.settings.soundOnZikr);
    if (state.settings.vibrateOnZikr && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(25);
    }
    onIncrementZikr(activeZikr.id);
  };

  const handleAddZikr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZikrTitle.trim()) return;
    onAddCustomZikr({
      title: newZikrTitle.trim(),
      arabic: '',
      transliteration: newZikrTitle.trim(),
      meaning: 'Özel kullanıcı zikri',
      target: Math.max(1, Number(newZikrTarget) || 33),
      isCustom: true,
    });
    setNewZikrTitle('');
  };

  const totalCharity = state.charityLogs.reduce((acc, c) => acc + c.amount, 0);
  const prayerOrder: PrayerName[] = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];

  return (
    <div className="space-y-5 animate-view-enter">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
            İbadet · {state.settings.city.city}, {state.settings.city.district}
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">
            Vakitler, Kıble, Zikir ve Takip
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
          {(
            [
              ['vakitler', 'Vakitler'],
              ['kible', 'Kıble'],
              ['zikir', 'Zikirmatik'],
              ['namaz', 'İbadet Defteri'],
              ['zekat', 'Zekât'],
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

      {/* VAKİTLER */}
      {subTab === 'vakitler' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <p className="text-xs text-[var(--ink-muted)]">
                  Aktif profil: {prayerTimes.providerLabel} ·{' '}
                  <span
                    className={
                      selectedMethodInfo.verified
                        ? 'text-[#0F4C3A] dark:text-[#C8A96A] font-medium'
                        : 'text-amber-600 dark:text-amber-400 font-semibold'
                    }
                  >
                    {selectedMethodInfo.verified
                      ? selectedMethodInfo.badgeLabel
                      : `${selectedMethodInfo.badgeLabel} (verified: false)`}
                  </span>
                </p>
                <h2 className="font-display text-2xl font-semibold mt-0.5">
                  {selectedMethodInfo.label}
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  {selectedMethodInfo.description} Profillerin ortalaması alınmaz; seçtiğiniz profilin değerleri doğrudan gösterilir.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg surface-elevated">
                {(['diyanet', 'fazilet', 'astronomik'] as CalculationMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      if (m !== state.settings.calculationMethod) setPendingMethod(m);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                      state.settings.calculationMethod === m
                        ? m === 'astronomik'
                          ? 'bg-amber-700 text-white'
                          : 'bg-[#0F4C3A] text-[#F2EFE9]'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {CALCULATION_METHOD_INFO[m].shortLabel}
                    {!CALCULATION_METHOD_INFO[m].verified ? ' *' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Profil / Yedek / Temkin Uyarı Bandı */}
            {(!selectedMethodInfo.verified || prayerOffsetVal !== 0) && (
              <div
                role="status"
                className={`mb-4 rounded-xl px-4 py-3 border flex items-start gap-2.5 text-xs ${
                  !selectedMethodInfo.verified
                    ? 'bg-amber-500/12 border-amber-500/45 text-[var(--ink-primary)]'
                    : 'bg-[#C8A96A]/12 border-[#C8A96A]/45 text-[var(--ink-primary)]'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-0.5">
                  {!selectedMethodInfo.verified && (
                    <p>
                      <strong>Doğrulanmamış Yedek Profil (verified: false):</strong> Astronomik Yedek (MWL) profili çevrimdışı referans amaçlıdır; ibadet ve iftar vakitlerinde Diyanet veya Fazilet Takvimi ile teyit ediniz.
                    </p>
                  )}
                  {prayerOffsetVal !== 0 && (
                    <p>
                      <strong>Manuel Temkin Aktif:</strong> Tüm vakitlere{' '}
                      <span className="tabular-nums font-semibold">
                        {prayerOffsetVal > 0 ? `+${prayerOffsetVal}` : prayerOffsetVal} dakika
                      </span>{' '}
                      manuel düzeltme uygulanmıştır.
                    </p>
                  )}
                </div>
              </div>
            )}

            {pendingMethod && (
              <div className="mb-5 p-4 rounded-xl bg-[#C8A96A]/15 border border-[#C8A96A]/40 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">
                  Hesaplama kaynağını{' '}
                  <strong>{CALCULATION_METHOD_INFO[pendingMethod].label}</strong> olarak değiştirmeyi
                  onaylıyor musunuz?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingMethod(null)}
                    className="px-3 py-1.5 rounded-lg surface-elevated text-xs"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ calculationMethod: pendingMethod });
                      setPendingMethod(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
                  >
                    Onayla ve Değiştir
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {prayerOrder.map((p) => (
                <div key={p} className="surface-elevated rounded-xl p-4 text-center">
                  <p className="text-xs text-[var(--ink-muted)] mb-1">{PRAYER_LABELS[p]}</p>
                  <p className="font-display text-2xl font-semibold tabular-nums">{prayerTimes[p]}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[var(--ink-muted)]">
              <div className="surface-elevated rounded-xl p-3.5">
                <strong className="text-[var(--ink-primary)] block mb-0.5">Kerahat Durumu</strong>
                {kerahat.reason}
              </div>
              <div className="surface-elevated rounded-xl p-3.5">
                <strong className="text-[var(--ink-primary)] block mb-0.5">Teheccüd ve Cuma</strong>
                Teheccüd: <span className="tabular-nums">{teheccud}</span> · Cuma hatırlatması:{' '}
                {state.settings.fridayReminder ? 'Açık' : 'Kapalı'}
              </div>
            </div>

            {/* Sahur / İftar Live Countdown */}
            <div className="mt-4 surface-elevated rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                    {sahurIftar.phase === 'oruç' ? 'Oruç Takibi · Gündüz Dilimi' : 'Sahur Takibi · Gece Dilimi'}
                  </p>
                  <p className="text-sm font-semibold mt-0.5">
                    {sahurIftar.targetLabel} ({sahurIftar.targetTime})
                  </p>
                </div>
                <p className="font-display text-2xl sm:text-3xl font-semibold tabular-nums text-[#8C6A2B] dark:text-[#C8A96A]">
                  {sahurIftar.countdownText}
                </p>
              </div>
              <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#C8A96A] rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(2, sahurIftar.progressPercent)}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                Dilim ilerlemesi: %{sahurIftar.progressPercent}
              </p>
            </div>

            {/* Manual Temkin (-15 / +15 dk) */}
            <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--ink-muted)] font-medium">Manuel Temkin (-15 / +15 dk):</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        prayerOffsetMinutes: Math.max(-15, prayerOffsetVal - 1),
                      })
                    }
                    aria-label="Vakit temkinini 1 dakika azalt"
                    className="p-1.5 rounded-lg surface-elevated"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-semibold tabular-nums min-w-[52px] text-center">
                    {prayerOffsetVal > 0 ? `+${prayerOffsetVal} dk` : `${prayerOffsetVal} dk`}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        prayerOffsetMinutes: Math.min(15, prayerOffsetVal + 1),
                      })
                    }
                    aria-label="Vakit temkinini 1 dakika artır"
                    className="p-1.5 rounded-lg surface-elevated"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 p-0.5 rounded-lg surface-elevated">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ asrMethod: 'standart' })}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        asrMethod === 'standart' ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      Şâfiî / Standart
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ asrMethod: 'hanefi' })}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        asrMethod === 'hanefi' ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      Hanefî İkindi
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ prayerOffsetMinutes: 0 })}
                    className="text-[var(--ink-muted)] hover:text-[#C8A96A]"
                  >
                    Temkini Sıfırla
                  </button>
                </div>
              </div>
              <input
                type="range"
                aria-label="Manuel temkin kaydırıcısı (-15 ile +15 dakika)"
                min={-15}
                max={15}
                step={1}
                value={prayerOffsetVal}
                onChange={(e) => onUpdateSettings({ prayerOffsetMinutes: Number(e.target.value) })}
                className="w-full accent-[#C8A96A]"
              />
            </div>

            {/* Yan Yana Karşılaştırma ve Dakika Farkı Sütunu */}
            <div className="mt-4 rounded-xl surface-elevated p-4 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm text-[var(--ink-primary)]">
                  Çoklu Kaynak Karşılaştırması ve Dakika Farkı
                </h3>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  Seçili profil: <strong>{selectedMethodInfo.shortLabel}</strong> · Ortalama alınmaz
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left tabular-nums min-w-[600px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                      <th className="py-2 pr-3">Vakit</th>
                      <th className={`py-2 px-2 ${state.settings.calculationMethod === 'diyanet' ? 'text-[#8C6A2B] dark:text-[#C8A96A]' : ''}`}>
                        Diyanet
                      </th>
                      <th className={`py-2 px-2 ${state.settings.calculationMethod === 'fazilet' ? 'text-[#8C6A2B] dark:text-[#C8A96A]' : ''}`}>
                        Fazilet Takvimi
                      </th>
                      <th className={`py-2 px-2 ${state.settings.calculationMethod === 'astronomik' ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                        Astronomik Yedek*
                      </th>
                      <th className="py-2 px-2">Fazilet − Diyanet</th>
                      <th className="py-2 pl-2">Yedek − Seçili</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {comparisonMatrix.rows.map((row) => {
                      const fmtMin = (d: number) => (d === 0 ? '0 dk' : `${d > 0 ? '+' : ''}${d} dk`);
                      return (
                        <tr key={row.prayer}>
                          <td className="py-2 pr-3 font-medium">{row.label}</td>
                          <td className={`py-2 px-2 ${state.settings.calculationMethod === 'diyanet' ? 'font-semibold text-[#8C6A2B] dark:text-[#C8A96A]' : ''}`}>
                            {row.diyanet}
                          </td>
                          <td className={`py-2 px-2 ${state.settings.calculationMethod === 'fazilet' ? 'font-semibold text-[#8C6A2B] dark:text-[#C8A96A]' : ''}`}>
                            {row.fazilet}
                          </td>
                          <td className={`py-2 px-2 ${state.settings.calculationMethod === 'astronomik' ? 'font-semibold text-amber-600 dark:text-amber-400' : ''}`}>
                            {row.astronomik}
                          </td>
                          <td className="py-2 px-2 text-[var(--ink-muted)]">{fmtMin(row.diffFaziletVsDiyanet)}</td>
                          <td className="py-2 pl-2 text-[var(--ink-muted)]">
                            {fmtMin(row.diffAstronomikVsSelected)}
                            {row.maxSpreadMinutes > 0 && (
                              <span className="ml-1.5 text-[10px] opacity-75">
                                (yayılım: {row.maxSpreadMinutes} dk)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                * Astronomik Yedek (MWL) <code>verified: false</code> olarak işaretlenmiştir ve resmî takvimle teyit edilmelidir.
              </p>
            </div>
          </div>

          {/* Monthly Calendar + Yearly CSV Download */}
          <div className="surface-card rounded-2xl p-5 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-display text-2xl font-semibold">
                Aylık İmsakiye ve Vakit Takvimi ({now.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })})
              </h3>
              <button
                type="button"
                onClick={() => {
                  const csv = generateYearlyCalendarCsv(
                    now.getFullYear(),
                    state.settings.city,
                    state.settings.calculationMethod,
                    asrMethod
                  );
                  triggerFileDownload(
                    csv,
                    `imsakiye-${state.settings.city.city.toLowerCase()}-${now.getFullYear()}.csv`,
                    'text/csv;charset=utf-8'
                  );
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium whitespace-nowrap"
              >
                Yıllık Takvim İndir ({now.getFullYear()} CSV)
              </button>
            </div>
            <table className="w-full text-left text-xs tabular-nums min-w-[540px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                  <th className="py-2.5 pr-3">Tarih</th>
                  <th className="py-2.5 px-2">İmsak</th>
                  <th className="py-2.5 px-2">Güneş</th>
                  <th className="py-2.5 px-2">Öğle</th>
                  <th className="py-2.5 px-2">İkindi</th>
                  <th className="py-2.5 px-2">Akşam</th>
                  <th className="py-2.5 pl-2">Yatsı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {monthlyCalendar.map((row) => {
                  const isToday = row.date === todayISO;
                  return (
                    <tr
                      key={row.date}
                      className={isToday ? 'bg-[#0F4C3A]/15 dark:bg-[#0F4C3A]/35 font-semibold' : ''}
                    >
                      <td className="py-2 pr-3">{row.date}</td>
                      <td className="py-2 px-2">{row.imsak}</td>
                      <td className="py-2 px-2">{row.gunes}</td>
                      <td className="py-2 px-2">{row.ogle}</td>
                      <td className="py-2 px-2">{row.ikindi}</td>
                      <td className="py-2 px-2">{row.aksam}</td>
                      <td className="py-2 pl-2">{row.yatsi}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KIBLE & CAMİLER */}
      {subTab === 'kible' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-card rounded-2xl p-6 flex flex-col items-center text-center">
            <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Çevrimdışı Kıble Hesabı</p>
            <h2 className="font-display text-3xl font-semibold mt-1 tabular-nums">
              {qiblaBearing}° {getCompassCardinal(qiblaBearing)}
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
              {state.settings.city.city} → Kâbe-i Muazzama: {kaabaDistance.toLocaleString('tr-TR')} km
            </p>

            {/* SVG Compass */}
            <div className="relative w-64 h-64 my-6">
              <svg viewBox="0 0 240 240" className="w-full h-full">
                <circle cx="120" cy="120" r="108" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2" />
                <circle cx="120" cy="120" r="94" fill="none" stroke="#C8A96A" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="4 6" />
                <text x="120" y="28" textAnchor="middle" fill="#C8A96A" fontSize="14" fontWeight="600">K</text>
                <text x="216" y="125" textAnchor="middle" fill="currentColor" opacity="0.55" fontSize="13">D</text>
                <text x="120" y="222" textAnchor="middle" fill="currentColor" opacity="0.55" fontSize="13">G</text>
                <text x="24" y="125" textAnchor="middle" fill="currentColor" opacity="0.55" fontSize="13">B</text>
                <g transform={`rotate(${needleRotation} 120 120)`} className="transition-transform duration-300">
                  <polygon points="120,34 110,120 130,120" fill="#C8A96A" />
                  <polygon points="120,206 112,120 128,120" fill="currentColor" opacity="0.22" />
                  <circle cx="120" cy="120" r="8" fill="#0F4C3A" stroke="#C8A96A" strokeWidth="2" />
                </g>
              </svg>
            </div>

            <div className="w-full space-y-3 text-left">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCompassLive((v) => !v)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium ${
                      compassLive ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated'
                    }`}
                  >
                    <Compass className="w-4 h-4" />
                    {compassLive ? 'Sensörü Durdur' : 'Cihaz Pusulası'}
                  </button>
                  <button
                    type="button"
                    disabled={gpsBusy}
                    onClick={handleUseGpsLocation}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold disabled:opacity-60"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {gpsBusy ? 'Alınıyor...' : 'GPS Konumu Al'}
                  </button>
                </div>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  Manyetik Sapma / Kalibrasyon: {calibrationOffset > 0 ? `+${calibrationOffset}` : calibrationOffset}°
                </span>
              </div>
              {gpsStatus && (
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{gpsStatus}</p>
              )}
              <input
                type="range"
                aria-label="Pusula kalibrasyon ayarı"
                min={-30}
                max={30}
                value={calibrationOffset}
                onChange={(e) => setCalibrationOffset(Number(e.target.value))}
                className="w-full accent-[#C8A96A]"
              />
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Kamera/AR veya manyetometre izni bulunmayan ortamlarda ibre, çevrimdışı coğrafi koordinat hesabı ({qiblaBearing}° {getCompassCardinal(qiblaBearing)}) ile doğrudan kuzey referanslı çalışır.
              </p>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-2xl font-semibold">Tarihi Camiler Rehberi</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Referans konumlar ve yol tarifi bağlantıları
                </p>
              </div>
              <MapPin className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
            </div>

            <div className="divide-y divide-[var(--border-hairline)] max-h-[420px] overflow-y-auto pr-1">
              {mosquesWithDistance.map((m) => {
                const fav = state.favoriteMosques.includes(m.id);
                const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lon}`;
                return (
                  <div key={m.id} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{m.name}</p>
                      <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                        {m.city}, {m.district} · {m.era} · ~{m.distanceKm.toLocaleString('tr-TR')} km
                      </p>
                      <p className="text-xs text-[var(--ink-muted)] mt-1">{m.note}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(`${m.name} (${m.city}) — ${mapsUrl}`).catch(() => {});
                          setCopiedMosqueId(m.id);
                          window.setTimeout(() => setCopiedMosqueId(null), 1600);
                        }}
                        aria-label={`${m.name} konumunu kopyala`}
                        title={copiedMosqueId === m.id ? 'Kopyalandı' : 'Konum bağlantısını kopyala'}
                        className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Copy className={`w-4 h-4 ${copiedMosqueId === m.id ? 'text-[#C8A96A]' : 'text-[var(--ink-muted)]'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteMosque(m.id)}
                        aria-label={`${m.name} favorile`}
                        className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Bookmark className={`w-4 h-4 ${fav ? 'fill-[#C8A96A] text-[#C8A96A]' : 'text-[var(--ink-muted)]'}`} />
                      </button>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${m.name} yol tarifi`}
                        className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <ExternalLink className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ZİKİRMATİK & ESMA */}
      {subTab === 'zikir' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowEsma(false);
                setTesbihatMode(false);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-medium ${
                !showEsma && !tesbihatMode ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated text-[var(--ink-muted)]'
              }`}
            >
              Dijital Zikirmatik
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEsma(false);
                setTesbihatMode(true);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-medium ${
                !showEsma && tesbihatMode ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated text-[var(--ink-muted)]'
              }`}
            >
              Namaz Tesbihatı (33·33·33)
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEsma(true);
                setTesbihatMode(false);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-medium ${
                showEsma ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated text-[var(--ink-muted)]'
              }`}
            >
              Esmaü’l-Hüsna (99 İsim)
            </button>
          </div>

          {!showEsma && tesbihatMode ? (
            <div className="surface-card rounded-2xl p-6 md:p-8 space-y-5 text-center">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-2xl mx-auto">
                {TESBIHAT_SEQUENCE.map((step, idx) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      setTesbihatIdx(idx);
                      setTesbihatCount(0);
                      setTesbihatDone(false);
                    }}
                    className={`rounded-xl p-2.5 text-xs border transition-colors ${
                      idx === tesbihatIdx && !tesbihatDone
                        ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]'
                        : idx < tesbihatIdx || tesbihatDone
                        ? 'bg-[#C8A96A]/15 border-[#C8A96A]/40'
                        : 'surface-elevated border-transparent text-[var(--ink-muted)]'
                    }`}
                  >
                    <p className="font-semibold truncate">{step.title}</p>
                    <p className="text-[11px] opacity-80 tabular-nums">{step.target}×</p>
                  </button>
                ))}
              </div>
              {(() => {
                const cur = TESBIHAT_SEQUENCE[tesbihatIdx] || TESBIHAT_SEQUENCE[0];
                return (
                  <div className="flex flex-col items-center space-y-3">
                    <p className="font-arabic text-3xl text-[#8C6A2B] dark:text-[#C8A96A]">{cur.arabic}</p>
                    <h3 className="font-display text-3xl font-semibold">
                      {tesbihatDone ? 'Tesbihat Tamamlandı' : cur.title}
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] max-w-md">{cur.meaning}</p>
                    {!tesbihatDone ? (
                      <button
                        type="button"
                        onClick={() => {
                          playTasbihTone(state.settings.soundOnZikr);
                          if (state.settings.vibrateOnZikr && 'vibrate' in navigator) {
                            navigator.vibrate(15);
                          }
                          const next = tesbihatCount + 1;
                          if (next >= cur.target) {
                            if (tesbihatIdx + 1 < TESBIHAT_SEQUENCE.length) {
                              setTesbihatIdx((i) => i + 1);
                              setTesbihatCount(0);
                            } else {
                              setTesbihatCount(cur.target);
                              setTesbihatDone(true);
                            }
                          } else {
                            setTesbihatCount(next);
                          }
                        }}
                        className="relative w-48 h-48 rounded-full flex items-center justify-center active:scale-[0.97] transition-transform"
                      >
                        <ProgressRing value={tesbihatCount} max={cur.target} size={190} stroke={8} />
                        <div className="absolute inset-4 rounded-full bg-[#0F4C3A] text-[#F2EFE9] flex flex-col items-center justify-center">
                          <span className="font-display text-5xl font-semibold tabular-nums">{tesbihatCount}</span>
                          <span className="text-xs text-[#E3D3AD] mt-1 tabular-nums">/ {cur.target}</span>
                        </div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTesbihatIdx(0);
                          setTesbihatCount(0);
                          setTesbihatDone(false);
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8A96A] text-[#080B0A] text-sm font-semibold"
                      >
                        <RotateCcw className="w-4 h-4" /> Yeni Tesbihat Başlat
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : !showEsma ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 surface-card rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-2xl font-semibold">Zikir Listesi</h3>
                <div className="space-y-2">
                  {state.zikrs.map((z) => (
                    <div
                      key={z.id}
                      className={`w-full rounded-xl p-3 border transition-colors flex items-center justify-between gap-2 ${
                        z.id === activeZikr.id
                          ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/50'
                          : 'surface-elevated hover:border-[#C8A96A]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveZikrId(z.id)}
                        className="flex-1 text-left"
                      >
                        <p className="text-sm font-semibold">{z.title}</p>
                        <p className={`text-xs ${z.id === activeZikr.id ? 'text-[#E3D3AD]' : 'text-[var(--ink-muted)]'}`}>
                          Hedef: {z.target} · Toplam: {z.totalEver}
                        </p>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-semibold tabular-nums">
                          {z.count}/{z.target}
                        </span>
                        {z.isCustom && (
                          <button
                            type="button"
                            aria-label={`${z.title} zikrini sil`}
                            onClick={() => {
                              if (activeZikrId === z.id) {
                                const fallback = state.zikrs.find((item) => item.id !== z.id);
                                if (fallback) setActiveZikrId(fallback.id);
                              }
                              onDeleteCustomZikr(z.id);
                            }}
                            className={`p-1 rounded hover:text-red-400 ${
                              z.id === activeZikr.id ? 'text-[#E3D3AD]' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddZikr} className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                  <p className="text-xs font-medium text-[var(--ink-muted)]">Özel Zikir Ekle</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newZikrTitle}
                      onChange={(e) => setNewZikrTitle(e.target.value)}
                      placeholder="Zikir adı"
                      className="flex-1 rounded-lg px-3 py-2 text-xs surface-elevated"
                    />
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={newZikrTarget}
                      onChange={(e) => setNewZikrTarget(Number(e.target.value))}
                      aria-label="Zikir hedefi"
                      className="w-20 rounded-lg px-2 py-2 text-xs surface-elevated tabular-nums"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
                    >
                      Ekle
                    </button>
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7 surface-card rounded-2xl p-6 md:p-8 flex flex-col items-center justify-center text-center">
                {activeZikr.arabic && (
                  <p className="font-arabic text-3xl text-[#8C6A2B] dark:text-[#C8A96A] mb-2">
                    {activeZikr.arabic}
                  </p>
                )}
                <h2 className="font-display text-3xl font-semibold">{activeZikr.title}</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-1 mb-6 max-w-sm">
                  {activeZikr.meaning}
                </p>

                <button
                  type="button"
                  onClick={handleTapZikr}
                  aria-label={`${activeZikr.title} sayacını artır`}
                  className="relative w-52 h-52 rounded-full flex items-center justify-center active:scale-[0.97] transition-transform focus-visible:ring-2 focus-visible:ring-[#C8A96A]"
                >
                  <ProgressRing
                    value={activeZikr.count}
                    max={activeZikr.target}
                    size={204}
                    stroke={9}
                  />
                  <div className="absolute inset-4 rounded-full bg-[#0F4C3A] text-[#F2EFE9] flex flex-col items-center justify-center shadow-lg">
                    <Sparkles className="w-5 h-5 text-[#C8A96A] mb-1" />
                    <span className="font-display text-5xl font-semibold tabular-nums">
                      {activeZikr.count}
                    </span>
                    <span className="text-xs text-[#E3D3AD] mt-1 tabular-nums">
                      / {activeZikr.target}
                    </span>
                  </div>
                </button>

                <div className="mt-6 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onResetZikr(activeZikr.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg surface-elevated text-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Sayacı Sıfırla
                  </button>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    Kümülatif toplam: {activeZikr.totalEver}
                  </span>
                </div>

                {/* 7-day Zikr Activity Chart */}
                <div className="w-full max-w-md mt-6 pt-5 border-t border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="text-[var(--ink-muted)]">Son 7 Gün Zikir Grafiği</span>
                    <span className="font-semibold tabular-nums">
                      {activity7.reduce((s, d) => s + d.zikrs, 0)} zikir
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 items-end h-20">
                    {activity7.map((pt) => {
                      const pct = Math.max(pt.zikrs > 0 ? 14 : 6, Math.round((pt.zikrs / maxZikr7) * 100));
                      return (
                        <div key={pt.iso} className="flex flex-col items-center gap-1 h-full justify-end" title={`${pt.iso}: ${pt.zikrs} zikir`}>
                          <div
                            className={`w-full rounded-t-md transition-all ${pt.zikrs > 0 ? 'bg-[#C8A96A]' : 'bg-black/10 dark:bg-white/10'}`}
                            style={{ height: `${pct}%` }}
                          />
                          <span className="text-[10px] text-[var(--ink-muted)] capitalize">{pt.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={esmaQuery}
                    onChange={(e) => setEsmaQuery(e.target.value)}
                    placeholder="99 isim içinde ara..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl surface-card text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setEsmaFavOnly((v) => !v)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-medium border ${
                    esmaFavOnly ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/40' : 'surface-card text-[var(--ink-muted)]'
                  }`}
                >
                  Favoriler ({(state.favoriteEsma || []).length})
                </button>
              </div>

              {filteredEsma.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)] py-6">Eşleşen Esma bulunamadı.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredEsma.map((esma) => {
                    const isFav = (state.favoriteEsma || []).includes(esma.number);
                    return (
                      <article key={esma.number} className="surface-card rounded-xl p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                              {esma.number}. İsim
                            </span>
                            <h4 className="text-base font-semibold mt-0.5">{esma.name}</h4>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => speakArabicOrFallback(esma.arabic, `${esma.name}. ${esma.meaning}`)}
                              aria-label={`${esma.name} sesli dinle`}
                              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleFavoriteEsma(esma.number)}
                              aria-label={`${esma.name} favorile`}
                              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${isFav ? 'fill-[#C8A96A] text-[#C8A96A]' : 'text-[var(--ink-muted)]'}`}
                              />
                            </button>
                          </div>
                        </div>
                        <p className="font-arabic text-2xl text-[#8C6A2B] dark:text-[#C8A96A] text-right mt-1">
                          {esma.arabic}
                        </p>
                        <p className="text-sm mt-1">{esma.meaning}</p>
                        <p className="text-xs text-[var(--ink-muted)] mt-1">{esma.reflection}</p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* NAMAZ, KAZA, ORUÇ, SADAKA, DEFTER */}
      {subTab === 'namaz' && (() => {
        const last7Days = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const label = d.toLocaleDateString('tr-TR', { weekday: 'short' });
          const prayers = countCompletedDailyPrayers(state.prayerLogs[iso]);
          const zikrs = state.zikrLogs
            .filter((l) => l.date === iso)
            .reduce((acc, item) => acc + item.count, 0);
          return { iso, label, prayers, zikrs };
        });
        const maxZikrDay = Math.max(state.settings.dailyZikrGoal, ...last7Days.map((x) => x.zikrs), 1);

        return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Son 7 Gün İbadet ve Zikir Grafiği */}
          <div className="lg:col-span-2 surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Haftalık İbadet Analizi</p>
                <h3 className="font-display text-2xl font-semibold">Son 7 Gün Namaz ve Zikir Özeti</h3>
              </div>
              <div className="flex items-center gap-4 text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0F4C3A]" /> Farz Namaz (5 üzerinden)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#C8A96A]" /> Zikir (Hedef {state.settings.dailyZikrGoal})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end pt-2">
              {last7Days.map((day) => {
                const prayerPct = Math.round((day.prayers / 5) * 100);
                const zikrPct = Math.min(100, Math.round((day.zikrs / maxZikrDay) * 100));
                return (
                  <div key={day.iso} className="flex flex-col items-center gap-2">
                    <div className="w-full h-24 flex items-end justify-center gap-1.5">
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-[#0F4C3A] transition-all"
                        style={{ height: `${Math.max(day.prayers > 0 ? 12 : 4, prayerPct)}%` }}
                        title={`${day.iso}: ${day.prayers}/5 namaz`}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-[#C8A96A] transition-all"
                        style={{ height: `${Math.max(day.zikrs > 0 ? 12 : 4, zikrPct)}%` }}
                        title={`${day.iso}: ${day.zikrs} zikir`}
                      />
                    </div>
                    <div className="text-center leading-tight">
                      <p className="text-xs font-medium capitalize">{day.label}</p>
                      <p className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                        {day.prayers}/5 · {day.zikrs}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Günlük Namaz Takibi */}
          <div className="surface-card rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-2xl font-semibold">Bugünkü Namaz Takibi</h3>
                {(() => {
                  const streak = computePrayerStreak(state.prayerLogs, now);
                  return (
                    <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {todayISO} · {countCompletedDailyPrayers(todayLog)}/5 farz tamamlandı
                      {streak.streakDays > 0 && (
                        <span className="ml-1.5 text-[#8C6A2B] dark:text-[#C8A96A]">
                          · Seri: {streak.streakDays} gün{streak.graceProtected ? ' (Seri koruma aktif)' : ''}
                        </span>
                      )}
                    </p>
                  );
                })()}
              </div>
              <ProgressRing value={countCompletedDailyPrayers(todayLog)} max={5} label={`${countCompletedDailyPrayers(todayLog)}/5`} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['fajr', 'Sabah'],
                  ['dhuhr', 'Öğle'],
                  ['asr', 'İkindi'],
                  ['maghrib', 'Akşam'],
                  ['isha', 'Yatsı'],
                  ['witr', 'Vitir'],
                  ['duha', 'Kuşluk'],
                  ['teheccud', 'Teheccüd'],
                ] as const
              ).map(([key, label]) => {
                const checked = todayLog[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onTogglePrayerLog(todayISO, key)}
                    className={`min-h-[48px] rounded-xl text-xs font-medium border transition-colors ${
                      checked
                        ? 'bg-[#0F4C3A] text-[#F2EFE9] border-[#C8A96A]/50'
                        : 'surface-elevated hover:border-[#C8A96A]/40'
                    }`}
                  >
                    {label} {checked ? '✓' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kaza Namazı */}
          <div className="surface-card rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-2xl font-semibold">Kaza Namazı Takibi</h3>
                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  Toplam bekleyen kaza: {getTotalKazaPrayers(state.kaza)} vakit · {state.kaza.oruc} gün oruç
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={kazaYears}
                  onChange={(e) => setKazaYears(Math.max(1, Number(e.target.value) || 1))}
                  aria-label="Kaza yılı"
                  className="w-14 rounded-lg px-2 py-1.5 text-xs surface-elevated tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => onUpdateKaza(calculateKazaFromYears(kazaYears, state.kaza.oruc))}
                  className="px-3 py-1.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold whitespace-nowrap"
                >
                  Yıl Hesapla
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  ['sabah', 'Sabah'],
                  ['ogle', 'Öğle'],
                  ['ikindi', 'İkindi'],
                  ['aksam', 'Akşam'],
                  ['yatsi', 'Yatsı'],
                  ['vitir', 'Vitir'],
                  ['oruc', 'Kaza Orucu'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="surface-elevated rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-[var(--ink-muted)]">{label}</p>
                    <p className="text-base font-semibold tabular-nums">{state.kaza[key]}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateKaza({ ...state.kaza, [key]: state.kaza[key] + 1 })}
                      aria-label={`${label} kaza artır`}
                      className="p-1 rounded bg-black/10 dark:bg-white/10"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateKaza({ ...state.kaza, [key]: Math.max(0, state.kaza[key] - 1) })}
                      aria-label={`${label} kaza azalt`}
                      className="p-1 rounded bg-black/10 dark:bg-white/10"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Oruç & Sadaka */}
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-semibold">Oruç Kayıtları</h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                value={fastDate}
                onChange={(e) => setFastDate(e.target.value)}
                className="rounded-lg px-3 py-2 text-xs surface-elevated"
              />
              <select
                value={fastType}
                onChange={(e) => setFastType(e.target.value as FastingLog['type'])}
                className="rounded-lg px-3 py-2 text-xs surface-elevated"
              >
                <option value="ramazan">Ramazan</option>
                <option value="kaza">Kaza</option>
                <option value="nafile">Nafile</option>
              </select>
              <input
                type="text"
                value={fastNote}
                onChange={(e) => setFastNote(e.target.value)}
                placeholder="Not (ör. Pazartesi orucu)"
                className="flex-1 min-w-[120px] rounded-lg px-3 py-2 text-xs surface-elevated"
              />
              <button
                type="button"
                onClick={() => {
                  onAddFasting({ date: fastDate, type: fastType, note: fastNote.trim() });
                  if (fastType === 'kaza' && autoDeductKazaFast && state.kaza.oruc > 0) {
                    onUpdateKaza({ ...state.kaza, oruc: Math.max(0, state.kaza.oruc - 1) });
                  }
                  setFastNote('');
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
              >
                Kaydet
              </button>
            </div>
            {fastType === 'kaza' && (
              <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDeductKazaFast}
                  onChange={(e) => setAutoDeductKazaFast(e.target.checked)}
                  className="accent-[#C8A96A]"
                />
                <span>
                  Kaza orucu bakiyesinden 1 gün otomatik düş (Mevcut: {state.kaza.oruc} gün)
                </span>
              </label>
            )}
            <ul className="divide-y divide-[var(--border-hairline)] max-h-48 overflow-y-auto">
              {state.fastingLogs.length === 0 && (
                <li className="text-xs text-[var(--ink-muted)] py-3">Henüz oruç kaydı yok.</li>
              )}
              {state.fastingLogs.map((f) => (
                <li key={f.id} className="py-2 flex items-center justify-between text-xs">
                  <span>
                    <strong className="tabular-nums">{f.date}</strong> · {f.type} {f.note ? `· ${f.note}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteFasting(f.id)}
                    aria-label="Oruç kaydını sil"
                    className="p-1 text-[var(--ink-muted)] hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Sadaka & İnfak</h3>
              <span className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                Toplam: {totalCharity.toLocaleString('tr-TR')} TL
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={1}
                value={charityAmount}
                onChange={(e) => setCharityAmount(e.target.value)}
                placeholder="Tutar (TL)"
                className="w-28 rounded-lg px-3 py-2 text-xs surface-elevated tabular-nums"
              />
              <select
                value={charityCategory}
                onChange={(e) => setCharityCategory(e.target.value as CharityLog['category'])}
                className="rounded-lg px-3 py-2 text-xs surface-elevated"
              >
                <option value="Sadaka">Sadaka</option>
                <option value="Fitre">Fitre</option>
                <option value="Zekât">Zekât</option>
                <option value="İnfak">İnfak</option>
              </select>
              <input
                type="text"
                value={charityNote}
                onChange={(e) => setCharityNote(e.target.value)}
                placeholder="Açıklama"
                className="flex-1 min-w-[120px] rounded-lg px-3 py-2 text-xs surface-elevated"
              />
              <button
                type="button"
                onClick={() => {
                  const amt = Number(charityAmount);
                  if (!Number.isFinite(amt) || amt <= 0) return;
                  onAddCharity({
                    date: todayISO,
                    amount: amt,
                    currency: 'TRY',
                    category: charityCategory,
                    note: charityNote.trim(),
                  });
                  setCharityAmount('');
                  setCharityNote('');
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
              >
                Ekle
              </button>
            </div>
            <ul className="divide-y divide-[var(--border-hairline)] max-h-48 overflow-y-auto">
              {state.charityLogs.length === 0 && (
                <li className="text-xs text-[var(--ink-muted)] py-3">Henüz sadaka kaydı eklenmedi.</li>
              )}
              {state.charityLogs.map((c) => (
                <li key={c.id} className="py-2 flex items-center justify-between text-xs">
                  <span>
                    <strong className="tabular-nums">{c.amount.toLocaleString('tr-TR')} TL</strong> ·{' '}
                    {c.category} {c.note ? `· ${c.note}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteCharity(c.id)}
                    aria-label="Sadaka kaydını sil"
                    className="p-1 text-[var(--ink-muted)] hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Kişisel İbadet Defteri */}
          <div className="lg:col-span-2 surface-card rounded-2xl p-6 space-y-3">
            <h3 className="font-display text-2xl font-semibold">Kişisel İbadet ve Tefekkür Defteri</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={journalDraft}
                onChange={(e) => setJournalDraft(e.target.value)}
                placeholder="Bugünün muhasebesini, şükür ve dua notlarınızı yazın..."
                className="flex-1 rounded-xl p-3 text-sm surface-elevated"
              />
              <button
                type="button"
                onClick={() => {
                  if (!journalDraft.trim()) return;
                  onAddJournal(journalDraft.trim());
                  setJournalDraft('');
                }}
                className="px-5 py-2.5 rounded-xl bg-[#C8A96A] text-[#080B0A] text-sm font-semibold self-end"
              >
                Deftere Kaydet
              </button>
            </div>
            <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto">
              {state.worshipJournal.length === 0 && (
                <p className="text-xs text-[var(--ink-muted)] py-3">Henüz defter notu eklenmedi.</p>
              )}
              {state.worshipJournal.slice(0, 25).map((j) => (
                <div key={j.id} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                  <div>
                    <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums mb-0.5">
                      {new Date(j.date).toLocaleDateString('tr-TR')}
                    </p>
                    <p>{j.text}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Defter notunu sil"
                    onClick={() => onDeleteJournal(j.id)}
                    className="p-1.5 text-[var(--ink-muted)] hover:text-red-500 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Collapsible Prayer Rakat Quick Guide */}
          <details className="lg:col-span-2 surface-card rounded-2xl p-5">
            <summary className="font-display text-xl font-semibold cursor-pointer">
              Namaz Rekâtları Hızlı Rehberi (10 Namaz)
            </summary>
            <div className="overflow-x-auto mt-3">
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
            </div>
          </details>

          {/* Collapsible Abdest, Gusül, Teyemmüm & Adım Adım Namaz Guide */}
          <details className="lg:col-span-2 surface-card rounded-2xl p-5">
            <summary className="font-display text-xl font-semibold cursor-pointer">
              Abdest, Gusül, Teyemmüm ve Adım Adım Namaz Rehberi
            </summary>
            <div className="mt-4 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ABDEST_GUIDES.map((g) => (
                  <div key={g.id} className="rounded-xl p-4 surface-elevated space-y-2">
                    <div>
                      <h4 className="text-sm font-semibold">{g.title}</h4>
                      <p className="text-[11px] text-[var(--ink-muted)]">{g.subtitle}</p>
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {g.items.map((it) => (
                        <li key={it.label}>
                          <strong className="text-[#8C6A2B] dark:text-[#C8A96A]">{it.label}:</strong>{' '}
                          <span className="text-[var(--ink-muted)]">{it.detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h4 className="font-display text-lg font-semibold">Namazın Temel Rükünleri (Adım Adım)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  {NAMAZ_STEPS.map((s) => (
                    <div key={s.step} className="rounded-xl p-3 surface-elevated space-y-1">
                      <p className="text-[#8C6A2B] dark:text-[#C8A96A] font-semibold tabular-nums">
                        {s.step}. {s.title}
                      </p>
                      <p className="text-[var(--ink-muted)] leading-relaxed">{s.summary}</p>
                      <p className="italic text-[11px] pt-1">{s.zikr}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </details>
        </div>
        );
      })()}

      {/* ZEKAT */}
      {subTab === 'zekat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-semibold">Zekât Hesaplama</h3>
              <div className="flex gap-1 p-1 rounded-lg surface-elevated">
                {(['gold', 'silver'] as const).map((std) => (
                  <button
                    key={std}
                    type="button"
                    onClick={() => setZekatForm((f) => ({ ...f, nisabStandard: std }))}
                    className={`px-3 py-1 text-xs rounded-md ${
                      zekatForm.nisabStandard === std ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {std === 'gold' ? 'Altın Nisabı (80.18g)' : 'Gümüş Nisabı (561.2g)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  ['cash', 'Nakit Para (TL)'],
                  ['bankSavings', 'Banka Birikimi (TL)'],
                  ['goldGrams', 'Altın Miktarı (gram)'],
                  ['goldPricePerGram', 'Altın Gram Fiyatı (TL)'],
                  ['silverGrams', 'Gümüş Miktarı (gram)'],
                  ['silverPricePerGram', 'Gümüş Gram Fiyatı (TL)'],
                  ['investments', 'Yatırım / Ticaret Malı (TL)'],
                  ['receivables', 'Tahsil Edilecek Alacaklar (TL)'],
                  ['debts', 'Vadesi Gelmiş Borçlar (TL)'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="space-y-1">
                  <span className="text-[var(--ink-muted)]">{label}</span>
                  <input
                    type="number"
                    min={0}
                    value={zekatForm[field]}
                    onChange={(e) =>
                      setZekatForm((f) => ({ ...f, [field]: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 surface-card rounded-2xl p-6 flex flex-col justify-between">
            <div className="space-y-4">
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Hesaplama Özeti</p>
              <div className="space-y-2 text-sm tabular-nums">
                <div className="flex justify-between py-2 border-b border-[var(--border-hairline)]">
                  <span className="text-[var(--ink-muted)]">Toplam Varlık</span>
                  <strong>{zekatResult.totalAssets.toLocaleString('tr-TR')} TL</strong>
                </div>
                <div className="flex justify-between py-2 border-b border-[var(--border-hairline)]">
                  <span className="text-[var(--ink-muted)]">Borç Düşülmüş Net</span>
                  <strong>{zekatResult.netWealth.toLocaleString('tr-TR')} TL</strong>
                </div>
                <div className="flex justify-between py-2 border-b border-[var(--border-hairline)]">
                  <span className="text-[var(--ink-muted)]">Nisap Eşiği</span>
                  <strong>{zekatResult.nisabThreshold.toLocaleString('tr-TR')} TL</strong>
                </div>
              </div>

              <div className="rounded-xl p-4 surface-elevated">
                <p className="text-xs text-[var(--ink-muted)] mb-1">
                  {zekatResult.isEligible ? 'Ödenmesi Gereken Zekât (%2,5)' : 'Durum'}
                </p>
                <p className="font-display text-3xl font-semibold text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
                  {zekatResult.isEligible
                    ? `${zekatResult.zekatAmount.toLocaleString('tr-TR')} TL`
                    : 'Nisap altında'}
                </p>
              </div>
            </div>
            <p className="text-xs text-[var(--ink-muted)] mt-4">
              Not: Güncel altın/gümüş gram fiyatlarını kendi piyasa bilginize göre güncelleyebilirsiniz. Kesin fıkhi durum için yetkili bir müftülüğe danışın.
            </p>
          </div>

          {/* Fitre & Fidye Calculator */}
          <div className="lg:col-span-12 surface-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-semibold">Fitre (Fıtır Sadakası) ve Fidye Hesaplayıcı</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Birim tutarı kendi bulunduğunuz yılın Diyanet asgari fitre miktarına göre güncelleyebilirsiniz.
                </p>
              </div>
              {fitreResult.grandTotal > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onAddCharity({
                      date: todayISO,
                      amount: fitreResult.grandTotal,
                      currency: 'TRY',
                      category: 'Fitre',
                      note: `${fitreForm.peopleCount} kişi fitre / ${fitreForm.missedFastDays} gün fidye`,
                    });
                    setFitreSavedMsg('Sadaka ve infak defterine kaydedildi.');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
                >
                  Sadaka Defterine Aktar
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--ink-muted)]">Aile / Kişi Sayısı</span>
                <input
                  type="number"
                  min={0}
                  value={fitreForm.peopleCount}
                  onChange={(e) => setFitreForm((f) => ({ ...f, peopleCount: Number(e.target.value) || 0 }))}
                  className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--ink-muted)]">Kişi Başı Fitre (TL)</span>
                <input
                  type="number"
                  min={0}
                  value={fitreForm.fitrePerPerson}
                  onChange={(e) => setFitreForm((f) => ({ ...f, fitrePerPerson: Number(e.target.value) || 0 }))}
                  className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--ink-muted)]">Tutulamayan Oruç (gün)</span>
                <input
                  type="number"
                  min={0}
                  value={fitreForm.missedFastDays}
                  onChange={(e) => setFitreForm((f) => ({ ...f, missedFastDays: Number(e.target.value) || 0 }))}
                  className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--ink-muted)]">Günlük Fidye (TL)</span>
                <input
                  type="number"
                  min={0}
                  value={fitreForm.fidyePerDay}
                  onChange={(e) => setFitreForm((f) => ({ ...f, fidyePerDay: Number(e.target.value) || 0 }))}
                  className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm tabular-nums">
              <div className="rounded-xl p-3.5 surface-elevated flex justify-between items-center">
                <span className="text-xs text-[var(--ink-muted)]">Toplam Fitre</span>
                <strong>{fitreResult.totalFitre.toLocaleString('tr-TR')} TL</strong>
              </div>
              <div className="rounded-xl p-3.5 surface-elevated flex justify-between items-center">
                <span className="text-xs text-[var(--ink-muted)]">Toplam Fidye</span>
                <strong>{fitreResult.totalFidye.toLocaleString('tr-TR')} TL</strong>
              </div>
              <div className="rounded-xl p-3.5 bg-[#0F4C3A] text-[#F2EFE9] flex justify-between items-center">
                <span className="text-xs text-[#E3D3AD]">Genel Toplam</span>
                <strong>{fitreResult.grandTotal.toLocaleString('tr-TR')} TL</strong>
              </div>
            </div>
            {fitreSavedMsg && (
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{fitreSavedMsg}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
