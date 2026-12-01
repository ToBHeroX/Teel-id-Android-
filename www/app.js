/* Shiori Android — prototipe web (Capacitor)
   Semua data tersimpan lokal (localStorage). Terjemahan AI memakai
   Google AI Studio API key milik pengguna; tidak ada key yang dibundel.
   Fitur: perpustakaan, reader, terjemahan AI (per bab / seleksi / semua
   bab), impor EPUB/PDF/FB2/TXT, mode malam, pengingat baca, bookmark,
   daftar isi, cari dalam buku, statistik baca. */
'use strict';
const LS_KEY = 'shiori-state-v1';
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
// Pasang listener hanya kalau elemennya ada (aman kalau HTML berubah)
function on(id, ev, fn) { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }

const SAMPLE_BOOK = {
  id: 'sample-star-cartographer',
  title: 'The Star Cartographer',
  author: 'Buku Contoh',
  isSample: true,
  dateAdded: Date.now(),
  lastReadAt: Date.now(),
  currentChapter: 0,
  finished: false,
  chapters: [
    {
      title: 'Bab 1 — Peta yang Hilang',
      original: "Mara had spent three years mapping the dead routes between the outer stations. The charts she carried were older than the fleet itself, inked by hands that had never seen the stars they drew.\n\nOn the morning the signal came, she was alone in the observatory, tracing a line that should not exist. A route, uncharted, curling like a question mark through the Sculptor sector.\n\n\"If this is real,\" she whispered, \"then every map we have is wrong.\"",
      translation: "Mara telah menghabiskan tiga tahun memetakan rute-rute mati di antara stasiun-stasiun terluar. Peta yang dibawanya lebih tua dari armada itu sendiri, ditinta oleh tangan-tangan yang tak pernah melihat bintang yang mereka gambar.\n\nPada pagi ketika sinyal itu datang, ia sendirian di observatorium, menelusuri sebuah garis yang seharusnya tidak ada. Sebuah rute, tak terpetakan, melengkung seperti tanda tanya menembus sektor Sculptor.\n\n\"Kalau ini nyata,\" bisiknya, \"maka setiap peta yang kita punya salah.\"",
    },
    {
      title: 'Bab 2 — Sinyal dari Sculptor',
      original: "The signal repeated every eleven minutes, precise as a heartbeat. Mara checked the receiver twice, then a third time, because hope is a kind of error too.\n\nHer ship, the Wayfinder, was not built for deep runs. Its hull was patched, its engine complained in three languages, and its navigator — Mara herself — had not slept properly in weeks.\n\nStill, she plotted the course. Some maps are worth the risk of being wrong.",
      translation: "",
    },
    {
      title: 'Bab 3 — Kartografer Bintang',
      original: "Beyond the last beacon, space changed. The stars did not twinkle; they watched. Mara understood then what the old cartographers had meant: to map a place is to promise you will return to it.\n\nShe opened a fresh chart, took up her pen, and began — not with the route she had followed, but with the one she had found.",
      translation: "",
    },
  ],
};

const SAMPLE_GLOSSARY = [
  { term: 'Star Cartographer', id: 'Kartografer Bintang', note: 'Gelar Mara' },
  { term: 'Wayfinder', id: 'Wayfinder', note: 'Nama kapal Mara — jangan diterjemahkan' },
  { term: 'Sculptor sector', id: 'sektor Sculptor', note: 'Nama wilayah bintang' },
];

function defaultState() {
  return {
    books: [JSON.parse(JSON.stringify(SAMPLE_BOOK))],
    vocab: [{ word: 'cartographer', meaning: 'kartografer — pembuat peta', note: 'Dari Bab 1 The Star Cartographer' }],
    glossary: JSON.parse(JSON.stringify(SAMPLE_GLOSSARY)),
    settings: {
      apiKey: '', model: 'gemini-2.0-flash', theme: 'kertas', fontSize: 18, lineHeight: 1.8, margin: 24, mode: 'scroll', lang: 'original',
      night: { mode: 'off', brightness: 100, warm: false },
      reminder: { enabled: false, time: '20:00' },
      dailyGoalMinutes: 20,
    },
    stats: { days: {}, totalMinutes: 0, lastReadDate: '' },
    currentBookId: 'sample-star-cartographer',
  };
}
// Migrasi: data lama (sebelum upgrade) tetap terbaca — isi field baru
// dengan nilai default tanpa menghapus buku, progres, kosakata, dan kamus.
function migrateState(s) {
  s.settings.night = Object.assign({ mode: 'off', brightness: 100, warm: false }, s.settings.night || {});
  s.settings.reminder = Object.assign({ enabled: false, time: '20:00' }, s.settings.reminder || {});
  if (typeof s.settings.dailyGoalMinutes !== 'number') s.settings.dailyGoalMinutes = 20;
  s.stats = Object.assign({ days: {}, totalMinutes: 0, lastReadDate: '' }, s.stats || {});
  if (!s.stats.days || typeof s.stats.days !== 'object') s.stats.days = {};
  (s.books || []).forEach((b) => {
    if (typeof b.cover !== 'string') b.cover = '';
    if (!Array.isArray(b.toc)) b.toc = [];
    if (!Array.isArray(b.bookmarks)) b.bookmarks = [];
    if (!b.source) b.source = 'txt';
  });
  return s;
}
let state = loadState();
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!s.books) return defaultState();
    s.settings = Object.assign(defaultState().settings, s.settings || {});
    return migrateState(s);
  } catch (e) { return defaultState(); }
}
function saveState() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function paragraphs(text) { return String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean); }
function splitChapters(text) {
  const lines = String(text || '').split('\n');
  const chapters = []; let cur = { title: 'Bab 1', lines: [] };
  const re = /^\s*(bab|chapter|chap\.?)\s+\d+/i;
  for (const line of lines) {
    if (re.test(line) && cur.lines.join('').trim()) { chapters.push(cur); cur = { title: line.trim(), lines: [] }; }
    else cur.lines.push(line);
  }
  if (cur.lines.join('').trim()) chapters.push(cur);
  // Fallback: potong per ~1500 karakter jika hanya 1 bab sangat panjang
  const out = [];
  for (const c of chapters) {
    const txt = c.lines.join('\n').trim();
    if (txt.length <= 6000) out.push({ title: c.title, original: txt, translation: '' });
    else {
      for (let i = 0; i < txt.length; i += 6000) {
        out.push({ title: out.length === 0 ? c.title : c.title + ' (lanjutan ' + (out.length + 1) + ')', original: txt.slice(i, i + 6000), translation: '' });
      }
    }
  }
  return out.length ? out : [{ title: 'Bab 1', original: String(text || '').trim(), translation: '' }];
}
function currentBook() { return state.books.find((b) => b.id === state.currentBookId) || state.books[0]; }
function progressOf(b) {
  if (!b || !b.chapters.length) return 0;
  if (b.finished) return 100;
  return Math.round(((b.currentChapter || 0) / b.chapters.length) * 100);
}
function todayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

