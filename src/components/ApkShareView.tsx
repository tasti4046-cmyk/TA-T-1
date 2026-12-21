import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderGit2,
  RefreshCw,
  RotateCcw,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import type { ApkConfig } from '../types/app';
import {
  DEFAULT_APK_CONFIG,
  FEATURE_CATALOG_MATRIX,
  buildApkShareSummary,
  computeBufferSha256Hex,
  fetchLatestRelease,
  formatFileSize,
  generateBuildApkWorkflowYaml,
  generateBuildWorkerScript,
  generateCapacitorConfig,
  generateManifestJson,
  generateServiceWorkerJs,
  generateSqliteRoomSchemaSql,
  generateStandaloneServerJs,
  isSafeHttpUrl,
  isValidPackageId,
  sanitizeApiBase,
  sanitizeVersionName,
  streamVerifyApkDownload,
  verifyDownloadedBufferIntegrity,
  verifyKeystoreCompatibility,
  type BuildStatusReport,
  type ReleaseManifest,
} from '../utils/apkTools';
import { triggerFileDownload } from '../utils/storage';

interface ApkShareViewProps {
  apkConfig?: ApkConfig;
  onUpdateApkConfig: (config: ApkConfig) => void;
}

type ArtifactTabId =
  | 'workflow'
  | 'capacitor'
  | 'worker'
  | 'server'
  | 'manifest'
  | 'sw'
  | 'sqlite';

