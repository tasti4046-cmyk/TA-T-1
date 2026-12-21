import type { CityLocation } from '../types/app';

export const CITIES: CityLocation[] = [
  { id: 'ist-fatih', city: 'İstanbul', district: 'Fatih', lat: 41.0166, lon: 28.9497, tzOffset: 3 },
  { id: 'ist-uskudar', city: 'İstanbul', district: 'Üsküdar', lat: 41.0234, lon: 29.0151, tzOffset: 3 },
  { id: 'ist-eyup', city: 'İstanbul', district: 'Eyüpsultan', lat: 41.0478, lon: 28.9339, tzOffset: 3 },
  { id: 'ank-cankaya', city: 'Ankara', district: 'Çankaya', lat: 39.9208, lon: 32.8541, tzOffset: 3 },
  { id: 'ank-altindag', city: 'Ankara', district: 'Altındağ', lat: 39.9412, lon: 32.8637, tzOffset: 3 },
  { id: 'izm-konak', city: 'İzmir', district: 'Konak', lat: 38.4237, lon: 27.1428, tzOffset: 3 },
  { id: 'bur-osmangazi', city: 'Bursa', district: 'Osmangazi', lat: 40.1885, lon: 29.061, tzOffset: 3 },
  { id: 'kon-meram', city: 'Konya', district: 'Meram', lat: 37.8667, lon: 32.4833, tzOffset: 3 },
  { id: 'ant-muratpasa', city: 'Antalya', district: 'Muratpaşa', lat: 36.8969, lon: 30.7133, tzOffset: 3 },
  { id: 'ada-seyhan', city: 'Adana', district: 'Seyhan', lat: 37.0, lon: 35.3213, tzOffset: 3 },
  { id: 'gaz-sahinbey', city: 'Gaziantep', district: 'Şahinbey', lat: 37.0662, lon: 37.3833, tzOffset: 3 },
  { id: 'san-eyyubiye', city: 'Şanlıurfa', district: 'Eyyübiye', lat: 37.1591, lon: 38.7969, tzOffset: 3 },
  { id: 'tra-ortahisar', city: 'Trabzon', district: 'Ortahisar', lat: 41.0027, lon: 39.7168, tzOffset: 3 },
  { id: 'erz-yakutiye', city: 'Erzurum', district: 'Yakutiye', lat: 39.9043, lon: 41.2679, tzOffset: 3 },
  { id: 'kay-melikgazi', city: 'Kayseri', district: 'Melikgazi', lat: 38.7312, lon: 35.4787, tzOffset: 3 },
  { id: 'diy-sur', city: 'Diyarbakır', district: 'Sur', lat: 37.9102, lon: 40.2367, tzOffset: 3 },
  { id: 'sam-ilkadim', city: 'Samsun', district: 'İlkadım', lat: 41.2867, lon: 36.33, tzOffset: 3 },
  { id: 'esk-odunpazari', city: 'Eskişehir', district: 'Odunpazarı', lat: 39.7667, lon: 30.5256, tzOffset: 3 },
  { id: 'edi-merkez', city: 'Edirne', district: 'Merkez', lat: 41.6772, lon: 26.5557, tzOffset: 3 },
  { id: 'makkah', city: 'Mekke', district: 'Harem-i Şerif', lat: 21.4225, lon: 39.8262, tzOffset: 3 },
  { id: 'madinah', city: 'Medine', district: 'Mescid-i Nebevî', lat: 24.4672, lon: 39.6111, tzOffset: 3 },
  { id: 'kudus', city: 'Kudüs', district: 'Eski Şehir', lat: 31.7761, lon: 35.2358, tzOffset: 2 },
  { id: 'berlin', city: 'Berlin', district: 'Mitte', lat: 52.52, lon: 13.405, tzOffset: 1 },
  { id: 'london', city: 'Londra', district: 'Merkez', lat: 51.5072, lon: -0.1276, tzOffset: 0 },
  { id: 'mersin-yenisehir', city: 'Mersin', district: 'Yenişehir', lat: 36.8121, lon: 34.6415, tzOffset: 3 },
  { id: 'kocaeli-izmit', city: 'Kocaeli', district: 'İzmit', lat: 40.7654, lon: 29.9408, tzOffset: 3 },
  { id: 'malatya-battalgazi', city: 'Malatya', district: 'Battalgazi', lat: 38.3552, lon: 38.3095, tzOffset: 3 },
  { id: 'van-ipekyolu', city: 'Van', district: 'İpekyolu', lat: 38.5012, lon: 43.373, tzOffset: 3 },
  { id: 'denizli-pamukkale', city: 'Denizli', district: 'Pamukkale', lat: 37.7765, lon: 29.0864, tzOffset: 3 },
  { id: 'sakarya-adapazari', city: 'Sakarya', district: 'Adapazarı', lat: 40.7569, lon: 30.3783, tzOffset: 3 },
  { id: 'baku', city: 'Bakü', district: 'Sebail', lat: 40.4093, lon: 49.8671, tzOffset: 4 },
  { id: 'sarajevo', city: 'Saraybosna', district: 'Baščaršija', lat: 43.8594, lon: 18.4313, tzOffset: 1 },
  { id: 'paris', city: 'Paris', district: 'Merkez', lat: 48.8566, lon: 2.3522, tzOffset: 1 },
  { id: 'amsterdam', city: 'Amsterdam', district: 'Centrum', lat: 52.3676, lon: 4.9041, tzOffset: 1 },
];