// ---------- Tabs ----------
$$('.tab').forEach((btn) => btn.addEventListener('click', () => {
  $$('.tab').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  $$('.tab-panel').forEach((p) => p.classList.remove('active'));
  $('#tab-' + btn.dataset.tab).classList.add('active');
  if (btn.dataset.tab === 'vocab') renderVocab();
  if (btn.dataset.tab === 'glossary') renderGlossary();
  if (btn.dataset.tab === 'settings') renderStats();
}));
function showTab(name) { const btn = document.querySelector('.tab[data-tab="' + name + '"]'); if (btn) btn.click(); }

// ---------- Library ----------
function renderLibrary() {
  const q = ($('#search-books').value || '').toLowerCase();
  const sort = $('#sort-books').value;
  let books = state.books.filter((b) => (b.title + ' ' + (b.author || '')).toLowerCase().includes(q));
  if (sort === 'title') books = books.slice().sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === 'dateAdded') books = books.slice().sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0));
  else books = books.slice().sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0));
  $('#book-count').textContent = '(' + books.length + ' buku)';
  $('#empty-library').classList.toggle('hidden', books.length > 0);
  const cur = currentBook();
  if (cur) {
    $('#currently-reading').innerHTML = '<div class="card"><h3>Sedang Dibaca</h3><p><strong>' + esc(cur.title) + '</strong> — ' + esc(cur.author || '') + ' • Bab ' + ((cur.currentChapter || 0) + 1) + ' dari ' + cur.chapters.length + ' • ' + progressOf(cur) + '%</p><button class="btn btn-primary" id="btn-continue">Lanjutkan membaca</button></div>';
    const btn = $('#btn-continue'); if (btn) btn.addEventListener('click', () => openReader(cur.id));
  } else $('#currently-reading').innerHTML = '';
  $('#book-grid').innerHTML = books.map((b) => {
    const p = progressOf(b);
    // Sampul asli (hasil impor EPUB) atau gradasi judul kalau tidak ada
    const cover = b.cover
      ? '<img src="' + esc(b.cover) + '" alt="Sampul ' + esc(b.title) + '">'
      : esc(b.title.slice(0, 28));
    const badges = (b.isSample ? '<br><span class="badge">CONTOH</span>' : '')
      + (b.source && b.source !== 'txt' && b.source !== 'paste' ? ' <span class="badge">' + esc(b.source.toUpperCase()) + '</span>' : '');
    return '<article class="book-card" data-id="' + esc(b.id) + '" tabindex="0"><div class="book-cover">' + cover + badges + '</div><h3>' + esc(b.title) + '</h3><p class="muted small">' + esc(b.author || 'Tanpa penulis') + ' • ' + b.chapters.length + ' bab</p><div class="progress"><div style="width:' + p + '%"></div></div><p class="small">' + p + '% dibaca' + (b.finished ? ' • Selesai' : '') + '</p><div class="row"><button class="btn btn-primary btn-open" data-id="' + esc(b.id) + '">Baca</button><button class="btn btn-ghost btn-del" data-id="' + esc(b.id) + '">Hapus</button></div></article>';
  }).join('');
  $$('#book-grid .btn-open').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openReader(b.dataset.id); }));
  $$('#book-grid .btn-del').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!confirm('Hapus buku "' + (state.books.find((x) => x.id === b.dataset.id) || {}).title + '"?')) return;
    state.books = state.books.filter((x) => x.id !== b.dataset.id);
    if (state.currentBookId === b.dataset.id) state.currentBookId = state.books[0] ? state.books[0].id : null;
    saveState(); renderLibrary(); renderStats();
  }));
  $$('#book-grid .book-card').forEach((c) => c.addEventListener('click', () => openReader(c.dataset.id)));
}
$('#search-books').addEventListener('input', renderLibrary);
$('#sort-books').addEventListener('change', renderLibrary);
$('#btn-load-sample').addEventListener('click', () => {
  if (!state.books.find((b) => b.id === SAMPLE_BOOK.id)) state.books.unshift(JSON.parse(JSON.stringify(SAMPLE_BOOK)));
  saveState(); renderLibrary();
});
$('#btn-add-book-top').addEventListener('click', () => { showTab('library'); document.getElementById('new-title').focus(); });
$('#btn-clear-form').addEventListener('click', () => { $('#new-title').value = ''; $('#new-author').value = ''; $('#new-text').value = ''; $('#add-book-msg').textContent = ''; });
$('#btn-add-book').addEventListener('click', () => {
  const title = $('#new-title').value.trim();
  const text = $('#new-text').value.trim();
  if (!title) { $('#add-book-msg').textContent = 'Judul wajib diisi.'; $('#add-book-msg').className = 'msg error'; return; }
  if (!text) { $('#add-book-msg').textContent = 'Tempel teks novel atau impor file dulu.'; $('#add-book-msg').className = 'msg error'; return; }
  const book = { id: 'book-' + Date.now(), title, author: $('#new-author').value.trim(), isSample: false, dateAdded: Date.now(), lastReadAt: Date.now(), currentChapter: 0, finished: false, chapters: splitChapters(text), cover: '', toc: [], bookmarks: [], source: 'paste' };
  state.books.unshift(book); state.currentBookId = book.id; saveState();
  $('#add-book-msg').textContent = 'Buku "' + title + '" disimpan (' + book.chapters.length + ' bab).';
  $('#add-book-msg').className = 'msg ok';
  renderLibrary(); renderStats(); openReader(book.id);
});
// Impor file buku (EPUB / PDF / FB2 / TXT) lewat modul BookImport
async function importBookFile(file) {
  const msg = $('#add-book-msg');
  if (!file) return;
  msg.textContent = 'Mengimpor "' + file.name + '"… mohon tunggu.';
  msg.className = 'msg';
  try {
    if (!window.BookImport || typeof window.BookImport.importFile !== 'function') throw new Error('Modul impor belum dimuat. Coba muat ulang aplikasi.');
    const book = await window.BookImport.importFile(file);
    state.books.unshift(book); state.currentBookId = book.id; saveState();
    msg.textContent = 'Buku "' + book.title + '" disimpan (' + book.chapters.length + ' bab).';
    msg.className = 'msg ok';
    renderLibrary(); renderStats(); openReader(book.id);
  } catch (e) {
    msg.textContent = 'Gagal mengimpor: ' + (e && e.message ? e.message : 'file tidak bisa dibaca.');
    msg.className = 'msg error';
  }
}
function bindFileInput(id) {
  on(id, 'change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importBookFile(f);
  });
}
['file-epub', 'file-pdf', 'file-fb2', 'file-txt'].forEach(bindFileInput);

