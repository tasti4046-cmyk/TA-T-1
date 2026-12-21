export type NavTab = 'avlu' | 'kuran' | 'kesfet' | 'ibadet' | 'tarteel' | 'apk' | 'profil';

export type ThemeMode = 'dark' | 'oled' | 'light';

export type CalculationMethod = 'diyanet' | 'fazilet' | 'astronomik';

export type PrayerName = 'imsak' | 'gunes' | 'ogle' | 'ikindi' | 'aksam' | 'yatsi';

export interface CityLocation {
  id: string;
  city: string;
  district: string;
  lat: number;
  lon: number;
  tzOffset: number; // hours east of UTC, e.g., 3 for Turkey
}

export interface DailyPrayerTimes {
  date: string; // YYYY-MM-DD
  imsak: string;
  gunes: string;
  ogle: string;
  ikindi: string;
  aksam: string;
  yatsi: string;
  source: CalculationMethod;
  providerLabel: string;
  verified: boolean;
}

export interface AvluCardConfig {
  id:
    | 'prayer'
    | 'daily_wisdom'
    | 'worship_summary'
    | 'quran_hatim'
    | 'quick_actions'
    | 'daily_tasks'
    | 'favorites'
    | 'religious_days';
  label: string;
  visible: boolean;
  order: number;
}

export interface SurahSummary {
  number: number;
  nameArabic: string;
  nameTurkish: string;
  meaningTurkish: string;
  revelationType: 'Mekki' | 'Medeni';
  ayahCount: number;
  juzStart: number;
}

export interface QuranAyah {
  numberInSurah: number;
  globalNumber: number;
  arabic: string;
  translation: string;
  transliteration?: string;
  tafsir?: string;
  page?: number;
  juz?: number;
}

export interface BookmarkItem {
  id: string;
  type: 'ayah' | 'hadith' | 'dua' | 'mosque';
  refKey: string;
  title: string;
  subtitle: string;
  arabic?: string;
  source: string;
  createdAt: string;
}

export interface AyahNote {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  text: string;
  updatedAt: string;
}

export interface ReadingHistoryItem {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  timestamp: string;
}

export interface HatimState {
  completedPages: number;
  totalPages: number;
  dailyGoalPages: number;
  completedJuz: number[];
  startedAt: string;
  lastReadSurah: number;
  lastReadAyah: number;
  history?: { id: string; completedAt: string; note: string }[];
}

export interface ZikrItem {
  id: string;
  title: string;
  arabic: string;
  transliteration: string;
  meaning: string;
  target: number;
  count: number;
  totalEver: number;
  isCustom?: boolean;
}

export interface ZikrSessionLog {
  id: string;
  zikrTitle: string;
  count: number;
  date: string;
}

export interface DailyPrayerLog {
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  witr: boolean;
  duha: boolean;
  teheccud: boolean;
}

export interface KazaState {
  sabah: number;
  ogle: number;
  ikindi: number;
  aksam: number;
  yatsi: number;
  vitir: number;
  oruc: number;
}

export interface FastingLog {
  id: string;
  date: string;
  type: 'ramazan' | 'kaza' | 'nafile';
  note: string;
}

export interface CharityLog {
  id: string;
  date: string;
  amount: number;
  currency: 'TRY' | 'USD' | 'EUR';
  category: 'Sadaka' | 'Fitre' | 'Zekât' | 'İnfak';
  note: string;
}

export interface SpiritualTask {
  id: string;
  title: string;
  category: string;
  completed: boolean;
}

export interface DuaItem {
  id: string;
  category: string;
  title: string;
  arabic: string;
  transliteration: string;
  meaning: string;
  source: string;
}

export interface HadithItem {
  id: string;
  collection: 'Kırk Hadis' | 'Riyâzü’s-Sâlihîn' | 'Kütüb-i Sitte';
  topic: string;
  arabic?: string;
  text: string;
  source: string;
  grade: 'Sahih' | 'Hasen' | 'Mütevatir';
  explanation: string;
}

export interface EsmaItem {
  number: number;
  arabic: string;
  name: string;
  meaning: string;
  reflection: string;
}

export interface LibraryEntry {
  id: string;
  category: 'Siyer' | 'Sahabe' | 'İlmihal' | 'Ahlak' | 'Akaid' | 'Sözlük' | 'İbretlik';
  title: string;
  summary: string;
  content: string;
  source: string;
  readTime: string;
}

export interface AcademyLesson {
  id: string;
  module: 'Elif-Ba' | 'Tecvid' | 'Namaz & Abdest' | 'İman & İslam' | 'Hac & Oruç';
  title: string;
  arabicSample?: string;
  description: string;
  keyPoints: string[];
  duration: string;
}

export interface QuizQuestion {
  id: string;
  category: "Kur'an" | 'Hadis' | 'Siyer' | 'Fıkıh' | 'Akaid' | 'İslam Tarihi';
  difficulty: 'Kolay' | 'Orta' | 'Zor';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  source: string;
}

