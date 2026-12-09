import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const sb = createClient('https://kervlhdyzpdcvasoetie.supabase.co', 'sb_publishable_zJ95W98-XfOuUvbG4PMtXw_1Cd3BANe');
const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
let user = null, recovering = false;
const S = { cats: null, meds: [], logs: [], records: [], weights: [], quotes: [], settings: { theme: {}, tutor: {} }, from: null, histMonth: null, histSel: null, agMonth: null, sel: null };

/* ---------- utilitários ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => iso(new Date());
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fd = (s) => (s ? parse(s).toLocaleDateString('pt-BR') : '');
const fdShort = (s) => (s ? parse(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') : '');
const daysUntil = (s) => Math.round((parse(s) - parse(todayISO())) / 86400000);
const sortT = (a) => [...(a || [])].sort();
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const br = (n) => String(n).replace('.', ',');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function age(b) {
  if (!b) return '';
  const d = parse(b), n = new Date();
  let m = (n.getFullYear() - d.getFullYear()) * 12 + n.getMonth() - d.getMonth();
  if (n.getDate() < d.getDate()) m--;
  if (m < 0) return '';
  const y = Math.floor(m / 12), r = m % 12;
  if (!y) return `${r} ${r === 1 ? 'mês' : 'meses'}`;
  return `${y} ${y === 1 ? 'ano' : 'anos'}${r ? ` e ${r} ${r === 1 ? 'mês' : 'meses'}` : ''}`;
}
function toast(m) { const t = document.getElementById('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2400); }
function fail(e) { console.error(e); toast('Não deu certo: ' + (e?.message || e)); }
const dueBadge = (due, doneLabel = 'em dia') => {
  if (!due) return '';
  const d = daysUntil(due);
  if (d < 0) return `<span class="bd bad">atrasado ${-d} d</span>`;
  if (d === 0) return '<span class="bd warn">hoje</span>';
  if (d <= 30) return `<span class="bd warn">em ${d} d</span>`;
  return `<span class="bd ok">${doneLabel}</span>`;
};

/* ---------- tema ---------- */
const FONTS = ['Nunito', 'Poppins', 'Quicksand', 'Comfortaa', 'Baloo 2', 'Inter', 'Lora', 'Playfair Display'];
const PRESETS = {
  clara: { name: 'Clara', p: '#5b4fc4', a: '#f1a7c4', bg: '#f6f5fb', mode: 'claro', font: 'Nunito' },
  escura: { name: 'Escura elegante', p: '#d8b46a', a: '#8e7cc3', bg: '#16151b', mode: 'escuro', font: 'Lora' },
  suave: { name: 'Suave e fofa', p: '#ee9a7c', a: '#7cc6a4', bg: '#eef7f2', mode: 'claro', font: 'Quicksand' },
  rosa: { name: 'Rosa e piscina', p: '#e75a9a', a: '#1fc2c9', bg: '#fff4f9', mode: 'claro', font: 'Poppins' },
};
function lum(hex) { const c = hex.replace('#', ''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16) / 255); return 0.299 * r + 0.587 * g + 0.114 * b; }
function applyTheme(t) {
  t = { ...PRESETS.clara, ...t };
  const dark = t.mode === 'escuro', r = document.documentElement.style;
  r.setProperty('--p', t.p); r.setProperty('--a', t.a); r.setProperty('--bg', t.bg);
  r.setProperty('--card', dark ? `color-mix(in srgb, ${t.bg} 88%, #ffffff)` : `color-mix(in srgb, ${t.bg} 18%, #ffffff)`);
  r.setProperty('--ink', dark ? '#f3f0ea' : '#1f1d29');
  r.setProperty('--mut', dark ? '#a9a5b3' : '#777483');
  r.setProperty('--line', dark ? 'rgba(255,255,255,.1)' : `color-mix(in srgb, ${t.p} 10%, #e7e5ee)`);
  r.setProperty('--onp', lum(t.p) > 0.62 ? '#1b1a20' : '#ffffff');
  r.setProperty('--font', `'${t.font}'`);
  document.getElementById('fontlink').href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(t.font)}:wght@400;700;800&display=swap`;
  document.querySelector('meta[name=theme-color]').content = t.bg;
  try { localStorage.setItem('gatos_theme', JSON.stringify(t)); } catch {}
}
try { applyTheme(JSON.parse(localStorage.getItem('gatos_theme') || '{}')); } catch { applyTheme({}); }

/* ---------- fotos ---------- */
let photoMap = {};
try { photoMap = JSON.parse(localStorage.getItem('gatos_fotos') || '{}'); } catch {}
async function photoUrl(path) {
  if (!path) return null;
  const h = photoMap[path];
  if (h && h.exp > Date.now()) return h.url;
  const { data, error } = await sb.storage.from('fotos').createSignedUrl(path, 7 * 86400);
  if (error) return null;
  photoMap[path] = { url: data.signedUrl, exp: Date.now() + 6.5 * 86400000 };
  try { localStorage.setItem('gatos_fotos', JSON.stringify(photoMap)); } catch {}
  return data.signedUrl;
}
const photoNow = (path) => (path && photoMap[path]?.exp > Date.now() ? photoMap[path].url : null);
function compress(file, max = 1200) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao processar a foto'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => rej(new Error('Não consegui abrir essa imagem'));
    img.src = URL.createObjectURL(file);
  });
}
async function uploadPhoto(file, prefix) {
  const blob = await compress(file);
  const path = `${user.id}/${prefix}-${Date.now()}.jpg`;
  const up = await sb.storage.from('fotos').upload(path, blob, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  return path;
}
function pickFile() {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => res(i.files[0] || null); i.click();
  });
}

/* ---------- modal ---------- */
function modal(title, html, mount) {
  modalRoot.innerHTML = `<div class="ovl"><div class="sheet"><h3>${esc(title)}</h3>${html}</div></div>`;
  const o = modalRoot.firstElementChild;
  o.addEventListener('click', (e) => { if (e.target === o) closeModal(); });
  mount?.(o.querySelector('.sheet'));
}
const closeModal = () => (modalRoot.innerHTML = '');
function timesField(label, initial) {
  return `<div class="tf" data-times='${esc(JSON.stringify(sortT(initial)))}'><div style="font-size:13px;color:var(--mut);font-weight:700">${label}</div><div class="tms"></div>
    <div class="tadd"><input type="time"><button type="button" class="sb tadd-b">Adicionar</button></div></div>`;
}
function mountTimes(root) {
  const box = root.querySelector('.tf'); if (!box) return () => [];
  let times = JSON.parse(box.dataset.times);
  const list = box.querySelector('.tms'), inp = box.querySelector('input');
  const draw = () => (list.innerHTML = times.length ? times.map((t, i) => `<span>${t} <button type="button" data-i="${i}">✕</button></span>`).join('') : '<span style="background:none;color:var(--mut);font-weight:400;padding-left:0">Nenhum horário</span>');
  const add = () => { if (inp.value && !times.includes(inp.value)) times = sortT([...times, inp.value]); inp.value = ''; draw(); };
  list.onclick = (e) => { const i = e.target.dataset.i; if (i !== undefined) { times.splice(+i, 1); draw(); } };
  box.querySelector('.tadd-b').onclick = add;
  draw();
  return () => { add(); return times; };
}
const F = (label, name, val = '', type = 'text', extra = '') => `<label class="f">${label}<input type="${type}" name="${name}" value="${esc(val)}" ${extra}></label>`;
const FT = (label, name, val = '') => `<label class="f">${label}<textarea name="${name}">${esc(val)}</textarea></label>`;
const FS = (label, name, opts, val = '') => `<label class="f">${label}<select name="${name}"><option value="">-</option>${opts.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
const FL = (label, name, opts, val = '') => { const id = 'dl' + Math.random().toString(36).slice(2, 7); return `<label class="f">${label}<input name="${name}" list="${id}" value="${esc(val)}" autocomplete="off"><datalist id="${id}">${opts.map((o) => `<option>${esc(o)}</option>`).join('')}</datalist></label>`; };
const btns = (canDel) => `<div class="err" hidden></div><button class="btn" type="submit">Salvar</button>${canDel ? '<button type="button" class="btn dg" data-del>Apagar</button>' : ''}<button type="button" class="btn gh" data-close>Cancelar</button>`;
function formModal(title, html, { onSave, onDel, mount }) {
  modal(title, `<form>${html}${btns(!!onDel)}</form>`, (s) => {
    const extra = mount?.(s);
    s.querySelector('[data-close]').onclick = closeModal;
    s.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm('Apagar este registro? Não dá para desfazer.')) return;
      try { await onDel(); closeModal(); render(); } catch (e) { fail(e); }
    });
    s.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const b = s.querySelector('.btn'); b.disabled = true; b.textContent = 'Salvando…';
      try { await onSave(new FormData(e.target), extra); closeModal(); render(); }
      catch (err) { b.disabled = false; b.textContent = 'Salvar'; const x = s.querySelector('.err'); x.hidden = false; x.textContent = err.message || String(err); }
    };
  });
}

/* ---------- login ---------- */
function renderLogin(msg = '', ok = false) {
  app.innerHTML = `<div class="login"><div class="lg">🐾</div><h1>Meus Gatos</h1><div class="sub">Entre com a sua conta</div>
    <form id="lf">${F('E-mail', 'email', '', 'email', 'autocomplete="username" required')}${F('Senha', 'password', '', 'password', 'autocomplete="current-password" required')}
    ${msg ? `<div class="err" ${ok ? 'style="color:var(--ok)"' : ''}>${esc(msg)}</div>` : ''}
    <button class="btn">Entrar</button><button type="button" class="btn gh" id="forgot">Esqueci minha senha</button></form></div>`;
  document.getElementById('forgot').onclick = async () => {
    const email = document.querySelector('#lf [name=email]').value.trim();
    if (!email) return renderLogin('Digite seu e-mail e toque de novo em "Esqueci minha senha".');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '?recuperar=1' });
    renderLogin(error ? error.message : 'Pronto! Enviamos um link para criar uma senha nova. Veja também o spam.', !error);
  };
  document.getElementById('lf').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    e.target.querySelector('.btn').disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email').trim(), password: f.get('password') });
    if (error) renderLogin(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
  };
}
function renderNewPassword(msg = '') {
  app.innerHTML = `<div class="login"><div class="lg">🔑</div><h1>Nova senha</h1><div class="sub">Crie a senha que você vai usar para entrar</div>
    <form id="pf">${F('Nova senha', 'p1', '', 'password', 'autocomplete="new-password" minlength="6" required')}${F('Repita a senha', 'p2', '', 'password', 'autocomplete="new-password" minlength="6" required')}
    ${msg ? `<div class="err">${esc(msg)}</div>` : ''}<button class="btn">Salvar senha</button>${user ? '<button type="button" class="btn gh" id="pc">Cancelar</button>' : ''}</form></div>`;
  document.getElementById('pc')?.addEventListener('click', () => { recovering = false; render(); });
  document.getElementById('pf').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    if (f.get('p1') !== f.get('p2')) return renderNewPassword('As senhas não são iguais.');
    const { error } = await sb.auth.updateUser({ password: f.get('p1') });
    if (error) return renderNewPassword(error.message);
    recovering = false; toast('Senha alterada'); location.hash = '#/'; render();
  };
}