// ---------- Reader ----------
let pageIndex = 0;
let searchQuery = '';
function openReader(bookId) {
  state.currentBookId = bookId; saveState();
  const b = currentBook(); if (!b) return;
  $('#reader-empty').classList.add('hidden');
  $('#reader-main').classList.remove('hidden');
  $('#reader-title').textContent = b.title;
  $('#reader-author').textContent = b.author || '';
  const sel = $('#chapter-select');
  sel.innerHTML = b.chapters.map((c, i) => '<option value="' + i + '">' + esc(c.title) + '</option>').join('');
  sel.value = String(b.currentChapter || 0);
  applySettingsToUI();
  renderChapter();
  renderToc();
  showTab('reader');
  renderLibrary();
}
function applySettingsToUI() {
  const s = state.settings;
  document.body.dataset.theme = s.theme;
  const content = $('#reader-content');
  content.style.setProperty('--reader-font', s.fontSize + 'px');
  content.style.setProperty('--reader-lh', String(s.lineHeight));
  content.style.setProperty('--reader-margin', s.margin + 'px');
  $('#theme-select').value = s.theme;
  $('#font-size').value = String(s.fontSize);
  $('#line-height').value = String(s.lineHeight);
  $('#margin-size').value = String(s.margin);
  $('#mode-scroll').classList.toggle('active', s.mode === 'scroll');
  $('#mode-page').classList.toggle('active', s.mode === 'page');
  $('#lang-original').classList.toggle('active', s.lang === 'original');
  $('#lang-id').classList.toggle('active', s.lang === 'id');
  // Sinkronkan kontrol mode malam, pengingat, dan target baca
  const ns = $('#night-select'); if (ns) ns.value = (s.night && s.night.mode) || 'off';
  const nb = $('#night-brightness'); if (nb) nb.value = String((s.night && s.night.brightness) || 100);
  const nw = $('#night-warm'); if (nw) nw.value = (s.night && s.night.warm) ? 'on' : 'off';
  const re = $('#reminder-enabled'); if (re) re.checked = !!(s.reminder && s.reminder.enabled);
  const rt = $('#reminder-time'); if (rt) rt.value = (s.reminder && s.reminder.time) || '20:00';
  const dg = $('#daily-goal'); if (dg) dg.value = String(s.dailyGoalMinutes || 20);
  applyNight();
}
// Sorot kata hasil pencarian di dalam bab yang sedang tampil
function highlightText(html, q) {
  if (!q) return html;
  const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try { return html.replace(new RegExp('(' + safe + ')', 'gi'), '<mark>$1</mark>'); } catch (e) { return html; }
}
function renderChapter() {
  const b = currentBook(); if (!b) return;
  const idx = b.currentChapter || 0;
  const ch = b.chapters[idx]; if (!ch) return;
  b.lastReadAt = Date.now(); saveState();
  $('#reader-progress-badge').textContent = 'Bab ' + (idx + 1) + '/' + b.chapters.length + ' • ' + progressOf(b) + '%';
  const useId = state.settings.lang === 'id';
  let text = useId ? (ch.translation || '') : ch.original;
  let note = '';
  if (useId && !ch.translation) {
    note = '<p class="msg error">Belum ada terjemahan untuk bab ini. Klik “Terjemahkan Bab Ini (AI)” — butuh API key Google AI Studio di Setelan.</p>';
    text = ch.original;
  }
  const paras = paragraphs(text);
  const toHtml = (ps) => ps.map((p) => '<p>' + highlightText(esc(p), searchQuery) + '</p>').join('');
  if (state.settings.mode === 'page') {
    const perPage = 3; const pages = [];
    for (let i = 0; i < paras.length; i += perPage) pages.push(paras.slice(i, i + perPage));
    pageIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
    const page = pages[pageIndex] || [];
    $('#reader-content').innerHTML = note + '<h3>' + esc(ch.title) + '</h3>' + toHtml(page);
    $('#page-nav').classList.remove('hidden');
    $('#page-indicator').textContent = 'Halaman ' + (pageIndex + 1) + ' / ' + Math.max(1, pages.length);
  } else {
    $('#reader-content').innerHTML = note + '<h3>' + esc(ch.title) + '</h3>' + toHtml(paras);
    $('#page-nav').classList.add('hidden');
  }
  updateBookmarkBtn();
  renderLibrary();
}
$('#chapter-select').addEventListener('change', (e) => { const b = currentBook(); b.currentChapter = Number(e.target.value); pageIndex = 0; saveState(); renderChapter(); });
$('#btn-prev-chapter').addEventListener('click', () => { const b = currentBook(); if (b.currentChapter > 0) { b.currentChapter--; pageIndex = 0; $('#chapter-select').value = String(b.currentChapter); saveState(); renderChapter(); } });
$('#btn-next-chapter').addEventListener('click', () => { const b = currentBook(); if (b.currentChapter < b.chapters.length - 1) { b.currentChapter++; pageIndex = 0; $('#chapter-select').value = String(b.currentChapter); saveState(); renderChapter(); } });
$('#btn-prev-page').addEventListener('click', () => { if (pageIndex > 0) { pageIndex--; renderChapter(); } });
$('#btn-next-page').addEventListener('click', () => { pageIndex++; renderChapter(); });
$('#btn-back-library').addEventListener('click', () => showTab('library'));
$('#btn-open-sample-reader').addEventListener('click', () => { if (!state.books.find((b) => b.id === SAMPLE_BOOK.id)) state.books.unshift(JSON.parse(JSON.stringify(SAMPLE_BOOK))); openReader(SAMPLE_BOOK.id); });
$('#btn-mark-finished').addEventListener('click', () => {
  const b = currentBook(); b.finished = true; saveState(); renderChapter(); renderStats();
  // Notifikasi selamat (kalau diizinkan dan didukung perangkat)
  if (window.ShioriNotify && window.ShioriNotify.isSupported()) window.ShioriNotify.notifyFinished(b.title);
});
$('#mode-scroll').addEventListener('click', () => { state.settings.mode = 'scroll'; saveState(); applySettingsToUI(); renderChapter(); });
$('#mode-page').addEventListener('click', () => { state.settings.mode = 'page'; pageIndex = 0; saveState(); applySettingsToUI(); renderChapter(); });
$('#lang-original').addEventListener('click', () => { state.settings.lang = 'original'; saveState(); applySettingsToUI(); renderChapter(); });
$('#lang-id').addEventListener('click', () => { state.settings.lang = 'id'; saveState(); applySettingsToUI(); renderChapter(); });
$('#theme-select').addEventListener('change', (e) => { state.settings.theme = e.target.value; saveState(); applySettingsToUI(); });
$('#font-size').addEventListener('input', (e) => { state.settings.fontSize = Number(e.target.value); saveState(); applySettingsToUI(); });
$('#line-height').addEventListener('input', (e) => { state.settings.lineHeight = Number(e.target.value); saveState(); applySettingsToUI(); });
$('#margin-size').addEventListener('input', (e) => { state.settings.margin = Number(e.target.value); saveState(); applySettingsToUI(); });

