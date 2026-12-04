/* ---------- PDF-чеки: прикрепить к операции, посмотреть, достать сумму, дату и получателя ----------
   Свой маленький разбор PDF без сторонних библиотек: объекты, сжатые потоки (FlateDecode), потоки объектов,
   шрифты с таблицами ToUnicode и ширинами букв — текст собирается строками в том порядке, как стоит на странице.
   Всё на устройстве, в сеть ничего не уходит. На телефоне страницы рисует сам Android (PdfRenderer). */
const PDF_MAX = 25 * 1048576;
const isPdfId = id => /^pdf-/.test(String(id));
const isPdfFile = f => !!f && (/pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || ''));
const PDF_ACCEPT = 'application/pdf,.pdf';

function pdfLatin1(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  return s;
}
/** Распаковка FlateDecode. Хвост после конца сжатых данных не мешает: берём всё, что успело распаковаться. */
async function pdfInflate(u8) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const rd = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), parts = [];
    let n = 0;
    try { for (;;) { const r = await rd.read(); if (r.done) break; parts.push(r.value); n += r.value.length; } } catch (e) { /* лишние байты в конце */ }
    if (!n) return null;
    const out = new Uint8Array(n);
    let o = 0;
    parts.forEach(p => { out.set(p, o); o += p.length; });
    return out;
  } catch (e) { return null; }
}
/** ASCII85 (так пишет, например, reportlab — вместе со сжатием). */
function pdfA85(u8) {
  const s = pdfLatin1(u8).replace(/^\s*<~/, '').replace(/~>[\s\S]*$/, '').replace(/\s+/g, ''), out = [];
  for (let i = 0; i < s.length;) {
    if (s[i] === 'z') { out.push(0, 0, 0, 0); i++; continue; }
    const g = s.slice(i, i + 5), n = g.length;
    i += 5;
    if (n < 2) break;
    let v = 0;
    for (let k = 0; k < 5; k++) v = v * 85 + ((k < n ? g.charCodeAt(k) : 117) - 33);
    const b = [Math.floor(v / 16777216) % 256, Math.floor(v / 65536) % 256, Math.floor(v / 256) % 256, v % 256];
    for (let k = 0; k < n - 1; k++) out.push(b[k]);
  }
  return new Uint8Array(out);
}
/** PNG-предиктор (бывает у потоков объектов). */
function pdfUnpredict(d, parms) {
  const cols = (parms && parms.Columns) || 1, row = cols + 1, out = new Uint8Array(Math.floor(d.length / row) * cols);
  let prev = new Uint8Array(cols);
  for (let r = 0; r * row < d.length && (r + 1) * cols <= out.length; r++) {
    const t = d[r * row], cur = out.subarray(r * cols, (r + 1) * cols);
    for (let i = 0; i < cols; i++) {
      const x = d[r * row + 1 + i], a = i ? cur[i - 1] : 0, b = prev[i], c = i ? prev[i - 1] : 0;
      let p;
      if (t === 1) p = a; else if (t === 2) p = b; else if (t === 3) p = (a + b) >> 1;
      else if (t === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } else p = 0;
      cur[i] = (x + p) & 255;
    }
    prev = cur;
  }
  return out;
}

