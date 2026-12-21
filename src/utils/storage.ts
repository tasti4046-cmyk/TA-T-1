export const STORAGE_KEY = 'gs_state_v2';
export const LEGACY_STORAGE_KEY = 'gonullere_sifa_state_v1';
export const STORAGE_SCHEMA_VERSION = 2;

export interface VersionedStorageMeta {
  schemaVersion: number;
  updatedAt: string;
  migratedFromV1?: boolean;
  app: 'Gönüllere Şifa';
}

const META_KEY = 'gonullere_sifa_meta_v2';

export function getStorageSchemaInfo(): VersionedStorageMeta {
  const fallback: VersionedStorageMeta = {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    app: 'Gönüllere Şifa',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<VersionedStorageMeta>;
    return {
      schemaVersion:
        typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : STORAGE_SCHEMA_VERSION,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt,
      migratedFromV1: Boolean(parsed.migratedFromV1),
      app: 'Gönüllere Şifa',
    };
  } catch {
    return fallback;
  }
}

export function migrateLegacyStateObject<T extends object>(
  rawInput: unknown,
  fallback: T
): T {
  if (!rawInput || typeof rawInput !== 'object') return fallback;
  const parsed = rawInput as Record<string, unknown>;
  const data =
    parsed.schemaVersion && parsed.data && typeof parsed.data === 'object'
      ? (parsed.data as Partial<T>)
      : (parsed as Partial<T>);

  // Clean legacy driveFolderId field from apkConfig while preserving downloadUrl/packageId/versionName
  const merged = { ...fallback, ...data } as Record<string, unknown>;
  if (merged.settings && typeof merged.settings === 'object') {
    const settings = { ...(merged.settings as Record<string, unknown>) };
    if (settings.apkConfig && typeof settings.apkConfig === 'object') {
      const apkCfg = { ...(settings.apkConfig as Record<string, unknown>) };
      delete apkCfg.driveFolderId;
      settings.apkConfig = apkCfg;
    }
    merged.settings = settings;
  }
  return merged as T;
}

export function loadStoredState<T extends object>(fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      return migrateLegacyStateObject(JSON.parse(rawV2), fallback);
    }

    // Non-destructive automatic migration from gonullere_sifa_state_v1 -> gs_state_v2
    const rawV1 = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const migrated = migrateLegacyStateObject(JSON.parse(rawV1), fallback);
      saveStoredState(migrated, true);
      return migrated;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveStoredState<T>(state: T, migratedFromV1 = false): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const envelope = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      app: 'Gönüllere Şifa',
      updatedAt: new Date().toISOString(),
      data: state,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    const prevMeta = getStorageSchemaInfo();
    const meta: VersionedStorageMeta = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      updatedAt: envelope.updatedAt,
      migratedFromV1: migratedFromV1 || Boolean(prevMeta.migratedFromV1),
      app: 'Gönüllere Şifa',
    };
    window.localStorage.setItem(META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.localStorage.removeItem(META_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function exportStateAsJson<T>(state: T): string {
  return JSON.stringify(
    {
      app: 'Gönüllere Şifa',
      exportedAt: new Date().toISOString(),
      storageKey: STORAGE_KEY,
      schemaVersion: STORAGE_SCHEMA_VERSION,
      data: state,
    },
    null,
    2
  );
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType = 'application/json'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