// ---------- Mode Malam ----------
// mode: 'off' | 'auto' (ikut sistem HP) | 'on' (malam) | 'amoled' (hitam pekat)
function resolveNightMode() {
  const n = state.settings.night || {};
  if (n.mode === 'auto') {
    try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'on' : 'off'; } catch (e) { return 'off'; }
  }
  return n.mode || 'off';
}
function applyNight() {
  const n = state.settings.night || {};
  const eff = resolveNightMode();
  document.body.classList.toggle('night-on', eff === 'on' || eff === 'amoled');
  document.body.classList.toggle('night-amoled', eff === 'amoled');
  document.body.classList.toggle('night-warm', !!n.warm);
  // Kecerahan: overlay hitam di atas seluruh aplikasi (0 = terang penuh)
  const ov = $('#night-overlay');
  if (ov) ov.style.setProperty('--night-dim', String(((100 - (n.brightness == null ? 100 : n.brightness)) / 100) * 0.75));
}
on('night-select', 'change', (e) => { state.settings.night.mode = e.target.value; saveState(); applyNight(); });
on('night-brightness', 'input', (e) => { state.settings.night.brightness = Number(e.target.value); saveState(); applyNight(); });
on('night-warm', 'change', (e) => { state.settings.night.warm = e.target.value === 'on'; saveState(); applyNight(); });
// Ikuti perubahan tema sistem kalau mode otomatis aktif
try {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onSysChange = () => { if ((state.settings.night || {}).mode === 'auto') applyNight(); };
  if (mq.addEventListener) mq.addEventListener('change', onSysChange);
  else if (mq.addListener) mq.addListener(onSysChange);
} catch (e) {}