/* --- защита от изменения: банки часто шифруют PDF без пароля на открытие (RC4, AES-128, AES-256) --- */
const pdfBytes = str => { const u = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) u[i] = str.charCodeAt(i) & 255; return u; };
const pdfCat = (...xs) => { let n = 0; xs.forEach(x => { n += x.length; }); const u = new Uint8Array(n); let o = 0; xs.forEach(x => { u.set(x, o); o += x.length; }); return u; };
let PDF_MD5K = null;
function pdfMd5(msg) {
  if (!PDF_MD5K) { PDF_MD5K = []; for (let i = 0; i < 64; i++) PDF_MD5K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0; }
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], n = msg.length, total = Math.ceil((n + 9) / 64) * 64, b = new Uint8Array(total);
  b.set(msg); b[n] = 0x80;
  const bits = n * 8;
  for (let i = 0; i < 4; i++) b[total - 8 + i] = Math.floor(bits / Math.pow(2, 8 * i)) & 255;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Array(16);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = (b[off + i * 4] | (b[off + i * 4 + 1] << 8) | (b[off + i * 4 + 2] << 16) | (b[off + i * 4 + 3] << 24)) >>> 0;
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = ((F >>> 0) + A + PDF_MD5K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      const sh = S[(i >> 4) * 4 + (i & 3)];
      B = (B + (((F << sh) | (F >>> (32 - sh))) >>> 0)) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16);
  [a0, b0, c0, d0].forEach((v, k) => { for (let i = 0; i < 4; i++) out[k * 4 + i] = (v >>> (8 * i)) & 255; });
  return out;
}
function pdfRc4(key, data) {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  for (let i = 0, j = 0; i < 256; i++) { j = (j + S[i] + key[i % key.length]) & 255; const t = S[i]; S[i] = S[j]; S[j] = t; }
  const out = new Uint8Array(data.length);
  for (let k = 0, i = 0, j = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + S[i]) & 255; const t = S[i]; S[i] = S[j]; S[j] = t; out[k] = data[k] ^ S[(S[i] + S[j]) & 255]; }
  return out;
}
async function pdfAesDec(key, data) {
  const n = Math.floor((data.length - 16) / 16) * 16;
  if (n <= 0) return null;
  try {
    const k = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: data.subarray(0, 16) }, k, data.subarray(16, 16 + n)));
  } catch (e) { return null; }
}
/** AES-CBC без дополнения (для ключа AES-256): добавляем блок, который расшифруется в правильное дополнение. */
async function pdfAesNoPad(key, data) {
  const k = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt', 'decrypt']), pad = new Uint8Array(16).fill(16), last = data.subarray(data.length - 16);
  for (let i = 0; i < 16; i++) pad[i] ^= last[i];
  const extra = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, k, pad)).subarray(0, 16);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, k, pdfCat(data, extra)));
}
/** Хеш пароля для AES-256 (R5 — один SHA-256, R6 — алгоритм 2.B). Пароль пустой: файл открывается без него. */
async function pdfHash6(salt, R6) {
  const sha = async (alg, d) => new Uint8Array(await crypto.subtle.digest(alg, d));
  let K = await sha('SHA-256', salt);
  if (!R6) return K;
  for (let round = 0; round < 2000; round++) {
    const K1 = new Uint8Array(K.length * 64);
    for (let i = 0; i < 64; i++) K1.set(K, i * K.length);
    const ak = await crypto.subtle.importKey('raw', K.subarray(0, 16), 'AES-CBC', false, ['encrypt']);
    const E = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: K.subarray(16, 32) }, ak, K1)).subarray(0, K1.length);
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += E[i];
    K = await sha(['SHA-256', 'SHA-384', 'SHA-512'][sum % 3], E);
    if (round >= 63 && E[E.length - 1] <= round + 1 - 32) break;
  }
  return K.subarray(0, 32);
}
const PDF_PAD = pdfBytes('\x28\xBF\x4E\x5E\x4E\x75\x8A\x41\x64\x00\x4E\x56\xFF\xFA\x01\x08\x2E\x2E\x00\xB6\xD0\x68\x3E\x80\x2F\x0C\xA9\xFE\x64\x53\x69\x7A');
/** Готовит расшифровку потоков для пустого пароля на открытие. null — защищён паролем на открытие или неизвестный способ. */
async function pdfCrypt(enc, R, id0) {
  if (!enc || (enc.Filter && enc.Filter.n !== 'Standard')) return null;
  const V = +R(enc.V) || 0, Rv = +R(enc.R) || 2, str = x => { x = R(x); return x && x.s !== undefined ? pdfBytes(x.s) : new Uint8Array(0); };
  const O = str(enc.O), U = str(enc.U);
  let method = 'rc4', key;
  if (V >= 4) {
    const cf = R(enc.CF) || {}, sf = R(enc.StmF), f = sf && sf.n !== 'Identity' ? R(cf[sf.n]) : null, cfm = f && R(f.CFM);
    method = !sf || sf.n === 'Identity' || (cfm && cfm.n === 'None') ? 'none' : cfm && cfm.n === 'AESV2' ? 'aes128' : cfm && cfm.n === 'AESV3' ? 'aes256' : 'rc4';
  }
  if (Rv >= 5) {
    if (U.length < 48) return null;
    const ok = await pdfHash6(U.subarray(32, 40), Rv >= 6);      // проверка: подходит ли пустой пароль
    for (let i = 0; i < 32; i++) if (ok[i] !== U[i]) return null;
    const UE = str(enc.UE);
    if (UE.length < 32) return null;
    key = await pdfAesNoPad(await pdfHash6(U.subarray(40, 48), Rv >= 6), UE.subarray(0, 32));
    if (method !== 'none') method = 'aes256';
  } else {
    const n = Rv === 2 ? 5 : Math.min(16, (+R(enc.Length) || 40) / 8), P = +R(enc.P) | 0;
    let h = pdfMd5(pdfCat(PDF_PAD, O.subarray(0, 32), new Uint8Array([P & 255, (P >> 8) & 255, (P >> 16) & 255, (P >>> 24) & 255]), id0,
      Rv >= 4 && R(enc.EncryptMetadata) === false ? new Uint8Array([255, 255, 255, 255]) : new Uint8Array(0)));
    if (Rv >= 3) for (let i = 0; i < 50; i++) h = pdfMd5(h.subarray(0, n));
    key = h.subarray(0, n);
    // проверка пустого пароля по /U
    const chk = Rv === 2 ? pdfRc4(key, PDF_PAD) : (() => { let x = pdfRc4(key, pdfMd5(pdfCat(PDF_PAD, id0))); for (let i = 1; i <= 19; i++) x = pdfRc4(key.map(b => b ^ i), x); return x; })();
    for (let i = 0; i < (Rv === 2 ? 32 : 16); i++) if (chk[i] !== U[i]) return null;
  }
  return async (num, gen, data) => {
    if (method === 'none') return data;
    if (method === 'aes256') return pdfAesDec(key, data);
    const ok = pdfMd5(pdfCat(key, new Uint8Array([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255]),
      method === 'aes128' ? new Uint8Array([0x73, 0x41, 0x6C, 0x54]) : new Uint8Array(0))).subarray(0, Math.min(key.length + 5, 16));
    return method === 'aes128' ? pdfAesDec(ok, data) : pdfRc4(ok, data);
  };
}