/* ---------- tarefas do dia ---------- */
function tasksFor(cat, meds, day) {
  const t = [], meals = sortT(cat.meal_times);
  const per = cat.food_grams_per_day && meals.length ? Math.round((cat.food_grams_per_day / meals.length) * 10) / 10 : null;
  if (meals.length) meals.forEach((h) => t.push({ kind: 'racao', slot: h, med: null, title: `Ração das ${h}`, det: [cat.food_name, per ? `${br(per)} g` : ''].filter(Boolean).join(' · ') }));
  else t.push({ kind: 'racao', slot: 'dia', med: null, title: 'Ração do dia', det: [cat.food_name, cat.food_grams_per_day ? `${br(cat.food_grams_per_day)} g` : ''].filter(Boolean).join(' · ') });
  t.push({ kind: 'agua', slot: 'dia', med: null, title: 'Água fresca', det: 'Trocar e completar o pote' });
  meds.filter((m) => m.active && (!m.start_date || m.start_date <= day) && (!m.end_date || m.end_date >= day)).forEach((m) => {
    const ts = sortT(m.times);
    (ts.length ? ts : ['dia']).forEach((h) => t.push({ kind: 'remedio', slot: h, med: m.id, title: `${m.name}${h !== 'dia' ? ` às ${h}` : ''}`, det: m.dose || '' }));
  });
  return t;
}
const lk = (k, m, s) => `${k}|${m || ''}|${s}`;

/* ---------- registros genéricos ---------- */
const SPEC = {
  vacina: { label: 'vacina', title: ['Vacina', ['V3', 'V4', 'V5', 'Antirrábica', 'FeLV', 'Giárdia']], date: 'Aplicada em', due: 'Próximo reforço', fields: [['lote', 'Lote'], ['vet', 'Aplicada por']], photo: 'Foto do comprovante' },
  dieta: { label: 'mudança de dieta', title: ['Nova ração / dieta', []], date: 'A partir de', fields: [['motivo', 'Motivo'], ['transicao', 'Como foi a transição', 'textarea']] },
  parasita: { label: 'antiparasitário', title: ['Produto', []], date: 'Aplicado em', due: 'Próxima dose', fields: [['tipo', 'Tipo', 'select', ['Vermífugo', 'Antipulgas', 'Carrapaticida', 'Combo (pulgas + vermes)', 'Coleira']], ['dose', 'Dose']] },
  exame: { label: 'exame', title: ['Tipo de exame', ['Hemograma', 'Bioquímico', 'Urina', 'Fezes', 'FIV/FeLV', 'Raio-X', 'Ultrassom', 'Ecocardiograma', 'T4 / tireoide', 'Check-up completo']], date: 'Data', fields: [['lab', 'Laboratório / clínica']], photo: 'Foto do laudo', ind: true },
  consulta: { label: 'consulta', title: ['Motivo', ['Check-up', 'Vacina', 'Retorno', 'Emergência', 'Castração', 'Dente', 'Pele', 'Outro']], date: 'Data', due: 'Retorno', fields: [['vet', 'Veterinária'], ['diag', 'Diagnóstico', 'textarea'], ['presc', 'Prescrição', 'textarea'], ['custo', 'Valor (R$)']] },
  diario: { label: 'sintoma', title: ['O que aconteceu', ['Vômito', 'Bola de pelo', 'Diarreia', 'Cocô diferente', 'Xixi fora da caixa', 'Sangue na urina', 'Não comeu', 'Bebendo muita água', 'Apatia', 'Espirros', 'Coceira', 'Ferimento', 'Mancando']], date: 'Data', fields: [['hora', 'Hora', 'time'], ['int', 'Intensidade', 'select', ['Leve', 'Moderada', 'Forte']]], photo: 'Foto (opcional)' },
  higiene: { label: 'cuidado', title: ['Cuidado', ['Banho', 'Corte de unhas', 'Escovação dos dentes', 'Escovação do pelo', 'Limpeza de ouvido', 'Troca total da areia', 'Limpeza do bebedouro']], date: 'Feito em', due: 'Próxima vez' },
  evento: { label: 'compromisso', title: ['O quê', ['Check-up', 'Consulta', 'Exame', 'Vacina', 'Castração', 'Banho e tosa', 'Retorno']], date: 'Data', fields: [['hora', 'Hora', 'time'], ['local', 'Local']] },
  condicao: { label: 'condição', title: ['Descrição', []], date: 'Desde / data', fields: [['tipo', 'Tipo', 'select', ['Alergia', 'Doença crônica', 'Cirurgia', 'Internação', 'Intolerância alimentar', 'Fratura', 'Outra']], ['trat', 'Tratamento / cuidados', 'textarea']] },
};
const IND_NAMES = ['Hemácias', 'Hematócrito', 'Hemoglobina', 'Leucócitos', 'Plaquetas', 'Ureia', 'Creatinina', 'SDMA', 'ALT (TGP)', 'AST (TGO)', 'Fosfatase alcalina', 'Glicose', 'Proteínas totais', 'Albumina', 'Globulinas', 'Fósforo', 'Potássio', 'Sódio', 'Cálcio', 'Colesterol', 'Triglicerídeos', 'T4 total', 'Densidade urinária', 'pH urinário', 'Proteína urinária'];
function recordForm(cat, type, rec = null, preset = {}) {
  const sp = SPEC[type], d = rec?.data || {}, v = { title: preset.title ?? rec?.title ?? '', date: rec?.date ?? preset.date ?? todayISO(), due: rec?.due ?? '' };
  let html = FL(sp.title[0], 'title', sp.title[1], v.title);
  for (const [k, l, t, o] of sp.fields || []) html += t === 'select' ? FS(l, 'd_' + k, o, d[k]) : t === 'textarea' ? FT(l, 'd_' + k, d[k]) : F(l, 'd_' + k, d[k] ?? '', t || 'text');
  html += sp.due ? `<div class="two">${F(sp.date, 'date', v.date, 'date')}${F(sp.due, 'due', v.due, 'date')}</div>` : F(sp.date, 'date', v.date, 'date');
  if (sp.ind) html += `<div style="font-size:13px;color:var(--mut);font-weight:700;margin-bottom:6px">Indicadores (opcional)</div>
    <div class="irow" style="font-size:11px;color:var(--mut);font-weight:800"><span>Nome</span><span>Valor</span><span>Unid.</span><span>Mín</span><span>Máx</span><span></span></div>
    <div id="inds"></div><datalist id="indn">${IND_NAMES.map((n) => `<option>${n}</option>`).join('')}</datalist><button type="button" class="sb" id="addind" style="margin-bottom:14px">＋ Indicador</button>`;
  if (sp.photo) html += `<label class="f">${sp.photo}<input type="file" name="photo" accept="image/*"></label>${rec?.photo_path && photoNow(rec.photo_path) ? `<img class="thumb" src="${esc(photoNow(rec.photo_path))}" style="margin:-4px 0 12px">` : ''}`;
  html += FT('Observações', 'notes', rec?.notes);
  formModal(`${rec ? 'Editar' : 'Novo(a)'} ${sp.label}`, html, {
    mount: (s) => {
      if (!sp.ind) return null;
      const box = s.querySelector('#inds');
      const add = (i = {}) => {
        const r = document.createElement('div'); r.className = 'irow';
        r.innerHTML = `<input list="indn" placeholder="Creatinina" value="${esc(i.nome)}"><input inputmode="decimal" value="${esc(i.valor ?? '')}"><input value="${esc(i.unid)}"><input inputmode="decimal" value="${esc(i.min ?? '')}"><input inputmode="decimal" value="${esc(i.max ?? '')}"><button type="button">✕</button>`;
        r.querySelector('button').onclick = () => r.remove();
        r.querySelector('input').onchange = (e) => { const prev = lastIndicator(cat.id, e.target.value, null); if (prev) { const ins = r.querySelectorAll('input'); if (!ins[2].value) ins[2].value = prev.unid || ''; if (!ins[3].value) ins[3].value = prev.min ?? ''; if (!ins[4].value) ins[4].value = prev.max ?? ''; } };
        box.appendChild(r);
      };
      (d.ind?.length ? d.ind : [{}]).forEach(add);
      s.querySelector('#addind').onclick = () => add();
      return () => [...box.querySelectorAll('.irow')].map((r) => { const x = r.querySelectorAll('input'); return { nome: x[0].value.trim(), valor: num(x[1].value), unid: x[2].value.trim(), min: num(x[3].value), max: num(x[4].value) }; }).filter((i) => i.nome && i.valor !== null);
    },
    onSave: async (f, getInd) => {
      const data = { ...d };
      for (const [k] of sp.fields || []) data[k] = f.get('d_' + k) || null;
      if (getInd) data.ind = getInd();
      const row = { cat_id: cat.id, type, title: (f.get('title') || '').trim() || null, date: f.get('date') || null, due: f.get('due') || null, notes: f.get('notes') || null, data };
      const file = f.get('photo');
      if (file && file.size) { row.photo_path = await uploadPhoto(file, type); await photoUrl(row.photo_path); }
      const q = rec ? sb.from('records').update(row).eq('id', rec.id).select().single() : sb.from('records').insert(row).select().single();
      const { data: saved, error } = await q; if (error) throw error;
      if (rec?.photo_path && row.photo_path) sb.storage.from('fotos').remove([rec.photo_path]);
      const i = S.records.findIndex((x) => x.id === saved.id);
      if (i >= 0) S.records[i] = saved; else S.records.unshift(saved);
      S.records.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    },
    onDel: rec ? async () => {
      const { error } = await sb.from('records').delete().eq('id', rec.id); if (error) throw error;
      if (rec.photo_path) sb.storage.from('fotos').remove([rec.photo_path]);
      S.records = S.records.filter((x) => x.id !== rec.id);
    } : null,
  });
}
function recList(cat, type, opts = {}) {
  const list = recs(cat.id, type);
  if (!list.length) return `<div class="empty">${opts.empty || 'Nada registrado ainda.'}</div>`;
  return list.map((r) => {
    const d = r.data || {}, u = photoNow(r.photo_path);
    const meta = [fd(r.date), ...(opts.meta ? opts.meta(r) : [])].filter(Boolean).join(' · ');
    return `<div class="row cl" data-act="editRec" data-type="${type}" data-rid="${r.id}">${u ? `<img class="thumb" src="${esc(u)}" alt="">` : ''}
      <div class="g"><b>${esc(r.title || SPEC[type].label)}</b><span class="sub">${esc(meta)}</span>${r.notes ? `<div class="sub" style="white-space:pre-wrap">${esc(r.notes)}</div>` : ''}${opts.extra ? opts.extra(r) : ''}</div>
      ${r.due ? dueBadge(r.due) : ''}</div>`;
  }).join('');
}
const addBtn = (type, label) => `<button class="sb" data-act="newRec" data-type="${type}">＋ ${label}</button>`;
const section = (title, inner, btn = '') => `<div class="card"><h2>${title}<span class="sp"></span>${btn}</h2>${inner}</div>`;