// ---------- Daftar Isi & Bookmark ----------
function jumpToChapter(ci) {
  const b = currentBook(); if (!b) return;
  b.currentChapter = ci; pageIndex = 0; saveState();
  renderChapter();
  const sel = $('#chapter-select'); if (sel) sel.value = String(ci);
  const panel = $('#toc-panel'); if (panel) panel.classList.add('hidden');
}
function renderToc() {
  const b = currentBook(); const list = $('#toc-list'); if (!list || !b) return;
  const items = (b.toc && b.toc.length ? b.toc : b.chapters.map((c, i) => ({ title: c.title, chapterIndex: i })));
  list.innerHTML = items.map((t) => '<li><div><strong>' + esc(t.title) + '</strong></div><button class="btn btn-ghost" data-ci="' + t.chapterIndex + '">Buka</button></li>').join('') || '<li class="muted">Belum ada daftar isi.</li>';
  $$('#toc-list [data-ci]').forEach((btn) => btn.addEventListener('click', () => jumpToChapter(Number(btn.dataset.ci))));
  renderBookmarks();
}
function bookmarkKey(ci, pi) { return ci + ':' + pi; }
function updateBookmarkBtn() {
  const b = currentBook(); const btn = $('#btn-bookmark'); if (!btn || !b) return;
  const ci = b.currentChapter || 0;
  const pi = state.settings.mode === 'page' ? pageIndex : 0;
  const ada = (b.bookmarks || []).some((m) => m.key === bookmarkKey(ci, pi));
  btn.textContent = ada ? '🔖 Tersimpan' : '🔖 Bookmark';
}
function toggleBookmark() {
  const b = currentBook(); if (!b) return;
  if (!Array.isArray(b.bookmarks)) b.bookmarks = [];
  const ci = b.currentChapter || 0;
  const pi = state.settings.mode === 'page' ? pageIndex : 0;
  const key = bookmarkKey(ci, pi);
  const at = b.bookmarks.findIndex((m) => m.key === key);
  if (at >= 0) b.bookmarks.splice(at, 1);
  else {
    const ch = b.chapters[ci];
    b.bookmarks.push({ key, chapterIndex: ci, pageIndex: pi, label: (ch ? ch.title : 'Bab ' + (ci + 1)) + (state.settings.mode === 'page' ? ' • Hal. ' + (pi + 1) : ''), createdAt: Date.now() });
  }
  saveState(); renderBookmarks(); updateBookmarkBtn();
}
function renderBookmarks() {
  const b = currentBook(); const list = $('#bookmark-list'); if (!list || !b) return;
  const marks = b.bookmarks || [];
  list.innerHTML = marks.map((m, i) => '<li><div><strong>' + esc(m.label) + '</strong></div><span class="row"><button class="btn btn-ghost" data-open="' + i + '">Buka</button><button class="btn btn-ghost" data-del="' + i + '">Hapus</button></span></li>').join('') || '<li class="muted">Belum ada bookmark.</li>';
  $$('#bookmark-list [data-open]').forEach((btn) => btn.addEventListener('click', () => {
    const m = (currentBook().bookmarks || [])[Number(btn.dataset.open)]; if (!m) return;
    const bk = currentBook(); bk.currentChapter = m.chapterIndex; pageIndex = m.pageIndex || 0; saveState();
    renderChapter(); const sel = $('#chapter-select'); if (sel) sel.value = String(m.chapterIndex);
    const panel = $('#toc-panel'); if (panel) panel.classList.add('hidden');
  }));
  $$('#bookmark-list [data-del]').forEach((btn) => btn.addEventListener('click', () => {
    const bk = currentBook(); bk.bookmarks.splice(Number(btn.dataset.del), 1); saveState(); renderBookmarks(); updateBookmarkBtn();
  }));
}
on('btn-toc', 'click', () => { renderToc(); const p = $('#toc-panel'); if (p) p.classList.toggle('hidden'); });
on('btn-toc-close', 'click', () => { const p = $('#toc-panel'); if (p) p.classList.add('hidden'); });
on('btn-bookmark', 'click', toggleBookmark);

// ---------- Cari di dalam buku ----------
function searchInBook() {
  const q = ($('#search-in-book').value || '').trim();
  const b = currentBook(); const list = $('#search-results');
  if (!list) return;
  if (!q || !b) { list.innerHTML = ''; searchQuery = ''; renderChapter(); return; }
  searchQuery = q;
  const ql = q.toLowerCase();
  const out = [];
  b.chapters.forEach((ch, ci) => {
    const text = (ch.original || '') + '\n' + (ch.translation || '');
    const tl = text.toLowerCase();
    let idx = tl.indexOf(ql); let count = 0;
    while (idx !== -1 && count < 3) {
      const start = Math.max(0, idx - 40);
      const snippet = text.slice(start, idx + q.length + 60).replace(/\s+/g, ' ').trim();
      out.push({ ci, snippet });
      idx = tl.indexOf(ql, idx + q.length); count++;
    }
  });
  const shown = out.slice(0, 20);
  list.innerHTML = shown.map((r) => '<li><div><strong>' + esc(b.chapters[r.ci].title) + '</strong><br><span class="muted small">…' + esc(r.snippet) + '…</span></div><button class="btn btn-ghost" data-ci="' + r.ci + '">Buka</button></li>').join('') || '<li class="muted">Tidak ditemukan di buku ini.</li>';
  $$('#search-results [data-ci]').forEach((btn) => btn.addEventListener('click', () => jumpToChapter(Number(btn.dataset.ci))));
  renderChapter();
}
on('btn-search-in-book', 'click', searchInBook);
on('search-in-book', 'keydown', (e) => { if (e.key === 'Enter') searchInBook(); });

