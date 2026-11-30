# Shiori Android

Aplikasi baca novel EPUB & PDF dengan terjemahan AI ke Bahasa Indonesia — versi Android.

Dibangun dari Shiori versi Windows (Electron + React + TypeScript) dan prototipe web
Shiori. Versi ini adalah **prototipe web yang dibungkus Capacitor** agar bisa
dijalankan sebagai aplikasi Android, bukan port native penuh dari kode Electron.

- **App ID:** `id.teel.shiori`
- **Nama aplikasi:** Shiori
- **Versi:** 1.0.0
- **Repo GitHub (rencana):** `ToBHeroX/teel-id-android` (publik — buat dulu repo-nya, lalu push kode ini)

## Fitur

- **Perpustakaan:** tambah buku dari teks yang ditempel atau impor file `.txt`
  (otomatis dipecah per bab), cari, urutkan, hapus, dan lanjutkan membaca dengan
  progres tersimpan otomatis.
- **Reader:** mode Gulir / Halaman, tema Kertas / Terang / Sepia / Gelap,
  atur ukuran font, spasi baris, margin, dan lebar konten.
- **Terjemahan AI:** terjemahkan teks yang dipilih dan terjemahan lengkap per bab
  ke Bahasa Indonesia, memakai kamus istilah seri agar nama tokoh / tempat konsisten.
- **Kosakata:** simpan kata sulit beserta arti dan penjelasannya, ekspor JSON.
- **Kamus Istilah (Istilah Seri):** kelola padanan istilah yang dipakai di prompt terjemahan.
- **Statistik:** buku selesai, total bab, kosakata, dan istilah.
- **Offline:** membaca, perpustakaan, kosakata, dan kamus bekerja offline.
  Hanya terjemahan AI yang butuh internet + API key.

Buku contoh bawaan: **The Star Cartographer** (3 bab, Bab 1 sudah diterjemahkan).

> **Catatan EPUB/PDF:** di prototipe web ini, isi teks EPUB/PDF disalin ke
> kolom “Tempel teks” atau diimpor sebagai `.txt`. Pastikan berkas EPUB/PDF
> berasal dari **sumber legal** — Shiori hanya menyediakan alat baca, bukan
> konten novel.

## Struktur proyek

```text
teel-id-android/
├── www/                        # Aplikasi web (berjalan di WebView Android)
│   ├── index.html
│   ├── styles.css
│   └── app.js                  # Perpustakaan, reader, terjemahan, kosakata, kamus
├── android/                    # Proyek Android (Capacitor)
│   ├── app/build.gradle
│   ├── app/src/main/AndroidManifest.xml
│   ├── app/src/main/java/id/teel/shiori/MainActivity.java
│   ├── app/src/main/res/       # Ikon launcher, warna, tema
│   ├── build.gradle
│   ├── settings.gradle
│   ├── variables.gradle
│   ├── gradle.properties
│   └── gradlew                 # Bootstrap Gradle (lihat catatan di bawah)
├── .github/workflows/build-apk.yml
├── capacitor.config.ts         # appId id.teel.shiori, appName Shiori, webDir www
├── package.json
└── README.md
```

## Cara mendapatkan API key Gemini

Terjemahan AI memakai Google AI Studio API key **milikmu sendiri**:

1. Buka [Google AI Studio](https://aistudio.google.com/) dan buat akun / login.
2. Buat API key baru, lalu salin.
3. Buka aplikasi Shiori → tab **Setelan** → tempel API key di kolom
   “Google AI Studio API Key (Gemini)” → **Simpan Setelan**.
4. Pilih model (bawaan: `gemini-2.0-flash`).

API key disimpan **hanya lokal** di perangkat (localStorage) dan hanya dikirim
ke Google Generative Language API saat kamu meminta terjemahan. Jangan bagikan
API key kamu. Tanpa API key, tombol terjemahan akan menampilkan pesan error
yang jelas — membaca dan fitur lainnya tetap bisa dipakai.

## Build APK secara lokal (Android Studio)

1. Instal Node.js 20+, Java 17, dan Android Studio (dengan Android SDK).
2. Clone repo ini, lalu di folder proyek:
   ```bash
   npm install
   npx cap sync android
   ```
3. Buka folder `android/` di Android Studio, tunggu Gradle sync selesai,
   lalu **Run ▶** atau **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
4. APK debug ada di `android/app/build/outputs/apk/debug/app-debug.apk`.

Alternatif lewat terminal (butuh Gradle):
```bash
npm install
npx cap sync android
cd android
./gradlew assembleDebug
```
Catatan: `android/gradlew` di repo ini adalah skrip bootstrap sederhana
(kalau `gradle` belum terinstal, ia mengunduh Gradle 8.11.1). Di proyek
Capacitor normal, `gradlew` + `gradle-wrapper.jar` dihasilkan oleh
`npx cap add android`. Kalau `./gradlew` gagal di komputermu, jalankan
`gradle wrapper` sekali, atau build langsung dari Android Studio.

## Build APK via GitHub Actions (otomatis)

1. Buat repo publik `ToBHeroX/teel-id-android` di GitHub.
2. Push kode ini ke branch `main`:
   ```bash
   git init
   git add .
   git commit -m "Shiori Android 1.0.0"
   git branch -M main
   git remote add origin https://github.com/ToBHeroX/teel-id-android.git
   git push -u origin main
   ```
3. Buka tab **Actions** di repo → workflow **Build APK** akan berjalan otomatis
   setiap push ke `main` (Node 20, Java 17, Android SDK, `npx cap sync android`,
   lalu Gradle `assembleDebug`).
4. Kalau build sukses, unduh APK dari **Artifacts → shiori-debug-apk**
   (`app-debug.apk`).
5. Instal APK di HP Android: izinkan “Instal dari sumber tidak dikenal”
   untuk browser / file manager yang kamu pakai. APK ini adalah **debug build**,
   belum ditandatangani untuk Play Store.

> Workflow ini memakai `cache: npm` dengan `package-lock.json`. Kalau
> `package-lock.json` belum ada saat pertama push, langkah instal memakai
> `npm install` (ada fallback di workflow) — setelah itu commit
> `package-lock.json` yang dihasilkan agar build berikutnya memakai cache.

## Pasang versi web ke layar utama (tanpa APK)

1. Buka prototipe web Shiori di Chrome HP Android.
2. Menu ⋮ → **Tambahkan ke Layar Utama** / **Add to Home screen**.
3. Ikon Shiori muncul di home screen dan membuka tampilan aplikasi.

## Perbedaan dengan versi Windows

|  | Windows (.exe) | Android (proyek ini) |
| --- | --- | --- |
| Teknologi | Electron + React + TypeScript | Web (HTML/CSS/JS) + Capacitor |
| Instalasi | `Shiori-Setup.exe` (326 MB, belum signed) | APK debug via Actions / Android Studio |
| EPUB/PDF | Baca file langsung | Tempel teks / impor `.txt` (prototipe) |
| API key | Disimpan lokal | Disimpan lokal (localStorage) |
| Terjemahan | AI per bab + kamus istilah | Sama, via Gemini API |

## Keamanan

- Jangan pernah commit API key, `.env`, keystore (`.keystore` / `.jks`), atau
  file APK release ke repo. File-file itu sudah ada di `.gitignore`.
- Installer Windows asli belum ditandatangani digital, jadi Windows bisa
  menampilkan peringatan — unduh hanya dari halaman Releases resmi.

## Lisensi

MIT — mengikuti lisensi Shiori asli.