/* agenda: junta compromissos e vencimentos */
function upcoming(cat) {
  const out = [], c = { records: S.records.filter((r) => r.cat_id === cat.id), meds: medsOf(cat.id) };
  const lim = iso(new Date(Date.now() + 120 * 86400000)), back = iso(new Date(Date.now() - 60 * 86400000));
  for (const r of c.records) {
    if (r.type === 'evento' && r.date && r.date >= todayISO()) out.push({ date: r.date, title: r.title || 'Compromisso', kind: 'Compromisso', type: 'evento', rid: r.id, hora: r.data?.hora });
    if (r.due && ['vacina', 'parasita', 'consulta', 'higiene'].includes(r.type)) {
      const newer = c.records.some((x) => x.type === r.type && x.title === r.title && x.date > r.date);
      if (!newer && r.due >= back) out.push({ date: r.due, title: r.type === 'consulta' ? `Retorno: ${r.title || ''}` : r.title || SPEC[r.type].label, kind: { vacina: 'Reforço de vacina', parasita: 'Antiparasitário', consulta: 'Retorno', higiene: 'Higiene' }[r.type], type: r.type, rid: r.id });
    }
  }
  for (const m of c.meds) if (m.active && m.end_date && m.end_date >= todayISO()) out.push({ date: m.end_date, title: `Fim do ${m.name}`, kind: 'Tratamento', type: 'med', med: m.id });
  return out.filter((x) => x.date <= lim).map((x) => ({ ...x, days: daysUntil(x.date) })).sort((a, b) => a.date.localeCompare(b.date));
}
function calendar(ym, marks, nav, sel) {
  const [y, m] = ym.split('-').map(Number), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), today = todayISO();
  let cells = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => `<div class="h">${d}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="d x"></div>';
  for (let d = 1; d <= n; d++) { const k = `${ym}-${pad(d)}`; cells += `<div class="d ${k === today ? 'td' : ''} ${k === sel ? 'sel' : ''}" data-act="${nav}Day" data-day="${k}">${d}<i class="${marks[k] || ''}"></i></div>`; }
  return `<div class="calh"><button class="sb" data-act="${nav}" data-dir="-1">‹</button><b>${first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</b><button class="sb" data-act="${nav}" data-dir="1">›</button></div><div class="cal">${cells}</div>`;
}
function lastIndicator(catId, name, beforeDate, excludeId) {
  if (!name) return null; const nm = name.trim().toLowerCase();
  for (const r of [...recs(catId, 'exame')].sort((x, y) => (y.date || '').localeCompare(x.date || ''))) {
    if (excludeId && r.id === excludeId) continue;
    if (beforeDate && !(r.date < beforeDate)) continue;
    const i = (r.data?.ind || []).find((x) => x.nome.toLowerCase() === nm);
    if (i) return { ...i, date: r.date };
  }
  return null;
}
function examCard(cat, r) {
  const ind = r.data?.ind || [], u = photoNow(r.photo_path);
  const rows = ind.map((i) => {
    const prev = lastIndicator(cat.id, i.nome, r.date, r.id);
    const out = i.min !== null && i.valor < i.min ? 'bad' : i.max !== null && i.valor > i.max ? 'bad' : i.min !== null || i.max !== null ? 'ok' : '';
    const st = out === 'bad' ? (i.valor < i.min ? '↓ abaixo' : '↑ acima') : out === 'ok' ? 'normal' : '';
    let cmp = '<span class="sub">-</span>';
    if (prev) { const dlt = Math.round((i.valor - prev.valor) * 100) / 100; cmp = `<span class="sub">${br(prev.valor)} ${dlt === 0 ? '=' : dlt > 0 ? '▲' : '▼'}</span>`; }
    return `<div class="ind"><span>${esc(i.nome)}</span><b>${br(i.valor)} <span class="sub">${esc(i.unid)}</span></b>${cmp}<span>${st ? `<span class="bd ${out}">${st}</span>` : `<span class="sub">${i.min ?? ''}${i.min !== null || i.max !== null ? '–' : ''}${i.max ?? ''}</span>`}</span></div>`;
  }).join('');
  return `<div class="row cl" data-act="editRec" data-type="exame" data-rid="${r.id}" style="display:block">
    <div style="display:flex;gap:10px;align-items:center">${u ? `<img class="thumb" src="${esc(u)}" alt="">` : ''}<div class="g"><b>${esc(r.title || 'Exame')}</b><span class="sub">${[fd(r.date), r.data?.lab].filter(Boolean).map(esc).join(' · ')}</span></div></div>
    ${rows ? `<div class="ind hd" style="margin-top:8px"><span>Indicador</span><span>Valor</span><span>Anterior</span><span>Situação</span></div>${rows}` : ''}${r.notes ? `<div class="sub" style="margin-top:6px">${esc(r.notes)}</div>` : ''}</div>`;
}
function indicatorEvolution(catId) {
  const map = {};
  [...recs(catId, 'exame')].sort((x, y) => (x.date || '').localeCompare(y.date || '')).forEach((r) => (r.data?.ind || []).forEach((i) => (map[i.nome] ||= []).push({ v: i.valor, d: r.date, bad: (i.min !== null && i.valor < i.min) || (i.max !== null && i.valor > i.max) })));
  const ks = Object.keys(map).filter((k) => map[k].length > 1);
  if (!ks.length) return '';
  return ks.map((k) => `<div class="row"><div class="g"><b>${esc(k)}</b><span class="sub">${map[k].map((x) => `<span style="${x.bad ? 'color:var(--bad);font-weight:800' : ''}">${br(x.v)}</span>`).join(' → ')}</span></div><span class="sub">${fdShort(map[k][0].d)} a ${fdShort(map[k][map[k].length - 1].d)}</span></div>`).join('');
}

/* ---------- dados (tudo de uma vez) ---------- */
async function loadAll() {
  const from = iso(new Date(Date.now() - 62 * 86400000));
  const [c, m, l, r, w, q, st] = await Promise.all([
    sb.from('cats').select('*').order('created_at'),
    sb.from('medications').select('*').order('created_at', { ascending: false }),
    sb.from('care_logs').select('*').gte('log_date', from),
    sb.from('records').select('*').order('date', { ascending: false }),
    sb.from('weights').select('*').order('measured_on'),
    sb.from('price_quotes').select('*').order('created_at'),
    sb.from('user_settings').select('*').maybeSingle(),
  ]);
  for (const x of [c, m, l, r, w, q]) if (x.error) throw x.error;
  Object.assign(S, { cats: c.data, meds: m.data, logs: l.data, records: r.data, weights: w.data, quotes: q.data, from });
  if (st.data) { S.settings = st.data; if (st.data.theme && Object.keys(st.data.theme).length) applyTheme(st.data.theme); }
  let sel = null; try { sel = localStorage.getItem('gatos_sel'); } catch {}
  S.sel = S.cats.find((x) => x.id === sel)?.id || S.cats[0]?.id || null;
  await Promise.all([...S.cats.map((x) => photoUrl(x.photo_path)), ...S.records.filter((x) => x.photo_path).map((x) => photoUrl(x.photo_path))]);
}
function monthRange(ym) { const [y, m] = ym.split('-').map(Number); return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]; }
async function ensureLogs(ym) {
  const [a] = monthRange(ym); if (a >= S.from) return;
  const { data, error } = await sb.from('care_logs').select('*').gte('log_date', a).lt('log_date', S.from);
  if (error) throw error; S.logs.push(...data); S.from = a;
}
const catById = (id) => (S.cats || []).find((c) => c.id === id);
const selCat = () => catById(S.sel);
const recs = (id, type) => S.records.filter((r) => r.cat_id === id && r.type === type);
const medsOf = (id) => S.meds.filter((m) => m.cat_id === id);
const logsOf = (id) => S.logs.filter((l) => l.cat_id === id);
const weightsOf = (id) => S.weights.filter((w) => w.cat_id === id);
const setSel = (id) => { S.sel = id; try { localStorage.setItem('gatos_sel', id); } catch {} };
const lowStock = (m) => m.stock !== null && m.stock !== undefined && m.active && m.stock <= (m.stock_alert ?? Math.max(3, (m.times?.length || 1) * 3));

/* ---------- monitoramento diário (itens de gato) ---------- */
const MON = [
  ['apetite', '🍽️ Apetite', ['Normal', 'Comeu menos', 'Comeu mais', 'Não comeu']],
  ['agua', '💧 Água', ['Normal', 'Bebeu menos', 'Bebeu muito']],
  ['xixi', '🚽 Xixi', ['Normal', 'Pouco', 'Muito', 'Fora da caixa', 'Com sangue']],
  ['coco', '💩 Cocô', ['Normal', 'Mole', 'Duro', 'Diarreia', 'Não fez']],
  ['sono', '😴 Sono', ['Normal', 'Dormiu mais', 'Dormiu menos']],
  ['atividade', '🏃 Atividade', ['Normal', 'Mais quieto', 'Agitado']],
  ['comport', '🧠 Comportamento', ['Normal', 'Isolado', 'Ansioso', 'Agressivo', 'Carente', 'Miando muito']],
  ['pelo', '🧶 Bola de pelo', ['Não', 'Sim']],
  ['brincou', '🎾 Brincou / enriquecimento', ['Sim', 'Pouco', 'Não']],
  ['areia', '🪣 Caixa de areia limpa', ['Sim', 'Não']],
];
const BAD = new Set(['Não comeu', 'Com sangue', 'Diarreia', 'Não fez', 'Agressivo']);
const monLevel = (v, opts) => (!v ? '' : v === opts[0] ? 'ok' : BAD.has(v) ? 'bad' : 'warn');
const monOf = (catId, day) => S.records.find((r) => r.cat_id === catId && r.type === 'monitor' && r.date === day);
function monitorForm(cat, day = todayISO()) {
  const rec = monOf(cat.id, day), d = { ...(rec?.data || {}) };
  const html = MON.map(([k, l, o]) => `<div style="font-size:13px;color:var(--mut);font-weight:700">${l}</div><div class="opt" data-k="${k}">${o.map((x) => `<button type="button" class="${d[k] === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>`).join('') + FT('Observações do dia', 'notes', rec?.notes);
  formModal(`Como ${cat.sex === 'M' ? 'o' : 'a'} ${cat.name} está ${day === todayISO() ? 'hoje' : 'em ' + fd(day)}?`, html, {
    mount: (s) => { s.querySelectorAll('.opt').forEach((g) => g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const on = b.classList.contains('on'); g.querySelectorAll('button').forEach((x) => x.classList.remove('on')); if (!on) b.classList.add('on'); d[g.dataset.k] = on ? null : b.textContent; })); return () => d; },
    onSave: async (f, getD) => {
      const row = { cat_id: cat.id, type: 'monitor', date: day, data: getD(), notes: f.get('notes') || null };
      const { data, error } = rec ? await sb.from('records').update(row).eq('id', rec.id).select().single() : await sb.from('records').insert(row).select().single();
      if (error) throw error;
      const i = S.records.findIndex((x) => x.id === data.id); if (i >= 0) S.records[i] = data; else S.records.unshift(data);
    },
  });
}

/* ---------- navegação ---------- */
const NAV = [['inicio', '🏠', 'Início'], ['pets', '🐾', 'Pets'], ['agenda', '📅', 'Agenda'], ['saude', '💚', 'Saúde'], ['perfil', '👤', 'Perfil']];
const page = (key, html) => `<div class="wrap">${html}</div><nav class="nav">${NAV.map(([k, i, l]) => `<a href="#/${k}" class="${k === key ? 'on' : ''}"><i>${i}</i>${l}</a>`).join('')}</nav>`;
const petStrip = (route) => `<div class="pets">${S.cats.map((c) => { const u = photoNow(c.photo_path); return `<div class="pet ${c.id === S.sel ? 'on' : ''}" data-act="sel" data-id="${c.id}" data-r="${route}"><div class="av">${u ? `<img src="${esc(u)}" alt="">` : '🐱'}</div><b>${esc(c.name)}</b><span>${esc(age(c.birth_date) || 'gato')}</span></div>`; }).join('')}<div class="pet" data-act="addCat"><div class="av">＋</div><b>Adicionar</b><span>novo gato</span></div></div>`;
const emptyCats = () => `<div class="card" style="text-align:center;padding:30px"><div style="font-size:50px">🐱</div><h2 style="justify-content:center">Cadastre seu primeiro gato</h2><button class="btn" data-act="addCat">Adicionar gato</button></div>`;

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  if (recovering) return renderNewPassword();
  if (!user) return renderLogin();
  const p = location.hash.replace(/^#\/?/, '').split('/');
  try {
    if (!S.cats) { app.innerHTML = '<div class="loading">Carregando…</div>'; await loadAll(); if (seq !== renderSeq) return; }
    const v = p[0] || 'inicio';
    if (v === 'pets' && p[1]) { const c = catById(p[1]); if (c) return viewPerfil(c); }
    if (v === 'emergencia') return viewEmergencia();
    if (v === 'cotacao') return viewCotacao();
    ({ pets: viewPets, agenda: viewAgenda, saude: () => viewSaude(p[1] || 'monitor'), perfil: viewConfig }[v] || viewInicio)();
  } catch (e) { fail(e); }
}
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