// ---------- Gemini (AI) — client-side, key milik pengguna ----------
async function callGemini(prompt) {
  const key = (state.settings.apiKey || '').trim();
  if (!key) throw new Error('API key belum diatur. Buka Setelan → tempel Google AI Studio API key kamu, lalu simpan.');
  const model = state.settings.model || 'gemini-2.0-flash';
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) });
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = (j.error && j.error.message) || ''; } catch (e) {}
    // Pesan error yang ramah sesuai penyebabnya
    let msg = detail || 'periksa API key dan koneksi internet.';
    if (res.status === 400 || res.status === 403) msg = 'API key tidak valid atau ditolak. Periksa lagi API key di Setelan.';
    else if (res.status === 429) msg = 'Kuota Gemini habis atau terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.';
    else if (res.status === 404) msg = 'Model "' + model + '" tidak ditemukan. Coba pilih model lain di Setelan.';
    throw new Error('Gemini error (' + res.status + '): ' + msg);
  }
  const data = await res.json();
  const text = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
  if (!text) throw new Error('Gemini tidak mengembalikan teks. Coba lagi.');
  return String(text).trim();
}
function glossaryPrompt() {
  if (!state.glossary.length) return 'Tidak ada kamus istilah khusus.';
  return 'Kamus istilah (wajib dipakai konsisten):\n' + state.glossary.map((g) => '- ' + g.term + ' → ' + g.id + (g.note ? ' (' + g.note + ')' : '')).join('\n');
}
function translatePromptFor(text) {
  return 'Terjemahkan teks novel berikut ke Bahasa Indonesia yang natural dan enak dibaca, pertahankan paragraf dan gaya narasi. ' + glossaryPrompt() + '\n\nTeks asli:\n' + text;
}
$('#btn-translate-chapter').addEventListener('click', async () => {
  const b = currentBook(); if (!b) return;
  const ch = b.chapters[b.currentChapter || 0]; if (!ch) return;
  const status = $('#translate-status');
  if (ch.translation) { state.settings.lang = 'id'; saveState(); applySettingsToUI(); renderChapter(); status.textContent = 'Bab ini sudah diterjemahkan — menampilkan Terjemahan ID.'; status.className = 'msg ok'; return; }
  status.textContent = 'Menerjemahkan… mohon tunggu.'; status.className = 'msg';
  try {
    const out = await callGemini(translatePromptFor(ch.original));
    ch.translation = out; saveState();
    state.settings.lang = 'id'; applySettingsToUI(); renderChapter();
    status.textContent = 'Terjemahan selesai dan tersimpan.'; status.className = 'msg ok';
  } catch (e) {
    status.textContent = 'Gagal menerjemahkan: ' + e.message; status.className = 'msg error';
  }
});
// Terjemahkan SEMUA bab: bab yang sudah punya terjemahan dilewati (cache)
let translateAllRunning = false;
let translateAllCancel = false;
async function translateAllChapters() {
  const b = currentBook(); if (!b || translateAllRunning) return;
  translateAllRunning = true; translateAllCancel = false;
  const status = $('#translate-all-status');
  const wrap = $('#translate-all-progress-wrap');
  const bar = $('#translate-all-progress');
  const btnCancel = $('#btn-translate-cancel');
  const total = b.chapters.length;
  let done = 0; let failed = 0;
  const setProgress = () => {
    const pct = total ? Math.round((done / total) * 100) : 100;
    if (bar) bar.style.width = pct + '%';
    if (wrap) wrap.classList.remove('hidden');
    if (status) status.textContent = 'Menerjemahkan bab ' + Math.min(done + 1, total) + '/' + total + '… (' + done + ' selesai' + (failed ? ', ' + failed + ' gagal' : '') + ')';
  };
  if (btnCancel) btnCancel.classList.remove('hidden');
  setProgress();
  try {
    for (let i = 0; i < b.chapters.length; i++) {
      if (translateAllCancel) break;
      const ch = b.chapters[i];
      if (ch.translation) { done++; setProgress(); continue; }
      try {
        ch.translation = await callGemini(translatePromptFor(ch.original));
        done++;
      } catch (e) { failed++; done++; }
      saveState(); setProgress();
    }
  } finally {
    translateAllRunning = false;
    if (btnCancel) btnCancel.classList.add('hidden');
    if (status) {
      if (translateAllCancel) { status.textContent = 'Dibatalkan — ' + done + ' dari ' + total + ' bab sudah diterjemahkan dan tersimpan.'; status.className = 'msg'; }
      else if (failed) { status.textContent = 'Selesai dengan ' + failed + ' bab gagal. Bab yang berhasil tersimpan; coba lagi nanti untuk yang gagal.'; status.className = 'msg error'; }
      else { status.textContent = 'Semua bab sudah diterjemahkan dan tersimpan.'; status.className = 'msg ok'; }
    }
    state.settings.lang = 'id'; applySettingsToUI(); renderChapter();
  }
}
on('btn-translate-all', 'click', translateAllChapters);
on('btn-translate-cancel', 'click', () => { translateAllCancel = true; });
// Terjemahkan teks yang diseleksi di reader (popup kecil)
function currentSelectionText() {
  try { const sel = window.getSelection(); return sel ? String(sel).trim() : ''; } catch (e) { return ''; }
}
function showSelPopup() {
  const pop = $('#sel-popup'); if (!pop) return;
  const text = currentSelectionText();
  if (!text || text.length < 2 || text.length > 500) { pop.classList.add('hidden'); return; }
  $('#sel-text').textContent = text.length > 120 ? text.slice(0, 120) + '…' : text;
  const res = $('#sel-result'); if (res) res.textContent = '';
  try {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0).getBoundingClientRect();
      const top = Math.min(window.innerHeight - 170, r.bottom + 8);
      const left = Math.max(8, Math.min(window.innerWidth - 280, r.left));
      pop.style.top = Math.max(8, top) + 'px';
      pop.style.left = left + 'px';
    }
  } catch (e) {}
  pop.classList.remove('hidden');
}
on('reader-content', 'mouseup', () => setTimeout(showSelPopup, 50));
on('reader-content', 'touchend', () => setTimeout(showSelPopup, 150));
document.addEventListener('click', (e) => {
  const pop = $('#sel-popup'); if (!pop || pop.classList.contains('hidden')) return;
  if (!e.target.closest('#sel-popup') && !e.target.closest('#reader-content')) pop.classList.add('hidden');
});
on('btn-sel-translate', 'click', async () => {
  const text = currentSelectionText();
  const res = $('#sel-result'); if (!res) return;
  if (!text) { res.textContent = 'Pilih teks dulu di reader.'; res.className = 'msg error'; return; }
  res.textContent = 'Menerjemahkan…'; res.className = 'msg';
  try {
    const out = await callGemini('Terjemahkan teks berikut ke Bahasa Indonesia yang natural. ' + glossaryPrompt() + '\n\nTeks:\n' + text);
    res.textContent = out; res.className = 'msg ok';
  } catch (e) { res.textContent = 'Gagal: ' + e.message; res.className = 'msg error'; }
});
on('btn-sel-save-word', 'click', () => {
  const w = currentSelectionText().slice(0, 60);
  showTab('vocab');
  if (w) { $('#vocab-word').value = w; $('#vocab-msg').textContent = 'Kata "' + w + '" disalin dari seleksi — isi artinya lalu Simpan.'; }
  else $('#vocab-msg').textContent = 'Pilih/seleksi kata di reader dulu, atau ketik manual di bawah.';
});
$('#btn-lookup').addEventListener('click', async () => {
  const w = $('#lookup-word').value.trim();
  const out = $('#lookup-result');
  if (!w) { out.textContent = 'Ketik kata dulu.'; out.className = 'msg error'; return; }
  out.textContent = 'Mencari arti…'; out.className = 'msg';
  try {
    const text = await callGemini('Jelaskan kata/frasa Inggris "' + w + '" dalam Bahasa Indonesia: arti, jenis kata, dan satu contoh kalimat beserta terjemahannya. Jawab singkat dalam 3-4 baris.');
    out.textContent = text; out.className = 'msg ok';
    const existing = state.vocab.find((v) => v.word.toLowerCase() === w.toLowerCase());
    if (!existing) { state.vocab.unshift({ word: w, meaning: text.slice(0, 200), note: 'Dari Cari Arti' }); saveState(); renderVocab(); }
  } catch (e) { out.textContent = 'Gagal: ' + e.message; out.className = 'msg error'; }
});
$('#btn-save-word').addEventListener('click', () => {
  const sel = window.getSelection ? String(window.getSelection()) : '';
  const w = (sel || '').trim().slice(0, 60);
  showTab('vocab');
  if (w) { $('#vocab-word').value = w; $('#vocab-msg').textContent = 'Kata "' + w + '" disalin dari seleksi — isi artinya lalu Simpan.'; }
  else $('#vocab-msg').textContent = 'Pilih/seleksi kata di reader dulu, atau ketik manual di bawah.';
});

