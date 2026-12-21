import type { ApkConfig } from '../types/app';

export interface ReleaseManifest {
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
  artifactAvailable?: boolean;
}

export interface BuildStatusReport {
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

export const DEFAULT_APK_CONFIG: ApkConfig = {
  packageId: 'com.gonulleresifa.app',
  versionName: '1.0.0',
  versionCode: 1,
  targetProfile: 'debug',
  apiBase: '',
  downloadUrl: '',
  expectedSha256: '',
  mandatory: false,
  releaseNotes:
    'Gönüllere Şifa Android sürümü — Kur’an-ı Kerim, çoklu namaz vakti motoru, Tarteel ezber, kıble, zikirmatik, notlar ve çevrimdışı PWA uyumu.',
};

export function sanitizePackageId(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/[^a-z0-9._]/g, '');
  if (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_APK_CONFIG.packageId;
}

export function isValidPackageId(input: string): boolean {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(input.trim());
}

export function sanitizeVersionName(input: string): string {
  const cleaned = input.trim().replace(/[^0-9A-Za-z.\-+]/g, '');
  return cleaned || DEFAULT_APK_CONFIG.versionName;
}

export function sanitizeApiBase(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

export function isValidSha256Hex(input: string): boolean {
  return /^[a-f0-9]{64}$/i.test(input.trim());
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function computeBufferSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Bu tarayıcı Web Crypto SHA-256 özelliğini desteklemiyor.');
  }
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function verifyKeystoreCompatibility(params: {
  packageId: string;
  currentFingerprint?: string;
  incomingFingerprint?: string;
}): { compatible: boolean; message: string } {
  const pkg = sanitizePackageId(params.packageId);
  const cur = (params.currentFingerprint || '').trim();
  const inc = (params.incomingFingerprint || '').trim();
  if (!cur || !inc) {
    return {
      compatible: false,
      message: `${pkg} paketi üzerinde güncelleme kurarken aynı Android keystore imzası zorunludur; aksi halde cihaz "Paket çakışması" verir.`,
    };
  }
  if (cur.toLowerCase() !== inc.toLowerCase()) {
    return {
      compatible: false,
      message: `Keystore parmak izi uyuşmuyor (${cur.slice(0, 18)}… ≠ ${inc.slice(0, 18)}…). Mevcut uygulama kaldırılmadan üzerine kurulum başarısız olur.`,
    };
  }
  return {
    compatible: true,
    message: `Keystore imza parmak izi eşleşti (${pkg}); mevcut kurulum üzerine güvenli güncelleme yapılabilir.`,
  };
}

export async function fetchLatestRelease(
  apiBase = '',
  signal?: AbortSignal
): Promise<ReleaseManifest> {
  const base = sanitizeApiBase(apiBase);
  const url = `${base}/api/release/latest`;
  const res = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`Sürüm sunucusu HTTP ${res.status} döndürdü.`);
  }
  const data = (await res.json()) as Partial<ReleaseManifest>;
  if (!data || typeof data !== 'object' || !data.version_name || !data.package_id) {
    throw new Error('Geçersiz sürüm manifesti alındı.');
  }
  return {
    app_name: data.app_name || 'Gönüllere Şifa',
    package_id: sanitizePackageId(data.package_id),
    version_name: sanitizeVersionName(data.version_name),
    version_code: Math.max(1, Number(data.version_code) || 1),
    target_profile: data.target_profile === 'release' ? 'release' : 'debug',
    mandatory: Boolean(data.mandatory),
    release_notes: String(data.release_notes || ''),
    apk_url: String(data.apk_url || '/api/release/basim.apk'),
    sha256: String(data.sha256 || ''),
    keystore_fingerprint: String(data.keystore_fingerprint || ''),
    published_at: String(data.published_at || new Date().toISOString()),
    artifactAvailable: Boolean(data.artifactAvailable),
  };
}

