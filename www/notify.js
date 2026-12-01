'use strict';

// Modul notifikasi harian Shiori (Capacitor Local Notifications v7).
// Diam-diam tidak aktif di browser web (tanpa window.Capacitor).
(function () {

  // Ambil plugin, atau null kalau tidak tersedia.
  function getPlugin() {
    if (typeof window === 'undefined') return null;
    if (!window.Capacitor || !window.Capacitor.Plugins) return null;
    return window.Capacitor.Plugins.LocalNotifications || null;
  }

  // Cek apakah plugin tersedia.
  function isSupported() {
    return !!getPlugin();
  }

  // Cek izin yang sudah diberikan (tanpa meminta izin baru).
  async function isGranted() {
    var plugin = getPlugin();
    if (!plugin) return false;
    try {
      var hasil = await plugin.checkPermissions();
      return !!hasil && hasil.display === 'granted';
    } catch (err) {
      console.warn('[ShioriNotify] Gagal cek izin:', err);
      return false;
    }
  }

  // Minta izin notifikasi secara sopan.
  async function requestPermission() {
    var plugin = getPlugin();
    if (!plugin) return false;
    try {
      var hasil = await plugin.requestPermissions();
      return !!hasil && hasil.display === 'granted';
    } catch (err) {
      console.warn('[ShioriNotify] Gagal minta izin:', err);
      return false;
    }
  }

  // Hitung Date berikutnya untuk jam "HH:MM" (besok kalau sudah lewat).
  function nextDate(jamHHMM) {
    if (typeof jamHHMM !== 'string') return null;
    var bagian = jamHHMM.split(':');
    if (bagian.length !== 2) return null;
    var jam = parseInt(bagian[0], 10);
    var menit = parseInt(bagian[1], 10);
    if (isNaN(jam) || isNaN(menit) || jam < 0 || jam > 23 || menit < 0 || menit > 59) return null;
    var sekarang = new Date();
    var target = new Date(sekarang);
    target.setHours(jam, menit, 0, 0);
    if (target <= sekarang) target.setDate(target.getDate() + 1);
    return target;
  }

  // Jadwalkan pengingat baca harian (id tetap 1001).
  async function scheduleDaily(jamHHMM, judulBuku, progresPersen) {
    var plugin = getPlugin();
    if (!plugin) return false;
    try {
      var at = nextDate(jamHHMM);
      if (!at) {
        console.warn('[ShioriNotify] Jam tidak valid, pakai "HH:MM":', jamHHMM);
        return false;
      }
      var judul = (judulBuku || '').trim();
      var progres = Number(progresPersen);
      if (isNaN(progres)) progres = 0;
      var isi = judul
        ? 'Buku "' + judul + '" menunggumu — sudah ' + progres + '% dibaca.'
        : 'Waktunya membaca hari ini 📖';
      // Batalkan jadwal lama dulu.
      await cancelDaily();
      await plugin.schedule({
        notifications: [{
          id: 1001,
          title: 'Lanjutkan membaca 📖',
          body: isi,
          schedule: { at: at, repeats: true, every: 'day' }
        }]
      });
      return true;
    } catch (err) {
      console.warn('[ShioriNotify] Gagal jadwalkan harian:', err);
      return false;
    }
  }

  // Batalkan pengingat harian (id 1001).
  async function cancelDaily() {
    var plugin = getPlugin();
    if (!plugin) return false;
    try {
      await plugin.cancel({ notifications: [{ id: 1001 }] });
      return true;
    } catch (err) {
      console.warn('[ShioriNotify] Gagal batalkan harian:', err);
      return false;
    }
  }

  // Notifikasi sekali saat buku selesai (id 1002).
  async function notifyFinished(judulBuku) {
    var plugin = getPlugin();
    if (!plugin) return false;
    try {
      // Hanya kirim kalau izin sudah diberikan; jangan minta izin di sini.
      if (!(await isGranted())) return false;
      var judul = (judulBuku || '').trim();
      var isi = judul
        ? 'Kamu menyelesaikan "' + judul + '". Hebat!'
        : 'Kamu menyelesaikan sebuah buku. Hebat!';
      await plugin.schedule({
        notifications: [{
          id: 1002,
          title: 'Selamat! 🎉',
          body: isi
        }]
      });
      return true;
    } catch (err) {
      console.warn('[ShioriNotify] Gagal kirim notifikasi selesai:', err);
      return false;
    }
  }

  // Notifikasi tes sekali (id 1003), untuk tombol "Kirim Tes" di Setelan.
  async function sendTest(judulBuku) {
    var plugin = getPlugin();
    if (!plugin) return false;
    try {
      var judul = (judulBuku || '').trim();
      var isi = judul
        ? 'Pengingat baca aktif. Buku: ' + judul + '.'
        : 'Pengingat baca aktif.';
      await plugin.schedule({
        notifications: [{
          id: 1003,
          title: 'Tes Notifikasi Shiori',
          body: isi
        }]
      });
      return true;
    } catch (err) {
      console.warn('[ShioriNotify] Gagal kirim notifikasi tes:', err);
      return false;
    }
  }

  // API global tunggal.
  window.ShioriNotify = {
    isSupported: isSupported,
    requestPermission: requestPermission,
    scheduleDaily: scheduleDaily,
    cancelDaily: cancelDaily,
    notifyFinished: notifyFinished,
    sendTest: sendTest
  };

})();