// ---------- Vocabulary ----------
function renderVocab() {
  $('#vocab-list').innerHTML = state.vocab.map((v, i) => '<li><div><strong>' + esc(v.word) + '</strong><br><span class="muted small">' + esc(v.meaning || '') + (v.note ? ' • ' + esc(v.note) : '') + '</span></div><button class="btn btn-ghost" data-i="' + i + '">Hapus</button></li>').join('') || '<li class="muted">Belum ada kosakata.</li>';
  $$('#vocab-list [data-i]').forEach((btn) => btn.addEventListener('click', () => { state.vocab.splice(Number(btn.dataset.i), 1); saveState(); renderVocab(); }));
}
$('#btn-add-vocab').addEventListener('click', () => {
  const word = $('#vocab-word').value.trim(); const meaning = $('#vocab-meaning').value.trim();
  if (!word || !meaning) { $('#vocab-msg').textContent = 'Isi kata dan artinya.'; $('#vocab-msg').className = 'msg error'; return; }
  state.vocab.unshift({ word, meaning, note: $('#vocab-note').value.trim() });
  $('#vocab-word').value = ''; $('#vocab-meaning').value = ''; $('#vocab-note').value = '';
  saveState(); renderVocab(); $('#vocab-msg').textContent = 'Kosakata disimpan.'; $('#vocab-msg').className = 'msg ok';
});
$('#btn-export-vocab').addEventListener('click', () => downloadJSON(state.vocab, 'shiori-vocab.json'));

// ---------- Glossary ----------
function renderGlossary() {
  $('#glossary-list').innerHTML = state.glossary.map((g, i) => '<li><div><strong>' + esc(g.term) + '</strong> → ' + esc(g.id) + (g.note ? '<br><span class="muted small">' + esc(g.note) + '</span>' : '') + '</div><button class="btn btn-ghost" data-i="' + i + '">Hapus</button></li>').join('') || '<li class="muted">Belum ada istilah.</li>';
  $$('#glossary-list [data-i]').forEach((btn) => btn.addEventListener('click', () => { state.glossary.splice(Number(btn.dataset.i), 1); saveState(); renderGlossary(); }));
}
$('#btn-add-gloss').addEventListener('click', () => {
  const term = $('#gloss-term').value.trim(); const id = $('#gloss-id').value.trim();
  if (!term || !id) return;
  state.glossary.unshift({ term, id, note: $('#gloss-note').value.trim() });
  $('#gloss-term').value = ''; $('#gloss-id').value = ''; $('#gloss-note').value = '';
  saveState(); renderGlossary();
});

// ---------- Statistik baca & pengingat ----------
// Waktu baca dicatat tiap 30 detik selama tab Baca aktif dan layar menyala
let readingSince = Date.now();
function computeStreak() {
  const days = (state.stats && state.stats.days) || {};
  const fmt = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const d = new Date();
  if (!days[fmt(d)]) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days[fmt(d)]) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}