export async function verifyDownloadedBufferIntegrity(
  buffer: ArrayBuffer,
  expectedSha256: string
): Promise<{ actualSha256: string; sizeBytes: number }> {
  const expected = expectedSha256.trim().toLowerCase();
  if (expected && !isValidSha256Hex(expected)) {
    throw new Error('Beklenen SHA-256 değeri 64 karakterlik hexadecimal biçimde değil.');
  }
  const actualSha256 = await computeBufferSha256Hex(buffer);
  if (expected && actualSha256 !== expected) {
    throw new Error(
      `SHA-256 bütünlük doğrulaması başarısız! İndirme iptal edildi (Beklenen: ${expected.slice(0, 12)}…, Hesaplanan: ${actualSha256.slice(0, 12)}…).`
    );
  }
  return { actualSha256, sizeBytes: buffer.byteLength };
}

export async function streamVerifyApkDownload(options: {
  url: string;
  expectedSha256?: string;
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number | null) => void;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; actualSha256: string; sizeBytes: number }> {
  const { url, expectedSha256 = '', onProgress, signal } = options;
  if (!isSafeHttpUrl(url)) {
    throw new Error('Geçersiz veya güvensiz APK indirme adresi.');
  }
  const res = await fetch(url, { method: 'GET', cache: 'no-store', signal });
  if (!res.ok) {
    let serverErr = '';
    try {
      const json = (await res.json()) as { error?: string };
      if (json?.error) serverErr = json.error;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(serverErr || `APK indirilemedi (HTTP ${res.status}).`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error('Sunucu geçerli bir .apk ikili dosyası yerine metin/HTML yanıtı döndürdü.');
  }

  const totalRaw = res.headers.get('content-length');
  const totalBytes = totalRaw ? Number(totalRaw) : null;
  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        if (onProgress) {
          const pct = totalBytes && totalBytes > 0 ? Math.min(100, Math.round((loaded / totalBytes) * 100)) : 50;
          onProgress(pct, loaded, totalBytes);
        }
      }
    }
  } else {
    const ab = await res.arrayBuffer();
    const arr = new Uint8Array(ab);
    chunks.push(arr);
    loaded = arr.byteLength;
    onProgress?.(100, loaded, loaded);
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const { actualSha256, sizeBytes } = await verifyDownloadedBufferIntegrity(
    merged.buffer,
    expectedSha256
  );

  return {
    blob: new Blob([merged], { type: 'application/vnd.android.package-archive' }),
    actualSha256,
    sizeBytes,
  };
}

export function buildApkShareSummary(
  config: ApkConfig,
  options?: { fileName?: string; sha256?: string; fileSizeBytes?: number }
): string {
  const packageId = sanitizePackageId(config.packageId);
  const versionName = sanitizeVersionName(config.versionName);
  const targetProfile = config.targetProfile === 'release' ? 'release' : 'debug';
  const lines = [
    `Gönüllere Şifa Android APK v${versionName} (${packageId} · ${targetProfile})`,
    config.releaseNotes.trim(),
  ];
  if (options?.fileName) {
    lines.push(
      `Dosya: ${options.fileName}${
        typeof options.fileSizeBytes === 'number' ? ` (${formatFileSize(options.fileSizeBytes)})` : ''
      }`
    );
  }
  if (options?.sha256) {
    lines.push(`SHA-256: ${options.sha256}`);
  }
  if (isSafeHttpUrl(config.downloadUrl)) {
    lines.push(`İndirme Bağlantısı: ${config.downloadUrl.trim()}`);
  }
  return lines.filter(Boolean).join('\n');
}

export function generateCapacitorConfig(config: ApkConfig): string {
  const packageId = sanitizePackageId(config.packageId);
  return `// Capacitor Android yapılandırması — Gönüllere Şifa
const config = {
  appId: '${packageId}',
  appName: 'Gönüllere Şifa',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#080B0A',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#080B0A',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0F4C3A',
    },
  },
};

export default config;
`;
}

