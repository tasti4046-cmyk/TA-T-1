export interface GuideSection {
  id: string;
  title: string;
  subtitle: string;
  items: { label: string; detail: string }[];
}

export const ABDEST_GUIDES: GuideSection[] = [
  {
    id: 'abdest-farz',
    title: 'Abdestin Farzları (Hanefî · 4)',
    subtitle: 'Birinin eksik olması hâlinde abdest geçersiz olur.',
    items: [
      { label: '1. Yüzü yıkamak', detail: 'Alında saç bitiminden çene altına, bir kulak yumuşağından diğerine kadar.' },
      { label: '2. Kolları yıkamak', detail: 'Ellerle birlikte dirsekler de dâhil olmak üzere her iki kolu yıkamak.' },
      { label: '3. Başı meshetmek', detail: 'Başın en az dörtte birini ıslak elle sıvazlamak (Şâfiî’de az bir kısım).' },
      { label: '4. Ayakları yıkamak', detail: 'Topuk kemikleri de dâhil olmak üzere her iki ayağı yıkamak.' },
    ],
  },
  {
    id: 'abdest-sunnet',
    title: 'Abdestin Başlıca Sünnetleri',
    subtitle: 'Peygamber Efendimiz’in (s.a.v.) sürekli uyguladığı edep ve tamamlayıcı fiiller.',
    items: [
      { label: 'Niyet ve Besmele', detail: 'Eûzü Besmele çekip abdeste niyet etmek, elleri bileklere kadar üç kez yıkamak.' },
      { label: 'Ağız ve Burun', detail: 'Üç kez mazmaza (ağıza su verme) ve üç kez istinşak (buruna su çekme).' },
      { label: 'Tertipli ve Ara Vermeden', detail: 'Uzuvları sırasıyla, kurutmadan (muvalât) ve sağdan başlayarak yıkamak.' },
      { label: 'Kulak ve Ense Meshi', detail: 'Başın tamamını kaplama mesh edip kulak iç-dışını ve enseyi meshetmek.' },
    ],
  },
  {
    id: 'abdest-bozan',
    title: 'Abdesti Bozan Başlıca Hâller',
    subtitle: 'Abdesti yeniden almayı gerektiren durumlar.',
    items: [
      { label: 'Bedenden çıkan maddeler', detail: 'İdrar, dışkı, yel çıkması, ağız dolusu kusma veya akıcı kan/irin.' },
      { label: 'Şuur kaybı', detail: 'Bayılmak, sarhoş olmak veya yaslanarak/uzanarak derin uyumak.' },
      { label: 'Namazda yüksek sesle gülmek', detail: 'Hanefî mezhebine göre rükû ve secdeli namazda kahkaha hem namazı hem abdesti bozar.' },
    ],
  },
  {
    id: 'gusul-teyemmum',
    title: 'Gusül ve Teyemmüm Özet',
    subtitle: 'Hanefî mezhebine göre temel farzlar.',
    items: [
      { label: 'Guslün Farzları (3)', detail: 'Ağza bol su almak (mazmaza), burna su çekmek (istinşak), bütün vücudu kuru yer kalmadan yıkamak.' },
      { label: 'Teyemmümün Farzları (2)', detail: 'Niyet etmek; temiz toprağa elleri vurup yüzü meshetmek, tekrar vurup dirseklerle beraber kolları meshetmek.' },
    ],
  },
];