function addReadingMinutes(mins) {
  const t = todayStr();
  state.stats.days[t] = (state.stats.days[t] || 0) + mins;
  state.stats.totalMinutes = (state.stats.totalMinutes || 0) + mins;
  state.stats.lastReadDate = t;
  saveState(); renderStats();
}
function flushReading() {
  if (!readingSince) return;
  const aktif = $('#tab-reader') && $('#tab-reader').classList.contains('active') && !document.hidden;
  const now = Date.now();
  const mins = (now - readingSince) / 60000;
  readingSince = now;
  if (aktif && mins > 0) addReadingMinutes(mins);
}
setInterval(flushReading, 30000);
window.addEventListener('beforeunload', flushReading);
function renderStats() {
  const totalPages = state.books.reduce((n, b) => n + b.chapters.length, 0);
  const finished = state.books.filter((b) => b.finished).length;
  const el = $('#stats-text');
  if (el) el.textContent = state.books.length + ' buku • ' + totalPages + ' bab • ' + finished + ' selesai • ' + state.vocab.length + ' kosakata • ' + state.glossary.length + ' istilah kamus';
  const det = $('#stats-detail');
  if (det) {
    const hariIni = Math.round((state.stats.days || {})[todayStr()] || 0);
    det.innerHTML = '<p>🔥 Streak: <strong>' + computeStreak() + ' hari</strong> • Hari ini: <strong>' + hariIni + ' / ' + (state.settings.dailyGoalMinutes || 20) + ' menit</strong> • Total baca: <strong>' + Math.round(state.stats.totalMinutes || 0) + ' menit</strong></p>';
  }
}
function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// Pengingat baca harian (modul ShioriNotify — diam kalau tidak didukung)
async function saveReminder() {
  const msg = $('#reminder-msg'); if (!msg) return;
  const en = $('#reminder-enabled') ? $('#reminder-enabled').checked : false;
  const time = ($('#reminder-time') && $('#reminder-time').value) || '20:00';
  state.settings.reminder = { enabled: en, time }; saveState();
  if (!en) {
    if (window.ShioriNotify) await window.ShioriNotify.cancelDaily();
    msg.textContent = 'Pengingat dimatikan.'; msg.className = 'msg ok'; return;
  }
  if (!window.ShioriNotify || !window.ShioriNotify.isSupported()) {
    msg.textContent = 'Pengingat disimpan, tapi notifikasi tidak tersedia di browser ini — akan aktif di aplikasi Android.'; msg.className = 'msg ok'; return;
  }
  const ok = await window.ShioriNotify.requestPermission();
  if (!ok) { msg.textContent = 'Izin notifikasi ditolak — pengingat tidak aktif. Kamu bisa mengaktifkannya lagi dari Setelan HP.'; msg.className = 'msg error'; return; }
  const b = currentBook();
  const done = await window.ShioriNotify.scheduleDaily(time, b ? b.title : '', b ? progressOf(b) : 0);
  msg.textContent = done ? 'Pengingat harian disimpan untuk pukul ' + time + '.' : 'Gagal menjadwalkan pengingat. Coba lagi.';
  msg.className = done ? 'msg ok' : 'msg error';
}
on('btn-save-reminder', 'click', saveReminder);
on('btn-test-reminder', 'click', async () => {
  const msg = $('#reminder-msg'); if (!msg) return;
  if (!window.ShioriNotify || !window.ShioriNotify.isSupported()) { msg.textContent = 'Notifikasi tes tidak tersedia di browser ini — coba di aplikasi Android.'; msg.className = 'msg error'; return; }
  const b = currentBook();
  const ok = await window.ShioriNotify.sendTest(b ? b.title : '');
  msg.textContent = ok ? 'Notifikasi tes dikirim. Cek bilah notifikasi HP kamu.' : 'Gagal mengirim tes. Pastikan izin notifikasi diizinkan.';
  msg.className = ok ? 'msg ok' : 'msg error';
});
on('btn-save-goal', 'click', () => {
  const v = Number(($('#daily-goal') && $('#daily-goal').value) || 20);
  state.settings.dailyGoalMinutes = Math.min(180, Math.max(5, v || 20));
  saveState(); renderStats();
  const msg = $('#goal-msg'); if (msg) { msg.textContent = 'Target harian disimpan: ' + state.settings.dailyGoalMinutes + ' menit/hari.'; msg.className = 'msg ok'; }
});
$('#btn-save-settings').addEventListener('click', () => {
  state.settings.apiKey = $('#api-key').value.trim();
  state.settings.model = $('#model-select').value;
  saveState();
  $('#settings-msg').textContent = 'Setelan disimpan (API key tersimpan lokal di perangkat ini).';
  $('#settings-msg').className = 'msg ok';
});
$('#btn-clear-key').addEventListener('click', () => { state.settings.apiKey = ''; $('#api-key').value = ''; saveState(); $('#settings-msg').textContent = 'API key dihapus dari perangkat ini.'; });
$('#btn-export-data').addEventListener('click', () => downloadJSON(state, 'shiori-data.json'));
$('#btn-reset-data').addEventListener('click', () => {
  if (!confirm('Hapus SEMUA data lokal (buku, progres, kosakata, kamus, setelan)?')) return;
  localStorage.removeItem(LS_KEY); state = defaultState(); saveState();
  $('#api-key').value = ''; $('#data-msg').textContent = 'Data lokal dihapus, buku contoh dimuat ulang.';
  applySettingsToUI(); renderLibrary(); renderVocab(); renderGlossary(); renderStats();
});

// ---------- Init ----------
(function init() {
  $('#api-key').value = state.settings.apiKey || '';
  $('#model-select').value = state.settings.model || 'gemini-2.0-flash';
  applySettingsToUI();
  renderLibrary(); renderVocab(); renderGlossary(); renderStats();
  // Jadwalkan ulang pengingat harian kalau sedang aktif (id sama, idempotent)
  try {
    if (state.settings.reminder && state.settings.reminder.enabled && window.ShioriNotify && window.ShioriNotify.isSupported()) {
      const b = currentBook();
      window.ShioriNotify.scheduleDaily(state.settings.reminder.time, b ? b.title : '', b ? progressOf(b) : 0);
    }
  } catch (e) {}
})();
