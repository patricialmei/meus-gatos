import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const sb = createClient('https://kervlhdyzpdcvasoetie.supabase.co', 'sb_publishable_zJ95W98-XfOuUvbG4PMtXw_1Cd3BANe');
const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
let user = null, recovering = false;
const S = { cats: null, meds: [], todayLogs: [], settings: { theme: {}, tutor: {} }, cat: {}, histMonth: null, histSel: null, agMonth: null };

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

/* ---------- dados ---------- */
async function loadHome() {
  const [c, m, l, st] = await Promise.all([
    sb.from('cats').select('*').order('created_at'),
    sb.from('medications').select('*'),
    sb.from('care_logs').select('*').eq('log_date', todayISO()),
    sb.from('user_settings').select('*').maybeSingle(),
  ]);
  if (c.error) throw c.error;
  S.cats = c.data; S.meds = m.data || []; S.todayLogs = l.data || [];
  if (st.data) { S.settings = st.data; if (st.data.theme && Object.keys(st.data.theme).length) applyTheme(st.data.theme); }
  await Promise.all(S.cats.map((x) => photoUrl(x.photo_path)));
}
function monthRange(ym) { const [y, m] = ym.split('-').map(Number); return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]; }
async function loadCat(id) {
  const from = iso(new Date(Date.now() - 62 * 86400000));
  const [m, l, r, w] = await Promise.all([
    sb.from('medications').select('*').eq('cat_id', id).order('created_at', { ascending: false }),
    sb.from('care_logs').select('*').eq('cat_id', id).gte('log_date', from),
    sb.from('records').select('*').eq('cat_id', id).order('date', { ascending: false }),
    sb.from('weights').select('*').eq('cat_id', id).order('measured_on'),
  ]);
  for (const x of [m, l, r, w]) if (x.error) throw x.error;
  S.cat[id] = { meds: m.data, logs: l.data, records: r.data, weights: w.data, from };
  await Promise.all(r.data.filter((x) => x.photo_path).map((x) => photoUrl(x.photo_path)));
}
async function ensureLogs(id, ym) {
  const c = S.cat[id], [a] = monthRange(ym);
  if (a >= c.from) return;
  const { data, error } = await sb.from('care_logs').select('*').eq('cat_id', id).gte('log_date', a).lt('log_date', c.from);
  if (error) throw error;
  c.logs.push(...data); c.from = a;
}
const catById = (id) => (S.cats || []).find((c) => c.id === id);
const recs = (id, type) => (S.cat[id]?.records || []).filter((r) => r.type === type);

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

/* ---------- roteamento e render ---------- */
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  if (recovering) return renderNewPassword();
  if (!user) return renderLogin();
  const p = location.hash.replace(/^#\/?/, '').split('/');
  try {
    if (!S.cats) { app.innerHTML = '<div class="loading">Carregando…</div>'; await loadHome(); }
    if (seq !== renderSeq) return;
    if (p[0] === 'config') return viewConfig();
    if (p[0] === 'gato' && p[1]) {
      const cat = catById(p[1]);
      if (!cat) { location.hash = '#/'; return; }
      if (!S.cat[cat.id]) { app.innerHTML = '<div class="loading">Carregando…</div>'; await loadCat(cat.id); if (seq !== renderSeq) return; }
      if (p[2] === 'perfil') return viewPerfil(cat);
      return viewCat(cat, p[2] || 'hoje');
    }
    viewHome();
  } catch (e) { fail(e); }
}
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

function viewHome() {
  const today = todayISO();
  const cards = S.cats.map((c) => {
    const t = tasksFor(c, S.meds.filter((m) => m.cat_id === c.id), today);
    const done = new Set(S.todayLogs.filter((l) => l.cat_id === c.id).map((l) => lk(l.kind, l.medication_id, l.slot)));
    const n = t.filter((x) => done.has(lk(x.kind, x.med, x.slot))).length;
    const u = photoNow(c.photo_path);
    return `<div class="cc" data-go="#/gato/${c.id}/hoje"><div class="ph">${u ? `<img src="${esc(u)}" alt="">` : '🐱'}</div>
      <div class="in"><div class="nm">${esc(c.name)}</div><div class="sub">${esc(age(c.birth_date) || 'Idade não informada')}</div>
      <div class="sub" style="margin-top:6px">Hoje: ${n} de ${t.length} cuidados</div><div class="prog"><i style="width:${t.length ? Math.round((n / t.length) * 100) : 0}%"></i></div></div></div>`;
  }).join('');
  const nome = S.settings.tutor?.nome;
  app.innerHTML = `<div class="wrap"><div class="bar"><div style="flex:1"><div class="sub">${nome ? `Olá, ${esc(nome.split(' ')[0])}` : 'Olá'}</div><h1>Meus gatos</h1></div>
    <button class="ib" data-go="#/config" aria-label="Configurações">⚙️</button></div>
    <div class="grid">${cards}<div class="cc addc" data-act="addCat">＋ Adicionar gato</div></div></div>`;
}