/* --- значения PDF: словари, массивы, имена, строки, числа, ссылки «12 0 R», операторы --- */
const PDF_STOP = '\0\t\n\f\r ()<>[]{}/%';
function pdfSkip(s, i) {
  for (;;) {
    const c = s[i];
    if (c === undefined) return i;
    if (c === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
    if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f' || c === '\0') { i++; continue; }
    return i;
  }
}
function pdfValue(s, i) {
  i = pdfSkip(s, i);
  const c = s[i];
  if (c === undefined) return [null, i];
  if (c === '<' && s[i + 1] === '<') {
    const d = {};
    i += 2;
    for (;;) {
      i = pdfSkip(s, i);
      if (i >= s.length) return [d, i];
      if (s[i] === '>' && s[i + 1] === '>') return [d, i + 2];
      const k = pdfValue(s, i);
      if (k[1] <= i) { i++; continue; }
      i = k[1];
      if (!k[0] || k[0].n === undefined) continue;
      const v = pdfValue(s, i);
      i = Math.max(v[1], i + 1);
      d[k[0].n] = v[0];
    }
  }
  if (c === '[') {
    const a = [];
    i++;
    for (;;) {
      i = pdfSkip(s, i);
      if (i >= s.length) return [a, i];
      if (s[i] === ']') return [a, i + 1];
      const v = pdfValue(s, i);
      if (v[1] <= i) { i++; continue; }
      a.push(v[0]); i = v[1];
    }
  }
  if (c === '/') {
    let j = i + 1;
    while (j < s.length && PDF_STOP.indexOf(s[j]) < 0) j++;
    return [{ n: s.slice(i + 1, j).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) }, j];
  }
  if (c === '(') {
    let out = '', depth = 1;
    i++;
    while (i < s.length) {
      const ch = s[i++];
      if (ch === '\\') {
        const e = s[i++];
        if (e === 'n') out += '\n'; else if (e === 'r') out += '\r'; else if (e === 't') out += '\t'; else if (e === 'b') out += '\b'; else if (e === 'f') out += '\f';
        else if (e >= '0' && e <= '7') { let o = e; while (o.length < 3 && s[i] >= '0' && s[i] <= '7') o += s[i++]; out += String.fromCharCode(parseInt(o, 8) & 255); }
        else if (e === '\r') { if (s[i] === '\n') i++; } else if (e !== '\n' && e !== undefined) out += e;
      } else if (ch === '(') { depth++; out += ch; } else if (ch === ')') { if (--depth === 0) break; out += ch; } else out += ch;
    }
    return [{ s: out }, i];
  }
  if (c === '<') {
    let j = s.indexOf('>', i);
    if (j < 0) j = s.length;
    let h = s.slice(i + 1, j).replace(/[^0-9a-fA-F]/g, '');
    if (h.length % 2) h += '0';
    let out = '';
    for (let k = 0; k < h.length; k += 2) out += String.fromCharCode(parseInt(h.substr(k, 2), 16));
    return [{ s: out }, j + 1];
  }
  if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') return [null, i + 1];
  const head = s.slice(i, i + 40), m = /^[+-]?(?:\d+\.?\d*|\.\d+)/.exec(head);
  if (m) {
    const r = /^(\d+)\s+(\d+)\s+R(?![A-Za-z0-9])/.exec(head);
    if (r) return [{ r: +r[1] }, i + r[0].length];
    return [+m[0], i + m[0].length];
  }
  let j = i;
  while (j < s.length && PDF_STOP.indexOf(s[j]) < 0) j++;
  if (j === i) return [null, i + 1];
  const w = s.slice(i, j);
  return [w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : { op: w }, j];
}
const pdfMul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];

/* --- шрифты: коды букв → текст и ширины --- */
const PDF_GLYPHS = { space: ' ', nbspace: ' ', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  period: '.', comma: ',', colon: ':', semicolon: ';', hyphen: '-', minus: '-', endash: '–', emdash: '—', slash: '/', backslash: '\\', parenleft: '(', parenright: ')',
  numbersign: '#', percent: '%', quotedbl: '"', quotesingle: "'", quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', guillemotleft: '«',
  guillemotright: '»', plus: '+', equal: '=', underscore: '_', at: '@', asterisk: '*', ampersand: '&', bracketleft: '[', bracketright: ']', less: '<', greater: '>',
  numero: '№', afii61352: '№', rouble: '₽', ruble: '₽', exclam: '!', question: '?', dollar: '$', Euro: '€', euro: '€', bullet: '•', degree: '°', bar: '|' };
