export interface QuranTopicEntry {
  topic: string;
  summary: string;
  refs: { surahNumber: number; surahName: string; ayahRange: string; note: string }[];
}

export const QURAN_TOPICS: QuranTopicEntry[] = [
  {
    topic: 'Sabır',
    summary: 'İmtihan anlarında sebat, metanet ve Allah’ın yardımına güvenmek.',
    refs: [
      { surahNumber: 2, surahName: 'Bakara', ayahRange: '153', note: 'Sabır ve namazla yardım dileyin.' },
      { surahNumber: 94, surahName: 'İnşirâh', ayahRange: '5-6', note: 'Zorlukla beraber kolaylık vardır.' },
      { surahNumber: 103, surahName: 'Asr', ayahRange: '3', note: 'Hakkı ve sabrı tavsiye edenler.' },
    ],
  },
  {
    topic: 'Şükür & Hamd',
    summary: 'Nimetin sahibini tanıyıp kalp, dil ve amel ile teşekkür etmek.',
    refs: [
      { surahNumber: 1, surahName: 'Fâtiha', ayahRange: '2', note: 'Hamd âlemlerin Rabbi Allah’a mahsustur.' },
      { surahNumber: 14, surahName: 'İbrâhîm', ayahRange: '7', note: 'Şükrederseniz nimetimi artırırım.' },
      { surahNumber: 108, surahName: 'Kevser', ayahRange: '1-2', note: 'Rabbin için namaz kıl ve kurban kes.' },
    ],
  },
  {
    topic: 'Rahmet & Bağışlanma',
    summary: 'Allah’ın sonsuz merhameti ve tövbe kapısının daima açık oluşu.',
    refs: [
      { surahNumber: 39, surahName: 'Zümer', ayahRange: '53', note: 'Allah’ın rahmetinden ümidinizi kesmeyin.' },
      { surahNumber: 6, surahName: 'En’âm', ayahRange: '54', note: 'Rabbiniz merhameti kendine yazmıştır.' },
      { surahNumber: 1, surahName: 'Fâtiha', ayahRange: '1-3', note: 'Rahmân ve Rahîm olan Allah.' },
    ],
  },
  {
    topic: 'Tevekkül & Huzur',
    summary: 'Tedbir aldıktan sonra sonucu Allah’a emanet edip kalpte sekinet bulmak.',
    refs: [
      { surahNumber: 13, surahName: 'Ra’d', ayahRange: '28', note: 'Kalpler Allah’ı anmakla huzur bulur.' },
      { surahNumber: 65, surahName: 'Talâk', ayahRange: '3', note: 'Allah’a tevekkül edene O yeter.' },
      { surahNumber: 9, surahName: 'Tevbe', ayahRange: '51', note: 'Müminler yalnız Allah’a güvensin.' },
    ],
  },
  {
    topic: 'Anne-Baba & Aile',
    summary: 'Ebeveyne iyilik, hürmet, şefkat ve merhametle muamele etmek.',
    refs: [
      { surahNumber: 17, surahName: 'İsrâ', ayahRange: '23-24', note: 'Onlara öf bile deme, güzel söz söyle.' },
      { surahNumber: 31, surahName: 'Lokmân', ayahRange: '14', note: 'Bana ve anne-babana şükret.' },
      { surahNumber: 30, surahName: 'Rûm', ayahRange: '21', note: 'Eşler arasında sevgi ve merhamet.' },
    ],
  },
  {
    topic: 'Adalet & Ahlak',
    summary: 'Hakkaniyeti gözetmek, dürüstlük ve insan onurunu korumak.',
    refs: [
      { surahNumber: 16, surahName: 'Nahl', ayahRange: '90', note: 'Adalet, iyilik ve akrabaya yardım.' },
      { surahNumber: 4, surahName: 'Nisâ', ayahRange: '135', note: 'Kendi aleyhinize bile olsa adil olun.' },
      { surahNumber: 49, surahName: 'Hucurât', ayahRange: '12', note: 'Gıybetten ve kötü zandan sakının.' },
    ],
  },
  {
    topic: 'Tevhid & İhlas',
    summary: 'Yalnızca Allah’a kulluk ve O’nun birliğini ikrar.',
    refs: [
      { surahNumber: 112, surahName: 'İhlâs', ayahRange: '1-4', note: 'O Allah birdir, Samed’dir.' },
      { surahNumber: 1, surahName: 'Fâtiha', ayahRange: '5', note: 'Yalnız sana kulluk ederiz.' },
      { surahNumber: 2, surahName: 'Bakara', ayahRange: '255', note: 'Âyetü’l-Kürsî.' },
    ],
  },
  {
    topic: 'Korunma & Sığınma',
    summary: 'Görünür ve görünmez şerlerden Allah’a iltica etmek.',
    refs: [
      { surahNumber: 113, surahName: 'Felak', ayahRange: '1-5', note: 'Sabahın Rabbine sığınırım.' },
      { surahNumber: 114, surahName: 'Nâs', ayahRange: '1-6', note: 'İnsanların Rabbine sığınırım.' },
      { surahNumber: 97, surahName: 'Kadir', ayahRange: '5', note: 'Tan yerinin ağarmasına dek esenlik.' },
    ],
  },
];

