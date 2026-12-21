import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client
const geminiKey = process.env.GEMINI_API_KEY || '';
const ai = geminiKey
  ? new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Admin Auth & RBAC (in-memory session tokens, scrypt password hashing)
type AdminRole =
  | 'Süper Admin'
  | 'Admin'
  | 'İçerik Editörü'
  | 'Kaynak Doğrulayıcı'
  | 'Ses Editörü'
  | 'Moderatör'
  | 'Gönüllü';

interface AdminSession {
  token: string;
  email: string;
  role: AdminRole;
  createdAt: number;
  expiresAt: number;
}

interface AdminContentItem {
  id: string;
  kind: 'duyuru' | 'makale' | 'hadis' | 'dua' | 'ayet_notu' | 'kaynak' | 'ses';
  title: string;
  body: string;
  source: string;
  status: 'Taslak' | 'Onay Bekliyor' | 'Yayında';
  updatedBy: string;
  updatedAt: string;
}

interface AuditLogEntry {
  id: string;
  actor: string;
  role: AdminRole;
  action: string;
  target: string;
  timestamp: string;
}

interface FeedbackRecord {
  id: string;
  sender: string;
  category: string;
  message: string;
  status: 'Yeni' | 'İncelendi';
  createdAt: string;
}

const sessions = new Map<string, AdminSession>();
let claimedAdminHash: { salt: string; hash: string; email: string } | null = null;
let maintenanceMode = false;
let appVersion = '1.0.0-külliye';
let apiCallCount = 0;

let adminContents: AdminContentItem[] = [
  {
    id: 'adm-c1',
    kind: 'duyuru',
    title: 'Üç Aylar ve Kandil Programı',
    body: 'Kandil gecelerine özel dua ve Kur’an okuma listeleri Avlu ekranındaki duyuru alanında güncellenmiştir.',
    source: 'Gönüllere Şifa Yayın Kurulu',
    status: 'Yayında',
    updatedBy: 'Sistem',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'adm-c2',
    kind: 'kaynak',
    title: 'Kur’an Metni ve Meal Doğrulama Politikası',
    body: 'Tüm ayet metinleri AlQuran.cloud Uthmani kaynağı ve Diyanet İşleri / Elmalılı mealleri ile eşleştirilir; yapay zekâ ile ayet üretilmez.',
    source: 'Kaynak Doğrulama Rehberi',
    status: 'Yayında',
    updatedBy: 'Sistem',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'adm-c3',
    kind: 'makale',
    title: 'Tevekkül ve Günlük Sükûnet',
    body: 'İnşirâh Sûresi ışığında zorluk zamanlarında kalbin dengesini korumak üzerine inceleme taslağı.',
    source: 'Editoryal İnceleme Bekliyor',
    status: 'Onay Bekliyor',
    updatedBy: 'Editör',
    updatedAt: new Date().toISOString(),
  },
];

let auditLogs: AuditLogEntry[] = [
  {
    id: 'aud-1',
    actor: 'sistem',
    role: 'Süper Admin',
    action: 'Sunucu başlatıldı',
    target: 'Gönüllere Şifa API',
    timestamp: new Date().toISOString(),
  },
];

let feedbacks: FeedbackRecord[] = [
  {
    id: 'fb-1',
    sender: 'Okuyucu',
    category: 'Öneri',
    message: 'Kur’an okuma ekranında gece modu okunaklılığı çok rahat olmuş, hatim planlayıcısı faydalı.',
    status: 'Yeni',
    createdAt: new Date().toISOString(),
  },
];

interface ServerCommunityItem {
  id: string;
  type: 'dua_istegi' | 'hatim_grubu' | 'grup_zikri' | 'duyuru';
  author: string;
  title: string;
  description: string;
  count: number;
  target?: number;
  createdAt: string;
}

interface ServerVolunteerRecord {
  id: string;
  fullName: string;
  email: string;
  roleInterest: string;
  note: string;
  status: 'Alındı' | 'İnceleniyor' | 'Onaylandı';
  submittedAt: string;
}

let serverCommunity: ServerCommunityItem[] = [
  {
    id: 'com-s1',
    type: 'hatim_grubu',
    author: 'Gönüllere Şifa Topluluğu',
    title: 'Haftalık Ortak Hatim Halkası',
    description: 'Bu hafta tamamlanmak üzere cüz paylaşımı yapılan ortak hatim halkası.',
    count: 14,
    target: 30,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'com-s2',
    type: 'grup_zikri',
    author: 'Sabah Halkası',
    title: 'Salavât-ı Şerîfe Buluşması',
    description: 'Haftalık 10.000 salavât hedefine katkıda bulunun.',
    count: 4250,
    target: 10000,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'com-s3',
    type: 'dua_istegi',
    author: 'Ahmet K.',
    title: 'Hastalarımıza şifa duası',
    description: 'Aile büyüğümüzün tedavisi için hayır dualarınızı istirham ediyoruz.',
    count: 28,
    createdAt: new Date().toISOString(),
  },
];

let serverVolunteers: ServerVolunteerRecord[] = [];
const contentRollbackMap = new Map<string, AdminContentItem[]>();
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