const TABS = [['hoje', '☀️ Hoje'], ['agenda', '📅 Agenda'], ['remedios', '💊 Remédios'], ['vacinas', '💉 Vacinas'], ['parasitas', '🪲 Antiparasitários'], ['exames', '🧪 Exames'], ['consultas', '🩺 Consultas'], ['diario', '📝 Sintomas'], ['higiene', '🛁 Higiene'], ['historico', '📊 Histórico'], ['ficha', '🚨 Ficha médica']];
function heroHTML(cat, back, gear = true) {
  const u = photoNow(cat.photo_path), w = S.cat[cat.id]?.weights || [], lw = w[w.length - 1];
  const info = [age(cat.birth_date), { F: 'fêmea', M: 'macho' }[cat.sex], lw ? `${br(lw.kg)} kg` : ''].filter(Boolean).join(' · ');
  return `<div class="hero" data-act="photo" data-id="${cat.id}">${u ? `<img src="${esc(u)}" alt="">` : '<div class="ph0"><b>📷</b>Toque para pôr a foto</div>'}
    <div class="tl"><button class="ib" data-go="${back}" aria-label="Voltar">‹</button>${gear ? `<button class="ib" data-go="#/gato/${cat.id}/perfil" aria-label="Perfil do gato">⚙️</button>` : ''}</div>
    ${u ? '<span class="cam">📷 Trocar</span>' : ''}<div class="ov"><h1>${esc(cat.name)}</h1><div>${esc(info)}</div></div></div>`;
}
function viewCat(cat, tab) {
  const body = (TAB_VIEWS[tab] || TAB_VIEWS.hoje)(cat);
  app.innerHTML = `<div class="wrap">${heroHTML(cat, '#/')}
    <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/gato/${cat.id}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div id="tab">${body}</div></div>`;
  app.querySelector('.tabs a.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ---------- registros genéricos ---------- */
const SPEC = {
  vacina: { label: 'vacina', title: ['Vacina', ['V3', 'V4', 'V5', 'Antirrábica', 'FeLV', 'Giárdia']], date: 'Aplicada em', due: 'Próximo reforço', fields: [['lote', 'Lote'], ['vet', 'Aplicada por']] },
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
      const list = S.cat[cat.id].records; const i = list.findIndex((x) => x.id === saved.id);
      if (i >= 0) list[i] = saved; else list.unshift(saved);
      list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    },
    onDel: rec ? async () => {
      const { error } = await sb.from('records').delete().eq('id', rec.id); if (error) throw error;
      if (rec.photo_path) sb.storage.from('fotos').remove([rec.photo_path]);
      S.cat[cat.id].records = S.cat[cat.id].records.filter((x) => x.id !== rec.id);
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

/* ---------- abas ---------- */
const TAB_VIEWS = {
  hoje(cat) {
    const c = S.cat[cat.id], day = todayISO(), t = tasksFor(cat, c.meds, day);
    const logs = new Map(c.logs.filter((l) => l.log_date === day).map((l) => [lk(l.kind, l.medication_id, l.slot), l]));
    const sec = (kind, title, emptyMsg) => {
      const l = t.filter((x) => x.kind === kind);
      const inner = l.length ? l.map((x) => {
        const g = logs.get(lk(x.kind, x.med, x.slot)), late = !g && x.slot !== 'dia' && x.slot < nowHM();
        return `<div class="chk ${g ? 'done' : ''}" data-act="toggle" data-kind="${x.kind}" data-slot="${esc(x.slot)}" data-med="${x.med || ''}">
          <div class="bx">${g ? '✓' : ''}</div><div class="w"><b>${esc(x.title)}</b><span class="sub">${esc(x.det)}</span></div>
          <div class="t" style="${late ? 'color:var(--bad);font-weight:800' : ''}">${g ? 'feito ' + new Date(g.done_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : late ? 'atrasado' : ''}</div></div>`;
      }).join('') : `<div class="empty">${emptyMsg}</div>`;
      return section(title, inner);
    };
    const n = t.filter((x) => logs.has(lk(x.kind, x.med, x.slot))).length;
    const alerts = upcoming(cat).filter((x) => x.days <= 3);
    return `<div class="sub" style="margin:0 2px 10px">${cap(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))} · ${n} de ${t.length} feitos</div>
      ${alerts.length ? section('🔔 Atenção', alerts.map((a) => `<div class="row"><div class="g"><b>${esc(a.title)}</b><span class="sub">${esc(a.kind)} · ${fd(a.date)}</span></div>${dueBadge(a.date)}</div>`).join('')) : ''}
      ${sec('racao', '🍽️ Ração', '')}${sec('agua', '💧 Água', '')}${sec('remedio', '💊 Remédios do dia', 'Nenhum remédio hoje. Para cadastrar, use a aba Remédios.')}
      ${!cat.meal_times?.length ? '<div class="sub" style="margin:4px">Dica: cadastre os horários da ração em ⚙️ para ter um item por refeição.</div>' : ''}`;
  },
  agenda(cat) {
    const up = upcoming(cat), ym = S.agMonth || todayISO().slice(0, 7);
    const marks = {}; up.forEach((u) => { if (u.date.startsWith(ym)) marks[u.date] = 'p'; });
    return section('📅 Calendário', calendar(ym, marks, 'agNav', null)) +
      section('Próximos compromissos', up.length ? up.map((u) => `<div class="row cl" data-act="editRec" data-type="${u.type}" data-rid="${u.rid || ''}" data-med="${u.med || ''}">
        <div class="g"><b>${esc(u.title)}</b><span class="sub">${esc(u.kind)} · ${fd(u.date)}${u.hora ? ' às ' + esc(u.hora) : ''}</span></div>${dueBadge(u.date, 'agendado')}</div>`).join('') : '<div class="empty">Nada agendado. Datas de reforço de vacina, antiparasitário, retorno de consulta e fim de tratamento aparecem aqui sozinhas.</div>', addBtn('evento', 'Compromisso'));
  },
  remedios(cat) {
    const meds = S.cat[cat.id].meds, day = todayISO();
    const st = (m) => (!m.active ? '<span class="bd">pausado</span>' : m.end_date && m.end_date < day ? '<span class="bd">terminou</span>' : '<span class="bd ok">em uso</span>');
    return section('💊 Remédios e tratamentos', meds.length ? meds.map((m) => `<div class="row cl" data-act="editMed" data-mid="${m.id}"><div class="g"><b>${esc(m.name)}</b>
      <span class="sub">${esc([m.dose, sortT(m.times).join(', '), m.end_date ? `até ${fd(m.end_date)}` : 'uso contínuo'].filter(Boolean).join(' · '))}</span>${m.notes ? `<div class="sub">${esc(m.notes)}</div>` : ''}</div>${st(m)}</div>`).join('') : '<div class="empty">Nenhum remédio cadastrado.</div>', '<button class="sb" data-act="newMed">＋ Remédio</button>') +
      '<div class="sub" style="margin:4px">As doses aparecem para marcar na aba Hoje. Alertas no celular chegam na próxima versão.</div>';
  },
  vacinas(cat) { return section('💉 Vacinas', recList(cat, 'vacina', { meta: (r) => [r.data?.vet, r.due ? 'reforço ' + fd(r.due) : ''], empty: 'Nenhuma vacina registrada.' }), addBtn('vacina', 'Vacina')); },
  parasitas(cat) { return section('🪲 Vermífugos e antipulgas', recList(cat, 'parasita', { meta: (r) => [r.data?.tipo, r.data?.dose, r.due ? 'próxima ' + fd(r.due) : ''], empty: 'Nenhum registro ainda.' }), addBtn('parasita', 'Registro')); },
  exames(cat) {
    const list = recs(cat.id, 'exame'), evo = indicatorEvolution(cat.id);
    return (evo ? section('📈 Evolução dos indicadores', evo) : '') +
      section('🧪 Exames', list.length ? list.map((r) => examCard(cat, r)).join('') : '<div class="empty">Nenhum exame registrado. Ao cadastrar os indicadores (creatinina, ureia...), o app compara com o exame anterior e mostra se melhorou ou piorou.</div>', addBtn('exame', 'Exame'));
  },
  consultas(cat) { return section('🩺 Consultas', recList(cat, 'consulta', { meta: (r) => [r.data?.vet, r.data?.custo ? 'R$ ' + r.data.custo : ''], extra: (r) => (r.data?.diag ? `<div class="sub"><b style="display:inline">Diagnóstico:</b> ${esc(r.data.diag)}</div>` : '') + (r.data?.presc ? `<div class="sub"><b style="display:inline">Prescrição:</b> ${esc(r.data.presc)}</div>` : ''), empty: 'Nenhuma consulta registrada.' }), addBtn('consulta', 'Consulta')); },
  diario(cat) {
    return section('📝 Diário de sintomas', recList(cat, 'diario', { meta: (r) => [r.data?.hora, r.data?.int], extra: (r) => `<button class="sb" style="margin-top:6px" data-act="share" data-rid="${r.id}">📤 Enviar para a veterinária</button>`, empty: 'Anote aqui vômitos, cocô diferente, falta de apetite... com foto se quiser. Isso ajuda muito na consulta.' }), addBtn('diario', 'Sintoma'));
  },
  higiene(cat) {
    const list = recs(cat.id, 'higiene'), last = {};
    list.forEach((r) => { if (!last[r.title]) last[r.title] = r; });
    const resumo = Object.values(last).map((r) => `<div class="row"><div class="g"><b>${esc(r.title)}</b><span class="sub">última vez ${fd(r.date)} (${Math.max(0, -daysUntil(r.date))} dias atrás)</span></div>${r.due ? dueBadge(r.due) : ''}</div>`).join('');
    return (resumo ? section('Resumo', resumo) : '') + section('🛁 Higiene e cuidados', recList(cat, 'higiene', { meta: (r) => [r.due ? 'próxima ' + fd(r.due) : ''], empty: 'Banho, unhas, dentes, areia... registre e veja quando foi a última vez.' }), addBtn('higiene', 'Cuidado'));
  },
  historico(cat) {
    const c = S.cat[cat.id], ym = S.histMonth || todayISO().slice(0, 7), today = todayISO();
    const by = {}; c.logs.forEach((l) => (by[l.log_date] ||= []).push(l));
    const marks = {};
    const [a, b] = monthRange(ym);
    for (let d = parse(a); iso(d) <= b; d.setDate(d.getDate() + 1)) {
      const k = iso(d); if (k > today) break;
      const exp = tasksFor(cat, c.meds, k).length, got = (by[k] || []).length;
      marks[k] = got >= exp ? 'ok' : got > 0 ? 'warn' : k < today ? 'bad' : '';
    }
    const sel = S.histSel && S.histSel.startsWith(ym) ? S.histSel : today.startsWith(ym) ? today : null;
    const name = (l) => (l.kind === 'racao' ? 'Ração' : l.kind === 'agua' ? 'Água' : (c.meds.find((m) => m.id === l.medication_id)?.name || 'Remédio')) + (l.slot !== 'dia' ? ` (${l.slot})` : '');
    const detail = sel ? ((by[sel] || []).sort((x, y) => x.done_at.localeCompare(y.done_at)).map((l) => `<div class="row"><div class="g"><b>${esc(name(l))}</b></div><span class="sub">${new Date(l.done_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') || '<div class="empty">Nada marcado neste dia.</div>') : '';
    const pct = (kind) => { let e = 0, g = 0; for (let i = 0; i < 7; i++) { const k = iso(new Date(Date.now() - i * 86400000)); e += tasksFor(cat, c.meds, k).filter((t) => t.kind === kind).length; g += (by[k] || []).filter((l) => l.kind === kind).length; } return e ? Math.min(100, Math.round((g / e) * 100)) + '%' : '-'; };
    return section('Últimos 7 dias', `<div class="three"><div><span class="sub">Ração</span><div style="font-size:24px;font-weight:800">${pct('racao')}</div></div><div><span class="sub">Água</span><div style="font-size:24px;font-weight:800">${pct('agua')}</div></div><div><span class="sub">Remédios</span><div style="font-size:24px;font-weight:800">${pct('remedio')}</div></div></div>`) +
      section('📊 Dia a dia', calendar(ym, marks, 'histNav', sel) + '<div class="sub" style="margin-top:8px">🟢 tudo feito · 🟡 parcial · 🔴 nada marcado</div>') +
      (sel ? section(cap(parse(sel).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })), detail) : '');
  },
  ficha(cat) {
    const t = S.settings.tutor || {}, e = cat.extra || {}, al = recs(cat.id, 'condicao').filter((r) => r.data?.tipo === 'Alergia' || r.data?.tipo === 'Intolerância alimentar').map((r) => r.title).filter(Boolean);
    const meds = S.cat[cat.id].meds.filter((m) => m.active && (!m.end_date || m.end_date >= todayISO())).map((m) => m.name);
    const fact = (l, v) => `<div><span>${l}</span>${v ? esc(v) : '-'}</div>`;
    return `<div class="card emer"><h2>🚨 Cartão de emergência</h2><div class="facts">
      ${fact('Gato', `${cat.name}${cat.breed ? ' (' + cat.breed + ')' : ''}`)}${fact('Idade', age(cat.birth_date))}${fact('Microchip', cat.microchip)}${fact('Tipo sanguíneo', e.sangue)}
      ${fact('Alergias', al.join(', '))}${fact('Remédios em uso', meds.join(', '))}
      ${fact('Veterinária', [cat.vet_name, e.vet_clinica].filter(Boolean).join(' - '))}<div><span>Telefone da vet</span>${cat.vet_phone ? `<a href="tel:${esc(cat.vet_phone)}">${esc(cat.vet_phone)}</a>` : '-'}</div>
      ${fact('Tutor(a)', t.nome)}<div><span>Telefone do tutor</span>${t.tel ? `<a href="tel:${esc(t.tel)}">${esc(t.tel)}</a>` : '-'}</div>
      ${fact('Contato de emergência', [t.emNome, t.emRel].filter(Boolean).join(' - '))}<div><span>Telefone de emergência</span>${t.emTel ? `<a href="tel:${esc(t.emTel)}">${esc(t.emTel)}</a>` : '-'}</div>
      </div>${!t.nome ? '<div class="sub" style="margin-top:10px">Preencha seus dados em ⚙️ na tela inicial.</div>' : ''}</div>` +
      section('🩹 Alergias, doenças e cirurgias', recList(cat, 'condicao', { meta: (r) => [r.data?.tipo], extra: (r) => (r.data?.trat ? `<div class="sub">${esc(r.data.trat)}</div>` : ''), empty: 'Nenhuma condição registrada.' }), addBtn('condicao', 'Condição')) +
      section('🧬 Outras informações', `<div class="facts">${fact('Castrado(a)', cat.neutered === true ? 'Sim' + (e.castr ? ' em ' + fd(e.castr) : '') : cat.neutered === false ? 'Não' : '')}${fact('Pelagem', cat.color)}${fact('Origem', e.origem)}${fact('Seguro / plano', e.plano)}</div>`, `<button class="sb" data-go="#/gato/${cat.id}/perfil">Editar</button>`);
  },
};

/* agenda: junta compromissos e vencimentos */
function upcoming(cat) {
  const out = [], c = S.cat[cat.id]; if (!c) return out;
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

/* ---------- perfil do gato (engrenagem) ---------- */
function weightChart(pts, goal) {
  if (pts.length < 2) return '';
  const w = 320, h = 130, p = 14, xs = pts.map((x) => parse(x.measured_on).getTime()), ys = pts.map((x) => +x.kg);
  const all = goal ? [...ys, +goal] : ys; let y0 = Math.min(...all), y1 = Math.max(...all); if (y1 - y0 < 0.4) { y0 -= 0.2; y1 += 0.2; }
  const X = (x) => p + ((x - xs[0]) / (xs[xs.length - 1] - xs[0] || 1)) * (w - 2 * p), Y = (y) => h - p - ((y - y0) / (y1 - y0)) * (h - 2 * p);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${goal ? `<line x1="0" x2="${w}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="var(--a)" stroke-dasharray="5 5" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}
    <path d="${pts.map((_, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--p)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${pts.map((_, i) => `<circle cx="${X(xs[i])}" cy="${Y(ys[i])}" r="4" fill="var(--p)"/>`).join('')}</svg>`;
}
function viewPerfil(cat) {
  const e = cat.extra || {}, ws = S.cat[cat.id].weights, lw = ws[ws.length - 1], pw = ws[ws.length - 2];
  const fact = (l, v) => `<div><span>${l}</span>${v ? esc(v) : '-'}</div>`;
  let trend = '';
  if (lw && pw) { const d = Math.round((lw.kg - pw.kg) * 100) / 100; trend = d === 0 ? 'estável' : `${d > 0 ? '+' : ''}${br(d.toFixed(2))} kg desde ${fd(pw.measured_on)}`; }
  const goalTxt = cat.weight_goal && lw ? (() => { const d = Math.round((lw.kg - cat.weight_goal) * 100) / 100; return d === 0 ? 'na meta 🎯' : `${br(Math.abs(d).toFixed(2))} kg ${d > 0 ? 'acima' : 'abaixo'} da meta`; })() : '';
  app.innerHTML = `<div class="wrap">${heroHTML(cat, `#/gato/${cat.id}/hoje`, false)}
    ${section('📋 Dados', `<div class="facts">${fact('Nome', cat.name)}${fact('Nascimento', fd(cat.birth_date))}${fact('Sexo', { F: 'Fêmea', M: 'Macho' }[cat.sex])}${fact('Raça', cat.breed)}${fact('Pelagem', cat.color)}${fact('Castrado(a)', cat.neutered === true ? 'Sim' : cat.neutered === false ? 'Não' : '')}${fact('Microchip', cat.microchip)}${fact('Tipo sanguíneo', e.sangue)}</div>`, '<button class="sb" data-act="editCat">Editar</button>')}
    ${section('⚖️ Controle de peso', `${lw ? `<div style="font-size:32px;font-weight:800">${br(lw.kg)} kg</div><div class="sub">em ${fd(lw.measured_on)}${trend ? ' · ' + esc(trend) : ''}</div>` : '<div class="empty">Nenhuma pesagem ainda.</div>'}
      ${cat.weight_goal ? `<div class="sub" style="margin-top:4px">Meta: ${br(cat.weight_goal)} kg ${goalTxt ? '· ' + goalTxt : ''}</div>` : ''}
      ${weightChart(ws, cat.weight_goal)}${[...ws].reverse().slice(0, 8).map((w) => `<div class="row"><div class="g">${fd(w.measured_on)}</div><b>${br(w.kg)} kg</b><button class="sb" data-act="delW" data-wid="${w.id}" style="background:none;color:var(--bad)">✕</button></div>`).join('')}`, '<button class="sb" data-act="addW">＋ Peso</button>')}
    ${section('🍽️ Alimentação', `<div class="facts">${fact('Ração', cat.food_name)}${fact('Quantidade por dia', cat.food_grams_per_day ? br(cat.food_grams_per_day) + ' g' : '')}<div style="grid-column:1/-1"><span>Horários</span>${sortT(cat.meal_times).join(', ') || '-'}</div>${fact('Petiscos / sachê', e.petisco)}${fact('Água', e.agua)}</div>`, '<button class="sb" data-act="editFood">Editar</button>')}
    ${section('🩺 Veterinária', `<div class="facts">${fact('Nome', cat.vet_name)}${fact('Clínica', e.vet_clinica)}<div><span>Telefone / WhatsApp</span>${cat.vet_phone ? `<a href="tel:${esc(cat.vet_phone)}">${esc(cat.vet_phone)}</a>` : '-'}</div>${fact('Endereço', e.vet_end)}${fact('Emergência 24h', e.vet24)}</div>`, '<button class="sb" data-act="editVet">Editar</button>')}
    ${cat.notes ? section('📝 Observações', `<div style="white-space:pre-wrap">${esc(cat.notes)}</div>`) : ''}
    <button class="btn dg" data-act="delCat">Apagar ${esc(cat.name)}</button></div>`;
}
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
      if (!cat) { S.cat[saved.id] = { meds: [], logs: [], records: [], weights: [], from: iso(new Date(Date.now() - 62 * 86400000)) }; location.hash = `#/gato/${saved.id}/hoje`; }
    },
  });
}

/* ---------- configurações do app ---------- */
function viewConfig() {
  const t = { ...PRESETS.clara, ...S.settings.theme }, tu = S.settings.tutor || {};
  app.innerHTML = `<div class="wrap"><div class="bar"><button class="ib" data-go="#/" aria-label="Voltar">‹</button><h1>Configurações</h1></div>
    ${section('🎨 Aparência', `<div class="sub" style="margin-bottom:10px">Escolha um tema pronto ou monte o seu.</div>
      <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<div class="pre ${t.preset === k ? 'on' : ''}" data-act="preset" data-k="${k}" style="background:${p.bg};color:${p.mode === 'escuro' ? '#f3f0ea' : '#1f1d29'};font-family:'${p.font}'">
        <div class="sw"><i style="background:${p.p}"></i><i style="background:${p.a}"></i></div><b>${p.name}</b></div>`).join('')}</div>
      <form id="thf"><div class="three">${F('Cor principal', 'p', t.p, 'color')}${F('Cor de destaque', 'a', t.a, 'color')}${F('Fundo', 'bg', t.bg, 'color')}</div>
      <div class="two"><label class="f">Modo<select name="mode"><option ${t.mode === 'claro' ? 'selected' : ''}>claro</option><option ${t.mode === 'escuro' ? 'selected' : ''}>escuro</option></select></label>
      <label class="f">Fonte<select name="font">${FONTS.map((x) => `<option ${x === t.font ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <button class="btn">Salvar aparência</button></form>`)}
    ${section('👤 Tutor(a)', `<form id="tuf">${F('Nome', 'nome', tu.nome)}<div class="two">${F('Telefone', 'tel', tu.tel, 'tel')}${F('E-mail', 'email', tu.email || user.email, 'email')}</div>${F('Endereço', 'end', tu.end)}
      <div style="font-weight:800;margin:6px 0 10px">Contato de emergência</div><div class="two">${F('Nome', 'emNome', tu.emNome)}${F('Telefone', 'emTel', tu.emTel, 'tel')}</div>${FL('Parentesco / relação', 'emRel', ['Mãe', 'Pai', 'Irmã', 'Irmão', 'Amiga', 'Amigo', 'Vizinho(a)'], tu.emRel)}
      <button class="btn">Salvar dados</button></form>`)}
    ${section('🔐 Conta', `<div class="sub" style="margin-bottom:10px">Entrou como ${esc(user.email)}</div><button class="btn gh" data-act="chpw" style="border:1.5px solid var(--line)">Trocar senha</button><button class="btn dg" data-act="logout">Sair da conta</button>`)}</div>`;
  const live = (f) => applyTheme({ p: f.get('p'), a: f.get('a'), bg: f.get('bg'), mode: f.get('mode'), font: f.get('font') });
  const thf = document.getElementById('thf');
  thf.oninput = () => live(new FormData(thf));
  thf.onsubmit = async (e) => { e.preventDefault(); const f = new FormData(thf); await saveSettings({ theme: { p: f.get('p'), a: f.get('a'), bg: f.get('bg'), mode: f.get('mode'), font: f.get('font'), preset: null } }); toast('Aparência salva'); viewConfig(); };
  document.getElementById('tuf').onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await saveSettings({ tutor: f }); toast('Dados salvos'); };
}
async function saveSettings(patch) {
  S.settings = { ...S.settings, ...patch };
  if (patch.theme) applyTheme(patch.theme);
  const { error } = await sb.from('user_settings').upsert({ user_id: user.id, theme: S.settings.theme || {}, tutor: S.settings.tutor || {}, updated_at: new Date().toISOString() });
  if (error) fail(error);
}

/* ---------- ações (um único ouvinte de clique) ---------- */
const curCat = () => catById(location.hash.split('/')[2]);
const ACT = {
  addCat: () => catDataForm(null),
  editCat: () => catDataForm(curCat()),
  async photo(el) {
    const cat = catById(el.dataset.id), file = await pickFile(); if (!file) return;
    toast('Enviando foto…');
    try { const path = await uploadPhoto(file, cat.id); await photoUrl(path); const old = cat.photo_path; await saveCat(cat, { photo_path: path }); if (old) sb.storage.from('fotos').remove([old]); render(); toast('Foto atualizada'); } catch (e) { fail(e); }
  },
  async toggle(el) {
    const cat = curCat(), c = S.cat[cat.id], day = todayISO(), { kind, slot, med } = el.dataset;
    const i = c.logs.findIndex((l) => l.log_date === day && l.kind === kind && l.slot === slot && (l.medication_id || '') === med);
    const removed = i >= 0 ? c.logs.splice(i, 1)[0] : null;
    let temp = null;
    if (!removed) { temp = { id: 'tmp' + Date.now(), cat_id: cat.id, kind, slot, medication_id: med || null, log_date: day, done_at: new Date().toISOString() }; c.logs.push(temp); }
    syncToday(cat.id); render();
    let q = removed ? sb.from('care_logs').delete().eq('cat_id', cat.id).eq('kind', kind).eq('slot', slot).eq('log_date', day) : sb.from('care_logs').insert({ cat_id: cat.id, kind, slot, medication_id: med || null, log_date: day }).select().single();
    if (removed) q = med ? q.eq('medication_id', med) : q.is('medication_id', null);
    const { data, error } = await q;
    if (error && error.code !== '23505') { fail(error); if (removed) c.logs.push(removed); else c.logs.splice(c.logs.indexOf(temp), 1); syncToday(cat.id); render(); return; }
    if (temp && data) Object.assign(temp, data);
  },
  newRec: (el) => recordForm(curCat(), el.dataset.type),
  editRec(el) {
    const cat = curCat();
    if (el.dataset.type === 'med') return medForm(cat, S.cat[cat.id].meds.find((m) => m.id === el.dataset.med));
    const r = S.cat[cat.id].records.find((x) => x.id === el.dataset.rid); if (r) recordForm(cat, r.type, r);
  },
  newMed: () => medForm(curCat(), null),
  editMed: (el) => { const cat = curCat(); medForm(cat, S.cat[cat.id].meds.find((m) => m.id === el.dataset.mid)); },
  async share(el) {
    const cat = curCat(), r = S.cat[cat.id].records.find((x) => x.id === el.dataset.rid);
    const txt = `${cat.name}: ${r.title || 'sintoma'} em ${fd(r.date)}${r.data?.hora ? ' às ' + r.data.hora : ''}${r.data?.int ? ' (' + r.data.int + ')' : ''}.${r.notes ? ' ' + r.notes : ''}`;
    try {
      if (r.photo_path && navigator.canShare) {
        const blob = await (await fetch(await photoUrl(r.photo_path))).blob();
        const file = new File([blob], 'foto.jpg', { type: 'image/jpeg' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: txt }); return; }
      }
      if (navigator.share) { await navigator.share({ text: txt }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    const ph = (cat.vet_phone || '').replace(/\D/g, '');
    window.open(`https://wa.me/${ph ? (ph.length <= 11 ? '55' + ph : ph) : ''}?text=${encodeURIComponent(txt)}`, '_blank');
  },
  agNav: (el) => { const [y, m] = (S.agMonth || todayISO().slice(0, 7)).split('-').map(Number); S.agMonth = iso(new Date(y, m - 1 + +el.dataset.dir, 1)).slice(0, 7); render(); },
  agNavDay: (el) => { const cat = curCat(), items = upcoming(cat).filter((u) => u.date === el.dataset.day); if (items.length) toast(items.map((i) => i.title).join(' · ')); else recordForm(cat, 'evento', null, { date: el.dataset.day }); },
  async histNav(el) { const cat = curCat(); const [y, m] = (S.histMonth || todayISO().slice(0, 7)).split('-').map(Number); S.histMonth = iso(new Date(y, m - 1 + +el.dataset.dir, 1)).slice(0, 7); try { await ensureLogs(cat.id, S.histMonth); } catch (e) { fail(e); } render(); },
  histNavDay: (el) => { S.histSel = el.dataset.day; render(); },
  addW() {
    const cat = curCat();
    formModal('Nova pesagem', `<div class="two">${F('Peso (kg)', 'kg', '', 'text', 'inputmode="decimal" placeholder="4,2" required')}${F('Data', 'd', todayISO(), 'date', 'required')}</div>${F('Meta de peso (kg, opcional)', 'goal', cat.weight_goal ? br(cat.weight_goal) : '', 'text', 'inputmode="decimal"')}`, {
      onSave: async (f) => {
        const kg = num(f.get('kg')); if (!(kg > 0 && kg < 30)) throw new Error('Peso inválido');
        const { data, error } = await sb.from('weights').insert({ cat_id: cat.id, kg, measured_on: f.get('d') }).select().single(); if (error) throw error;
        const w = S.cat[cat.id].weights; w.push(data); w.sort((a, b) => a.measured_on.localeCompare(b.measured_on));
        const g = num(f.get('goal')); if (g !== (cat.weight_goal ? +cat.weight_goal : null)) await saveCat(cat, { weight_goal: g });
      },
    });
  },
  async delW(el) { if (!confirm('Apagar esta pesagem?')) return; const cat = curCat(); const { error } = await sb.from('weights').delete().eq('id', el.dataset.wid); if (error) return fail(error); S.cat[cat.id].weights = S.cat[cat.id].weights.filter((w) => w.id !== el.dataset.wid); render(); },
  editFood() {
    const cat = curCat(), e = cat.extra || {};
    formModal('Alimentação', `${F('Ração (marca / linha)', 'food', cat.food_name)}${F('Quantidade por dia (g)', 'grams', cat.food_grams_per_day ?? '', 'text', 'inputmode="decimal"')}${timesField('Horários da ração', cat.meal_times)}${F('Petiscos / sachê', 'petisco', e.petisco)}${F('Água (fonte, pote, observações)', 'agua', e.agua)}`, {
      mount: (s) => mountTimes(s),
      onSave: async (f, getT) => { const g = num(f.get('grams')); await saveCat(cat, { food_name: f.get('food') || null, food_grams_per_day: g > 0 ? g : null, meal_times: getT(), extra: { ...e, petisco: f.get('petisco') || null, agua: f.get('agua') || null } }); syncToday(cat.id); },
    });
  },
  editVet() {
    const cat = curCat(), e = cat.extra || {};
    formModal('Veterinária', `${F('Nome', 'vet', cat.vet_name)}${F('Clínica', 'clin', e.vet_clinica)}${F('Telefone / WhatsApp', 'tel', cat.vet_phone, 'tel')}${F('Endereço', 'end', e.vet_end)}${F('Emergência 24h (nome e telefone)', 'v24', e.vet24)}`, {
      onSave: async (f) => saveCat(cat, { vet_name: f.get('vet') || null, vet_phone: f.get('tel') || null, extra: { ...e, vet_clinica: f.get('clin') || null, vet_end: f.get('end') || null, vet24: f.get('v24') || null } }),
    });
  },
  async delCat() {
    const cat = curCat(); if (!confirm(`Apagar ${cat.name} e TODO o histórico? Isso não pode ser desfeito.`)) return;
    const { error } = await sb.from('cats').delete().eq('id', cat.id); if (error) return fail(error);
    if (cat.photo_path) sb.storage.from('fotos').remove([cat.photo_path]);
    S.cats = S.cats.filter((c) => c.id !== cat.id); delete S.cat[cat.id]; location.hash = '#/';
  },
  async preset(el) { const p = PRESETS[el.dataset.k]; await saveSettings({ theme: { p: p.p, a: p.a, bg: p.bg, mode: p.mode, font: p.font, preset: el.dataset.k } }); viewConfig(); },
  chpw: () => { recovering = true; renderNewPassword(); },
  async logout() { if (confirm('Sair da conta neste aparelho?')) { await sb.auth.signOut(); S.cats = null; S.cat = {}; } },
};
function syncToday(catId) { const day = todayISO(); S.todayLogs = S.todayLogs.filter((l) => l.cat_id !== catId).concat((S.cat[catId]?.logs || []).filter((l) => l.log_date === day)); const meds = S.cat[catId]?.meds; if (meds) S.meds = S.meds.filter((m) => m.cat_id !== catId).concat(meds); }
app.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { e.stopPropagation(); location.hash = go.dataset.go; return; }
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el);
});

function medForm(cat, m) {
  formModal(m ? 'Editar remédio' : 'Novo remédio', `${F('Nome', 'name', m?.name, 'text', 'required')}${F('Dose', 'dose', m?.dose, 'text', 'placeholder="1/2 comprimido, 0,5 ml"')}
    ${timesField('Horários', m?.times)}<div class="two">${F('Início', 'start', m?.start_date || todayISO(), 'date')}${F('Fim (vazio = contínuo)', 'end', m?.end_date, 'date')}</div>
    ${F('Para quê', 'notes', m?.notes, 'text', 'placeholder="Ex.: infecção urinária"')}
    ${m ? `<label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="active" style="width:auto;margin:0" ${m.active ? 'checked' : ''}> Em uso</label>` : ''}`, {
    mount: (s) => mountTimes(s),
    onSave: async (f, getT) => {
      const row = { cat_id: cat.id, name: f.get('name').trim(), dose: f.get('dose') || null, times: getT(), start_date: f.get('start') || null, end_date: f.get('end') || null, notes: f.get('notes') || null, active: m ? f.get('active') === 'on' : true };
      const { data, error } = m ? await sb.from('medications').update(row).eq('id', m.id).select().single() : await sb.from('medications').insert(row).select().single();
      if (error) throw error;
      const l = S.cat[cat.id].meds, i = l.findIndex((x) => x.id === data.id); if (i >= 0) l[i] = data; else l.unshift(data);
      syncToday(cat.id);
    },
    onDel: m ? async () => { const { error } = await sb.from('medications').delete().eq('id', m.id); if (error) throw error; S.cat[cat.id].meds = S.cat[cat.id].meds.filter((x) => x.id !== m.id); S.cat[cat.id].logs = S.cat[cat.id].logs.filter((l) => l.medication_id !== m.id); syncToday(cat.id); } : null,
  });
}

/* ---------- início ---------- */
sb.auth.onAuthStateChange((event, session) => {
  const was = user?.id; user = session?.user || null;
  if (event === 'PASSWORD_RECOVERY') { recovering = true; return renderNewPassword(); }
  if (user?.id !== was) { if (!user) { S.cats = null; S.cat = {}; } render(); }
});
const fromRecovery = new URLSearchParams(location.search).has('recuperar');
const { data: { session } } = await sb.auth.getSession();
user = session?.user || null;
if (fromRecovery) { history.replaceState(null, '', location.pathname); if (user) recovering = true; }
render();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !user || modalRoot.innerHTML) return;
  try { await loadHome(); const id = location.hash.split('/')[2]; if (id && S.cat[id]) await loadCat(id); render(); } catch {}
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