export const NAMAZ_STEPS: { step: number; title: string; summary: string; zikr: string }[] = [
  { step: 1, title: 'Niyet ve İftitah Tekbiri', summary: 'Kıbleye dönerek niyet edilir, eller kulak hizasına kaldırılarak tekbir alınır.', zikr: 'Allâhu Ekber' },
  { step: 2, title: 'Kıyam ve Kıraat', summary: 'Sübhâneke, Eûzü-Besmele, Fâtiha ve bir zamm-ı sûre okunur.', zikr: 'Fâtiha + Sûre' },
  { step: 3, title: 'Rükû', summary: 'Eller diz kapaklarına konur, sırt düz tutulur ve üç kez tesbih edilir.', zikr: 'Sübhâne Rabbiye’l-Azîm' },
  { step: 4, title: 'Kavme (Doğrulma)', summary: 'Rükûdan doğrulurken ve ayakta dururken hamd edilir.', zikr: 'Semiallâhu limen hamideh · Rabbenâ leke’l-hamd' },
  { step: 5, title: 'Secde', summary: 'Alın, burun, eller, dizler ve ayak parmakları yere değecek şekilde iki kez secde edilir.', zikr: 'Sübhâne Rabbiye’l-A’lâ' },
  { step: 6, title: 'Ka’de-i Ahîre (Son Oturuş)', summary: 'Ettehiyyâtü, Salli-Bârik ve Rabbenâ duaları okunur.', zikr: 'Ettehiyyâtü · Salli · Bârik · Rabbenâ' },
  { step: 7, title: 'Selâm', summary: 'Önce sağa, sonra sola dönerek namaz tamamlanır.', zikr: 'Es-selâmü aleyküm ve rahmetullâh' },
];

export const TESBIHAT_SEQUENCE = [
  { id: 'subhanallah', title: 'Sübhânallâh', arabic: 'سُبْحَانَ اللّٰهِ', meaning: 'Allah tüm noksan sıfatlardan münezzehtir.', target: 33 },
  { id: 'elhamdulillah', title: 'Elhamdülillâh', arabic: 'اَلْحَمْدُ لِلّٰهِ', meaning: 'Her türlü hamd ve övgü Allah’a mahsustur.', target: 33 },
  { id: 'allahuekber', title: 'Allâhu Ekber', arabic: 'اَللّٰهُ اَكْبَرُ', meaning: 'Allah en büyüktür.', target: 33 },
  { id: 'tevhid', title: 'Kelime-i Tevhîd', arabic: 'لَا إِلٰهَ إِلَّا اللّٰهُ وَحْدَهُ لَا شَرِيكَ لَهُ', meaning: 'Allah’tan başka ilah yoktur, O tektir ve ortağı yoktur.', target: 1 },
];

export interface SiyerEvent {
  year: string;
  period: 'Mekke' | 'Medine' | 'İslam Tarihi';
  title: string;
  summary: string;
}

export const SIYER_TIMELINE: SiyerEvent[] = [
  { year: '571', period: 'Mekke', title: 'Velâdet-i Nebî', summary: 'Peygamber Efendimiz Hz. Muhammed (s.a.v.) Mekke’de Rebîülevvel ayında dünyaya geldi.' },
  { year: '610', period: 'Mekke', title: 'İlk Vahiy (Hira)', summary: 'Alak Sûresi’nin ilk beş ayeti Hira Mağarası’nda Cebrâîl (a.s.) vasıtasıyla nazil oldu.' },
  { year: '613', period: 'Mekke', title: 'Açık Davetin Başlaması', summary: 'Üç yıllık gizli davetin ardından açıktan tebliğ dönemi başladı.' },
  { year: '615', period: 'Mekke', title: 'Habeşistan Hicreti', summary: 'Müşrik baskısı karşısında bir grup sahâbe adil hükümdar Necâşî’nin ülkesine hicret etti.' },
  { year: '620', period: 'Mekke', title: 'İsrâ ve Mirac', summary: 'Mescid-i Harâm’dan Mescid-i Aksâ’ya ve oradan semaya yükseliş; beş vakit namazın farz kılınışı.' },
  { year: '621–622', period: 'Mekke', title: 'Akabe Biatları', summary: 'Medineli Müslümanlarla (Ensâr) koruma ve kardeşlik sözleşmeleri yapıldı.' },
  { year: '622', period: 'Medine', title: 'Medine’ye Hicret', summary: 'Hicri takvimin başlangıcı; Mescid-i Nebevî inşa edildi ve Muhâcir-Ensâr kardeşliği (muâhât) kuruldu.' },
  { year: '624', period: 'Medine', title: 'Bedir Gazvesi', summary: 'Hakk ile batılın ilk büyük mücadelesi; Müslümanlar sayıca az olmalarına rağmen zafer kazandı.' },
  { year: '625', period: 'Medine', title: 'Uhud Gazvesi', summary: 'Disiplin ve itaatin önemini öğreten ağır imtihan ve sabır dersi.' },
  { year: '627', period: 'Medine', title: 'Hendek Gazvesi', summary: 'Selmân-ı Fârisî’nin istişaresiyle savunma hendeği kazılarak Medine korundu.' },
  { year: '628', period: 'Medine', title: 'Hudeybiye Antlaşması', summary: 'Kur’an’da “apaçık fetih” olarak anılan barış ve diplomatik açılım süreci.' },
  { year: '630', period: 'Medine', title: 'Mekke’nin Fethi', summary: 'Kan dökülmeden gerçekleşen fetih ve genel af ilanı ile adalet örneği.' },
  { year: '632', period: 'Medine', title: 'Vedâ Haccı ve İrtihal', summary: 'İnsan hakları ve eşitliği vurgulayan Vedâ Hutbesi; ardından Peygamber Efendimiz’in vefatı.' },
  { year: '633–651', period: 'İslam Tarihi', title: 'Mushaf’ın Cem’i ve İstinsahı', summary: 'Hz. Ebû Bekir döneminde Mushaf toplandı; Hz. Osman döneminde çoğaltılarak merkezlere gönderildi.' },
];