/* ---------- início ---------- */
function alertsAll() {
  const out = [];
  for (const c of S.cats) {
    upcoming(c).filter((x) => x.days <= 3).forEach((x) => out.push({ ...x, cat: c }));
    medsOf(c.id).filter(lowStock).forEach((m) => out.push({ title: `${m.name} acabando (${br(m.stock)} doses)`, kind: 'Estoque', cat: c, date: todayISO(), days: 0 }));
  }
  return out;
}
function weightChartBig(pts) {
  if (pts.length < 2) return '<div class="empty">Registre pelo menos 2 pesagens (em Pets → peso) para ver o gráfico.</div>';
  const W = 340, H = 150, L = 30, B = 22, T = 8, xs = pts.map((x) => parse(x.measured_on).getTime()), ys = pts.map((x) => +x.kg);
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const padY = Math.max(0.2, (y1 - y0) * 0.25); y0 -= padY; y1 += padY;
  const X = (x) => L + ((x - xs[0]) / (xs[xs.length - 1] - xs[0] || 1)) * (W - L - 8), Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const ticks = [0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3);
  const line = pts.map((_, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(' ');
  const labels = pts.length <= 6 ? pts : [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]];
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
    ${ticks.map((t) => `<line x1="${L}" x2="${W}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${L - 4}" y="${Y(t) + 4}" font-size="10" text-anchor="end" fill="var(--mut)">${br(t.toFixed(1))}</text>`).join('')}
    <path d="${line} L${X(xs[xs.length - 1])},${H - B} L${X(xs[0])},${H - B} Z" fill="color-mix(in srgb, var(--p) 12%, transparent)"/>
    <path d="${line}" fill="none" stroke="var(--p)" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.map((_, i) => `<circle cx="${X(xs[i])}" cy="${Y(ys[i])}" r="3.5" fill="var(--p)"/>`).join('')}
    ${labels.map((pt) => `<text x="${X(parse(pt.measured_on).getTime())}" y="${H - 6}" font-size="10" text-anchor="middle" fill="var(--mut)">${fdShort(pt.measured_on)}</text>`).join('')}</svg>`;
}
function viewInicio() {
  const nome = S.settings.tutor?.nome, al = alertsAll();
  const head = `<div class="bar"><div style="flex:1"><div class="sub">Bem-vinda${nome ? ', ' + esc(nome.split(' ')[0]) : ''}</div><h1>Meus gatos</h1></div>
    <button class="emg" data-go="#/emergencia">🚨 Emergência</button><button class="ib bell" data-go="#/agenda" aria-label="Avisos">🔔${al.length ? `<em>${al.length}</em>` : ''}</button></div>`;
  if (!S.cats.length) return (app.innerHTML = page('inicio', head + emptyCats()));
  const cat = selCat(), day = todayISO(), t = tasksFor(cat, medsOf(cat.id), day), ws = weightsOf(cat.id), lw = ws[ws.length - 1];
  const logs = new Map(logsOf(cat.id).filter((l) => l.log_date === day).map((l) => [lk(l.kind, l.medication_id, l.slot), l]));
  const n = t.filter((x) => logs.has(lk(x.kind, x.med, x.slot))).length;
  const mon = monOf(cat.id, day), filled = mon ? MON.filter(([k]) => mon.data?.[k]).length : 0;
  const pend = t.filter((x) => !logs.has(lk(x.kind, x.med, x.slot)) && x.kind === 'remedio').map((x) => ({ icon: '💊', title: x.title, sub: x.slot === 'dia' ? 'Hoje' : `Hoje, às ${x.slot}`, badge: x.slot !== 'dia' && x.slot < nowHM() ? '<span class="bd bad">atrasado</span>' : '<span class="bd warn">pendente</span>' }));
  const nexts = upcoming(cat).slice(0, 5).map((u) => ({ icon: { vacina: '💉', parasita: '🪲', consulta: '🩺', higiene: '🛁', evento: '📅', med: '💊' }[u.type] || '📅', title: u.title, sub: u.days === 0 ? 'Hoje' : u.days < 0 ? `Atrasado ${-u.days} d` : `Daqui a ${u.days} ${u.days === 1 ? 'dia' : 'dias'}`, badge: u.days <= 3 ? dueBadge(u.date) : '' }));
  const cuid = [...pend, ...nexts];
  const chk = (x) => { const g = logs.get(lk(x.kind, x.med, x.slot)), late = !g && x.slot !== 'dia' && x.slot < nowHM();
    return `<div class="chk ${g ? 'done' : ''}" data-act="toggle" data-cat="${cat.id}" data-kind="${x.kind}" data-slot="${esc(x.slot)}" data-med="${x.med || ''}"><div class="bx">${g ? '✓' : ''}</div><div class="w"><b>${esc(x.title)}</b><span class="sub">${esc(x.det)}</span></div><div class="t" style="${late ? 'color:var(--bad);font-weight:800' : ''}">${g ? 'feito ' + new Date(g.done_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : late ? 'atrasado' : ''}</div></div>`; };
  app.innerHTML = page('inicio', `${head}${petStrip('inicio')}
    <div class="bar" style="margin:4px 2px 8px"><h2 style="flex:1;margin:0;font-size:19px">Resumo ${cat.sex === 'M' ? 'do' : 'da'} ${esc(cat.name)}</h2><span class="sub">Hoje</span></div>
    <div class="stats"><div class="stat"><div class="l">⚖️ Peso atual</div><div class="v">${lw ? br(lw.kg) + ' kg' : '-'}</div><div class="sub">${lw ? 'em ' + fd(lw.measured_on) : 'sem registro'}</div></div>
      <div class="stat"><div class="l">✅ Cuidados de hoje</div><div class="v">${n}/${t.length}</div><div class="sub">${t.length - n ? `${t.length - n} pendência${t.length - n > 1 ? 's' : ''}` : 'tudo feito'}</div></div></div>
    ${section('Hoje', t.map(chk).join(''))}
    <div class="card" data-act="monitor" data-cat="${cat.id}" style="cursor:pointer"><h2>📋 Registro do dia<span class="sp"></span><span class="bd ${filled === MON.length ? 'ok' : filled ? 'warn' : ''}">${filled}/${MON.length}</span></h2><div class="sub">Apetite, água, xixi, cocô, sono, comportamento... Toque para preencher.</div></div>
    ${section('Evolução do peso', weightChartBig(ws))}
    ${section('Próximos cuidados', cuid.length ? cuid.map((x) => `<div class="row"><span style="font-size:24px">${x.icon}</span><div class="g"><b>${esc(x.title)}</b><span class="sub">${esc(x.sub)}</span></div>${x.badge}</div>`).join('') : '<div class="empty">Nada pendente. 🎉</div>')}`);
}

/* ---------- pets ---------- */
function viewPets() {
  const cards = S.cats.map((c) => { const u = photoNow(c.photo_path), ws = weightsOf(c.id), lw = ws[ws.length - 1];
    return `<div class="cc" data-go="#/pets/${c.id}"><div class="ph">${u ? `<img src="${esc(u)}" alt="">` : '🐱'}</div><div class="in"><div class="nm">${esc(c.name)}</div><div class="sub">${esc([age(c.birth_date), { F: 'fêmea', M: 'macho' }[c.sex], lw ? br(lw.kg) + ' kg' : ''].filter(Boolean).join(' · ') || 'Toque para completar o perfil')}</div></div></div>`; }).join('');
  app.innerHTML = page('pets', `<div class="bar"><h1>Meus pets</h1></div><div class="grid">${cards}<div class="cc addc" data-act="addCat">＋ Adicionar gato</div></div>`);
}
function heroHTML(cat, back) {
  const u = photoNow(cat.photo_path), w = weightsOf(cat.id), lw = w[w.length - 1];
  const info = [age(cat.birth_date), { F: 'fêmea', M: 'macho' }[cat.sex], lw ? `${br(lw.kg)} kg` : ''].filter(Boolean).join(' · ');
  return `<div class="hero sm" data-act="photo" data-id="${cat.id}">${u ? `<img src="${esc(u)}" alt="">` : '<div class="ph0"><b>📷</b>Toque para pôr a foto</div>'}
    <div class="tl"><button class="ib" data-go="${back}" aria-label="Voltar">‹</button></div>${u ? '<span class="cam">📷 Trocar</span>' : ''}<div class="ov"><h1>${esc(cat.name)}</h1><div>${esc(info)}</div></div></div>`;
}
function viewPerfil(cat) {
  const e = cat.extra || {}, ws = weightsOf(cat.id), lw = ws[ws.length - 1], pw = ws[ws.length - 2];
  const fact = (l, v) => `<div><span>${l}</span>${v ? esc(v) : '-'}</div>`;
  let trend = '';
  if (lw && pw) { const d = Math.round((lw.kg - pw.kg) * 100) / 100; trend = d === 0 ? 'estável' : `${d > 0 ? '+' : ''}${br(d.toFixed(2))} kg desde ${fd(pw.measured_on)}`; }
  const goalTxt = cat.weight_goal && lw ? (() => { const d = Math.round((lw.kg - cat.weight_goal) * 100) / 100; return d === 0 ? 'na meta 🎯' : `${br(Math.abs(d).toFixed(2))} kg ${d > 0 ? 'acima' : 'abaixo'} da meta`; })() : '';
  const dietas = recs(cat.id, 'dieta');
  app.innerHTML = page('pets', `${heroHTML(cat, '#/pets')}
    ${section('📋 Dados', `<div class="facts">${fact('Nome', cat.name)}${fact('Nascimento', fd(cat.birth_date))}${fact('Sexo', { F: 'Fêmea', M: 'Macho' }[cat.sex])}${fact('Raça', cat.breed)}${fact('Pelagem', cat.color)}${fact('Castrado(a)', cat.neutered === true ? 'Sim' + (e.castr ? ' em ' + fd(e.castr) : '') : cat.neutered === false ? 'Não' : '')}${fact('Microchip', cat.microchip)}${fact('Tipo sanguíneo', e.sangue)}${fact('Origem', e.origem)}${fact('Seguro / plano', e.plano)}</div>`, `<button class="sb" data-act="editCat" data-id="${cat.id}">Editar</button>`)}
    ${section('⚖️ Controle de peso', `${lw ? `<div style="font-size:32px;font-weight:800">${br(lw.kg)} kg</div><div class="sub">em ${fd(lw.measured_on)}${trend ? ' · ' + esc(trend) : ''}</div>` : '<div class="empty">Nenhuma pesagem ainda.</div>'}
      ${cat.weight_goal ? `<div class="sub" style="margin-top:4px">Meta: ${br(cat.weight_goal)} kg ${goalTxt ? '· ' + goalTxt : ''}</div>` : ''}
      ${ws.length > 1 ? weightChartBig(ws) : ''}${[...ws].reverse().slice(0, 8).map((w) => `<div class="row"><div class="g">${fd(w.measured_on)}</div><b>${br(w.kg)} kg</b><button class="sb" data-act="delW" data-wid="${w.id}" style="background:none;color:var(--bad)">✕</button></div>`).join('')}`, `<button class="sb" data-act="addW" data-id="${cat.id}">＋ Peso</button>`)}
    ${section('🍽️ Alimentação', `<div class="facts">${fact('Ração', cat.food_name)}${fact('Quantidade por dia', cat.food_grams_per_day ? br(cat.food_grams_per_day) + ' g' : '')}<div style="grid-column:1/-1"><span>Horários</span>${sortT(cat.meal_times).join(', ') || '-'}</div>${fact('Restrições', e.restricoes)}${fact('Suplementos', e.suplementos)}${fact('Petiscos / sachê', e.petisco)}${fact('Água', e.agua)}</div>
      <div style="font-weight:800;margin:14px 0 4px">Mudanças de dieta</div>${dietas.length ? dietas.map((r) => `<div class="row cl" data-act="editRec" data-rid="${r.id}"><div class="g"><b>${esc(r.title || 'Mudança')}</b><span class="sub">${[fd(r.date), r.data?.motivo].filter(Boolean).map(esc).join(' · ')}</span></div></div>`).join('') : '<div class="empty">Nenhuma mudança registrada.</div>'}`,
      `<button class="sb" data-act="editFood" data-id="${cat.id}">Editar</button> <button class="sb" data-act="newRec" data-type="dieta" data-id="${cat.id}">＋ Dieta</button>`)}
    ${section('🩺 Veterinária', `<div class="facts">${fact('Nome', cat.vet_name)}${fact('Clínica', e.vet_clinica)}<div><span>Telefone / WhatsApp</span>${cat.vet_phone ? `<a href="tel:${esc(cat.vet_phone)}">${esc(cat.vet_phone)}</a>` : '-'}</div>${fact('Endereço', e.vet_end)}${fact('Emergência 24h', e.vet24)}</div>`, `<button class="sb" data-act="editVet" data-id="${cat.id}">Editar</button>`)}
    ${cat.notes ? section('📝 Observações', `<div style="white-space:pre-wrap">${esc(cat.notes)}</div>`) : ''}
    <button class="btn dg" data-act="delCat" data-id="${cat.id}">Apagar ${esc(cat.name)}</button>`);
}

/* ---------- agenda (todos os gatos) ---------- */
function viewAgenda() {
  const ym = S.agMonth || todayISO().slice(0, 7), all = [];
  S.cats.forEach((c) => upcoming(c).forEach((u) => all.push({ ...u, cat: c })));
  alertsAll().filter((a) => a.kind === 'Estoque').forEach((a) => all.unshift(a));
  all.sort((a, b) => a.date.localeCompare(b.date));
  const marks = {}; all.forEach((u) => { if (u.date.startsWith(ym)) marks[u.date] = 'p'; });
  app.innerHTML = page('agenda', `<div class="bar"><h1 style="flex:1">Agenda</h1>${S.cats.length ? '<button class="sb" data-act="newRec" data-type="evento">＋ Compromisso</button>' : ''}</div>
    ${section('📅 Calendário', calendar(ym, marks, 'agNav', null))}
    ${section('Próximos cuidados', all.length ? all.map((u) => `<div class="row cl" data-act="editRec" data-type="${u.type || ''}" data-rid="${u.rid || ''}" data-med="${u.med || ''}" data-id="${u.cat.id}">
      <div class="g"><b>${esc(u.title)}</b><span class="sub">${esc(u.cat.name)} · ${esc(u.kind)} · ${fd(u.date)}${u.hora ? ' às ' + esc(u.hora) : ''}</span></div>${u.kind === 'Estoque' ? '<span class="bd bad">repor</span>' : dueBadge(u.date, 'agendado')}</div>`).join('') : '<div class="empty">Nada agendado. Reforços de vacina, antiparasitários, retornos e fim de tratamento aparecem aqui sozinhos.</div>')}`);
}

/* ---------- saúde ---------- */
const SUBS = [['monitor', '📋 Monitoramento'], ['remedios', '💊 Remédios'], ['vacinas', '💉 Vacinas'], ['parasitas', '🪲 Antiparasitários'], ['exames', '🧪 Exames'], ['consultas', '🩺 Consultas'], ['diario', '📝 Sintomas'], ['higiene', '🛁 Higiene'], ['historico', '📊 Ração e água'], ['timeline', '🕒 Linha do tempo'], ['ficha', '🩹 Ficha médica']];
function viewSaude(sub) {
  if (!S.cats.length) return (app.innerHTML = page('saude', `<div class="bar"><h1>Saúde</h1></div>${emptyCats()}`));
  const cat = selCat();
  const ai = `<div class="card"><h2>🤖 Dúvida sobre ${cat.sex === 'M' ? 'o' : 'a'} ${esc(cat.name)}?</h2><div class="ai">
    <button data-act="askGemini" data-id="${cat.id}">✨ Consultar grátis com o Gemini<small>em breve</small></button>
    <button data-act="askClaude" data-id="${cat.id}">🧡 Perguntar ao Claude<small>leva o histórico junto</small></button></div>
    <div class="sub" style="margin-top:8px">A IA orienta quando procurar a veterinária. Não faz diagnóstico nem receita remédio.</div></div>`;
  const body = (SAUDE[sub] || SAUDE.monitor)(cat);
  app.innerHTML = page('saude', `<div class="bar"><h1>Saúde</h1></div>${petStrip('saude/' + sub)}${ai}
    <nav class="chips">${SUBS.map(([k, l]) => `<a href="#/saude/${k}" class="${k === sub ? 'on' : ''}">${l}</a>`).join('')}</nav>${body}`);
  app.querySelector('.chips a.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
const SAUDE = {
  monitor(cat) {
    const days = [...Array(14)].map((_, i) => iso(new Date(Date.now() - (13 - i) * 86400000)));
    const rows = MON.map(([k, l, o]) => `<tr><td>${l}</td>${days.map((d) => { const v = monOf(cat.id, d)?.data?.[k]; return `<td title="${esc(v || '')}"><span class="dot ${monLevel(v, o)}"></span></td>`; }).join('')}</tr>`).join('');
    const today = monOf(cat.id, todayISO()), alerts = [];
    days.slice(-3).forEach((d) => { const m = monOf(cat.id, d); if (m) MON.forEach(([k, l, o]) => { const lv = monLevel(m.data?.[k], o); if (lv === 'bad' || lv === 'warn') alerts.push(`${fdShort(d)}: ${l.replace(/^\S+\s/, '')} ${m.data[k].toLowerCase()}`); }); });
    return section('📋 Registro de hoje', today ? `<div class="sub">${MON.filter(([k]) => today.data?.[k]).length} de ${MON.length} itens preenchidos.</div>` : '<div class="empty">Ainda não preenchido hoje.</div>', `<button class="sb" data-act="monitor" data-cat="${cat.id}">${today ? 'Editar' : 'Preencher'}</button>`) +
      (alerts.length ? section('⚠️ Mudanças nos últimos 3 dias', alerts.map((a) => `<div class="row"><div class="g">${esc(a)}</div></div>`).join('') + '<div class="sub" style="margin-top:6px">Se a mudança continuar ou piorar, vale falar com a veterinária.</div>') : '') +
      section('Últimos 14 dias', `<div class="mgrid"><table><tr><th></th>${days.map((d) => `<th>${parse(d).getDate()}</th>`).join('')}</tr>${rows}</table></div><div class="sub" style="margin-top:8px">🟢 normal · 🟡 diferente · 🔴 atenção · cinza = não registrado. Toque em um dia antigo para editar abaixo.</div>
        <div class="opt" style="margin-top:10px">${days.slice(-7).map((d) => `<button type="button" data-act="monitor" data-cat="${cat.id}" data-day="${d}">${fdShort(d)}</button>`).join('')}</div>`);
  },
  remedios(cat) {
    const meds = medsOf(cat.id), day = todayISO();
    const st = (m) => (lowStock(m) ? `<span class="bd bad">acabando</span>` : !m.active ? '<span class="bd">pausado</span>' : m.end_date && m.end_date < day ? '<span class="bd">terminou</span>' : '<span class="bd ok">em uso</span>');
    return section('💊 Remédios e tratamentos', meds.length ? meds.map((m) => `<div class="row cl" data-act="editMed" data-mid="${m.id}"><div class="g"><b>${esc(m.name)}</b>
      <span class="sub">${esc([m.dose, sortT(m.times).join(', '), m.end_date ? `até ${fd(m.end_date)}` : 'uso contínuo', m.stock !== null && m.stock !== undefined ? `estoque: ${br(m.stock)} doses` : ''].filter(Boolean).join(' · '))}</span>${m.notes ? `<div class="sub">${esc(m.notes)}</div>` : ''}</div>${st(m)}</div>`).join('') : '<div class="empty">Nenhum remédio cadastrado.</div>', `<button class="sb" data-act="newMed" data-id="${cat.id}">＋ Remédio</button>`) +
      '<div class="sub" style="margin:4px">As doses aparecem para confirmar no Início. Cada dose confirmada desconta do estoque.</div>';
  },
  vacinas: (cat) => section('💉 Carteira de vacinação', recList(cat, 'vacina', { meta: (r) => [r.data?.vet, r.data?.lote ? 'lote ' + r.data.lote : '', r.due ? 'reforço ' + fd(r.due) : ''], empty: 'Nenhuma vacina registrada.' }), addBtn('vacina', 'Vacina')),
  parasitas: (cat) => section('🪲 Vermífugos e antipulgas', recList(cat, 'parasita', { meta: (r) => [r.data?.tipo, r.data?.dose, r.due ? 'próxima ' + fd(r.due) : ''], empty: 'Nenhum registro ainda.' }), addBtn('parasita', 'Registro')),
  exames(cat) {
    const list = recs(cat.id, 'exame'), evo = indicatorEvolution(cat.id);
    return (evo ? section('📈 Evolução dos indicadores', evo) : '') + section('🧪 Exames', list.length ? list.map((r) => examCard(cat, r)).join('') : '<div class="empty">Nenhum exame registrado. Ao cadastrar os indicadores (creatinina, ureia...), o app compara com o exame anterior.</div>', addBtn('exame', 'Exame'));
  },
  consultas: (cat) => section('🩺 Consultas', recList(cat, 'consulta', { meta: (r) => [r.data?.vet, r.data?.custo ? 'R$ ' + r.data.custo : ''], extra: (r) => (r.data?.diag ? `<div class="sub"><b style="display:inline">Diagnóstico:</b> ${esc(r.data.diag)}</div>` : '') + (r.data?.presc ? `<div class="sub"><b style="display:inline">Prescrição:</b> ${esc(r.data.presc)}</div>` : ''), empty: 'Nenhuma consulta registrada.' }), addBtn('consulta', 'Consulta')),
  diario: (cat) => section('📝 Diário de sintomas', recList(cat, 'diario', { meta: (r) => [r.data?.hora, r.data?.int], extra: (r) => `<button class="sb" style="margin-top:6px" data-act="share" data-rid="${r.id}">📤 Enviar para a veterinária</button>`, empty: 'Anote vômitos, cocô diferente, falta de apetite... com foto se quiser.' }), addBtn('diario', 'Sintoma')),
  higiene(cat) {
    const last = {}; recs(cat.id, 'higiene').forEach((r) => { if (!last[r.title]) last[r.title] = r; });
    const resumo = Object.values(last).map((r) => `<div class="row"><div class="g"><b>${esc(r.title)}</b><span class="sub">última vez ${fd(r.date)} (${Math.max(0, -daysUntil(r.date))} dias atrás)</span></div>${r.due ? dueBadge(r.due) : ''}</div>`).join('');
    return (resumo ? section('Resumo', resumo) : '') + section('🛁 Higiene e cuidados', recList(cat, 'higiene', { meta: (r) => [r.due ? 'próxima ' + fd(r.due) : ''], empty: 'Banho, unhas, dentes, areia... registre e veja quando foi a última vez.' }), addBtn('higiene', 'Cuidado'));
  },
  historico(cat) {
    const lg = logsOf(cat.id), md = medsOf(cat.id), ym = S.histMonth || todayISO().slice(0, 7), today = todayISO(), by = {};
    lg.forEach((l) => (by[l.log_date] ||= []).push(l));
    const marks = {}, [a, b] = monthRange(ym);
    for (let d = parse(a); iso(d) <= b; d.setDate(d.getDate() + 1)) { const k = iso(d); if (k > today) break; const exp = tasksFor(cat, md, k).length, got = (by[k] || []).length; marks[k] = got >= exp ? 'ok' : got > 0 ? 'warn' : k < today ? 'bad' : ''; }
    const sel = S.histSel && S.histSel.startsWith(ym) ? S.histSel : today.startsWith(ym) ? today : null;
    const name = (l) => (l.kind === 'racao' ? 'Ração' : l.kind === 'agua' ? 'Água' : md.find((m) => m.id === l.medication_id)?.name || 'Remédio') + (l.slot !== 'dia' ? ` (${l.slot})` : '');
    const detail = sel ? ((by[sel] || []).sort((x, y) => x.done_at.localeCompare(y.done_at)).map((l) => `<div class="row"><div class="g"><b>${esc(name(l))}</b></div><span class="sub">${new Date(l.done_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') || '<div class="empty">Nada marcado neste dia.</div>') : '';
    const pct = (kind) => { let e = 0, g = 0; for (let i = 0; i < 7; i++) { const k = iso(new Date(Date.now() - i * 86400000)); e += tasksFor(cat, md, k).filter((t) => t.kind === kind).length; g += (by[k] || []).filter((l) => l.kind === kind).length; } return e ? Math.min(100, Math.round((g / e) * 100)) + '%' : '-'; };
    return section('Últimos 7 dias', `<div class="three">${[['racao', 'Ração'], ['agua', 'Água'], ['remedio', 'Remédios']].map(([k, l]) => `<div><span class="sub">${l}</span><div style="font-size:24px;font-weight:800">${pct(k)}</div></div>`).join('')}</div>`) +
      section('📊 Dia a dia', calendar(ym, marks, 'histNav', sel) + '<div class="sub" style="margin-top:8px">🟢 tudo feito · 🟡 parcial · 🔴 nada marcado</div>') +
      (sel ? section(cap(parse(sel).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })), detail) : '');
  },
  timeline(cat) {
    const ic = { vacina: '💉', parasita: '🪲', exame: '🧪', consulta: '🩺', diario: '📝', higiene: '🛁', evento: '📅', condicao: '🩹', dieta: '🍽️', monitor: '📋' };
    const items = [];
    S.records.filter((r) => r.cat_id === cat.id && r.date && r.type !== 'monitor').forEach((r) => items.push({ d: r.date, t: `${ic[r.type] || '•'} ${r.title || SPEC[r.type]?.label || r.type}`, s: SPEC[r.type]?.label || '', rid: r.id }));
    weightsOf(cat.id).forEach((w) => items.push({ d: w.measured_on, t: `⚖️ Pesagem: ${br(w.kg)} kg`, s: 'peso' }));
    medsOf(cat.id).forEach((m) => m.start_date && items.push({ d: m.start_date, t: `💊 Início: ${m.name}`, s: m.dose || 'remédio' }));
    S.records.filter((r) => r.cat_id === cat.id && r.type === 'monitor').forEach((r) => { const bad = MON.filter(([k, , o]) => monLevel(r.data?.[k], o) === 'bad').map(([k]) => r.data[k]); if (bad.length) items.push({ d: r.date, t: `⚠️ ${bad.join(', ')}`, s: 'registro do dia' }); });
    if (cat.birth_date) items.push({ d: cat.birth_date, t: '🎂 Nascimento', s: '' });
    items.sort((a, b) => b.d.localeCompare(a.d));
    return section('🕒 Linha do tempo', items.length ? `<div class="tl">${items.map((x) => `<div class="tli" ${x.rid ? `data-act="editRec" data-rid="${x.rid}" style="cursor:pointer"` : ''}><div class="m">${fd(x.d)}${x.s ? ' · ' + esc(x.s) : ''}</div><b>${esc(x.t)}</b></div>`).join('')}</div>` : '<div class="empty">Conforme você registra vacinas, exames, consultas e pesagens, a trajetória aparece aqui.</div>');
  },
  ficha(cat) {
    const fact = (l, v) => `<div><span>${l}</span>${v ? esc(v) : '-'}</div>`, e = cat.extra || {};
    return section('🩹 Alergias, doenças e cirurgias', recList(cat, 'condicao', { meta: (r) => [r.data?.tipo], extra: (r) => (r.data?.trat ? `<div class="sub">${esc(r.data.trat)}</div>` : ''), empty: 'Nenhuma condição registrada.' }), addBtn('condicao', 'Condição')) +
      section('🧬 Dados clínicos', `<div class="facts">${fact('Castrado(a)', cat.neutered === true ? 'Sim' : cat.neutered === false ? 'Não' : '')}${fact('Tipo sanguíneo', e.sangue)}${fact('Microchip', cat.microchip)}${fact('Restrições alimentares', e.restricoes)}</div>`, `<button class="sb" data-go="#/pets/${cat.id}">Editar</button>`) +
      `<button class="btn" data-go="#/emergencia" style="background:var(--bad)">🚨 Abrir modo emergência</button>`;
  },
};