function pdfGlyph(nm) {
  let m;
  if ((m = /^uni([0-9A-Fa-f]{4})/.exec(nm))) return String.fromCharCode(parseInt(m[1], 16));
  if ((m = /^u([0-9A-Fa-f]{4,6})$/.exec(nm))) { try { return String.fromCodePoint(parseInt(m[1], 16)); } catch (e) { return ''; } }
  if ((m = /^afii(\d{5})$/.exec(nm))) {
    const n = +m[1];
    if (n >= 10017 && n <= 10022) return String.fromCharCode(0x410 + n - 10017);
    if (n === 10023) return 'Ё';
    if (n >= 10024 && n <= 10049) return String.fromCharCode(0x416 + n - 10024);
    if (n >= 10065 && n <= 10070) return String.fromCharCode(0x430 + n - 10065);
    if (n === 10071) return 'ё';
    if (n >= 10072 && n <= 10097) return String.fromCharCode(0x436 + n - 10072);
  }
  if (nm.length === 1) return nm;
  return PDF_GLYPHS[nm] || '';
}
function pdfCMap(t) {
  const map = {};
  let bytes = 0;
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(t);
  if (cs) { const h = /<([0-9a-fA-F]+)>/.exec(cs[1]); if (h) bytes = h[1].length >> 1; }
  const u16 = h => { let o = ''; for (let i = 0; i + 3 < h.length; i += 4) o += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return o; };
  t.replace(/beginbfchar([\s\S]*?)endbfchar/g, (_, b) => {
    b.replace(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g, (x, c, u) => { map[parseInt(c, 16)] = u16(u); if (!bytes) bytes = c.length >> 1; return x; });
    return _;
  });
  t.replace(/beginbfrange([\s\S]*?)endbfrange/g, (_, b) => {
    b.replace(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g, (x, lo, hi, dst) => {
      const a = parseInt(lo, 16), z = parseInt(hi, 16);
      if (!bytes) bytes = lo.length >> 1;
      if (z < a || z - a > 65535) return x;
      if (dst[0] === '[') (dst.match(/<([0-9a-fA-F]*)>/g) || []).forEach((h, k) => { map[a + k] = u16(h.slice(1, -1)); });
      else {
        const base = dst.slice(1, -1), head = u16(base.slice(0, -4)), last = parseInt(base.slice(-4) || '0', 16);
        for (let c = a; c <= z; c++) map[c] = head + String.fromCharCode(last + c - a);
      }
      return x;
    });
    return _;
  });
  return { map, bytes: bytes || 1 };
}