// Standard Egyptian / Diyanet mushaf revelation order (Nüzul sırası) for all 114 surahs
// Index 0 -> surah number revealed 1st, etc.
export const SURAH_REVELATION_ORDER: number[] = [
  96, 68, 73, 74, 1, 111, 81, 87, 92, 89, 93, 94, 103, 100, 108, 102, 107, 109, 105, 113,
  114, 112, 53, 80, 97, 91, 85, 95, 106, 101, 75, 104, 77, 50, 90, 86, 54, 38, 7, 72,
  36, 25, 35, 19, 20, 56, 26, 27, 28, 17, 10, 11, 12, 15, 6, 37, 31, 34, 39, 40,
  41, 42, 43, 44, 45, 46, 51, 88, 18, 16, 71, 14, 21, 23, 32, 52, 67, 69, 70, 78,
  79, 82, 84, 30, 29, 83, 2, 8, 3, 33, 60, 4, 99, 57, 47, 13, 55, 76, 65, 98,
  59, 24, 22, 63, 58, 49, 66, 64, 61, 62, 48, 5, 9, 110,
];

export const REVELATION_RANK_BY_SURAH: Record<number, number> = SURAH_REVELATION_ORDER.reduce(
  (acc, surahNumber, index) => {
    acc[surahNumber] = index + 1;
    return acc;
  },
  {} as Record<number, number>
);

export interface TecvidRule {
  id: string;
  name: string;
  category: 'Nûn-ı Sâkin & Tenvîn' | 'Med (Uzatma)' | 'Diğer Kurallar';
  exampleArabic: string;
  letters: string;
  summary: string;
}

export const TECVID_RULES: TecvidRule[] = [
  {
    id: 'tec-1',
    name: 'İzhar',
    category: 'Nûn-ı Sâkin & Tenvîn',
    exampleArabic: 'مِنْ خَوْفٍ',
    letters: 'ء ه ع ح غ خ',
    summary: 'Sakin nûn veya tenvinden sonra altı boğaz harfi gelirse nûn sesi gunnesiz ve açıkça okunur.',
  },
  {
    id: 'tec-2',
    name: 'İdğam-ı Mea’l-Gunne',
    category: 'Nûn-ı Sâkin & Tenvîn',
    exampleArabic: 'فَمَنْ يَعْمَلْ',
    letters: 'ي م ن و (يَمْنُو)',
    summary: 'Bu dört harf geldiğinde sakin nûn sonraki harfe katılarak 1.5–2 elif miktarı genizden (gunneli) okunur.',
  },
  {
    id: 'tec-3',
    name: 'İdğam-ı Bilâ-Gunne',
    category: 'Nûn-ı Sâkin & Tenvîn',
    exampleArabic: 'مِنْ رَبِّهِمْ',
    letters: 'ل ر',
    summary: 'Lâm veya râ harfi geldiğinde sakin nûn gunnesiz (geniz sesi olmadan) şeddelenerek okunur.',
  },
  {
    id: 'tec-4',
    name: 'İklâb',
    category: 'Nûn-ı Sâkin & Tenvîn',
    exampleArabic: 'مِنْ بَعْدِ',
    letters: 'ب',
    summary: 'Sakin nûn veya tenvinden sonra bâ (ب) gelirse nûn sesi hafif mîm sesine çevrilerek gunneli okunur.',
  },
  {
    id: 'tec-5',
    name: 'İhfâ',
    category: 'Nûn-ı Sâkin & Tenvîn',
    exampleArabic: 'إِنْ كُنْتُمْ',
    letters: 'Kalan 15 harf',
    summary: 'Sakin nûn açıkça okunmadan ve tam katılmadan, izhar ile idğam arasında genizden gizlenerek okunur.',
  },
  {
    id: 'tec-6',
    name: 'Medd-i Tabiî',
    category: 'Med (Uzatma)',
    exampleArabic: 'قَالَ · يَقُولُ · قِيلَ',
    letters: 'ا و ي',
    summary: 'Harf-i medden sonra sebeb-i med yoksa kelime bir elif (yaklaşık 2 hareke) miktarı uzatılır.',
  },
  {
    id: 'tec-7',
    name: 'Medd-i Muttasıl',
    category: 'Med (Uzatma)',
    exampleArabic: 'جَآءَ · السَّمَآءِ',
    letters: 'Aynı kelimede hemze',
    summary: 'Harf-i med ile hemze aynı kelimede yan yana geldiğinde genellikle 4 elif miktarı uzatılır (vacip).',
  },
  {
    id: 'tec-8',
    name: 'Medd-i Munfasıl',
    category: 'Med (Uzatma)',
    exampleArabic: 'إِنَّآ أَعْطَيْنَاكَ',
    letters: 'Farklı kelimede hemze',
    summary: 'Harf-i med bir kelimenin sonunda, hemze sonraki kelimenin başında olursa uzatılarak okunur (caiz).',
  },
  {
    id: 'tec-9',
    name: 'Kalkale',
    category: 'Diğer Kurallar',
    exampleArabic: 'أَحَدٌ · الْفَلَقِ',
    letters: 'ق ط ب ج د (قُطْبُ جَدٍّ)',
    summary: 'Bu beş harf sakin (cezimli) geldiğinde mahreçten hafif bir titreşim/vurgulu ayrılış sesiyle okunur.',
  },
  {
    id: 'tec-10',
    name: 'Gunne',
    category: 'Diğer Kurallar',
    exampleArabic: 'إِنَّ · ثُمَّ',
    letters: 'نّ مّ',
    summary: 'Şeddeli nûn ve mîm harflerinde ses yaklaşık iki hareke boyunca genizde tutulur.',
  },
];

