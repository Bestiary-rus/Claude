/* ---------- файлы: любые файлы до 500 МБ — фото, видео, музыка, документы ----------
   Содержимое лежит в том же хранилище, что и вложения паролей: кусками по 4 МБ, каждый кусок зашифрован ключом базы.
   В базе (state.docs) — только название, размер, тип и ссылка на маленькую копию фото для сетки. */
const MAX_DOC = 500 * 1048576;
const DOC_EXT = {
  image: /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i,
  video: /\.(mp4|m4v|mov|mkv|webm|avi|3gp|wmv)$/i,
  audio: /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|wma|amr)$/i
};
function docKind(name, mime) {
  mime = mime || '';
  if (/^image\//.test(mime) || DOC_EXT.image.test(name)) return 'image';
  if (/^video\//.test(mime) || DOC_EXT.video.test(name)) return 'video';
  if (/^audio\//.test(mime) || DOC_EXT.audio.test(name)) return 'audio';
  return 'doc';
}
const DOC_ICON = { image: '🖼️', video: '🎬', audio: '🎵', doc: '📄' };
function docIcon(d) {
  if (d.kind !== 'doc') return DOC_ICON[d.kind];
  if (/\.pdf$/i.test(d.name)) return '📕';
  if (/\.(zip|rar|7z|tar|gz)$/i.test(d.name)) return '🗜️';
  if (/\.(docx?|odt|rtf|txt|md)$/i.test(d.name)) return '📝';
  if (/\.(xlsx?|ods|csv)$/i.test(d.name)) return '📊';
  if (/\.(pptx?|odp|key)$/i.test(d.name)) return '📽️';
  if (/\.(apk|exe|msi|dmg)$/i.test(d.name)) return '📦';
  return '📄';
}
const DOC_VIEWS = { files: ['Все файлы', null, 'Все'], fmedia: ['Фото и видео', ['image', 'video'], 'Фото, видео'], faudio: ['Музыка', ['audio'], 'Музыка'], fdocs: ['Документы', ['doc'], 'Документы'] };
let dq = '';

/** Маленькая копия фото для сетки (хранится отдельным зашифрованным файлом). */
function thumbImage(file, size) {
  return new Promise(res => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, size / Math.min(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
}

/** Выбор файлов и добавление в раздел. */
function pickDocs() {
  if (!dek) { go('files', true); toast('Сначала поставьте мастер-пароль — файлы хранятся только зашифрованными'); return; }
  const inp = el('input', { type: 'file', multiple: true, style: 'display:none' });
  inp.addEventListener('change', () => { const list = [].slice.call(inp.files || []); inp.remove(); if (list.length) addDocs(list); });
  document.body.appendChild(inp);
  inp.click();
}
async function addDocs(list) {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* браузер не дал — не страшно */ }
  let ok = 0, big = 0;
  for (let n = 0; n < list.length; n++) {
    const file = list[n];
    if (file.size > MAX_DOC) { big++; continue; }
    const id = uid(), kind = docKind(file.name, file.type), label = list.length > 1 ? ' (' + (n + 1) + ' из ' + list.length + ')' : '';
    pendingFiles[id] = 1;
    let thumb = '';
    try {
      toast('Добавляю «' + file.name + '»' + label + '…');
      await putAttachment(id, file, file.size > 3 * 1048576 ? pct => toast('Добавляю «' + file.name + '»' + label + '… ' + Math.round(pct * 100) + '%') : null);
      if (kind === 'image' && file.size < 60 * 1048576) {
        const t = await thumbImage(file, 360);
        if (t && DATA_RE.test(t)) { thumb = uid(); pendingFiles[thumb] = 1; await rput(thumb, t); }
      }
      state.docs.unshift(touch({ id, name: file.name.slice(0, 160) || 'файл', size: file.size, mime: (file.type || '').slice(0, 80), kind, thumb, added: todayStr(), fav: false }));
      state.counters.docsAdded = (state.counters.docsAdded || 0) + 1;
      ok++;
    } catch (e) {
      await delAttachment(id);
      toast('Не получилось добавить «' + file.name + '»');
    } finally { delete pendingFiles[id]; if (thumb) delete pendingFiles[thumb]; }
  }
  if (ok) { commit(); syncSoon(1500); }
  toast((ok ? 'Добавлено файлов: ' + ok : 'Файлы не добавлены') + (big ? '. Больше 500 МБ — не поместились: ' + big : ''));
}

/* ----- просмотр ----- */
const thumbCache = {};
async function docThumbUrl(d) {
  if (!d.thumb) return null;
  if (thumbCache[d.thumb]) return thumbCache[d.thumb];
  const v = await rget(d.thumb);
  return v && DATA_RE.test(v) ? (thumbCache[d.thumb] = v) : null;
}
async function docBlob(d) {
  toast(d.size > 8 * 1048576 ? 'Открываю «' + d.name + '»…' : 'Открываю…');
  const b = await getAttachment(d.id);
  if (!b) { toast('Файл ещё не загрузился из облака — попробуйте после синхронизации'); return null; }
  const t = $('toast'); if (t) t.hidden = true;
  return d.mime && b.type !== d.mime ? new Blob([b], { type: d.mime }) : b;
}
async function openDoc(d) {
  const blob = await docBlob(d);
  if (!blob) return;
  const url = URL.createObjectURL(blob), free = () => URL.revokeObjectURL(url);
  if (d.kind === 'image') { viewImage(url, () => deleteDoc(d, true), free); return; }
  if (d.kind === 'audio') { free(); playAudio([d], 0, blob); return; }
  if (d.kind === 'video') {
    const v = el('div', { class: 'viewer' }, el('video', { src: url, controls: true, autoplay: true, playsInline: true, class: 'vplay' }),
      el('div', { class: 'bar2' }, el('button', { onclick: () => saveBlob(d.name, blob) }, '⬇ Сохранить'), el('button', { class: 'primary', onclick: () => v.__close() }, 'Закрыть')));
    v.__close = () => { const vid = v.querySelector('video'); try { vid.pause(); } catch (e) { /* уже остановлено */ } v.remove(); free(); };
    document.body.appendChild(v);
    return;
  }
  if (/\.pdf$/i.test(d.name) && !window.AndroidBridge) {   // на телефоне встроенного просмотра PDF нет — там «Сохранить»
    const v = el('div', { class: 'viewer' }, el('iframe', { src: url, class: 'vdoc', title: d.name }),
      el('div', { class: 'bar2' }, el('button', { onclick: () => saveBlob(d.name, blob) }, '⬇ Сохранить'), el('button', { class: 'primary', onclick: () => v.__close() }, 'Закрыть')));
    v.__close = () => { v.remove(); free(); };
    document.body.appendChild(v);
    return;
  }
  free();
  saveBlob(d.name, blob);
}

/* ----- музыка: проигрыватель с очередью ----- */
function playAudio(queue, start, firstBlob) {
  let i = start, url = '', closed = false, audio = null;
  openSheet('🎵 Плеер', (body, close) => {
    const title = el('b', { class: 'ptitle' }), sub = el('small', { class: 'muted' });
    audio = el('audio', { controls: true, autoplay: true, class: 'aplay' });
    const list = el('div', { class: 'plist' });
    const load = async (k, blob) => {
      i = (k + queue.length) % queue.length;
      const d = queue[i];
      title.textContent = d.name.replace(/\.[^.]+$/, ''); sub.textContent = fileSize(d.size) + (queue.length > 1 ? ' · ' + (i + 1) + ' из ' + queue.length : '');
      [].forEach.call(list.children, (r, n) => r.classList.toggle('on', n === i));
      const b = blob || await getAttachment(d.id);
      if (closed) return;
      if (!b) { toast('«' + d.name + '» ещё не загрузился из облака'); return; }
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(d.mime && b.type !== d.mime ? new Blob([b], { type: d.mime }) : b);
      audio.src = url;
      audio.play().catch(() => { /* браузер ждёт нажатия — кнопка «▶» есть */ });
    };
    audio.addEventListener('ended', () => { if (queue.length > 1) load(i + 1); });
    queue.forEach((d, n) => list.appendChild(el('button', { class: 'optrow', onclick: () => load(n) }, el('span', { class: 'grow' }, d.name.replace(/\.[^.]+$/, '')), el('small', { class: 'muted' }, fileSize(d.size)))));
    body.appendChild(el('div', { class: 'player' }, el('div', { class: 'pcover' }, '🎵'), title, sub, audio,
      queue.length > 1 ? el('div', { class: 'row', style: 'justify-content:center;margin-top:6px' },
        el('button', { 'aria-label': 'Предыдущий трек', onclick: () => load(i - 1) }, '⏮'), el('button', { 'aria-label': 'Следующий трек', onclick: () => load(i + 1) }, '⏭')) : null));
    if (queue.length > 1) body.appendChild(list);
    load(start, firstBlob);
  }, () => { closed = true; try { audio.pause(); } catch (e) { /* уже */ } if (url) URL.revokeObjectURL(url); });
}

/* ----- действия ----- */
function deleteDoc(d, asked) {
  if (!asked && !confirm('Удалить «' + d.name + '»? Файл удалится с этого устройства и из облака.')) return;
  state.docs = state.docs.filter(x => x !== d);
  delAttachment(d.id); if (d.thumb) delAttachment(d.thumb);
  commit(); toast('Файл удалён');
}
function docMenu(d) {
  openSheet(docIcon(d) + ' ' + d.name, (body, close) => {
    const item = (ic, t, s, fn, cls) => el('button', { class: 'item', onclick: () => { close(); fn(); } }, el('span', { class: 'ic' }, ic), el('span', { class: 't' }, el('b', { class: cls || '' }, t), s ? el('small', null, s) : null));
    body.appendChild(el('p', { class: 'muted', style: 'margin-top:0;font-size:13px' }, fileSize(d.size) + ' · добавлен ' + fmtDate(d.added) + (d.mime ? ' · ' + d.mime : '')));
    body.appendChild(el('div', null,
      item(d.kind === 'audio' ? '▶' : '👁', d.kind === 'audio' ? 'Слушать' : 'Открыть', null, () => openDoc(d)),
      item('⬇', 'Сохранить на устройство', window.AndroidBridge && d.size > 45 * 1048576 ? 'Больше 45 МБ — сохраняется с компьютера' : 'Обычная копия, без шифрования', async () => { const b = await docBlob(d); if (b) saveBlob(d.name, b); }),
      item(d.fav ? '★' : '☆', d.fav ? 'Убрать из избранного' : 'В избранное', null, () => { d.fav = !d.fav; touch(d); commit(); }),
      item('✎', 'Переименовать', null, () => renameDoc(d)),
      item('🗑️', 'Удалить', 'С этого устройства и из облака', () => deleteDoc(d), 'exp')));
  });
}
function renameDoc(d) {
  openSheet('Переименовать', (body, close) => {
    const inp = el('input', { maxLength: 160, value: d.name });
    body.appendChild(el('form', { onsubmit: e => { e.preventDefault(); const v = inp.value.trim(); if (!v) return; d.name = v; touch(d); close(); commit(); } },
      field('Название', inp), el('button', { class: 'primary', style: 'width:100%' }, 'Сохранить')));
    setTimeout(() => inp.focus(), 50);
  });
}

/* ----- экраны ----- */
function filesScreen(key) {
  return view => {
    const [title, kinds] = DOC_VIEWS[key];
    view.appendChild(header(title, dek && state.docs.length ? el('button', { class: 'small primary', onclick: pickDocs }, '＋ Добавить') : null));
    if (!dek) { needPassword(view, '📁 Здесь можно хранить любые файлы до 500 МБ: фото, видео, музыку, документы. Они шифруются тем же мастер-паролем, что и пароли, и синхронизируются через ваше облако. Придумайте мастер-пароль, чтобы начать.'); return; }
    // переключатель видов: на телефоне в нижней панели только часть из них
    view.appendChild(seg(Object.keys(DOC_VIEWS).map(k => ({ value: k, label: DOC_VIEWS[k][2] })), key, v => go(v, true)));
    const all = state.docs.filter(d => !kinds || kinds.indexOf(d.kind) >= 0);
    const total = all.reduce((s, d) => s + d.size, 0);
    const info = el('div', { class: 'card fstat' }, el('div', { class: 'row' }, el('span', { class: 'ic' }, key === 'faudio' ? '🎵' : key === 'fmedia' ? '🖼️' : key === 'fdocs' ? '📄' : '📁'),
      el('span', { class: 't grow' }, el('b', null, all.length ? 'Файлов: ' + all.length + ' · ' + fileSize(total) : 'Пока пусто'), el('small', { class: 'muted' }, 'Каждый файл — до 500 МБ, хранится зашифрованным')),
      key === 'faudio' && all.length ? el('button', { class: 'primary', onclick: () => playAudio(all.slice(), 0) }, '▶ Слушать всё') : null));
    view.appendChild(info);
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(s => {
      if (s && s.quota) info.appendChild(el('small', { class: 'muted', style: 'display:block;margin-top:8px' }, 'Свободно для файлов на этом устройстве: около ' + fileSize(Math.max(0, s.quota - (s.usage || 0)))));
    }).catch(() => {});
    if (!all.length) {
      view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, key === 'faudio' ? '🎵' : key === 'fmedia' ? '🖼️' : '📁'),
        el('p', null, key === 'faudio' ? 'Добавьте музыку — она будет играть прямо здесь, по очереди.' : key === 'fmedia' ? 'Добавьте фото и видео — они будут видны сеткой, открываются на весь экран.' : 'Добавьте любые файлы: фото, видео, музыку, документы, архивы.'),
        el('button', { class: 'primary', onclick: pickDocs }, '＋ Добавить файлы')));
      return;
    }
    const search = el('input', { type: 'search', placeholder: '🔍 Поиск по названию', value: dq, 'aria-label': 'Поиск файлов', oninput: () => { dq = search.value; draw(); } });
    view.appendChild(search);
    const box = el('div', { class: key === 'fmedia' ? 'mgrid' : 'card' });
    view.appendChild(box);
    function draw() {
      box.textContent = '';
      const q = dq.trim().toLowerCase();
      const rows = all.filter(d => !q || d.name.toLowerCase().indexOf(q) >= 0)
        .sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (a.added < b.added ? 1 : a.added > b.added ? -1 : 0));
      if (!rows.length) { box.appendChild(el('div', { class: 'empty' }, 'Ничего не нашлось')); return; }
      if (key === 'fmedia') {
        rows.forEach(d => {
          const t = el('button', { class: 'mtile', title: d.name, onclick: () => openDoc(d), oncontextmenu: e => { e.preventDefault(); docMenu(d); } },
            el('span', { class: 'mi' }, docIcon(d)), d.kind === 'video' ? el('span', { class: 'mbadge' }, '▶') : null, d.fav ? el('span', { class: 'mfav' }, '★') : null);
          docThumbUrl(d).then(u => { if (u) { t.style.backgroundImage = 'url(' + u + ')'; t.classList.add('has'); } });
          box.appendChild(t);
        });
        return;
      }
      rows.forEach(d => {
        const ic = el('span', { class: 'ic' }, docIcon(d));
        if (d.thumb) docThumbUrl(d).then(u => { if (u) { ic.textContent = ''; ic.style.backgroundImage = 'url(' + u + ')'; ic.classList.add('thumb'); } });
        box.appendChild(el('div', { class: 'item' },
          el('button', { class: 'rowbtn', onclick: () => d.kind === 'audio' && key === 'faudio' ? playAudio(rows.filter(x => x.kind === 'audio'), rows.filter(x => x.kind === 'audio').indexOf(d)) : openDoc(d) }, ic,
            el('span', { class: 't' }, el('b', null, (d.fav ? '★ ' : '') + d.name), el('small', null, fileSize(d.size) + ' · ' + fmtDate(d.added)))),
          el('button', { class: 'small ghost', 'aria-label': 'Действия с файлом', onclick: () => docMenu(d) }, '⋯')));
      });
    }
    draw();
    view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Нажмите на файл, чтобы открыть; «⋯» — сохранить, переименовать, удалить. ' +
      (key === 'fmedia' ? 'Долгое нажатие на плитку — те же действия. ' : '') + 'Крупные файлы уходят в облако кусками при синхронизации.'));
  };
}
Object.keys(DOC_VIEWS).forEach(k => { screens[k] = filesScreen(k); });