/** Разбирает PDF и возвращает текст по строкам (страницы сверху вниз). Пусто — если текста нет (скан) или файл зашифрован. */
async function pdfText(blob) {
  const u8 = new Uint8Array(await blob.arrayBuffer());
  const s = pdfLatin1(u8);
  if (!/^\s*%PDF-/.test(s.slice(0, 1024))) return '';
  const objs = {}, re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const v = pdfValue(s, m.index + m[0].length);
    let raw = null;
    const after = pdfSkip(s, v[1]);
    if (s.startsWith('stream', after)) {
      let ds = after + 6;
      if (s[ds] === '\r') ds++;
      if (s[ds] === '\n') ds++;
      const len = v[0] && typeof v[0].Length === 'number' ? v[0].Length : -1;
      let de = len >= 0 && /^\s*endstream/.test(s.slice(ds + len, ds + len + 24)) ? ds + len : s.indexOf('endstream', ds);
      if (de < 0) de = s.length;
      raw = u8.subarray(ds, de);
      re.lastIndex = de;
    }
    objs[m[1]] = { v: v[0], raw, num: +m[1], gen: +m[2] };
  }
  const R = (x, k) => { k = k || 0; while (x && x.r !== undefined && k++ < 20) x = objs[x.r] ? objs[x.r].v : null; return x; };
  // зашифрован? ключ — из словаря /Encrypt и первого /ID (в trailer или в потоке перекрёстных ссылок)
  let crypt = null;
  if (/\/Encrypt\b/.test(s)) {
    let tr = null;
    const tre = /trailer\s*<</g;
    let t2;
    while ((t2 = tre.exec(s))) { const v = pdfValue(s, t2.index + 7)[0]; if (v && v.Encrypt) tr = v; }
    if (!tr) Object.keys(objs).forEach(k => { const v = objs[k].v; if (v && v.Type && v.Type.n === 'XRef' && v.Encrypt) tr = v; });
    const id = tr && R(tr.ID), id0 = Array.isArray(id) && id[0] && R(id[0]) && R(id[0]).s !== undefined ? pdfBytes(R(id[0]).s) : new Uint8Array(0);
    crypt = tr ? await pdfCrypt(R(tr.Encrypt), R, id0).catch(() => null) : null;
    if (!crypt) return ''; // нужен пароль на открытие — текст не достать, файл просто прикрепится
  }
  const stream = async o => {
    if (!o || !o.raw) return null;
    if (o.dec !== undefined) return o.dec;
    let f = R(o.v && o.v.Filter), parms = R(o.v && o.v.DecodeParms), d = o.raw;
    if (crypt && !(o.v && o.v.Type && o.v.Type.n === 'XRef')) { d = await crypt(o.num, o.gen, d); if (!d) return (o.dec = null); }
    f = Array.isArray(f) ? f : f ? [f] : [];
    parms = Array.isArray(parms) ? parms : [parms];
    for (let k = 0; k < f.length && d; k++) {
      const n = f[k] && f[k].n;
      if (n === 'FlateDecode' || n === 'Fl') {
        d = await pdfInflate(d);
        const p = R(parms[k]);
        if (d && p && p.Predictor >= 10) d = pdfUnpredict(d, p);
      } else if (n === 'ASCII85Decode' || n === 'A85') d = pdfA85(d);
      else if (n === 'ASCIIHexDecode' || n === 'AHx') {
        const h = pdfLatin1(d).replace(/>[\s\S]*$/, '').replace(/[^0-9a-fA-F]/g, ''), out = new Uint8Array(h.length >> 1);
        for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
        d = out;
      } else d = null; // картинки и редкие фильтры для текста не нужны
    }
    return (o.dec = d);
  };
  // потоки объектов (PDF 1.5+): внутри лежат словари шрифтов и страниц
  for (const k of Object.keys(objs)) {
    const o = objs[k];
    if (!o.v || !o.v.Type || o.v.Type.n !== 'ObjStm') continue;
    const d = await stream(o);
    if (!d) continue;
    const t = pdfLatin1(d), first = +o.v.First || 0, head = t.slice(0, first).trim().split(/\s+/).map(Number);
    for (let j = 0; j + 1 < head.length; j += 2) if (!objs[head[j]]) objs[head[j]] = { v: pdfValue(t, first + head[j + 1])[0], raw: null };
  }
  // страницы по порядку: от корня дерева страниц, иначе — как лежат в файле
  const pages = [], seen = {};
  const walk = (ref, depth) => {
    const n = R(ref);
    if (!n || depth > 30 || (ref && ref.r !== undefined && seen[ref.r])) return;
    if (ref && ref.r !== undefined) seen[ref.r] = 1;
    const t = n.Type && n.Type.n;
    if (t === 'Pages' || Array.isArray(n.Kids)) (R(n.Kids) || []).forEach(k => walk(k, depth + 1));
    else if (t === 'Page' || n.Contents) pages.push(n);
  };
  const roots = Object.keys(objs).filter(k => { const v = objs[k].v; return v && v.Type && v.Type.n === 'Pages' && !v.Parent; });
  roots.forEach(k => walk({ r: +k }, 0));
  if (!pages.length) Object.keys(objs).forEach(k => { const v = objs[k].v; if (v && v.Type && v.Type.n === 'Page') pages.push(v); });

  const fcache = new Map();
  const font = async ref => {
    const key = ref && ref.r !== undefined ? ref.r : ref;
    if (fcache.has(key)) return fcache.get(key);
    const fd = R(ref), F = { map: null, bytes: 1, widths: {}, dw: 500, enc: null };
    fcache.set(key, F);
    if (!fd) return F;
    if (fd.Subtype && fd.Subtype.n === 'Type0') {
      F.bytes = 2; F.dw = 1000;
      const desc = R((R(fd.DescendantFonts) || [])[0]);
      if (desc) {
        if (typeof desc.DW === 'number') F.dw = desc.DW;
        const W = R(desc.W);
        if (Array.isArray(W)) for (let i = 0; i < W.length;) {
          const a = R(W[i]), b = R(W[i + 1]);
          if (Array.isArray(b)) { b.forEach((w, k) => { F.widths[a + k] = +R(w) || 0; }); i += 2; }
          else { const w = +R(W[i + 2]) || 0; for (let c = a; c <= b && c - a < 65536; c++) F.widths[c] = w; i += 3; }
        }
      }
    } else {
      const first = +R(fd.FirstChar) || 0, ws = R(fd.Widths), desc = R(fd.FontDescriptor);
      if (Array.isArray(ws)) ws.forEach((w, k) => { F.widths[first + k] = +R(w) || 0; });
      if (desc && desc.MissingWidth) F.dw = +desc.MissingWidth || 500;
      // однобайтовая кодировка: базовая (Windows-1252, для русских файлов старше 127 — Windows-1251) плюс /Differences
      const enc = R(fd.Encoding), base = enc && (enc.n || (enc.BaseEncoding && enc.BaseEncoding.n));
      const dec = new TextDecoder(base === 'WinAnsiEncoding' ? 'windows-1252' : 'windows-1251'), all = new Uint8Array(256);
      for (let i = 0; i < 256; i++) all[i] = i;
      F.enc = dec.decode(all).split('');
      if (base !== 'WinAnsiEncoding') for (let i = 0; i < 128; i++) F.enc[i] = String.fromCharCode(i);
      const diff = enc && R(enc.Differences);
      if (Array.isArray(diff)) { let c = 0; diff.forEach(x => { x = R(x); if (typeof x === 'number') c = x; else if (x && x.n !== undefined) F.enc[c++ & 255] = pdfGlyph(x.n); }); }
    }
    if (fd.ToUnicode && fd.ToUnicode.r !== undefined) {
      const d = await stream(objs[fd.ToUnicode.r]);
      if (d) { const cm = pdfCMap(pdfLatin1(d)); F.map = cm.map; if (F.bytes === 2 || cm.bytes === 2) F.bytes = cm.bytes; }
    }
    return F;
  };

  const runs = [];
  const run = async (bytes, res, ctm0, page, depth) => {
    const s2 = pdfLatin1(bytes), fonts = R(res && res.Font) || {}, xobj = R(res && res.XObject) || {};
    let i = 0, ops = [], ctm = ctm0.slice(), tm = [1, 0, 0, 1, 0, 0], tlm = tm.slice();
    let F = null, fs = 12, tc = 0, tw = 0, th = 1, tl = 0;
    const stack = [];
    const move = (tx, ty) => { tlm = pdfMul([1, 0, 0, 1, tx, ty], tlm); tm = tlm.slice(); };
    const shift = adv => { tm = [tm[0], tm[1], tm[2], tm[3], tm[0] * adv + tm[4], tm[1] * adv + tm[5]]; };
    const show = str => {
      if (!F || typeof str !== 'string') return;
      const M = pdfMul(tm, ctm), size = Math.abs(fs * Math.hypot(M[2], M[3])) || fs;
      let text = '';
      for (let k = 0; k < str.length; k += F.bytes) {
        const c = F.bytes === 2 ? (str.charCodeAt(k) << 8) | (str.charCodeAt(k + 1) || 0) : str.charCodeAt(k);
        const ch = F.map && F.map[c] !== undefined ? F.map[c] : F.enc ? F.enc[c & 255] || '' : '';
        text += ch;
        const w = (F.widths[c] !== undefined ? F.widths[c] : F.dw) / 1000;
        shift((w * fs + tc + (F.bytes === 1 && c === 32 ? tw : 0)) * th);
      }
      const M2 = pdfMul(tm, ctm);
      if (text) runs.push({ x: M[4], y: M[5], x2: M2[4], t: text, size, page });
    };
    while (i < s2.length) {
      const v = pdfValue(s2, i);
      if (v[1] <= i) { i++; continue; }
      i = v[1];
      const t = v[0];
      if (!t || t.op === undefined) { ops.push(t); continue; }
      const a = ops, op = t.op, num = k => +a[a.length - k] || 0;
      ops = [];
      switch (op) {
        case 'q': stack.push([ctm, F, fs, tc, tw, th, tl]); break;
        case 'Q': { const g = stack.pop(); if (g) { ctm = g[0]; F = g[1]; fs = g[2]; tc = g[3]; tw = g[4]; th = g[5]; tl = g[6]; } break; }
        case 'cm': if (a.length >= 6) ctm = pdfMul(a.slice(-6).map(Number), ctm); break;
        case 'BT': tm = [1, 0, 0, 1, 0, 0]; tlm = tm.slice(); break;
        case 'Tf': F = await font(fonts[a[a.length - 2] && a[a.length - 2].n]); fs = num(1) || fs; break;
        case 'Tc': tc = num(1); break;
        case 'Tw': tw = num(1); break;
        case 'Tz': th = (num(1) || 100) / 100; break;
        case 'TL': tl = num(1); break;
        case 'Td': move(num(2), num(1)); break;
        case 'TD': tl = -num(1); move(num(2), num(1)); break;
        case 'Tm': if (a.length >= 6) { tlm = a.slice(-6).map(Number); tm = tlm.slice(); } break;
        case 'T*': move(0, -tl); break;
        case 'Tj': show(a[a.length - 1] && a[a.length - 1].s); break;
        case "'": move(0, -tl); show(a[a.length - 1] && a[a.length - 1].s); break;
        case '"': tw = num(3); tc = num(2); move(0, -tl); show(a[a.length - 1] && a[a.length - 1].s); break;
        case 'TJ': (a[a.length - 1] || []).forEach(e => { if (typeof e === 'number') shift(-e / 1000 * fs * th); else if (e && e.s !== undefined) show(e.s); }); break;
        case 'Do': {
          const ref = xobj[a[a.length - 1] && a[a.length - 1].n], o = ref && ref.r !== undefined ? objs[ref.r] : null;
          if (depth < 5 && o && o.v && o.v.Subtype && o.v.Subtype.n === 'Form') {
            const d = await stream(o);
            const mx = Array.isArray(o.v.Matrix) && o.v.Matrix.length === 6 ? o.v.Matrix.map(Number) : [1, 0, 0, 1, 0, 0];
            if (d) await run(d, R(o.v.Resources) || res, pdfMul(mx, ctm), page, depth + 1);
          }
          break;
        }
        case 'BI': { const e = s2.slice(i).search(/\sEI(?=[\s]|$)/); i = e < 0 ? s2.length : i + e + 3; break; }
        default: break;
      }
    }
  };
  for (let p = 0; p < pages.length && p < 20; p++) {
    let res = null, n = pages[p], k = 0;
    while (n && !res && k++ < 30) { res = R(n.Resources); n = R(n.Parent); }
    let cont = R(pages[p].Contents);
    const list = Array.isArray(cont) ? cont : [pages[p].Contents];
    const parts = [];
    for (const c of list) { const o = c && c.r !== undefined ? objs[c.r] : null; const d = await stream(o); if (d) parts.push(d); }
    if (!parts.length) continue;
    let total = 0;
    parts.forEach(d => { total += d.length + 1; });
    const all = new Uint8Array(total);
    let off = 0;
    parts.forEach(d => { all.set(d, off); off += d.length; all[off++] = 10; });
    await run(all, res, [1, 0, 0, 1, 0, 0], p, 0);
  }
  return pdfLines(runs);
}
/** Собирает кусочки текста в строки: сверху вниз, слева направо; пробел — где между кусками есть зазор. */
function pdfLines(runs) {
  const out = [];
  const pages = {};
  runs.forEach(r => { (pages[r.page] = pages[r.page] || []).push(r); });
  Object.keys(pages).sort((a, b) => a - b).forEach(p => {
    const rs = pages[p].sort((a, b) => b.y - a.y || a.x - b.x), lines = [];
    rs.forEach(r => {
      const L = lines[lines.length - 1];
      if (L && Math.abs(L.y - r.y) <= Math.max(1, Math.min(L.size, r.size) * 0.45)) L.runs.push(r);
      else lines.push({ y: r.y, size: r.size, runs: [r] });
    });
    lines.forEach(L => {
      let text = '', end = null;
      L.runs.sort((a, b) => a.x - b.x).forEach(r => {
        if (end !== null) {
          const gap = r.x - end;
          if (gap > r.size * 1.2) text = text.replace(/\s+$/, '') + '   ';
          else if (gap > r.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(r.t)) text += ' ';
        }
        text += r.t;
        end = end === null ? r.x2 : Math.max(end, r.x2);
      });
      text = text.replace(/[    ]/g, ' ').replace(/\s+$/, '');
      if (text.trim()) out.push(text);
    });
  });
  return out.join('\n');
}

