import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Database,
  Download,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AdminRole } from '../types/app';
import { triggerFileDownload } from '../utils/storage';

interface AdminOverview {
  session: { email: string; role: AdminRole };
  stats: {
    totalContents: number;
    publishedContents: number;
    pendingApproval: number;
    feedbackCount: number;
    volunteerCount?: number;
    activeSessions: number;
    apiCallCount: number;
    geminiConfigured: boolean;
    serverUptimeSec?: number;
    memoryMb?: number;
    rateLimitActive?: boolean;
  };
  settings: {
    maintenanceMode: boolean;
    appVersion: string;
  };
  contents: {
    id: string;
    kind: string;
    title: string;
    body: string;
    source: string;
    status: string;
    updatedBy: string;
    updatedAt: string;
    hasRollback?: boolean;
  }[];
  auditLogs: {
    id: string;
    actor: string;
    role: AdminRole;
    action: string;
    target: string;
    timestamp: string;
  }[];
  feedbacks: {
    id: string;
    sender: string;
    category: string;
    message: string;
    status: string;
    createdAt: string;
  }[];
  volunteers?: {
    id: string;
    fullName: string;
    email: string;
    roleInterest: string;
    note: string;
    status: 'Alındı' | 'İnceleniyor' | 'Onaylandı';
    submittedAt: string;
  }[];
}

const ADMIN_ROLES: AdminRole[] = [
  'Süper Admin',
  'Admin',
  'İçerik Editörü',
  'Kaynak Doğrulayıcı',
  'Ses Editörü',
  'Moderatör',
  'Gönüllü',
];