export interface MosqueRef {
  id: string;
  name: string;
  city: string;
  district: string;
  lat: number;
  lon: number;
  era: string;
  note: string;
}

export const HISTORIC_MOSQUES: MosqueRef[] = [
  { id: 'suleymaniye', name: 'Süleymaniye Camii', city: 'İstanbul', district: 'Fatih', lat: 41.0161, lon: 28.964, era: '1557 · Mimar Sinan', note: 'Külliyesiyle Osmanlı klasik mimarisinin zirve eserlerinden.' },
  { id: 'sultanahmet', name: 'Sultanahmet Camii', city: 'İstanbul', district: 'Fatih', lat: 41.0054, lon: 28.9768, era: '1616 · Sedefkâr Mehmed Ağa', note: 'İznik çinileri ve altı minaresiyle bilinen selatin camii.' },
  { id: 'eyupsultan', name: 'Eyüpsultan Camii', city: 'İstanbul', district: 'Eyüpsultan', lat: 41.0478, lon: 28.9339, era: '1458 · Yenileme 1800', note: 'Ebû Eyyûb el-Ensârî (r.a.) türbesine komşu manevi durak.' },
  { id: 'kocatepe', name: 'Kocatepe Camii', city: 'Ankara', district: 'Çankaya', lat: 39.9166, lon: 32.8606, era: '1987', note: 'Başkentin simge ibadet ve kültür külliyesi.' },
  { id: 'haci-bayram', name: 'Hacı Bayram-ı Veli Camii', city: 'Ankara', district: 'Altındağ', lat: 39.9441, lon: 32.8576, era: '1428', note: 'Tarihi Ankara’nın kalbinde gönül sultanının külliyesi.' },
  { id: 'ulucami-bursa', name: 'Bursa Ulu Camii', city: 'Bursa', district: 'Osmangazi', lat: 40.1839, lon: 29.0617, era: '1399', note: 'Yirmi kubbesi, şadırvanı ve hat levhalarıyla eşsiz mabet.' },
  { id: 'selimiye', name: 'Selimiye Camii', city: 'Edirne', district: 'Merkez', lat: 41.6781, lon: 26.5594, era: '1575 · Mimar Sinan', note: 'Mimar Sinan’ın ustalık eseri olarak nitelendirdiği anıtsal yapı.' },
  { id: 'aziziye-konya', name: 'Aziziye Camii', city: 'Konya', district: 'Karatay', lat: 37.8713, lon: 32.5015, era: '1874', note: 'Konya’nın tarihi çarşısında ferah pencereli cami.' },
  { id: 'dergah-urfa', name: 'Dergâh Camii', city: 'Şanlıurfa', district: 'Eyyübiye', lat: 37.1494, lon: 38.7852, era: '1986', note: 'Halilürrahman yerleşkesinin yanında ziyaret noktası.' },
  { id: 'ulucami-diyarbakir', name: 'Diyarbakır Ulu Camii', city: 'Diyarbakır', district: 'Sur', lat: 37.9128, lon: 40.2361, era: '1091', note: 'Anadolu’nun en eski camilerinden kabul edilen tarihi külliye.' },
];