/* --- что за чек: кассовый (ФН, ФД, ФП, ИТОГ) или банковская квитанция (сумма, дата, получатель) --- */
const PDF_NUM = '(\\d{1,3}(?:[ ]\\d{3})+|\\d+)(?:[.,](\\d{1,2}))?(?!\\d)';
function pdfMoney(str) {
  const m = new RegExp('^[\\s:=≡*—–-]*' + PDF_NUM + '\\s*(?:₽|руб|р\\.|RUB|RUR|Р\\b)?', 'i').exec(str || '');
  if (!m) return 0;
  return Math.round(+m[1].replace(/\D/g, '') * 100 + (m[2] ? +m[2].padEnd(2, '0') : 0));
}
function pdfDateIn(str) {
  let m = /(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)/.exec(str), y, mo, d;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; }
  else if ((m = new RegExp('(\\d{1,2})\\s+(' + MONTHS_GEN.join('|') + ')\\s+(\\d{4})', 'i').exec(str))) { d = +m[1]; mo = MONTHS_GEN.indexOf(m[2].toLowerCase()) + 1; y = +m[3]; }
  else if ((m = /(\d{4})-(\d{2})-(\d{2})/.exec(str))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return '';
  const s = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || isNaN(parseDate(s)) || s > addDays(todayStr(), 1)) return '';
  return s;
}
const pdfQuotes = v => String(v || '').replace(/"([^"]+)"/g, '«$1»').replace(/«([^»]*)$/, '$1').replace(/^([^«]*)»/, '$1').replace(/"/g, '').trim();
function receiptFromPdfText(text) {
  const t = String(text || '').replace(/[    ]/g, ' ');
  if (!t.trim()) return null;
  const lines = t.split('\n').map(x => x.trim()).filter(Boolean);
  const L = '(?:^|[^А-Яа-яЁёA-Za-z])';
  // после подписи — в той же строке или на следующей
  const after = (re, ok) => {
    for (let k = 0; k < lines.length; k++) {
      const g = new RegExp(re.source, re.flags.replace('g', '') + 'g');
      let m;
      while ((m = g.exec(lines[k]))) {
        const rest = lines[k].slice(m.index + m[0].length).replace(/^[\s:=—–-]+/, '');
        const v = ok(rest) || (!rest && lines[k + 1] ? ok(lines[k + 1]) : null);
        if (v) return v;
        if (!m[0].length) g.lastIndex++;
      }
    }
    return null;
  };
  // кассовый чек из ОФД или магазина: собираем строку как в QR-коде и разбираем тем же кодом
  const fn = /ФН[^\d\n]{0,8}(\d{16})/.exec(t), fd = /ФД[^\d\n]{0,8}(\d{1,10})/.exec(t), fp = /ФПД?[^\d\n]{0,8}(\d{5,10})/.exec(t);
  const total = after(new RegExp(L + 'ИТОГО?(?:\\s+к\\s+оплате)?', 'i'), pdfMoney);
  const dt = /(\d{2})\.(\d{2})\.(\d{4}|\d{2})[\s,в]*(\d{1,2}):(\d{2})/.exec(t);
  if (fn && total && dt) {
    const y = dt[3].length === 2 ? '20' + dt[3] : dt[3];
    const r = parseFiscal('t=' + y + dt[2] + dt[1] + 'T' + dt[4].padStart(2, '0') + dt[5] + '&s=' + (total / 100).toFixed(2) + '&fn=' + fn[1] +
      (fd ? '&i=' + fd[1] : '') + (fp ? '&fp=' + fp[1] : '') + '&n=' + (/возврат\s+прихода/i.test(t) ? 2 : 1));
    if (r) {
      const org = /(?:^|\n)\s*((?:ООО|ИП|АО|ПАО|ЗАО|НАО)\s+[^\n]{2,60})/.exec(t);
      if (org) r.title = pdfQuotes(org[1].replace(/\s{3,}.*$/, '')).slice(0, 60);
      return r;
    }
  }
  // банковская квитанция: сначала «Итого», потом «Сумма перевода/платежа…», потом просто «Сумма»
  const amount = after(new RegExp(L + 'Итого(?:\\s+к\\s+оплате|\\s+списано|\\s+с\\s+комиссией)?(?![А-Яа-яЁё])', 'i'), pdfMoney)
    || after(/Сумма\s+(?:перевода|платежа|операции|покупки|оплаты|списания|к\s+списанию|зачисления|в\s+валюте\s+(?:карты|сч[её]та))(?:\s*\([^)]*\))?/i, pdfMoney)
    || after(new RegExp(L + '(?:Сумма|Списано|Оплачено|Зачислено|Переведено)(?:\\s*,\\s*(?:руб|₽)\\.?|\\s*\\((?:руб|₽)[^)]*\\))?(?![А-Яа-яЁё])', 'i'), pdfMoney)
    || 0;
  const date = after(/Дата(?:\s+и\s+время)?(?:\s+(?:операции|платежа|перевода|оплаты|списания|совершения\s+операции))?/i, pdfDateIn)
    || (lines.map(pdfDateIn).find(Boolean) || '');
  const name = v => {
    v = pdfQuotes(String(v || '').split(/\s{3,}/)[0]);
    if (v.length < 2 || /^[+\d\s().*-]+$/.test(v) || /^(?:Телефон|Номер|Сч[её]т|Карта|Банк|ИНН|БИК|КПП|Кор)/i.test(v)) return null;
    return v.slice(0, 60);
  };
  const title = after(/ФИО\s+получателя|(?:Наименование|Имя)\s+получателя|Получатель\s+платежа/i, name)
    || after(new RegExp(L + '(?:Получатель|Кому|Торговая\\s+точка|Магазин|Место\\s+(?:совершения\\s+)?операции|Название\\s+организации)(?![А-Яа-яЁё])', 'i'), name)
    || ((/(?:^|\n)\s*((?:ООО|ИП|АО|ПАО|ЗАО|НАО|МУП|ГУП)\s+[^\n]{2,60})/.exec(t) || [])[1] ? name(/(?:^|\n)\s*((?:ООО|ИП|АО|ПАО|ЗАО|НАО|МУП|ГУП)\s+[^\n]{2,60})/.exec(t)[1]) : '')
    || '';
  const what = after(new RegExp(L + '(?:Тип\\s+операции|Вид\\s+операции|Операция|Назначение(?:\\s+платежа)?)(?![А-Яа-яЁё])', 'i'), name) || '';
  const doc = after(/(?:Номер\s+(?:документа|операции|квитанции)|Идентификатор\s+операции|ID\s+операции|№\s*(?:документа|операции|квитанции)|Код\s+авторизации)/i,
    v => { const m = /^№?\s*([A-Za-zА-Яа-я0-9-]{4,40})/.exec(v); return m && /\d/.test(m[1]) ? m[1] : null; });
  if (!amount && !(date && title)) return null;
  const income = /(?:Входящий\s+перевод|Зачисление\s+(?:перевода|средств)|Вам\s+перевели|Поступление)/i.test(t) && !/(?:Исходящий|Списание\s+средств|Оплата\s+(?:товаров|услуг))/i.test(t);
  return { kind: 'pdf', type: income ? 'income' : 'expense', amount, date: date || todayStr(), title, note: what && what !== title ? what : '', chk: doc ? 'pdf:' + doc : '' };
}