/* ---------- emergência ---------- */
function viewEmergencia() {
  const cat = selCat();
  if (!cat) { location.hash = '#/'; return; }
  const t = S.settings.tutor || {}, e = cat.extra || {};
  const al = recs(cat.id, 'condicao').filter((r) => ['Alergia', 'Intolerância alimentar'].includes(r.data?.tipo)).map((r) => r.title).filter(Boolean);
  const dz = recs(cat.id, 'condicao').filter((r) => !['Alergia', 'Intolerância alimentar'].includes(r.data?.tipo)).map((r) => r.title).filter(Boolean);
  const meds = medsOf(cat.id).filter((m) => m.active && (!m.end_date || m.end_date >= todayISO())).map((m) => `${m.name}${m.dose ? ' (' + m.dose + ')' : ''}`);
  const ws = weightsOf(cat.id), lw = ws[ws.length - 1], u = photoNow(cat.photo_path);
  const tel = (n, l) => (n ? `<a class="call" href="tel:${esc(n)}">📞 Ligar: ${esc(l)}</a>` : '');
  document.body.classList.add('epage');
  app.innerHTML = `<div class="wrap" style="padding-bottom:30px"><div class="bar"><button class="ib" data-act="exitEmg" aria-label="Voltar">‹</button><h1 style="color:#b8332a">🚨 Emergência</h1></div>
    ${S.cats.length > 1 ? petStrip('emergencia') : ''}
    <div class="card" style="display:flex;gap:14px;align-items:center">${u ? `<img src="${esc(u)}" style="width:84px;height:84px;border-radius:50%;object-fit:cover">` : '<div style="font-size:60px">🐱</div>'}
      <div><div class="big">${esc(cat.name)}</div><div>${esc([age(cat.birth_date), { F: 'fêmea', M: 'macho' }[cat.sex], cat.breed, lw ? br(lw.kg) + ' kg' : ''].filter(Boolean).join(' · '))}</div>${cat.microchip ? `<div>Microchip: <b>${esc(cat.microchip)}</b></div>` : ''}</div></div>
    <div class="card"><div class="sub" style="color:#8a4a44">⚠️ ALERGIAS</div><div class="big">${esc(al.join(', ') || 'Nenhuma registrada')}</div></div>
    <div class="card"><div class="sub" style="color:#8a4a44">DOENÇAS / CIRURGIAS</div><div style="font-weight:700">${esc(dz.join(', ') || 'Nenhuma registrada')}</div>
      <div class="sub" style="color:#8a4a44;margin-top:10px">REMÉDIOS EM USO</div><div style="font-weight:700">${esc(meds.join(', ') || 'Nenhum')}</div>
      ${e.sangue ? `<div class="sub" style="color:#8a4a44;margin-top:10px">TIPO SANGUÍNEO</div><div style="font-weight:700">${esc(e.sangue)}</div>` : ''}</div>
    <div class="card"><div class="sub" style="color:#8a4a44">VETERINÁRIA</div><div style="font-weight:700">${esc([cat.vet_name, e.vet_clinica].filter(Boolean).join(' - ') || 'Não cadastrada')}</div>${tel(cat.vet_phone, 'veterinária')}
      ${e.vet24 ? `<div class="sub" style="color:#8a4a44;margin-top:10px">EMERGÊNCIA 24H</div><div style="font-weight:700">${esc(e.vet24)}</div>` : ''}</div>
    <div class="card"><div class="sub" style="color:#8a4a44">TUTOR(A)</div><div style="font-weight:700">${esc(t.nome || 'Não cadastrado')}</div>${tel(t.tel, 'tutor(a)')}
      <div class="sub" style="color:#8a4a44;margin-top:10px">CONTATO DE EMERGÊNCIA</div><div style="font-weight:700">${esc([t.emNome, t.emRel].filter(Boolean).join(' - ') || 'Não cadastrado')}</div>${tel(t.emTel, t.emNome || 'contato')}</div></div>`;
}