export interface VocabItem {
  arabic: string;
  transliteration: string;
  root: string;
  meaning: string;
  exampleRef: string;
}

export const QURAN_VOCABULARY: VocabItem[] = [
  { arabic: 'رَحْمَة', transliteration: 'rahmet', root: 'ر-ح-م', meaning: 'Merhamet, esirgeme, şefkat', exampleRef: 'Fâtiha, 1/1' },
  { arabic: 'صَبْر', transliteration: 'sabr', root: 'ص-ب-ر', meaning: 'Metanet, dayanıklılık, sebat', exampleRef: 'Asr, 103/3' },
  { arabic: 'شُكْر', transliteration: 'şükr', root: 'ش-ك-ر', meaning: 'Nimetin kadrini bilip teşekkür etme', exampleRef: 'İbrâhîm, 14/7' },
  { arabic: 'هِدَايَة', transliteration: 'hidâyet', root: 'ه-د-ي', meaning: 'Doğru yolu gösterme, rehberlik', exampleRef: 'Fâtiha, 1/6' },
  { arabic: 'تَقْوَى', transliteration: 'takvâ', root: 'و-ق-ي', meaning: 'Allah bilinciyle sakınma ve sorumluluk', exampleRef: 'Bakara, 2/2' },
  { arabic: 'تَوَكُّل', transliteration: 'tevekkül', root: 'و-ك-ل', meaning: 'Tedbir sonrası Allah’a güvenmek', exampleRef: 'Talâk, 65/3' },
  { arabic: 'نُور', transliteration: 'nûr', root: 'ن-و-ر', meaning: 'Aydınlık, ışık, iman ziyası', exampleRef: 'Nûr, 24/35' },
  { arabic: 'سَلَام', transliteration: 'selâm', root: 'س-ل-م', meaning: 'Barış, esenlik, güvenlik', exampleRef: 'Kadir, 97/5' },
  { arabic: 'حَقّ', transliteration: 'hakk', root: 'ح-ق-ق', meaning: 'Gerçek, değişmeyen doğruluk, adalet', exampleRef: 'Asr, 103/3' },
  { arabic: 'عِلْم', transliteration: 'ilm', root: 'ع-ل-م', meaning: 'Bilgi, kavrayış, hikmetli idrak', exampleRef: 'Tâhâ, 20/114' },
  { arabic: 'حِكْمَة', transliteration: 'hikmet', root: 'ح-ك-م', meaning: 'Yerinde söz ve derin anlayış', exampleRef: 'Bakara, 2/269' },
  { arabic: 'تَوْبَة', transliteration: 'tevbe', root: 'ت-و-ب', meaning: 'Hatadan pişmanlık duyup Allah’a dönüş', exampleRef: 'Tahrîm, 66/8' },
  { arabic: 'ذِكْر', transliteration: 'zikr', root: 'ذ-ك-ر', meaning: 'Anma, hatırlama, öğüt', exampleRef: 'Ra’d, 13/28' },
  { arabic: 'صَلَاة', transliteration: 'salât', root: 'ص-ل-و', meaning: 'Namaz, dua ve rahmet', exampleRef: 'Bakara, 2/43' },
  { arabic: 'زَكَاة', transliteration: 'zekât', root: 'ز-ك-و', meaning: 'Arınma, bereket ve mali ibadet', exampleRef: 'Bakara, 2/43' },
  { arabic: 'عَدْل', transliteration: 'adl', root: 'ع-د-ل', meaning: 'Hakkaniyet, ölçü ve denge', exampleRef: 'Nahl, 16/90' },
  { arabic: 'إِحْسَان', transliteration: 'ihsân', root: 'ح-س-ن', meaning: 'Allah’ı görüyormuş gibi güzel amel', exampleRef: 'Nahl, 16/90' },
  { arabic: 'قَلْب', transliteration: 'kalb', root: 'ق-ل-ب', meaning: 'Gönül, idrak merkezi', exampleRef: 'Ra’d, 13/28' },
  { arabic: 'فَضْل', transliteration: 'fadl', root: 'ف-ض-ل', meaning: 'Lütuf, ihsan ve cömertlik', exampleRef: 'Bakara, 2/243' },
  { arabic: 'رِزْق', transliteration: 'rızk', root: 'ر-ز-ق', meaning: 'Maddi ve manevi geçim nimeti', exampleRef: 'Zâriyât, 51/58' },
  { arabic: 'سَكِينَة', transliteration: 'sekîne', root: 'س-ك-ن', meaning: 'Kalbe inen sükûnet ve huzur', exampleRef: 'Fetih, 48/4' },
  { arabic: 'خَيْر', transliteration: 'hayr', root: 'خ-ي-ر', meaning: 'İyilik, fayda ve güzellik', exampleRef: 'Bakara, 2/148' },
  { arabic: 'بَرَكَة', transliteration: 'bereket', root: 'ب-ر-ك', meaning: 'Manevi bolluk, artış ve süreklilik', exampleRef: 'A’râf, 7/96' },
  { arabic: 'مَغْفِرَة', transliteration: 'mağfiret', root: 'غ-ف-ر', meaning: 'Günahları örtüp bağışlama', exampleRef: 'Âl-i İmrân, 3/133' },
];