export function generateBuildApkWorkflowYaml(config: ApkConfig): string {
  const packageId = sanitizePackageId(config.packageId);
  const versionName = sanitizeVersionName(config.versionName);
  const versionCode = Math.max(1, Math.floor(Number(config.versionCode) || 1));
  const targetProfile = config.targetProfile === 'release' ? 'release' : 'debug';

  return `name: Build Android APK & Publish Release (Capacitor)

on:
  workflow_dispatch:
    inputs:
      build_type:
        description: 'APK derleme türü (debug veya release)'
        required: true
        default: '${targetProfile}'
        type: choice
        options:
          - debug
          - release
  push:
    branches:
      - main
    tags:
      - 'v*'

permissions:
  contents: read

env:
  APP_PACKAGE_ID: '${packageId}'
  APP_VERSION_NAME: '${versionName}'
  APP_VERSION_CODE: '${versionCode}'
  APP_TARGET_PROFILE: '${targetProfile}'

jobs:
  build-apk:
    name: Web Derleme + Capacitor Android APK + Release Manifest
    runs-on: ubuntu-latest
    timeout-minutes: 25

    steps:
      - name: Depoyu indir
        uses: actions/checkout@v4

      - name: Node.js 22 kur
        uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'

      - name: Java 21 (Temurin) kur
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Android SDK ortamını kur
        uses: android-actions/setup-android@v3

      - name: Bağımlılıkları yükle
        run: npm ci

      - name: Web uygulamasını derle (dist/)
        run: npm run build

      - name: Capacitor CLI ve Android platformunu hazırla
        run: |
          npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          npx cap sync android

      - name: Sürüm bilgilerini Android Gradle dosyasına uygula
        run: |
          node -e '
            const fs = require("fs");
            const gradlePath = "android/app/build.gradle";
            if (fs.existsSync(gradlePath)) {
              let content = fs.readFileSync(gradlePath, "utf8");
              content = content.replace(/applicationId\\s+"[^"]+"/, \`applicationId "\${process.env.APP_PACKAGE_ID}"\`);
              content = content.replace(/versionName\\s+"[^"]+"/, \`versionName "\${process.env.APP_VERSION_NAME}"\`);
              content = content.replace(/versionCode\\s+\\d+/, \`versionCode \${process.env.APP_VERSION_CODE}\`);
              fs.writeFileSync(gradlePath, content);
            }
          '

      - name: İmza anahtarını hazırla (yalnızca release ve secret varsa)
        id: signing
        if: \${{ inputs.build_type == 'release' || startsWith(github.ref, 'refs/tags/v') }}
        env:
          KEYSTORE_B64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
        run: |
          if [ -n "$KEYSTORE_B64" ]; then
            echo "$KEYSTORE_B64" | base64 -d > android/app/release-keystore.jks
            echo "signed=true" >> "$GITHUB_OUTPUT"
          else
            echo "signed=false" >> "$GITHUB_OUTPUT"
          fi

      - name: Debug APK derle (assembleDebug)
        if: \${{ (inputs.build_type != 'release' && !startsWith(github.ref, 'refs/tags/v')) || steps.signing.outputs.signed != 'true' }}
        working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug --no-daemon
          mkdir -p ../build-out
          cp app/build/outputs/apk/debug/app-debug.apk "../build-out/basim.apk"
          cp app/build/outputs/apk/debug/app-debug.apk "../build-out/gonullere-sifa-\${APP_VERSION_NAME}-debug.apk"

      - name: İmzalı Release APK derle (assembleRelease)
        if: \${{ steps.signing.outputs.signed == 'true' }}
        working-directory: android
        env:
          KEYSTORE_PASSWORD: \${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          KEY_ALIAS: \${{ secrets.ANDROID_KEY_ALIAS }}
          KEY_PASSWORD: \${{ secrets.ANDROID_KEY_PASSWORD }}
        run: |
          chmod +x gradlew
          ./gradlew assembleRelease --no-daemon \\
            -Pandroid.injected.signing.store.file="$PWD/app/release-keystore.jks" \\
            -Pandroid.injected.signing.store.password="$KEYSTORE_PASSWORD" \\
            -Pandroid.injected.signing.key.alias="$KEY_ALIAS" \\
            -Pandroid.injected.signing.key.password="$KEY_PASSWORD"
          mkdir -p ../build-out
          cp app/build/outputs/apk/release/app-release.apk "../build-out/basim.apk"
          cp app/build/outputs/apk/release/app-release.apk "../build-out/gonullere-sifa-\${APP_VERSION_NAME}-release.apk"

      - name: SHA-256 ve release-manifest.json üret
        run: |
          cd build-out
          sha256sum basim.apk > SHA256SUMS.txt
          APK_SHA=$(cut -d ' ' -f 1 SHA256SUMS.txt)
          cat <<EOF > release-manifest.json
          {
            "app_name": "Gönüllere Şifa",
            "package_id": "\${APP_PACKAGE_ID}",
            "version_name": "\${APP_VERSION_NAME}",
            "version_code": \${APP_VERSION_CODE},
            "sha256": "\${APK_SHA}",
            "published_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
          }
          EOF

      - name: Geçici imza anahtarını temizle
        if: always()
        run: rm -f android/app/release-keystore.jks

      - name: APK ve SHA-256 dosyasını GitHub Artifact olarak yükle
        uses: actions/upload-artifact@v4
        with:
          name: gonullere-sifa-apk
          path: |
            build-out/*.apk
            build-out/SHA256SUMS.txt
            build-out/release-manifest.json
          retention-days: 30

      - name: Sürüm manifestini backend API'ye bildir (isteğe bağlı)
        if: \${{ secrets.RELEASE_API_URL != '' && secrets.RELEASE_PUBLISH_TOKEN != '' }}
        env:
          RELEASE_API_URL: \${{ secrets.RELEASE_API_URL }}
          RELEASE_PUBLISH_TOKEN: \${{ secrets.RELEASE_PUBLISH_TOKEN }}
        run: |
          curl -fsSL -X POST "\${RELEASE_API_URL%/}/api/admin/release" \\
            -H "Authorization: Bearer \${RELEASE_PUBLISH_TOKEN}" \\
            -H "Content-Type: application/json" \\
            -d @build-out/release-manifest.json
`;
}