interface ReleaseManifestRecord {
  app_name: string;
  package_id: string;
  version_name: string;
  version_code: number;
  target_profile: 'debug' | 'release';
  mandatory: boolean;
  release_notes: string;
  apk_url: string;
  sha256: string;
  keystore_fingerprint: string;
  published_at: string;
  published_by: string;
}

interface BuildStatusRecord {
  state: 'idle' | 'queued' | 'building' | 'ready' | 'failed';
  targetProfile: 'debug' | 'release';
  packageId: string;
  versionName: string;
  versionCode: number;
  startedAt?: string;
  finishedAt?: string;
  message: string;
  workflowRunUrl?: string;
  ciProvider: string;
}

function resolveRealApkArtifactPath(): string | null {
  const candidates = [
    process.env.APK_ARTIFACT_PATH ? path.resolve(process.env.APK_ARTIFACT_PATH) : '',
    path.resolve(process.cwd(), 'build-out/basim.apk'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      return p;
    }
  }
  return null;
}

let latestRelease: ReleaseManifestRecord = {
  app_name: 'Gönüllere Şifa',
  package_id: 'com.gonulleresifa.app',
  version_name: '1.0.0',
  version_code: 1,
  target_profile: 'debug',
  mandatory: false,
  release_notes:
    'Gönüllere Şifa külliye sürümü — Kur’an-ı Kerim, çoklu namaz vakti motoru, Tarteel ezber ve çevrimdışı PWA.',
  apk_url: '/api/release/basim.apk',
  sha256: '',
  keystore_fingerprint: 'SHA256:KEYSTORE-IMZA-BEKLIYOR',
  published_at: new Date().toISOString(),
  published_by: 'sistem',
};

let releaseHistory: ReleaseManifestRecord[] = [];
let buildStatus: BuildStatusRecord = {
  state: 'idle',
  targetProfile: 'debug',
  packageId: 'com.gonulleresifa.app',
  versionName: '1.0.0',
  versionCode: 1,
  message: 'Henüz tetiklenmiş bir Capacitor Android derlemesi yok.',
  ciProvider: 'GitHub Actions / build-worker.sh',
};

function rateLimit(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'anon';
    const key = `${req.path}:${ip}`;
    const nowMs = Date.now();
    const cur = rateBuckets.get(key);
    if (!cur || cur.resetAt < nowMs) {
      rateBuckets.set(key, { count: 1, resetAt: nowMs + 60_000 });
      next();
      return;
    }
    if (cur.count >= maxPerMin) {
      res.status(429).json({ error: 'Çok fazla istek gönderildi. Lütfen bir dakika sonra tekrar deneyin.' });
      return;
    }
    cur.count += 1;
    next();
  };
}

function hashSecret(secret: string, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash };
}

function verifySecret(secret: string, salt: string, expectedHex: string): boolean {
  const candidate = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function addAudit(actor: string, role: AdminRole, action: string, target: string) {
  auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    role,
    action,
    target,
    timestamp: new Date().toISOString(),
  });
  if (auditLogs.length > 100) auditLogs = auditLogs.slice(0, 100);
}

function hasEnvPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length >= 6);
}

function safeCompareString(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

interface AuthedRequest extends Request {
  adminSession?: AdminSession;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Yetkisiz erişim. Lütfen yönetim oturumu açın.' });
    return;
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessions.delete(token);
    res.status(401).json({ error: 'Oturum süresi doldu. Lütfen tekrar giriş yapın.' });
    return;
  }
  req.adminSession = session;
  next();
}