export function ApkShareView({ apkConfig, onUpdateApkConfig }: ApkShareViewProps) {
  const config: ApkConfig = {
    ...DEFAULT_APK_CONFIG,
    ...(apkConfig || {}),
  };

  // Selected local .apk for offline Web Crypto SHA-256 + Web Share API
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sha256Hex, setSha256Hex] = useState('');
  const [hashBusy, setHashBusy] = useState(false);
  const [hashError, setHashError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Drivesız release check & ReadableStream verified download state
  const [releaseInfo, setReleaseInfo] = useState<ReleaseManifest | null>(null);
  const [releaseChecking, setReleaseChecking] = useState(false);
  const [releaseError, setReleaseError] = useState('');
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState('');
  const [verifiedMismatchTest, setVerifiedMismatchTest] = useState('');

  // Admin CI & Release controls (Bearer token kept strictly in component memory!)
  const [adminToken, setAdminToken] = useState('');
  const [buildStatus, setBuildStatus] = useState<BuildStatusReport | null>(null);
  const [ciBusy, setCiBusy] = useState(false);
  const [artifactTab, setArtifactTab] = useState<ArtifactTabId>('workflow');
  const [checkedSections, setCheckedSections] = useState<string[]>([]);
  const pollTimerRef = useRef<number | null>(null);

  const workflowYaml = useMemo(() => generateBuildApkWorkflowYaml(config), [config]);
  const capacitorTs = useMemo(() => generateCapacitorConfig(config), [config]);
  const workerSh = useMemo(() => generateBuildWorkerScript(config), [config]);
  const serverJs = useMemo(() => generateStandaloneServerJs(), []);
  const manifestJson = useMemo(() => generateManifestJson(), []);
  const swJs = useMemo(() => generateServiceWorkerJs(), []);
  const sqliteSql = useMemo(() => generateSqliteRoomSchemaSql(), []);

  const artifacts: Record<ArtifactTabId, { label: string; filename: string; mime: string; content: string }> = {
    workflow: { label: 'build-apk.yml', filename: 'build-apk.yml', mime: 'text/yaml;charset=utf-8', content: workflowYaml },
    capacitor: { label: 'capacitor.config.ts', filename: 'capacitor.config.ts', mime: 'text/typescript;charset=utf-8', content: capacitorTs },
    worker: { label: 'build-worker.sh', filename: 'build-worker.sh', mime: 'text/x-shellscript;charset=utf-8', content: workerSh },
    server: { label: 'server.js', filename: 'server.js', mime: 'text/javascript;charset=utf-8', content: serverJs },
    manifest: { label: 'manifest.json', filename: 'manifest.json', mime: 'application/json;charset=utf-8', content: manifestJson },
    sw: { label: 'sw.js', filename: 'sw.js', mime: 'text/javascript;charset=utf-8', content: swJs },
    sqlite: { label: 'schema-room.sql', filename: 'schema-room.sql', mime: 'text/sql;charset=utf-8', content: sqliteSql },
  };

  const packageValid = isValidPackageId(config.packageId);
  const urlTrimmed = config.downloadUrl.trim();
  const downloadUrlValid = isSafeHttpUrl(urlTrimmed);

  const keystoreAudit = useMemo(
    () =>
      verifyKeystoreCompatibility({
        packageId: config.packageId,
        currentFingerprint: 'SHA256:YEREL-KURULUM-IMZASI',
        incomingFingerprint: releaseInfo?.keystore_fingerprint,
      }),
    [config.packageId, releaseInfo?.keystore_fingerprint]
  );

  const canShareFiles = useMemo(() => {
    if (!selectedFile || typeof navigator === 'undefined') return false;
    if (typeof navigator.canShare !== 'function') return false;
    try {
      return navigator.canShare({ files: [selectedFile] });
    } catch {
      return false;
    }
  }, [selectedFile]);

  const shareSummary = useMemo(
    () =>
      buildApkShareSummary(config, {
        fileName: selectedFile?.name,
        fileSizeBytes: selectedFile?.size,
        sha256: sha256Hex || releaseInfo?.sha256 || undefined,
      }),
    [config, selectedFile, sha256Hex, releaseInfo?.sha256]
  );

  const updateField = <K extends keyof ApkConfig>(key: K, value: ApkConfig[K]) => {
    onUpdateApkConfig({ ...config, [key]: value });
  };

  const handleCheckLatestRelease = async () => {
    setReleaseChecking(true);
    setReleaseError('');
    try {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 5000);
      const manifest = await fetchLatestRelease(config.apiBase || '', controller.signal);
      window.clearTimeout(t);
      setReleaseInfo(manifest);
      setStatusMsg(
        `Sürüm sunucusu doğrulandı: v${manifest.version_name} (kod ${manifest.version_code || 1}).`
      );
    } catch (err) {
      setReleaseError(err instanceof Error ? err.message : 'Sürüm bilgisi alınamadı.');
    } finally {
      setReleaseChecking(false);
    }
  };

  useEffect(() => {
    handleCheckLatestRelease();
    return () => {
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setStatusMsg(`${label} panoya kopyalandı.`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      setStatusMsg(`${label} otomatik kopyalanamadı; metni seçip elle kopyalayabilirsiniz.`);
    }
  };

  const handleApkSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setSha256Hex('');
    setHashError('');
    setHashBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const digest = await computeBufferSha256Hex(buffer);
      setSha256Hex(digest);
      setStatusMsg(`SHA-256 özeti hesaplandı: ${file.name}`);
    } catch (err) {
      setHashError(err instanceof Error ? err.message : 'SHA-256 özeti hesaplanamadı.');
    } finally {
      setHashBusy(false);
    }
  };

  const handleVerifiedStreamDownload = async () => {
    setDownloadError('');
    setDownloadProgress(0);
    const base = sanitizeApiBase(config.apiBase || '');
    const targetUrl =
      downloadUrlValid && urlTrimmed
        ? urlTrimmed
        : releaseInfo?.apk_url
        ? releaseInfo.apk_url.startsWith('/')
          ? `${base}${releaseInfo.apk_url}`
          : releaseInfo.apk_url
        : `${base}/api/release/basim.apk`;
    const expected = (config.expectedSha256 || releaseInfo?.sha256 || '').trim();

    try {
      const { blob, actualSha256, sizeBytes } = await streamVerifyApkDownload({
        url: targetUrl,
        expectedSha256: expected,
        onProgress: (pct) => setDownloadProgress(pct),
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `basim-v${sanitizeVersionName(config.versionName)}.apk`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      setStatusMsg(
        `APK indirildi ve SHA-256 doğrulandı (${formatFileSize(sizeBytes)} · ${actualSha256.slice(0, 14)}…).`
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'APK indirilemedi.');
    } finally {
      window.setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  const handleSimulateShaMismatch = async () => {
    setVerifiedMismatchTest('');
    try {
      const sample = new TextEncoder().encode('ornek-apk-icerik-denemesi');
      await verifyDownloadedBufferIntegrity(sample.buffer, '0'.repeat(64));
    } catch (err) {
      setVerifiedMismatchTest(
        err instanceof Error ? err.message : 'SHA-256 uyuşmazlığı reddedildi.'
      );
    }
  };

  const handlePublishRelease = async () => {
    if (!adminToken.trim()) {
      setStatusMsg('Lütfen sürüm yayımlamak için yönetici Bearer belirtecini girin.');
      return;
    }
    setCiBusy(true);
    try {
      const base = sanitizeApiBase(config.apiBase || '');
      const res = await fetch(`${base}/api/admin/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken.trim()}`,
        },
        body: JSON.stringify({
          package_id: config.packageId,
          version_name: config.versionName,
          version_code: config.versionCode,
          target_profile: config.targetProfile === 'release' ? 'release' : 'debug',
          mandatory: Boolean(config.mandatory),
          release_notes: config.releaseNotes,
          apk_url: downloadUrlValid ? urlTrimmed : '/api/release/basim.apk',
          sha256: (config.expectedSha256 || '').trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setReleaseInfo(data);
      setStatusMsg(`Sürüm manifesti yayımlandı: v${data.version_name} (${data.target_profile}).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sürüm yayımlanamadı.');
    } finally {
      setCiBusy(false);
    }
  };

  const handleRollbackRelease = async () => {
    if (!adminToken.trim()) {
      setStatusMsg('Geri alma için yönetici Bearer belirteci gereklidir.');
      return;
    }
    setCiBusy(true);
    try {
      const base = sanitizeApiBase(config.apiBase || '');
      const res = await fetch(`${base}/api/admin/release/rollback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken.trim()}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setReleaseInfo(data);
      setStatusMsg(`Önceki sürüme geri dönüldü: v${data.version_name}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Rollback işlemi başarısız.');
    } finally {
      setCiBusy(false);
    }
  };

  const pollBuildStatus = async (token: string, base: string) => {
    try {
      const res = await fetch(`${base}/api/admin/build/status`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const st = (await res.json()) as BuildStatusReport;
      setBuildStatus(st);
      if (st.state === 'ready' || st.state === 'failed' || st.state === 'idle') {
        if (pollTimerRef.current) {
          window.clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      }
    } catch {
      // ignore transient poll failure
    }
  };

  const handleTriggerBuild = async () => {
    if (!adminToken.trim()) {
      setStatusMsg('Derleme tetiklemek için yönetici Bearer belirteci gereklidir (tarayıcıda saklanmaz).');
      return;
    }
    setCiBusy(true);
    try {
      const base = sanitizeApiBase(config.apiBase || '');
      const res = await fetch(`${base}/api/admin/build`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken.trim()}`,
        },
        body: JSON.stringify({
          packageId: config.packageId,
          versionName: config.versionName,
          versionCode: config.versionCode,
          targetProfile: config.targetProfile === 'release' ? 'release' : 'debug',
        }),
      });
      const st = (await res.json()) as BuildStatusReport & { error?: string };
      if (!res.ok && !st.state) throw new Error(st.error || `HTTP ${res.status}`);
      setBuildStatus(st);
      if (st.state === 'queued' || st.state === 'building') {
        if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = window.setInterval(
          () => pollBuildStatus(adminToken.trim(), base),
          3000
        );
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Derleme tetiklenemedi.');
    } finally {
      setCiBusy(false);
    }
  };

  const handleShareApkFile = async () => {
    if (!selectedFile) return;
    if (canShareFiles && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Gönüllere Şifa v${sanitizeVersionName(config.versionName)} APK`,
          text: shareSummary,
          files: [selectedFile],
        });
        setStatusMsg('APK dosyası sistem paylaşım penceresiyle paylaşıldı.');
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setStatusMsg('Dosya paylaşımı tamamlanamadı; bağlantı/özet paylaşımını deneyin.');
        }
      }
    } else {
      await handleShareLinkFallback();
    }
  };

  const handleShareLinkFallback = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Gönüllere Şifa v${sanitizeVersionName(config.versionName)} Android`,
          text: shareSummary,
          ...(downloadUrlValid ? { url: urlTrimmed } : {}),
        });
        setStatusMsg('Bağlantı ve sürüm notu paylaşıldı.');
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await handleCopy('summary', shareSummary, 'Paylaşım özeti ve sürüm notu');
  };

  const activeArtifact = artifacts[artifactTab];

  return (
    <div id="tab-apk" className="space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A] mb-1">
            #tab-apk · Capacitor · Doğrudan Sürüm API · SHA-256 Bütünlük Doğrulama
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">
            APK Sürüm, Capacitor CI ve Paylaş Merkezi
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => triggerFileDownload(workflowYaml, 'build-apk.yml', 'text/yaml;charset=utf-8')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold hover:bg-[#14634C] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Workflow İndir (.yml)
          </button>
          <button
            type="button"
            onClick={() => triggerFileDownload(workerSh, 'build-worker.sh', 'text/x-shellscript;charset=utf-8')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg surface-card hover:border-[#C8A96A]/50 text-xs font-medium whitespace-nowrap"
          >
            <FileCode2 className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
            build-worker.sh İndir
          </button>
        </div>
      </div>

      {/* Mandatory Honesty, Keystore & Security Banner */}
      <div
        role="alert"
        className="rounded-2xl border border-[#C8A96A]/55 bg-[#C8A96A]/12 p-4 md:p-5 flex items-start gap-3"
      >
        <ShieldAlert className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A] shrink-0 mt-0.5" />
        <div className="space-y-1.5 text-xs leading-relaxed">
          <p className="font-semibold text-sm text-[var(--ink-primary)]">
            Tarayıcı / WebView İçinde Doğrudan APK Derlenmez · Sahte basim.apk Üretilmez
          </p>
          <p className="text-[var(--ink-muted)]">
            Tarayıcı ortamında Android derleme araçları (<code>aapt2</code>, <code>d8</code>, <code>zipalign</code>,{' '}
            <code>apksigner</code>) bulunmaz. Bu arayüz asla sahte veya içi boş <code>basim.apk</code> dosyası üretmez.
            Gerçek Android çıktısı yalnızca <strong>Capacitor</strong> iş akışı (<code>.github/workflows/build-apk.yml</code> veya{' '}
            <code>build-worker.sh</code>) ile derlenir; Google Drive devreden çıkarılmıştır ve sürüm kontrolü doğrudan uygulama sunucusu
            üzerinden yapılır. Yönetici belirteçleri ve imza anahtarları <code>localStorage</code> içinde saklanmaz.
          </p>
          <p className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A]">
            <strong>Keystore Uyarısı:</strong> {keystoreAudit.message}
          </p>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-xl surface-card border border-[#0F4C3A]/40 dark:border-[#C8A96A]/45 px-4 py-2.5 text-xs text-[#0F4C3A] dark:text-[#C8A96A]"
        >
          {statusMsg}
        </div>
      )}

      {/* Drivesız Release Manifest Checker & ReadableStream SHA-256 Downloader */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
            <div>
              <h2 className="font-display text-2xl font-semibold">
                Canlı Sürüm Kontrolü & Doğrulanmış APK İndirme
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                <code>GET /api/release/latest</code> (no-store) · <code>ReadableStream</code> ilerleme + Web Crypto SHA-256 bütünlük kilidi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCheckLatestRelease}
            disabled={releaseChecking}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-elevated text-xs font-medium hover:border-[#C8A96A]/50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${releaseChecking ? 'animate-spin' : ''}`} />
            Sürümü Denetle
          </button>
        </div>

        {releaseInfo?.mandatory && (
          <div className="rounded-xl border border-amber-500/50 bg-amber-500/12 px-4 py-2.5 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              <strong>Zorunlu Güncelleme İşaretli (mandatory):</strong> Lütfen yeni sürüme geçmeden önce imza uyumluluğunu ve SHA-256 özetini doğrulayın.
            </span>
          </div>
        )}

        {releaseError && (
          <p className="text-xs text-red-500">{releaseError}</p>
        )}

        {releaseInfo && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="surface-elevated rounded-xl p-3.5">
              <span className="text-[var(--ink-muted)] block">Yayımlanan Sürüm</span>
              <strong className="text-base tabular-nums">
                v{releaseInfo.version_name} ({releaseInfo.version_code})
              </strong>
            </div>
            <div className="surface-elevated rounded-xl p-3.5">
              <span className="text-[var(--ink-muted)] block">Paket ID & Profil</span>
              <strong className="font-mono text-xs block truncate">{releaseInfo.package_id}</strong>
              <span className="text-[11px] text-[#8C6A2B] dark:text-[#C8A96A]">{releaseInfo.target_profile}</span>
            </div>
            <div className="surface-elevated rounded-xl p-3.5">
              <span className="text-[var(--ink-muted)] block">Sunucu APK Dosyası</span>
              <strong className={releaseInfo.artifactAvailable ? 'text-emerald-500' : 'text-amber-500'}>
                {releaseInfo.artifactAvailable ? 'Gerçek basim.apk Hazır' : 'Sunucuda APK Yok (CI Bekliyor)'}
              </strong>
            </div>
            <div className="surface-elevated rounded-xl p-3.5">
              <span className="text-[var(--ink-muted)] block">Manifest SHA-256</span>
              <span className="font-mono text-[11px] break-all">
                {releaseInfo.sha256 ? `${releaseInfo.sha256.slice(0, 18)}…` : 'Belirtilmedi'}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleVerifiedStreamDownload}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold hover:bg-[#14634C]"
          >
            <Download className="w-4 h-4" />
            SHA-256 Doğrulamalı İndir (basim.apk)
          </button>
          <button
            type="button"
            onClick={handleSimulateShaMismatch}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg surface-elevated text-xs font-medium"
          >
            <ShieldCheck className="w-4 h-4 text-[#8C6A2B] dark:text-[#C8A96A]" />
            SHA-256 Uyuşmazlık Korumasını Test Et
          </button>
        </div>

        {downloadProgress !== null && (
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#C8A96A] transition-all"
                style={{ width: `${downloadProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
              Akış indiriliyor & SHA-256 doğrulanıyor: %{downloadProgress}
            </p>
          </div>
        )}
        {downloadError && (
          <p className="text-xs text-amber-600 dark:text-amber-400">{downloadError}</p>
        )}
        {verifiedMismatchTest && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">{verifiedMismatchTest}</p>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Capacitor & Release Configuration */}
        <section className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
            <h2 className="font-display text-2xl font-semibold">Capacitor Paket ve Sürüm Ayarları</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[var(--ink-muted)]">Paket ID (Android applicationId)</span>
              <input
                type="text"
                value={config.packageId}
                onChange={(e) => updateField('packageId', e.target.value)}
                placeholder="com.gonulleresifa.app"
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated font-mono"
              />
              {!packageValid && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Geçerli ters alan adı biçimi kullanın (örn. com.gonulleresifa.app). Çıktıda varsayılan değer kullanılır.
                </p>
              )}
            </label>

            <label className="space-y-1">
              <span className="text-xs text-[var(--ink-muted)]">Sürüm Adı (versionName)</span>
              <input
                type="text"
                value={config.versionName}
                onChange={(e) => updateField('versionName', e.target.value)}
                placeholder="1.0.0"
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs text-[var(--ink-muted)]">Sürüm Kodu (versionCode)</span>
              <input
                type="number"
                min={1}
                step={1}
                value={config.versionCode}
                onChange={(e) => updateField('versionCode', Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated tabular-nums"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[var(--ink-muted)]">Hedef Derleme Profili (targetProfile)</span>
              <select
                value={config.targetProfile === 'release' ? 'release' : 'debug'}
                onChange={(e) =>
                  updateField('targetProfile', e.target.value === 'release' ? 'release' : 'debug')
                }
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              >
                <option value="debug">debug (assembleDebug — keystore gerektirmeden test APK)</option>
                <option value="release">release (assembleRelease — imzalı dağıtım APK)</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[var(--ink-muted)]">Sürüm Sunucusu Taban Adresi (Boş = Aynı Sunucu)</span>
              <input
                type="url"
                value={config.apiBase || ''}
                onChange={(e) => updateField('apiBase', e.target.value)}
                placeholder="Örn: https://gonulleresifa.com (boş bırakılırsa yerel /api)"
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated font-mono"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[var(--ink-muted)]">Doğrudan APK İndirme Bağlantısı (GitHub Release / Sunucu)</span>
              <input
                type="url"
                value={config.downloadUrl}
                onChange={(e) => updateField('downloadUrl', e.target.value)}
                placeholder="https://.../releases/download/v1.0.0/basim.apk veya /api/release/basim.apk"
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              />
              {urlTrimmed && !downloadUrlValid && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Yalnızca geçerli https://, http:// veya / bağlantıları kabul edilir.
                </p>
              )}
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[var(--ink-muted)]">Beklenen SHA-256 Özet (64 hex — uyuşmazlıkta indirme iptal edilir)</span>
              <input
                type="text"
                value={config.expectedSha256 || ''}
                onChange={(e) => updateField('expectedSha256', e.target.value)}
                placeholder="64 karakterlik SHA-256 (opsiyonel)"
                className="w-full rounded-lg px-3.5 py-2.5 text-xs surface-elevated font-mono"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[var(--ink-muted)]">Sürüm Notu</span>
              <textarea
                rows={3}
                value={config.releaseNotes}
                onChange={(e) => updateField('releaseNotes', e.target.value)}
                className="w-full rounded-lg p-3 text-sm surface-elevated"
              />
            </label>

            <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.mandatory)}
                onChange={(e) => updateField('mandatory', e.target.checked)}
                className="accent-[#0F4C3A]"
              />
              <span>Zorunlu sürüm uyarısı (mandatory release) olarak işaretle</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {downloadUrlValid && (
              <a
                href={urlTrimmed}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Bağlantıyı Aç
              </a>
            )}
            <button
              type="button"
              onClick={() => updateField('packageId', DEFAULT_APK_CONFIG.packageId)}
              className="px-3.5 py-2 rounded-lg surface-elevated text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              Varsayılan Paket ID
            </button>
          </div>
        </section>

        {/* APK Paylaş Merkezi + In-Memory Admin CI Build */}
        <section className="lg:col-span-6 space-y-4">
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Share2 className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
              <h2 className="font-display text-2xl font-semibold">APK Paylaş Merkezi</h2>
            </div>

            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Cihazınızdaki <code>.apk</code> dosyasını seçin; Web Crypto API ile{' '}
              <strong>SHA-256 doğrulama özeti</strong> tamamen çevrimdışı hesaplanır ve Web Share API ile paylaşılır.
            </p>

            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#C8A96A]/55 surface-elevated p-5 cursor-pointer hover:border-[#C8A96A] transition-colors text-center">
              <Upload className="w-6 h-6 text-[#8C6A2B] dark:text-[#C8A96A]" />
              <span className="text-sm font-medium">
                {selectedFile ? selectedFile.name : '.apk Dosyası Seç (Cihaz)'}
              </span>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {selectedFile
                  ? `Boyut: ${formatFileSize(selectedFile.size)} · Yerel analiz hazır`
                  : 'Dosya sunucuya yüklenmez; SHA-256 özeti yerel tarayıcıda üretilir.'}
              </span>
              <input
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                onChange={handleApkSelect}
                className="hidden"
              />
            </label>

            <div className="surface-elevated rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">SHA-256 Bütünlük Özeti (Web Crypto)</span>
                {sha256Hex && (
                  <button
                    type="button"
                    onClick={() => handleCopy('sha256', sha256Hex, 'SHA-256 özeti')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F4C3A] text-[#F2EFE9] text-[11px] font-medium"
                  >
                    {copiedKey === 'sha256' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === 'sha256' ? 'Kopyalandı' : 'Kopyala'}
                  </button>
                )}
              </div>
              {hashBusy ? (
                <p className="text-xs text-[var(--ink-muted)]">SHA-256 hesaplanıyor...</p>
              ) : hashError ? (
                <p className="text-xs text-red-500">{hashError}</p>
              ) : sha256Hex ? (
                <code className="block text-[11px] break-all font-mono text-[#0F4C3A] dark:text-[#C8A96A]">
                  {sha256Hex}
                </code>
              ) : (
                <p className="text-xs text-[var(--ink-muted)]">
                  Bir <code>.apk</code> dosyası seçtiğinizde SHA-256 özeti burada gösterilir.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!selectedFile}
                onClick={handleShareApkFile}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" />
                {canShareFiles ? 'APK Dosyasını Paylaş' : 'Dosya Paylaş (Desteklenmezse Özet)'}
              </button>
              <button
                type="button"
                onClick={handleShareLinkFallback}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold"
              >
                <Copy className="w-4 h-4" />
                Bağlantı & Sürüm Notu Paylaş
              </button>
            </div>
          </div>

          {/* Admin Bearer CI Build & Release Publisher */}
          <div className="surface-card rounded-2xl p-6 space-y-3">
            <h3 className="font-display text-xl font-semibold">
              Yönetici Sürüm & Capacitor CI Tetikleme
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Yönetim Panelinden alınan Bearer belirteci yalnızca bu sayfanın geçici belleğinde tutulur; <code>localStorage</code>’a yazılmaz.
            </p>
            <input
              type="password"
              value={adminToken}
              onChange={(e) => setAdminToken(e.target.value)}
              placeholder="Yönetici Bearer Token (isteğe bağlı — bellekte tutulur)"
              className="w-full rounded-lg px-3 py-2 text-xs font-mono surface-elevated"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={ciBusy}
                onClick={handlePublishRelease}
                className="px-3.5 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold disabled:opacity-50"
              >
                Sürümü Yayımla
              </button>
              <button
                type="button"
                disabled={ciBusy}
                onClick={handleTriggerBuild}
                className="px-3.5 py-2 rounded-lg bg-[#C8A96A] text-[#080B0A] text-xs font-semibold disabled:opacity-50"
              >
                Capacitor CI Derlemesini Tetikle
              </button>
              <button
                type="button"
                disabled={ciBusy}
                onClick={handleRollbackRelease}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg surface-elevated text-xs font-medium disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Geri Al
              </button>
            </div>
            {buildStatus && (
              <div className="surface-elevated rounded-xl p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <strong>Durum: {buildStatus.state.toUpperCase()}</strong>
                  <span className="text-[11px] text-[var(--ink-muted)]">{buildStatus.ciProvider}</span>
                </div>
                <p className="text-[var(--ink-muted)]">{buildStatus.message}</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Ayrılabilir / Kopyalanabilir Dağıtım Dosyaları & Şemalar */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
            <h2 className="font-display text-2xl font-semibold">
              Capacitor CI, Sunucu ve Şema Dosyaları (Tam Metin)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCopy(artifactTab, activeArtifact.content, activeArtifact.filename)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-elevated text-xs font-medium"
            >
              {copiedKey === artifactTab ? <Check className="w-3.5 h-3.5 text-[#C8A96A]" /> : <Copy className="w-3.5 h-3.5" />}
              Kopyala
            </button>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(activeArtifact.content, activeArtifact.filename, activeArtifact.mime)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              {activeArtifact.filename} İndir
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
          {(Object.keys(artifacts) as ArtifactTabId[]).map((tabId) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setArtifactTab(tabId)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap ${
                artifactTab === tabId
                  ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {artifacts[tabId].label}
            </button>
          ))}
        </div>

        <pre className="max-h-96 overflow-auto rounded-xl bg-[#080B0A] text-[#F2EFE9] p-4 text-[11px] leading-relaxed font-mono">
          {activeArtifact.content}
        </pre>

        <div className="surface-elevated rounded-xl p-4 text-xs space-y-2">
          <p className="font-semibold text-[var(--ink-primary)]">
            Gerekli GitHub Repository Secrets (Google Drive Tamamen Kaldırıldı)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-mono text-[var(--ink-muted)]">
            <span>RELEASE_API_URL (sürüm bildirimi)</span>
            <span>RELEASE_PUBLISH_TOKEN (Bearer)</span>
            <span>ANDROID_KEYSTORE_BASE64 (release)</span>
            <span>ANDROID_KEYSTORE_PASSWORD</span>
            <span>ANDROID_KEY_ALIAS</span>
            <span>ANDROID_KEY_PASSWORD</span>
          </div>
        </div>
      </section>

      {/* 765 Özellik Kapsam Matrisi & Doğrulama Kontrol Listesi */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#8C6A2B] dark:text-[#C8A96A]" />
            <h2 className="font-display text-2xl font-semibold">
              765 Maddelik Külliye Kapsam Matrisi & Doğrulama Listesi
            </h2>
          </div>
          <span className="text-xs text-[var(--ink-muted)] tabular-nums">
            Doğrulanan Grup: {checkedSections.length} / {FEATURE_CATALOG_MATRIX.length}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {FEATURE_CATALOG_MATRIX.map((sec) => {
            const done = checkedSections.includes(sec.sectionNo);
            return (
              <div key={sec.sectionNo} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() =>
                      setCheckedSections((prev) =>
                        prev.includes(sec.sectionNo)
                          ? prev.filter((x) => x !== sec.sectionNo)
                          : [...prev, sec.sectionNo]
                      )
                    }
                    className="mt-0.5 accent-[#0F4C3A]"
                  />
                  <div>
                    <strong className="text-sm text-[var(--ink-primary)]">
                      Bölüm {sec.sectionNo}: {sec.title} ({sec.range})
                    </strong>
                    <p className="text-[var(--ink-muted)] mt-0.5">{sec.highlights}</p>
                  </div>
                </label>
                <span className="font-mono text-[11px] text-[#8C6A2B] dark:text-[#C8A96A] shrink-0">
                  {sec.targetTab}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