export function generateBuildWorkerScript(config: ApkConfig): string {
  const packageId = sanitizePackageId(config.packageId);
  const versionName = sanitizeVersionName(config.versionName);
  const versionCode = Math.max(1, Math.floor(Number(config.versionCode) || 1));
  const profile = config.targetProfile === 'release' ? 'release' : 'debug';

  return `#!/usr/bin/env bash
set -euo pipefail

# Gönüllere Şifa — Yerel / Sunucu Capacitor Android APK Derleme İşçisi (build-worker.sh)
APP_PACKAGE_ID="\${APP_PACKAGE_ID:-${packageId}}"
APP_VERSION_NAME="\${APP_VERSION_NAME:-${versionName}}"
APP_VERSION_CODE="\${APP_VERSION_CODE:-${versionCode}}"
BUILD_PROFILE="\${BUILD_PROFILE:-${profile}}"

echo "[1/5] Web uygulaması derleniyor (dist/)..."
npm ci
npm run build

echo "[2/5] Capacitor Android projesi senkronize ediliyor..."
npx --no-install cap sync android || {
  npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
  [ -d android ] || npx cap add android
  npx cap sync android
}

echo "[3/5] Gradle kimlik ve sürüm bilgileri yazılıyor..."
node -e '
  const fs = require("fs");
  const p = "android/app/build.gradle";
  if (fs.existsSync(p)) {
    let txt = fs.readFileSync(p, "utf8");
    txt = txt.replace(/applicationId\\s+"[^"]+"/, \`applicationId "\${process.env.APP_PACKAGE_ID}"\`);
    txt = txt.replace(/versionName\\s+"[^"]+"/, \`versionName "\${process.env.APP_VERSION_NAME}"\`);
    txt = txt.replace(/versionCode\\s+\\d+/, \`versionCode \${process.env.APP_VERSION_CODE}\`);
    fs.writeFileSync(p, txt);
  }
'

echo "[4/5] Gradle derlemesi (\${BUILD_PROFILE}) başlatılıyor..."
mkdir -p build-out
cd android
chmod +x gradlew
if [ "$BUILD_PROFILE" = "release" ] && [ -n "\${ANDROID_KEYSTORE_PATH:-}" ]; then
  ./gradlew assembleRelease --no-daemon \\
    -Pandroid.injected.signing.store.file="$ANDROID_KEYSTORE_PATH" \\
    -Pandroid.injected.signing.store.password="$ANDROID_KEYSTORE_PASSWORD" \\
    -Pandroid.injected.signing.key.alias="$ANDROID_KEY_ALIAS" \\
    -Pandroid.injected.signing.key.password="$ANDROID_KEY_PASSWORD"
  cp app/build/outputs/apk/release/app-release.apk ../build-out/basim.apk
else
  ./gradlew assembleDebug --no-daemon
  cp app/build/outputs/apk/debug/app-debug.apk ../build-out/basim.apk
fi
cd ..

echo "[5/5] SHA-256 ve release-manifest.json üretiliyor..."
SHA256_VAL=$(sha256sum build-out/basim.apk | awk '{print $1}')
cat <<EOF > build-out/release-manifest.json
{
  "app_name": "Gönüllere Şifa",
  "package_id": "\${APP_PACKAGE_ID}",
  "version_name": "\${APP_VERSION_NAME}",
  "version_code": \${APP_VERSION_CODE},
  "target_profile": "\${BUILD_PROFILE}",
  "sha256": "\${SHA256_VAL}",
  "published_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF
echo "Tamamlandı: build-out/basim.apk (SHA-256: \${SHA256_VAL})"
`;
}