const POSTGRES_SCHEMA_SQL = `-- Gönüllere Şifa — PostgreSQL İlişkisel Veritabanı Şeması
-- Kullanıcı verileri user_id ile izole edilir; admin yetkileri sunucuda doğrulanır.

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  oauth_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE permissions (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  description TEXT
);

CREATE TABLE profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  role_id INT REFERENCES roles(id),
  city_id TEXT,
  calculation_method TEXT DEFAULT 'diyanet',
  theme TEXT DEFAULT 'dark',
  daily_quran_goal_pages INT DEFAULT 4,
  daily_zikr_goal INT DEFAULT 100
);

CREATE TABLE devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  device_label TEXT,
  last_seen_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE surahs (
  number INT PRIMARY KEY,
  name_arabic TEXT NOT NULL,
  name_turkish TEXT NOT NULL,
  meaning_turkish TEXT NOT NULL,
  revelation_type TEXT NOT NULL,
  ayah_count INT NOT NULL,
  juz_start INT NOT NULL
);

CREATE TABLE verses (
  id SERIAL PRIMARY KEY,
  surah_number INT REFERENCES surahs(number),
  number_in_surah INT NOT NULL,
  global_number INT UNIQUE NOT NULL,
  text_uthmani TEXT NOT NULL,
  page INT,
  juz INT
);

CREATE TABLE translations (
  id SERIAL PRIMARY KEY,
  verse_id INT REFERENCES verses(id),
  edition_code TEXT NOT NULL,
  translator TEXT NOT NULL,
  text TEXT NOT NULL
);

CREATE TABLE tafsirs (
  id SERIAL PRIMARY KEY,
  verse_id INT REFERENCES verses(id),
  source_name TEXT NOT NULL,
  text TEXT NOT NULL
);

CREATE TABLE reciters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  style TEXT
);

CREATE TABLE audio_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reciter_id TEXT REFERENCES reciters(id),
  surah_number INT REFERENCES surahs(number),
  verse_number INT,
  storage_url TEXT NOT NULL,
  duration_seconds INT
);

CREATE TABLE hadiths (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection TEXT NOT NULL,
  topic TEXT NOT NULL,
  arabic_text TEXT,
  turkish_text TEXT NOT NULL,
  source_citation TEXT NOT NULL,
  grade TEXT NOT NULL,
  explanation TEXT
);

CREATE TABLE duas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  arabic_text TEXT NOT NULL,
  transliteration TEXT,
  meaning_tr TEXT NOT NULL,
  source_citation TEXT NOT NULL
);

CREATE TABLE prayer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL
);

CREATE TABLE prayer_times (
  id BIGSERIAL PRIMARY KEY,
  profile_id UUID REFERENCES prayer_profiles(id) ON DELETE CASCADE,
  prayer_date DATE NOT NULL,
  imsak TIME NOT NULL,
  gunes TIME NOT NULL,
  ogle TIME NOT NULL,
  ikindi TIME NOT NULL,
  aksam TIME NOT NULL,
  yatsi TIME NOT NULL
);

CREATE TABLE bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  ref_key TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  surah_number INT REFERENCES surahs(number),
  ayah_number INT NOT NULL,
  note_text TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE reading_history (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  surah_number INT REFERENCES surahs(number),
  ayah_number INT NOT NULL,
  read_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE memorization (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  surah_number INT REFERENCES surahs(number),
  status TEXT NOT NULL,
  last_reviewed_at TIMESTAMPTZ
);

CREATE TABLE zikr_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  zikr_title TEXT NOT NULL,
  count INT NOT NULL,
  session_date DATE NOT NULL
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ
);

CREATE TABLE sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  license_note TEXT,
  verified_by UUID REFERENCES users(id)
);

CREATE TABLE content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source_id UUID REFERENCES sources(id),
  status TEXT NOT NULL DEFAULT 'Taslak',
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE volunteers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role_interest TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'Alındı',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender TEXT,
  category TEXT,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'Yeni',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE app_versions (
  id SERIAL PRIMARY KEY,
  version_code TEXT NOT NULL,
  platform TEXT NOT NULL,
  notes TEXT,
  released_at TIMESTAMPTZ DEFAULT now()
);
`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public health & status
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'Gönüllere Şifa',
      version: appVersion,
      maintenanceMode,
      geminiConfigured: Boolean(ai),
      ciConfigured: Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY),
    });
  });

  // Public Drivesız release manifest endpoint (no-store)
  app.get('/api/release/latest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const apkPath = resolveRealApkArtifactPath();
    let computedSha = latestRelease.sha256;
    if (apkPath && !computedSha) {
      try {
        const buf = fs.readFileSync(apkPath);
        computedSha = crypto.createHash('sha256').update(buf).digest('hex');
      } catch {
        // ignore read error
      }
    }
    res.json({
      ...latestRelease,
      sha256: computedSha,
      artifactAvailable: Boolean(apkPath),
      serverTime: new Date().toISOString(),
    });
  });

  // Honest binary endpoint for real compiled basim.apk (never fabricates fake APKs)
  app.get('/api/release/basim.apk', (_req, res) => {
    const apkPath = resolveRealApkArtifactPath();
    if (!apkPath) {
      res.status(404).json({
        error:
          'Sunucuda gerçek derlenmiş basim.apk bulunmuyor. Capacitor Android APK çıktısı GitHub Actions (.github/workflows/build-apk.yml) veya build-worker.sh ile üretilmelidir; sahte APK üretilmez.',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="basim.apk"');
    res.sendFile(apkPath);
  });

  // Public feedback submission (rate-limited)
  app.post('/api/feedback', rateLimit(20), (req, res) => {
    const sender = String(req.body?.sender || 'Misafir').trim().slice(0, 80);
    const category = String(req.body?.category || 'Öneri').trim().slice(0, 40);
    const message = String(req.body?.message || '').trim().slice(0, 1000);
    if (!message || message.length < 3) {
      res.status(400).json({ error: 'Lütfen en az 3 karakterlik bir geri bildirim yazın.' });
      return;
    }
    const record: FeedbackRecord = {
      id: `fb-${Date.now()}`,
      sender,
      category,
      message,
      status: 'Yeni',
      createdAt: new Date().toISOString(),
    };
    feedbacks.unshift(record);
    res.status(201).json({ ok: true, id: record.id });
  });

  // Public published announcements
  app.get('/api/public/announcements', (_req, res) => {
    res.json({
      maintenanceMode,
      version: appVersion,
      items: adminContents.filter((c) => c.status === 'Yayında'),
    });
  });

  // Public community endpoints (shared in server memory across refreshes)
  app.get('/api/public/community', (_req, res) => {
    res.json({ items: serverCommunity });
  });

  app.post('/api/public/community', rateLimit(15), (req, res) => {
    const rawType = String(req.body?.type || 'dua_istegi');
    const type: ServerCommunityItem['type'] = ['dua_istegi', 'hatim_grubu', 'grup_zikri', 'duyuru'].includes(rawType)
      ? (rawType as ServerCommunityItem['type'])
      : 'dua_istegi';
    const author = String(req.body?.author || 'Gönüllü Okur').trim().slice(0, 60);
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const description = String(req.body?.description || '').trim().slice(0, 500);
    const targetRaw = Number(req.body?.target);
    if (!title || !description) {
      res.status(400).json({ error: 'Başlık ve açıklama alanları zorunludur.' });
      return;
    }
    const item: ServerCommunityItem = {
      id: `com-${Date.now()}`,
      type,
      author,
      title,
      description,
      count: 1,
      ...(Number.isFinite(targetRaw) && targetRaw > 0 ? { target: Math.min(100000, Math.round(targetRaw)) } : {}),
      createdAt: new Date().toISOString(),
    };
    serverCommunity.unshift(item);
    if (serverCommunity.length > 60) serverCommunity = serverCommunity.slice(0, 60);
    res.status(201).json(item);
  });

  app.post('/api/public/community/:id/join', rateLimit(40), (req, res) => {
    const target = serverCommunity.find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Kayıt bulunamadı.' });
      return;
    }
    const delta = req.body?.leave ? -1 : 1;
    target.count = Math.max(0, target.count + delta);
    res.json(target);
  });

  // Public volunteer application submission
  app.post('/api/public/volunteers', rateLimit(10), (req, res) => {
    const fullName = String(req.body?.fullName || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
    const roleInterest = String(req.body?.roleInterest || 'Kaynak Doğrulama').trim().slice(0, 60);
    const note = String(req.body?.note || '').trim().slice(0, 600);
    if (!fullName || !email.includes('@')) {
      res.status(400).json({ error: 'Lütfen geçerli bir ad soyad ve e-posta girin.' });
      return;
    }
    const rec: ServerVolunteerRecord = {
      id: `vol-${Date.now()}`,
      fullName,
      email,
      roleInterest,
      note,
      status: 'Alındı',
      submittedAt: new Date().toISOString(),
    };
    serverVolunteers.unshift(rec);
    if (serverVolunteers.length > 100) serverVolunteers = serverVolunteers.slice(0, 100);
    addAudit(email, 'Gönüllü', 'Yeni gönüllü başvurusu', roleInterest);
    res.status(201).json(rec);
  });

  // Islamic AI Assistant (server-side @google/genai Interactions API)
  app.post('/api/assistant', rateLimit(20), async (req, res) => {
    apiCallCount += 1;
    const question = String(req.body?.question || '').trim().slice(0, 2000);
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
    const mode = String(req.body?.mode || 'soru');

    if (!question) {
      res.status(400).json({ error: 'Lütfen bir soru veya konu yazın.' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error:
          'Yapay zekâ asistanı için GEMINI_API_KEY sunucu ortamında yapılandırılmamış. Lütfen Ayarlar > Gizli Anahtarlar (Secrets) panelinden anahtarı tanımlayın.',
      });
      return;
    }

    const systemInstruction = `Sen "Gönüllere Şifa" uygulamasının kaynaklı ve ihtiyatlı İslami bilgi asistanısın.
KESİN İLKELER:
1. Kesinlikle ayet veya hadis UYDURMA, mevcut ayet/hadis lafızlarını DEĞİŞTİRME.
2. Kendini müftü veya fetva makamı olarak TANITMA; fıkhi meselelerde "bu bilgi genel bilgilendirme amaçlıdır, bağlayıcı hüküm için yetkili bir âlime veya Diyanet Din İşleri Yüksek Kurulu'na danışın" uyarısını doğal biçimde koru.
3. Emin olmadığın rivayet, kaynak veya numaraları uydurmak yerine açıkça belirt ("uncertaintyNote" alanında).
4. Mezhepler arasında farklılık bulunan konularda (Hanefi, Şafii, Maliki, Hanbeli) tarafsız biçimde kısaca açıkla ("madhhabNote" alanında).
5. Üslubun saygılı, berrak, Türkçe ve gönül alıcı olsun.
6. Görev modu: ${mode}. (soru: genel soru, ayet: ayet açıklama, hadis: hadis açıklama, ilmihal: ilmihal özeti, kelime: Arapça kelime tahlili, ozet: metin özetleme).`;

    const contextLines = history
      .map((m: { role?: string; content?: string }) =>
        m && typeof m.content === 'string'
          ? `${m.role === 'user' ? 'Kullanıcı' : 'Asistan'}: ${m.content.slice(0, 500)}`
          : ''
      )
      .filter(Boolean)
      .join('\n');

    const promptInput = contextLines
      ? `Önceki konuşma özeti:\n${contextLines}\n\nYeni soru: ${question}`
      : question;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptInput,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: {
                type: 'string',
                description: 'Açık, berrak, kaynaklı Türkçe cevap.',
              },
              citations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    reference: { type: 'string' },
                    type: {
                      type: 'string',
                      enum: ["Kur'an", 'Hadis', 'İlmihal', 'Mezhep Görüşü', 'Genel'],
                    },
                  },
                  required: ['title', 'reference', 'type'],
                },
              },
              madhhabNote: {
                type: 'string',
                description: 'Varsa farklı mezhep görüşlerinin kısa ve tarafsız özeti.',
              },
              uncertaintyNote: {
                type: 'string',
                description: 'Kesin bilinmeyen veya fetva gerektiren noktalar için açık hatırlatma.',
              },
            },
            required: ['answer', 'citations'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Asistandan geçerli bir yanıt alınamadı.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        answer: string;
        citations?: { title: string; reference: string; type: string }[];
        madhhabNote?: string;
        uncertaintyNote?: string;
      };

      res.json({
        answer: parsed.answer,
        citations: Array.isArray(parsed.citations) ? parsed.citations : [],
        madhhabNote: parsed.madhhabNote || '',
        uncertaintyNote:
          parsed.uncertaintyNote ||
          'Bu yanıt genel bilgilendirme amaçlıdır; dini hüküm ve fetva yerine geçmez.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Bilinmeyen sunucu hatası';
      res.status(502).json({
        error: `Yapay zekâ servisine ulaşılamadı. (${msg.slice(0, 140)})`,
      });
    }
  });

  // Admin status
  app.get('/api/admin/status', (_req, res) => {
    const envConfigured = hasEnvPasscode();
    res.json({
      envConfigured,
      claimed: Boolean(claimedAdminHash),
      needsSetup: !envConfigured && !claimedAdminHash,
    });
  });

  // First-run admin claim (locks automatically once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/admin/setup', rateLimit(10), (req, res) => {
    if (hasEnvPasscode()) {
      res.status(409).json({
        error: 'Yönetim şifresi sunucu ortamında (ADMIN_PASSCODE) tanımlı. Lütfen giriş yapın.',
      });
      return;
    }
    if (claimedAdminHash) {
      res.status(409).json({ error: 'İlk yönetici hesabı zaten oluşturuldu. Lütfen giriş yapın.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email.includes('@') || password.length < 8) {
      res.status(400).json({
        error: 'Geçerli bir e-posta ve en az 8 karakterli güçlü bir şifre girin.',
      });
      return;
    }
    const { salt, hash } = hashSecret(password);
    claimedAdminHash = { salt, hash, email };

    const token = crypto.randomBytes(32).toString('hex');
    const session: AdminSession = {
      token,
      email,
      role: 'Süper Admin',
      createdAt: Date.now(),
      expiresAt: Date.now() + 8 * 3600 * 1000,
    };
    sessions.set(token, session);
    addAudit(email, 'Süper Admin', 'İlk yönetici hesabı oluşturuldu', 'Yönetim Paneli');

    res.status(201).json({ token, email, role: session.role });
  });

  // Admin login
  app.post('/api/admin/login', rateLimit(15), (req, res) => {
    const email = String(req.body?.email || 'admin@gonulleresifa.app').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const selectedRole: AdminRole = [
      'Süper Admin',
      'Admin',
      'İçerik Editörü',
      'Kaynak Doğrulayıcı',
      'Ses Editörü',
      'Moderatör',
      'Gönüllü',
    ].includes(req.body?.role)
      ? req.body.role
      : 'Süper Admin';

    let valid = false;
    if (hasEnvPasscode()) {
      valid = safeCompareString(password, process.env.ADMIN_PASSCODE!.trim());
    } else if (claimedAdminHash) {
      valid = verifySecret(password, claimedAdminHash.salt, claimedAdminHash.hash);
    } else {
      res.status(400).json({ error: 'Henüz yönetici şifresi tanımlanmadı. Önce kurulum yapın.' });
      return;
    }

    if (!valid) {
      addAudit(email, selectedRole, 'Başarısız giriş denemesi', 'Yönetim Paneli');
      res.status(401).json({ error: 'E-posta veya yönetim şifresi hatalı.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const session: AdminSession = {
      token,
      email,
      role: selectedRole,
      createdAt: Date.now(),
      expiresAt: Date.now() + 8 * 3600 * 1000,
    };
    sessions.set(token, session);
    addAudit(email, selectedRole, 'Yönetim oturumu açıldı', 'Yönetim Paneli');
    res.json({ token, email, role: selectedRole });
  });

  // Admin logout
  app.post('/api/admin/logout', requireAdmin, (req: AuthedRequest, res) => {
    const token = extractBearer(req);
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  // Admin dashboard overview
  app.get('/api/admin/overview', requireAdmin, (req: AuthedRequest, res) => {
    res.json({
      session: { email: req.adminSession!.email, role: req.adminSession!.role },
      stats: {
        totalContents: adminContents.length,
        publishedContents: adminContents.filter((c) => c.status === 'Yayında').length,
        pendingApproval: adminContents.filter((c) => c.status === 'Onay Bekliyor').length,
        feedbackCount: feedbacks.length,
        volunteerCount: serverVolunteers.length,
        activeSessions: sessions.size,
        apiCallCount,
        geminiConfigured: Boolean(ai),
        serverUptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        rateLimitActive: true,
      },
      settings: {
        maintenanceMode,
        appVersion,
      },
      contents: adminContents.map((c) => ({
        ...c,
        hasRollback: (contentRollbackMap.get(c.id)?.length || 0) > 0,
      })),
      auditLogs,
      feedbacks,
      volunteers: serverVolunteers,
    });
  });

  // Admin volunteer status update
  app.patch('/api/admin/volunteers/:id', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (!['Süper Admin', 'Admin', 'Moderatör'].includes(role)) {
      res.status(403).json({ error: 'Bu rol gönüllü başvuru durumunu değiştiremez.' });
      return;
    }
    const target = serverVolunteers.find((v) => v.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Başvuru bulunamadı.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (['Alındı', 'İnceleniyor', 'Onaylandı'].includes(nextStatus)) {
      target.status = nextStatus;
      addAudit(req.adminSession!.email, role, `Gönüllü durumu: ${nextStatus}`, target.fullName);
    }
    res.json(target);
  });

  // Admin create content
  app.post('/api/admin/content', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (!['Süper Admin', 'Admin', 'İçerik Editörü', 'Kaynak Doğrulayıcı'].includes(role)) {
      res.status(403).json({ error: 'Bu rol içerik ekleme yetkisine sahip değil.' });
      return;
    }
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const body = String(req.body?.body || '').trim().slice(0, 3000);
    const source = String(req.body?.source || 'Gönüllere Şifa Yayın Kurulu').trim().slice(0, 200);
    const kind = String(req.body?.kind || 'duyuru') as AdminContentItem['kind'];
    if (!title || !body) {
      res.status(400).json({ error: 'Başlık ve içerik alanı zorunludur.' });
      return;
    }

    const item: AdminContentItem = {
      id: `adm-${Date.now()}`,
      kind: ['duyuru', 'makale', 'hadis', 'dua', 'ayet_notu', 'kaynak', 'ses'].includes(kind)
        ? kind
        : 'duyuru',
      title,
      body,
      source,
      status: role === 'İçerik Editörü' ? 'Onay Bekliyor' : 'Yayında',
      updatedBy: req.adminSession!.email,
      updatedAt: new Date().toISOString(),
    };
    adminContents.unshift(item);
    addAudit(req.adminSession!.email, role, 'İçerik eklendi', title);
    res.status(201).json(item);
  });

  // Admin edit / approve / update content status (saves snapshot for rollback)
  app.patch('/api/admin/content/:id', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (!['Süper Admin', 'Admin', 'Kaynak Doğrulayıcı', 'Moderatör', 'İçerik Editörü'].includes(role)) {
      res.status(403).json({ error: 'Bu rol içerik düzenleme yetkisine sahip değil.' });
      return;
    }
    const target = adminContents.find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'İçerik bulunamadı.' });
      return;
    }
    const stack = contentRollbackMap.get(target.id) || [];
    stack.unshift({ ...target });
    contentRollbackMap.set(target.id, stack.slice(0, 5));

    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      target.title = req.body.title.trim().slice(0, 140);
    }
    if (typeof req.body?.body === 'string' && req.body.body.trim()) {
      target.body = req.body.body.trim().slice(0, 3000);
    }
    if (typeof req.body?.source === 'string' && req.body.source.trim()) {
      target.source = req.body.source.trim().slice(0, 200);
    }
    const nextStatus = req.body?.status;
    if (['Taslak', 'Onay Bekliyor', 'Yayında'].includes(nextStatus)) {
      if (role === 'İçerik Editörü' && nextStatus === 'Yayında') {
        res.status(403).json({ error: 'İçerik Editörü tek başına yayınlayamaz; ikinci onay gerekir.' });
        return;
      }
      target.status = nextStatus;
    }
    target.updatedBy = req.adminSession!.email;
    target.updatedAt = new Date().toISOString();
    addAudit(req.adminSession!.email, role, `İçerik güncellendi (${target.status})`, target.title);
    res.json(target);
  });

  // Admin rollback previous content snapshot
  app.post('/api/admin/content/:id/rollback', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (!['Süper Admin', 'Admin', 'Kaynak Doğrulayıcı'].includes(role)) {
      res.status(403).json({ error: 'Geri alma yalnızca Admin, Süper Admin veya Kaynak Doğrulayıcı yetkisindedir.' });
      return;
    }
    const idx = adminContents.findIndex((c) => c.id === req.params.id);
    const stack = contentRollbackMap.get(req.params.id);
    if (idx === -1 || !stack || stack.length === 0) {
      res.status(404).json({ error: 'Geri alınabilecek önceki sürüm bulunamadı.' });
      return;
    }
    const previous = stack.shift()!;
    adminContents[idx] = { ...previous, updatedBy: req.adminSession!.email, updatedAt: new Date().toISOString() };
    addAudit(req.adminSession!.email, role, 'İçerik geri alındı (rollback)', previous.title);
    res.json(adminContents[idx]);
  });

  // Admin mark feedback reviewed
  app.patch('/api/admin/feedback/:id', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (!['Süper Admin', 'Admin', 'Moderatör'].includes(role)) {
      res.status(403).json({ error: 'Bu rol geri bildirim durumunu değiştiremez.' });
      return;
    }
    const fb = feedbacks.find((f) => f.id === req.params.id);
    if (!fb) {
      res.status(404).json({ error: 'Geri bildirim bulunamadı.' });
      return;
    }
    fb.status = req.body?.status === 'İncelendi' ? 'İncelendi' : 'Yeni';
    addAudit(req.adminSession!.email, role, `Geri bildirim durumu: ${fb.status}`, fb.category);
    res.json(fb);
  });

  // Admin delete content
  app.delete('/api/admin/content/:id', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (!['Süper Admin', 'Admin'].includes(role)) {
      res.status(403).json({ error: 'İçerik silme yalnızca Admin ve Süper Admin yetkisindedir.' });
      return;
    }
    const idx = adminContents.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'İçerik bulunamadı.' });
      return;
    }
    const [removed] = adminContents.splice(idx, 1);
    addAudit(req.adminSession!.email, role, 'İçerik silindi', removed.title);
    res.json({ ok: true });
  });

  // Admin settings (maintenance mode, version)
  app.patch('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (role !== 'Süper Admin' && role !== 'Admin') {
      res.status(403).json({ error: 'Sistem ayarları yalnızca Süper Admin veya Admin tarafından değiştirilebilir.' });
      return;
    }
    if (typeof req.body?.maintenanceMode === 'boolean') {
      maintenanceMode = req.body.maintenanceMode;
    }
    if (typeof req.body?.appVersion === 'string' && req.body.appVersion.trim()) {
      appVersion = req.body.appVersion.trim().slice(0, 40);
    }
    addAudit(
      req.adminSession!.email,
      role,
      `Sistem ayarları güncellendi (Bakım: ${maintenanceMode ? 'Açık' : 'Kapalı'})`,
      appVersion
    );
    res.json({ maintenanceMode, appVersion });
  });

  // Admin downloadable PostgreSQL relational schema
  app.get('/api/admin/schema-sql', requireAdmin, (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(POSTGRES_SCHEMA_SQL);
  });

  // Admin publish new APK release manifest (Drivesız)
  app.post('/api/admin/release', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (role !== 'Süper Admin' && role !== 'Admin') {
      res.status(403).json({ error: 'Sürüm yayımlama yalnızca Süper Admin veya Admin yetkisindedir.' });
      return;
    }
    const pkg = String(req.body?.package_id || latestRelease.package_id).trim().slice(0, 120);
    const versionName = String(req.body?.version_name || '').trim().slice(0, 40);
    const versionCode = Math.max(1, Math.floor(Number(req.body?.version_code) || latestRelease.version_code));
    const targetProfile = req.body?.target_profile === 'release' ? 'release' : 'debug';
    const mandatory = Boolean(req.body?.mandatory);
    const releaseNotes = String(req.body?.release_notes || latestRelease.release_notes).trim().slice(0, 1200);
    const apkUrl = String(req.body?.apk_url || '/api/release/basim.apk').trim().slice(0, 500);
    const rawSha = String(req.body?.sha256 || '').trim().toLowerCase();
    const keystoreFp = String(req.body?.keystore_fingerprint || latestRelease.keystore_fingerprint).trim().slice(0, 128);

    if (!versionName) {
      res.status(400).json({ error: 'version_name alanı zorunludur.' });
      return;
    }
    if (rawSha && !/^[a-f0-9]{64}$/.test(rawSha)) {
      res.status(400).json({ error: 'SHA-256 alanı 64 karakter hexadecimal biçimde olmalıdır.' });
      return;
    }
    if (!apkUrl.startsWith('/') && !/^https?:\/\//i.test(apkUrl)) {
      res.status(400).json({ error: 'apk_url yalnızca güvenli / veya http(s):// adresi olabilir.' });
      return;
    }

    releaseHistory.unshift({ ...latestRelease });
    releaseHistory = releaseHistory.slice(0, 10);

    latestRelease = {
      app_name: 'Gönüllere Şifa',
      package_id: pkg,
      version_name: versionName,
      version_code: versionCode,
      target_profile: targetProfile,
      mandatory,
      release_notes: releaseNotes,
      apk_url: apkUrl,
      sha256: rawSha,
      keystore_fingerprint: keystoreFp,
      published_at: new Date().toISOString(),
      published_by: req.adminSession!.email,
    };
    appVersion = versionName;
    addAudit(req.adminSession!.email, role, `Sürüm yayımlandı (${targetProfile})`, `${pkg} v${versionName} (${versionCode})`);
    res.status(201).json(latestRelease);
  });

  // Admin rollback previous release manifest
  app.post('/api/admin/release/rollback', requireAdmin, (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (role !== 'Süper Admin' && role !== 'Admin') {
      res.status(403).json({ error: 'Sürüm geri alma yalnızca Süper Admin veya Admin yetkisindedir.' });
      return;
    }
    if (releaseHistory.length === 0) {
      res.status(404).json({ error: 'Geri alınabilecek önceki sürüm kaydı bulunmuyor.' });
      return;
    }
    const previous = releaseHistory.shift()!;
    latestRelease = {
      ...previous,
      published_at: new Date().toISOString(),
      published_by: `${req.adminSession!.email} (Rollback)`,
    };
    appVersion = latestRelease.version_name;
    addAudit(req.adminSession!.email, role, 'Sürüm geri alındı (rollback)', `v${latestRelease.version_name}`);
    res.json(latestRelease);
  });

  app.get('/api/admin/release/history', requireAdmin, (_req, res) => {
    res.json({ current: latestRelease, history: releaseHistory });
  });

  // Admin Capacitor CI build trigger (dispatches GitHub workflow if secrets exist; never fabricates APK)
  app.post('/api/admin/build', requireAdmin, async (req: AuthedRequest, res) => {
    const role = req.adminSession!.role;
    if (role !== 'Süper Admin' && role !== 'Admin') {
      res.status(403).json({ error: 'APK derleme tetikleme yalnızca Süper Admin veya Admin yetkisindedir.' });
      return;
    }
    const targetProfile = req.body?.targetProfile === 'release' ? 'release' : 'debug';
    const packageId = String(req.body?.packageId || latestRelease.package_id).trim().slice(0, 120);
    const versionName = String(req.body?.versionName || latestRelease.version_name).trim().slice(0, 40);
    const versionCode = Math.max(1, Math.floor(Number(req.body?.versionCode) || latestRelease.version_code));
    const startedAt = new Date().toISOString();

    const ghToken = process.env.GITHUB_TOKEN?.trim();
    const ghRepo = process.env.GITHUB_REPOSITORY?.trim();

    if (ghToken && ghRepo) {
      buildStatus = {
        state: 'queued',
        targetProfile,
        packageId,
        versionName,
        versionCode,
        startedAt,
        message: 'GitHub Actions Capacitor derlemesi sıraya alınıyor...',
        ciProvider: `GitHub Actions (${ghRepo})`,
      };
      try {
        const ghRes = await fetch(
          `https://api.github.com/repos/${ghRepo}/actions/workflows/build-apk.yml/dispatches`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${ghToken}`,
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              'User-Agent': 'GonullereSifa-CI-Bridge',
            },
            body: JSON.stringify({
              ref: 'main',
              inputs: { build_type: targetProfile },
            }),
          }
        );
        if (!ghRes.ok) {
          const detail = await ghRes.text().catch(() => '');
          buildStatus = {
            ...buildStatus,
            state: 'failed',
            finishedAt: new Date().toISOString(),
            message: `GitHub Actions dispatch HTTP ${ghRes.status}: ${detail.slice(0, 180)}`,
          };
          res.status(502).json(buildStatus);
          return;
        }
        buildStatus = {
          ...buildStatus,
          state: 'building',
          workflowRunUrl: `https://github.com/${ghRepo}/actions/workflows/build-apk.yml`,
          message: `GitHub Actions üzerinde Capacitor ${targetProfile} APK derlemesi başlatıldı.`,
        };
        addAudit(req.adminSession!.email, role, `CI derlemesi başlatıldı (${targetProfile})`, `${packageId} v${versionName}`);
        res.status(202).json(buildStatus);
        return;
      } catch (err) {
        buildStatus = {
          ...buildStatus,
          state: 'failed',
          finishedAt: new Date().toISOString(),
          message: err instanceof Error ? err.message : 'GitHub Actions bağlantısı kurulamadı.',
        };
        res.status(502).json(buildStatus);
        return;
      }
    }

    const realApk = resolveRealApkArtifactPath();
    if (realApk) {
      buildStatus = {
        state: 'ready',
        targetProfile,
        packageId,
        versionName,
        versionCode,
        startedAt,
        finishedAt: new Date().toISOString(),
        message: 'Sunucuda hazır derlenmiş gerçek basim.apk bulundu.',
        ciProvider: 'Yerel Derleme Çıktısı (build-out/basim.apk)',
      };
      res.json(buildStatus);
      return;
    }

    buildStatus = {
      state: 'failed',
      targetProfile,
      packageId,
      versionName,
      versionCode,
      startedAt,
      finishedAt: new Date().toISOString(),
      message:
        'Bu sunucuda GITHUB_TOKEN / GITHUB_REPOSITORY tanımlı değil ve Android SDK kurulu değil. Gerçek APK için .github/workflows/build-apk.yml veya build-worker.sh dosyasını indirin.',
      ciProvider: 'GitHub Actions / build-worker.sh',
    };
    addAudit(req.adminSession!.email, role, 'CI derleme denemesi (CI yapılandırması eksik)', `${packageId} v${versionName}`);
    res.json(buildStatus);
  });

  app.get('/api/admin/build/status', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildStatus);
  });

  // Admin broken-link & upstream source health checker
  app.get('/api/admin/link-check', requireAdmin, async (_req, res) => {
    const targets = [
      { label: 'AlQuran.cloud API (Fâtiha)', url: 'https://api.alquran.cloud/v1/surah/1/quran-uthmani' },
      { label: 'Islamic Network Ses CDN', url: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3' },
      { label: 'EveryAyah Yedek Ses CDN', url: 'https://everyayah.com/data/Alafasy_128kbps/001001.mp3' },
      { label: 'AlAdhan Namaz Vakti API', url: 'https://api.aladhan.com/v1/timingsByCity?city=Istanbul&country=Turkey&method=13' },
    ];
    const results = await Promise.all(
      targets.map(async (t) => {
        const start = Date.now();
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const resp = await fetch(t.url, { method: 'HEAD', signal: controller.signal });
          clearTimeout(timer);
          return {
            label: t.label,
            url: t.url,
            ok: resp.ok || resp.status === 405,
            status: resp.status,
            latencyMs: Date.now() - start,
          };
        } catch {
          return {
            label: t.label,
            url: t.url,
            ok: false,
            status: 0,
            latencyMs: Date.now() - start,
          };
        }
      })
    );
    res.json({ checkedAt: new Date().toISOString(), results });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build çıktı dosyası bulunamadı.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gönüllere Şifa server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot failed:', err);
  process.exit(1);
});