/* --- на телефоне: страницы PDF картинками (рисует Android) --- */
async function pdfPagesNative(blob, max, width) {
  if (!(bridge && bridge.pdfPages)) return [];
  const b64v = await new Promise(res => { const r = new FileReader(); r.onload = () => { const s = String(r.result); res(s.slice(s.indexOf(',') + 1)); }; r.onerror = () => res(''); r.readAsDataURL(blob); });
  if (!b64v) return [];
  try { return JSON.parse(bridge.pdfPages(b64v, max || 10, width || 1240) || '[]').map(x => 'data:image/jpeg;base64,' + x); } catch (e) { return []; }
}
/** Что за чек внутри PDF: сначала по тексту, на телефоне — ещё и по QR-коду на первой странице. */
async function receiptFromPdf(blob) {
  let text = '';
  try { text = await pdfText(blob); } catch (e) { text = ''; }
  const r = receiptFromPdfText(text);
  if (r && (r.kind !== 'pdf' || r.amount)) return r;
  const pages = await pdfPagesNative(blob, 1, 1600);
  if (pages[0]) {
    const img = await loadImage(pages[0]).catch(() => null);
    const q = img ? await qrFromSource(img, img.naturalWidth, img.naturalHeight).catch(() => '') : '';
    const qr = q ? receiptFromText(q) : null;
    if (qr) return qr;
  }
  return r;
}
const pdfThumbs = {};
/** Миниатюра первой страницы (только на телефоне — там PDF рисует сам Android). */
async function pdfThumb(id) {
  if (!(bridge && bridge.pdfPages)) return '';
  if (pdfThumbs[id] !== undefined) return pdfThumbs[id];
  const blob = await getAttachment(id);
  pdfThumbs[id] = blob ? ((await pdfPagesNative(blob, 1, 216))[0] || '') : '';
  return pdfThumbs[id];
}
/** Просмотр PDF: на компьютере и в браузере — встроенный просмотрщик, на телефоне — страницы картинками. */
async function viewPdf(id, name, onDelete) {
  const raw = await getAttachment(id);
  if (!raw) { toast('Файл ещё не загрузился из облака — попробуйте после синхронизации'); return; }
  const blob = raw.type === 'application/pdf' ? raw : new Blob([raw], { type: 'application/pdf' });
  let url = '', content;
  if (window.AndroidBridge) {
    if (!bridge.pdfPages) { saveBlob(name, blob); return; } // старая оболочка — только сохранить
    toast('Открываю PDF…');
    const pages = await pdfPagesNative(blob, 20, 1240);
    $('toast').hidden = true;
    content = el('div', { class: 'vpages' }, pages.length ? pages.map((src, i) => el('img', { src, alt: 'Страница ' + (i + 1) }))
      : el('p', { class: 'vpempty' }, 'Этот PDF не получается показать (возможно, он защищён паролем). Его можно сохранить и открыть другим приложением.'));
  } else {
    url = URL.createObjectURL(blob);
    content = el('iframe', { src: url, class: 'vdoc', title: name });
  }
  const v = el('div', { class: 'viewer' }, content,
    el('div', { class: 'bar2' },
      onDelete ? el('button', { class: 'danger', onclick: () => { if (confirm('Открепить этот PDF от операции?')) { v.__close(); onDelete(); } } }, 'Удалить') : null,
      el('button', { onclick: () => saveBlob(name, blob) }, '⬇ Сохранить'),
      el('button', { class: 'primary', onclick: () => v.__close() }, 'Закрыть')));
  v.__close = () => { v.remove(); if (url) URL.revokeObjectURL(url); };
  document.body.appendChild(v);
}
