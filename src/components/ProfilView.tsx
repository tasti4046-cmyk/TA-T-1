import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  Bell,
  Copy,
  Download,
  HelpCircle,
  Moon,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppStateData, CalculationMethod, NavTab } from '../types/app';
import { CITIES } from '../data/cities';
import { CALCULATION_METHOD_INFO } from '../utils/prayerTimes';
import {
  STORAGE_KEY,
  STORAGE_SCHEMA_VERSION,
  exportStateAsJson,
  triggerFileDownload,
} from '../utils/storage';
import { computeLast7DaysActivity, computePersonalBadges } from '../utils/worshipMath';
import {
  buildQrSafeSyncCode,
  decodeDeviceSyncCode,
  type DeviceSyncPayload,
} from '../utils/syncCode';
import {
  idbClearAll,
  idbClearStore,
  idbGetQuotaReport,
  type IdbQuotaReport,
  type IdbStoreName,
} from '../utils/idbCache';
import { formatFileSize } from '../utils/apkTools';
import { PWAInstallButton } from './ui/PWAInstallButton';

interface ProfilViewProps {
  state: AppStateData;
  onUpdateSettings: (patch: Partial<AppStateData['settings']>) => void;
  onImportState: (rawJson: string) => boolean;
  onApplySyncPayload: (payload: DeviceSyncPayload) => void;
  onNavigate: (tab: NavTab) => void;
  onResetAll: () => void;
  onOpenAdmin: () => void;
  onOpenOutageMode: () => void;
}

