import type { AppStateData, AyahNote, BookmarkItem, SpiritualTask } from '../types/app';
import { STORAGE_SCHEMA_VERSION } from './storage';

const SYNC_PREFIX = 'GS2:';
const QR_SAFE_MAX_LENGTH = 1400;

export interface DeviceSyncPayload {
  schemaVersion: number;
  createdAt: string;
  settings: Partial<AppStateData['settings']>;
  hatim: AppStateData['hatim'];
  kaza: AppStateData['kaza'];
  quizStats: AppStateData['quizStats'];
  completedLessons: string[];
  memorizedSurahs: number[];
  favoriteMosques: string[];
  favoriteEsma?: number[];
  notes?: AyahNote[];
  bookmarks?: BookmarkItem[];
  tasks?: SpiritualTask[];
  joinedCommunityIds?: string[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function buildSyncPayload(state: AppStateData, compact = false): DeviceSyncPayload {
  const joinedCommunityIds = (state.communityItems || [])
    .filter((c) => c.joined)
    .map((c) => c.id)
    .slice(0, 30);

  const notes = compact
    ? []
    : (state.notes || []).slice(0, 40).map((n) => ({
        ...n,
        text: n.text.slice(0, 280),
      }));

  const bookmarks = compact
    ? []
    : (state.bookmarks || []).slice(0, 50).map((b) => ({
        id: b.id,
        type: b.type,
        refKey: b.refKey,
        title: b.title.slice(0, 80),
        subtitle: b.subtitle.slice(0, 120),
        source: b.source.slice(0, 60),
        createdAt: b.createdAt,
      }));

  const tasks = compact
    ? []
    : (state.tasks || []).slice(0, 25).map((t) => ({
        ...t,
        title: t.title.slice(0, 100),
      }));

  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    settings: {
      displayName: state.settings.displayName,
      city: state.settings.city,
      calculationMethod: state.settings.calculationMethod,
      asrMethod: state.settings.asrMethod,
      prayerOffsetMinutes: state.settings.prayerOffsetMinutes,
      theme: state.settings.theme,
      translationEdition: state.settings.translationEdition,
      reciterId: state.settings.reciterId,
      dailyQuranGoalPages: state.settings.dailyQuranGoalPages,
      dailyZikrGoal: state.settings.dailyZikrGoal,
      apkConfig: state.settings.apkConfig,
    },
    hatim: state.hatim,
    kaza: state.kaza,
    quizStats: state.quizStats,
    completedLessons: state.completedLessons.slice(0, 60),
    memorizedSurahs: state.memorizedSurahs.slice(0, 114),
    favoriteMosques: state.favoriteMosques.slice(0, 40),
    favoriteEsma: (state.favoriteEsma || []).slice(0, 99),
    notes,
    bookmarks,
    tasks,
    joinedCommunityIds,
  };
}

export function encodeDeviceSyncCode(state: AppStateData): string {
  const payload = buildSyncPayload(state, false);
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${SYNC_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function buildQrSafeSyncCode(state: AppStateData): {
  fullCode: string;
  qrCode: string;
  isCompactQr: boolean;
} {
  const fullCode = encodeDeviceSyncCode(state);
  if (fullCode.length <= QR_SAFE_MAX_LENGTH) {
    return { fullCode, qrCode: fullCode, isCompactQr: false };
  }
  const compactPayload = buildSyncPayload(state, true);
  const compactBytes = new TextEncoder().encode(JSON.stringify(compactPayload));
  return {
    fullCode,
    qrCode: `${SYNC_PREFIX}${bytesToBase64Url(compactBytes)}`,
    isCompactQr: true,
  };
}

export function decodeDeviceSyncCode(rawCode: string): DeviceSyncPayload | null {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(SYNC_PREFIX)) return null;
  const body = trimmed.slice(SYNC_PREFIX.length);
  if (!body) return null;
  try {
    const bytes = base64UrlToBytes(body);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<DeviceSyncPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.settings || typeof parsed.settings !== 'object') {
      return null;
    }
    return {
      schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 2,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      settings: parsed.settings,
      hatim: parsed.hatim as AppStateData['hatim'],
      kaza: parsed.kaza as AppStateData['kaza'],
      quizStats: parsed.quizStats as AppStateData['quizStats'],
      completedLessons: Array.isArray(parsed.completedLessons) ? parsed.completedLessons : [],
      memorizedSurahs: Array.isArray(parsed.memorizedSurahs) ? parsed.memorizedSurahs : [],
      favoriteMosques: Array.isArray(parsed.favoriteMosques) ? parsed.favoriteMosques : [],
      favoriteEsma: Array.isArray(parsed.favoriteEsma) ? parsed.favoriteEsma : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      joinedCommunityIds: Array.isArray(parsed.joinedCommunityIds) ? parsed.joinedCommunityIds : [],
    };
  } catch {
    return null;
  }
}