export interface ProphetEntry {
  order: number;
  nameTr: string;
  nameAr: string;
  note: string;
  ref: string;
}

export const QURAN_PROPHETS: ProphetEntry[] = [
  { order: 1, nameTr: 'Hz. Âdem', nameAr: 'آدَم', note: 'İlk insan ve ilk peygamber.', ref: 'Bakara, 2/30-37' },
  { order: 2, nameTr: 'Hz. İdrîs', nameAr: 'إِدْرِيس', note: 'Doğru sözlü ve yüce makama yükseltilen peygamber.', ref: 'Meryem, 19/56-57' },
  { order: 3, nameTr: 'Hz. Nûh', nameAr: 'نُوح', note: 'Sabırla uzun tebliğ ve tufan kıssası.', ref: 'Nûh, 71/1' },
  { order: 4, nameTr: 'Hz. Hûd', nameAr: 'هُود', note: 'Âd kavmine gönderilen peygamber.', ref: 'Hûd, 11/50' },
  { order: 5, nameTr: 'Hz. Sâlih', nameAr: 'صَالِح', note: 'Semûd kavmine gönderilen peygamber.', ref: 'Hûd, 11/61' },
  { order: 6, nameTr: 'Hz. İbrâhîm', nameAr: 'إِبْرَاهِيم', note: 'Halîlullâh; tevhid mücadelesi ve Kâbe’nin inşası.', ref: 'Bakara, 2/125-127' },
  { order: 7, nameTr: 'Hz. Lût', nameAr: 'لُوط', note: 'Ahlaki arınmaya davet eden peygamber.', ref: 'Hûd, 11/77-83' },
  { order: 8, nameTr: 'Hz. İsmâîl', nameAr: 'إِسْمَاعِيل', note: 'Teslimiyet ve Kâbe’nin inşasında babasına yardımcı.', ref: 'Sâffât, 37/102' },
  { order: 9, nameTr: 'Hz. İshâk', nameAr: 'إِسْحَاق', note: 'Hz. İbrâhîm’in müjdelenen oğlu.', ref: 'Sâffât, 37/112' },
  { order: 10, nameTr: 'Hz. Ya’kûb', nameAr: 'يَعْقُوب', note: 'Güzel sabrın (sabr-ı cemîl) sembolü.', ref: 'Yûsuf, 12/18' },
  { order: 11, nameTr: 'Hz. Yûsuf', nameAr: 'يُوسُف', note: 'Ahsenü’l-kasas; iffet, sabır ve bağışlama örneği.', ref: 'Yûsuf, 12/3' },
  { order: 12, nameTr: 'Hz. Eyyûb', nameAr: 'أَيُّوب', note: 'Hastalık ve musibette sabır timsali.', ref: 'Enbiyâ, 21/83-84' },
  { order: 13, nameTr: 'Hz. Şuayb', nameAr: 'شُعَيْب', note: 'Medyen halkına ölçü ve tartıda adalet çağrısı.', ref: 'Hûd, 11/84-85' },
  { order: 14, nameTr: 'Hz. Mûsâ', nameAr: 'مُوسَى', note: 'Kelîmullâh; Tevrat verilen peygamber.', ref: 'Tâhâ, 20/9-28' },
  { order: 15, nameTr: 'Hz. Hârûn', nameAr: 'هَارُون', note: 'Hz. Mûsâ’nın kardeşi ve yardımcısı.', ref: 'Tâhâ, 20/29-36' },
  { order: 16, nameTr: 'Hz. Zülkifl', nameAr: 'ذُو الْكِفْل', note: 'Sabreden ve salih kullardan olarak anılır.', ref: 'Enbiyâ, 21/85' },
  { order: 17, nameTr: 'Hz. Dâvûd', nameAr: 'دَاوُود', note: 'Zebur verilen hükümdar ve peygamber.', ref: 'Sâd, 38/17-20' },
  { order: 18, nameTr: 'Hz. Süleymân', nameAr: 'سُلَيْمَان', note: 'Şükür ve hikmetle anılan peygamber.', ref: 'Neml, 27/15-19' },
  { order: 19, nameTr: 'Hz. İlyâs', nameAr: 'إِلْيَاس', note: 'Tevhide davet eden seçkin peygamber.', ref: 'Sâffât, 37/123-130' },
  { order: 20, nameTr: 'Hz. Elyesa', nameAr: 'الْيَسَع', note: 'Âlemlere üstün kılınan peygamberler arasında zikredilir.', ref: 'En’âm, 6/86' },
  { order: 21, nameTr: 'Hz. Yûnus', nameAr: 'يُونُس', note: 'Balığın karnında yaptığı dua ve tövbe çağrısı.', ref: 'Enbiyâ, 21/87-88' },
  { order: 22, nameTr: 'Hz. Zekeriyyâ', nameAr: 'زَكَرِيَّا', note: 'İhlaslı duası ve Hz. Yahyâ ile müjdelenmesi.', ref: 'Meryem, 19/2-7' },
  { order: 23, nameTr: 'Hz. Yahyâ', nameAr: 'يَحْيَى', note: 'Hikmet, şefkat ve takvayla anılan peygamber.', ref: 'Meryem, 19/12-15' },
  { order: 24, nameTr: 'Hz. Îsâ', nameAr: 'عِيسَى', note: 'İncil verilen ve mucizelerle desteklenen peygamber.', ref: 'Meryem, 19/30-34' },
  { order: 25, nameTr: 'Hz. Muhammed (s.a.v.)', nameAr: 'مُحَمَّد', note: 'Hâtemü’n-Nebiyyîn; âlemlere rahmet son peygamber.', ref: 'Ahzâb, 33/40' },
];