export interface CommunityItem {
  id: string;
  type: 'dua_istegi' | 'hatim_grubu' | 'grup_zikri' | 'duyuru';
  author: string;
  title: string;
  description: string;
  count: number;
  target?: number;
  joined?: boolean;
  createdAt: string;
}

export interface VolunteerApplication {
  id: string;
  fullName: string;
  email: string;
  roleInterest: string;
  note: string;
  submittedAt: string;
  status: 'Alındı' | 'İnceleniyor';
}

export interface AssistantCitation {
  title: string;
  reference: string;
  type: "Kur'an" | 'Hadis' | 'İlmihal' | 'Mezhep Görüşü' | 'Genel';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: AssistantCitation[];
  madhhabNote?: string;
  uncertaintyNote?: string;
  createdAt: string;
}

export interface UserSettings {
  displayName: string;
  city: CityLocation;
  calculationMethod: CalculationMethod;
  theme: ThemeMode;
  translationEdition: 'tr.diyanet' | 'tr.yazir' | 'tr.vakfi' | 'tr.ates';
  reciterId: string;
  showTransliteration: boolean;
  arabicFontSize: number;
  translationFontSize: number;
  azanReminderMinutes: number;
  fridayReminder: boolean;
  teheccudReminder: boolean;
  soundOnZikr: boolean;
  vibrateOnZikr: boolean;
  dailyQuranGoalPages: number;
  dailyZikrGoal: number;
  selectedAvatar: 'hilal' | 'kubbe' | 'yildiz' | 'kalem';
  avluLayout: AvluCardConfig[];
  useLivePrayerApi: boolean;
  reducedMotion?: boolean;
  highContrast?: boolean;
  arabicLineHeight?: number;
  arabicFontFamily?: 'amiri' | 'naskh' | 'system';
  prayerOffsetMinutes?: number;
  asrMethod?: 'standart' | 'hanefi';
  quietHoursStart?: string;
  quietHoursEnd?: string;
  wifiOnlyDownload?: boolean;
  lowPowerDspMode?: boolean;
  locale?: 'tr' | 'en' | 'ar';
  rtlPreview?: boolean;
  activeProfileId?: string;
  profiles?: {
    id: string;
    name: string;
    role: 'Yetiskin' | 'Cocuk' | 'Hafiz';
    dailyGoalPages: number;
    dailyZikrGoal: number;
  }[];
  registeredDevices?: {
    id: string;
    label: string;
    platform: string;
    lastSeenAt: string;
    active: boolean;
  }[];
  apkConfig?: ApkConfig;
}

export interface ApkConfig {
  packageId: string;
  versionName: string;
  versionCode: number;
  targetProfile?: 'debug' | 'release';
  apiBase?: string;
  downloadUrl: string;
  expectedSha256?: string;
  mandatory?: boolean;
  releaseNotes: string;
}

export interface AppStateData {
  settings: UserSettings;
  bookmarks: BookmarkItem[];
  notes: AyahNote[];
  readingHistory: ReadingHistoryItem[];
  hatim: HatimState;
  zikrs: ZikrItem[];
  zikrLogs: ZikrSessionLog[];
  prayerLogs: Record<string, DailyPrayerLog>;
  kaza: KazaState;
  fastingLogs: FastingLog[];
  charityLogs: CharityLog[];
  tasks: SpiritualTask[];
  completedLessons: string[];
  quizStats: {
    answered: number;
    correct: number;
    wrongIds: string[];
    streak: number;
  };
  recentModules: string[];
  memorizedSurahs: number[];
  assistantHistory: AssistantMessage[];
  communityItems: CommunityItem[];
  volunteerApplications: VolunteerApplication[];
  favoriteMosques: string[];
  favoriteEsma?: number[];
  reviewAyahList?: string[];
  notificationLog?: { id: string; title: string; body: string; createdAt: string; category: string }[];
  cachedSurahs: Record<string, QuranAyah[]>;
  worshipJournal: { id: string; date: string; text: string }[];
  tarteelMistakes?: TarteelMistakeEntry[];
  tarteelCards?: Record<string, TarteelReviewCard>;
}

export type TarteelStrength = 'zayif' | 'orta' | 'saglam';

export interface TarteelMistakeEntry {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  wordText?: string;
  reason: string;
  createdAt: string;
}

export interface TarteelReviewCard {
  refKey: string; // e.g., "1:1"
  surahNumber: number;
  ayahNumber: number;
  strength: TarteelStrength;
  intervalDays: number;
  reps: number;
  lapses: number;
  lastReviewedAt: string;
  nextReviewAt: string;
}

export type AdminRole =
  | 'Süper Admin'
  | 'Admin'
  | 'İçerik Editörü'
  | 'Kaynak Doğrulayıcı'
  | 'Ses Editörü'
  | 'Moderatör'
  | 'Gönüllü';
