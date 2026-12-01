'use strict';
/* Impor buku (EPUB, PDF, FB2, TXT) — semua offline, tanpa server. */
(function () {

  // Pekerja PDF disetel sekali di awal modul.
  try {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions &&
        !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    }
  } catch (e) { /* abaikan, nanti dilempar pesan ramah saat dipakai */ }

  var MAKS_BAB = 6000; // batas karakter per bab, seperti aplikasi lama
  var POLA_BAB = /^\s*(bab|chapter|chap\.?)\s+\d+/im; // baris judul bab
  var PESAN_EPUB_KOSONG = 'EPUB ini kosong atau tidak bisa dibaca.';
  var PESAN_PDF_SCAN = 'PDF ini tidak mengandung teks (kemungkinan hasil scan). Coba file lain.';

  // Nama file tanpa ekstensi, untuk judul bawaan.
  function namaTanpaEkstensi(nama) {
    var n = String(nama || 'Buku tanpa judul');
    var i = n.lastIndexOf('.');
    return (i > 0 ? n.slice(0, i) : n).trim() || 'Buku tanpa judul';
  }

  // Rapikan teks: samakan baris baru, rapikan spasi, buang baris kosong berlebih.
  function bersihTeks(t) {
    var s = String(t || '').replace(/\r\n?/g, '\n');
    s = s.split('\n').map(function (baris) {
      return baris.replace(/[ \t]+/g, ' ').trim();
    }).join('\n');
    return s.replace(/\n{3,}/g, '\n\n').trim();
  }

  // Tambah satu bab, potong jadi beberapa bagian kalau lebih dari 6000 karakter.
  function tambahBab(daftar, judul, teks) {
    var sisa = bersihTeks(teks);
    if (!sisa) return;
    var bagian = 1;
    while (sisa.length > MAKS_BAB) {
      var potong = MAKS_BAB;
      var jeda = sisa.lastIndexOf('\n\n', MAKS_BAB);
      if (jeda > 3000) potong = jeda; // potong di batas paragraf kalau bisa
      var judulBagian = bagian === 1 ? judul : judul + ' (lanjutan ' + bagian + ')';
      daftar.push({ title: judulBagian, original: sisa.slice(0, potong).trim(), translation: '' });
      sisa = sisa.slice(potong).trim();
      bagian++;
    }
    var judulAkhir = bagian === 1 ? judul : judul + ' (lanjutan ' + bagian + ')';
    daftar.push({ title: judulAkhir, original: sisa, translation: '' });
  }

  // Pecah teks jadi bab: pola baris "Bab/Chapter N", kalau tidak ada potong 6000 karakter.
  function pecahBabDariTeks(teks) {
    var bersih = bersihTeks(teks);
    if (!bersih) return [];
    var baris = bersih.split('\n');
    var mentah = [];
    var cur = null;
    baris.forEach(function (barisTeks) {
      if (POLA_BAB.test(barisTeks)) {
        if (cur && cur.teks.trim()) mentah.push(cur);
        cur = { title: barisTeks.trim().slice(0, 120), teks: '' };
      } else {
        if (!cur) cur = { title: 'Bab 1', teks: '' };
        cur.teks += (cur.teks ? '\n' : '') + barisTeks;
      }
    });
    if (cur && cur.teks.trim()) mentah.push(cur);
    if (!mentah.length) return [];
    var daftar = [];
    mentah.forEach(function (b) { tambahBab(daftar, b.title, b.teks); });
    return daftar;
  }

  // Pecah PDF jadi bab per rentang halaman kalau tidak ada pola "Bab N".
  function pecahBabDariHalaman(halaman) {
    var gabung = halaman.map(function (h) { return h.teks; }).filter(Boolean).join('\n\n');
    if (POLA_BAB.test(gabung)) return pecahBabDariTeks(gabung);
    var daftar = [];
    var curTeks = '';
    var awal = 0;
    var akhir = 0;
    function simpan() {
      if (!curTeks.trim()) return;
      var judul = awal === akhir ? 'Halaman ' + awal : 'Halaman ' + awal + '–' + akhir;
      tambahBab(daftar, judul, curTeks);
      curTeks = '';
    }
    halaman.forEach(function (h) {
      if (!h.teks) return;
      if (curTeks && curTeks.length + h.teks.length > MAKS_BAB) {
        simpan();
        awal = h.no;
      }
      if (!curTeks) awal = h.no;
      curTeks += (curTeks ? '\n\n' : '') + h.teks;
      akhir = h.no;
    });
    simpan();
    return daftar;
  }

  // Perkecil sampul (blob atau URL data/blob) jadi data URL JPEG, maks. lebar 240px.
  function downscaleCover(sumber) {
    return new Promise(function (resolve) {
      if (!sumber) return resolve('');
      if (typeof sumber !== 'string' && !sumber.size) return resolve('');
      var url = null;
      var dibuatSendiri = false;
      try {
        if (typeof sumber === 'string') {
          url = sumber;
        } else {
          url = URL.createObjectURL(sumber);
          dibuatSendiri = true;
        }
        var img = new Image();
        img.onload = function () {
          try {
            var lebar = img.naturalWidth || img.width || 240;
            var tinggi = img.naturalHeight || img.height || 240;
            var skala = Math.min(1, 240 / lebar);
            var cw = Math.max(1, Math.round(lebar * skala));
            var ch = Math.max(1, Math.round(tinggi * skala));
            var canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff'; // latar putih, JPEG tidak punya transparansi
            ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            if (dibuatSendiri) URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', 0.7));
          } catch (e) {
            if (dibuatSendiri) URL.revokeObjectURL(url);
            resolve('');
          }
        };
        img.onerror = function () {
          if (dibuatSendiri) URL.revokeObjectURL(url);
          resolve('');
        };
        img.src = url;
      } catch (e) {
        if (dibuatSendiri && url) { try { URL.revokeObjectURL(url); } catch (e2) {} }
        resolve('');
      }
    });
  }

  // Rakit objek buku sesuai bentuk yang dipakai aplikasi.
  function buatBuku(o) {
    var chapters = o.chapters || [];
    return {
      id: 'book-' + Date.now() + '-' + Math.floor(Math.random() * 1000000),
      title: o.title || 'Buku tanpa judul',
      author: o.author || '',
      isSample: false,
      dateAdded: Date.now(),
      lastReadAt: Date.now(),
      currentChapter: 0,
      finished: false,
      chapters: chapters,
      cover: o.cover || '',
      toc: chapters.map(function (c, i) { return { title: c.title, chapterIndex: i }; }),
      source: o.source
    };
  }

  /* ---------- EPUB ---------- */

  // Ratakan TOC (termasuk sub-bab) jadi daftar {label, href}.
  function ratakanToc(daftar, keluar) {
    (daftar || []).forEach(function (entri) {
      if (!entri) return;
      var label = String(entri.label || '').replace(/<[^>]+>/g, '').trim();
      if (label) keluar.push({ label: label, href: entri.href || '' });
      if (entri.subitems) ratakanToc(entri.subitems, keluar);
    });
  }

  // Samakan href (buang anchor dan awalan ./) supaya bisa dicocokkan.
  function samakanHref(href) {
    var h = String(href || '').split('#')[0].replace(/^\.\//, '');
    try { h = decodeURIComponent(h); } catch (e) {}
    return h;
  }

  // Ambil daftar item spine apa pun bentuk API epub.js yang tersedia.
  function ambilSpineItems(book) {
    if (book.spine) {
      if (Array.isArray(book.spine.spineItems)) return book.spine.spineItems;
      if (Array.isArray(book.spine.items)) return book.spine.items;
      if (typeof book.spine.each === 'function') {
        var hasil = [];
        book.spine.each(function (item) { hasil.push(item); });
        if (hasil.length) return hasil;
      }
    }
    if (typeof book.getSpineItems === 'function') {
      try { return book.getSpineItems() || []; } catch (e) { return []; }
    }
    return [];
  }

  // Ubah hasil load jadi Document/Elemen, apa pun bentuknya.
  // Catatan: Section.load() epub.js mengembalikan documentElement
  // (Elemen <html>, nodeType 1), bukan Document — itu pun bisa dipakai.
  function normalisasiDokumen(hasil) {
    if (!hasil) return null;
    if (hasil.nodeType === 9) return hasil; // sudah Document
    if (hasil.nodeType === 1) return hasil; // Elemen <html> dari Section.load
    if (hasil.documentElement) return hasil;
    if (hasil.document) return hasil.document;
    if (typeof hasil === 'string') {
      return new DOMParser().parseFromString(hasil, 'text/html');
    }
    return null;
  }

  // Baca teks satu item spine.
  async function bacaTeksSpine(book, item) {
    var doc = null;
    if (item && typeof item.load === 'function') {
      try { doc = normalisasiDokumen(await item.load(book.load.bind(book))); } catch (e) {}
    }
    // book.load butuh path string — pakai URL absolut item, bukan objek item
    if (!doc && book && typeof book.load === 'function') {
      try { doc = normalisasiDokumen(await book.load(item.url || item.href)); } catch (e) {}
    }
    // archive.getText mengharapkan URL berawalan "/" (huruf pertama dibuang)
    if (!doc && item && book.archive && typeof book.archive.getText === 'function') {
      try {
        var jalur = item.url || item.href;
        if (jalur && jalur.charAt(0) !== '/') jalur = '/' + jalur;
        var teksArsip = await book.archive.getText(jalur);
        if (teksArsip) doc = new DOMParser().parseFromString(teksArsip, 'text/html');
      } catch (e) {}
    }
    if (!doc && item && item.document) doc = item.document;
    if (!doc) return '';
    var body = doc.body || doc.documentElement || doc;
    if (!body) return '';
    return body.innerText || body.textContent || '';
  }

  // Cari judul bab dari TOC berdasarkan href item spine.
  function judulDariToc(toc, item) {
    var hrefItem = samakanHref(item && item.href);
    if (!hrefItem) return '';
    for (var i = 0; i < toc.length; i++) {
      var hrefToc = samakanHref(toc[i].href);
      if (!hrefToc) continue;
      if (hrefItem === hrefToc || hrefItem.endsWith('/' + hrefToc) ||
          hrefToc.endsWith('/' + hrefItem)) {
        return toc[i].label.slice(0, 120);
      }
    }
    return '';
  }

  // Nama file item spine tanpa ekstensi, sebagai judul cadangan.
  function namaFileItem(item) {
    var href = samakanHref(item && item.href);
    if (!href) return '';
    var dasar = href.split('/').pop().split('.')[0];
    return dasar ? dasar.replace(/[-_]+/g, ' ').trim() : '';
  }

  // Ambil sampul EPUB; gagal ambil sampul tidak menggagalkan impor.
  async function ambilCoverEpub(book, metadata) {
    try {
      var sumber = null;
      if (book && typeof book.coverUrl === 'function') {
        try {
          var url = await book.coverUrl();
          if (typeof url === 'string' && url) sumber = url;
        } catch (e) {}
      }
      if (!sumber && book && book.archive && typeof book.archive.getBlob === 'function') {
        var jalur = '';
        if (typeof book.cover === 'string') jalur = book.cover;
        else if (book.cover && book.cover.href) jalur = book.cover.href;
        else if (metadata && metadata.cover) jalur = metadata.cover;
        if (jalur) {
          try { sumber = await book.archive.getBlob(jalur); } catch (e) {}
        }
      }
      if (!sumber) return '';
      return await downscaleCover(sumber);
    } catch (e) {
      return '';
    }
  }

  async function imporEpub(file, namaFile) {
    if (typeof window.ePub !== 'function') {
      throw new Error('Pustaka EPUB belum dimuat. Muat ulang aplikasi.');
    }
    var book = null;
    try {
      book = window.ePub(await file.arrayBuffer());
      var metadata = {};
      try { metadata = await book.loaded.metadata || {}; } catch (e) {}
      var judul = (metadata.title && String(metadata.title).trim()) || namaTanpaEkstensi(namaFile);
      var penulis = '';
      if (metadata.creator) {
        penulis = typeof metadata.creator === 'string'
          ? metadata.creator.trim()
          : String(metadata.creator.name || metadata.creator || '').trim();
      }
      var tocMentah = [];
      try {
        var nav = await book.loaded.navigation;
        if (nav && nav.toc) ratakanToc(nav.toc, tocMentah);
      } catch (e) {}
      var items = ambilSpineItems(book);
      if (!items.length) throw new Error(PESAN_EPUB_KOSONG);
      var chapters = [];
      var totalTeks = 0;
      for (var i = 0; i < items.length; i++) {
        var teks = '';
        try { teks = bersihTeks(await bacaTeksSpine(book, items[i])); } catch (e) { teks = ''; }
        if (!teks) continue;
        totalTeks += teks.length;
        var judulBab = judulDariToc(tocMentah, items[i]) ||
          namaFileItem(items[i]) || ('Bab ' + (chapters.length + 1));
        tambahBab(chapters, judulBab, teks);
        try { if (items[i].unload) items[i].unload(); } catch (e) {}
      }
      if (!chapters.length || totalTeks < 50) throw new Error(PESAN_EPUB_KOSONG);
      var cover = '';
      try { cover = await ambilCoverEpub(book, metadata); } catch (e) { cover = ''; }
      return buatBuku({ title: judul, author: penulis, chapters: chapters, cover: cover, source: 'epub' });
    } catch (e) {
      if (e instanceof Error && e.message === PESAN_EPUB_KOSONG) throw e;
      if (e instanceof Error && e.message === 'Pustaka EPUB belum dimuat. Muat ulang aplikasi.') throw e;
      throw new Error('EPUB ini tidak bisa dibaca. Coba file lain.');
    } finally {
      try { if (book && typeof book.destroy === 'function') book.destroy(); } catch (e) {}
    }
  }

  /* ---------- PDF ---------- */

  // Susun ulang item teks pdf.js jadi baris-baris seperti di halaman asli.
  // Item sebaris punya koordinat Y (transform[5]) yang sama; tanpa ini,
  // judul "Bab N" dan isi paragraf menempel dalam satu baris panjang dan
  // pemecah bab kehilangan isinya.
  function teksHalamanPdf(items) {
    var perBaris = {};
    items.forEach(function (it) {
      var y = (it.transform && typeof it.transform[5] === 'number') ? Math.round(it.transform[5]) : 0;
      if (!perBaris[y]) perBaris[y] = [];
      perBaris[y].push(it);
    });
    var daftarY = Object.keys(perBaris).map(Number).sort(function (a, b) { return b - a; }); // Y besar = baris atas
    return daftarY.map(function (y) {
      return perBaris[y].sort(function (a, b) {
        var xa = (a.transform && typeof a.transform[4] === 'number') ? a.transform[4] : 0;
        var xb = (b.transform && typeof b.transform[4] === 'number') ? b.transform[4] : 0;
        return xa - xb;
      }).map(function (it) { return it.str || ''; }).join(' ');
    }).join('\n');
  }

  async function imporPdf(file, namaFile) {
    if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== 'function') {
      throw new Error('Pembaca PDF belum dimuat. Muat ulang aplikasi.');
    }
    var pdf = null;
    try {
      // Buka PDF. Coba dulu dengan worker asli; kalau gagal (mis. WebView
      // memblokir Worker), ulangi tanpa worker — pdf.js akan memuat worker
      // sebagai skrip biasa di thread utama.
      var data = await file.arrayBuffer();
      try {
        pdf = await window.pdfjsLib.getDocument({ data: data }).promise;
      } catch (errPertama) {
        pdf = await window.pdfjsLib.getDocument({ data: data, disableWorker: true }).promise;
      }
      var halaman = [];
      for (var p = 1; p <= pdf.numPages; p++) {
        var page = await pdf.getPage(p);
        var konten = await page.getTextContent();
        var teksHalaman = teksHalamanPdf(konten.items);
        halaman.push({ no: p, teks: bersihTeks(teksHalaman) });
      }
      var gabung = halaman.map(function (h) { return h.teks; }).filter(Boolean).join('\n\n');
      if (bersihTeks(gabung).length < 50) throw new Error(PESAN_PDF_SCAN);
      var judul = namaTanpaEkstensi(namaFile);
      var penulis = '';
      try {
        var info = await pdf.getMetadata();
        if (info && info.info) {
          if (info.info.Title && String(info.info.Title).trim()) judul = String(info.info.Title).trim();
          if (info.info.Author) penulis = String(info.info.Author).trim();
        }
      } catch (e) {}
      var chapters = pecahBabDariHalaman(halaman);
      if (!chapters.length) throw new Error(PESAN_PDF_SCAN);
      return buatBuku({ title: judul, author: penulis, chapters: chapters, cover: '', source: 'pdf' });
    } catch (e) {
      if (e instanceof Error && (e.message === PESAN_PDF_SCAN ||
          e.message === 'Pembaca PDF belum dimuat. Muat ulang aplikasi.')) throw e;
      throw new Error('PDF ini tidak bisa dibaca. Coba file lain.');
    } finally {
      try { if (pdf && typeof pdf.destroy === 'function') pdf.destroy(); } catch (e) {}
    }
  }

  /* ---------- FB2 ---------- */

  // Kumpulkan semua <section>, termasuk yang bersarang, sesuai urutan dokumen.
  function kumpulSection(node, keluar) {
    var anak = node.childNodes || [];
    for (var i = 0; i < anak.length; i++) {
      var n = anak[i];
      if (n.nodeType !== 1) continue;
      if (n.tagName === 'section') {
        keluar.push(n);
        kumpulSection(n, keluar);
      } else {
        kumpulSection(n, keluar);
      }
    }
  }

  // Section terdekat di atas sebuah node (untuk memilah <p> milik section bersarang).
  function sectionTerdekat(node) {
    var n = node.parentNode;
    while (n) {
      if (n.tagName === 'section') return n;
      n = n.parentNode;
    }
    return null;
  }

  async function imporFb2(file, namaFile) {
    var teks;
    try {
      teks = await file.text();
    } catch (e) {
      throw new Error('File FB2 tidak bisa dibaca.');
    }
    var doc;
    try {
      doc = new DOMParser().parseFromString(teks, 'text/xml');
      if (doc.getElementsByTagName('parsererror').length) throw new Error('rusak');
    } catch (e) {
      throw new Error('File FB2 tidak bisa dibaca.');
    }
    var body = doc.getElementsByTagName('body')[0];
    if (!body) throw new Error('File FB2 tidak bisa dibaca.');
    var judul = namaTanpaEkstensi(namaFile);
    var penulis = '';
    var infoJudul = doc.getElementsByTagName('title-info')[0];
    if (infoJudul) {
      var judulBuku = infoJudul.getElementsByTagName('book-title')[0];
      if (judulBuku && judulBuku.textContent.trim()) judul = judulBuku.textContent.trim();
      var pengarang = infoJudul.getElementsByTagName('author')[0];
      if (pengarang) {
        var depan = pengarang.getElementsByTagName('first-name')[0];
        var belakang = pengarang.getElementsByTagName('last-name')[0];
        penulis = [depan ? depan.textContent.trim() : '',
          belakang ? belakang.textContent.trim() : ''].filter(Boolean).join(' ');
      }
    }
    var sections = [];
    kumpulSection(body, sections);
    var chapters = [];
    sections.forEach(function (sec, idx) {
      var judulBab = 'Bab ' + (idx + 1);
      var anak = sec.childNodes || [];
      for (var i = 0; i < anak.length; i++) {
        if (anak[i].nodeType === 1 && anak[i].tagName === 'title' &&
            anak[i].textContent.trim()) {
          judulBab = anak[i].textContent.trim().slice(0, 120);
          break;
        }
      }
      var paragraf = [];
      var semuaP = sec.getElementsByTagName('p');
      for (var j = 0; j < semuaP.length; j++) {
        // Hanya <p> milik section ini, bukan milik section bersarang.
        if (sectionTerdekat(semuaP[j]) !== sec) continue;
        var isi = semuaP[j].textContent.trim();
        if (isi) paragraf.push(isi);
      }
      if (paragraf.length) tambahBab(chapters, judulBab, paragraf.join('\n\n'));
    });
    if (!chapters.length) {
      var semuaTeks = bersihTeks(body.textContent || '');
      if (semuaTeks.length < 50) throw new Error('File FB2 tidak bisa dibaca.');
      chapters = pecahBabDariTeks(semuaTeks);
    }
    return buatBuku({ title: judul, author: penulis, chapters: chapters, cover: '', source: 'fb2' });
  }

  /* ---------- TXT ---------- */

  async function imporTxt(file, namaFile) {
    var teks;
    try {
      teks = await file.text();
    } catch (e) {
      throw new Error('File TXT ini tidak bisa dibaca.');
    }
    var chapters = pecahBabDariTeks(teks);
    if (!chapters.length) throw new Error('File TXT ini kosong atau tidak bisa dibaca.');
    return buatBuku({ title: namaTanpaEkstensi(namaFile), author: '', chapters: chapters, cover: '', source: 'txt' });
  }

  /* ---------- API publik ---------- */

  async function importFile(file) {
    if (!file || !file.name) throw new Error('Tidak ada file yang dipilih.');
    var nama = String(file.name);
    var titik = nama.lastIndexOf('.');
    var ext = titik > 0 ? nama.slice(titik + 1).toLowerCase() : '';
    try {
      if (ext === 'epub') return await imporEpub(file, nama);
      if (ext === 'pdf') return await imporPdf(file, nama);
      if (ext === 'fb2') return await imporFb2(file, nama);
      if (ext === 'txt') return await imporTxt(file, nama);
    } catch (e) {
      if (e instanceof Error && e.message) throw e;
      throw new Error('File ini tidak bisa dibaca. Coba file lain.');
    }
    throw new Error('Format file tidak didukung. Pakai EPUB, PDF, FB2, atau TXT.');
  }

  window.BookImport = { importFile: importFile };

})();