export interface ConceptEntry {
  term: string;
  category: 'Usûl & İlim' | 'Fıkıh Hükümleri' | 'Ahlak & Maneviyat';
  definition: string;
}

export const ISLAMIC_CONCEPTS: ConceptEntry[] = [
  { term: 'Tevhid', category: 'Usûl & İlim', definition: 'Allah’ın zatında, sıfatlarında ve ibadete layık oluşunda bir olduğuna inanmak.' },
  { term: 'Tefsir', category: 'Usûl & İlim', definition: 'Kur’an ayetlerinin lafız, bağlam, nüzul sebebi ve hikmet yönünden açıklanması ilmi.' },
  { term: 'Hadis', category: 'Usûl & İlim', definition: 'Peygamber Efendimiz’in (s.a.v.) sözleri, fiilleri ve onaylamaları (takrirleri).' },
  { term: 'Siyer', category: 'Usûl & İlim', definition: 'Hz. Muhammed’in (s.a.v.) hayatını, ahlakını ve davet sürecini inceleyen tarih disiplini.' },
  { term: 'Fıkıh', category: 'Usûl & İlim', definition: 'İbadet ve günlük hayatla ilgili amelî şer’î hükümleri delilleriyle bilme ilmi.' },
  { term: 'Akaid', category: 'Usûl & İlim', definition: 'İslam’ın değişmez inanç esaslarını sistemli biçimde ortaya koyan ilim dalı.' },
  { term: 'İcma', category: 'Usûl & İlim', definition: 'Müçtehit İslam âlimlerinin bir devirde şer’î bir hüküm üzerinde görüş birliği etmesi.' },
  { term: 'Kıyas', category: 'Usûl & İlim', definition: 'Hükmü naslarda açıkça belirtilmeyen meseleyi, ortak illet sebebiyle bilinen hükme bağlamak.' },
  { term: 'Farz', category: 'Fıkıh Hükümleri', definition: 'Yapılması kesin delille emredilen yükümlülük; terki günahtır (namaz, oruç, zekât).' },
  { term: 'Vacip', category: 'Fıkıh Hükümleri', definition: 'Hanefî fıkhında farza yakın güçlü delille istenen hüküm (vitir ve bayram namazları, fitre).' },
  { term: 'Sünnet', category: 'Fıkıh Hükümleri', definition: 'Peygamber Efendimiz’in (s.a.v.) farz ve vacip dışında devamlı veya ara sıra yaptığı fiiller.' },
  { term: 'Müstehap', category: 'Fıkıh Hükümleri', definition: 'Yapılması sevap kazandıran, terk edilmesi günah sayılmayan güzel davranışlar.' },
  { term: 'Mübah', category: 'Fıkıh Hükümleri', definition: 'Yapılıp yapılmamasında dinî bir sakınca bulunmayan serbest fiiller.' },
  { term: 'Mekruh', category: 'Fıkıh Hükümleri', definition: 'Yapılması hoş görülmeyen, kaçınıldığında sevap umulan davranış.' },
  { term: 'Haram', category: 'Fıkıh Hükümleri', definition: 'Yapılması kesin delille yasaklanan fiiller; sakınılması büyük sevaptır.' },
  { term: 'İhlâs', category: 'Ahlak & Maneviyat', definition: 'İbadet ve iyilikleri gösterişten arındırıp yalnızca Allah rızası için yapmak.' },
  { term: 'Takvâ', category: 'Ahlak & Maneviyat', definition: 'Allah’ın emirlerini gözetip yasaklarından bilinçle sakınarak sorumluluk duymak.' },
  { term: 'Zühd', category: 'Ahlak & Maneviyat', definition: 'Dünyayı kalbin merkezine koymayıp helal ve ahiret öncelikli ölçülü yaşamak.' },
  { term: 'Murâkabe', category: 'Ahlak & Maneviyat', definition: 'İnsanın her an Allah’ın gözetimi altında olduğunun farkındalığıyla yaşaması.' },
  { term: 'Muhâsebe', category: 'Ahlak & Maneviyat', definition: 'Kişinin söz, niyet ve amellerini düzenli olarak kendi vicdan ve ölçüsünde değerlendirmesi.' },
];

export const THREE_MONTHS_PLAN = [
  { month: 'Recep Ayı', focus: 'Başlangıç ve Arınma', actions: ['Regâib ve Mirac gecelerini tefekkürle karşıla', 'Günlük Kur’an okuma düzenini sabitle', 'İstiğfar ve şükür zikirlerini artır'] },
  { month: 'Şaban Ayı', focus: 'Hazırlık ve Salavât', actions: ['Berat gecesi dua ve muhasebe yap', 'Pazartesi–Perşembe nafile oruçlarına alış', 'Salavât-ı şerîfe ve kaza namazı planını gözden geçir'] },
  { month: 'Ramazan Ayı', focus: 'Kur’an, Oruç ve İnfak', actions: ['Günde 1 cüz ile hatim hedefle', 'Teravih, sahur ve Kadir Gecesi ihyasını planla', 'Zekât, fitre ve sadaka paylaşımlarını tamamla'] },
];