export function generateStandaloneServerJs(): string {
  return `// Gönüllere Şifa — Sürüm Yönetimi & Capacitor CI Köprüsü (server.js)
import express from 'express';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(express.json({ limit: '1mb' }));

let currentRelease = {
  app_name: 'Gönüllere Şifa',
  package_id: 'com.gonulleresifa.app',
  version_name: '1.0.0',
  version_code: 1,
  target_profile: 'debug',
  mandatory: false,
  release_notes: 'İlk külliye sürümü.',
  apk_url: '/api/release/basim.apk',
  sha256: '',
  published_at: new Date().toISOString(),
};

app.get('/api/release/latest', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const apkExists = fs.existsSync(path.resolve(process.cwd(), 'build-out/basim.apk'));
  res.json({ ...currentRelease, artifactAvailable: apkExists });
});

app.get('/api/release/basim.apk', (_req, res) => {
  const apkPath = path.resolve(process.cwd(), 'build-out/basim.apk');
  if (!fs.existsSync(apkPath)) {
    return res.status(404).json({
      error: 'Gerçek basim.apk henüz derlenmedi; sahte APK üretilmez.',
    });
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  return res.sendFile(apkPath);
});

app.post('/api/admin/release', (req, res) => {
  const auth = req.headers.authorization || '';
  if (!process.env.ADMIN_TOKEN || auth !== \`Bearer \${process.env.ADMIN_TOKEN}\`) {
    return res.status(401).json({ error: 'Yetkisiz istek.' });
  }
  currentRelease = {
    ...currentRelease,
    ...req.body,
    published_at: new Date().toISOString(),
  };
  return res.json(currentRelease);
});

app.listen(process.env.PORT || 3000);
`;
}