/* ---------- cotação de ração ---------- */
const ppk = (q) => (q.preco > 0 && q.peso_kg > 0 ? q.preco / q.peso_kg : null);
function viewCotacao() {
  const qs = S.quotes, valid = qs.filter(ppk), best = valid.length ? valid.reduce((a, b) => (ppk(a) <= ppk(b) ? a : b)) : null;
  const row = (q) => `<tr class="${best && q && q.id === best.id ? 'best' : ''}" data-qid="${q?.id || ''}">
    <td><input data-f="loja" value="${esc(q?.loja)}" placeholder="Cobasi"></td><td><input data-f="marca" value="${esc(q?.marca)}" placeholder="Golden"></td>
    <td><input data-f="peso_kg" inputmode="decimal" value="${q?.peso_kg != null ? br(q.peso_kg) : ''}" placeholder="10,1"></td><td><input data-f="preco" inputmode="decimal" value="${q?.preco != null ? br(q.preco) : ''}" placeholder="150"></td>
    <td class="pk">${q && ppk(q) ? 'R$ ' + br(ppk(q).toFixed(2)) + (best && q.id === best.id ? ' 🏆' : '') : ''}</td><td>${q ? `<button data-act="delQ" data-qid="${q.id}">✕</button>` : ''}</td></tr>`;
  app.innerHTML = page('perfil', `<div class="bar"><button class="ib" data-go="#/perfil" aria-label="Voltar">‹</button><h1>Cotação de ração</h1></div>
    ${best ? `<div class="card" style="border:2px solid var(--ok)"><div class="sub">🏆 Mais em conta por quilo</div><div style="font-size:22px;font-weight:800">${esc(best.marca || '')} na ${esc(best.loja || '')}</div><div>R$ ${br(ppk(best).toFixed(2))}/kg · ${br(best.peso_kg)} kg por R$ ${br((+best.preco).toFixed(2))}</div>
      ${valid.length > 1 ? (() => { const worst = valid.reduce((a, b) => (ppk(a) >= ppk(b) ? a : b)); const dif = (ppk(worst) - ppk(best)) * best.peso_kg; return dif > 0.009 ? `<div class="sub" style="margin-top:4px">Economia de R$ ${br(dif.toFixed(2))} em ${br(best.peso_kg)} kg comparado com a opção mais cara.</div>` : ''; })() : ''}</div>` : ''}
    <div class="card" style="overflow-x:auto"><table class="qt" id="qt"><tr><th>Loja</th><th>Marca</th><th>Peso (kg)</th><th>Preço (R$)</th><th>R$/kg</th><th></th></tr>${qs.map(row).join('')}${row(null)}</table>
      <div class="sub" style="margin-top:8px">Preencha a linha em branco: ela salva sozinha e abre outra embaixo.</div></div>`);
  document.getElementById('qt').addEventListener('change', async (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const vals = {}; tr.querySelectorAll('input').forEach((i) => { vals[i.dataset.f] = i.dataset.f === 'loja' || i.dataset.f === 'marca' ? i.value.trim() || null : num(i.value); });
    try {
      if (tr.dataset.qid) { const { data, error } = await sb.from('price_quotes').update(vals).eq('id', tr.dataset.qid).select().single(); if (error) throw error; S.quotes[S.quotes.findIndex((q) => q.id === data.id)] = data; }
      else if (Object.values(vals).some((v) => v !== null)) { const { data, error } = await sb.from('price_quotes').insert(vals).select().single(); if (error) throw error; S.quotes.push(data); }
      const focusF = document.activeElement?.dataset?.f; viewCotacao();
      if (!tr.dataset.qid && focusF) document.querySelector(`#qt tr:nth-last-child(2) input[data-f="${focusF}"]`)?.focus();
    } catch (err) { fail(err); }
  });
}