export function AdminPanel({ onBack }: { onBack: () => void }) {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [token, setToken] = useState<string | null>(null); // In-memory only (never localStorage)
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [authError, setAuthError] = useState('');
  const [email, setEmail] = useState('admin@gonulleresifa.app');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('Süper Admin');
  const [busy, setBusy] = useState(false);

  // Content creation form
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState('duyuru');
  const [newSource, setNewSource] = useState('Gönüllere Şifa Yayın Kurulu');
  const [newBody, setNewBody] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>('Tümü');
  const [linkResults, setLinkResults] = useState<{ label: string; url: string; ok: boolean; status: number; latencyMs: number }[] | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [adminTab, setAdminTab] = useState<'genel' | 'icerik' | 'gonullu' | 'geri' | 'log' | 'mimari'>('genel');

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d) => {
        setNeedsSetup(Boolean(d.needsSetup));
        setEnvConfigured(Boolean(d.envConfigured));
      })
      .catch(() => setAuthError('Yönetim sunucusuna erişilemiyor.'));
  }, []);

  const loadOverview = useCallback(async (authToken: string) => {
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      setToken(null);
      setOverview(null);
      return;
    }
    const data = (await res.json()) as AdminOverview;
    setOverview(data);
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error || 'İşlem başarısız.');
        return;
      }
      setToken(data.token);
      setPassword('');
      setNeedsSetup(false);
      await loadOverview(data.token);
    } catch {
      setAuthError('Sunucu bağlantısı kurulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setOverview(null);
  };

  const handleAddContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newTitle.trim() || !newBody.trim()) return;
    setActionMsg('');
    const res = await fetch('/api/admin/content', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        kind: newKind,
        title: newTitle.trim(),
        body: newBody.trim(),
        source: newSource.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionMsg(data?.error || 'Eklenemedi.');
      return;
    }
    setNewTitle('');
    setNewBody('');
    setActionMsg('İçerik başarıyla kaydedildi.');
    await loadOverview(token);
  };

  const handleStatusChange = async (id: string, status: 'Yayında' | 'Onay Bekliyor' | 'Taslak') => {
    if (!token) return;
    const res = await fetch(`/api/admin/content/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const d = await res.json();
      setActionMsg(d?.error || 'Yetkiniz bulunmuyor.');
      return;
    }
    await loadOverview(token);
  };

  const handleDeleteContent = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/content/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const d = await res.json();
      setActionMsg(d?.error || 'Silme yetkiniz bulunmuyor.');
      return;
    }
    await loadOverview(token);
  };

  const handleToggleMaintenance = async () => {
    if (!token || !overview) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ maintenanceMode: !overview.settings.maintenanceMode }),
    });
    if (res.ok) await loadOverview(token);
  };

  const handleDownloadSql = async () => {
    if (!token) return;
    const res = await fetch('/api/admin/schema-sql', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const sql = await res.text();
      triggerFileDownload(sql, 'gonullere-sifa-postgresql-schema.sql', 'text/sql');
    }
  };

  const handleDownloadJson = () => {
    if (!overview) return;
    triggerFileDownload(
      JSON.stringify(overview, null, 2),
      'gonullere-sifa-admin-rapor.json',
      'application/json'
    );
  };

  const handleDownloadCsv = () => {
    if (!overview) return;
    const esc = (val: unknown) => {
      const raw = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = ['Tur', 'Baslik', 'Kategori_Durum', 'Kaynak_Gonderen', 'Icerik', 'Tarih'].join(',');
    const contentRows = overview.contents.map((c) =>
      [esc('Icerik'), esc(c.title), esc(`${c.kind} / ${c.status}`), esc(c.source), esc(c.body), esc(c.updatedAt)].join(',')
    );
    const fbRows = overview.feedbacks.map((f) =>
      [esc('GeriBildirim'), esc(f.category), esc(f.status), esc(f.sender), esc(f.message), esc(f.createdAt)].join(',')
    );
    const volRows = (overview.volunteers || []).map((v) =>
      [esc('Gonullu'), esc(v.fullName), esc(`${v.roleInterest} / ${v.status}`), esc(v.email), esc(v.note), esc(v.submittedAt)].join(',')
    );
    const csv = '\uFEFF' + [header, ...contentRows, ...fbRows, ...volRows].join('\r\n');
    triggerFileDownload(csv, 'gonullere-sifa-admin-rapor.csv', 'text/csv;charset=utf-8');
  };

  const handleVolunteerStatus = async (id: string, status: 'Alındı' | 'İnceleniyor' | 'Onaylandı') => {
    if (!token) return;
    const res = await fetch(`/api/admin/volunteers/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setActionMsg(d?.error || 'Bu işlem için yetkiniz bulunmuyor.');
      return;
    }
    await loadOverview(token);
  };

  const handleRollbackContent = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/content/${id}/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setActionMsg(d?.error || 'Geri alma başarısız.');
      return;
    }
    setActionMsg('Önceki sürüm geri yüklendi.');
    await loadOverview(token);
  };

  const handleToggleFeedbackStatus = async (id: string, nextStatus: 'Yeni' | 'İncelendi') => {
    if (!token) return;
    const res = await fetch(`/api/admin/feedback/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) await loadOverview(token);
  };

  if (!token || !overview) {
    return (
      <div className="max-w-lg mx-auto py-8 animate-view-enter">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--ink-muted)] hover:text-[var(--ink-primary)] mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Uygulamaya Dön
        </button>

        <div className="surface-card rounded-2xl p-6 md:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-7 h-7 text-[#8C6A2B] dark:text-[#C8A96A]" />
            <div>
              <h1 className="font-display text-3xl font-semibold">Yönetim Paneli</h1>
              <p className="text-xs text-[var(--ink-muted)]">
                {needsSetup
                  ? 'İlk kurulum: Süper Admin şifrenizi belirleyin'
                  : envConfigured
                  ? 'Sunucu ADMIN_PASSCODE doğrulaması aktif'
                  : 'Yetkili rol ve şifre ile giriş yapın'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            <label className="block space-y-1">
              <span className="text-xs text-[var(--ink-muted)]">Yönetici E-posta</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              />
            </label>

            {!needsSetup && (
              <label className="block space-y-1">
                <span className="text-xs text-[var(--ink-muted)]">Rol</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as AdminRole)}
                  className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs text-[var(--ink-muted)]">
                {needsSetup ? 'Yeni Yönetim Şifresi (en az 8 karakter)' : 'Yönetim Şifresi'}
              </span>
              <input
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
              />
            </label>

            {authError && (
              <p className="text-xs text-red-500">{authError}</p>
            )}

            <button
              type="submit"
              disabled={busy || needsSetup === null}
              className="w-full py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium hover:bg-[#14634C] disabled:opacity-50"
            >
              {busy ? 'İşleniyor...' : needsSetup ? 'İlk Yöneticiyi Oluştur ve Gir' : 'Giriş Yap'}
            </button>
          </form>

          <p className="text-xs text-[var(--ink-muted)]">
            Güvenlik notu: Oturum belirteçleri yalnızca tarayıcı belleğinde tutulur; yetki kontrolleri sunucu tarafında doğrulanır.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kullanıcı Arayüzüne Dön
          </button>
          <h1 className="font-display text-3xl md:text-4xl font-semibold">
            Gönüllere Şifa Yönetim Paneli
          </h1>
          <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
            {overview.session.email} · {overview.session.role} · Sürüm {overview.settings.appVersion}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadSql}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-card text-xs font-medium"
          >
            <Database className="w-3.5 h-3.5" /> PostgreSQL Şeması (.sql)
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-card text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" /> JSON Dışa Aktar
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-card text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" /> CSV Dışa Aktar
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/15 text-red-600 dark:text-red-300 text-xs font-medium"
          >
            <LogOut className="w-3.5 h-3.5" /> Çıkış
          </button>
        </div>
      </div>

      <div className="flex gap-1 p-1 rounded-xl surface-elevated overflow-x-auto no-scrollbar">
        {(
          [
            ['genel', 'Genel Bakış'],
            ['icerik', 'İçerik & Onay'],
            ['gonullu', `Gönüllüler (${overview.volunteers?.length || 0})`],
            ['geri', 'Geri Bildirimler'],
            ['log', 'İşlem Geçmişi'],
            ['mimari', 'Veritabanı & Android'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setAdminTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
              adminTab === id ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'text-[var(--ink-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {adminTab === 'genel' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              ['Toplam İçerik', overview.stats.totalContents],
              ['Yayındaki İçerik', overview.stats.publishedContents],
              ['Onay Bekleyen', overview.stats.pendingApproval],
              ['Gönüllü Başvuru', overview.stats.volunteerCount ?? overview.volunteers?.length ?? 0],
              ['API İstek Sayısı', overview.stats.apiCallCount],
            ].map(([label, val]) => (
              <div key={String(label)} className="surface-card rounded-2xl p-5">
                <p className="text-xs text-[var(--ink-muted)]">{label}</p>
                <p className="font-display text-3xl font-semibold mt-1 tabular-nums">{val}</p>
              </div>
            ))}
          </div>

          <div className="surface-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl font-semibold">Bakım Modu ve Servis Durumu</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Yapay zekâ asistanı:{' '}
                {overview.stats.geminiConfigured ? 'GEMINI_API_KEY tanımlı' : 'Anahtar yapılandırılmamış'}
                {' · '}Bakım modu: {overview.settings.maintenanceMode ? 'Açık' : 'Kapalı'}
                {' · '}Çalışma süresi: {overview.stats.serverUptimeSec ?? 0} sn
                {' · '}Bellek: {overview.stats.memoryMb ?? 0} MB
                {' · '}Hız sınırı: {overview.stats.rateLimitActive ? 'Aktif' : 'Kapalı'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleMaintenance}
              className={`px-4 py-2 rounded-lg text-xs font-semibold ${
                overview.settings.maintenanceMode
                  ? 'bg-[#C8A96A] text-[#080B0A]'
                  : 'bg-[#0F4C3A] text-[#F2EFE9]'
              }`}
            >
              {overview.settings.maintenanceMode ? 'Bakım Modunu Kapat' : 'Bakım Modunu Aç'}
            </button>
          </div>

          <div className="surface-card rounded-2xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-semibold">Kırık Bağlantı & Kaynak Sağlık Denetleyicisi</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Kur’an API, ses CDN aynaları ve namaz vakti sunucularını anlık HEAD isteğiyle test eder.
                </p>
              </div>
              <button
                type="button"
                disabled={linkBusy}
                onClick={async () => {
                  if (!token) return;
                  setLinkBusy(true);
                  try {
                    const r = await fetch('/api/admin/link-check', {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    const d = await r.json();
                    if (Array.isArray(d?.results)) setLinkResults(d.results);
                  } finally {
                    setLinkBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-xs font-semibold disabled:opacity-50"
              >
                {linkBusy ? 'Taranıyor...' : 'Bağlantıları Tara'}
              </button>
            </div>
            {linkResults && (
              <div className="divide-y divide-[var(--border-hairline)] text-xs">
                {linkResults.map((row) => (
                  <div key={row.url} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong>{row.label}</strong>
                      <p className="text-[11px] font-mono text-[var(--ink-muted)]">{row.url}</p>
                    </div>
                    <span className={`font-semibold tabular-nums ${row.ok ? 'text-emerald-500' : 'text-amber-500'}`}>
                      {row.ok ? `HTTP ${row.status}` : 'Erişilemedi'} · {row.latencyMs} ms
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {adminTab === 'icerik' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleAddContent} className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-3">
            <h3 className="font-display text-2xl font-semibold">Yeni İçerik Ekle</h3>
            <select
              value={newKind}
              onChange={(e) => setNewKind(e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm surface-elevated"
            >
              <option value="duyuru">Duyuru</option>
              <option value="makale">Makale</option>
              <option value="hadis">Hadis Kaydı</option>
              <option value="dua">Dua Kaydı</option>
              <option value="ayet_notu">Ayet Açıklama Notu</option>
              <option value="kaynak">Kaynak Doğrulama Notu</option>
              <option value="ses">Ses Dosyası Kaydı</option>
            </select>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Başlık"
              required
              className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
            />
            <input
              type="text"
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              placeholder="Kaynak bilgisi"
              className="w-full rounded-lg px-3.5 py-2.5 text-sm surface-elevated"
            />
            <textarea
              rows={4}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="İçerik metni..."
              required
              className="w-full rounded-lg p-3 text-sm surface-elevated"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F4C3A] text-[#F2EFE9] text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Kaydet
            </button>
            {actionMsg && <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{actionMsg}</p>}
          </form>

          <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-semibold">İçerik ve Onay Listesi</h3>
              <input
                type="text"
                value={contentSearch}
                onChange={(e) => setContentSearch(e.target.value)}
                placeholder="İçerik ara..."
                className="rounded-lg px-3 py-1.5 text-xs surface-elevated w-44"
              />
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {overview.contents
                .filter((item) => {
                  const q = contentSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    item.title.toLowerCase().includes(q) ||
                    item.body.toLowerCase().includes(q) ||
                    item.kind.toLowerCase().includes(q)
                  );
                })
                .map((item) => (
                <div key={item.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                        {item.kind} · {item.status} · {item.source}
                      </p>
                      <h4 className="text-sm font-semibold">{item.title}</h4>
                    </div>
                    <div className="flex gap-1">
                      {item.status !== 'Yayında' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(item.id, 'Yayında')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F4C3A] text-[#F2EFE9] text-xs"
                        >
                          <Check className="w-3 h-3" /> Onayla
                        </button>
                      )}
                      {item.hasRollback && (
                        <button
                          type="button"
                          onClick={() => handleRollbackContent(item.id)}
                          className="px-2 py-1 rounded surface-elevated text-xs text-[#8C6A2B] dark:text-[#C8A96A]"
                        >
                          Geri Al
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteContent(item.id)}
                        aria-label={`${item.title} sil`}
                        className="p-1.5 rounded hover:bg-red-500/15 text-[var(--ink-muted)] hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)]">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {adminTab === 'gonullu' && (
        <div className="surface-card rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-2xl font-semibold">Gönüllü Başvuruları</h3>
          {actionMsg && <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">{actionMsg}</p>}
          {(!overview.volunteers || overview.volunteers.length === 0) ? (
            <p className="text-sm text-[var(--ink-muted)] py-4">Henüz gönüllü başvurusu bulunmuyor.</p>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {overview.volunteers.map((v) => (
                <div key={v.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                      {v.roleInterest} · {v.status} · {new Date(v.submittedAt).toLocaleDateString('tr-TR')}
                    </p>
                    <h4 className="text-sm font-semibold mt-0.5">
                      {v.fullName} <span className="font-normal text-[var(--ink-muted)]">({v.email})</span>
                    </h4>
                    {v.note && <p className="text-xs text-[var(--ink-muted)] mt-1">{v.note}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {(['Alındı', 'İnceleniyor', 'Onaylandı'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleVolunteerStatus(v.id, st)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                          v.status === st
                            ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                            : 'surface-elevated text-[var(--ink-muted)]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {adminTab === 'geri' && (
        <div className="surface-card rounded-2xl p-6">
          <h3 className="font-display text-2xl font-semibold mb-3">Kullanıcı Geri Bildirimleri</h3>
          <div className="divide-y divide-[var(--border-hairline)]">
            {overview.feedbacks.map((fb) => (
              <div key={fb.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#8C6A2B] dark:text-[#C8A96A]">
                    {fb.sender} · {fb.category} · {fb.status} · {new Date(fb.createdAt).toLocaleDateString('tr-TR')}
                  </p>
                  <p className="text-sm mt-1">{fb.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFeedbackStatus(fb.id, fb.status === 'İncelendi' ? 'Yeni' : 'İncelendi')}
                  className={`px-2.5 py-1 rounded text-xs font-medium shrink-0 ${
                    fb.status === 'İncelendi' ? 'bg-[#0F4C3A] text-[#F2EFE9]' : 'surface-elevated text-[var(--ink-muted)]'
                  }`}
                >
                  {fb.status === 'İncelendi' ? 'İncelendi ✓' : 'İncelendi İşaretle'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {adminTab === 'log' && (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-2xl font-semibold">İşlem Geçmişi (Audit Log)</h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Aktör / işlem ara..."
                className="rounded-lg px-3 py-1.5 text-xs surface-elevated w-44"
              />
              <select
                value={auditRoleFilter}
                onChange={(e) => setAuditRoleFilter(e.target.value)}
                className="rounded-lg px-2.5 py-1.5 text-xs surface-elevated"
              >
                <option value="Tümü">Tüm Roller</option>
                {ADMIN_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="divide-y divide-[var(--border-hairline)] text-xs tabular-nums">
            {overview.auditLogs
              .filter((log) => {
                if (auditRoleFilter !== 'Tümü' && log.role !== auditRoleFilter) return false;
                const q = auditSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  log.actor.toLowerCase().includes(q) ||
                  log.action.toLowerCase().includes(q) ||
                  log.target.toLowerCase().includes(q)
                );
              })
              .map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{log.actor}</strong> ({log.role}) — {log.action} · {log.target}
                </span>
                <span className="text-[var(--ink-muted)]">
                  {new Date(log.timestamp).toLocaleString('tr-TR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {adminTab === 'mimari' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-card rounded-2xl p-6 space-y-2 text-sm">
            <h3 className="font-display text-2xl font-semibold mb-2">
              PostgreSQL İlişkisel Şema
            </h3>
            <p className="text-[var(--ink-muted)]">
              27 tablolu şema (users, roles, permissions, profiles, devices, surahs, verses, translations, tafsirs, reciters, audio_files, hadiths, duas, prayer_profiles, prayer_times, bookmarks, notes, reading_history, memorization, zikr_sessions, notifications, sources, content, volunteers, audit_logs, feedback, app_versions) üstteki <strong>PostgreSQL Şeması (.sql)</strong> düğmesiyle indirilebilir.
            </p>
          </div>
          <div className="surface-card rounded-2xl p-6 space-y-2 text-sm">
            <h3 className="font-display text-2xl font-semibold mb-2">
              Android (Kotlin & Jetpack Compose) Eşleştirme
            </h3>
            <p className="text-[var(--ink-muted)]">
              Mevcut modüler React/TypeScript veri yapısı doğrudan Android mimarisine taşınacak şekilde tasarlanmıştır:
            </p>
            <ul className="list-disc list-inside text-xs text-[var(--ink-muted)] space-y-1 pt-1">
              <li>Astronomik vakit & kıble motoru → Pure Kotlin domain modülü</li>
              <li>Yerel kalıcı depolama → Room / SQLite</li>
              <li>Sesli Kur’an oynatıcı → AndroidX Media3 (arka plan + bildirim)</li>
              <li>Bulut senkronizasyonu & Auth → Supabase / PostgreSQL + OAuth2</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