export function generateManifestJson(): string {
  return JSON.stringify(
    {
      name: 'Gönüllere Şifa — Dijital İslami Külliye',
      short_name: 'Gönüllere Şifa',
      description:
        "Kur'an-ı Kerim, çoklu kaynak namaz vakti motoru, kıble pusulası, Tarteel sesli ezber ve ibadet defteri.",
      start_url: '/#avlu',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: '#080B0A',
      theme_color: '#0F4C3A',
      lang: 'tr',
      icons: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    null,
    2
  );
}

export function generateServiceWorkerJs(): string {
  return `// Gönüllere Şifa — Çevrimdışı Service Worker (sw.js)
const CACHE_NAME = 'gs-kulliye-shell-v2';
const PRECACHE_URLS = ['/', '/#avlu', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/release/') || url.pathname.startsWith('/api/admin/')) {
    return; // Sürüm ve yönetim uçları daima ağdan no-store okunur
  }
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached ||
      fetch(event.request).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
    )
  );
});
`;
}

export function generateSqliteRoomSchemaSql(): string {
  return `-- Gönüllere Şifa Android (Room / SQLite v2) Yerel Veritabanı Şeması
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Yetiskin',
  daily_goal_pages INTEGER NOT NULL DEFAULT 4,
  daily_zikr_goal INTEGER NOT NULL DEFAULT 100,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cached_surahs (
  cache_key TEXT PRIMARY KEY,
  surah_number INTEGER NOT NULL,
  translation_edition TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  cached_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ayah_notes (
  id TEXT PRIMARY KEY,
  surah_number INTEGER NOT NULL,
  ayah_number INTEGER NOT NULL,
  surah_name TEXT NOT NULL,
  note_text TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tarteel_cards (
  ref_key TEXT PRIMARY KEY,
  surah_number INTEGER NOT NULL,
  ayah_number INTEGER NOT NULL,
  strength TEXT NOT NULL,
  interval_days INTEGER NOT NULL,
  reps INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  next_review_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tarteel_mistakes (
  id TEXT PRIMARY KEY,
  surah_number INTEGER NOT NULL,
  ayah_number INTEGER NOT NULL,
  word_text TEXT,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offline_action_queue (
  id TEXT PRIMARY KEY,
  action_kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  queued_at TEXT NOT NULL
);
`;
}

export interface CatalogSectionSummary {
  sectionNo: string;
  title: string;
  range: string;
  targetTab: string;
  highlights: string;
}

export const FEATURE_CATALOG_MATRIX: CatalogSectionSummary[] = [
  { sectionNo: '1', title: "Kur'an-ı Kerîm ve Mushaf", range: '1–50', targetTab: '#kuran', highlights: 'Medine Mushafı, 114 sûre, hatim checksum, RTL/hareke koruma, çift yönlü Defterim not & ayraç' },
  { sectionNo: '2', title: 'Sesli Kur’an & Tarteel Ezber Koçluğu', range: '51–85 & 667–738', targetTab: '#tab-tarteel', highlights: 'Web Audio RMS/VAD, kalibrasyon, noise gate, pil tasarrufu DSP, A-B döngü, SM-2, tecvit/mahreç' },
  { sectionNo: '3', title: 'Çoklu Namaz Vakitleri & Ezan', range: '86–124', targetTab: '#ibadet', highlights: 'Diyanet, Fazilet, Astronomik (verified: false) matrisi, manuel temkin, şehir & Asr Hanefî' },
  { sectionNo: '4', title: 'Kıble Pusulası & Yakın Camiler', range: '125–140', targetTab: '#ibadet', highlights: 'Manyetik sapma telafisi, kalibrasyon uyarısı, offline büyük daire hesabı, AR fallback' },
  { sectionNo: '5', title: 'Dua, Zikirmatik & Esmaü’l-Hüsna', range: '141–188', targetTab: '#ibadet', highlights: '99 Esma, offline topluluk kuyruğu + çakışma birleştirme, günlük hedef & ses/titreşim' },
  { sectionNo: '6', title: 'Hadis & İslami Kütüphane', range: '189–220', targetTab: '#kesfet', highlights: 'Tahric & sıhhat rozeti, kaynak kilitli paylaşım/kopyalama, Siyer/İlmihal/Sahabe arşivi' },
  { sectionNo: '7', title: 'İbadet Defteri & Kaza/Oruç Takibi', range: '221–249', targetTab: '#ibadet', highlights: 'Esnek namaz serisi, kaza düşümü, otomatik oruç düşümü, zekât/sadaka hesaplayıcı' },
  { sectionNo: '8–12', title: 'Akademi, Takvim, Yapay Zekâ Asistan & Topluluk', range: '250–490', targetTab: '#kesfet', highlights: 'Elif-Ba/Tecvid dersleri, 20 soruluk quiz, Hicri günler, kaynaklı Gemini asistan, hatim halkası' },
  { sectionNo: '13–21', title: 'Avlu, Tasarım, Erişilebilirlik, PWA & Kesinti Modu', range: '491–666', targetTab: '#avlu', highlights: 'Zümrüt/OLED/Krem tema, sürükle-bırak Avlu kartları, GS2 QR eşitleme, Kesinti/Afet kılavuzu' },
  { sectionNo: '22–28', title: 'Drivesız APK, SHA-256, IndexedDB v2 & RBAC Yönetimi', range: '739–765', targetTab: '#tab-apk', highlights: 'GET /api/release/latest, ReadableStream SHA-256 doğrulama, Capacitor CI, IDB v2, gs_state_v2' },
];