export interface PrayerRakatEntry {
  name: string;
  sunnahBefore: string;
  fard: string;
  sunnahAfter: string;
  note: string;
}

export const PRAYER_RAKATS: PrayerRakatEntry[] = [
  { name: 'Sabah', sunnahBefore: '2 (Müekked)', fard: '2', sunnahAfter: '—', note: 'Toplam 4 rekât' },
  { name: 'Öğle', sunnahBefore: '4 (Müekked)', fard: '4', sunnahAfter: '2 (Müekked)', note: 'Toplam 10 rekât' },
  { name: 'İkindi', sunnahBefore: '4 (Gayri müekked)', fard: '4', sunnahAfter: '—', note: 'Toplam 8 rekât' },
  { name: 'Akşam', sunnahBefore: '—', fard: '3', sunnahAfter: '2 (Müekked)', note: 'Toplam 5 rekât' },
  { name: 'Yatsı', sunnahBefore: '4 (Gayri müekked)', fard: '4', sunnahAfter: '2 + 3 Vitir', note: 'Toplam 13 rekât (Hanefî: Vitir vacip)' },
  { name: 'Cuma', sunnahBefore: '4 (İlk sünnet)', fard: '2', sunnahAfter: '4 + 4 Zuhri âhir + 2 Vaktin sünneti', note: 'Cemaatle eda edilir' },
  { name: 'Teravih', sunnahBefore: '—', fard: '—', sunnahAfter: '20 (Sünnet-i müekkede)', note: 'Ramazan gecelerinde yatsıdan sonra' },
  { name: 'Bayram', sunnahBefore: '—', fard: '—', sunnahAfter: '2 (Vacip · Hanefî)', note: 'Zevâid tekbirleri ile cemaatle kılınır' },
  { name: 'Kuşluk (Duhâ)', sunnahBefore: '—', fard: '—', sunnahAfter: '2 – 8 (Nafile)', note: 'Güneş doğuşundan ~45 dk sonra' },
  { name: 'Teheccüd', sunnahBefore: '—', fard: '—', sunnahAfter: '2 – 8 (Nafile)', note: 'Gecenin son üçte birinde' },
];
