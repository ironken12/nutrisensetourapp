{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r1 = x => (Math.round(x * 10) / 10).toFixed(1);
const r2 = x => (x == null ? '–' : (x > 0 ? '+' : '') + x.toFixed(2));

/* ---------- WHO growth engine (same arithmetic as backend/app/ai/growth.py) ---------- */
const T = {};
for (const [ind, bySex] of Object.entries(DATA.lms)) for (const [sex, rows] of Object.entries(bySex)) {
  if (ind === 'lhfa') {
    const split = rows.map((r, i) => r[0] === 24 ? i : -1).filter(i => i >= 0)[1];
    T['lfa_' + sex] = rows.slice(0, split); T['hfa_' + sex] = rows.slice(split);
  } else T[ind + '_' + sex] = rows;
}
function lms(key, x) {
  const rows = T[key]; if (!rows || x < rows[0][0] || x > rows[rows.length - 1][0]) return null;
  let i = rows.findIndex(r => r[0] >= x); if (rows[i][0] === x) return rows[i].slice(1);
  const lo = rows[i - 1], hi = rows[i], t = (x - lo[0]) / (hi[0] - lo[0]);
  return [1, 2, 3].map(k => lo[k] + t * (hi[k] - lo[k]));
}
const valAt = (l, m, s, z) => l === 0 ? m * Math.exp(s * z) : m * Math.pow(1 + l * s * z, 1 / l);
function zOf(y, p, restricted) {
  if (!p || !(y > 0)) return null;
  const [l, m, s] = p; let z = l === 0 ? Math.log(y / m) / s : (Math.pow(y / m, l) - 1) / (l * s);
  if (restricted && z > 3) { const a = valAt(l, m, s, 3), b = valAt(l, m, s, 2); z = 3 + (y - a) / (a - b); }
  else if (restricted && z < -3) { const a = valAt(l, m, s, -3), b = valAt(l, m, s, -2); z = -3 + (y - a) / (b - a); }
  return Math.round(z * 100) / 100;
}
function zscores(sex, age, w, h, pos) {
  let hu = h; if (age < 24 && pos === 'standing') hu += 0.7; if (age >= 24 && pos === 'lying') hu -= 0.7;
  const a = Math.min(age, 60);
  return { haz: zOf(hu, lms((age < 24 ? 'lfa_' : 'hfa_') + sex, a), false), waz: zOf(w, lms('wfa_' + sex, a), true),
           whz: zOf(w, lms((age < 24 ? 'wfl_' : 'wfh_') + sex, hu), true), hUsed: hu };
}
const risk = c => predictRisk(DATA.model, c);
const TH = { hi: DATA.model.threshold_high, med: DATA.model.threshold_medium };

/* ---------- shared bits ---------- */
const LV = { low: ['p-low', 'Tumbuh baik'], medium: ['p-med', 'Perlu perhatian'], high: ['p-high', 'Butuh tindak lanjut'], emergency: ['p-em', 'Perlu pertolongan segera'], unknown: ['p-unk', 'Belum dicek'] };
const pill = (lv, txt) => `<span class="pill ${LV[lv][0]}">${esc(txt || LV[lv][1])}</span>`;
const RANK = { low: 0, medium: 1, high: 2, emergency: 3 };
const NURI = `<svg class="face" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 12c0-5 3-8 8-8-1 5-4 7-8 8zM20 12c0-4-3-7-7-7 0 4 3 6 7 7z" fill="#3fb37f"/><path d="M20 13v4" stroke="#2f8f62" stroke-width="2"/><circle cx="20" cy="26" r="12" fill="#ffd9c2"/><circle cx="15.5" cy="25" r="1.6" fill="#3b2a2a"/><circle cx="24.5" cy="25" r="1.6" fill="#3b2a2a"/><path d="M16.5 29.5q3.5 3 7 0" stroke="#3b2a2a" stroke-width="1.5" fill="none" stroke-linecap="round"/><circle cx="12.5" cy="28.5" r="2" fill="#ffb1a1" opacity=".7"/><circle cx="27.5" cy="28.5" r="2" fill="#ffb1a1" opacity=".7"/></svg>`;
const nuri = html => `<div class="nuri">${NURI}<div class="bub">${html}</div></div>`;
const tg = (on, a, label) => `<button class="tg ${on ? 'on' : ''}" type="button" data-a="${a}" aria-pressed="${!!on}" aria-label="${esc(label || '')}"></button>`;
const seg = (opts, cur, a) => `<div class="seg">${opts.map(([v, t]) => `<button type="button" class="${String(v) === String(cur) ? 'on' : ''}" data-a="${a}:${v}">${esc(t)}</button>`).join('')}</div>`;
const dishImg = (r, h, w) => `<img class="dimg" src="food/${r.k}.jpg" alt="${esc((r.ph.ai ? 'Gambar AI: ' : 'Contoh foto: ') + r.n)}" loading="lazy" style="height:${h}px;${w ? 'width:' + w + 'px;flex:none;border-radius:12px' : 'width:100%'}">`;
const credit = r => `<div class="credit">${r.ph.ai ? 'Gambar AI · ' + esc(r.ph.au) : 'Contoh foto · ' + esc(r.ph.au) + ' · ' + esc(r.ph.li) + ' · Wikimedia Commons'}</div>`;
const listen = txt => `<button class="chip" type="button" data-a="speak" data-t="${esc(txt)}">🔊 Dengar</button>`;
function speak(t) { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'id-ID'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { toast('Suara tidak tersedia di peramban ini.'); } }
let toastT; function toast(m) { const old = document.querySelector('.toast'); if (old) old.remove(); const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; $('scr').appendChild(d); clearTimeout(toastT); toastT = setTimeout(() => d.remove(), 2600); }
function qrSvg(seed) {
  let s = seed % 2147483646 + 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; const n = 25; let r = '';
  const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#1f2340"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#1f2340"/>`;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const inF = (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16); if (!inF && rnd() > .52) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="#1f2340"/>`; }
  return `<svg class="qr" viewBox="-1 -1 27 27" role="img" aria-label="Kode QR contoh"><rect x="-1" y="-1" width="27" height="27" fill="#fff"/>${r}${finder(0, 0)}${finder(18, 0)}${finder(0, 18)}</svg>`;
}
const fmtDate = d => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/* ---------- state ---------- */
const st = {
  role: null, su: { name: 'Maria Fanggidae', vil: 'Oesapa', c: [true, false, false, false], made: false },
  m: { step: 1, pos: 'lying', chk: [0, 0, 0, 0], w: 11.3, h: 84.2, muac: '', hc: '', by: 'ibu', oed: false, staff: false },
  g: { w: 10.6, h: 81.0 },
  r: { age_months: 20, sex_male: 1, birth_weight_g: null, low_birth_weight: null, mother_height_cm: null, father_height_cm: null, mother_education: null, maternal_age: null, birth_order: null, n_under5: null, wealth_index: null, antenatal_contacts: null, exclusive_bf_6m: null, diarrhoea_1m: null, ari_1m: null, immunisation_complete: null, mother_anaemia: null, improved_water: null, improved_sanitation: null, urban: null },
  t: { model: 'low', haz: -2.4, whz: -0.6, muac: 13.4, tt: 'none', oed: false, dang: false, diar: false, age: 26 },
  s: { age: 'b18', sel: [], open: null, res: false, txt: '', txtRes: null },
  n: { chat: [] },
  f: { log: ['nasi', 'asi'] },
  sc: { ph: 'start', have: [], age: 12, open: null, photo: false },
  rc: { age: 'all', open: null },
  ki: { tab: 'kia', age: 10, dage: 18, sync: 0, given: { imm_0: 1, imm_1: 1, imm_2: 1, imm_3: 1, imm_4: 1 }, dev: {}, asi: { today: null, feeds: 7, week: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok'] } },
  bp: { place: '', transport: '', companion: '', helper: '', donor: '', funding: '', saved: false, bn: '', sex: 'male', bw: 3.1, bl: 49.5, born: false },
  p: { wk: 24, muac: 22.8, hb: 10.4, sys: 110, dia: 70, k: [1, 1, 1, 0, 0, 0], dang: false, ttd: 34 },
  o: { on: true, q: [], sent: [], sheet: null, fu: [] },
  k: { open: null, done: [], notes: {}, share: false, draft: '' },
  d: { tab: 'map', dist: null, ok: false, route: 0 },
  dr: { as: 'dokter', lvl: 'high', why: '', saved: false },
  l: { code: String(100000 + Math.floor(Math.random() * 899999)), typed: '', open: false, err: false, until: (() => { const d = new Date(); d.setDate(d.getDate() + 3); return d; })() },
  x: { sent: false, k: 'K4', w: 61.5, sys: 110, dia: 70, hb: 10.6, djj: 142, mode: 'anc', kid: 'budi', vax: 'PCV 3', immSent: false },
  c: { set: 4 }
};
let done = {}; try { done = JSON.parse(localStorage.getItem('ns-tour-done') || '{}'); } catch (e) { done = {}; }
function tick(id) { if (done[id]) return; done[id] = 1; try { localStorage.setItem('ns-tour-done', JSON.stringify(done)); } catch (e) {} paintGuide(); paintStops(); paintMeter(); }

/* ---------- tab bars ---------- */
const IC = {
  home: '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M12 9v12M3 13h18M12 9c-3 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-2 3-5 3"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  case: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M12 9v7M8.5 12.5h7"/>', cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>', bars: '<path d="M5 20V11M10 20V5M15 20v-8M20 20v-4"/>'
};
const TABS = {
  ibu: [['home', 'Beranda'], ['chat', 'Nuri'], ['scan', 'Scan'], ['gift', 'Paket'], ['user', 'Profil']],
  kader: [['home', 'Beranda'], ['case', 'Kasus'], ['chat', 'Nuri'], ['cube', 'Logistik'], ['user', 'Profil']],
  dinkes: [['bars', 'Dasbor'], ['case', 'Kasus'], ['cube', 'Logistik'], ['user', 'Profil']],
  dokter: [['bars', 'Dasbor'], ['case', 'Kasus'], ['user', 'Profil']],
  none: []
};

/* ---------- stops ---------- */
const DS_BASE = [['convulsions', 'Kejang'], ['fast_breathing', 'Napas cepat atau sesak'], ['unable_to_drink', 'Tidak bisa minum atau menyusu'], ['vomits_everything', 'Muntah semua yang dimakan'], ['bloody_stool', 'BAB berdarah'], ['oedema', 'Bengkak di kedua kaki'], ['lethargy', 'Lemas, sulit dibangunkan, tidak merespons']];
const DS_NEW = [['chest_indrawing', 'Tarikan dinding dada bagian bawah'], ['grunting', 'Napas merintih atau berbunyi kasar'], ['cyanosis', 'Kulit kebiruan, sangat pucat atau belang'], ['dehydration', 'Tanda dehidrasi: mata cekung, jarang pipis'], ['inconsolable', 'Menangis terus, tidak bisa ditenangkan']];
const DS_FEVER = ['infant_fever', 'Demam pada bayi di bawah 3 bulan'];
const DS_YOUNG = [['jaundice', 'Kulit atau mata kuning'], ['cord', 'Tali pusat merah atau bernanah'], ['cold', 'Badan teraba dingin']];
const AGE_D = { w6: 42, m2: 75, b18: 548 };
const SYM = [['diarrhea', 'Diare'], ['fever', 'Demam'], ['cough', 'Batuk atau pilek'], ['appetite', 'Nafsu makan turun'], ['rash', 'Ruam kulit']];
const KW = [
  ['convulsions', /kejang|step\b|seizure|convuls/], ['fast_breathing', /napas cepat|nafas cepat|sesak|ngos|fast breath|difficult breath/],
  ['chest_indrawing', /tarikan dada|dada (tertarik|cekung|masuk)|chest indraw/], ['grunting', /merintih|ngorok|grunt|stridor/],
  ['cyanosis', /kebiruan|(?<!baju )biru\b|sangat pucat|belang|bluish|mottled/], ['dehydration', /mata cekung|jarang pipis|tidak (mau )?pipis|tidak kencing|dehidrasi|sunken eyes/],
  ['unable_to_drink', /tidak (mau |bisa )?(minum|menyusu)|unable to (drink|feed)/], ['lethargy', /lemas|sulit dibangunkan|tidak merespons|lethargic/],
  ['bloody_stool', /bab berdarah|berak darah|blood in stool/], ['inconsolable', /menangis terus|tidak bisa ditenangkan|inconsolable/],
  ['fever', /demam|panas|fever/], ['diarrhea', /diare|mencret|bab cair|diarrh/], ['cough', /batuk|pilek|cough/]
];
const NEG = /\b(tidak|nggak|gak|enggak|bukan|tanpa|no|not)\s+(\S+\s+)?$/;
function parseText(t, ageD) {
  const s = t.toLowerCase(), hits = [];
  for (const [k, re] of KW) {
    const m = s.match(re); if (!m) continue;
    const before = s.slice(0, m.index);
    if (!['dehydration', 'unable_to_drink'].includes(k) && NEG.test(before)) continue;
    hits.push(k);
  }
  const ds = new Set([...DS_BASE, ...DS_NEW].map(d => d[0])); const out = { danger: [], other: [] };
  for (const h of hits) {
    if (h === 'fever' && ageD < 91) out.danger.push('infant_fever'); else if (ds.has(h)) out.danger.push(h); else out.other.push(h);
  }
  return out;
}
const NAME = Object.fromEntries([...DS_BASE, ...DS_NEW, DS_FEVER, ...DS_YOUNG, ...SYM]);

const FG = DATA.groups, FOODS = Object.fromEntries(DATA.foods.map(f => [f.k, f]));
const REC = DATA.recipes;
const SCAN_FOODS = ['nasi', 'jagung', 'singkong', 'ubi_jalar', 'telur', 'ikan', 'ikan_teri', 'ayam', 'hati_ayam', 'tempe', 'tahu', 'kacang_hijau', 'kacang_tanah', 'daun_kelor', 'bayam', 'daun_singkong', 'wortel', 'labu', 'pisang', 'pepaya', 'mangga', 'susu'];

const KASES = [
  { id: 'budi', n: 'Budi Fanggidae', v: 'Baumata', lv: 'emergency', why: 'Ada tanda bahaya: napas cepat atau sesak', act: ['Pastikan anak sudah dibawa ke Puskesmas', 'Hubungi keluarga hari ini'] },
  { id: 'junita', n: 'Junita Tallo', v: 'Uitao (Pulau Semau)', lv: 'high', why: 'Dinaikkan sesuai batas WHO/Kemenkes: TB/U di bawah −3 SD', act: ['Kunjungan rumah dalam 7 hari', 'Bantu rujukan ke dokter dalam 48 jam', 'Konseling gizi'] },
  { id: 'regina', n: 'Regina Tallo', v: 'Oesapa', lv: 'high', why: 'Tidak naik berat badan dua kali penimbangan (2T)', act: ['Kunjungan rumah dalam 7 hari', 'Timbang ulang', 'Rujukan ke Puskesmas'] },
  { id: 'hana', n: 'Hana Nope', v: 'Oesapa', lv: 'medium', why: 'Tinggi di bawah rata-rata, mendekati batas stunting (TB/U −1,7)', act: ['Kunjungan rumah dalam 7 hari', 'Ukur ulang', 'Saran makanan lokal'] },
  { id: 'stefanus', n: 'Stefanus Sabu', v: 'Uitao (Pulau Semau)', lv: 'medium', why: 'Model: risiko di 60% teratas (data keluarga)', act: ['Kunjungan rumah dalam 7 hari', 'Lengkapi data keluarga'] },
  { id: 'adel', n: 'Adel Lay', v: 'Oesapa', lv: 'low', why: 'Tumbuh baik', act: ['Timbang rutin bulan depan'] }
];

const CMP = [
  ['A, catatan benar', 'A, records correct', 98, 100, '0.2', 21.2, 36.7], ['B, catatan benar', 'B, records correct', 99, 100, '0.2', 41.5, 52.1],
  ['B, 30% jarang dibawa', 'B, 30% rarely brought', 84, 97, '2.2', 35.0, 48.5], ['B, galat ukur Toraja Utara', 'B, Toraja Utara measurement error', 71, 100, '4.8', 31.7, 47.4],
  ['B, selisih rutin–survei NTT', 'B, NTT routine–survey gap', 56, 100, '7.3', 26.5, 44.8], ['B, selisih NTT + jarang dibawa', 'B, NTT gap and rarely brought', 47, 97, '8.3', 22.8, 42.3]
];

function triageOf(t) {
  const meas = (t.dang || t.oed) ? 'emergency' : (t.haz < -2 || t.whz < -2 || t.muac < 12.5 || t.tt === '2T') ? 'high' : ((t.haz >= -2 && t.haz < -1) || t.tt === '1T') ? 'medium' : 'low';
  const fin = RANK[meas] >= RANK[t.model] ? meas : t.model;
  const why = [];
  if (t.dang) why.push('Tanda bahaya dilaporkan'); if (t.oed) why.push('Bengkak kedua kaki');
  if (t.haz < -2) why.push('anak pendek untuk umurnya (stunting)'); else if (t.haz < -1) why.push('tinggi anak hampir di batas pendek');
  if (t.whz < -2) why.push('anak kurus untuk tingginya'); if (t.muac < 12.5) why.push('lengan atas kecil (' + r1(t.muac).replace('.', ',') + ' cm), tanda kurus');
  if (t.tt !== 'none') why.push(t.tt === '2T' ? 'berat tidak naik 2 bulan berturut-turut' : 'berat tidak naik bulan ini');
  const raised = RANK[meas] > RANK[t.model];
  const acts = [];
  if (fin === 'emergency') acts.push('Segera bawa anak ke Puskesmas atau rumah sakit terdekat sekarang.', 'Tetap berikan ASI atau minum sedikit-sedikit tapi sering selama perjalanan.');
  else if (fin === 'high') acts.push('Rujuk ke Puskesmas: periksa ke dokter dalam 48 jam. Kader membantu rujukan.', 'Kader akan berkunjung ke rumah dalam 7 hari untuk ukur ulang dan konseling gizi.');
  else if (fin === 'medium') acts.push('Kader akan berkunjung ke rumah dalam 7 hari untuk ukur ulang dan konseling gizi.');
  else acts.push('Lanjutkan penimbangan dan pengukuran rutin setiap bulan di Posyandu.');
  if (t.diar) acts.push('Berikan oralit setiap kali BAB cair dan zinc 1x sehari selama 10 hari.');
  acts.push('Ikuti rencana gizi mingguan di aplikasi.');
  const sev = t.whz < -3 || t.muac < 11.5, wast = t.whz < -2 || t.muac < 12.5;
  const growth = wast || sev || t.haz < -2 || t.tt !== 'none';
  const pkg = growth || fin === 'high';
  const sup = [];
  if (t.diar) sup.push(['1× Oralit + Zinc', false]);
  if (sev) sup.push(['2× Makanan terapi gizi buruk (RUTF), 7 hari', true]); else if (wast || fin === 'high') sup.push(['2× Biskuit makanan tambahan (PMT), 7 hari', false]); else if (fin === 'medium' && pkg) sup.push(['1× Biskuit makanan tambahan (PMT), 7 hari', false]);
  if (pkg && RANK[fin] >= 1 && fin !== 'emergency') sup.push(['1× Bubuk daun kelor 100 g', false]);
  if (sup.length && fin !== 'emergency') acts.splice(1, 0, 'Paket gizi disiapkan di loker N.E.X.U.S. terdekat setelah disetujui petugas.');
  const who = fin === 'emergency' || fin === 'high' ? 'Kader, petugas dan dokter' : fin === 'medium' ? 'Kader' : 'Tidak ada';
  return { meas, fin, why, raised, acts, sup, who, pkgBlocked: fin === 'medium' && !pkg };
}

function motherLevel(p) {
  const kek = p.muac !== '' && p.muac < 23.5, an = p.hb !== '' && p.hb < 11, sev = p.hb !== '' && p.hb < 7, ht = p.sys >= 140 || p.dia >= 90;
  const reasons = []; if (p.dang) reasons.push('Tanda bahaya dalam 3 hari terakhir'); if (ht) reasons.push('Tekanan darah tinggi'); if (sev) reasons.push('Anemia berat'); if (kek) reasons.push('Lengan kecil (KEK)'); if (an && !sev) reasons.push('Anemia');
  let base = (p.dang || sev || ht || (kek && an)) ? 3 : (kek || an) ? 2 : 0;
  const exp = (p.wk > 13 ? 2 : p.wk >= 8 ? 1 : 0) + (p.wk > 27 ? 1 : 0) + (p.wk > 32 ? 1 : 0) + (p.wk > 36 ? 1 : 0) + (p.wk > 38 ? 1 : 0);
  const doneK = p.k.filter(Boolean).length, missed = Math.max(0, exp - doneK);
  if (missed) reasons.push(missed + ' kunjungan K terlewat');
  const lvl = Math.min(3, base + Math.min(missed, 2));
  const lab = [['p-low', 'Baik'], ['p-med', 'Perlu dipantau'], ['p-med', 'Risiko sedang'], ['p-high', 'Risiko tinggi']][lvl];
  const sup = []; if (kek) sup.push('PMT ibu hamil (biskuit, 7 hari)'); if (an) sup.push('Tablet tambah darah (30 tablet)');
  return { lvl, lab, reasons, sup, kek, an, missed, exp, doneK };
}

function stuntCard(haz, staff) {
  const V = haz < -3 ? ['#c0392b', '#fdecea', 'Stunting berat (sangat pendek)', 'Tinggi anak jauh di bawah batas WHO untuk umurnya. Bawa ke Puskesmas agar petugas memastikan.']
    : haz < -2 ? ['#d35400', '#fff1e6', 'Stunting (pendek)', 'Tinggi anak di bawah batas WHO untuk umurnya. Petugas kesehatan perlu memastikan.']
    : haz < -1 ? ['#b7950b', '#fff9e0', 'Berisiko stunting', 'Tinggi anak masih normal, tetapi sudah dekat batas stunting.']
    : ['#1f8a57', '#e9f7ef', 'Tidak stunting', 'Tinggi anak sesuai untuk umurnya.'];
  const lo = -4, hi = 2, at = v => ((v - lo) / (hi - lo)) * 100, pos = at(Math.max(lo, Math.min(hi, haz)));
  const band = (a, b, c) => `<i style="position:absolute;left:${at(a)}%;width:${at(b) - at(a)}%;top:0;bottom:0;background:${c}"></i>`;
  return `<div class="c" id="m-stunt" style="background:${V[1]};border:1.5px solid ${V[0]}"><b class="mut" style="font-size:13px">📏 ${staff ? 'Apakah anak ini stunting?' : 'Apakah anak saya stunting?'}</b>
    <div style="font-size:20px;font-weight:900;color:${V[0]};margin-top:4px">${V[2]}</div><p style="margin:4px 0 0">${V[3]}</p>
    <div style="position:relative;margin-top:12px;height:12px;border-radius:6px;overflow:hidden;background:#2ecc71">${band(-4, -3, '#e74c3c')}${band(-3, -2, '#f39c12')}${band(-2, -1, '#f1c40f')}</div>
    <div style="position:relative;height:14px"><i style="position:absolute;left:${pos}%;margin-left:-7px;top:-2px;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:10px solid #1f2340"></i></div>
    <div class="row" style="justify-content:space-between;font-size:11px" ><span class="mut">◀ Lebih pendek</span><span class="mut">Normal ▶</span></div>
    <p class="mut" style="font-size:12px;margin:6px 0 0">Skor tinggi menurut umur (WHO): ${String(r2(haz)).replace('-', '−').replace('.', ',')} · stunting jika di bawah −2</p></div>`;
}
const STOPS = [
/* 1 */ { id: 'roles', grp: 'Start', tab: 'none', at: 'Selamat datang', who: 'Everyone',
  title: 'One app, four roles', lead: 'Mothers, Kaders, health officers and doctors all use the same app. Each role sees only what it needs, and every view hands work to the next one: a mother measures, a Kader visits, an officer approves supplies, a doctor reviews.',
  tasks: [['ro_pick', 'Tap a role to see which stops of this tour belong to it']],
  hood: '<p>One Expo (React Native) client with four role views, a FastAPI server and a PostgreSQL database (SQLite in testing). The five layers are user, application, intelligence, logistics and data and governance (Figure 3.3.7).</p><p>Role-based access is enforced on the server, not only hidden in the screen.</p>',
  ask: '<strong>Why one app instead of four?</strong>Hand-offs are the point: the Kader sees the case the moment a mother’s measurement raises it, and the officer sees the supply request it creates. Separate apps would need the same data exchange anyway.',
  shots: ['design'],
  render() { const R = [['ibu', 'Ibu (orang tua)', 'Ukur anak, cek gejala, rencana makan, paket gizi', 'measure'], ['kader', 'Kader posyandu', 'Daftar kunjungan menurut urgensi, catatan, daftarkan ibu hamil', 'kader'], ['dinkes', 'Petugas Dinkes', 'Peta wilayah, setujui paket, kinerja model', 'office'], ['dokter', 'Dokter', 'Tinjau kasus, konfirmasi atau turunkan risiko tinggi', 'doctor']];
    return nuri('Halo! Saya <b>Nuri</b>. Masuk sebagai siapa hari ini?') + '<div style="height:12px"></div>' + R.map(([k, t, d, go]) => `<button class="list it" type="button" data-a="role:${k}" style="display:block;width:100%;text-align:left;border:0;background:#fff;border-radius:16px;padding:14px;margin:0 0 8px;box-shadow:${st.role === k ? 'inset 0 0 0 2px #5b4cdb' : '0 1px 0 #ecebf3'}"><b style="font-size:16px">${t}</b><br><span class="mut">${d}</span>${st.role === k ? `<span style="display:block;margin-top:8px;color:#5b4cdb;font-weight:700" data-a="go:${go}">Mulai tur peran ini →</span>` : ''}</button>`).join(''); },
  act(a, v) { if (a === 'role') { st.role = v; tick('ro_pick'); R(); } }
},
/* 2 */ { id: 'signup', grp: 'Family', tab: 'none', at: 'Daftar', who: 'Mother',
  title: 'Sign up with consent first', lead: 'A mother signs up with her phone number and village. Nothing about her child is stored until she agrees, and each kind of sharing is its own switch, so she can say yes to care and no to research.',
  tasks: [['su_req', 'Turn on both consents the app requires'], ['su_done', 'Create the account with the optional switches left off']],
  hood: '<p>Four consent switches; health data are stored only after consent. Required: storing the child’s health data and sharing it with the Kader and Puskesmas of her area. Optional: reminders, and anonymous data for research.</p><p>Follows Law No. 27 of 2022 on personal data protection (Section 2.5). Which switches are required here mirrors the prototype’s design; it is not a legal opinion.</p>',
  ask: '<strong>What if a mother refuses the research switch?</strong>She still gets every feature. Only the anonymous research export leaves her out.',
  shots: ['signup'],
  render() { const s = st.su, C = [['Simpan data kesehatan anak saya', 'Wajib untuk memakai aplikasi'], ['Kader dan Puskesmas wilayah saya boleh melihat data ini', 'Wajib agar ada tindak lanjut'], ['Kirim pengingat posyandu lewat SMS/WhatsApp', 'Pilihan'], ['Data tanpa nama boleh dipakai untuk penelitian', 'Pilihan']];
    if (s.made) return `<div class="c" style="background:#e9f7ef"><b style="color:#1f8a57">✓ Akun dibuat</b><br>${esc(s.name)} · ${esc(s.vil)}</div>` + nuri('Selamat datang, Bunda! Langkah pertama: tambahkan anak dan ukur tinggi badannya.') + `<button class="ab ghost" type="button" data-a="reset">Ulangi pendaftaran</button>`;
    return `<div class="c"><label class="fld">Nama ibu<input id="su-name" data-k="su.name" value="${esc(s.name)}"></label><label class="fld">Nomor HP<input id="su-hp" inputmode="tel" value="0812 3456 7890"></label><label class="fld">Desa/kelurahan<select id="su-vil" data-k="su.vil">${['Oesapa', 'Baumata', 'Baa', 'Uitao (Pulau Semau)'].map(v => `<option ${v === s.vil ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="c"><h5>Persetujuan</h5>${C.map(([t, d], i) => `<div class="sw"><span>${t}<br><span class="mut">${d}</span></span>${tg(s.c[i], 'c:' + i, t)}</div>`).join('')}</div>
    <button class="ab" type="button" data-a="make" ${s.c[0] && s.c[1] ? '' : 'disabled'}>Daftar</button>${s.c[0] && s.c[1] ? '' : '<p class="mut" style="text-align:center">Nyalakan dua persetujuan wajib untuk lanjut.</p>'}`; },
  act(a, v) { const s = st.su; if (a === 'c') { s.c[+v] = !s.c[+v]; if (s.c[0] && s.c[1]) tick('su_req'); R(); } if (a === 'make') { s.made = true; if (!s.c[2] && !s.c[3]) tick('su_done'); R(); } if (a === 'reset') { s.made = false; R(); } }
},
/* 3 */ { id: 'measure', grp: 'Family', tab: 'ibu:0', at: 'Catat pengukuran', who: 'Mother',
  title: 'Guided measurement and the WHO engine', lead: 'Four guided steps: lying or standing, a picture guide, the numbers, then a check before saving. The engine turns the numbers into WHO z-scores. The mother sees plain words; health workers see the z-scores.',
  tasks: [['m_pos', 'Pick “Berdiri” for 19-month-old Adel and see the 0.7 cm correction'], ['m_guide', 'Tick all four checks in the picture guide'], ['m_stunt', 'Change the length until the card “Apakah anak saya stunting?” says “Stunting (pendek)” (try 75 cm)'], ['m_staff', 'Switch to the health-worker view to see HAZ, WAZ and WHZ']],
  hood: '<p><code>z = ((y/M)^L − 1) / (L·S)</code> with the WHO 2006 LMS tables, restricted beyond ±3 SD for weight indicators.</p><p>The first card answers “Is my child stunted?” from the height-for-age z-score: below −3 severe stunting, −3 to −2 stunting (the WHO and Kemenkes cut-offs), −2 to −1 at risk (the app’s own early warning, not an official category), otherwise not stunted. In the app it also says “at risk” when height gain is slowing or the model’s risk is high. Length is used under 24 months, height from 24; a child measured in the wrong position is corrected by 0.7 cm.</p><p>Head circumference is optional, shown only to health workers; below −2 SD it is flagged and linked to the development checklist. This tour records it but does not score it.</p>',
  ask: '<strong>How do you know the engine is right?</strong>Against 39,853 Jeneponto posyandu records it correlated at 0.988 with recorded HAZ and put 94.0% of children in the same category (mid-month age).',
  shots: ['measure', 'h4'],
  render() { const m = st.m, n = m.step;
    const bar = `<div class="steps">${[1, 2, 3, 4].map(i => `<i class="${i === n ? 'on' : i < n ? 'ok' : ''}">${i < n ? '✓' : i}</i>`).join('<b></b>')}</div>`;
    let body = '';
    if (n === 1) body = nuri('Bagaimana cara mengukur <b>Adel</b>? <span class="mut">Adel · 1 th 7 bln · perempuan</span>') + `<div style="height:10px"></div>` + seg([['lying', 'Berbaring (panjang)'], ['standing', 'Berdiri (tinggi)']], m.pos, 'pos') + `<p class="mut">${m.pos === 'lying' ? '✓ Disarankan untuk anak di bawah 2 tahun.' : 'Anak di bawah 2 tahun sebaiknya berbaring. Jika diukur berdiri, aplikasi menambah 0,7 cm agar setara panjang badan.'}</p><button class="ab" type="button" data-a="nx">Lanjut</button>`;
    if (n === 2) { const C = ['Lepas sepatu dan ikat rambut', 'Kepala menempel ke papan', 'Kaki lurus, telapak tegak', 'Dua orang: satu pegang kepala, satu kaki'];
      body = `<div class="c"><div class="row" style="justify-content:space-between"><h5 style="margin:0">Cara mengukur</h5><span style="flex:none">${listen(C.join('. '))}</span></div><svg viewBox="0 0 300 80" style="width:100%;background:#eef0ff;border-radius:14px;margin:8px 0"><rect x="40" y="52" width="220" height="10" rx="3" fill="#f6d98a"/><rect x="40" y="22" width="6" height="40" fill="#6c5ce7"/><rect x="250" y="22" width="6" height="40" fill="#6c5ce7"/><circle cx="62" cy="42" r="10" fill="#ffd9c2" stroke="#1f2340" stroke-width="2"/><path d="M72 44h70l40-10M142 44l100 2M182 34l60 4" stroke="#1f2340" stroke-width="5" stroke-linecap="round" fill="none"/></svg>${C.map((c, i) => `<button class="tile cm ${m.chk[i] ? 'on' : ''}" type="button" data-a="chk:${i}">${m.chk[i] ? '✅' : '⬜'} ${c}</button>`).join('')}<p class="mut">⚖️ Timbang dengan baju tipis, tanpa sepatu.</p></div><button class="ab" type="button" data-a="nx">Saya siap memasukkan angka</button><button class="ab ghost" type="button" data-a="bk">Kembali</button>`; }
    if (n === 3) body = `<div class="c"><label class="fld">⚖️ Berat badan (kg)<input id="m-w" type="number" step="0.1" data-k="m.w" value="${m.w}"></label><label class="fld">📏 ${m.pos === 'lying' ? 'Panjang' : 'Tinggi'} badan (cm)<input id="m-h" type="number" step="0.1" data-k="m.h" value="${m.h}"></label><label class="fld">💪 LiLA (cm, opsional)<input id="m-muac" type="number" step="0.1" data-k="m.muac" value="${m.muac}"></label><label class="fld">🧠 Lingkar kepala (cm, opsional)<input id="m-hc" type="number" step="0.1" data-k="m.hc" value="${m.hc}"><span class="mut" style="font-weight:500">Ukur di atas alis dan telinga, bagian terlebar. Hanya terlihat oleh petugas.</span></label></div>
      <div class="c"><h5>Diukur oleh</h5>${seg([['ibu', 'Ibu'], ['kader', 'Kader']], m.by, 'by')}<h5>Apakah kedua kaki bengkak?</h5><p class="mut" style="margin:0 0 8px">Tekan punggung kedua kaki 3 detik. Jika bekasnya tetap, berarti bengkak.</p>${seg([[0, 'Tidak'], [1, 'Ya, bengkak']], m.oed ? 1 : 0, 'oed')}</div><button class="ab" type="button" data-a="nx">Periksa angka</button><button class="ab ghost" type="button" data-a="bk">Kembali</button>`;
    if (n === 4) body = `<div id="m-res"></div><button class="ab ghost" type="button" data-a="bk">Ubah angka</button><button class="ab ghost" type="button" data-a="restart">Ukur lagi dari awal</button>`;
    return bar + body; },
  upd() { const m = st.m; if (m.step !== 4) return; const z = zscores('female', 19, +m.w, +m.h, m.pos);
    let lv = 'low', word = 'Pertumbuhan baik', say = 'Hebat, Bunda! Tinggi dan berat Adel sesuai umurnya.';
    if (m.oed) { lv = 'emergency'; word = 'Perlu pertolongan segera'; say = 'Kedua kaki bengkak bisa tanda gizi buruk. Bawa Adel ke Puskesmas hari ini.'; }
    else if (z.haz < -2 || z.whz < -2) { lv = 'high'; word = z.haz < -2 ? 'Pendek untuk umurnya' : 'Kurus untuk tingginya'; say = 'Adel perlu diperiksa. Kader akan berkunjung dalam 7 hari dan membantu rujukan ke Puskesmas.'; }
    else if (z.haz < -1) { lv = 'medium'; word = 'Perlu perhatian'; say = 'Tinggi Adel sedikit di bawah rata-rata. Tambah satu kelompok makanan dan ukur lagi bulan depan.'; }
    if (z.haz < -2) tick('m_stunt'); if (m.staff) tick('m_staff');
    $('m-res').innerHTML = `<div class="c" style="background:#e9f7ef"><b style="color:#1f8a57">✓ Pengukuran tersimpan</b><div style="font-size:24px;font-weight:800">📏 ${r1(+m.h)} cm · ⚖️ ${r1(+m.w)} kg</div><span class="mut">Diukur oleh ${m.by === 'ibu' ? 'Ibu' : 'Kader'}</span></div>
      ${stuntCard(z.haz, m.staff)}
      <div class="c">${nuri(`<b>${esc(word)}</b><br>${esc(say)}`)}<div style="margin-top:8px">${pill(lv, word)} ${listen(word + '. ' + say)}</div><p class="mut" style="margin:10px 0 0">Hasil ini bukan diagnosis medis.</p></div>
      <div class="c"><div class="sw"><span><b>Tampilan petugas</b><br><span class="mut">Ibu tidak melihat angka z</span></span>${tg(m.staff, 'staff', 'Tampilan petugas')}</div>${m.staff ? `<dl class="kv"><dt>TB/U (HAZ)</dt><dd>${r2(z.haz)}</dd><dt>BB/U (WAZ)</dt><dd>${r2(z.waz)}</dd><dt>BB/TB (WHZ)</dt><dd>${r2(z.whz)}</dd><dt>Panjang yang dipakai</dt><dd>${r1(z.hUsed)} cm${m.pos === 'standing' ? ' (+0,7)' : ''}</dd>${m.muac !== '' ? `<dt>LiLA</dt><dd>${r1(+m.muac)} cm${+m.muac < 12.5 ? ' · kurus' : ''}</dd>` : ''}${m.hc !== '' ? `<dt>Lingkar kepala</dt><dd>${r1(+m.hc)} cm</dd>` : ''}</dl>${m.hc !== '' ? '<p class="mut">Di aplikasi, z lingkar kepala di bawah −2 SD ditandai “kepala kecil untuk umurnya” dan ditautkan ke daftar perkembangan.</p>' : ''}` : ''}</div>`; },
  act(a, v) { const m = st.m;
    if (a === 'pos') { m.pos = v; if (v === 'standing') tick('m_pos'); R(); }
    if (a === 'chk') { m.chk[+v] = m.chk[+v] ? 0 : 1; if (m.chk.every(Boolean)) tick('m_guide'); R(); }
    if (a === 'nx') { m.step = Math.min(4, m.step + 1); R(); } if (a === 'bk') { m.step = Math.max(1, m.step - 1); R(); }
    if (a === 'restart') { Object.assign(m, { step: 1, chk: [0, 0, 0, 0] }); R(); }
    if (a === 'by') { m.by = v; R(); } if (a === 'oed') { m.oed = v === '1'; R(); } if (a === 'staff') { m.staff = !m.staff; R(); } }
},
/* 4 */ { id: 'growth', grp: 'Family', tab: 'ibu:0', at: 'Pertumbuhan Budi', who: 'Mother and Kader',
  title: 'Growth line and the 2T flag', lead: 'Every weighing is kept, so the app can see a growth line falling behind and a child who does not gain enough weight at two weighings in a row (2T), which the Buku KIA treats as a reason to refer.',
  tasks: [['g_2t', 'See the 2T flag on Budi’s last two weighings'], ['g_fix', 'Drag this month’s weight up until 2T clears'], ['g_line', 'Drag the length and watch the dot move against the WHO bands']],
  hood: '<p>T = weight gain below the minimum for the age (Kenaikan Berat Minimal, 200 g a month from 11 months). Two in a row is 2T, which Table 4.9 treats as high on its own.</p><p>The chart draws the WHO −3, −2, 0 and +2 SD height-for-age curves from the same LMS tables as the engine.</p>',
  ask: '<strong>Why does 2T alone make a child high?</strong>A growth plateau is a red flag before height falls below −2 SD. The clinical feedback in Section 5.3.5 said the same.',
  shots: ['growth', 'followup'],
  W: [10.1, 10.35, 10.6, 10.65, 10.7],
  H: [78.6, 79.2, 79.8, 80.3, 80.7],
  render() { const g = st.g; return `<div class="c"><div class="row" style="justify-content:space-between"><b>Budi · 2 th 2 bln · laki-laki</b><span id="g-pill" style="flex:none"></span></div><svg id="g-ch" style="width:100%;height:210px;display:block;margin-top:8px"></svg><p class="mut" style="margin:4px 0 0">Titik ungu: tinggi Budi. Garis tengah (0) = tinggi rata-rata anak seumurnya menurut WHO. Di bawah garis −2 = pendek (stunting), di bawah −3 = sangat pendek.</p></div>
    <div class="c"><h5>Penimbangan bulan ini (26 bln)</h5><label class="fld">Berat: <span id="g-wv"></span><input id="g-w" type="range" min="10.2" max="11.4" step="0.05" data-k="g.w" value="${g.w}"></label><label class="fld">Tinggi: <span id="g-hv"></span><input id="g-h" type="range" min="76" max="92" step="0.1" data-k="g.h" value="${g.h}"></label></div><div class="c" id="g-wt"></div>`; },
  upd() { const g = st.g, W = [...this.W, +g.w], H = [...this.H, +g.h], A = [21, 22, 23, 24, 25, 26];
    $('g-wv').textContent = r1(+g.w) + ' kg'; $('g-hv').textContent = r1(+g.h) + ' cm';
    const T_ = W.map((w, i) => i === 0 ? null : (w - W[i - 1]) < 0.2 - 1e-9);
    const two = T_[4] && T_[5], one = !two && T_[5];
    const haz = zscores('male', 26, +g.w, +g.h, 'standing').haz;
    if (two) tick('g_2t'); if (!two && done.g_2t) tick('g_fix');
    $('g-pill').innerHTML = two ? pill('high', 'Berat tidak naik 2 bulan') : one ? pill('medium', 'Berat tidak naik bulan ini') : pill(haz < -2 ? 'high' : haz < -1 ? 'medium' : 'low', haz < -2 ? 'Pendek untuk umurnya' : haz < -1 ? 'Perlu perhatian' : 'Tumbuh baik');
    $('g-wt').innerHTML = '<h5>Riwayat berat</h5>' + W.map((w, i) => `<div class="sw"><span>${A[i]} bln</span><span><b>${r1(w)} kg</b> ${i ? `<span class="mut">(${w - W[i - 1] >= 0 ? '+' : ''}${Math.round((w - W[i - 1]) * 1000)} g)</span> ${T_[i] ? '<span class="pill p-med">T</span>' : '<span class="pill p-low">N</span>'}` : ''}</span></div>`).join('') + `<p class="mut">N = naik cukup. T = tidak naik cukup (kurang dari 200 g sebulan). Dua T berturut-turut (2T) perlu diperiksa.</p>`;
    const s = $('g-ch'), w = s.clientWidth || 320, h = s.clientHeight || 210, L = 28, Rr = 8, Tp = 8, B = 22, x0 = 12, x1 = 36, y0 = 70, y1 = 100;
    const X = a => L + (a - x0) / (x1 - x0) * (w - L - Rr), Y = v => Tp + (1 - (v - y0) / (y1 - y0)) * (h - Tp - B);
    const curve = z => { let d = ''; for (let a = x0; a <= x1; a += 0.5) { const p = lms((a < 24 ? 'lfa_' : 'hfa_') + 'male', a); d += (d ? 'L' : 'M') + X(a).toFixed(1) + ' ' + Y(valAt(p[0], p[1], p[2], z)).toFixed(1); } return d; };
    let o = ''; for (let v = 70; v <= 100; v += 10) o += `<line x1="${L}" x2="${w - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebf3"/><text x="${L - 4}" y="${Y(v) + 4}" font-size="10" text-anchor="end" fill="#8a8da3">${v}</text>`;
    for (let a = 12; a <= 36; a += 6) o += `<text x="${X(a)}" y="${h - 6}" font-size="10" text-anchor="middle" fill="#8a8da3">${a} bln</text>`;
    o += `<path d="${curve(2)}" stroke="#9ad7b5" stroke-width="2" fill="none"/><path d="${curve(0)}" stroke="#2fa36b" stroke-width="2.5" fill="none"/><path d="${curve(-2)}" stroke="#f0a64b" stroke-width="2" fill="none"/><path d="${curve(-3)}" stroke="#e5484d" stroke-width="2" fill="none" stroke-dasharray="4 3"/>`;
    o += `<path d="${A.map((a, i) => (i ? 'L' : 'M') + X(a) + ' ' + Y(H[i])).join('')}" stroke="#5b4cdb" stroke-width="2" fill="none"/>` + A.map((a, i) => `<circle cx="${X(a)}" cy="${Y(H[i])}" r="${i === 5 ? 5 : 3.5}" fill="#5b4cdb" stroke="#fff" stroke-width="1.5"/>`).join('');
    o += `<text x="${X(36) - 2}" y="${Y(valAt(...lms('hfa_male', 36), -2)) + 13}" font-size="10" text-anchor="end" fill="#c46a10">−2 SD</text>`;
    s.innerHTML = o; },
  onk(k) { if (k === 'g.h') tick('g_line'); }
},
/* 5 */ { id: 'risk', grp: 'Family', tab: 'ibu:4', at: 'Data keluarga', who: 'Mother or Kader at registration',
  title: 'Risk model ifls5-lr-2, live', lead: 'Questions a Kader can ask at registration give a stunting risk before the child is ever measured. This is the real model shipped in the app: a logistic regression trained on 4,794 IFLS5 children, with no input from the child’s height.',
  tasks: [['r_empty', 'Load “Belum ada data” and see an unknown child lands at medium (P 0.34), never low'], ['r_high', 'Make a family profile reach high (P ≥ 0.42)'], ['r_low', 'Make a profile reach low (P < 0.28)'], ['r_why', 'Open “Lihat alasan” to see which answers pushed the risk up']],
  hood: '<p>Logistic regression with an age spline, 20 inputs, L2 penalty, survey weights, grouped five-fold cross-validation. Levels follow Kader capacity: high = top 30% of training children (P ≥ 0.4218), medium = top 60% (P ≥ 0.2837).</p><p>AUC 0.665 on a random split and 0.727 in NTB, a province left out of training, against 0.581 and 0.574 for a checklist of short mother or low birth weight. Missing answers take the training median, so an unknown child is reviewed, not reassured.</p>',
  ask: '<strong>Why not use height? It would be far more accurate.</strong>Height defines stunting, so a model that sees it just relearns the WHO formula. The point is to flag children before or without a measurement; when one exists, the WHO rules decide.',
  shots: ['family'],
  F: [['age_months', 'Umur anak (bulan)', 'n', 0, 59], ['sex_male', 'Jenis kelamin', 'b', 'Laki-laki', 'Perempuan'], ['birth_weight_g', 'Berat lahir (gram)', 'n', 1000, 5000], ['mother_height_cm', 'Tinggi ibu (cm)', 'n', 130, 185], ['father_height_cm', 'Tinggi ayah (cm)', 'n', 140, 195], ['mother_education', 'Pendidikan ibu', 'e'], ['maternal_age', 'Umur ibu saat melahirkan', 'n', 14, 50], ['birth_order', 'Anak ke-', 'n', 1, 12], ['n_under5', 'Jumlah balita di rumah', 'n', 1, 6], ['wealth_index', 'Barang rumah tangga (0–10)', 'n', 0, 10], ['antenatal_contacts', 'Periksa hamil (kali)', 'n', 0, 15], ['exclusive_bf_6m', 'ASI eksklusif 6 bulan', 'b'], ['diarrhoea_1m', 'Diare bulan lalu', 'b'], ['ari_1m', 'Batuk/ISPA bulan lalu', 'b'], ['immunisation_complete', 'Imunisasi lengkap', 'b'], ['mother_anaemia', 'Ibu anemia', 'b'], ['improved_water', 'Air minum layak', 'b'], ['improved_sanitation', 'Jamban layak', 'b'], ['urban', 'Tinggal di kota', 'b']],
  P: { kosong: {}, rendah: { sex_male: 0, birth_weight_g: 3500, mother_height_cm: 160, father_height_cm: 172, mother_education: 4, maternal_age: 28, birth_order: 1, n_under5: 1, wealth_index: 9, antenatal_contacts: 8, exclusive_bf_6m: 1, diarrhoea_1m: 0, ari_1m: 0, immunisation_complete: 1, mother_anaemia: 0, improved_water: 1, improved_sanitation: 1, urban: 1 }, tinggi: { sex_male: 1, birth_weight_g: 2300, mother_height_cm: 144, father_height_cm: 155, mother_education: 1, maternal_age: 17, birth_order: 4, n_under5: 3, wealth_index: 2, antenatal_contacts: 2, exclusive_bf_6m: 0, diarrhoea_1m: 1, ari_1m: 1, immunisation_complete: 0, mother_anaemia: 1, improved_water: 0, improved_sanitation: 0, urban: 0 } },
  render() { const r = st.r, EDU = ['Tidak sekolah', 'SD', 'SMP', 'SMA', 'Perguruan tinggi'];
    const fld = ([k, lab, t, a, b]) => { const v = r[k], id = 'rk-' + k;
      if (t === 'n') return `<label class="fld">${lab}<input id="${id}" type="number" min="${a}" max="${b}" data-k="r.${k}" value="${v ?? ''}" placeholder="Tidak tahu"></label>`;
      const opts = t === 'e' ? EDU.map((e, i) => [i, e]) : [[1, a || 'Ya'], [0, b || 'Tidak']];
      return `<label class="fld">${lab}<select id="${id}" data-k="r.${k}"><option value="" ${v == null ? 'selected' : ''}>Tidak tahu</option>${opts.map(([x, e]) => `<option value="${x}" ${v === x ? 'selected' : ''}>${e}</option>`).join('')}</select></label>`; };
    return `<div class="c" id="r-out"></div><div class="c"><h5>Isi cepat (contoh)</h5><button class="chip" type="button" data-a="pre:kosong">Belum ada data</button><button class="chip" type="button" data-a="pre:rendah">Keluarga risiko rendah</button><button class="chip" type="button" data-a="pre:tinggi">Keluarga risiko tinggi</button></div>
    <div class="c"><h5>Data keluarga</h5><p class="mut" style="margin:0 0 10px">Tinggi dan berat anak tidak dipakai di sini.</p>${this.F.map(fld).join('')}</div>`; },
  upd() { const r = st.r, out = risk(r), p = out.p_stunting, lv = out.level;
    if (lv === 'high') tick('r_high'); if (lv === 'low') tick('r_low');
    if (this.F.slice(2).every(([k]) => r[k] == null) && r.sex_male == null && Math.abs(p - 0.34) < 0.02) tick('r_empty');
    const pos = x => Math.min(100, x * 100 / 0.8);
    const why = this.F.filter(([k]) => k !== 'age_months' && r[k] != null).map(([k, lab]) => { const c = { ...r, [k]: null }; return [lab, p - risk(c).p_stunting]; }).sort((a, b) => b[1] - a[1]);
    $('r-out').innerHTML = `<div class="row" style="justify-content:space-between"><h5 style="margin:0">Risiko stunting</h5><span style="flex:none">${pill(lv, lv === 'high' ? 'Risiko tinggi' : lv === 'medium' ? 'Risiko sedang' : 'Risiko rendah')}</span></div>
      <div style="font-size:34px;font-weight:800;margin:6px 0 2px">P = ${p.toFixed(2)}</div>
      <div style="position:relative;height:14px;border-radius:8px;background:linear-gradient(90deg,#d9f1e4 0 ${pos(TH.med)}%,#ffe8cf ${pos(TH.med)}% ${pos(TH.hi)}%,#fbd6d7 ${pos(TH.hi)}%)"><i style="position:absolute;top:-4px;left:calc(${pos(p)}% - 3px);width:6px;height:22px;border-radius:3px;background:#1f2340"></i></div>
      <div class="mut" style="display:flex;justify-content:space-between;margin-top:4px"><span>0</span><span>sedang ≥ ${TH.med.toFixed(2)}</span><span>tinggi ≥ ${TH.hi.toFixed(2)}</span></div>
      <details id="r-why" style="margin-top:8px"><summary style="cursor:pointer;color:#5b4cdb;font-weight:700">Lihat alasan</summary>${why.length ? why.slice(0, 5).map(([l, d]) => `<div class="sw"><span>${esc(l)}</span><b style="color:${d > 0 ? '#c9343a' : '#1f8a57'}">${d > 0 ? '+' : ''}${d.toFixed(3)}</b></div>`).join('') : '<p class="mut">Belum ada jawaban. Model memakai nilai tengah data pelatihan.</p>'}<p class="mut">Perubahan P jika jawaban itu diganti “tidak tahu”.</p></details>
      <p class="mut" style="margin:8px 0 0">Model ${esc(out.modelVersion)} · bukan diagnosis</p>`;
    const d = $('r-why'); if (d) d.addEventListener('toggle', () => { if (d.open) tick('r_why'); }); },
  act(a, v) { if (a === 'pre') { const age = st.r.age_months; for (const [k] of this.F) st.r[k] = null; st.r.age_months = age; Object.assign(st.r, this.P[v]); R(); } }
},
/* 6 */ { id: 'triage', grp: 'Family', tab: 'kader:1', at: 'Triase', who: 'System, seen by Kader',
  title: 'Triage: measured rules can only raise the level', lead: 'The model scores every child. Then the rules from Table 4.9 look at what was measured and reported. They can raise the level and add a reason, but never lower what the model or a measurement says.',
  tasks: [['t_raise', 'Set the model to “rendah” with HAZ below −2 and see the rules raise it to high'], ['t_em', 'Report a danger sign and see it jump to emergency'], ['t_keep', 'Set the model to “tinggi” with normal measurements: it stays high'], ['t_nopkg', 'Make a medium child from the model alone: a Kader visit, but no food package']],
  hood: '<p>High: HAZ &lt; −2, WHZ &lt; −2 or MUAC &lt; 12.5 cm, oedema, 2T, a danger sign, or model P ≥ 0.4218. Medium: HAZ −2 to −1, 1T, or model P ≥ 0.2837. Danger signs and oedema mean go to the Puskesmas now.</p><p>A food package needs a growth problem the measurements show, or a high level, and an officer’s approval. In the first workflow run two cases did not follow this table; after the rules and expected paths were revised, all four synthetic cases passed.</p>',
  ask: '<strong>Doesn’t this create a lot of work for Kaders?</strong>The simulation says about 6.8 to 7.7 home visits per Kader a month. Seeing medium children at the next posyandu instead cuts that to 3.6 to 5.2.',
  shots: ['growth', 'nuri'],
  render() { const t = st.t; return `<div class="c" id="t-out"></div>
    <div class="c"><h5>Coba sendiri: ubah keadaan anak</h5><p class="hint" style="margin:0 0 12px">Ini contoh, bukan data anak Anda. Geser atau ketuk, lalu lihat hasil di atas berubah.</p>
    <h5>1. Tebakan AI dari data keluarga</h5><p class="hint">Sebelum anak diukur, AI menebak risiko stunting dari data keluarga, misalnya berat lahir, air bersih dan jamban.</p>${seg([['low', 'Rendah'], ['medium', 'Sedang'], ['high', 'Tinggi']], t.model, 'model')}
    <h5>2. Hasil ukur di Posyandu</h5>
    <label class="fld"><span>📏 Tinggi badan dibanding anak seumurnya</span><span id="t-hv"></span><input id="t-haz" type="range" min="-4" max="2" step="0.1" data-k="t.haz" value="${t.haz}" aria-label="Tinggi badan dibanding anak seumurnya"><span class="hint">Tengah (0) = sama dengan rata-rata. Makin ke kiri, makin pendek. Di bawah −2 = stunting.</span></label>
    <label class="fld"><span>⚖️ Berat badan dibanding tingginya</span><span id="t-wv"></span><input id="t-whz" type="range" min="-4" max="2" step="0.1" data-k="t.whz" value="${t.whz}" aria-label="Berat badan dibanding tingginya"><span class="hint">Apakah anak terlalu kurus untuk tingginya. Di bawah −2 = kurus.</span></label>
    <label class="fld"><span>💪 Lingkar lengan atas (LiLA)</span><span id="t-mv"></span><input id="t-muac" type="range" min="10" max="16" step="0.1" data-k="t.muac" value="${t.muac}" aria-label="Lingkar lengan atas"><span class="hint">Diukur Kader dengan pita di lengan atas. Di bawah 12,5 cm = kurus.</span></label>
    <h5>3. Apakah berat badan naik?</h5><p class="hint">Dari penimbangan tiap bulan. Anak 11 bulan ke atas perlu naik minimal 200 g sebulan.</p>${seg([['none', 'Naik'], ['1T', '1 bln tidak'], ['2T', '2 bln tidak']], t.tt, 'tt')}
    <h5>4. Keluhan saat ini</h5>
    <div class="sw"><span>🚨 Tanda bahaya<br><span class="hint">kejang, tidak bisa minum atau menyusu, sesak napas, sangat lemas</span></span>${tg(t.dang, 'dang')}</div><div class="sw"><span>🦶 Kedua kaki bengkak<br><span class="hint">bisa tanda gizi buruk berat</span></span>${tg(t.oed, 'oed')}</div><div class="sw"><span>💧 Diare (mencret)</span>${tg(t.diar, 'diar')}</div>
    <button class="ab ghost" type="button" data-a="normal">Kembalikan ke anak sehat</button></div>`; },
  upd() { const t = st.t, o = triageOf(t);
    const sk = z => (z > 0 ? '+' : '') + z.toFixed(1).replace('.', ',').replace('-', '−');
    const zw = (z, bad, mid) => z < -3 ? pill('high', bad + ' sekali') : z < -2 ? pill('high', bad) : z < -1 && mid ? pill('medium', mid) : pill('low', 'Normal');
    $('t-hv').innerHTML = zw(+t.haz, 'Pendek (stunting)', 'Hampir pendek').replace('Pendek (stunting) sekali', 'Sangat pendek') + ` <span class="mut">skor ${sk(+t.haz)}</span>`;
    $('t-wv').innerHTML = zw(+t.whz, 'Kurus', '').replace('Kurus sekali', 'Sangat kurus') + ` <span class="mut">skor ${sk(+t.whz)}</span>`;
    $('t-mv').innerHTML = (+t.muac < 11.5 ? pill('high', 'Sangat kurus') : +t.muac < 12.5 ? pill('high', 'Kurus') : pill('low', 'Normal')) + ` <span class="mut">${r1(+t.muac).replace('.', ',')} cm</span>`;
    if (t.model === 'low' && o.fin === 'high' && t.haz < -2) tick('t_raise'); if (o.fin === 'emergency') tick('t_em');
    if (t.model === 'high' && o.meas === 'low') tick('t_keep'); if (o.pkgBlocked && t.model === 'medium' && o.meas === 'low') tick('t_nopkg');
    $('t-out').innerHTML = `<div class="row" style="justify-content:space-between"><h5 style="margin:0">Tingkat risiko anak</h5><span style="flex:none">${pill(o.fin, { emergency: 'Darurat', high: 'Tinggi', medium: 'Sedang', low: 'Rendah' }[o.fin])}</span></div>
      <p class="mut" style="margin:6px 0">Tebakan AI: <b>${{ low: 'rendah', medium: 'sedang', high: 'tinggi' }[t.model]}</b> · Hasil ukur dan keluhan: <b>${{ low: 'normal', medium: 'perlu dipantau', high: 'bermasalah', emergency: 'darurat' }[o.meas]}</b></p>
      ${o.raised ? `<p style="margin:0 0 6px;color:#c46a10;font-weight:700;font-size:14px">↑ Dinaikkan karena ${esc(o.why.join('; '))}</p>` : o.why.length ? `<p class="mut" style="margin:0 0 6px">Karena ${esc(o.why.join('; '))}</p>` : ''}
      <p class="hint" style="margin:0 0 4px">Hasil ukur bisa menaikkan tingkat risiko, tetapi tidak pernah menurunkan tebakan AI.</p>
      <h5 style="margin-top:10px">Yang dilakukan</h5><ol style="margin:0;padding-left:18px;font-size:14px">${o.acts.map(a => `<li>${esc(a)}</li>`).join('')}</ol>
      <h5 style="margin-top:10px">Paket bantuan gizi</h5>${o.sup.length ? o.sup.map(([s, d]) => `<div class="sw"><span>${esc(s)}</span>${d ? '<span class="pill p-high">resep dokter</span>' : '<span class="pill p-unk">izin petugas</span>'}</div>`).join('') : `<p class="mut" style="margin:0">${o.pkgBlocked ? 'Belum perlu paket: risiko sedang hanya dari tebakan AI, dan anak tumbuh normal.' : 'Belum perlu paket.'}</p>`}
      <p class="mut" style="margin:8px 0 0">Yang diberi tahu: ${esc(o.who === 'Tidak ada' ? 'belum ada, cukup Posyandu rutin' : o.who)}</p>`; },
  act(a, v) { const t = st.t; if (a === 'model') t.model = v; if (a === 'tt') t.tt = v; if (a === 'dang') t.dang = !t.dang; if (a === 'oed') t.oed = !t.oed; if (a === 'diar') t.diar = !t.diar; if (a === 'normal') Object.assign(t, { haz: 0, whz: 0, muac: 14, tt: 'none', dang: false, oed: false }); R(); }
},
/* 7 */ { id: 'symptom', grp: 'Family', tab: 'ibu:0', at: 'Cek gejala', who: 'Mother',
  title: 'Symptom check: danger signs first', lead: 'Danger signs sit at the top in red. One tap gives an urgent warning with the nearest Puskesmas, 119 and the Kader. Common symptoms give preliminary guidance, labelled as not a diagnosis. The list changes with the child’s age.',
  tasks: [['s_tile', 'Tap a danger sign to see the urgent warning'], ['s_infant', 'Switch to the 6-week-old and find “Demam pada bayi di bawah 3 bulan”'], ['s_text', 'Type “bayi saya umur 6 minggu badannya panas” (or “napas cepat”) and press Periksa'], ['s_guide', 'Pick a common symptom and open the preliminary guidance']],
  hood: '<p>WHO IMCI general danger signs, plus six added in December 2026 after the clinical feedback (Section 5.3.5): lower chest indrawing, grunting or harsh breathing, bluish or very pale skin, dehydration, inconsolable crying and fever under 3 months (only shown under 91 days). Under 60 days the young-infant signs apply too.</p><p>The free-text check reads Indonesian and English and ignores negations (“tidak sesak”) and look-alikes (“baju biru”). In the app an AI reading is merged with keyword rules by union, so an AI miss can never hide a danger sign. This tour uses the keyword part only.</p>',
  ask: '<strong>What if the app misses a danger sign?</strong>Danger tiles are always visible and need no typing, and rules and AI are combined so either one can raise the alarm. It is guidance, not diagnosis: the call buttons come first.',
  shots: ['symptom', 'h3', 'h1'],
  render() { const s = st.s, d = AGE_D[s.age], list = [...DS_BASE, ...DS_NEW.map(x => [...x, 1]), ...(d < 91 ? [[...DS_FEVER, 1]] : []), ...(d < 60 ? DS_YOUNG : [])];
    return `<div class="c">${seg([['w6', '6 minggu'], ['m2', '2 bulan'], ['b18', '18 bulan']], s.age, 'age')}<span class="mut">Umur dari catatan anak.</span></div>
    <div class="danger"><h5>⚠️ Tanda bahaya: ke Puskesmas sekarang</h5>${list.map(([k, t, nw]) => `<button class="tile" type="button" data-a="ds:${k}">${esc(t)}${nw ? ' <span class="pill p-unk" style="font-size:10px">baru Des 2026</span>' : ''}</button>`).join('')}</div>
    <div class="c"><h5>Gejala lain</h5>${SYM.map(([k, t]) => `<button class="tile cm ${s.sel.includes(k) ? 'on' : ''}" type="button" data-a="sy:${k}">${esc(t)}</button>`).join('')}<button class="ab" type="button" data-a="res" ${s.sel.length ? '' : 'disabled'}>Lihat panduan awal</button><div id="s-res"></div></div>
    <div class="c"><h5>Ceritakan dengan kata-kata Bunda</h5><label class="fld"><span class="mut" style="font-weight:500">Bahasa Indonesia atau English</span><textarea id="s-txt" rows="3" data-k="s.txt">${esc(s.txt)}</textarea></label><button class="ab" type="button" data-a="txt">Periksa</button><div id="s-tres"></div></div>
    ${s.open ? `<div class="alert"><div class="sheet"><div style="font-size:13px;font-weight:800;color:#c9343a">TANDA BAHAYA</div><h4 style="margin:4px 0 6px;font-size:20px">${esc(NAME[s.open])}</h4><p style="margin:0 0 10px">Bawa anak ke Puskesmas atau rumah sakit sekarang. Tetap beri ASI atau minum sedikit-sedikit di jalan.</p><button class="ab red" type="button" data-a="call:pkm">📍 Ke Puskesmas sekarang · Puskesmas Oesapa 2,1 km</button><div class="row"><button class="ab ghost" type="button" data-a="call:tel">Telepon Puskesmas</button><button class="ab ghost" type="button" data-a="call:119">Telepon 119</button></div><button class="ab ghost" type="button" data-a="call:kader">Hubungi Kader Martha</button><button class="ab ghost" type="button" data-a="close">Tutup</button></div></div>` : ''}`; },
  upd() { const s = st.s;
    if (s.res) { const g = []; const inf = AGE_D[s.age] < 91;
      if (s.sel.includes('fever') && inf) g.push(['Demam pada bayi di bawah 3 bulan adalah tanda bahaya. Bawa ke Puskesmas sekarang.', 1]);
      else if (s.sel.includes('fever')) g.push(['Beri minum lebih sering dan kompres hangat. Ke Puskesmas jika demam lebih dari 2 hari.']);
      if (s.sel.includes('diarrhea')) g.push(['Beri oralit setiap kali BAB cair dan zinc 1x sehari selama 10 hari. Tetap beri ASI dan makan.']);
      if (s.sel.includes('cough')) g.push(['Perhatikan napas. Jika napas cepat atau ada tarikan dada, itu tanda bahaya.']);
      if (s.sel.includes('appetite')) g.push(['Beri makan sedikit tapi sering. Kader bisa membantu mencari makanan yang disukai.']);
      if (s.sel.includes('rash')) g.push(['Jaga kulit tetap bersih dan kering. Periksakan jika disertai demam.']);
      $('s-res').innerHTML = `<div style="margin-top:12px;border-radius:14px;background:#f4f2ff;padding:12px"><b>Panduan awal</b><p class="mut" style="margin:2px 0 8px">Berdasarkan tanda yang Bunda laporkan. Ini bukan diagnosis.</p>${g.map(([t, red]) => `<p style="margin:0 0 6px;${red ? 'color:#c9343a;font-weight:700' : ''}">${esc(t)}</p>`).join('')}<p class="mut" style="margin:0">Kenapa? Saran sesuai buku KIA untuk gejala yang dipilih.</p></div>`; }
    if (s.txtRes) { const r = s.txtRes;
      $('s-tres').innerHTML = `<div style="margin-top:12px">${nuri(r.danger.length ? `<b style="color:#c9343a">Ini tanda bahaya: ${esc(NAME[r.danger[0]])}.</b><br>Bawa anak ke Puskesmas sekarang.` : r.other.length ? `Saya menangkap: ${esc(r.other.map(k => NAME[k]).join(', '))}. Tidak ada tanda bahaya. Lihat panduan awal di atas.` : 'Saya belum menemukan gejala yang saya kenal. Coba pilih dari daftar.')}</div>${r.danger.length ? `<button class="ab red" type="button" data-a="ds:${r.danger[0]}">Buka peringatan</button>` : ''}`; } },
  act(a, v) { const s = st.s;
    if (a === 'age') { s.age = v; if (v === 'w6') tick('s_infant'); s.txtRes = null; R(); }
    if (a === 'ds') { s.open = v; tick('s_tile'); if (v === 'infant_fever') tick('s_infant'); R(); }
    if (a === 'close') { s.open = null; R(); } if (a === 'call') toast(v === 'pkm' ? 'Demo: membuka arah ke Puskesmas Oesapa.' : 'Demo: tidak ada panggilan sungguhan di tur ini.');
    if (a === 'sy') { s.sel = s.sel.includes(v) ? s.sel.filter(x => x !== v) : [...s.sel, v]; s.res = false; R(); }
    if (a === 'res') { s.res = true; tick('s_guide'); R(); }
    if (a === 'txt') { const t = s.txt; const m = t.match(/(\d+)\s*(minggu|bulan|week|month)/i); let ad = AGE_D[s.age]; if (m) ad = /minggu|week/i.test(m[2]) ? +m[1] * 7 : +m[1] * 30; s.txtRes = parseText(t, ad); if (s.txtRes.danger.length) tick('s_text'); R(); } }
},
/* 8 */ { id: 'nuri', grp: 'Family', tab: 'ibu:1', at: 'Nuri', who: 'Mother',
  title: 'Next steps and Nuri, the helper', lead: 'Recommendations are ordered by urgency, each with a reason and a Dengar (listen) button for mothers who prefer to listen. Nuri answers everyday feeding questions and recognises danger signs in what a mother types.',
  tasks: [['n_listen', 'Tap a “Dengar” button to hear it read aloud'], ['n_ask', 'Ask Nuri one of the suggested questions'], ['n_danger', 'Type “anak saya kejang” to Nuri']],
  hood: '<p>In the app Nuri uses a language model with the child’s record and the triage result as context; danger-sign rules run first. In this tour Nuri’s answers are fixed examples written from WHO complementary-feeding guidance.</p><p>Read-aloud uses the phone’s Indonesian voice, so it works offline.</p>',
  ask: '<strong>What stops the chatbot giving wrong medical advice?</strong>It is scoped to feeding and growth, danger signs are caught by rules before it answers, and every answer points to the Kader or Puskesmas for anything clinical.',
  shots: ['nuri'],
  QA: [['Anak saya susah makan', 'Tenang, Bunda, ini sering terjadi pada anak seumur Budi. Coba beri makan sedikit tapi sering, 3–4 kali sehari ditambah 1–2 camilan. Tawarkan makanan baru berkali-kali, makan bersama keluarga, dan jangan dipaksa. Tambah satu kelompok makanan, misalnya telur atau ikan.'], ['Kapan mulai MPASI?', 'Mulai makanan pendamping ASI saat bayi berumur 6 bulan, sambil tetap menyusui. Mulai dari bubur kental, lalu tambah tekstur sesuai umur.'], ['Bolehkah daun kelor untuk bayi?', 'Boleh dari 6 bulan, dimasak dan dicampur ke bubur dalam porsi kecil. Kelor kaya kalsium dan zat besi, jadi tetap beri makanan lain dari kelompok berbeda.'], ['Berapa kali makan untuk umur 1 tahun?', 'Umur 12–23 bulan: 3–4 kali makan utama dan 1–2 kali camilan sehat setiap hari, ditambah ASI.']],
  render() { const recs = [['🏥', 'Bawa ke dokter/Puskesmas dalam 2 hari', 'Tinggi Budi di bawah −2 SD dan berat tidak naik dua kali (2T).', '#fde8e8'], ['📏', 'Ukur ulang dalam 2 minggu', 'Untuk memastikan arah garis pertumbuhan.', '#fff1e2'], ['🥚', 'Tambah 1 kelompok makanan: telur', 'Minggu ini baru 3 dari 8 kelompok makanan.', '#efecff'], ['💧', 'Oralit dan zinc untuk diare', 'Diare 2 hari yang lalu. Zinc 1x sehari selama 10 hari.', '#e5f6ed']];
    return `<div class="c"><h5>Langkah berikutnya untuk Budi</h5>${recs.map(([i, t, w, bg], n) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid #f0eef6"><span style="flex:none;width:34px;height:34px;border-radius:10px;background:${bg};display:grid;place-items:center">${i}</span><div><b style="font-size:14px">${n + 1}. ${t}</b><div class="mut">${w}</div>${listen(t + '. ' + w)}</div></div>`).join('')}</div>
    <div class="c"><h5>Tanya Nuri</h5>${nuri('Halo Bunda, ada yang ingin ditanyakan tentang makan atau tumbuh kembang Budi?')}${st.n.chat.map(([w, t]) => w === 'me' ? `<div class="me">${esc(t)}</div>` : `<div style="margin:8px 0">${nuri(t)}</div>`).join('')}${st.n.typing ? `<div style="margin:8px 0" id="n-typing">${nuri('<span class="typ" aria-label="Nuri sedang mengetik"><i></i><i></i><i></i></span>')}</div>` : ''}
    <div style="margin-top:10px">${this.QA.map(([q], i) => `<button class="chip" type="button" data-a="q:${i}">${esc(q)}</button>`).join('')}</div>
    <div class="row" style="margin-top:6px"><input id="n-in" style="border:1.5px solid #e1def0;border-radius:12px;padding:10px;font-size:16px" placeholder="Tulis pertanyaan" data-k="n.draft" value=""><button class="ab" style="flex:none;width:auto;margin:0" type="button" data-a="send">Kirim</button></div></div>`; },
  act(a, v) { const n = st.n;
    const reply = (me, html) => { n.chat.push(['me', me]); n.typing = true; n.draft = ''; R(); $('app').scrollTop = 99999; clearTimeout(this.tm);
      this.tm = setTimeout(() => { n.typing = false; n.chat.push(['nuri', html]); if (STOPS[cur].id === 'nuri') { R(); $('app').scrollTop = 99999; } }, 1100); };
    if (a === 'q') { const [q, ans] = this.QA[+v]; tick('n_ask'); reply(q, esc(ans)); }
    if (a === 'send') { const t = (n.draft || '').trim(); if (!t) return; const r = parseText(t, 548), lo = t.toLowerCase();
      const qi = this.QA.findIndex(([q]) => lo.includes(q.toLowerCase().replace(/[?]/g, '')) || q.toLowerCase().replace(/[?]/g, '').includes(lo.replace(/[?]/g, '')));
      const KEY = [[/susah makan|tidak mau makan|gak mau makan|malas makan/, 0], [/mpasi/, 1], [/kelor/, 2], [/berapa kali makan/, 3]];
      const ki = qi >= 0 ? qi : (KEY.find(([re]) => re.test(lo)) || [0, -1])[1];
      if (r.danger.length) tick('n_danger'); else if (ki >= 0) tick('n_ask');
      reply(t, r.danger.length ? `<b style="color:#c9343a">${esc(NAME[r.danger[0]])} adalah tanda bahaya.</b> Bawa anak ke Puskesmas sekarang. Telepon 119 jika perlu, atau hubungi Kader Martha.` : ki >= 0 ? esc(this.QA[ki][1]) : 'Terima kasih, Bunda. Di tur ini saya hanya punya jawaban contoh; coba salah satu pertanyaan di atas. Untuk hal medis, tanyakan Kader atau Puskesmas.'); } }
},
/* 9 */ { id: 'meals', grp: 'Family', tab: 'ibu:0', at: 'Catatan makan', who: 'Mother',
  title: 'Meal log by food group', lead: 'A mother logs what her child ate in eight food groups built around NTT foods such as jagung bose and daun kelor. The app counts groups toward the WHO minimum dietary diversity of five out of eight for children aged 6 to 23 months.',
  tasks: [['f_add', 'Log a food from a new group'], ['f_mdd', 'Reach 5 of 8 food groups for today'], ['f_tip', 'Read the suggestion for the next group to add']],
  hood: '<p>WHO minimum dietary diversity: at least five of eight groups (breast milk, grains and tubers, pulses and nuts, dairy, flesh foods, eggs, vitamin-A rich fruit and vegetables, other fruit and vegetables).</p><p>Nutrient values come from TKPI 2017 and USDA. Six key foods (moringa, tempe, tofu, spinach, carrot, pumpkin) were updated to TKPI 2017 in December 2026; portion sizes by age are still a recommendation.</p>',
  ask: '<strong>Why count groups and not calories?</strong>Mothers cannot weigh food at home, and dietary diversity is the WHO indicator health workers already use.',
  shots: ['meals', 'design'],
  render() { const f = st.f, G = Object.keys(FG), have = new Set(f.log.map(k => FOODS[k].g)), miss = G.filter(g => !have.has(g));
    return `<div class="c"><div class="row" style="justify-content:space-between"><h5 style="margin:0">Hari ini · Adel (14 bln)</h5><b style="flex:none;color:${have.size >= 5 ? '#1f8a57' : '#c46a10'}">${have.size} / 8 kelompok</b></div>
      <div style="display:flex;gap:4px;margin:10px 0">${G.map(g => `<i style="flex:1;height:10px;border-radius:6px;background:${have.has(g) ? '#5b4cdb' : '#e7e4f3'}" title="${esc(FG[g])}"></i>`).join('')}</div>
      <p class="mut" style="margin:0">${have.size >= 5 ? '✓ Keragaman makan minimal tercapai.' : 'Target: minimal 5 dari 8 kelompok.'}</p>
      <div style="margin-top:8px">${f.log.map(k => `<span class="chip on" style="display:inline-block">${esc(FOODS[k].n)}</span>`).join('')}</div>
      ${miss.length ? `<div style="background:#f4f2ff;border-radius:12px;padding:10px;margin-top:6px" id="f-tip">${nuri('Tambah 1 kelompok makanan: <b>' + esc(FG[miss.includes('eggs') ? 'eggs' : miss[0]]) + '</b>. Contoh murah: ' + esc(DATA.foods.filter(x => x.g === (miss.includes('eggs') ? 'eggs' : miss[0])).slice(0, 2).map(x => x.n).join(', ')))}</div>` : ''}
      <button class="ab ghost" type="button" data-a="clear">Kosongkan</button></div>
      ${G.map(g => `<div class="c"><h5>${esc(FG[g])}</h5>${DATA.foods.filter(x => x.g === g && !['mie', 'biskuit', 'pmt_biskuit', 'roti', 'daging_babi'].includes(x.k)).slice(0, 5).map(x => `<button class="chip ${f.log.includes(x.k) ? 'on' : ''}" type="button" data-a="food:${x.k}">${esc(x.n)}</button>`).join('')}</div>`).join('')}`; },
  act(a, v) { const f = st.f; if (a === 'food') { const before = new Set(f.log.map(k => FOODS[k].g)).size; f.log = f.log.includes(v) ? f.log.filter(x => x !== v) : [...f.log, v]; const after = new Set(f.log.map(k => FOODS[k].g)).size; if (after > before) tick('f_add'); if (after >= 5) tick('f_mdd'); R(); }
    if (a === 'clear') { f.log = []; R(); } },
  upd() { const t = $('f-tip'); if (t) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { tick('f_tip'); io.disconnect(); } }, { root: $('app') }); io.observe(t); } }
},
/* 10 */ { id: 'scan', grp: 'Family', tab: 'ibu:2', at: 'NutriScan', who: 'Mother',
  title: 'NutriScan: from a photo of the kitchen to the best dish', lead: 'A mother takes a photo of the food she has at home. Nuri lists the foods it sees, she checks them, and the app picks the most nutritious easy dish for her child’s age, with what little she still needs to buy, its price, and the recipe with a picture of the dish. She can also skip the photo and pick the foods herself.',
  tasks: [['sc_photo', 'Tap “Ambil foto” and check the foods Nuri saw'], ['sc_best', 'Find the best dish and see what still needs buying, with prices'], ['sc_open', 'Open the recipe: dish picture, credit, ingredients and steps'], ['sc_log', 'Log the cooked dish as Budi’s meal'], ['sc_age', 'Change the age to 6 months and see the dishes change']],
  hood: '<p>The ranking is the app’s own (backend/app/ai/kitchen.py), ported line for line and checked against it on 300 random kitchens: foods already at home count most, then nutrition for the child’s age, then a low extra cost and a short cooking time. Prices are estimates for NTT markets and kiosks.</p><p>In the real app the photo is read by an AI model, which needs a paid key. In this tour the photo is simulated: Nuri “sees” egg, spinach, rice and carrot. The pilot survey found two real photos that were misread, which is why the mother always checks the list before searching.</p>',
  ask: '<strong>Are the prices real?</strong>No. They are estimates of one child portion at village markets, rounded to Rp 500; the thesis recommends checking them in local markets before field use.',
  shots: ['scan', 'nutriscan_recipes'],
  PHOTO: ['telur', 'bayam', 'nasi', 'wortel'], EMO: { telur: '🥚', bayam: '🥬', nasi: '🍚', wortel: '🥕' },
  res() { const s = st.sc; return kitchenResult(s.have, s.age); },
  render() {
    const s = st.sc, KF = DATA.kitchen.kf, nm = k => KF[k] ? KF[k].n.split(' / ')[0] : k;
    const head = (n, t) => `<div class="mut" style="font-weight:800;color:#5b4cdb;margin:0 0 6px">Langkah ${n} dari 3 · ${esc(t)}</div>`;
    const ageSeg = `<h5>Umur anak</h5>${seg([[6, '6 bln'], [9, '9 bln'], [12, '1 th'], [24, '2 th']], s.age, 'age')}`;
    if (s.ph === 'start') return `${nuri('Foto bahan makanan di dapur, Nuri bantu pilih menu paling bergizi untuk Budi.')}
      <button class="scanbig" type="button" data-a="cam"><span>📷</span><b>Ambil foto</b><i>untuk Budi</i></button>
      <button class="ab ghost" type="button" data-a="cam">🖼️ Pilih dari galeri</button>
      <button class="ab ghost" type="button" data-a="pick" style="box-shadow:none">Tanpa foto, pilih bahan sendiri ›</button>
      <div class="c" style="margin-top:12px">${ageSeg}<p class="mut" style="margin:0">Cara kerjanya: 1 foto bahan · 2 cek bahan · 3 masak menu terbaik.</p></div>`;
    if (s.ph === 'scan') return `<div class="kit">${this.PHOTO.map(k => `<span>${this.EMO[k]}</span>`).join('')}<div class="scanline"></div></div>${nuri('<b>Nuri sedang melihat…</b>')}`;
    if (s.ph === 'check') return `${head(1, 'Cek bahan')}${s.photo ? `<div class="kit sm">${this.PHOTO.map(k => `<span>${this.EMO[k]}</span>`).join('')}</div>${nuri(`Nuri melihat <b>${this.PHOTO.length} bahan</b>. Cek dulu ya: ketuk untuk menambah atau menghapus.`)}` : nuri('Pilih bahan yang ada di dapur.')}
      <div class="c">${ageSeg}<h5>Bahan di rumah</h5>${SCAN_FOODS.map(k => `<button class="chip ${s.have.includes(k) ? 'on' : ''}" type="button" data-a="have:${k}">${esc(nm(k))}</button>`).join('')}
      <button class="ab" type="button" data-a="find" ${s.have.length ? '' : 'disabled'}>✨ Cari menu terbaik untuk Budi</button></div>
      <p class="mut">Di tur ini foto disimulasikan. Di aplikasi, AI membaca foto; ibu selalu bisa mengubah daftarnya.</p>`;
    const o = this.res();
    if (s.ph === 'results') {
      if (!o.best) return `${head(2, 'Menu terbaik')}<div class="c">${ageSeg}</div>${nuri(esc(o.ageNote))}<button class="ab ghost" type="button" data-a="back">‹ Ganti bahan</button>`;
      const b = o.best, r = b.r;
      return `${head(2, 'Menu terbaik untuk Budi')}<div class="c">${ageSeg}</div>
      <div class="c" id="sc-best" style="padding:0;overflow:hidden">${dishImg(r, 170, 0)}<div style="padding:12px 14px 14px">
        <span class="pill p-low">Paling cocok</span><h4 style="margin:6px 0 2px;font-size:19px">${esc(r.n)}</h4>
        <div class="mut">⏱ ${r.m} menit · ${esc(r.cl)}</div>
        ${b.benefits.length ? `<b style="font-size:13px;display:block;margin-top:10px">Kenapa bagus</b><ul class="ul">${b.benefits.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${b.highlights.length ? `<div style="margin-top:6px">${b.highlights.map(x => `<span class="hl">${esc(x)}</span>`).join('')}</div>` : ''}
        ${b.have.length ? `<div style="margin-top:10px;font-size:14px"><b>Sudah ada:</b> ${b.have.map(x => '✓ ' + esc(x.name.split(' / ')[0])).join(' · ')}</div>` : ''}
        <div id="sc-buy" style="margin-top:8px">${b.need.length ? `<b style="font-size:14px">Perlu beli</b>${b.need.map(x => `<div class="sw"><span>${esc(x.name.split(' / ')[0])}<br><span class="mut">${esc(x.where)}</span></span><b>${x.price ? 'Rp ' + x.price.toLocaleString('id-ID') : 'gratis'}</b></div>`).join('')}<div class="sw"><b>Belanja tambahan</b><b style="color:#5b4cdb">Rp ${b.needCost.toLocaleString('id-ID')}</b></div>` : '<div class="pill p-low">Semua bahan sudah ada 🎉</div>'}</div>
        <button class="ab" type="button" data-a="open:${r.k}">Lihat resep</button></div></div>
      ${o.others.length ? `<div class="c"><h5>Pilihan lain</h5>${o.others.map(c => `<button class="dish" type="button" data-a="open:${c.r.k}">${dishImg(c.r, 58, 58)}<span><b>${esc(c.r.n)}</b><br><span class="mut">${c.r.m} menit · ${c.need.length ? 'beli ' + c.need.length + ' bahan · Rp ' + c.needCost.toLocaleString('id-ID') : 'semua bahan ada'}</span></span><span style="color:#5b4cdb">›</span></button>`).join('')}</div>` : ''}
      ${o.swaps.length ? nuri('<b>Tips hemat:</b> ' + o.swaps.map(x => esc(x.text)).join(' ')) : ''}
      <p class="mut">${esc(o.priceNote)}</p><button class="ab ghost" type="button" data-a="back">‹ Ganti bahan</button>`;
    }
    const r = REC.find(x => x.k === s.open);
    if (s.ph === 'cook' && r) return `${head(3, 'Masak')}<div class="c" style="padding:0;overflow:hidden">${dishImg(r, 190, 0)}<div style="padding:4px 14px 14px">${credit(r)}
      <h4 style="margin:8px 0 2px;font-size:19px">${esc(r.n)}</h4><div class="mut">⏱ ${r.m} menit · mulai ${r.a} bulan · ${esc(r.cl)}</div>
      <b style="font-size:13px;display:block;margin-top:10px">Bahan</b><ul class="ul">${r.ing.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
      <b style="font-size:13px">Cara</b><ol class="ul">${r.st.map(i => `<li>${esc(i)}</li>`).join('')}</ol>${listen(r.n + '. ' + r.st.join(' '))}
      <button class="ab mint" type="button" data-a="log">✓ Sudah dimasak, catat makan</button></div></div>
      <button class="ab ghost" type="button" data-a="toRes">‹ Kembali ke menu</button>`;
    if (s.ph === 'done' && r) return `<div class="c" style="text-align:center;padding:24px 16px"><div style="font-size:54px">🎉</div><h4 style="margin:6px 0;font-size:24px">Hebat!</h4>
      <p style="margin:0 0 6px">Makan Budi tercatat: <b>${esc(r.n)}</b>.</p><p class="mut" style="margin:0">Kelompok makanannya ikut dihitung ke target 5 dari 8 kelompok sehari di Catatan makan.</p></div>
      <button class="ab" type="button" data-a="again">📸 Scan lagi</button>`;
    return '';
  },
  act(a, v) {
    const s = st.sc;
    if (a === 'cam') { s.ph = 'scan'; s.photo = true; R(); clearTimeout(this.tm); this.tm = setTimeout(() => { if (STOPS[cur].id !== 'scan' || s.ph !== 'scan') return; s.have = [...this.PHOTO]; s.ph = 'check'; tick('sc_photo'); R(); }, 1300); }
    if (a === 'pick') { s.ph = 'check'; s.photo = false; R(); }
    if (a === 'have') { s.have = s.have.includes(v) ? s.have.filter(x => x !== v) : [...s.have, v]; R(); }
    if (a === 'age') { s.age = +v; if (+v === 6) tick('sc_age'); R(); }
    if (a === 'find') { s.ph = 'results'; tick('sc_best'); R(); $('app').scrollTop = 0; }
    if (a === 'open') { s.open = v; s.ph = 'cook'; tick('sc_open'); R(); $('app').scrollTop = 0; }
    if (a === 'toRes') { s.ph = 'results'; R(); }
    if (a === 'back') { s.ph = 'check'; R(); }
    if (a === 'log') { s.ph = 'done'; tick('sc_log'); R(); $('app').scrollTop = 0; }
    if (a === 'again') { s.ph = 'start'; s.have = []; s.open = null; R(); }
  },
  leave() { clearTimeout(this.tm); if (st.sc.ph === 'scan') st.sc.ph = 'start'; }
},
/* 11 */ { id: 'recipes', grp: 'Family', tab: 'ibu:0', at: 'Resep bahan lokal', who: 'Mother',
  title: '40 local recipes, each with a picture', lead: 'Every NutriScan dish is also in a recipe book the mother can browse by her child’s age. Each recipe uses everyday NTT foods and household measures, and each has a picture of the dish so she knows what she is aiming for.',
  tasks: [['rc_age', 'Show only the dishes from 9 months'], ['rc_open', 'Open a recipe and read whose photo it is'], ['rc_ai', 'Open a dish with an AI picture, labelled “Gambar AI”']],
  hood: '<p>34 pictures are example photos of similar dishes from Wikimedia Commons under free licences (CC0, public domain, CC BY, CC BY-SA), each shown with its author and licence. 6 are realistic AI-generated pictures, labelled “Gambar AI”. They show a similar dish, not the exact recipe, so each one is labelled. Every picture is listed in docs/FOOD_PHOTO_CREDITS.md in the app repository.</p><p>Textures suit the age from 6 months, with little salt and no added sugar for babies.</p>',
  ask: '<strong>Why not photograph the real dishes?</strong>That is planned for the field pilot with Kaders in NTT. Until then the pictures are labelled as examples.',
  shots: ['nutriscan_recipes'],
  render() {
    const s = st.rc, r = s.open && REC.find(x => x.k === s.open);
    if (r) return `<button class="ab ghost" type="button" data-a="close" style="margin:0 0 10px">‹ Semua resep</button><div class="c" style="padding:0;overflow:hidden" id="rc-open">${dishImg(r, 190, 0)}<div style="padding:4px 14px 14px">${credit(r)}
      <h4 style="margin:8px 0 2px;font-size:19px">${esc(r.n)}</h4><div class="mut">⏱ ${r.m} menit · mulai ${r.a} bulan · ${esc(r.cl)} · ${r.ml === 'snack' ? 'selingan' : 'makan utama'}</div>
      ${r.tg.length ? `<div style="margin-top:8px">${r.tg.map(x => `<span class="hl">${esc(x)}</span>`).join('')}</div>` : ''}
      <b style="font-size:13px;display:block;margin-top:10px">Bahan</b><ul class="ul">${r.ing.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
      <b style="font-size:13px">Cara</b><ol class="ul">${r.st.map(i => `<li>${esc(i)}</li>`).join('')}</ol>${listen(r.n + '. ' + r.st.join(' '))}</div></div>`;
    const list = REC.filter(x => s.age === 'all' || x.a === +s.age);
    return `<div class="c"><h5>Mulai umur</h5>${seg([['all', 'Semua'], [6, '6 bln'], [8, '8 bln'], [9, '9 bln'], [12, '1 th']], s.age, 'age')}<p class="mut" style="margin:0">${list.length} resep · bahan lokal, takaran rumah tangga</p></div>
      <div class="rgrid">${list.map(x => `<button type="button" data-a="open:${x.k}">${dishImg(x, 96, 0)}<b>${esc(x.n)}</b><span class="mut">${x.m} menit${x.ph.ai ? ' · Gambar AI' : ''}</span></button>`).join('')}</div>`;
  },
  act(a, v) { const s = st.rc;
    if (a === 'age') { s.age = v === 'all' ? 'all' : +v; if (+v === 9) tick('rc_age'); R(); }
    if (a === 'open') { s.open = v; tick('rc_open'); if (REC.find(x => x.k === v).ph.ai) tick('rc_ai'); R(); $('app').scrollTop = 0; }
    if (a === 'close') { s.open = null; R(); } }
},
/* 12 */ { id: 'kia', grp: 'Family', tab: 'ibu:0', at: 'Buku KIA digital', who: 'Mother',
  title: 'Buku KIA: immunisation, development and breastfeeding', lead: 'The paper Buku KIA, on the phone. Each immunisation, vitamin A capsule and deworming dose has its date and status, with one action. A simple milestone checklist per area comes with play ideas for the week, and for babies under 6 months a daily tick tracks exclusive breastfeeding.',
  tasks: [['ki_mark', 'Mark a due immunisation as given'], ['ki_all', 'Set the age to 19 months and mark everything due in one tap'], ['ki_sync', 'Connect to the Puskesmas and let it send the vaccines by itself'], ['ki_dev', 'Answer every milestone in one area'], ['ki_asi', 'Log today for a 3-month-old breastfed baby']],
  hood: '<p>The schedule follows the Buku KIA 2020 (rev. 2023): HB0 at birth to Campak-Rubela 2 at 18 months, a blue vitamin A capsule at 6–11 months then a red one every 6 months, and deworming every 6 months from 12 months. An item is due in its window and overdue after it.</p><p>With the mother’s consent, the Puskesmas system sends each vaccine as an HL7 FHIR <code>Immunization</code>, and the visit ticks itself once all its vaccines have arrived. One family code covers her pregnancy and all her children.</p><p>The development checklist is not a diagnostic test. If a skill is not there yet, the app suggests play and the KPSP check at the posyandu.</p>',
  ask: '<strong>Does it replace the paper book?</strong>No. The Buku KIA stays the family’s record; the app reminds and explains.',
  shots: [],
  render() {
    const s = st.ki, K = DATA.kia, D = DATA.dev;
    const tabs = seg([['kia', 'Jadwal KIA'], ['dev', 'Perkembangan'], ['asi', 'ASI eksklusif']], s.tab, 'tab');
    if (s.tab === 'kia') {
      const age = s.age, open = [], row = (it, end, label, sub) => { const stt = s.given[it.key] ? 'done' : age >= end ? 'overdue' : age >= it.age ? 'due' : 'upcoming';
        const P = { done: ['p-low', 'Sudah'], due: ['p-med', 'Saatnya'], overdue: ['p-high', 'Terlambat'], upcoming: ['p-unk', 'Nanti'] }[stt];
        if (stt === 'due' || stt === 'overdue') open.push([it.key, label + ': ' + sub]);
        const by = s.given[it.key] === 1 ? '<br><span class="hint">✓ dicatat Kader Martha di Posyandu</span>' : s.given[it.key] === 2 ? '<br><span class="hint">✓ dicatat Bunda</span>' : s.given[it.key] === 3 ? '<br><span class="hint" style="color:#2a6fd6">🏥 dari Puskesmas Baumata · otomatis</span>' : '';
        return `<div class="sw"><span><b>${esc(label)}</b><br><span class="mut">${esc(sub)}</span>${by}</span><span style="text-align:right"><span class="pill ${P[0]}">${P[1]}</span>${stt === 'due' || stt === 'overdue' ? `<br><button class="chip" type="button" data-a="give:${it.key}" style="margin:6px 0 0">Tandai sudah</button>` : ''}</span></div>`; };
      const imm = K.imm.map((it, i) => row(it, i + 1 < K.imm.length ? K.imm[i + 1].age : it.age + 2, `Umur ${it.age} bln`, it.vaccines.join(', ')));
      const vita = K.vita.filter(it => it.age <= age + 6).map(it => row(it, it.age + 6, `Vitamin A · ${it.age} bln`, it.dose === 'biru' ? 'kapsul biru' : 'kapsul merah'));
      const worm = K.worm.filter(it => it.age <= age + 6).map(it => row(it, it.age + 6, `Obat cacing · ${it.age} bln`, 'setiap 6 bulan'));
      const bulk = open.length >= 2 ? `<div class="c" id="ki-bulk" style="background:#edf4ff"><h5>✨ Tidak perlu isi satu per satu</h5><p style="margin:0 0 6px;font-size:14px">Apakah semua ini sudah diberikan sesuai jadwal? Cocokkan dengan Buku KIA kertas Bunda.</p><p class="hint">${open.map(o => '• ' + esc(o[1])).join('<br>')}</p><button class="ab" type="button" data-a="giveall">✓ Ya, tandai semua (${open.length})</button><p class="hint" style="margin:6px 0 0">Yang ternyata belum bisa dibatalkan satu per satu.</p></div>` : '';
      const got = Object.values(s.given).includes(3);
      const sync = s.sync === 0
        ? `<div class="c" id="ki-sync" style="background:#edf4ff"><h5>🏥 Vaksin langsung dari Puskesmas</h5><p style="margin:0 0 6px;font-size:14px">Setelah anak diimunisasi, catatannya masuk sendiri ke Buku KIA ini. Bunda tidak perlu mencentang apa pun.</p><p class="hint" style="background:#fff;border-radius:10px;padding:8px">Saya setuju Puskesmas atau bidan mengirim catatan imunisasi anak-anak saya (Adel, Budi) ke NutriSense, juga untuk anak yang didaftarkan nanti. Hanya data vaksin. Bisa dimatikan kapan saja.</p><button class="ab" type="button" data-a="sync:1">Ya, sambungkan</button></div>`
        : got
          ? `<div class="c" id="ki-sync"><div class="row" style="justify-content:space-between"><span><b>✓ Vaksin masuk otomatis</b><br><span class="mut">Puskesmas Baumata · terakhir masuk hari ini</span></span><button class="chip" type="button" data-a="sync:0" style="flex:none">Matikan</button></div></div>`
          : `<div class="c" id="ki-sync"><h5>🏥 Vaksin masuk otomatis <span class="pill p-low">Tersambung</span></h5><div class="row"><div style="flex:none;width:84px">${qrSvg(64).replace('class="qr"', 'class="qr" style="width:76px;height:76px;margin:0"')}</div><div><span class="mut">Kode keluarga</span><div style="font-size:22px;font-weight:800;letter-spacing:.08em">NS-7KQ2MP</div><span class="hint">Satu kode untuk Bunda dan semua anak, sama dengan kode periksa hamil.</span></div></div><button class="ab ghost" type="button" data-a="pkm">Coba: bidan memberi vaksin di Puskesmas</button></div>`;
      return `${tabs}<div class="c"><h5>Umur anak</h5>${seg([[3, '3 bln'], [10, '10 bln'], [19, '19 bln']], age, 'kage')}</div>
        ${sync}${bulk}${s.sync ? '' : '<p class="hint" style="margin:0 4px 12px">👩‍⚕️ Kader atau bidan juga bisa mencatat ini untuk Bunda saat Posyandu. Bunda cukup memeriksa.</p>'}
        <div class="c" id="ki-imm"><h5>Imunisasi</h5>${imm.join('')}</div>${vita.length || worm.length ? `<div class="c"><h5>Vitamin A dan obat cacing</h5>${vita.join('')}${worm.join('')}</div>` : ''}<p class="mut">${esc(K.src)}</p>`;
    }
    if (s.tab === 'dev') {
      const band = [...new Set(D.ms.map(m => m[0]))].filter(b => b <= s.dage).pop();
      const acts = D.act.filter(([a]) => a <= s.dage).pop()[1];
      return `${tabs}<div class="c"><h5>Umur anak</h5>${seg([[9, '9 bln'], [18, '18 bln'], [36, '3 th']], s.dage, 'dage')}<p class="mut" style="margin:0">Tahapan sederhana untuk umur ${band} bulan.</p></div>
        ${D.ms.some(m => m[0] === band && s.dev[m[2]] == null) ? `<div class="c" id="ki-devall" style="background:#edf4ff"><button class="ab" type="button" data-a="msall">✓ Anak saya sudah bisa semua</button><p class="hint" style="margin:6px 0 0">Yang belum dijawab ditandai “Ya, sudah bisa”. Ubah yang belum bisa di bawah.</p></div>` : ''}
        <p class="hint" style="margin:0 4px 12px">👩‍⚕️ Ragu? Tanyakan ke Kader saat Posyandu, Kader bisa mengisinya bersama Bunda.</p>
        ${Object.entries(D.dom).map(([dk, [lab, emo]]) => { const items = D.ms.filter(m => m[0] === band && m[1] === dk); const ans = items.map(m => s.dev[m[2]]);
          const stt = ans.every(x => x == null) ? ['p-unk', 'Belum diisi'] : ans.every(x => x === true) ? ['p-low', 'Sesuai umur'] : ans.some(x => x === false) ? ['p-med', 'Ajak main setiap hari'] : ['p-unk', 'Belum lengkap'];
          return `<div class="c" id="ki-${dk}"><div class="row" style="justify-content:space-between"><h5 style="margin:0;flex:none">${emo} ${esc(lab)}</h5><span class="pill ${stt[0]}" style="flex:none">${stt[1]}</span></div>${items.map(m => `<div style="margin-top:8px;font-size:14px">${esc(m[3])}<div class="row" style="margin-top:4px"><button class="chip ${s.dev[m[2]] === true ? 'on' : ''}" type="button" data-a="ms:${m[2]}:1">Ya, sudah bisa</button><button class="chip ${s.dev[m[2]] === false ? 'on' : ''}" type="button" data-a="ms:${m[2]}:0">Belum</button></div></div>`).join('')}</div>`; }).join('')}
        <div class="c"><h5>Aktivitas minggu ini</h5>${acts.map(([e, t]) => `<div class="sw"><span>${e} ${esc(t)}</span></div>`).join('')}</div><p class="mut">${esc(D.note)}</p>`;
    }
    const a = s.asi, until = new Date(); until.setDate(until.getDate() + Math.round((6 - 3) * 30.44));
    return `${tabs}${nuri('ASI saja sampai 6 bulan. Tanpa air, madu atau susu formula.')}
      <div class="c" id="ki-asi"><h5>Adik Lia, 3 bulan · hari ini</h5><div class="row"><button class="chip ${a.today === 'only' ? 'on' : ''}" type="button" data-a="asi:only">Hanya ASI hari ini</button><button class="chip ${a.today === 'other' ? 'on' : ''}" type="button" data-a="asi:other">Ada selain ASI</button></div>
      ${a.today === 'other' ? `<div class="danger" style="margin-top:8px"><b>Belum eksklusif.</b> Kembali ke ASI saja. Kader siap membantu.</div>` : ''}
      <h5 style="margin-top:10px">Menyusu hari ini</h5><div class="row" style="justify-content:flex-start;gap:12px"><button class="chip" type="button" data-a="feed:-1" style="flex:none">−</button><b style="flex:none;font-size:22px">${a.feeds}</b><button class="chip" type="button" data-a="feed:1" style="flex:none">+</button></div><p class="mut" style="margin:4px 0 0">8–12 kali sehari, siang dan malam.</p></div>
      <div class="c"><h5>7 hari terakhir</h5><div class="days">${a.week.map((d, i) => `<i class="${d}">${['S', 'S', 'R', 'K', 'J', 'S', 'M'][i]}</i>`).join('')}<i class="${a.today === 'only' ? 'ok' : a.today === 'other' ? 'no' : ''}">Ini</i></div><p class="mut" style="margin:8px 0 0">Eksklusif sampai ${until.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
      <p class="mut">ASI eksklusif 6 bulan · Buku KIA, Kemenkes RI</p>`;
  },
  act(a, v) { const s = st.ki;
    if (a === 'tab') { s.tab = v; R(); } if (a === 'kage') { s.age = +v; R(); } if (a === 'dage') { s.dage = +v; R(); }
    if (a === 'give') { s.given[v] = 2; tick('ki_mark'); R(); toast('Dicatat di Buku KIA digital.'); }
    if (a === 'sync') { s.sync = +v; R(); toast(+v ? 'Tersambung. Tunjukkan kode keluarga di meja imunisasi.' : 'Dimatikan. Catatan yang sudah masuk tetap ada.'); }
    if (a === 'pkm') { const K = DATA.kia; let n = 0;
      K.imm.forEach(it => { if (!s.given[it.key] && s.age >= it.age) { s.given[it.key] = 3; n++; } });
      if (!n) { const nx = K.imm.find(it => !s.given[it.key]); if (nx) { s.given[nx.key] = 3; n = 1; } }
      tick('ki_sync'); R(); toast(n ? 'Puskesmas mengirim vaksin (FHIR Immunization). Buku KIA terisi sendiri.' : 'Semua vaksin sudah lengkap.'); }
    if (a === 'giveall') { const K = DATA.kia, age = s.age, all = [...K.imm.map((it, i) => [it, i + 1 < K.imm.length ? K.imm[i + 1].age : it.age + 2]), ...K.vita.map(it => [it, it.age + 6]), ...K.worm.map(it => [it, it.age + 6])];
      let n = 0; all.forEach(([it]) => { if (!s.given[it.key] && age >= it.age) { s.given[it.key] = 2; n++; } });
      if (n) { tick('ki_mark'); if (age === 19) tick('ki_all'); } R(); toast(n + ' catatan ditandai sudah.'); }
    if (a === 'msall') { const band = [...new Set(DATA.dev.ms.map(m => m[0]))].filter(b => b <= s.dage).pop();
      DATA.dev.ms.filter(m => m[0] === band && s.dev[m[2]] == null).forEach(m => { s.dev[m[2]] = true; }); tick('ki_dev'); R(); toast('Semua tahapan ditandai sudah bisa.'); }
    if (a === 'ms') { const [k, y] = v.split(':'); s.dev[k] = y === '1'; const band = [...new Set(DATA.dev.ms.map(m => m[0]))].filter(b => b <= s.dage).pop();
      if (Object.keys(DATA.dev.dom).some(dk => DATA.dev.ms.filter(m => m[0] === band && m[1] === dk).every(m => s.dev[m[2]] != null))) tick('ki_dev'); R(); }
    if (a === 'asi') { s.asi.today = v; tick('ki_asi'); R(); }
    if (a === 'feed') { s.asi.feeds = Math.max(0, s.asi.feeds + +v); R(); } }
},
/* 13 */ { id: 'preg', grp: 'Pregnancy', tab: 'ibu:0', at: 'Kehamilan Bunda', who: 'Pregnant mother and Kader',
  title: 'Pregnancy care: KEK, anaemia and K1–K6', lead: 'Mothers are part of the same system. A thin arm (MUAC under 23.5 cm, KEK) or haemoglobin under 11 g/dL raises her level; both together make her high priority. Missed antenatal visits raise it further, and the right supplies are prepared.',
  tasks: [['p_kek', 'Set MUAC below 23.5 cm to flag KEK'], ['p_high', 'Combine KEK with Hb below 11 to reach “Risiko tinggi”'], ['p_ok', 'Bring both back to normal and tick the due K visits'], ['p_ttd', 'Log iron tablets toward 90']],
  hood: '<p>KEK: MUAC &lt; 23.5 cm. Anaemia: Hb &lt; 11 g/dL, severe &lt; 7. High: KEK with anaemia, severe anaemia, BP ≥ 140/90 or a danger sign in the last 3 days. Each missed K visit raises the level one step (two at most). Without MUAC or Hb the status is “Belum dicek”, never healthy.</p><p>The K1–K6 due weeks here are simplified for the tour. In NTT 28.0% of pregnant women had KEK in SKI 2023, against 16.9% nationally.</p>',
  ask: '<strong>Why include mothers in a stunting app?</strong>Stunting starts before birth. In NTT only 51.5% of pregnant women had six antenatal visits against 70.9% nationally.',
  shots: ['preg', 'supp', 'kader_reg'],
  render() { const p = st.p; return `<div class="c" id="p-out"></div><div class="c"><h5>Ibu Maria Fanggidae</h5><label class="fld">Usia kehamilan: <span id="p-wv"></span><input id="p-wk" type="range" min="6" max="40" data-k="p.wk" value="${p.wk}"></label><div class="row"><label class="fld">💪 Lingkar lengan atas, LiLA (cm)<input id="p-muac" type="number" step="0.1" data-k="p.muac" value="${p.muac}"><span class="hint">Di bawah 23,5 cm = kurang gizi (KEK)</span></label><label class="fld">🩸 Kadar darah, Hb (g/dL)<input id="p-hb" type="number" step="0.1" data-k="p.hb" value="${p.hb}"><span class="hint">Di bawah 11 = kurang darah (anemia)</span></label></div><div class="row"><label class="fld">Tekanan darah atas<input id="p-sys" type="number" data-k="p.sys" value="${p.sys}"></label><label class="fld">Tekanan darah bawah<input id="p-dia" type="number" data-k="p.dia" value="${p.dia}"></label></div><p class="hint">Contoh 120/80. 140/90 atau lebih = darah tinggi, berbahaya saat hamil.</p><div class="sw"><span>Tanda bahaya dalam 3 hari<br><span class="hint">misalnya perdarahan, ketuban pecah, kejang, gerakan bayi berkurang</span></span>${tg(p.dang, 'dang')}</div></div>
    <div class="c"><h5>Periksa kehamilan ke-1 sampai ke-6 (K1–K6)</h5><p class="hint">Ketuk kunjungan yang sudah dilakukan. Minimal 6 kali periksa selama hamil.</p><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px">${p.k.map((x, i) => `<button type="button" data-a="k:${i}" style="border:0;border-radius:12px;min-height:46px;font-weight:800;background:${x ? '#5b4cdb' : '#f0eef8'};color:${x ? '#fff' : '#55597a'}">K${i + 1}</button>`).join('')}</div><p class="mut" id="p-kn"></p></div>
    <div class="c"><h5>Tablet tambah darah</h5><p class="hint">Minum 1 tablet sehari, minimal 90 tablet selama hamil, untuk mencegah kurang darah.</p><div class="row"><div><div style="font-size:30px;font-weight:800"><span id="p-ttd">${p.ttd}</span> / 90</div><div class="gbar"><i id="p-tb" style="background:#e5484d;width:${p.ttd / 90 * 100}%"></i></div></div><button class="ab" style="flex:none;width:auto" type="button" data-a="ttd">+ Minum hari ini</button></div></div>`; },
  upd() { const p = st.p; ['muac', 'hb'].forEach(k => { if (p[k] === null) p[k] = ''; }); const o = motherLevel(p); $('p-wv').textContent = p.wk + ' minggu';
    if (o.kek) tick('p_kek'); if (o.lvl === 3 && o.kek && o.an) tick('p_high'); if (!o.kek && !o.an && o.lvl === 0 && done.p_high) tick('p_ok');
    $('p-kn').textContent = `${o.doneK} kunjungan tercatat, ${o.exp} seharusnya sudah pada minggu ${p.wk}${o.missed ? ` · ${o.missed} terlewat` : ''}. Jadwal disederhanakan untuk tur.`;
    const unk = p.muac === '' && p.hb === '';
    $('p-out').innerHTML = `<div class="row" style="justify-content:space-between"><h5 style="margin:0">Status Bunda</h5><span style="flex:none">${unk ? pill('unknown') : `<span class="pill ${o.lab[0]}">${o.lab[1]}</span>`}</span></div><p style="margin:6px 0;font-size:14px">${o.reasons.length ? esc(o.reasons.join(' · ')) : 'Tidak ada masalah tercatat.'}</p>${o.sup.length ? `<h5>Disiapkan di loker</h5>${o.sup.map(s => `<div class="sw"><span>${esc(s)}</span><span class="pill p-unk">perlu persetujuan</span></div>`).join('')}` : ''}${o.lvl >= 2 ? '<p class="mut" style="margin:6px 0 0">Kader dan petugas diberi tahu. Kunjungan berikutnya dijadwalkan.</p>' : ''}`; },
  act(a, v) { const p = st.p; if (a === 'k') { p.k[+v] = p.k[+v] ? 0 : 1; R(); } if (a === 'dang') { p.dang = !p.dang; R(); } if (a === 'ttd') { p.ttd = Math.min(90, p.ttd + 1); tick('p_ttd'); R(); } }
},
/* 14 */ { id: 'birth', grp: 'Pregnancy', tab: 'ibu:0', at: 'Rencana persalinan', who: 'Pregnant mother',
  title: 'Birth plan, then the baby’s own record', lead: 'Late in pregnancy the mother writes down where she will give birth, how she will get there, who comes with her, a possible blood donor and how it will be paid for. When the baby is born she records the birth, and the app creates the child’s profile from the birth weight and length, so growth tracking starts on day one.',
  tasks: [['bp_plan', 'Choose where she will give birth and how she will get there, then save'], ['bp_born', 'Record the birth and see the child’s profile created'], ['bp_lbw', 'Enter a birth weight under 2.5 kg and see it flagged']],
  hood: '<p>The birth plan has the fields of the Buku KIA birth preparation (P4K): place, transport, companion, birth attendant, blood donor and funding (JKN).</p><p>Recording the birth creates the child with the birth weight and length scored against the WHO standards at day 0. Low birth weight (under 2.5 kg) is also an input to the stunting risk model.</p>',
  ask: '<strong>Why ask about a blood donor?</strong>Bleeding after birth is a leading cause of maternal death; naming a donor of the right blood group in advance saves time in an emergency.',
  shots: [],
  render() {
    const b = st.bp, sel = (k, lab, opts) => `<label class="fld">${esc(lab)}<select data-f="${k}"><option value="">Pilih…</option>${opts.map(o => `<option ${b[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    const inp = (k, lab, ph) => `<label class="fld">${esc(lab)}<input data-f="${k}" value="${esc(b[k])}" placeholder="${esc(ph)}"></label>`;
    let born = '';
    if (b.born) { const z = zscores(b.sex, 0, b.bw, b.bl, 'lying'), lbw = b.bw < 2.5;
      born = `<div class="c" id="bp-child"><div class="pill p-low">Profil anak sudah dibuat</div><h4 style="margin:8px 0 2px;font-size:19px">${esc(b.bn || 'Bayi Maria')}</h4><div class="mut">Lahir hari ini · ${b.sex === 'male' ? 'laki-laki' : 'perempuan'} · ${esc(b.place || 'tempat bersalin belum diisi')}</div>
        <dl class="kv" style="margin-top:10px"><dt>Berat lahir</dt><dd>${r1(b.bw)} kg ${lbw ? '<span class="pill p-high">BBLR</span>' : ''}</dd><dt>Panjang lahir</dt><dd>${r1(b.bl)} cm</dd><dt>BB/U (WAZ)</dt><dd>${r2(z.waz)}</dd><dt>PB/U (HAZ)</dt><dd>${r2(z.haz)}</dd></dl>
        ${lbw ? `<div class="danger" style="margin:10px 0 0"><b>Berat lahir rendah (di bawah 2,5 kg).</b> Susui sesering mungkin dan jaga bayi tetap hangat (metode kanguru).</div>` : '<p class="mut" style="margin:8px 0 0">Penimbangan pertama di Posyandu bulan depan. Masa nifas dimulai.</p>'}</div>`; }
    return `${nuri('Siapkan dari sekarang, supaya siap saat waktunya 🏥')}
      <div class="c" id="bp-plan"><h5>Rencana persalinan · usia kehamilan 36 minggu</h5>${sel('place', 'Tempat bersalin', ['Puskesmas Oesapa', 'RSUD Kupang', 'Bidan desa'])}${sel('transport', 'Transportasi', ['Ambulans desa', 'Ojek', 'Mobil tetangga'])}
      ${inp('companion', 'Pendamping', 'mis. suami, ibu, saudara')}${sel('helper', 'Penolong persalinan', ['Bidan', 'Dokter'])}${inp('donor', 'Calon pendonor darah', 'Nama dan golongan darah')}${sel('funding', 'Biaya / JKN', ['JKN-KIS', 'Tabungan ibu bersalin', 'Biaya sendiri'])}
      <button class="ab" type="button" data-a="save" ${b.place && b.transport ? '' : 'disabled'}>Simpan rencana</button>${b.saved ? '<p class="mut" style="margin:8px 0 0">✓ Rencana tersimpan.</p>' : ''}</div>
      <div class="c" id="bp-birth"><h5>Bayi lahir</h5>${inp('bn', 'Nama bayi', 'mis. Yosef')}${seg([['male', 'Laki-laki'], ['female', 'Perempuan']], b.sex, 'sex')}
      <div class="row"><label class="fld">Berat lahir (kg)<input id="bp-bw" type="number" step="0.1" min="1" max="5.5" value="${b.bw}"></label><label class="fld">Panjang lahir (cm)<input id="bp-bl" type="number" step="0.5" min="40" max="58" value="${b.bl}"></label></div>
      <button class="ab" type="button" data-a="born">Simpan kelahiran</button></div>${born}`;
  },
  upd() { const b = st.bp;
    $('app').querySelectorAll('[data-f]').forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { b[el.dataset.f] = el.value; if (el.tagName === 'SELECT') R(); }));
    const num = (id, k) => { const el = $(id); if (el) el.addEventListener('change', () => { const x = parseFloat(el.value); if (x > 0) { b[k] = x; if (b.born) { if (k === 'bw' && x < 2.5) tick('bp_lbw'); R(); } } }); };
    num('bp-bw', 'bw'); num('bp-bl', 'bl'); },
  act(a, v) { const b = st.bp;
    if (a === 'save') { b.saved = true; tick('bp_plan'); R(); }
    if (a === 'sex') { b.sex = v; R(); }
    if (a === 'born') { b.bw = parseFloat($('bp-bw').value) || b.bw; b.bl = parseFloat($('bp-bl').value) || b.bl; b.born = true; tick('bp_born'); if (b.bw < 2.5) tick('bp_lbw'); R(); const e = $('bp-child'); if (e) $('app').scrollTop = e.offsetTop - $('app').offsetTop - 8; } }
},
/* 15 */ { id: 'offline', grp: 'Pregnancy', tab: 'ibu:0', at: 'Lapor tanda bahaya', who: 'Pregnant mother and Kader',
  title: 'Danger report with no signal, then the Kader’s follow-up', lead: 'Rural NTT often has no signal. A danger sign can still be reported: the call buttons come first, the report waits on the phone, and it goes to the Kader and Puskesmas the moment the signal returns. On the Kader’s phone the alert stays open until she has contacted the mother and recorded what happened.',
  tasks: [['o_off', 'Turn the signal off'], ['o_rep', 'Report a pregnancy danger sign while offline'], ['o_sync', 'Turn the signal back on and watch the report send'], ['o_kader', 'As Kader Martha, mark the mother contacted and record the outcome']],
  hood: '<p>Danger reports are saved on the phone (offline queue) and synced in order when the connection returns. The warning screen never waits for the network.</p><p>Pregnancy danger signs follow the Buku KIA: bleeding, waters breaking, swelling with headache, convulsions, high fever, baby moving less, constant vomiting, shortness of breath.</p>',
  ask: '<strong>What if she never gets signal again?</strong>The call and directions buttons work without the app’s server, and the next Kader visit syncs the phone.',
  shots: ['offline'],
  OUT: { went_to_facility: 'Sudah ke Puskesmas/bidan', advised_home: 'Cukup dipantau di rumah', not_reached: 'Tidak bisa dihubungi' },
  PS: ['Perdarahan dari jalan lahir', 'Air ketuban pecah', 'Bengkak disertai sakit kepala', 'Kejang', 'Demam tinggi', 'Gerakan bayi berkurang', 'Muntah terus', 'Sesak napas'],
  render() { const o = st.o; return `<div class="c"><div class="sw"><span><b>Sinyal HP</b><br><span class="mut">${o.on ? 'Terhubung' : 'Tidak ada sinyal'}</span></span>${tg(o.on, 'sig', 'Sinyal HP')}</div></div>
    <div class="danger"><h5>Tanda bahaya kehamilan</h5>${this.PS.map((t, i) => `<button class="tile" type="button" data-a="rep:${i}">${esc(t)}</button>`).join('')}</div>
    <div class="c"><h5>Sinkronisasi</h5>${o.q.map(r => `<div class="sw"><span>${esc(r.t)}<br><span class="mut">${esc(r.at)}</span></span><span class="pill p-med">menunggu sinyal</span></div>`).join('')}${o.sent.map(r => `<div class="sw"><span>${esc(r.t)}<br><span class="mut">${esc(r.at)}</span></span><span class="pill p-low">terkirim</span></div>`).join('')}${!o.q.length && !o.sent.length ? '<p class="mut" style="margin:0">Belum ada laporan.</p>' : ''}</div>
    ${o.sent.length ? `<div class="c" id="o-kader"><h5>Di HP Kader Martha</h5>${o.sent.map((r, i) => { const f = o.fu[i] || {}; return `<div class="danger" style="margin:8px 0 0"><b>Ada tanda bahaya · Ibu Maria</b><br><span style="font-size:14px">${esc(r.t)}</span><br><span class="pill ${f.c ? 'p-low' : 'p-high'}" style="margin-top:6px">${f.c ? 'Sudah dihubungi' : 'Belum dihubungi'}</span>${f.out ? `<p style="margin:8px 0 0;font-size:14px">✓ ${esc(this.OUT[f.out])}. Peringatan ditutup.</p>` : !f.c ? `<button class="ab" type="button" data-a="fc:${i}">Sudah saya hubungi</button>` : `<p class="mut" style="margin:8px 0 4px">Apa hasilnya? Setelah dicatat, peringatan ditutup.</p>${Object.entries(this.OUT).map(([k, t]) => `<button class="chip" type="button" data-a="fo:${i}:${k}">${esc(t)}</button>`).join('')}`}</div>`; }).join('')}</div>` : ''}
    ${o.sheet != null ? `<div class="alert"><div class="sheet"><div style="font-size:13px;font-weight:800;color:#c9343a">TANDA BAHAYA</div><h4 style="margin:4px 0 6px;font-size:20px">${esc(this.PS[o.sheet])}</h4>${o.on ? '<p style="margin:0 0 8px">Laporan terkirim ke Kader Martha dan Puskesmas Oesapa.</p>' : '<p style="margin:0 0 8px;color:#c46a10;font-weight:700">Tidak ada sinyal. Telepon dulu; laporan disimpan dan dikirim saat ada sinyal.</p>'}<button class="ab red" type="button" data-a="call">Telepon 119</button><div class="row"><button class="ab ghost" type="button" data-a="call">Telepon Puskesmas</button><button class="ab ghost" type="button" data-a="call">Telepon Kader</button></div><button class="ab ghost" type="button" data-a="close">Tutup</button></div></div>` : ''}`; },
  act(a, v) { const o = st.o, now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (a === 'sig') { o.on = !o.on; $('sig').textContent = o.on ? '4G ▮▮▮' : 'Tidak ada sinyal'; if (!o.on) tick('o_off'); if (o.on && o.q.length) { o.sent.push(...o.q.map(r => ({ ...r, at: r.at + ' · terkirim ' + now }))); const n = o.q.length; o.q = []; tick('o_sync'); R(); toast(n + ' laporan terkirim ke Kader dan Puskesmas.'); return; } R(); }
    if (a === 'rep') { const r = { t: this.PS[+v], at: 'Dilaporkan ' + now }; if (o.on) o.sent.push(r); else { o.q.push(r); tick('o_rep'); } o.sheet = +v; R(); }
    if (a === 'fc') { o.fu[+v] = { c: 1 }; R(); }
    if (a === 'fo') { const [i, k] = v.split(':'); o.fu[+i] = { c: 1, out: k }; tick('o_kader'); R(); toast('Sudah dicatat. Terima kasih.'); }
    if (a === 'close') { o.sheet = null; R(); } if (a === 'call') toast('Demo: tidak ada panggilan sungguhan di tur ini.'); },
  leave() { st.o.on = true; $('sig').textContent = '4G ▮▮▮'; }
},
/* 16 */ { id: 'kader', grp: 'Health workers', tab: 'kader:0', at: 'Selamat sore, Kader', who: 'Kader',
  title: 'Kader: visit priorities', lead: 'The Kader opens the app to a list of children sorted by urgency, each with the reason in plain words. She visits, writes a note, chooses whether the family sees it, and marks the visit done.',
  tasks: [['k_open', 'Open the most urgent case'], ['k_note', 'Write a note and share it with the family'], ['k_done', 'Mark a visit done and see the list re-sort']],
  hood: '<p>Order: emergency, then high, then medium, then routine. Notes from health workers reach the family only when the worker shares them. A Kader cannot lower a high-risk result; only a doctor or health officer can.</p><p>The Kader can also register a pregnant mother (name, phone, village, last period or weeks pregnant) in Figure 5.2.</p>',
  ask: '<strong>Do Kaders have time for this?</strong>Five Kaders per posyandu; the simulation puts visits at about 7 per Kader a month under the current rules. Their transport (Rp 845,000–967,500 a month) is the largest running cost, not the technology.',
  shots: ['kader', 'kader_reg'],
  render() { const k = st.k, list = KASES.filter(c => !k.done.includes(c.id)).sort((a, b) => RANK[b.lv] - RANK[a.lv]), doneL = KASES.filter(c => k.done.includes(c.id));
    const c = k.open && KASES.find(x => x.id === k.open);
    if (c) return `<button class="chip" type="button" data-a="back">‹ Kembali</button><div class="c"><div class="row" style="justify-content:space-between"><h5 style="margin:0">${esc(c.n)}</h5><span style="flex:none">${pill(c.lv, { emergency: 'Darurat', high: 'Tinggi', medium: 'Sedang', low: 'Rendah' }[c.lv])}</span></div><p class="mut" style="margin:4px 0">📍 ${esc(c.v)}</p><p style="font-size:14px;margin:0">${esc(c.why)}</p></div>
      <div class="c"><h5>Yang perlu dilakukan</h5>${c.act.map(a => `<div class="sw"><span>${esc(a)}</span></div>`).join('')}<p class="mut">ℹ️ Hanya dokter atau petugas kesehatan yang bisa menurunkan hasil risiko tinggi.</p></div>
      <div class="c"><h5>Catatan</h5>${(k.notes[c.id] || []).map(n => `<div style="padding:6px 0;border-bottom:1px solid #f0eef6;font-size:14px"><b>Kader Martha Lay</b> <span class="mut">· hari ini</span><br>${esc(n.t)}<br>${n.s ? '<span class="pill p-low">Dibagikan ke keluarga</span>' : '<span class="pill p-unk">Hanya petugas</span>'}</div>`).join('')}<label class="fld" style="margin-top:8px">Tambah catatan<textarea id="k-note" rows="2" data-k="k.draft">${esc(k.draft)}</textarea></label><div class="sw"><span>👪 Bagikan catatan ini ke keluarga</span>${tg(k.share, 'share')}</div><button class="ab ghost" type="button" data-a="note">Tambah catatan</button></div>
      <button class="ab" type="button" data-a="fin">✓ Tandai kunjungan selesai</button>`;
    const cnt = l => KASES.filter(x => !k.done.includes(x.id) && l.includes(x.lv)).length;
    return `<div class="row" style="gap:10px;margin-bottom:10px"><span style="flex:none">${NURI}</span><div style="flex:1"><b style="font-size:17px">Kader Martha Lay</b><div class="mut">🩺 Kader · Oesapa</div></div></div>
    <div class="c"><div class="row" style="justify-content:space-between"><h5 style="margin:0">Wilayah saya</h5><b style="flex:none">${KASES.length} anak (demo)</b></div><div class="row" style="margin-top:8px"><div style="background:#fde8e8;border-radius:12px;padding:8px"><b style="font-size:22px;color:#c9343a">${cnt(['emergency', 'high'])}</b><div class="mut">Butuh tindak lanjut</div></div><div style="background:#fff1e2;border-radius:12px;padding:8px"><b style="font-size:22px;color:#c46a10">${cnt(['medium'])}</b><div class="mut">Perlu perhatian</div></div><div style="background:#e5f6ed;border-radius:12px;padding:8px"><b style="font-size:22px;color:#1f8a57">${cnt(['low']) + k.done.length}</b><div class="mut">Terpantau</div></div></div></div>
    <h5 style="margin:4px 0 8px">Prioritas kunjungan</h5><div class="list">${list.map((x, i) => `<button class="it ${x.lv === 'emergency' ? 'hot' : ''}" type="button" data-a="open:${x.id}"><span><b>${i + 1}. ${esc(x.n)}</b><br><span class="mut">📍 ${esc(x.v)}</span><br>${pill(x.lv, { emergency: 'Darurat', high: 'Butuh tindak lanjut', medium: 'Perlu perhatian', low: 'Rutin' }[x.lv])}</span><span style="flex:none;color:#5b4cdb">›</span></button>`).join('')}</div>
    ${doneL.length ? `<h5 style="margin:10px 0 8px">Sudah dikunjungi</h5>${doneL.map(x => `<div class="sw"><span>${esc(x.n)}</span><span class="pill p-low">terpantau</span></div>`).join('')}` : ''}`; },
  act(a, v) { const k = st.k;
    if (a === 'open') { k.open = v; if (v === 'budi') tick('k_open'); R(); $('app').scrollTop = 0; } if (a === 'back') { k.open = null; R(); }
    if (a === 'share') { k.share = !k.share; R(); }
    if (a === 'note') { const t = (k.draft || '').trim(); if (!t) { toast('Tulis catatan dulu.'); return; } (k.notes[k.open] = k.notes[k.open] || []).push({ t, s: k.share }); if (k.share) tick('k_note'); k.draft = ''; R(); }
    if (a === 'fin') { k.done.push(k.open); k.open = null; tick('k_done'); R(); toast('Kunjungan dicatat. Daftar diurutkan ulang.'); } }
},
/* 17 */ { id: 'office', grp: 'Health workers', tab: 'dinkes:0', at: 'Dasbor Dinkes', who: 'Health officer (Dinkes)',
  title: 'Health office: map, approvals, model', lead: 'The officer sees the area at a glance: a heat map of NTT districts with the 2024 survey figure for each, the supply requests waiting for approval, and a panel showing how well the risk model performs.',
  tasks: [['d_map', 'Tap the district with the highest stunting'], ['d_ok', 'Approve a package request from the suggested locker'], ['d_model', 'Open the model performance panel']],
  hood: '<p>District figures are SSGI 2024 total stunting (severe plus moderate) for 21 of NTT’s 22 districts (Malaka is not yet reported), from 25.0% in Nagekeo to 56.8% in Timor Tengah Selatan. In the app each village sits next to its district’s figure, with source and year shown.</p><p>Supply routes: the suggested locker has stock and is near the family; lockers without stock or more than 12 km away are marked unlikely.</p>',
  ask: '<strong>Who decides who gets food?</strong>The rules propose, the officer approves. Supplies are mostly already funded through PMT lokal (DAK non-fisik); the system decides who gets them, it does not add new spending.',
  shots: ['office', 'office_model', 'h2'],
  render() { const d = st.d, ds = DATA.districts.slice().sort((a, b) => a[0].localeCompare(b[0]));
    const col = v => `hsl(${Math.max(0, 40 - (v - 25) * 1.3)},75%,${Math.max(34, 58 - (v - 25) * 0.6)}%)`;
    let body = '';
    if (d.tab === 'map') { const sel = d.dist && DATA.districts.find(x => x[0] === d.dist); body = `<div class="c"><h5>Stunting balita per kabupaten · SSGI 2024</h5><div class="heat">${ds.map(([n, v]) => `<button type="button" data-a="dist:${esc(n)}" class="${d.dist === n ? 'on' : ''}" style="background:${col(v)}">${esc(n)}<br>${v.toFixed(1)}%</button>`).join('')}</div><div class="row mut" style="margin-top:8px;gap:6px"><span style="flex:none">25%</span><i style="height:8px;border-radius:6px;background:linear-gradient(90deg,${col(25)},${col(40)},${col(57)})"></i><span style="flex:none">57%</span></div></div>${sel ? `<div class="c"><h5>${esc(sel[0])}</h5><dl class="kv"><dt>Stunting (SSGI 2024)</dt><dd>${sel[1].toFixed(1)}%</dd><dt>NTT</dt><dd>37.0%</dd><dt>Indonesia</dt><dd>19.8%</dd></dl><p class="mut">Sumber: SSGI 2024, Kemenkes RI (2025).</p></div>` : ''}`; }
    if (d.tab === 'req') body = `<div class="c"><div class="row" style="justify-content:space-between"><h5 style="margin:0">Elias Seran</h5><span style="flex:none" class="pill ${d.ok ? 'p-low' : 'p-unk'}">${d.ok ? 'Disetujui' : 'Menunggu persetujuan'}</span></div><ul style="margin:6px 0;padding-left:18px;font-size:14px"><li>2× Paket PMT biskuit (7 hari)</li><li>1× Taburia (bubuk multivitamin, 30 sachet)</li><li>1× Bubuk daun kelor 100 g</li></ul><span class="mut">Alasan: Tinggi · ke dokter dalam 48 jam</span></div>
      <div class="c"><h5>Pilihan jalur pasokan</h5>${[['Dari stok loker', 'Loker Posyandu Baa · 0,3 km dari rumah keluarga', 'Disarankan', 1], ['Dari stok loker', 'Loker Posyandu Uitao (Pulau Semau) · 69,4 km', 'Stok tidak cukup', 0], ['Kurir dari hub', 'Hub Dinkes TTS (Soe) · tiba 2 hari', 'Lebih lama', 1]].map(([t, s, tag, okk], i) => `<button type="button" data-a="route:${i}" class="tile cm ${d.route === i ? 'on' : ''}" ${okk ? '' : 'disabled style="opacity:.5"'}><b>${t}</b> <span class="pill ${i === 0 ? 'p-low' : 'p-unk'}">${tag}</span><br><span class="mut">${s}</span></button>`).join('')}<button class="ab" type="button" data-a="ok" ${d.ok ? 'disabled' : ''}>${d.ok ? 'Paket dipesan' : 'Setujui dan pesan'}</button></div>`;
    if (d.tab === 'model') { const e = DATA.eval || {}, a = e['Random 80/20 split'] || {}, b = Object.values(e).find((x, i) => i === 1) || {};
      body = `<div class="c"><h5>Kinerja model ifls5-lr-2</h5><table style="width:100%;font-size:13px;border-collapse:collapse"><tr><th style="text-align:left"></th><th style="text-align:right">Acak</th><th style="text-align:right">NTB</th></tr>${[['AUC model', a.auc, b.auc], ['AUC aturan sederhana', 0.581, 0.574], ['Recall tinggi', a.recall_high, b.recall_high], ['Presisi tinggi', a.precision_high, b.precision_high], ['Brier', a.brier, b.brier]].map(([l, x, y]) => `<tr><td style="padding:5px 0;border-top:1px solid #f0eef6">${l}</td><td style="text-align:right;border-top:1px solid #f0eef6">${x != null ? (+x).toFixed(3) : '–'}</td><td style="text-align:right;border-top:1px solid #f0eef6">${y != null ? (+y).toFixed(3) : '–'}</td></tr>`).join('')}</table><p class="mut">IFLS5 2014–15, 4.794 anak, 13 provinsi, tanpa NTT. NTB tidak dipakai saat pelatihan. Perlu dikalibrasi ulang dengan data NTT sebelum dipakai di lapangan.</p></div>`; }
    return seg([['map', 'Peta'], ['req', 'Persetujuan'], ['model', 'Model']], d.tab, 'tab') + body; },
  act(a, v) { const d = st.d; if (a === 'tab') { d.tab = v; if (v === 'model') tick('d_model'); R(); } if (a === 'dist') { d.dist = v; if (v === 'Timor Tengah Selatan') tick('d_map'); R(); }
    if (a === 'route') { d.route = +v; R(); } if (a === 'ok') { d.ok = true; if (d.route === 0) tick('d_ok'); R(); toast('Disetujui. Paket dipesan di ' + (d.route === 0 ? 'Loker Posyandu Baa.' : 'hub, dikirim kurir.')); } }
},
/* 18 */ { id: 'doctor', grp: 'Health workers', tab: 'dokter:1', at: 'Tinjau kasus', who: 'Doctor',
  title: 'Doctor review: only clinicians can lower a high result', lead: 'A doctor reviews referred children, confirms or lowers the level with a reason, and writes a clinical note. A Kader sees the same case but cannot lower it, so a missed child is never quietly downgraded.',
  tasks: [['dr_kader', 'Switch to the Kader view and see the lower button locked'], ['dr_lower', 'As the doctor, lower the level with a reason'], ['dr_save', 'Save a clinical note']],
  hood: '<p>Missing a stunted child costs more than an extra visit, so the system lets measured rules raise levels freely but lets only a doctor or health officer lower a high one, and records who did it and why.</p><p>Results are labelled decision support, not diagnosis. Diagnosis and treatment stay with health professionals.</p>',
  ask: '<strong>Who is responsible if the app misses a child?</strong>It is not a medical device and never diagnoses. Every medium or high child gets a Kader visit within 7 days, and only clinicians can downgrade.',
  shots: ['doctor'],
  render() { const d = st.dr, kad = d.as === 'kader'; return seg([['dokter', 'Masuk sebagai Dokter'], ['kader', 'Masuk sebagai Kader']], d.as, 'as') + `<div class="c"><div class="row" style="justify-content:space-between"><h5 style="margin:0">Junita Tallo · 3 th</h5><span style="flex:none">${pill(d.lvl === 'high' ? 'high' : 'medium', d.lvl === 'high' ? 'Tinggi' : 'Sedang (diturunkan dokter)')}</span></div><dl class="kv" style="margin-top:8px"><dt>TB/U (HAZ)</dt><dd>−3,12</dd><dt>BB/TB (WHZ)</dt><dd>−0,84</dd><dt>Model</dt><dd>P 0,31 · sedang</dd><dt>Dinaikkan oleh</dt><dd>TB/U &lt; −2 SD</dd></dl></div>
    <div class="c"><h5>Keputusan</h5>${kad ? '<p style="font-size:14px;margin:0 0 8px;color:#c46a10;font-weight:700">ℹ️ Hanya dokter atau petugas kesehatan yang bisa menurunkan hasil risiko tinggi.</p>' : ''}<button class="ab ghost" type="button" data-a="keep" ${kad ? 'disabled' : ''}>Konfirmasi risiko tinggi</button><label class="fld" style="margin-top:10px">Alasan menurunkan<input id="dr-why" data-k="dr.why" value="${esc(d.why)}" ${kad ? 'disabled' : ''} placeholder="Contoh: ukur ulang di Puskesmas, TB/U −1,6"></label><button class="ab" type="button" data-a="lower" ${kad ? 'disabled' : ''}>Turunkan ke sedang</button></div>
    <div class="c"><h5>Catatan klinis</h5><textarea id="dr-note" rows="3" style="width:100%;border:1.5px solid #e1def0;border-radius:12px;padding:10px;font-size:16px" ${kad ? 'disabled' : ''}>Ukur ulang dengan alat Puskesmas. Cek infeksi, beri PMT, kontrol 2 minggu.</textarea><button class="ab" type="button" data-a="save" ${kad ? 'disabled' : ''}>Simpan</button>${d.saved ? '<p class="mut">✓ Tersimpan · Dr. Yohana, hari ini</p>' : ''}</div>`; },
  act(a, v) { const d = st.dr; if (a === 'as') { d.as = v; if (v === 'kader') tick('dr_kader'); R(); }
    if (a === 'lower') { if (!(d.why || '').trim()) { toast('Tulis alasan dulu.'); return; } d.lvl = 'medium'; tick('dr_lower'); R(); toast('Diturunkan ke sedang. Dicatat dengan nama dan alasan.'); }
    if (a === 'keep') { d.lvl = 'high'; R(); } if (a === 'save') { d.saved = true; tick('dr_save'); R(); } }
},
/* 19 */ { id: 'locker', grp: 'Logistics', tab: 'ibu:3', at: 'Paket gizi', who: 'Mother at the N.E.X.U.S. locker',
  title: 'N.E.X.U.S. smart locker pickup', lead: 'An approved package is reserved in the posyandu locker nearest the family. The mother gets a QR code and a six-digit backup code valid for three days, and opens her door herself, whenever she can get there.',
  tasks: [['l_wrong', 'Type a wrong code on the locker keypad'], ['l_code', 'Type the right six-digit code and open the door'], ['l_qr', 'Or tap “Pindai QR” to open it with the QR code']],
  hood: '<p>Packages come from locker stock when it is near (under 12 km) and has enough, otherwise from a hub by courier. The locker logic (reservation, codes, expiry, stock) is built and tested; the physical locker is simulated.</p><p>Drones are a future innovation, only after flight approval and an environmental assessment.</p>',
  ask: '<strong>Why a locker and not the Kader?</strong>Families collect when they can, Kaders do not carry stock, and every pickup is recorded against a code, so supplies reach the child they were approved for.',
  shots: ['logistics'],
  render() { const l = st.l; return `<div class="c" style="box-shadow:inset 0 0 0 2px #5b4cdb"><div class="row" style="justify-content:space-between"><h5 style="margin:0">Untuk Budi</h5><span style="flex:none" class="pill p-high">Butuh tindak lanjut</span></div><div style="font-size:14px;margin:8px 0">1× Oralit + Zinc<br>2× Paket PMT biskuit (7 hari)<br>1× Bubuk daun kelor 100 g</div><span class="mut">Gratis · 📍 Loker Posyandu Baa · pintu 4</span>${qrSvg(+l.code)}<div class="code">${l.code}</div><p class="mut" style="text-align:center;margin:4px 0 0">Tunjukkan QR ini di loker<br>⏰ Berlaku sampai ${esc(fmtDate(l.until))}</p></div>
    <div class="c"><h5>Di loker · Loker Posyandu Baa</h5><div class="locker">${[1, 2, 3, 4, 5, 6].map(i => `<div class="${i === 4 ? (l.open ? 'open' : 'me') : ''}">${i === 4 ? (l.open ? 'TERBUKA' : 'Pintu 4') : i}</div>`).join('')}</div>
    <div style="font-size:26px;font-weight:800;letter-spacing:.3em;text-align:center;min-height:40px;color:${l.err ? '#c9343a' : '#1f2340'}">${(l.typed + '······').slice(0, 6)}</div>${l.err ? '<p style="text-align:center;color:#c9343a;font-weight:700;margin:0 0 6px">Kode salah. Coba lagi.</p>' : ''}
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '⌫'].map(k => `<button type="button" data-a="key:${k}">${k}</button>`).join('')}</div><button class="ab ghost" type="button" data-a="qr">Pindai QR orang tua</button>${l.open ? '<button class="ab" type="button" data-a="reset">Tutup pintu dan ulangi</button>' : ''}</div>`; },
  act(a, v) { const l = st.l;
    if (a === 'key') { if (l.open) return; if (v === 'C') l.typed = ''; else if (v === '⌫') l.typed = l.typed.slice(0, -1); else if (l.typed.length < 6) l.typed += v; l.err = false;
      if (l.typed.length === 6) { if (l.typed === l.code) { l.open = true; tick('l_code'); toast('Pintu 4 terbuka. Ambil paket lalu tutup pintu.'); } else { l.err = true; l.typed = ''; tick('l_wrong'); } } R(); }
    if (a === 'qr') { l.open = true; l.typed = l.code; tick('l_qr'); R(); toast('QR cocok. Pintu 4 terbuka.'); } if (a === 'reset') { l.open = false; l.typed = ''; R(); } }
},
/* 20 */ { id: 'fhir', grp: 'Logistics', tab: 'none', at: 'Portal Puskesmas (demo)', who: 'Midwife at the Puskesmas',
  title: 'Puskesmas data exchange with HL7 FHIR', lead: 'A mother shows one family code at the Puskesmas. The midwife records the antenatal visit, or a child’s vaccine, in a portal, and it comes back into the family’s app as a FHIR resource, so nobody types the same numbers twice.',
  tasks: [['x_hb', 'Enter Hb below 11 g/dL in the portal'], ['x_send', 'Send the visit and see the FHIR resource and the mother’s app update'], ['x_imm', 'Switch to child immunisation and send a vaccine with the same family code']],
  hood: '<p>HL7 FHIR is the standard behind SATUSEHAT. The prototype has a demonstration portal; a live SATUSEHAT link needs registration and terminology mapping, which the literature names as the main practical obstacles.</p><p>Codes shown here use LOINC for haemoglobin, blood pressure and fetal heart rate. A vaccine is a FHIR <code>Immunization</code>; the child’s birth date on the Patient picks the child under the family code.</p>',
  ask: '<strong>Is this connected to SATUSEHAT?</strong>No. It is a demonstration in the same standard, so the step to SATUSEHAT is configuration and approval, not a redesign.',
  shots: ['fhir'],
  render() { const x = st.x; const res = { resourceType: 'Bundle', type: 'collection', entry: [
      { resource: { resourceType: 'Encounter', status: 'finished', class: { code: 'AMB' }, type: [{ text: 'Kunjungan antenatal ' + x.k }], subject: { reference: 'Patient/NS-7KQ2MP' } } },
      { resource: { resourceType: 'Observation', status: 'final', code: { coding: [{ system: 'http://loinc.org', code: '718-7', display: 'Hemoglobin [Mass/volume] in Blood' }] }, valueQuantity: { value: +x.hb, unit: 'g/dL' } } },
      { resource: { resourceType: 'Observation', status: 'final', code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }] }, component: [{ code: { text: 'Sistolik' }, valueQuantity: { value: +x.sys, unit: 'mmHg' } }, { code: { text: 'Diastolik' }, valueQuantity: { value: +x.dia, unit: 'mmHg' } }] } },
      { resource: { resourceType: 'Observation', status: 'final', code: { coding: [{ system: 'http://loinc.org', code: '55283-6', display: 'Fetal heart rate' }] }, valueQuantity: { value: +x.djj, unit: '/min' } } }] };
    const head = `<div class="c"><h5>Kode keluarga Ibu Maria</h5><div class="row"><div style="flex:none;width:96px">${qrSvg(74).replace('class="qr"', 'class="qr" style="width:88px;height:88px;margin:0"')}</div><div><div style="font-size:24px;font-weight:800;letter-spacing:.08em">NS-7KQ2MP</div><span class="mut">Satu kode untuk kehamilan dan semua anak</span></div></div></div>${seg([['anc', 'Periksa hamil'], ['imm', 'Imunisasi anak']], x.mode, 'mode')}`;
    if (x.mode === 'imm') { const kids = { budi: ['Budi', '2024-06-14', ['PCV 3', 'Campak-Rubela 2', 'DPT-HB-Hib lanjutan']], adel: ['Adel', '2025-04-22', ['Campak-Rubela 2', 'DPT-HB-Hib lanjutan']] }, k = kids[x.kid];
      const imm = { resourceType: 'Bundle', type: 'collection', entry: [
        { fullUrl: 'urn:uuid:p1', resource: { resourceType: 'Patient', identifier: [{ system: 'https://nutrisense.id/fhir/link-code', value: 'NS-7KQ2MP' }], name: [{ text: k[0] }], birthDate: k[1] } },
        { resource: { resourceType: 'Immunization', id: 'SIMPUS-OSP-IMM-0412', status: 'completed', vaccineCode: { text: x.vax }, patient: { reference: 'urn:uuid:p1' }, occurrenceDateTime: new Date().toISOString().slice(0, 10), performer: [{ actor: { display: 'Bidan Ani' } }] } }] };
      return `${head}<div class="c" style="background:#f6f8fb;margin-top:10px" id="x-imm"><h5>Puskesmas Oesapa · Bidan Ani</h5><p class="mut" style="margin:0 0 4px">Anak yang mana?</p>${seg([['budi', 'Budi · lahir 14 Jun 2024'], ['adel', 'Adel · lahir 22 Apr 2025']], x.kid, 'kid')}<p class="mut" style="margin:8px 0 4px">Vaksin yang diberikan</p>${seg(k[2].map(v => [v, v]), k[2].includes(x.vax) ? x.vax : k[2][0], 'vax')}<button class="ab" type="button" data-a="sendimm">Kirim ke Buku KIA</button></div>
      ${x.immSent ? `<div class="c"><h5>Resource FHIR yang dikirim</h5><pre class="json">${esc(JSON.stringify(imm, null, 1))}</pre></div><div class="c" style="background:#e9f7ef"><b style="color:#1f8a57">Di Buku KIA ${esc(k[0])}</b><p style="margin:4px 0 0;font-size:14px">✓ ${esc(x.vax)} · <span style="color:#2a6fd6">🏥 dari Puskesmas Oesapa · otomatis</span>. Ibu Maria mendapat notifikasi; tidak ada yang mencentang.</p></div>` : ''}`; }
    return `${head}
    <div class="c" style="background:#f6f8fb"><h5>Puskesmas Oesapa · Bidan Ani</h5>${seg([['K4', 'K4'], ['K5', 'K5'], ['K6', 'K6']], x.k, 'k')}<div class="row"><label class="fld">Berat (kg)<input id="x-w" type="number" step="0.1" data-k="x.w" value="${x.w}"></label><label class="fld">Hb (g/dL)<input id="x-hb" type="number" step="0.1" data-k="x.hb" value="${x.hb}"></label></div><div class="row"><label class="fld">Sistolik<input id="x-sys" type="number" data-k="x.sys" value="${x.sys}"></label><label class="fld">Diastolik<input id="x-dia" type="number" data-k="x.dia" value="${x.dia}"></label><label class="fld">DJJ<input id="x-djj" type="number" data-k="x.djj" value="${x.djj}"></label></div><button class="ab" type="button" data-a="send">Kirim ke NutriSense</button></div>
    ${x.sent ? `<div class="c"><h5>Resource FHIR yang dikirim</h5><pre class="json">${esc(JSON.stringify(res, null, 1))}</pre></div><div class="c" style="background:#e9f7ef"><b style="color:#1f8a57">Di aplikasi Ibu Maria</b><p style="margin:4px 0 0;font-size:14px">✓ ${esc(x.k)} tercatat dari Puskesmas Oesapa. Hb ${esc(x.hb)} g/dL${+x.hb < 11 ? ' · <b style="color:#c9343a">anemia: tablet tambah darah disiapkan</b>' : ''}. TD ${esc(x.sys)}/${esc(x.dia)}${+x.sys >= 140 || +x.dia >= 90 ? ' · <b style="color:#c9343a">tekanan darah tinggi</b>' : ''}.</p></div>` : ''}`; },
  act(a, v) { const x = st.x; if (a === 'mode') { x.mode = v; R(); } if (a === 'kid') { x.kid = v; x.immSent = false; R(); } if (a === 'vax') { x.vax = v; x.immSent = false; R(); }
    if (a === 'sendimm') { const opts = { budi: ['PCV 3', 'Campak-Rubela 2', 'DPT-HB-Hib lanjutan'], adel: ['Campak-Rubela 2', 'DPT-HB-Hib lanjutan'] }[x.kid]; if (!opts.includes(x.vax)) x.vax = opts[0]; x.immSent = true; tick('x_imm'); R(); $('app').scrollTop = 99999; }
    if (a === 'k') { x.k = v; R(); } if (a === 'send') { x.sent = true; if (+x.hb < 11) tick('x_hb'); tick('x_send'); R(); $('app').scrollTop = 99999; } },
  onk() { st.x.sent = false; st.x.immSent = false; }
},
/* 21 */ { id: 'impact', grp: 'Evidence', tab: 'none', at: 'Hasil simulasi', who: 'Thesis Section 5.3.7',
  title: 'Is it better than what posyandu do now?', lead: 'Not an app screen: this is the simulation from Section 5.3.7 on the same synthetic children. When records are correct NutriSense adds almost nothing. When records miss children, as NTT’s survey and routine figures suggest they do, it finds many more.',
  tasks: [['c_ok', 'Pick a “catatan benar” setting and see the gain is about 0.2 a month'], ['c_gap', 'Pick the NTT routine–survey gap and see 56% become 100%']],
  hood: '<p>1,000 runs per setting, 12 months, seed 42. Current practice follows up a child stunted at the last measurement or with 2T; NutriSense follows every medium or high child under Table 4.9, including the model and the −1 SD band; blanket supply feeds every child (84 packages a month).</p><p>The measurement error is a fixed shift (0.43 SD from Toraja Utara, 0.69 SD for the NTT gap) and the model is a stand-in with AUC 0.70. A field comparison is the next step.</p>',
  ask: '<strong>Why not just give every child food?</strong>Blanket supply needs 84 packages a month for one posyandu. NutriSense uses 44 to 62% of that and still flags at least 97% of stunted children, and it sends them to a health worker, not only to food.',
  shots: [],
  render() { const c = st.c, s = CMP[c.set];
    return `<div class="c" style="background:#fff8e6"><b>Bukan layar aplikasi.</b><span class="mut"> Hasil simulasi Bab 5.3.7 (Tabel 5.9 dan 5.10), 42 anak sintetis per posyandu.</span></div>
    <div class="c"><h5>Kondisi</h5>${CMP.map((x, i) => `<button class="tile cm ${c.set === i ? 'on' : ''}" type="button" data-a="set:${i}">${esc(x[0])}</button>`).join('')}</div>
    <div class="c"><h5>Anak stunting yang ditindaklanjuti</h5><div class="cmpbar"><span>Sekarang</span><div class="gbar"><i style="width:${s[2]}%;background:#9aa0b8"></i></div><b>${s[2]}%</b></div><div class="cmpbar"><span>NutriSense</span><div class="gbar"><i style="width:${s[3]}%;background:#5b4cdb"></i></div><b>${s[3]}%</b></div><p style="margin:8px 0 0;font-size:15px"><b style="font-size:26px;color:#5b4cdb">+${s[4]}</b> anak stunting lebih banyak ditemukan per bulan</p></div>
    <div class="c"><h5>Paket per bulan</h5><div class="cmpbar"><span>Sekarang</span><div class="gbar"><i style="width:${s[5] / 84 * 100}%;background:#9aa0b8"></i></div><b>${s[5]}</b></div><div class="cmpbar"><span>NutriSense</span><div class="gbar"><i style="width:${s[6] / 84 * 100}%;background:#5b4cdb"></i></div><b>${s[6]}</b></div><div class="cmpbar"><span>Semua anak</span><div class="gbar"><i style="width:100%;background:#e5484d"></i></div><b>84</b></div><p class="mut">NutriSense memakai ${Math.round(s[6] / 84 * 100)}% paket dibanding memberi semua anak.</p></div>`; },
  act(a, v) { st.c.set = +v; if (+v <= 1) tick('c_ok'); if (+v === 4) tick('c_gap'); R(); }
}
];

/* ---------- tour engine (Handoff-style: welcome, guided steps with spotlight + coach, quick tour, explore, end) ---------- */
const CH = { Start: 'Start', Family: 'Family app', Pregnancy: 'Pregnancy', 'Health workers': 'Health workers', Logistics: 'Logistics & data', Evidence: 'Evidence' };
const SPOT = {
  ro_pick: ['[data-a="role:ibu"]'],
  su_req: ['.c:has([data-a^="c:"])'], su_done: ['[data-a="make"]'],
  m_pos: ['#app .seg', () => { st.m.step = 1; }], m_guide: ['#app .c', () => { st.m.step = 2; }], m_stunt: ['label:has(#m-h)', () => { st.m.step = 3; }], m_staff: ['.c:has([data-a="staff"])', () => { st.m.step = 4; }],
  g_2t: ['#g-wt'], g_fix: ['label:has(#g-w)'], g_line: ['#g-ch'],
  r_empty: ['.c:has([data-a="pre:kosong"])'], r_high: ['#r-out'], r_low: ['#r-out'], r_why: ['#r-why'],
  t_raise: ['.c:has([data-a^="model:"])'], t_em: ['.sw:has([data-a="dang"])'], t_keep: ['#t-out'], t_nopkg: ['#t-out'],
  s_tile: ['.danger'], s_infant: ['#app .seg'], s_text: ['.c:has(#s-txt)'], s_guide: ['.c:has([data-a^="sy:"])'],
  n_listen: ['[data-a="speak"]'], n_ask: ['.c:has([data-a^="q:"])'], n_danger: ['.row:has(#n-in)'],
  f_add: ['#app > .c:nth-child(2)'], f_mdd: ['#app > .c:first-child'], f_tip: ['#f-tip'],
  sc_photo: ['[data-a="cam"]', () => { st.sc.ph = 'start'; }], sc_best: ['[data-a="find"]', () => scPrep('check')], sc_open: ['#sc-best', () => scPrep('results')],
  sc_log: ['[data-a="log"]', () => scPrep('cook')], sc_age: ['#app .seg', () => { if (!['check', 'results'].includes(st.sc.ph)) scPrep('check'); }],
  rc_age: ['#app .seg', () => { st.rc.open = null; }], rc_open: ['.rgrid', () => { st.rc.open = null; }], rc_ai: ['.rgrid', () => { st.rc.open = null; st.rc.age = 'all'; }],
  ki_mark: ['#ki-imm', () => { st.ki.tab = 'kia'; }], ki_all: ['#ki-bulk', () => { st.ki.tab = 'kia'; st.ki.age = 19; st.ki.given = { imm_0: 1, imm_1: 1, imm_2: 1, imm_3: 1, imm_4: 1 }; }], ki_sync: ['#ki-sync', () => { st.ki.tab = 'kia'; st.ki.age = 10; }], ki_dev: ['#ki-motor', () => { st.ki.tab = 'dev'; }], ki_asi: ['#ki-asi', () => { st.ki.tab = 'asi'; }],
  bp_plan: ['#bp-plan'], bp_born: ['#bp-birth'], bp_lbw: ['#bp-birth'],
  p_kek: ['label:has(#p-muac)'], p_high: ['#p-out'], p_ok: ['.c:has([data-a^="k:"])'], p_ttd: ['.c:has([data-a="ttd"])'],
  o_off: ['.sw:has([data-a="sig"])'], o_rep: ['.danger', () => { st.o.on = false; }], o_sync: ['.sw:has([data-a="sig"])'],
  o_kader: ['#o-kader', () => { if (!st.o.sent.length) st.o.sent.push({ t: 'Gerakan bayi berkurang', at: 'Dilaporkan tadi' }); }],
  k_open: ['#app .list', () => { st.k.open = null; }], k_note: ['.c:has(#k-note)', () => { st.k.open = st.k.open || 'budi'; }], k_done: ['[data-a="fin"]', () => { st.k.open = st.k.open || 'budi'; }],
  d_map: ['.heat', () => { st.d.tab = 'map'; }], d_ok: ['.c:has([data-a="ok"])', () => { st.d.tab = 'req'; }], d_model: ['#app .seg', () => { st.d.tab = 'map'; }],
  dr_kader: ['#app .seg'], dr_lower: ['.c:has(#dr-why)', () => { st.dr.as = 'dokter'; }], dr_save: ['.c:has(#dr-note)', () => { st.dr.as = 'dokter'; }],
  l_wrong: ['.pad'], l_code: ['.c:has(.pad)'], l_qr: ['[data-a="qr"]'],
  x_hb: ['label:has(#x-hb)', () => { st.x.mode = 'anc'; }], x_send: ['[data-a="send"]', () => { st.x.mode = 'anc'; }], x_imm: ['#x-imm', () => { st.x.mode = 'imm'; }],
  c_ok: ['.c:has([data-a^="set:"])'], c_gap: ['.c:has([data-a^="set:"])']
};
function scPrep(ph) { const s = st.sc; if (!s.have.length) { s.have = [...STOPS.find(x => x.id === 'scan').PHOTO]; s.photo = true; } if (s.age < 6) s.age = 12;
  if (ph === 'cook' && !(s.ph === 'cook' && s.open)) s.open = kitchenResult(s.have, s.age).best.r.k; if (ph !== 'cook' || s.ph !== 'cook') s.ph = ph; }
const STEPS = []; STOPS.forEach((s, si) => s.tasks.forEach(([id, txt], ti) => STEPS.push({ si, id, txt, first: ti === 0 })));
/* The guided demo: one or two key steps per feature, all 21 features, about 20 seconds a step, so it fits in 10 minutes (about 9).
   Every other step stays in explore mode (and in the step menu as an extra). */
const TOUR = ['ro_pick', 'su_req', 'm_stunt', 'g_2t', 'r_empty', 't_raise', 's_tile', 'n_ask', 'f_mdd',
  'sc_photo', 'sc_best', 'sc_open', 'rc_open', 'ki_all', 'ki_sync', 'p_high', 'bp_born', 'o_rep', 'o_kader', 'k_open', 'd_map', 'd_ok',
  'dr_lower', 'l_code', 'x_imm', 'c_gap'].map(id => STEPS.findIndex(x => x.id === id));
const tourAt = si => 'tour-' + (TOUR.findIndex(i => STEPS[i].si === si) + 1);
const QUICK = ['m_stunt', 'g_2t', 'r_empty', 't_raise', 's_infant', 'p_high', 'k_open', 'd_ok', 'l_code', 'c_gap'].map(id => STEPS.findIndex(x => x.id === id));
let cur = 0, mode = 'welcome', pos = 0, rendered = -1;
const ROLEOF = s => s.who;

function R() { const s = STOPS[cur], b = $('app'), y = b.scrollTop; b.innerHTML = s.render(); if (s.upd) s.upd(); b.scrollTop = y; requestAnimationFrame(spot); }
function paintTabs() { const s = STOPS[cur], [role, on] = s.tab.split(':'); $('tabs').innerHTML = (TABS[role] || []).map(([ic, t], i) => `<span class="${String(i) === on ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[ic]}</svg>${t}</span>`).join(''); $('tabs').style.display = role === 'none' ? 'none' : 'flex'; }
const allTasks = () => STOPS.flatMap(s => s.tasks.map(t => t[0]));
function paintMeter() {}
function paintStops() { if (!$('menu').hidden) menu(true); }
function paintGuide() { coach(); }
function setStop(i) { if (i === cur && rendered === i) return; if (STOPS[cur].leave) STOPS[cur].leave(); cur = i; rendered = i; const s = STOPS[cur]; $('atitle').textContent = s.at; paintTabs(); $('app').scrollTop = 0; }
const seq = () => mode === 'quick' ? QUICK : TOUR;

/* routing: #welcome · #tour-N · #quick-N · #explore-<stop id> · #end (plain #names only) */
function route() {
  const h = location.hash.slice(1); let m;
  if (mode === 'story' && !/^story/.test(h)) sLeave();
  if ((m = h.match(/^story(?:-(\d+|end))?$/))) { if (mode !== 'story') sEnter(); mode = 'story'; document.body.dataset.mode = mode; storyGo(m[1] === 'end' ? 'end' : +(m[1] || 0)); fit(); return; }
  if ((m = h.match(/^(tour|quick)-(\d+)$/))) { mode = m[1]; pos = Math.min(Math.max(+m[2], 1), seq().length) - 1; const stp = STEPS[seq()[pos]]; setStop(stp.si); const p = SPOT[stp.id] && SPOT[stp.id][1]; if (p) p(); R(); scrollToTarget(); }
  else if ((m = h.match(/^explore-([a-z]+)$/)) && STOPS.some(s => s.id === m[1])) { mode = 'explore'; setStop(STOPS.findIndex(s => s.id === m[1])); R(); }
  else if (h === 'end') { mode = 'end'; setStop(STOPS.length - 1); R(); }
  else if (STOPS.some(s => s.id === h)) { location.replace('#explore-' + h); return; }
  else { mode = 'welcome'; setStop(0); R(); }
  document.body.dataset.mode = mode;
  document.querySelectorAll('.nav [data-nav]').forEach(b => b.classList.toggle('on', b.dataset.k === (mode === 'end' ? 'tour' : mode)));
  $('prog').style.width = mode === 'tour' || mode === 'quick' ? ((pos + 1) / seq().length * 100) + '%' : mode === 'end' ? '100%' : '0';
  
  coach(); fit(); menu(false);
}
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };

function target() { if (mode !== 'tour' && mode !== 'quick') return null; const stp = STEPS[seq()[pos]], sel = SPOT[stp.id]; if (!sel) return null; try { return $('app').querySelector(sel[0]); } catch (e) { return null; } }
function scale() { const s = $('scr'); return s.getBoundingClientRect().width / s.offsetWidth || 1; }
function scrollToTarget() { requestAnimationFrame(() => { const t = target(), a = $('app'); if (!t) return; const k = scale(), tr = t.getBoundingClientRect(), ar = a.getBoundingClientRect(); if (tr.top < ar.top + 8 || tr.bottom > ar.bottom - 8) a.scrollTop += (tr.top - ar.top) / k - 24; spot(); }); }
function spot() {
  const el = $('spot'), t = target(), s = $('scr'), tag = $('stag');
  if (!t) { el.hidden = true; tag.hidden = true; return; }
  const k = scale(), sr = s.getBoundingClientRect(), tr = t.getBoundingClientRect(), ar = $('app').getBoundingClientRect();
  let top = (Math.max(tr.top, ar.top) - sr.top) / k - 6, bot = (Math.min(tr.bottom, ar.bottom) - sr.top) / k + 6;
  if (bot - top < 24) { el.hidden = true; tag.hidden = true; return; }
  const left = (tr.left - sr.left) / k - 6, w = tr.width / k + 12;
  el.hidden = false; Object.assign(el.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: bot - top + 'px' });
  tag.hidden = false; tag.style.left = Math.max(10, left) + 'px'; tag.style.top = (top > 120 ? top - 34 : bot + 8) + 'px';
}
const wide = () => innerWidth >= 900;
function fit() {
  const r = $('stage').getBoundingClientRect(), f = $('fit'), c = $('coach');
  const W = 416, H = 868; let k, x, y;
  if (wide()) { const pw = mode === 'story' ? Math.min(r.width * .5, 900) : c.offsetWidth + 2 * 24; const aw = r.width - pw - 24; k = Math.min((r.height - (mode === 'story' ? 110 : 32)) / H, aw / W, mode === 'story' ? 1.12 : 1.3); x = pw + (aw - W * k) / 2; y = (r.height - H * k) / 2; }
  else { const ch = c.offsetHeight || 220; k = Math.min((r.height - ch - 20) / H, (r.width - 16) / W, 1); x = (r.width - W * k) / 2; y = 8; }
  f.style.transform = `translate(${x}px,${y}px) scale(${k})`;
  requestAnimationFrame(spot);
}
function placeCoach() {}

const PITCH = {
  roles: ['One app for four people: mothers, Kaders, health officers and doctors. Each sees only their part.', '4 roles', 'sharing one record per child'],
  signup: ['Nothing about the child is saved until the mother agrees, and each kind of sharing is its own switch.', '4 switches', 'consent first, 2 of them required'],
  measure: ['A picture guide helps the mother measure, and the WHO engine turns the numbers into plain words.', 'r = 0.988', 'match with 39,853 real posyandu records'],
  growth: ['Every weighing is kept, so the app spots a child who stops gaining weight twice in a row (2T).', '2T', 'two weighings without gain means refer'],
  risk: ['It asks about the family, not the child’s height, so it can flag risk before the child is ever measured.', 'AUC 0.727', 'in a province the model never saw'],
  triage: ['The measured rules can raise the model’s level but never lower it, then the app says exactly what to do.', 'Only up', 'rules never lower a risk level'],
  symptom: ['Danger signs come first, one tap shows where to go now, and the list changes with the child’s age.', '13 signs', '6 added after clinical feedback'],
  nuri: ['Next steps are ordered by urgency and can be read aloud; Nuri answers feeding questions and catches danger signs.', 'Read aloud', 'for mothers who prefer listening'],
  meals: ['Meals are logged by food group using NTT foods, counting toward the WHO target for a varied diet.', '5 of 8', 'food groups a day (WHO)'],
  scan: ['A photo of the kitchen becomes the most nutritious easy dish for the child’s age, with what to buy and the recipe.', '40 recipes', 'each with a picture of the dish'],
  recipes: ['Every dish uses everyday NTT foods and comes with a labelled picture, so the mother knows what she is aiming for.', '34 + 6', 'free-licence photos + AI pictures'],
  kia: ['The Buku KIA on the phone: immunisation dates, milestones with play ideas, and a daily breastfeeding tick.', '8 visits', 'of immunisation, birth to 18 months'],
  preg: ['A thin arm (KEK) or low haemoglobin raises the mother’s level; both together make her high priority.', '28%', 'of pregnant women in NTT have KEK'],
  birth: ['The birth plan is ready before labour, and the baby’s record starts from the birth weight on day one.', '< 2.5 kg', 'low birth weight is flagged'],
  offline: ['With no signal, the call buttons come first and the report sends itself when the signal returns.', 'No signal', 'still reports danger'],
  kader: ['The Kader starts with the most urgent child, sees why, and records the visit.', '≈7 visits', 'per Kader a month (simulation)'],
  office: ['The health office sees every district, approves food packages and checks how the model performs.', '56.8%', 'stunting in Timor Tengah Selatan'],
  doctor: ['Only a doctor or health officer can lower a high result, and the change is logged with a reason.', 'Logged', 'who lowered it, and why'],
  locker: ['Approved packages wait in the posyandu locker; the mother opens it with a QR or six-digit code.', '3 days', 'to collect the package'],
  fhir: ['A Puskesmas visit flows back into the mother’s app in HL7 FHIR, the standard behind SATUSEHAT.', 'HL7 FHIR', 'no double typing'],
  impact: ['When routine records miss children, NutriSense finds many more, using about half the food of feeding everyone.', '+7.3', 'stunted children found a month (NTT gap)']
};
const keyBox = s => { const p = PITCH[s.id]; return p ? `<div class="key"><b>${esc(p[1])}</b><span>${esc(p[2])}</span></div>` : ''; };
const chapIdx = s => Object.keys(CH).indexOf(s.grp);
function paintChapters() {
  const s = STOPS[cur], on = mode === 'welcome' ? -1 : mode === 'end' ? 99 : chapIdx(s);
  $('chaps').innerHTML = Object.entries(CH).map(([g, n], i) => { const first = STOPS.findIndex(x => x.grp === g); return `<button class="${i === on ? 'on' : i < on ? 'past' : ''}" data-nav="${mode === 'explore' ? 'explore-' + STOPS[first].id : tourAt(first)}"><i>${i + 1}</i>${esc(n)}</button>`; }).join('');
}
/* left panel */
function coach() {
  const c = $('cbody'), s = STOPS[cur]; let h = '';
  paintChapters();
  if (mode === 'welcome') {
    h = `<p class="eyebrow">Thesis prototype demo</p><h2 class="t1">NutriSense &amp; N.E.X.U.S.</h2>
      <p class="lead">Finds children at risk of stunting early, tells Kaders what to do next, and links that decision to a food package in a smart locker.</p>
      <div class="who">${[['Mother', 'measures, checks symptoms, plans meals'], ['Kader', 'visits the most urgent children first'], ['Health office', 'sees the map, approves supplies'], ['Doctor', 'reviews referrals']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>
      <p class="small">The phone is a working copy of the app: real WHO growth engine, real risk model, real triage rules, demo data.</p>
      <div class="nav2 col"><button class="btn big story" data-nav="story"><span class="play">▶</span>Watch the story <span class="sub">Budi’s case, start to finish · 3 min</span></button><button class="btn big" data-nav="tour-1">Start the demo <span class="sub">All ${STOPS.length} features · ${TOUR.length} steps · about 9 min</span></button><button class="btn o" data-nav="quick-1">Quick demo <span class="sub">${QUICK.length} steps · 5 min</span></button></div>`;
  } else if (mode === 'end') {
    h = `<p class="eyebrow">End of demo</p><h2 class="t1">That is the whole system.</h2>
      <p class="lead">One chain from a measurement to a food package, with a health worker deciding at every step.</p>
      <div class="split"><div><b>Built and tested</b><span>App, WHO engine, risk model, triage rules, Kader, health office and doctor views, locker logic, FHIR demo portal</span></div><div><b>Simulated</b><span>Physical locker, posyandu population, Puskesmas link. Drones are future work.</span></div></div>
      <div class="nav2 col"><button class="btn" data-nav="tour-1">Restart the demo</button><button class="btn o" data-nav="explore-roles">Explore freely</button></div>`;
  } else {
    const tour = mode !== 'explore', q = seq(), stp = tour ? STEPS[q[pos]] : null, mine = tour ? q.map(i => STEPS[i]).filter(x => x.si === cur) : STEPS.filter(x => x.si === cur), k = tour ? mine.findIndex(x => x.id === stp.id) : -1;
    const ok = tour && !!done[stp.id], last = tour && pos + 1 >= q.length;
    h = `<p class="eyebrow">Feature ${cur + 1} of ${STOPS.length} · ${esc(CH[s.grp])} · ${esc(s.who)}</p><h2 class="t1">${esc(s.title)}</h2>
      <p class="lead">${esc(PITCH[s.id] ? PITCH[s.id][0] : s.lead)}</p>${keyBox(s)}`;
    if (tour) h += `<div class="try ${ok ? 'ok' : ''}"><div class="trh"><span>${ok ? 'Done' : 'Try it in the phone'}</span><span class="dots">${mine.map((x, i) => `<i class="${i === k ? 'on' : done[x.id] ? 'dn' : ''}"></i>`).join('')}</span></div><p><b class="ic">${ok ? '✓' : k + 1}</b>${esc(stp.txt)}</p></div>`;
    else h += `<div class="try"><div class="trh"><span>Try it in the phone</span></div><ol class="tl">${s.tasks.map(([id, t]) => `<li class="${done[id] ? 'dn' : ''}">${esc(t)}</li>`).join('')}</ol></div>`;
    h += `<details><summary>Details for questions</summary><div class="hood"><p class="small">${esc(s.lead)}</p>${s.hood}<div class="ask">${s.ask}</div>${s.shots.length ? '<button class="btn o s" data-shots>Real app screens from the thesis</button>' : ''}</div></details>`;
    if (tour) h += `<div class="nav2"><button class="btn o" data-nav="${pos ? mode + '-' + pos : 'welcome'}">← Back</button><span class="count">${pos + 1} / ${q.length}</span><button class="btn ${ok ? 'pulse' : ''}" data-nav="${last ? 'end' : mode + '-' + (pos + 2)}">${last ? 'Finish' : 'Next'} →</button></div>`;
    else h += `<div class="nav2"><button class="btn o" data-nav="explore-${STOPS[(cur + STOPS.length - 1) % STOPS.length].id}">← Previous</button><button class="lnk" data-nav="${tourAt(cur)}">Guide me</button><button class="btn" data-nav="explore-${STOPS[(cur + 1) % STOPS.length].id}">Next feature →</button></div>`;
  }
  c.innerHTML = h; c.scrollTop = 0; requestAnimationFrame(fit);
}

function menu(open) {
  const el = $('menu'); if (!open) { el.hidden = true; return; }
  let h = `<div class="panel"><div class="mhead"><h2 class="big" style="margin:0">All ${STOPS.length} features</h2><button class="icb" data-menu-close aria-label="Close">✕</button></div><p class="mu">Jump anywhere. Numbered steps are the ${TOUR.length}-step demo (about 9 min); the others are extras to try in explore mode. <span class="qk">Q</span> marks the ${QUICK.length}-step quick tour. Feature names open explore mode.</p><div class="mgrid">`;
  Object.entries(CH).forEach(([g, name]) => {
    h += `<div class="mcol"><span class="lab acc">${esc(name)}</span>`;
    STOPS.forEach((s, si) => { if (s.grp !== g) return; h += `<button class="mstop head" data-nav="explore-${s.id}">${esc(s.title.split(':')[0])}</button>`;
      STEPS.forEach((t, i) => { if (t.si !== si) return; const n = TOUR.indexOf(i) + 1; h += `<button class="mstop ${(mode === 'tour' && n && n - 1 === pos) ? 'on' : ''} ${done[t.id] ? 'dn' : ''} ${n ? '' : 'xtra'}" data-nav="${n ? 'tour-' + n : 'explore-' + s.id}"><span class="mono">${n || '+'}</span>${esc(t.txt.length > 64 ? t.txt.slice(0, 62) + '…' : t.txt)}${QUICK.includes(i) ? '<span class="qk">Q</span>' : ''}</button>`; }); });
    h += '</div>';
  });
  el.innerHTML = h + '</div></div>'; el.hidden = false;
}

/* ---------- story mode: a self-playing walk through one child's case, for the panel ---------- */
const ROLES = [['ibu', 'Mother'], ['kader', 'Kader'], ['dinkes', 'Health office'], ['dokter', 'Doctor'], ['loker', 'Locker']];
const BEATS = [
  { stop: 'roles', role: 0, kick: 'Baumata, Kupang · the family', h: 'One app, four people. It starts with Budi’s mother.', sub: 'Mothers, Kaders, health officers and doctors share one record per child. Each sees only their part.', stat: ['4 roles', 'one record per child'],
    prep() {}, async run(p) { await p.wait(500); await p.tap('[data-a="role:ibu"]'); await p.wait(900); } },
  { stop: 'growth', role: 0, kick: 'This month’s weighing', h: 'Budi stops gaining weight.', sub: 'Every weighing is kept. Two weighings in a row without enough gain (2T) is a reason to refer, as in the Buku KIA.', stat: ['2T', 'two weighings without gain'],
    prep() { st.g.w = 11.2; }, async run(p) { await p.wait(400); await p.drag('#g-w', 10.6, 2200); await p.wait(500); await p.look('#g-pill'); await p.wait(700); await p.look('#g-wt'); } },
  { stop: 'risk', role: 0, kick: 'Before anyone measures him', h: 'His family’s answers alone already flag him.', sub: 'The real model from the app, trained on 4,794 children. It never uses the child’s height.', stat: ['AUC 0.727', 'in a province the model never saw'],
    prep() { STOPS.find(s => s.id === 'risk').act('pre', 'kosong'); }, async run(p) { await p.wait(400); await p.look('#r-out'); await p.wait(600); await p.tap('[data-a="pre:tinggi"]'); await p.wait(700); await p.look('#r-out'); await p.wait(500); await p.tap('#r-why summary'); await p.wait(600); } },
  { stop: 'triage', role: 0, kick: 'The rules check the model', h: 'A measurement can only raise his level, never lower it.', sub: 'The model said low. His height says otherwise, so the rules raise him to high and say exactly what to do.', stat: ['Only up', 'rules never lower a risk level'],
    prep() { Object.assign(st.t, { model: 'low', haz: 0, whz: -0.6, muac: 13.4, tt: 'none', dang: false, oed: false, diar: false }); },
    async run(p) { await p.wait(300); await p.look('#t-out'); await p.drag('#t-haz', -2.4, 2400); await p.wait(400); await p.look('#t-out'); } },
  { stop: 'nuri', role: 0, kick: 'Tanya Nuri · the app’s helper', h: 'She asks Nuri in her own words, and Nuri answers calmly.', sub: 'Short, practical feeding advice for everyday worries. A danger sign is caught by rules first and sent straight to the Puskesmas. General guidance, never a diagnosis.', stat: ['Rules first', 'danger signs checked before any answer'],
    prep() { st.n.chat = []; st.n.typing = false; st.n.draft = ''; },
    async run(p) { await p.wait(400); await p.look('#app .c'); await p.wait(400); await p.type('#n-in', 'Anak saya susah makan'); await p.tap('[data-a="send"]', 350); await p.wait(1500); await p.wait(3600);
      await p.type('#n-in', 'Kalau napas cepat bagaimana?'); await p.tap('[data-a="send"]', 350); await p.wait(1600); await p.wait(2600); } },
  { stop: 'symptom', role: 0, kick: 'Saturday night', h: 'Budi is breathing fast. One tap, and the warning is on screen.', sub: 'Danger signs sit at the top in red. The nearest Puskesmas, 119 and the Kader are one tap away.', stat: ['13 signs', 'danger signs, checked first'],
    prep() { Object.assign(st.s, { age: 'b18', open: null }); }, async run(p) { await p.wait(400); await p.tap('[data-a="ds:fast_breathing"]'); await p.wait(1400); await p.look('.sheet [data-a="call:pkm"]'); } },
  { stop: 'scan', role: 0, kick: 'Back home · NutriScan, step 1', h: 'She takes a photo of what is in her kitchen.', sub: 'Nuri looks at the photo and lists the foods it sees: egg, spinach, rice and carrot.', stat: ['4 foods', 'seen in one photo'],
    prep() { Object.assign(st.sc, { ph: 'start', have: [], age: 6, open: null, photo: false }); },
    async run(p) { await p.wait(400); await p.look('.scanbig'); await p.tap('[data-a="cam"]', 500); await p.wait(1700); await p.look('#app .kit'); await p.wait(900); } },
  { stop: 'scan', role: 0, kick: 'NutriScan, step 2', h: 'She checks the list and adds what the photo missed.', sub: 'Anchovies and tempe are in the cupboard, so she taps them, and sets Budi’s age. She always has the last word on what is at home.', stat: ['+2 foods', 'added by hand'],
    prep() { Object.assign(st.sc, { ph: 'check', have: [...STOPS.find(s => s.id === 'scan').PHOTO], age: 6, open: null, photo: true }); },
    async run(p) { await p.wait(500); await p.tap('[data-a="have:ikan_teri"]'); await p.wait(400); await p.tap('[data-a="have:tempe"]'); await p.wait(500); await p.tap('[data-a="age:12"]'); await p.wait(500); await p.look('[data-a="find"]'); } },
  { stop: 'scan', role: 0, kick: 'NutriScan, step 3', h: 'The best dish for his age, what to buy, and the recipe.', sub: 'Dishes are ranked by what is already at home, nutrition for his age, extra cost and cooking time. Then she cooks and logs the meal.', stat: ['40 recipes', 'six of them NTT dishes'],
    prep() { Object.assign(st.sc, { ph: 'check', have: [...STOPS.find(s => s.id === 'scan').PHOTO, 'ikan_teri', 'tempe'], age: 12, open: null, photo: true }); },
    async run(p) { await p.wait(300); await p.tap('[data-a="find"]'); await p.wait(900); await p.look('#sc-best h4'); await p.wait(500); await p.look('#sc-buy'); await p.wait(900); await p.tap('#sc-best [data-a^="open:"]'); await p.wait(1200); await p.look('#app ol.ul'); await p.wait(700); await p.tap('[data-a="log"]'); await p.wait(1400); } },
  { stop: 'kader', role: 1, kick: 'Kader Martha’s phone', h: 'The Kader sees Budi first, and why.', sub: 'Her list is sorted by urgency, each child with the reason in plain words.', stat: ['≈7 visits', 'per Kader a month (simulation)'],
    prep() { Object.assign(st.k, { open: null, done: [] }); }, async run(p) { await p.wait(500); await p.look('#app .list'); await p.wait(500); await p.tap('[data-a="open:budi"]'); await p.wait(900); } },
  { stop: 'office', role: 2, kick: 'District health office', h: 'The health office sees the district and approves his food package.', sub: 'SSGI 2024 figures for 21 NTT districts, and the requests waiting for a decision.', stat: ['56.8%', 'stunting in Timor Tengah Selatan'],
    prep() { Object.assign(st.d, { tab: 'map', dist: null, ok: false, route: 0 }); },
    async run(p) { await p.wait(400); await p.tap('[data-a="dist:Timor Tengah Selatan"]'); await p.wait(900); await p.tap('[data-a="tab:req"]'); await p.wait(600); await p.tap('[data-a="ok"]'); await p.wait(700); } },
  { stop: 'doctor', role: 3, kick: 'Doctor’s review', h: 'Only a doctor can lower a high result, and it is logged.', sub: 'A Kader sees the same case but cannot lower it, so a missed child is never quietly downgraded.', stat: ['Logged', 'who lowered it, and why'],
    prep() { Object.assign(st.dr, { as: 'dokter', lvl: 'high', why: '', saved: false }); }, async run(p) { await p.wait(400); await p.tap('[data-a="as:kader"]'); await p.wait(900); await p.look('[data-a="keep"]'); await p.wait(500); } },
  { stop: 'locker', role: 4, kick: 'N.E.X.U.S. locker, Posyandu Baa', h: 'His mother opens door 4 with her code.', sub: 'The package waits in the locker nearest the family for three days, opened with a QR or a six-digit code.', stat: ['3 days', 'to collect the package'],
    prep() { Object.assign(st.l, { typed: '', open: false, err: false }); }, async run(p) { await p.wait(400); await p.look('.code'); await p.wait(500); for (const d of st.l.code) { await p.tap(`[data-a="key:${d}"]`, 380); } await p.wait(500); await p.look('.locker'); } },
  { stop: 'impact', role: 4, kick: 'Thesis Section 5.3.7 · simulation', h: 'When records miss children, NutriSense finds them.', sub: 'Same synthetic posyandu, 1,000 runs. In the NTT setting it finds every stunted child, with about half the food of feeding everyone.', stat: ['+7.3', 'stunted children found a month'],
    prep() { st.c.set = 0; }, async run(p) { await p.wait(400); await p.tap('[data-a="set:4"]'); await p.wait(1200); } }
];
let sb = -1, sPlay = true, sTok = 0, sTimer = 0, sDone = null, sEl = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function sBuild() {
  if (sEl) return;
  const s = document.createElement('div'); s.id = 'story';
  s.innerHTML = `<div class="s-rail" id="sRail">${ROLES.map(([k, n], i) => `<div class="s-node" data-i="${i}"><i>${i + 1}</i><span>${n}</span></div>`).join('<b class="s-wire"></b>')}<em class="s-packet" id="sPk"></em></div>
    <div class="s-cap" id="sCap"></div>
    <div class="s-ctl"><button class="s-b" id="sPrev" aria-label="Previous">‹</button><button class="s-b s-play" id="sPP" aria-label="Pause">❚❚</button><button class="s-b" id="sNext" aria-label="Next">›</button><div class="s-bar" id="sBar">${BEATS.map((_, i) => `<button data-sb="${i + 1}" aria-label="Scene ${i + 1}"><i></i></button>`).join('')}</div><button class="s-try" id="sTry">Try it yourself</button><button class="s-x" id="sX">Exit</button></div>
    <div class="s-veil" id="sVeil"></div>`;
  $('stage').appendChild(s);
  const f = document.createElement('div'); f.className = 'finger'; f.id = 'finger'; $('scr').appendChild(f);
  s.addEventListener('click', e => { const b = e.target.closest('[data-sb]'); if (b) go('story-' + b.dataset.sb); });
  $('sPrev').onclick = () => go(sb > 0 ? 'story-' + sb : 'story');
  $('sNext').onclick = () => sNext();
  $('sPP').onclick = () => sToggle();
  $('sTry').onclick = () => go('explore-' + (BEATS[Math.max(sb, 0)] || BEATS[0]).stop);
  $('sX').onclick = () => go('welcome');
  sEl = s;
}
function sNext() { go(sb + 1 >= BEATS.length ? 'story-end' : 'story-' + (sb + 2)); }
function sToggle() { sPlay = !sPlay; $('sPP').textContent = sPlay ? '❚❚' : '▶'; $('sPP').setAttribute('aria-label', sPlay ? 'Pause' : 'Play'); if (sPlay && sDone) { const f = sDone; sDone = null; f(); } }
function sEnter() { if (sKeep == null) sKeep = JSON.stringify(done); sBuild(); }
let sKeep = null;
function sLeave() { sTok++; clearTimeout(sTimer); $('finger') && $('finger').classList.remove('on'); if (sKeep != null) { done = JSON.parse(sKeep); try { localStorage.setItem('ns-tour-done', sKeep); } catch (e) {} sKeep = null; } sb = -1; if (sEl) sEl.dataset.b = ''; }
/* the autopilot: moves a finger over the real app and taps, drags and types through the same handlers a person would use */
function sPilot(tok) {
  const alive = () => tok === sTok;
  const el = sel => { try { return $('app').querySelector(sel) || $('scr').querySelector(sel); } catch (e) { return null; } };
  const k = () => scale();
  async function into(e) { const a = $('app'), ar = a.getBoundingClientRect(), r = e.getBoundingClientRect(); if (a.contains(e) && (r.top < ar.top + 30 || r.bottom > ar.bottom - 30)) { a.scrollTo({ top: a.scrollTop + (r.top - ar.top) / k() - 90, behavior: 'smooth' }); await sleep(520); } }
  function at(e, fx = .5, fy = .5) { const s = $('scr').getBoundingClientRect(), r = e.getBoundingClientRect(), f = $('finger'); f.classList.add('on'); f.style.left = (r.left - s.left + r.width * fx) / k() + 'px'; f.style.top = (r.top - s.top + r.height * fy) / k() + 'px'; }
  function ring(e) { const s = $('scr').getBoundingClientRect(), r = e.getBoundingClientRect(), g = document.createElement('div'); g.className = 's-ring'; Object.assign(g.style, { left: (r.left - s.left) / k() - 6 + 'px', top: (r.top - s.top) / k() - 6 + 'px', width: r.width / k() + 12 + 'px', height: r.height / k() + 12 + 'px' }); $('scr').appendChild(g); setTimeout(() => g.remove(), 1600); }
  return {
    wait: async ms => { await sleep(ms); if (!alive()) throw 0; },
    async look(sel) { const e = el(sel); if (!e || !alive()) { if (!alive()) throw 0; return; } await into(e); if (!alive()) throw 0; at(e, .5, .35); ring(e); await sleep(750); if (!alive()) throw 0; },
    async tap(sel, dwell = 650) { const e = el(sel); if (!alive()) throw 0; if (!e) return; await into(e); if (!alive()) throw 0; at(e); await sleep(dwell); if (!alive()) throw 0;
      const f = $('finger'); f.classList.add('down'); const w = document.createElement('span'); w.className = 'rip'; f.appendChild(w); setTimeout(() => w.remove(), 700);
      await sleep(130); f.classList.remove('down'); const t = el(sel); if (!alive()) throw 0; if (t) { if (t.tagName === 'SUMMARY') t.parentElement.open = true; else t.click(); } await sleep(180); },
    async type(sel, text, ms = 62) { const e = el(sel); if (!alive()) throw 0; if (!e) return; await into(e); if (!alive()) throw 0; at(e, .3, .5); await sleep(500); if (!alive()) throw 0;
      e.focus({ preventScroll: true }); e.value = ''; for (const ch of text) { e.value += ch; e.dispatchEvent(new Event('input', { bubbles: true })); await sleep(ms + Math.random() * 40); if (!alive()) throw 0; } await sleep(350); },
    async drag(sel, to, ms = 1800) { const e = el(sel); if (!e || !alive()) { if (!alive()) throw 0; return; } await into(e); const lo = +e.min, hi = +e.max, from = +e.value, pos = v => (v - lo) / (hi - lo);
      at(e, pos(from), .5); await sleep(700); if (!alive()) throw 0; $('finger').classList.add('down'); const t0 = performance.now();
      await new Promise(res => { const step = now => { if (!alive()) return res(); const q = Math.min(1, (now - t0) / ms), ez = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2, st_ = +e.step || .1;
        const v = Math.round((from + (to - from) * ez) / st_) * st_; e.value = v.toFixed(2); e.dispatchEvent(new Event('input', { bubbles: true })); at(e, pos(+e.value), .5); q < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
      $('finger').classList.remove('down'); if (!alive()) throw 0; }
  };
}
function sCount(node, txt) {
  const m = String(txt).match(/^(\D*?)([\d.]+)(.*)$/); if (!m || matchMedia('(prefers-reduced-motion: reduce)').matches) { node.textContent = txt; return; }
  const [, pre, num, post] = m, dec = (num.split('.')[1] || '').length, to = +num, t0 = performance.now(), D = 1100;
  const step = now => { const q = Math.min(1, (now - t0) / D), v = to * (1 - Math.pow(1 - q, 3)); node.textContent = pre + v.toFixed(dec) + post; if (q < 1 && node.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function sCaption(b, i) {
  const c = $('sCap'); c.classList.remove('in'); void c.offsetWidth;
  c.innerHTML = `<p class="s-kick"><span>${String(i + 1).padStart(2, '0')}</span>${esc(b.kick)}</p><h2 class="s-h">${esc(b.h)}</h2><p class="s-sub">${esc(b.sub)}</p><div class="s-stat"><b id="sNum">${esc(b.stat[0])}</b><span>${esc(b.stat[1])}</span></div>`;
  c.classList.add('in'); setTimeout(() => { const n = $('sNum'); if (n) sCount(n, b.stat[0]); }, 350);
}
function sRail(i, from) {
  sEl.querySelectorAll('.s-node').forEach((n, j) => { n.classList.toggle('on', j === i); n.classList.toggle('past', j < i); });
  sEl.querySelectorAll('.s-wire').forEach((w, j) => w.classList.toggle('lit', j < i));
  const pk = $('sPk'), nodes = sEl.querySelectorAll('.s-node'), rr = $('sRail').getBoundingClientRect(), x = j => { const r = nodes[j].querySelector('i').getBoundingClientRect(); return r.left - rr.left + r.width / 2; };
  if (from != null && from !== i) { pk.style.transition = 'none'; pk.style.left = x(from) + 'px'; pk.classList.add('go'); void pk.offsetWidth; pk.style.transition = ''; pk.style.left = x(i) + 'px'; setTimeout(() => pk.classList.remove('go'), 1100); }
}
async function sFlip(swap) {
  const ph = document.querySelector('.phone'); if (matchMedia('(prefers-reduced-motion: reduce)').matches || !ph.animate) { swap(); return; }
  await ph.animate([{ transform: 'perspective(1800px) rotateY(0)' }, { transform: 'perspective(1800px) rotateY(-88deg)' }], { duration: 320, easing: 'cubic-bezier(.5,0,1,.6)' }).finished.catch(() => {});
  swap(); await ph.animate([{ transform: 'perspective(1800px) rotateY(88deg)' }, { transform: 'perspective(1800px) rotateY(0)' }], { duration: 420, easing: 'cubic-bezier(0,.5,.4,1)' }).finished.catch(() => {});
}
function sVeil(kind) {
  const v = $('sVeil');
  if (kind === 'intro') v.innerHTML = `<div class="s-film"><p class="s-l" style="--d:.2s">East Nusa Tenggara, Indonesia.</p><p class="s-l big" style="--d:1.6s">More than one in three young children here is stunted.</p><p class="s-l" style="--d:3.4s">The routine records see fewer than half of them.</p><p class="s-l acc" style="--d:5.2s">Follow one child, Budi, through NutriSense &amp; N.E.X.U.S.</p><p class="s-src" style="--d:5.2s">SKI 2023 and SSGI 2024: survey stunting in NTT 37.0–37.9%; routine e-PPGBM records 15–17%.</p></div>`;
  else v.innerHTML = `<div class="s-film end"><p class="s-l" style="--d:.1s">In the NTT setting, NutriSense finds</p><p class="s-num" style="--d:.4s"><b id="sBig">+7.3</b></p><p class="s-l big" style="--d:.9s">more stunted children every month,</p><p class="s-l" style="--d:1.5s">with about half the food of feeding every child.</p>
    <div class="s-two" style="--d:2.4s"><div><b>Built and tested</b><span>App, WHO growth engine, risk model, triage rules, Kader, health office and doctor views, locker logic</span></div><div><b>Simulated</b><span>Locker hardware, posyandu population, Puskesmas link. Drones are future work.</span></div></div>
    <p class="s-src" style="--d:2.4s">Thesis Section 5.3.7, Tables 5.9 and 5.10: 1,000 simulated runs per scenario, synthetic children.</p>
    <div class="s-end" style="--d:3s"><button class="btn big" data-nav="explore-roles">Try it yourself</button><button class="btn o" data-nav="story">Replay the story</button></div></div>`;
  v.className = 's-veil on ' + kind; if (kind === 'end') setTimeout(() => { const n = $('sBig'); if (n) sCount(n, '+7.3'); }, 500);
}
async function storyGo(n) {
  sBuild(); const tok = ++sTok; clearTimeout(sTimer); sDone = null; const prev = sb, pr = prev >= 0 && BEATS[prev] ? BEATS[prev].role : null;
  sEl.querySelectorAll('[data-sb]').forEach((b, j) => { b.classList.toggle('on', j === n - 1); b.classList.toggle('past', j < n - 1); });
  $('finger').classList.remove('on');
  if (n === 0 || n === 'end') { sb = n === 0 ? -1 : BEATS.length; sEl.dataset.b = n === 0 ? 'intro' : 'end'; sVeil(n === 0 ? 'intro' : 'end'); setStop(STOPS.findIndex(s => s.id === (n === 0 ? 'roles' : 'impact'))); R();
    if (n === 0) { sTimer = setTimeout(function adv() { if (tok !== sTok) return; if (!sPlay) { sDone = adv; return; } go('story-1'); }, 7600); } return; }
  const b = BEATS[n - 1]; sb = n - 1; sEl.dataset.b = 'run'; $('sVeil').className = 's-veil';
  const si = STOPS.findIndex(s => s.id === b.stop), swap = () => { b.prep(); rendered = -1; setStop(si); R(); $('app').scrollTop = 0; };
  sCaption(b, sb); sRail(b.role, pr);
  if (pr != null && pr !== b.role) await sFlip(swap); else swap();
  if (tok !== sTok) return;
  try { await b.run(sPilot(tok)); } catch (e) { if (e !== 0) console.error(e); return; }
  if (tok !== sTok) return;
  const hold = 2600 + b.sub.split(' ').length * 75;
  sTimer = setTimeout(function adv() { if (tok !== sTok) return; if (!sPlay) { sDone = adv; return; } sNext(); }, hold);
}

/* events */
document.addEventListener('click', e => {
  if (e.target.closest('[data-menu]')) { menu(true); return; }
  if (e.target.closest('[data-menu-close]') || e.target.id === 'menu') { menu(false); return; }
  if (e.target.closest('[data-shots]')) { $('lbt').textContent = 'Real app screens: ' + STOPS[cur].title; $('lbc').innerHTML = STOPS[cur].shots.map(k => `<figure><img src="shots/${k}.jpg" alt="${esc(SHOTCAP[k] || '')}" loading="lazy"><figcaption>${esc(SHOTCAP[k] || '')}</figcaption></figure>`).join(''); $('lb').classList.add('on'); $('lbx').focus(); return; }
  const n = e.target.closest('[data-nav]'); if (n) { go(n.dataset.nav); }
});
$('app').addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; const [a, ...rest] = el.dataset.a.split(':'); const v = rest.join(':');
  if (a === 'speak') { speak(el.dataset.t); tick('n_listen'); return; }
  if (a === 'go') { e.stopPropagation(); const si = STOPS.findIndex(s => s.id === v); if (si < 0) return; if (mode === 'tour') go(tourAt(si)); else go('explore-' + v); return; }
  const s = STOPS[cur]; if (s.act) s.act(a, v, el); });
function setK(path, raw, type) { const [o, k] = path.split('.'); let v = raw; if (type === 'number' || type === 'range') v = raw === '' ? (o === 'r' ? null : '') : parseFloat(raw); else if (o === 'r') v = raw === '' ? null : +raw; st[o][k] = v; }
$('app').addEventListener('input', e => { const el = e.target.closest('[data-k]'); if (!el) return; setK(el.dataset.k, el.value, el.type); const s = STOPS[cur]; if (s.onk) s.onk(el.dataset.k); if (s.upd && el.tagName !== 'TEXTAREA' && !/^(n|k|su|dr)\./.test(el.dataset.k)) s.upd(); spot(); });
$('app').addEventListener('change', e => { const el = e.target.closest('select[data-k]'); if (!el) return; setK(el.dataset.k, el.value, 'select'); const s = STOPS[cur]; if (s.upd) s.upd(); spot(); });
let raf = 0; $('app').addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(spot); });
const ro = new ResizeObserver(() => fit()); ro.observe($('stage'));
$('lbx').addEventListener('click', () => $('lb').classList.remove('on')); $('lb').addEventListener('click', e => { if (e.target === $('lb')) $('lb').classList.remove('on'); });
document.addEventListener('keydown', e => {
  if ($('lb').classList.contains('on') || !$('menu').hidden) { if (e.key === 'Escape') { $('lb').classList.remove('on'); menu(false); } return; }
  if (e.target.closest('input,textarea,select')) return;
  if (mode === 'story') { if (e.key === ' ' || e.key === 'k') { e.preventDefault(); sToggle(); } if (e.key === 'ArrowRight') sNext(); if (e.key === 'ArrowLeft') go(sb > 0 ? 'story-' + sb : 'story'); if (e.key === 'Escape') go('explore-' + (BEATS[Math.max(sb, 0)] || BEATS[0]).stop); return; }
  if (mode === 'tour' || mode === 'quick') { const q = seq(); if (e.key === 'ArrowRight') go(pos + 1 >= q.length ? 'end' : mode + '-' + (pos + 2)); if (e.key === 'ArrowLeft' && pos) go(mode + '-' + pos); if (e.key === 'Escape') go('explore-' + STOPS[cur].id); }
  else if (mode === 'explore') { if (e.key === 'ArrowRight') go('explore-' + STOPS[(cur + 1) % STOPS.length].id); if (e.key === 'ArrowLeft') go('explore-' + STOPS[(cur + STOPS.length - 1) % STOPS.length].id); }
});
window.addEventListener('hashchange', route);
$('fs').addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} });
paintMeter(); route();
}