export function ProfilView({
  state,
  onUpdateSettings,
  onImportState,
  onApplySyncPayload,
  onNavigate,
  onResetAll,
  onOpenAdmin,
  onOpenOutageMode,
}: ProfilViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingMethod, setPendingMethod] = useState<CalculationMethod | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [feedbackCategory, setFeedbackCategory] = useState('Öneri');
  const [feedbackStatus, setFeedbackStatus] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [notifStatus, setNotifStatus] = useState('');
  const [syncInput, setSyncInput] = useState('');
  const [syncStatus, setSyncStatus] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [idbReport, setIdbReport] = useState<IdbQuotaReport | null>(null);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileRole, setNewProfileRole] = useState<'Yetiskin' | 'Cocuk' | 'Hafiz'>('Yetiskin');
  const notifSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    notifSupported ? Notification.permission : 'unsupported'
  );

  const refreshIdbQuota = () => {
    idbGetQuotaReport().then(setIdbReport).catch(() => {});
  };

  useEffect(() => {
    refreshIdbQuota();
  }, []);

  const { fullCode: syncCode, qrCode: qrSafeSyncCode, isCompactQr } = useMemo(
    () => buildQrSafeSyncCode(state),
    [state]
  );

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrSafeSyncCode, {
      width: 196,
      margin: 1,
      color: { dark: '#0F4C3A', light: '#F7F3EB' },
      errorCorrectionLevel: 'L',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrSafeSyncCode]);

  const activity7 = useMemo(() => computeLast7DaysActivity(state), [state]);
  const badges = useMemo(() => computePersonalBadges(state), [state]);
  const earnedCount = badges.filter((b) => b.earned).length;
  const maxZikr7 = Math.max(10, ...activity7.map((d) => d.zikrs));
  const storageKb = useMemo(() => {
    try {
      return (new Blob([JSON.stringify(state)]).size / 1024).toFixed(1);
    } catch {
      return '—';
    }
  }, [state]);

  const handleRequestNotification = async () => {
    if (!notifSupported) {
      setNotifStatus('Bu tarayıcı bildirim API’sini desteklemiyor.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        new Notification('Gönüllere Şifa', {
          body: 'Tarayıcı bildirimleri etkinleştirildi. Arka plan ezan push bildirimleri yerel mobil sürümde yer alacaktır.',
        });
        setNotifStatus('Bildirim izni verildi ve test bildirimi gönderildi.');
      } else {
        setNotifStatus('Bildirim izni verilmedi. Tarayıcı site ayarlarından değiştirebilirsiniz.');
      }
    } catch {
      setNotifStatus('Bildirim izni alınırken hata oluştu.');
    }
  };

  const handleExport = () => {
    const json = exportStateAsJson(state);
    triggerFileDownload(json, `gonullere-sifa-yedek-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportState(String(reader.result || ''));
      setImportStatus(ok ? 'Yedek başarıyla geri yüklendi.' : 'Geçersiz yedek dosyası.');
    };
    reader.readAsText(file);
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (feedbackMsg.trim().length < 3) return;
    setFeedbackStatus('Gönderiliyor...');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: state.settings.displayName,
          category: feedbackCategory,
          message: feedbackMsg.trim(),
        }),
      });
      if (!res.ok) throw new Error();
      setFeedbackMsg('');
      setFeedbackStatus('Geri bildiriminiz yönetim paneline iletildi. Teşekkür ederiz.');
    } catch {
      setFeedbackStatus('Gönderilemedi. Sunucu bağlantısını kontrol edin.');
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
            Profil, Tercihler ve Veri Yönetimi
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">
            {state.settings.displayName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenOutageMode}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold hover:bg-[#D8BC83] whitespace-nowrap shrink-0"
          >
            Kesinti / Afet Modu
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg surface-card hover:border-[#C8A96A]/50 text-sm font-medium whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
            Yönetim Paneli
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 7-day Activity Chart */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <div>
            <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">Son 7 Günlük Özet</p>
            <h2 className="font-display text-2xl font-semibold">Manevi İlerleme Grafiği</h2>
          </div>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[var(--ink-muted)]">Günlük Farz Namaz (5 üzerinden)</span>
                <strong className="tabular-nums">{activity7.reduce((s, d) => s + d.prayers, 0)} / 35</strong>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-16">
                {activity7.map((pt) => (
                  <div key={`p-${pt.iso}`} className="flex flex-col items-center gap-1 h-full justify-end" title={`${pt.iso}: ${pt.prayers}/5 vakit`}>
                    <div
                      className={`w-full rounded-t-md ${pt.prayers > 0 ? 'bg-[#0F4C3A]' : 'bg-black/10 dark:bg-white/10'}`}
                      style={{ height: `${Math.max(pt.prayers > 0 ? 18 : 8, Math.round((pt.prayers / 5) * 100))}%` }}
                    />
                    <span className="text-[10px] text-[var(--ink-muted)] capitalize">{pt.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[var(--ink-muted)]">Günlük Zikir Adedi</span>
                <strong className="tabular-nums">{activity7.reduce((s, d) => s + d.zikrs, 0)} zikir</strong>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-16">
                {activity7.map((pt) => (
                  <div key={`z-${pt.iso}`} className="flex flex-col items-center gap-1 h-full justify-end" title={`${pt.iso}: ${pt.zikrs} zikir`}>
                    <div
                      className={`w-full rounded-t-md ${pt.zikrs > 0 ? 'bg-[#C8A96A]' : 'bg-black/10 dark:bg-white/10'}`}
                      style={{ height: `${Math.max(pt.zikrs > 0 ? 18 : 8, Math.round((pt.zikrs / maxZikr7) * 100))}%` }}
                    />
                    <span className="text-[10px] text-[var(--ink-muted)] capitalize">{pt.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap justify-between gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
              <span>Favori: {state.bookmarks.length} · Not: {state.notes.length}</span>
              <span>Yerel veri: ~{storageKb} KB</span>
            </div>
          </div>
        </div>

        {/* Spiritual Badges */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
              <h2 className="font-display text-2xl font-semibold">Kişisel Başarı Rozetleri</h2>
            </div>
            <span className="text-xs font-semibold text-[#8C6A2B] dark:text-[#C8A96A] tabular-nums">
              {earnedCount} / {badges.length} açıldı
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {badges.map((b) => (
              <div
                key={b.id}
                className={`rounded-xl p-3 border text-xs flex flex-col justify-between gap-1.5 ${
                  b.earned
                    ? 'bg-[#0F4C3A]/15 border-[#C8A96A]/50'
                    : 'surface-elevated border-transparent opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">{b.title}</strong>
                  <span className={`tabular-nums text-[11px] font-medium ${b.earned ? 'text-[#8C6A2B] dark:text-[#C8A96A]' : 'text-[var(--ink-muted)]'}`}>
                    {b.earned ? 'Kazanıldı' : `${b.current}/${b.target}`}
                  </span>
                </div>
                <p className="text-[var(--ink-muted)]">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Personal & Location Settings */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold">Kişisel Ayarlar</h2>

          <label className="block space-y-1">
            <span className="text-xs text-[var(--ink-muted)]">Hitap / Kullanıcı Adı</span>
            <input
              type="text"
              value={state.settings.displayName}
              onChange={(e) => onUpdateSettings({ displayName: e.target.value })}
              className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[var(--ink-muted)]">Şehir ve İlçe (Namaz & Kıble)</span>
            <select
              value={state.settings.city.id}
              onChange={(e) => {
                const found = CITIES.find((c) => c.id === e.target.value);
                if (found) onUpdateSettings({ city: found });
              }}
              className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
            >
              {CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.city} — {c.district}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1">
            <span className="text-xs text-[var(--ink-muted)]">Vakit Hesaplama Kaynağı</span>
            <div className="flex gap-1 p-1 rounded-lg surface-elevated">
              {(['diyanet', 'fazilet', 'astronomik'] as CalculationMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    if (m !== state.settings.calculationMethod) setPendingMethod(m);
                  }}
                  className={`flex-1 py-2 text-xs font-medium rounded-md ${
                    state.settings.calculationMethod === m
                      ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {CALCULATION_METHOD_INFO[m].shortLabel}
                </button>
              ))}
            </div>
            {pendingMethod && (
              <div className="mt-2 p-3 rounded-lg bg-[#C8A96A]/15 border border-[#C8A96A]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  {CALCULATION_METHOD_INFO[pendingMethod].label} seçilsin mi?
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingMethod(null)}
                    className="px-2.5 py-1 rounded surface-elevated"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ calculationMethod: pendingMethod });
                      setPendingMethod(null);
                    }}
                    className="px-2.5 py-1 rounded bg-[#0F4C3A] text-[#F2EFE9]"
                  >
                    Onayla
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <label className="space-y-1">
              <span className="text-xs text-[var(--ink-muted)]">Günlük Zikir Hedefi</span>
              <input
                type="number"
                min={10}
                max={5000}
                value={state.settings.dailyZikrGoal}
                onChange={(e) =>
                  onUpdateSettings({ dailyZikrGoal: Math.max(10, Number(e.target.value) || 100) })
                }
                className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-[var(--ink-muted)]">Vakit Öncesi Hatırlatma (dk)</span>
              <input
                type="number"
                min={5}
                max={60}
                value={state.settings.azanReminderMinutes}
                onChange={(e) =>
                  onUpdateSettings({ azanReminderMinutes: Math.max(5, Number(e.target.value) || 15) })
                }
                className="w-full rounded-lg px-3 py-2 text-sm surface-elevated tabular-nums"
              />
            </label>
          </div>
        </section>

        {/* Appearance & Preferences */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold">Görünüm ve Tercihler</h2>

          <div className="space-y-2 py-2 border-b border-[var(--border-hairline)]">
            <div>
              <p className="text-sm font-medium">Tema Modu</p>
              <p className="text-xs text-[var(--ink-muted)]">
                {state.settings.theme === 'oled'
                  ? 'Saf OLED Siyah (#000000)'
                  : state.settings.theme === 'dark'
                  ? 'Koyu Zümrüt & Antrasit'
                  : 'Açık Krem & Kum Beji'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl surface-elevated">
              {(
                [
                  ['dark', 'Zümrüt Koyu', Moon],
                  ['oled', 'OLED Siyah', Moon],
                  ['light', 'Açık Krem', Sun],
                ] as const
              ).map(([mode, label, Icon]) => {
                const active = state.settings.theme === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: mode })}
                    aria-pressed={active}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {[
            ['soundOnZikr', 'Zikirmatik sesi', 'Tıklamalarda hafif sesli geri bildirim'],
            ['vibrateOnZikr', 'Zikirmatik titreşimi', 'Desteklenen cihazlarda dokunsal geri bildirim'],
            ['fridayReminder', 'Cuma namazı hatırlatması', 'Cuma günleri namaz öncesi özet'],
            ['teheccudReminder', 'Teheccüd vakti gösterimi', 'Gecenin son üçte bir dilimi'],
            ['useLivePrayerApi', 'Canlı namaz vakti eşitlemesi', 'Çevrimdışıyken yerel hesap kullanılır'],
            ['wifiOnlyDownload', 'Sadece Wi-Fi üzerinden indir', 'Hücresel veride yüksek boyutlu sûre/APK indirmeyi uyarır'],
            ['rtlPreview', 'Anlık Arapça RTL arayüz önizleme', 'Arayüz yerleşimini sağdan sola (RTL) çevirir'],
            ['reducedMotion', 'Hareketi azalt', 'Sayfa ve kart geçiş animasyonlarını kapatır'],
            ['highContrast', 'Yüksek kontrast', 'Metin ve kenarlık belirginliğini artırır'],
          ].map(([key, title, desc]) => {
            const checked = Boolean(state.settings[key as keyof AppStateData['settings']]);
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-4 py-1.5 border-b border-[var(--border-hairline)] last:border-b-0"
              >
                <div>
                  <p className="text-sm font-medium">{title}</p>
                  <p className="text-xs text-[var(--ink-muted)]">{desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ [key]: !checked } as Partial<AppStateData['settings']>)
                  }
                  aria-pressed={checked}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    checked ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated text-[var(--ink-muted)]'
                  }`}
                >
                  {checked ? 'Açık' : 'Kapalı'}
                </button>
              </div>
            );
          })}

          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--ink-muted)]">Uygulama Dili & Yönü</span>
            <div className="flex gap-1 p-1 rounded-lg surface-elevated">
              {([
                ['tr', 'TR (LTR)'],
                ['en', 'EN (LTR)'],
                ['ar', 'AR (RTL)'],
              ] as const).map(([loc, lbl]) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ locale: loc, rtlPreview: loc === 'ar' })
                  }
                  className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                    (state.settings.locale || 'tr') === loc
                      ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Tarayıcı Bildirim İzni</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Durum:{' '}
                  {notifPermission === 'granted'
                    ? 'İzin verildi'
                    : notifPermission === 'denied'
                    ? 'Engellendi'
                    : notifPermission === 'unsupported'
                    ? 'Desteklenmiyor'
                    : 'Henüz sorulmadı'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRequestNotification}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                {notifPermission === 'granted' ? 'Test Bildirimi Gönder' : 'İzin İste'}
              </button>
            </div>
            {notifStatus && (
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{notifStatus}</p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <label className="space-y-1 text-xs">
                <span className="text-[var(--ink-muted)]">Sessiz Saat Başlangıç</span>
                <input
                  type="time"
                  value={state.settings.quietHoursStart || '23:00'}
                  onChange={(e) => onUpdateSettings({ quietHoursStart: e.target.value })}
                  className="w-full rounded-lg px-2.5 py-1.5 surface-elevated tabular-nums"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--ink-muted)]">Sessiz Saat Bitiş</span>
                <input
                  type="time"
                  value={state.settings.quietHoursEnd || '06:00'}
                  onChange={(e) => onUpdateSettings({ quietHoursEnd: e.target.value })}
                  className="w-full rounded-lg px-2.5 py-1.5 surface-elevated tabular-nums"
                />
              </label>
            </div>
            {state.notificationLog && state.notificationLog.length > 0 && (
              <details className="pt-2 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--ink-muted)] hover:text-[#C8A96A]">
                  Bildirim Geçmişi ({state.notificationLog.length})
                </summary>
                <div className="mt-2 divide-y divide-[var(--border-hairline)] max-h-36 overflow-y-auto">
                  {state.notificationLog.slice(0, 10).map((n) => (
                    <div key={n.id} className="py-1.5">
                      <p className="font-medium">{n.title}</p>
                      <p className="text-[var(--ink-muted)]">{n.body}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </section>

        {/* Data Export / Import / Reset */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold">Veri Yedekleme ve Gizlilik</h2>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            Favorileriniz, notlarınız, hatim ilerlemeniz, zikir geçmişiniz ve ibadet kayıtlarınız cihazınızda kalıcı olarak saklanır. Dilediğiniz zaman JSON olarak dışa aktarabilir veya geri yükleyebilirsiniz.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
            >
              <Download className="w-4 h-4" /> Verilerimi İndir (JSON)
            </button>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg surface-elevated text-xs font-medium cursor-pointer">
              <Upload className="w-4 h-4" /> Yedek Yükle
              <input type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
            </label>
          </div>
          {importStatus && <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{importStatus}</p>}
          <p className="text-[11px] text-[var(--ink-muted)] font-mono">
            Anahtar: {STORAGE_KEY} · Şema v{STORAGE_SCHEMA_VERSION}
          </p>

          {/* Cihaz Eşitleme Kodu & QR */}
          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <QrCode className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
                Cihaz Eşitleme Kodu ve QR (Çevrimdışı)
              </div>
              <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                {state.notes.length} not · {state.bookmarks.length} ayraç · {state.communityItems.filter((c) => c.joined).length} halka
              </span>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Tam <code>GS2:</code> kodu ayarları, hatimi, notları, ayraçları, görevleri ve okuma halkası katılımlarını taşır.
              {isCompactQr ? ' Veri yoğunluğu nedeniyle QR kod çekirdek ayarları taşır; tüm not ve ayraçlar için “Tam Kodu Kopyala”yı kullanın.' : ''}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Gönüllere Şifa cihaz eşitleme QR kodu"
                  className="w-28 h-28 rounded-xl border border-[#C8A96A]/45 shrink-0 bg-[#F7F3EB]"
                />
              )}
              <div className="flex-1 space-y-2 w-full">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(syncCode).catch(() => {});
                      setSyncStatus('Tam GS2 eşitleme kodu panoya kopyalandı (notlar, ayraçlar ve okuma halkası dahil).');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" /> Tam Kodu Kopyala
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={syncInput}
                  onChange={(e) => setSyncInput(e.target.value)}
                  placeholder="Başka cihazdan alınan GS2:... eşitleme kodunu yapıştırın"
                  className="w-full rounded-lg p-2 text-[11px] font-mono surface-elevated"
                />
                <button
                  type="button"
                  onClick={() => {
                    const decoded = decodeDeviceSyncCode(syncInput);
                    if (!decoded) {
                      setSyncStatus('Geçersiz eşitleme kodu (GS2:... bekleniyor).');
                      return;
                    }
                    onApplySyncPayload(decoded);
                    setSyncInput('');
                    setSyncStatus('Eşitleme kodu uygulandı (ayarlar, notlar, ayraçlar ve okuma halkası birleştirildi).');
                  }}
                  className="px-3 py-1.5 rounded-lg surface-elevated text-xs font-medium"
                >
                  Eşitleme Kodunu Uygula
                </button>
                {syncStatus && <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A]">{syncStatus}</p>}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)]">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 text-xs text-red-500 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Tüm Yerel Verileri ve Hesabı Sıfırla
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-red-500">Emin misiniz? Bu işlem geri alınamaz.</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1 rounded bg-red-600 text-white text-xs"
                >
                  Evet, Sıfırla
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 rounded surface-elevated text-xs"
                >
                  Vazgeç
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Feedback Form */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold">Geri Bildirim Gönder</h2>
          <form onSubmit={handleFeedbackSubmit} className="space-y-3">
            <select
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm surface-elevated"
            >
              <option value="Öneri">Öneri</option>
              <option value="İçerik / Kaynak Bildirimi">İçerik / Kaynak Bildirimi</option>
              <option value="Hata Bildirimi">Hata Bildirimi</option>
            </select>
            <textarea
              rows={3}
              value={feedbackMsg}
              onChange={(e) => setFeedbackMsg(e.target.value)}
              placeholder="Görüş veya kaynak önerinizi yazın..."
              className="w-full rounded-lg p-3 text-sm surface-elevated"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-sm font-semibold"
            >
              Gönder
            </button>
            {feedbackStatus && (
              <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{feedbackStatus}</p>
            )}
          </form>
        </section>
      </div>

      {/* Transparent Service Integrations Disclosure */}
      <section className="surface-card rounded-2xl p-6">
        <h2 className="font-display text-2xl font-semibold mb-3">
          Entegrasyon ve Servis Şeffaflığı
        </h2>
        <div className="divide-y divide-[var(--border-hairline)] text-sm">
          {[
            ['Namaz Vakitleri & Kıble', 'Aktif — Gerçek astronomik hesap (Diyanet / Fazilet / MWL) + isteğe bağlı AlAdhan API eşitlemesi.'],
            ["Kur'an-ı Kerim & Meal", 'Aktif — AlQuran.cloud Uthmani metni ve Türkçe mealler + çevrimdışı doğrulanmış çekirdek arşiv.'],
            ['Sesli Kur’an Oynatma', 'Aktif — Islamic Network CDN MP3 akışı (kâri, hız, tekrar ve uyku zamanlayıcısı).'],
            ['Yapay Zekâ İslami Asistan', 'Aktif — Sunucu taraflı Gemini Interactions API (GEMINI_API_KEY tanımlandığında canlı çalışır).'],
            ['Yönetim Paneli API', 'Aktif — Sunucu taraflı scrypt şifre doğrulama ve rol bazlı oturum belirteci.'],
            ['PWA & Çevrimdışı Çalışma', 'Aktif — public/manifest.json, PNG/SVG ikonlar ve Workbox service worker ile ana ekrana eklenebilir ve çevrimdışı önbellekle çalışır.'],
            ['Android APK (Capacitor + CI)', 'Yapılandırma hazır — capacitor.config.ts ve .github/workflows/build-apk.yml eklendi; android/ klasörü GitHub Actions sırasında üretilip senkronize edilir.'],
            ['Uzak Bulut Veritabanı & OAuth2', 'Planlandı — Çok cihazlı PostgreSQL/Supabase eşitlemesi ve Google ile bulut girişi henüz bağlanmadı; SQL şeması Yönetim Paneli’nden indirilebilir.'],
          ].map(([name, status]) => (
            <div key={name} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <strong className="font-medium">{name}</strong>
              <span className="text-xs text-[var(--ink-muted)] sm:text-right max-w-xl">{status}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Çoklu Profil, Cihaz Oturumları & IndexedDB v2 Kota Yönetimi */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Multi-profile & Device Sessions (757, 758) */}
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold">
            Çoklu Profil (Yetişkin / Çocuk / Hâfız) ve Cihazlar
          </h2>
          <div className="space-y-2">
            {(state.settings.profiles || []).map((prof) => {
              const active = (state.settings.activeProfileId || 'prof-main') === prof.id;
              return (
                <div
                  key={prof.id}
                  className={`rounded-xl p-3 border flex items-center justify-between gap-2 text-xs ${
                    active ? 'bg-[#0F4C3A]/15 border-[#C8A96A]/55' : 'surface-elevated border-transparent'
                  }`}
                >
                  <div>
                    <strong className="text-sm">{prof.name}</strong>{' '}
                    <span className="text-[#8C6A2B] dark:text-[#C8A96A]">({prof.role})</span>
                    <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      Hedef: {prof.dailyGoalPages} sayfa/gün · {prof.dailyZikrGoal} zikir/gün
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        activeProfileId: prof.id,
                        displayName: prof.name,
                        dailyQuranGoalPages: prof.dailyGoalPages,
                        dailyZikrGoal: prof.dailyZikrGoal,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg font-medium ${
                      active ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-card'
                    }`}
                  >
                    {active ? 'Aktif' : 'Seç'}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <input
              type="text"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="Yeni profil adı (ör. Çocuk Hesabı)"
              className="flex-1 min-w-40 rounded-lg px-3 py-2 text-xs surface-elevated"
            />
            <select
              value={newProfileRole}
              onChange={(e) => setNewProfileRole(e.target.value as 'Yetiskin' | 'Cocuk' | 'Hafiz')}
              className="rounded-lg px-2.5 py-2 text-xs surface-elevated"
            >
              <option value="Yetiskin">Yetişkin</option>
              <option value="Cocuk">Çocuk</option>
              <option value="Hafiz">Hâfız</option>
            </select>
            <button
              type="button"
              onClick={() => {
                const name = newProfileName.trim();
                if (!name) return;
                const next = [
                  ...(state.settings.profiles || []),
                  {
                    id: `prof-${Date.now()}`,
                    name,
                    role: newProfileRole,
                    dailyGoalPages: newProfileRole === 'Cocuk' ? 1 : newProfileRole === 'Hafiz' ? 12 : 4,
                    dailyZikrGoal: newProfileRole === 'Cocuk' ? 33 : newProfileRole === 'Hafiz' ? 300 : 100,
                  },
                ];
                onUpdateSettings({ profiles: next });
                setNewProfileName('');
              }}
              className="px-3.5 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
            >
              Profil Ekle
            </button>
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
            <p className="text-xs font-semibold">Kayıtlı Cihaz Oturumları</p>
            {(state.settings.registeredDevices || []).map((dev) => (
              <div key={dev.id} className="flex items-center justify-between gap-2 text-xs surface-elevated rounded-lg px-3 py-2">
                <div>
                  <span className="font-medium">{dev.label}</span>{' '}
                  <span className="text-[11px] text-[var(--ink-muted)]">({dev.platform})</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      registeredDevices: (state.settings.registeredDevices || []).map((d) =>
                        d.id === dev.id ? { ...d, active: !d.active } : d
                      ),
                    })
                  }
                  className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                    dev.active ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-red-500'
                  }`}
                >
                  {dev.active ? 'Aktif (İptal Et)' : 'İptal Edildi'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* IndexedDB v2 Cache & Quota Manager (761) */}
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold">
              IndexedDB v2 Önbellek Kota Yönetimi
            </h2>
            <button
              type="button"
              onClick={refreshIdbQuota}
              className="px-3 py-1.5 rounded-lg surface-elevated text-xs font-medium"
            >
              Ölçümü Yenile
            </button>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Sûre arşivleri, ses önbelleği, tefsir notları ve Tarteel ses kayıtları IndexedDB (<code>gonullere_sifa_idb_v2</code>) depolarında yönetilir.
          </p>
          {idbReport ? (
            <div className="space-y-2.5 text-xs">
              {(
                [
                  ['surahs', 'Kur’an Sûre Deposu'],
                  ['audio', 'Ses Akışı Önbelleği'],
                  ['tafsir', 'Tefsir & Not Deposu'],
                  ['recordings', 'Tarteel Ses Kayıtları'],
                ] as [IdbStoreName, string][]
              ).map(([storeKey, label]) => {
                const info = idbReport.stores[storeKey];
                return (
                  <div key={storeKey} className="surface-elevated rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <strong className="block">{label}</strong>
                      <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {info.count} kayıt · {formatFileSize(info.approxBytes)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => idbClearStore(storeKey).then(refreshIdbQuota)}
                      className="px-2.5 py-1 rounded bg-red-500/12 text-red-500 text-[11px] font-medium"
                    >
                      Temizle
                    </button>
                  </div>
                );
              })}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] tabular-nums">
                <span>
                  IDB Toplam: <strong>{formatFileSize(idbReport.totalApproxBytes)}</strong>
                  {idbReport.browserQuotaBytes
                    ? ` · Tarayıcı Kotası: ${formatFileSize(idbReport.browserQuotaBytes)}`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => idbClearAll().then(refreshIdbQuota)}
                  className="text-red-500 hover:underline font-medium"
                >
                  Tüm IDB Önbelleğini Temizle
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">IndexedDB kotası ölçülüyor...</p>
          )}
        </div>
      </section>

      {/* PWA & Android APK Kurulum Rehberi */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
            <h2 className="font-display text-2xl font-semibold">PWA ve Android APK Kurulumu</h2>
          </div>
          <PWAInstallButton />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
          <div className="surface-elevated rounded-xl p-4 space-y-1.5">
            <strong className="text-sm text-[var(--ink-primary)] block">1. Web Uygulaması (PWA)</strong>
            <p className="text-[var(--ink-muted)]">
              Chrome, Edge veya Samsung Internet üzerinden adres çubuğundaki yükleme simgesiyle ya da desteklendiğinde yukarıdaki düğmeyle cihazınıza kurabilirsiniz. iOS Safari’de <em>Paylaş → Ana Ekrana Ekle</em> yolunu izleyin.
            </p>
          </div>
          <div className="surface-elevated rounded-xl p-4 space-y-2">
            <strong className="text-sm text-[var(--ink-primary)] block">2. Capacitor CI, Sürüm Sunucusu & SHA-256 Paylaş</strong>
            <p className="text-[var(--ink-muted)]">
              <code>.github/workflows/build-apk.yml</code> ve <code>build-worker.sh</code> <strong>Capacitor</strong> ve Android SDK ile gerçek APK üretir; Google Drive olmadan doğrudan <code>/api/release/latest</code> ve Web Crypto SHA-256 ile doğrulanır.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('apk')}
                className="px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-medium"
              >
                #tab-apk Aç
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tarteel')}
                className="px-3 py-1.5 rounded-lg surface-card border border-[#C8A96A]/45 text-xs font-medium"
              >
                #tab-tarteel Aç
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Yardım Merkezi / İlk Kullanım Rehberi */}
      <section className="surface-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
          <h2 className="font-display text-2xl font-semibold">Yardım Merkezi ve Kullanım Rehberi</h2>
        </div>
        <div className="divide-y divide-[var(--border-hairline)] text-sm">
          {[
            [
              'Verilerim nerede saklanıyor?',
              'Favoriler, ayet notları, hatim ve zikir kayıtlarınız yalnızca cihazınızın tarayıcı belleğinde (localStorage) tutulur. Üstteki “Verilerimi İndir (JSON)” düğmesiyle düzenli yedek alabilirsiniz.',
            ],
            [
              'Namaz vakitlerini nasıl düzeltebilirim?',
              'İbadet → Vakitler sekmesinde Diyanet, Fazilet ve Astronomik (MWL) kaynaklarını yan yana karşılaştırabilir, yerel cami takviminize göre ±15 dakika manuel düzeltme uygulayabilirsiniz.',
            ],
            [
              'Çevrimdışı Kur’an nasıl okunur?',
              '8 kısa sûre uygulamada çevrimdışı doğrulanmış olarak hazırdır. Diğer sûreleri açtıktan sonra “Çevrimdışı Kaydet” düğmesiyle cihazınıza alabilirsiniz.',
            ],
            [
              'Yapay zekâ asistanına nasıl güvenebilirim?',
              'Asistan kesin bilinmeyen konularda uyarı verir ve fetva makamı olmadığını hatırlatır. Bağlayıcı dinî hükümler için yetkili bir âlime veya Diyanet’e başvurunuz.',
            ],
          ].map(([q, a]) => (
            <details key={q} className="py-3">
              <summary className="font-medium cursor-pointer hover:text-[#C8A96A]">{q}</summary>
              <p className="text-xs text-[var(--ink-muted)] mt-2 leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
