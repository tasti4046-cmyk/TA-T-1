# Gönüllere Şifa — Dijital İslami Külliye

Kur'an-ı Kerim, çoklu vakit motoru (Diyanet / Fazilet Takvimi / Astronomik Yedek `verified: false` + manuel temkin `-15/+15 dk`), kıble pusulası, **Tarteel tarzı sesli ezber & hıfz koçluğu (`#tab-tarteel`)**, **APK & Drive + SHA-256 Paylaş Merkezi (`#tab-apk`)**, dua, zikirmatik, 99 Esma, hadis kütüphanesi, İslami akademi, hicrî takvim, kişisel notlar (Defterim) ve yönetim panelini tek çatıda birleştiren reklamsız, çevrimdışı uyumlu dijital külliye.

## Hızlı Erişim Hash Rotaları

- `#avlu` — Ana Avlu (vakit özeti, günün ayeti/hadisi/duası, okuma halkası, günlük görevler)
- `#kuran` — Kur'an-ı Kerim, Mushaf, sesli oynatıcı, notlar ve hatim takibi
- `#kesfet` — Hadis, Dua, Akademi, Yarışma, Hicrî Takvim, Asistan, Galeri, Topluluk
- `#ibadet` — Çoklu kaynak namaz vakitleri, kıble, zikirmatik, ibadet defteri, zekât
- `#tab-tarteel` — Tarteel tarzı canlı sesli ezber, kademeli maskeleme (`%25/%50/%75/%100`), tecvit & mahreç rehberi, MediaRecorder kayıt/kıyaslama, 114 sûre hıfz ısı haritası ve hata defteri
- `#tab-apk` — Capacitor paket yapılandırması, tek tıkla `.github/workflows/build-apk.yml` indirme (`rclone` Google Drive), Web Share API (`.apk`) ve Web Crypto SHA-256 doğrulama
- `#profil` — Tema, bildirimler, sürümlemeli `localStorage` (`gonullere_sifa_state_v1`, şema v2), **Cihaz Eşitleme Kodu & QR (`GS2:`)** ve JSON yedekleme

## GitHub Actions APK Derleme ve Google Drive (`rclone`) Yükleme

İş akışı (`.github/workflows/build-apk.yml`) **her `main` push** ve manuel **`workflow_dispatch`** tetiklemesinde **Capacitor** + Java 21 + Android SDK ile APK derler:

1. Her çalışmada **`assembleDebug`** APK ve `SHA256SUMS.txt` dosyası üretilerek **GitHub Actions Artifacts** altında paylaşılır.
2. İsteğe bağlı **Google Drive (`rclone`) otomatik yükleme** için GitHub Secrets altında şu iki anahtarı tanımlayın:
   - `RCLONE_CONF_BASE64` — `rclone.conf` dosyasının base64 çıktısı (`gdrive:` remote tanımlı)
   - `GDRIVE_FOLDER_ID` — hedef Google Drive klasör ID'si
3. İsteğe bağlı **imzalı Release APK** için:
   - `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`

Hiçbir gizli anahtar, parola veya `rclone` belirteci istemci tarafında (`localStorage` veya kaynak kod) tutulmaz.

> **Not:** `android/` klasörü web ortamında yer almaz; `.github/workflows/build-apk.yml` çalışma sırasında **Capacitor** (`npx cap add android && npx cap sync android`) ile `android/` projesini otomatik oluşturur.