/* ---------- perguntar à IA ---------- */
function catSummary(cat) {
  const L = [], e = cat.extra || {}, ws = weightsOf(cat.id), since = iso(new Date(Date.now() - 30 * 86400000));
  L.push(`Gato: ${cat.name}. ${[age(cat.birth_date), { F: 'fêmea', M: 'macho' }[cat.sex], cat.breed, cat.neutered === true ? 'castrado(a)' : cat.neutered === false ? 'não castrado(a)' : ''].filter(Boolean).join(', ')}.`);
  if (ws.length) L.push(`Peso: ${ws.slice(-5).map((w) => `${br(w.kg)} kg em ${fd(w.measured_on)}`).join('; ')}.`);
  if (cat.food_name) L.push(`Alimentação: ${cat.food_name}${cat.food_grams_per_day ? ', ' + br(cat.food_grams_per_day) + ' g/dia' : ''}${e.restricoes ? '. Restrições: ' + e.restricoes : ''}${e.suplementos ? '. Suplementos: ' + e.suplementos : ''}.`);
  const cond = recs(cat.id, 'condicao'); if (cond.length) L.push(`Condições: ${cond.map((r) => `${r.data?.tipo || ''} ${r.title || ''}`.trim()).join('; ')}.`);
  const meds = medsOf(cat.id).filter((m) => m.active); if (meds.length) L.push(`Remédios em uso: ${meds.map((m) => `${m.name} ${m.dose || ''} ${sortT(m.times).join('/')}`.trim()).join('; ')}.`);
  const sint = recs(cat.id, 'diario').filter((r) => r.date >= since); if (sint.length) L.push(`Sintomas nos últimos 30 dias: ${sint.map((r) => `${fd(r.date)} ${r.title}${r.data?.int ? ' (' + r.data.int + ')' : ''}${r.notes ? ': ' + r.notes : ''}`).join('; ')}.`);
  const mons = [...Array(7)].map((_, i) => iso(new Date(Date.now() - i * 86400000))).map((d) => [d, monOf(cat.id, d)]).filter(([, m]) => m);
  if (mons.length) L.push(`Registro diário (últimos 7 dias): ${mons.map(([d, m]) => `${fd(d)}: ${MON.filter(([k]) => m.data?.[k]).map(([k, l]) => `${l.replace(/^\S+\s/, '')} ${m.data[k].toLowerCase()}`).join(', ')}${m.notes ? '. Obs: ' + m.notes : ''}`).join(' | ')}.`);
  const ex = recs(cat.id, 'exame').slice(0, 3); if (ex.length) L.push(`Exames recentes: ${ex.map((r) => `${fd(r.date)} ${r.title || ''}: ${(r.data?.ind || []).map((i) => `${i.nome} ${br(i.valor)}${i.unid ? ' ' + i.unid : ''}${i.min != null || i.max != null ? ` (ref ${i.min ?? ''}-${i.max ?? ''})` : ''}`).join(', ')}`).join(' | ')}.`);
  const vac = recs(cat.id, 'vacina').slice(0, 3); if (vac.length) L.push(`Vacinas: ${vac.map((r) => `${r.title} em ${fd(r.date)}`).join('; ')}.`);
  return L.join('\n');
}
function aiPrompt(cat, q) {
  return `Você é um assistente de saúde felina para tutores. Use o histórico abaixo como contexto. Regras: não faça diagnóstico, não prescreva nem altere dose de remédio. Ajude a entender o que observar, faça perguntas que faltem e diga claramente quando é caso de procurar a veterinária (e quando é urgente).\n\nHISTÓRICO\n${catSummary(cat)}\n\nPERGUNTA DO TUTOR\n${q}`;
}

/* ---------- ações ---------- */
const catFrom = (el) => catById(el.dataset.id || el.dataset.cat) || selCat();
const ACT = {
  sel: (el) => { setSel(el.dataset.id); location.hash === '#/' + el.dataset.r ? render() : (location.hash = '#/' + el.dataset.r); },
  exitEmg: () => { document.body.classList.remove('epage'); location.hash = '#/inicio'; },
  addCat: () => catDataForm(null),
  editCat: (el) => catDataForm(catFrom(el)),
  monitor: (el) => monitorForm(catFrom(el), el.dataset.day || todayISO()),
  async photo(el) {
    const cat = catById(el.dataset.id), file = await pickFile(); if (!file) return;
    toast('Enviando foto…');
    try { const path = await uploadPhoto(file, cat.id); await photoUrl(path); const old = cat.photo_path; await saveCat(cat, { photo_path: path }); if (old) sb.storage.from('fotos').remove([old]); render(); toast('Foto atualizada'); } catch (e) { fail(e); }
  },
  async toggle(el) {
    const cat = catFrom(el), day = todayISO(), { kind, slot, med } = el.dataset;
    const i = S.logs.findIndex((l) => l.cat_id === cat.id && l.log_date === day && l.kind === kind && l.slot === slot && (l.medication_id || '') === med);
    const removed = i >= 0 ? S.logs.splice(i, 1)[0] : null;
    let temp = null;
    if (!removed) { temp = { id: 'tmp' + Date.now(), cat_id: cat.id, kind, slot, medication_id: med || null, log_date: day, done_at: new Date().toISOString() }; S.logs.push(temp); }
    const m = med ? S.meds.find((x) => x.id === med) : null;
    if (m && m.stock !== null && m.stock !== undefined) { m.stock = Math.max(0, +m.stock + (removed ? 1 : -1)); sb.from('medications').update({ stock: m.stock }).eq('id', m.id).then(({ error }) => error && fail(error)); }
    render();
    let q = removed ? sb.from('care_logs').delete().eq('cat_id', cat.id).eq('kind', kind).eq('slot', slot).eq('log_date', day) : sb.from('care_logs').insert({ cat_id: cat.id, kind, slot, medication_id: med || null, log_date: day }).select().single();
    if (removed) q = med ? q.eq('medication_id', med) : q.is('medication_id', null);
    const { data, error } = await q;
    if (error && error.code !== '23505') { fail(error); if (removed) S.logs.push(removed); else S.logs.splice(S.logs.indexOf(temp), 1); render(); return; }
    if (temp && data) Object.assign(temp, data);
  },
  newRec: (el) => recordForm(catFrom(el), el.dataset.type),
  editRec(el) {
    if (el.dataset.type === 'med') return medForm(catFrom(el), S.meds.find((m) => m.id === el.dataset.med));
    const r = S.records.find((x) => x.id === el.dataset.rid); if (r) recordForm(catById(r.cat_id), r.type, r);
  },
  newMed: (el) => medForm(catFrom(el), null),
  editMed: (el) => { const m = S.meds.find((x) => x.id === el.dataset.mid); medForm(catById(m.cat_id), m); },
  async share(el) {
    const r = S.records.find((x) => x.id === el.dataset.rid), cat = catById(r.cat_id);
    const txt = `${cat.name}: ${r.title || 'sintoma'} em ${fd(r.date)}${r.data?.hora ? ' às ' + r.data.hora : ''}${r.data?.int ? ' (' + r.data.int + ')' : ''}.${r.notes ? ' ' + r.notes : ''}`;
    try {
      if (r.photo_path && navigator.canShare) { const blob = await (await fetch(await photoUrl(r.photo_path))).blob(); const file = new File([blob], 'foto.jpg', { type: 'image/jpeg' }); if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: txt }); return; } }
      if (navigator.share) { await navigator.share({ text: txt }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    const ph = (cat.vet_phone || '').replace(/\D/g, '');
    window.open(`https://wa.me/${ph ? (ph.length <= 11 ? '55' + ph : ph) : ''}?text=${encodeURIComponent(txt)}`, '_blank');
  },
  askGemini: () => toast('O Gemini grátis entra na próxima etapa. Por enquanto use o Perguntar ao Claude.'),
  askClaude(el) {
    const cat = catFrom(el);
    modal(`Perguntar ao Claude sobre ${cat.name}`, `<form>${FT('Sua pergunta', 'q', '')}<div class="sub" style="margin:-4px 0 12px">O app junta sua pergunta com o histórico (peso, remédios, sintomas, registro do dia, exames), copia tudo e abre o Claude. Lá é só colar e enviar.</div>
      <button class="btn" type="submit">📋 Copiar e abrir o Claude</button><button type="button" class="btn gh" data-close>Cancelar</button></form>`, (s) => {
      s.querySelector('[data-close]').onclick = closeModal;
      s.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const q = new FormData(e.target).get('q').trim() || 'Pode analisar o histórico e me dizer se há algo que mereça atenção?';
        const txt = aiPrompt(cat, q);
        navigator.clipboard?.writeText(txt).then(() => toast('Copiado! Cole no Claude.')).catch(() => {});
        window.open('https://claude.ai/new', '_blank');
        closeModal();
      };
    });
  },
  agNav: (el) => { const [y, m] = (S.agMonth || todayISO().slice(0, 7)).split('-').map(Number); S.agMonth = iso(new Date(y, m - 1 + +el.dataset.dir, 1)).slice(0, 7); render(); },
  agNavDay: (el) => { const items = []; S.cats.forEach((c) => upcoming(c).filter((u) => u.date === el.dataset.day).forEach((u) => items.push(`${c.name}: ${u.title}`))); if (items.length) toast(items.join(' · ')); else if (S.cats.length) recordForm(selCat(), 'evento', null, { date: el.dataset.day }); },
  async histNav(el) { const [y, m] = (S.histMonth || todayISO().slice(0, 7)).split('-').map(Number); S.histMonth = iso(new Date(y, m - 1 + +el.dataset.dir, 1)).slice(0, 7); try { await ensureLogs(S.histMonth); } catch (e) { fail(e); } render(); },
  histNavDay: (el) => { S.histSel = el.dataset.day; render(); },
  addW(el) {
    const cat = catFrom(el);
    formModal('Nova pesagem', `<div class="two">${F('Peso (kg)', 'kg', '', 'text', 'inputmode="decimal" placeholder="4,2" required')}${F('Data', 'd', todayISO(), 'date', 'required')}</div>${F('Meta de peso (kg, opcional)', 'goal', cat.weight_goal ? br(cat.weight_goal) : '', 'text', 'inputmode="decimal"')}`, {
      onSave: async (f) => {
        const kg = num(f.get('kg')); if (!(kg > 0 && kg < 30)) throw new Error('Peso inválido');
        const { data, error } = await sb.from('weights').insert({ cat_id: cat.id, kg, measured_on: f.get('d') }).select().single(); if (error) throw error;
        S.weights.push(data); S.weights.sort((a, b) => a.measured_on.localeCompare(b.measured_on));
        const g = num(f.get('goal')); if (g !== (cat.weight_goal ? +cat.weight_goal : null)) await saveCat(cat, { weight_goal: g });
      },
    });
  },
  async delW(el) { if (!confirm('Apagar esta pesagem?')) return; const { error } = await sb.from('weights').delete().eq('id', el.dataset.wid); if (error) return fail(error); S.weights = S.weights.filter((w) => w.id !== el.dataset.wid); render(); },
  editFood(el) {
    const cat = catFrom(el), e = cat.extra || {};
    formModal('Alimentação', `${F('Ração (marca / linha)', 'food', cat.food_name)}${F('Quantidade por dia (g)', 'grams', cat.food_grams_per_day ?? '', 'text', 'inputmode="decimal"')}${timesField('Horários da ração', cat.meal_times)}${F('Restrições alimentares', 'restricoes', e.restricoes)}${F('Suplementos prescritos', 'suplementos', e.suplementos)}${F('Petiscos / sachê', 'petisco', e.petisco)}${F('Água (fonte, pote, observações)', 'agua', e.agua)}`, {
      mount: (s) => mountTimes(s),
      onSave: async (f, getT) => { const g = num(f.get('grams')); await saveCat(cat, { food_name: f.get('food') || null, food_grams_per_day: g > 0 ? g : null, meal_times: getT(), extra: { ...e, restricoes: f.get('restricoes') || null, suplementos: f.get('suplementos') || null, petisco: f.get('petisco') || null, agua: f.get('agua') || null } }); },
    });
  },
  editVet(el) {
    const cat = catFrom(el), e = cat.extra || {};
    formModal('Veterinária', `${F('Nome', 'vet', cat.vet_name)}${F('Clínica', 'clin', e.vet_clinica)}${F('Telefone / WhatsApp', 'tel', cat.vet_phone, 'tel')}${F('Endereço', 'end', e.vet_end)}${F('Emergência 24h (nome e telefone)', 'v24', e.vet24)}`, {
      onSave: async (f) => saveCat(cat, { vet_name: f.get('vet') || null, vet_phone: f.get('tel') || null, extra: { ...e, vet_clinica: f.get('clin') || null, vet_end: f.get('end') || null, vet24: f.get('v24') || null } }),
    });
  },
  async delCat(el) {
    const cat = catFrom(el); if (!confirm(`Apagar ${cat.name} e TODO o histórico? Isso não pode ser desfeito.`)) return;
    const { error } = await sb.from('cats').delete().eq('id', cat.id); if (error) return fail(error);
    if (cat.photo_path) sb.storage.from('fotos').remove([cat.photo_path]);
    S.cats = S.cats.filter((c) => c.id !== cat.id); ['meds', 'logs', 'records', 'weights'].forEach((k) => (S[k] = S[k].filter((x) => x.cat_id !== cat.id)));
    if (S.sel === cat.id) S.sel = S.cats[0]?.id || null; location.hash = '#/pets';
  },
  async delQ(el) { const { error } = await sb.from('price_quotes').delete().eq('id', el.dataset.qid); if (error) return fail(error); S.quotes = S.quotes.filter((q) => q.id !== el.dataset.qid); viewCotacao(); },
  async preset(el) { const p = PRESETS[el.dataset.k]; await saveSettings({ theme: { p: p.p, a: p.a, bg: p.bg, mode: p.mode, font: p.font, preset: el.dataset.k } }); viewConfig(); },
  chpw: () => { recovering = true; renderNewPassword(); },
  async logout() { if (confirm('Sair da conta neste aparelho?')) { await sb.auth.signOut(); S.cats = null; } },
};
app.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { e.stopPropagation(); if (go.dataset.go !== '#/emergencia') document.body.classList.remove('epage'); location.hash = go.dataset.go; return; }
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el);
});

/* ---------- formulários compartilhados ---------- */
async function saveCat(cat, patch) {
  const r = cat ? await sb.from('cats').update(patch).eq('id', cat.id).select().single() : await sb.from('cats').insert(patch).select().single();
  if (r.error) throw r.error;
  const i = S.cats.findIndex((c) => c.id === r.data.id);
  if (i >= 0) S.cats[i] = r.data; else S.cats.push(r.data);
  return r.data;
}
function catDataForm(cat) {
  const e = cat?.extra || {};
  formModal(cat ? `Editar ${cat.name}` : 'Novo gato', `${F('Nome', 'name', cat?.name, 'text', 'required')}
    <div class="two">${F('Nascimento', 'birth', cat?.birth_date, 'date')}<label class="f">Sexo<select name="sex"><option value="">-</option><option value="F" ${cat?.sex === 'F' ? 'selected' : ''}>Fêmea</option><option value="M" ${cat?.sex === 'M' ? 'selected' : ''}>Macho</option></select></label></div>
    <div class="two">${FL('Raça', 'breed', ['SRD (vira-lata)', 'Siamês', 'Persa', 'Maine Coon', 'Angorá', 'Sphynx', 'British Shorthair', 'Ragdoll', 'Bengal'], cat?.breed)}${F('Pelagem / cor', 'color', cat?.color)}</div>
    <div class="two"><label class="f">Castrado(a)<select name="neutered"><option value="">-</option><option value="1" ${cat?.neutered === true ? 'selected' : ''}>Sim</option><option value="0" ${cat?.neutered === false ? 'selected' : ''}>Não</option></select></label>${F('Data da castração', 'castr', e.castr, 'date')}</div>
    <div class="two">${F('Microchip', 'chip', cat?.microchip)}${FS('Tipo sanguíneo', 'sangue', ['A', 'B', 'AB', 'Não sei'], e.sangue)}</div>
    <div class="two">${FL('Origem', 'origem', ['Adotado(a)', 'Resgatado(a)', 'Comprado(a)', 'Nasceu em casa'], e.origem)}${F('Seguro / plano de saúde', 'plano', e.plano)}</div>
    ${!cat ? F('Ração', 'food', '') + timesField('Horários da ração', ['08:00', '19:00']) : ''}
    ${FT('Observações (manias, medos, histórico)', 'notes', cat?.notes)}`, {
    mount: (s) => mountTimes(s),
    onSave: async (f, getT) => {
      const patch = { name: f.get('name').trim(), birth_date: f.get('birth') || null, sex: f.get('sex') || null, breed: f.get('breed') || null, color: f.get('color') || null,
        neutered: f.get('neutered') === '' ? null : f.get('neutered') === '1', microchip: f.get('chip') || null, notes: f.get('notes') || null,
        extra: { ...e, castr: f.get('castr') || null, sangue: f.get('sangue') || null, origem: f.get('origem') || null, plano: f.get('plano') || null } };
      if (!cat) { patch.food_name = f.get('food') || null; patch.meal_times = getT(); }
      const saved = await saveCat(cat, patch);
      if (!cat) { setSel(saved.id); location.hash = `#/pets/${saved.id}`; }
    },
  });
}
function medForm(cat, m) {
  formModal(m ? 'Editar remédio' : 'Novo remédio', `${F('Nome', 'name', m?.name, 'text', 'required')}${F('Dose', 'dose', m?.dose, 'text', 'placeholder="1/2 comprimido, 0,5 ml"')}
    ${timesField('Horários', m?.times)}<div class="two">${F('Início', 'start', m?.start_date || todayISO(), 'date')}${F('Fim (vazio = contínuo)', 'end', m?.end_date, 'date')}</div>
    <div class="two">${F('Estoque (doses que restam)', 'stock', m?.stock ?? '', 'text', 'inputmode="decimal" placeholder="Ex.: 20"')}${F('Avisar quando restarem', 'stock_alert', m?.stock_alert ?? '', 'text', 'inputmode="decimal" placeholder="Ex.: 5"')}</div>
    ${F('Para quê', 'notes', m?.notes, 'text', 'placeholder="Ex.: infecção urinária"')}
    ${m ? `<label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="active" style="width:auto;margin:0" ${m.active ? 'checked' : ''}> Em uso</label>` : ''}`, {
    mount: (s) => mountTimes(s),
    onSave: async (f, getT) => {
      const row = { cat_id: cat.id, name: f.get('name').trim(), dose: f.get('dose') || null, times: getT(), start_date: f.get('start') || null, end_date: f.get('end') || null, notes: f.get('notes') || null, active: m ? f.get('active') === 'on' : true, stock: num(f.get('stock')), stock_alert: num(f.get('stock_alert')) };
      const { data, error } = m ? await sb.from('medications').update(row).eq('id', m.id).select().single() : await sb.from('medications').insert(row).select().single();
      if (error) throw error;
      const i = S.meds.findIndex((x) => x.id === data.id); if (i >= 0) S.meds[i] = data; else S.meds.unshift(data);
    },
    onDel: m ? async () => { const { error } = await sb.from('medications').delete().eq('id', m.id); if (error) throw error; S.meds = S.meds.filter((x) => x.id !== m.id); S.logs = S.logs.filter((l) => l.medication_id !== m.id); } : null,
  });
}

/* ---------- perfil / configurações ---------- */
function viewConfig() {
  const t = { ...PRESETS.clara, ...S.settings.theme }, tu = S.settings.tutor || {};
  if (!document.getElementById('allfonts')) { const l = document.createElement('link'); l.id = 'allfonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + FONTS.map((f) => 'family=' + encodeURIComponent(f) + ':wght@700').join('&') + '&display=swap'; document.head.appendChild(l); }
  app.innerHTML = page('perfil', `<div class="bar"><h1>Perfil</h1></div>
    <div class="card" data-go="#/cotacao" style="cursor:pointer"><h2>🛒 Cotação de ração<span class="sp"></span><span class="sub">${S.quotes.length} preço${S.quotes.length === 1 ? '' : 's'} ›</span></h2><div class="sub">Compare lojas e marcas pelo preço por quilo.</div></div>
    ${section('👤 Tutor(a)', `<form id="tuf">${F('Nome', 'nome', tu.nome)}<div class="two">${F('Telefone', 'tel', tu.tel, 'tel')}${F('E-mail', 'email', tu.email || user.email, 'email')}</div>${F('Endereço', 'end', tu.end)}
      <div style="font-weight:800;margin:6px 0 10px">Contato de emergência</div><div class="two">${F('Nome', 'emNome', tu.emNome)}${F('Telefone', 'emTel', tu.emTel, 'tel')}</div>${FL('Parentesco / relação', 'emRel', ['Mãe', 'Pai', 'Irmã', 'Irmão', 'Amiga', 'Amigo', 'Vizinho(a)'], tu.emRel)}
      <button class="btn">Salvar dados</button></form>`)}
    ${section('🎨 Aparência', `<div class="sub" style="margin-bottom:10px">Escolha um tema pronto ou monte o seu.</div>
      <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<div class="pre ${t.preset === k ? 'on' : ''}" data-act="preset" data-k="${k}" style="background:${p.bg};color:${p.mode === 'escuro' ? '#f3f0ea' : '#1f1d29'};font-family:'${p.font}'">
        <div class="sw"><i style="background:${p.p}"></i><i style="background:${p.a}"></i></div><b>${p.name}</b></div>`).join('')}</div>
      <form id="thf"><div class="three">${F('Cor principal', 'p', t.p, 'color')}${F('Cor de destaque', 'a', t.a, 'color')}${F('Fundo', 'bg', t.bg, 'color')}</div>
      <div class="two"><label class="f">Modo<select name="mode"><option ${t.mode === 'claro' ? 'selected' : ''}>claro</option><option ${t.mode === 'escuro' ? 'selected' : ''}>escuro</option></select></label>
      <label class="f">Fonte<select name="font">${FONTS.map((x) => `<option ${x === t.font ? 'selected' : ''} style="font-family:'${x}'">${x}</option>`).join('')}</select></label></div>
      <button class="btn">Salvar aparência</button></form>`)}
    ${section('🔐 Conta', `<div class="sub" style="margin-bottom:10px">Entrou como ${esc(user.email)}</div><button class="btn gh" data-act="chpw" style="border:1.5px solid var(--line)">Trocar senha</button><button class="btn dg" data-act="logout">Sair da conta</button>`)}`);
  const thf = document.getElementById('thf');
  thf.oninput = () => { const f = new FormData(thf); applyTheme({ p: f.get('p'), a: f.get('a'), bg: f.get('bg'), mode: f.get('mode'), font: f.get('font') }); };
  thf.onsubmit = async (e) => { e.preventDefault(); const f = new FormData(thf); await saveSettings({ theme: { p: f.get('p'), a: f.get('a'), bg: f.get('bg'), mode: f.get('mode'), font: f.get('font'), preset: null } }); toast('Aparência salva'); viewConfig(); };
  document.getElementById('tuf').onsubmit = async (e) => { e.preventDefault(); await saveSettings({ tutor: Object.fromEntries(new FormData(e.target)) }); toast('Dados salvos'); };
}
async function saveSettings(patch) {
  S.settings = { ...S.settings, ...patch };
  if (patch.theme) applyTheme(patch.theme);
  const { error } = await sb.from('user_settings').upsert({ user_id: user.id, theme: S.settings.theme || {}, tutor: S.settings.tutor || {}, updated_at: new Date().toISOString() });
  if (error) fail(error);
}

/* ---------- início do app ---------- */
sb.auth.onAuthStateChange((event, session) => {
  const was = user?.id; user = session?.user || null;
  if (event === 'PASSWORD_RECOVERY') { recovering = true; return renderNewPassword(); }
  if (user?.id !== was) { if (!user) S.cats = null; render(); }
});
const fromRecovery = new URLSearchParams(location.search).has('recuperar');
const { data: { session } } = await sb.auth.getSession();
user = session?.user || null;
if (fromRecovery) { history.replaceState(null, '', location.pathname); if (user) recovering = true; }
render();
document.addEventListener('visibilitychange', async () => { if (document.hidden || !user || modalRoot.innerHTML || !S.cats) return; try { await loadAll(); render(); } catch {} });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
