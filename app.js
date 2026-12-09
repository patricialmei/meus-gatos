import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const URL0 = new URLSearchParams(location.search), HASH0 = new URLSearchParams(location.hash.slice(1));
const sb = createClient('https://kervlhdyzpdcvasoetie.supabase.co', 'sb_publishable_zJ95W98-XfOuUvbG4PMtXw_1Cd3BANe', { auth: { flowType: 'implicit' } });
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
  modalRoot.innerHTML = `<div class="ovl"><div class="sheet"><div class="shd"><h3>${esc(title)}</h3><button type="button" class="ib shx" aria-label="Fechar">✕</button></div>${html}</div></div>`;
  const o = modalRoot.firstElementChild;
  o.addEventListener('click', (e) => { if (e.target === o) { closeModal(); if (o.dataset.rr) render(); } });
  o.querySelector('.shx').onclick = () => { closeModal(); if (o.dataset.rr) render(); };
  mount?.(o.querySelector('.sheet'));
}
const closeModal = () => (modalRoot.innerHTML = '');
function viewPhoto(u) { if (!u) return; const d = document.createElement('div'); d.className = 'pv'; d.innerHTML = `<img src="${esc(u)}" alt=""><span>Toque para fechar</span>`; d.onclick = () => d.remove(); document.body.appendChild(d); }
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
const pickSel = (opts) => opts.length ? `<span class="pk">▾</span><select tabindex="-1" aria-label="Escolher da lista"><option value="">Escolha da lista…</option>${opts.map((o) => `<option>${esc(o)}</option>`).join('')}</select>` : '';
const FL = (label, name, opts, val = '', ph = '') => `<label class="f">${label}<div class="pick ${opts.length ? '' : 'np'}"><input name="${name}" value="${esc(val)}" autocomplete="off" placeholder="${esc(ph || (opts.length ? 'Toque em ▾ para escolher ou digite' : ''))}">${pickSel(opts)}</div></label>`;
document.addEventListener('change', (e) => { const sel = e.target.closest?.('.pick select'); if (!sel || !sel.value) return; const inp = sel.parentElement.querySelector('input'); inp.value = sel.value; sel.value = ''; inp.dispatchEvent(new Event('change', { bubbles: true })); });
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
    const b = document.getElementById('forgot'); b.disabled = true; b.textContent = 'Enviando…';
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '?recuperar=1' });
    if (error) return renderLogin(/rate|seconds|security/i.test(error.message) ? 'Espere um minuto antes de pedir outro e-mail.' : error.message);
    renderLogin('Pronto! Enviamos um e-mail. Abra o link do e-mail MAIS RECENTE (os anteriores deixam de valer). Veja também o spam.', true);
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
  if ((cat.extra || {}).meal_mode === 'livre') t.push({ kind: 'racao', slot: 'dia', med: null, title: 'Ração à vontade: completar o pote', det: cat.food_name || '' });
  else if (meals.length) meals.forEach((h) => t.push({ kind: 'racao', slot: h, med: null, title: `Ração das ${h}`, det: [cat.food_name, per ? `${br(per)} g` : ''].filter(Boolean).join(' · ') }));
  else t.push({ kind: 'racao', slot: 'dia', med: null, title: 'Ração do dia', det: [cat.food_name, cat.food_grams_per_day ? `${br(cat.food_grams_per_day)} g` : ''].filter(Boolean).join(' · ') });
  t.push({ kind: 'agua', slot: 'dia', med: null, title: 'Água fresca', det: 'Trocar e completar o pote' });
  t.push({ kind: 'areia', slot: 'dia', med: null, title: 'Limpar a caixa de areia', det: 'Tirar xixi e cocô' });
  meds.filter((m) => m.active && (!m.start_date || m.start_date <= day) && (!m.end_date || m.end_date >= day)).forEach((m) => {
    const ts = sortT(m.times);
    (ts.length ? ts : ['dia']).forEach((h) => t.push({ kind: 'remedio', slot: h, med: m.id, title: `${m.name}${h !== 'dia' ? ` às ${h}` : ''}`, det: m.dose || '' }));
  });
  return t;
}
const lk = (k, m, s) => `${k}|${m || ''}|${s}`;

/* ---------- registros genéricos ---------- */
const SPEC = {
  vacina: { label: 'vacina', title: ['Vacina', ['V3 (tríplice felina)', 'V4 (quádrupla felina)', 'V5 (quíntupla felina)', 'Antirrábica', 'FeLV (leucemia felina)', 'Panleucopenia', 'Rinotraqueíte e calicivirose', 'Clamidiose', 'Bordetella', 'PIF (peritonite infecciosa felina)', 'Dermatofitose (micose)']], date: 'Aplicada em', due: 'Próximo reforço', fields: [['lote', 'Lote'], ['vet', 'Aplicada por']], photo: 'Foto do comprovante' },
  dieta: { label: 'mudança de dieta', title: ['Nova ração / dieta', []], date: 'A partir de', fields: [['motivo', 'Motivo'], ['transicao', 'Como foi a transição', 'textarea']] },
  parasita: { label: 'antiparasitário', title: ['Produto', []], date: 'Aplicado em', due: 'Próxima dose', fields: [['tipo', 'Tipo', 'select', ['Vermífugo', 'Antipulgas', 'Carrapaticida', 'Combo (pulgas + vermes)', 'Coleira']], ['dose', 'Dose']] },
  exame: { label: 'exame', title: ['Tipo de exame', ['Hemograma completo', 'Bioquímico (perfil renal)', 'Bioquímico (perfil hepático)', 'Perfil bioquímico completo', 'Check-up completo', 'SDMA', 'Eletrólitos', 'Glicemia', 'Frutosamina', 'T4 total / T4 livre (tireoide)', 'Urinálise (urina tipo 1)', 'Urocultura', 'Relação proteína/creatinina urinária (UPC)', 'Coproparasitológico (fezes)', 'Teste rápido FIV/FeLV', 'PCR para PIF / coronavírus', 'PCR painel respiratório', 'Toxoplasmose', 'Micoplasma (hemoplasmose)', 'Lipase pancreática (fPLI)', 'Tipagem sanguínea', 'Pressão arterial', 'Raio-X', 'Ultrassom abdominal', 'Ecocardiograma', 'Eletrocardiograma', 'Raio-X odontológico', 'Exame oftalmológico', 'Citologia', 'Biópsia / histopatológico', 'Raspado de pele', 'Cultura fúngica', 'Tricograma', 'Tomografia', 'Ressonância magnética']], date: 'Data', fields: [['lab', 'Laboratório / clínica']], photo: 'Foto do laudo', ind: true },
  consulta: { label: 'consulta', title: ['Motivo', ['Check-up', 'Vacina', 'Retorno', 'Emergência', 'Castração', 'Dente', 'Pele', 'Outro']], date: 'Data', due: 'Retorno', fields: [['vet', 'Veterinária'], ['diag', 'Diagnóstico', 'textarea'], ['presc', 'Prescrição', 'textarea'], ['custo', 'Valor (R$)']] },
  diario: { label: 'sintoma', title: ['O que aconteceu', ['Vômito', 'Bola de pelo', 'Diarreia', 'Cocô diferente', 'Xixi fora da caixa', 'Sangue na urina', 'Não comeu', 'Bebendo muita água', 'Apatia', 'Espirros', 'Coceira', 'Ferimento', 'Mancando']], date: 'Data', fields: [['hora', 'Hora', 'time'], ['int', 'Intensidade', 'select', ['Leve', 'Moderada', 'Forte']]], photo: 'Foto (opcional)' },
  higiene: { label: 'cuidado', title: ['Cuidado', ['Banho', 'Corte de unhas', 'Escovação dos dentes', 'Escovação do pelo', 'Limpeza de ouvido', 'Troca total da areia', 'Limpeza do bebedouro']], date: 'Feito em', due: 'Próxima vez' },
  evento: { label: 'compromisso', title: ['O quê', ['Check-up', 'Consulta', 'Exame', 'Vacina', 'Castração', 'Banho e tosa', 'Retorno']], date: 'Data', fields: [['hora', 'Hora', 'time'], ['local', 'Local']] },
  condicao: { label: 'condição', title: ['Descrição', []], date: 'Desde / data', fields: [['tipo', 'Tipo', 'select', ['Alergia', 'Doença crônica', 'Cirurgia', 'Internação', 'Intolerância alimentar', 'Fratura', 'Outra']], ['trat', 'Tratamento / cuidados', 'textarea']] },
};
const IND_NAMES = ['Hemácias', 'Hematócrito', 'Hemoglobina', 'VCM', 'CHCM', 'Leucócitos', 'Neutrófilos', 'Linfócitos', 'Monócitos', 'Eosinófilos', 'Plaquetas', 'Bilirrubina total', 'GGT', 'Amilase', 'Lipase (fPLI)', 'Frutosamina', 'T4 livre', 'Cloro', 'Magnésio', 'Relação proteína/creatinina (UPC)', 'Pressão sistólica', 'Ureia', 'Creatinina', 'SDMA', 'ALT (TGP)', 'AST (TGO)', 'Fosfatase alcalina', 'Glicose', 'Proteínas totais', 'Albumina', 'Globulinas', 'Fósforo', 'Potássio', 'Sódio', 'Cálcio', 'Colesterol', 'Triglicerídeos', 'T4 total', 'Densidade urinária', 'pH urinário', 'Proteína urinária'];
function recordForm(cat, type, rec = null, preset = {}) {
  const sp = SPEC[type], d = rec?.data || {}, v = { title: preset.title ?? rec?.title ?? '', date: rec?.date ?? preset.date ?? todayISO(), due: rec?.due ?? '' };
  let html = FL(sp.title[0], 'title', sp.title[1], v.title);
  for (const [k, l, t, o] of sp.fields || []) html += t === 'select' ? FS(l, 'd_' + k, o, d[k]) : t === 'textarea' ? FT(l, 'd_' + k, d[k]) : F(l, 'd_' + k, d[k] ?? '', t || 'text');
  html += sp.due ? `<div class="two">${F(sp.date, 'date', v.date, 'date')}${F(sp.due, 'due', v.due, 'date')}</div>` : F(sp.date, 'date', v.date, 'date');
  if (sp.ind) html += `<div style="font-size:13px;color:var(--mut);font-weight:700;margin-bottom:6px">Indicadores (opcional)</div>
    <div id="inds"></div><button type="button" class="sb" id="addind" style="margin-bottom:14px">＋ Indicador</button>`;
  if (sp.photo) html += `<label class="f">${sp.photo}<input type="file" name="photo" accept="image/*"></label>${rec?.photo_path && photoNow(rec.photo_path) ? `<img class="thumb" src="${esc(photoNow(rec.photo_path))}" style="margin:-4px 0 12px">` : ''}`;
  html += FT('Observações', 'notes', rec?.notes);
  const fem = ['vacina', 'consulta', 'condicao', 'dieta'].includes(type);
  formModal(`${rec ? 'Editar' : fem ? 'Nova' : 'Novo'} ${sp.label}`, html, {
    mount: (s) => {
      if (!sp.ind) return null;
      const box = s.querySelector('#inds');
      const add = (i = {}) => {
        const r = document.createElement('div'); r.className = 'irow';
        r.innerHTML = `<div class="ihd"><div class="pick"><input placeholder="Indicador (ex.: Creatinina)" value="${esc(i.nome)}">${pickSel(IND_NAMES)}</div><button type="button" aria-label="Remover indicador">✕</button></div>
          <div class="ig"><label>Valor<input inputmode="decimal" value="${esc(i.valor ?? '')}"></label><label>Unidade<input value="${esc(i.unid)}" placeholder="mg/dL"></label><label>Mínimo<input inputmode="decimal" value="${esc(i.min ?? '')}"></label><label>Máximo<input inputmode="decimal" value="${esc(i.max ?? '')}"></label></div>`;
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
  S.records.forEach((x) => { if (x.type === 'monitor' && x.data) for (const k of ['xixi', 'coco', 'vomito', 'comport']) if (!Array.isArray(x.data[k])) delete x.data[k]; });
  if (st.data) { S.settings = st.data; if (st.data.theme && Object.keys(st.data.theme).length) applyTheme(st.data.theme); }
  let sel = null; try { sel = localStorage.getItem('gatos_sel'); } catch {}
  S.sel = S.cats.find((x) => x.id === sel)?.id || S.cats[0]?.id || null;
  const evPh = S.records.filter((x) => x.type === 'monitor').flatMap((x) => ['xixi', 'coco'].flatMap((k) => (Array.isArray(x.data?.[k]) ? x.data[k] : []).map((e) => e.photo).filter(Boolean)));
  await Promise.all([...S.cats.map((x) => photoUrl(x.photo_path)), ...S.records.filter((x) => x.photo_path).map((x) => photoUrl(x.photo_path)), ...evPh.map(photoUrl)]);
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
const PCT = [[100, 'Comeu tudo'], [75, '75%'], [50, 'Metade'], [25, '25%'], [0, 'Não comeu']];
const EV = {
  xixi: { label: '🚽 Xixi', types: [['Normal', 'ok'], ['Pouquinho', 'warn'], ['Muito volume', 'warn'], ['Fora da caixa', 'warn'], ['Com sangue / rosado', 'bad'], ['Esforço sem sair nada', 'bad']] },
  coco: { label: '💩 Cocô', types: [['Firme (normal)', 'ok'], ['Durinho / ressecado', 'warn'], ['Pastoso', 'warn'], ['Gosmento / com muco', 'warn'], ['Diarreia (líquido)', 'bad'], ['Com sangue', 'bad'], ['Preto / muito escuro', 'bad']] },
  comport: { label: '🧠 Comportamento (humor)', types: [['Tranquilo / normal', 'ok'], ['Carente', 'warn'], ['Isolado / escondido', 'warn'], ['Ansioso', 'warn'], ['Miando muito', 'warn'], ['Irritado / agressivo', 'bad']] },
  vomito: { label: '🤮 Vômito', types: [['Bola de pelo', 'warn'], ['Ração inteira, logo após comer', 'warn'], ['Amarelo / espumoso (bile)', 'warn'], ['Espuma branca', 'warn'], ['Transparente / líquido', 'warn'], ['Verde (capim ou planta)', 'warn'], ['Com vermes', 'bad'], ['Com objeto (fio, plástico)', 'bad'], ['Vermelho / com sangue', 'bad'], ['Marrom escuro (borra de café)', 'bad']] },
};
const evLevel = (k, t) => { const lv = String(t).split(' + ').map((p) => EV[k].types.find((x) => x[0] === p)?.[1] || 'warn'); return lv.includes('bad') ? 'bad' : lv.includes('warn') ? 'warn' : 'ok'; };
const EVK = ['xixi', 'coco', 'vomito', 'comport'];
const XIXI_VOL = ['Normal', 'Pouquinho', 'Muito volume'];
const evConflict = (k, a, b) => {
  if (k === 'coco') return false;
  if (k !== 'xixi') return a !== b;
  if (a === b) return false;
  if (a === 'Esforço sem sair nada' || b === 'Esforço sem sair nada') return true;
  if (XIXI_VOL.includes(a) && XIXI_VOL.includes(b)) return true;
  return [a, b].includes('Normal') && [a, b].includes('Com sangue / rosado');
};
const MON = [
  ['sono', '😴 Sono', ['Normal', 'Dormiu mais', 'Dormiu menos', 'Agitado à noite']],
  ['atividade', '🎾 Atividade / brincou', ['Brincou bastante', 'Brincou um pouco', 'Não brincou', 'Muito parado']],
  ['areia', '🪣 Caixa de areia', ['Limpa', 'Suja']],
];
const BAD = new Set(['Muito parado']);
const monLevel = (v, opts) => (!v ? '' : v === opts[0] ? 'ok' : BAD.has(v) ? 'bad' : 'warn');
const monOf = (catId, day) => S.records.find((r) => r.cat_id === catId && r.type === 'monitor' && r.date === day);
const isFree = (cat) => (cat.extra || {}).meal_mode === 'livre';
const lvMax = (a) => (a.includes('bad') ? 'bad' : a.includes('warn') ? 'warn' : a.length ? 'ok' : '');
const pctLevel = (p) => (p == null ? '' : p >= 90 ? 'ok' : p >= 50 ? 'warn' : 'bad');
const prevDay = (day) => iso(new Date(parse(day).getTime() - 86400000));
const slotsOf = (cat) => (sortT(cat.meal_times).length ? sortT(cat.meal_times) : ['dia']);
function mealsFrom(cat, d, given) {
  if (isFree(cat)) return (d.free || []).map((f) => ({ h: f.h, pct: f.pct ?? null, given: true }));
  return slotsOf(cat).map((h) => ({ h, pct: d.meals?.[h] ?? null, given: given.has(h) || d.meals?.[h] != null }));
}
const givenSet = (cat, day) => new Set(S.logs.filter((l) => l.cat_id === cat.id && l.log_date === day && l.kind === 'racao').map((l) => l.slot));
function foodCalc(cat, ms) {
  const g = ms.filter((m) => m.given), rated = g.filter((m) => m.pct != null);
  if (!rated.length) return { n: g.length, avg: null, grams: null, left: 0 };
  const avg = Math.round(rated.reduce((s, m) => s + m.pct, 0) / rated.length);
  const per = cat.food_grams_per_day && !isFree(cat) ? cat.food_grams_per_day / slotsOf(cat).length : null;
  return { n: g.length, avg, grams: per ? Math.round(rated.reduce((s, m) => s + (per * m.pct) / 100, 0)) : null, left: rated.filter((m) => m.pct < 100).length };
}
const foodDay = (cat, day) => foodCalc(cat, mealsFrom(cat, monOf(cat.id, day)?.data || {}, givenSet(cat, day)));
function appetiteText(cat, t, y) {
  if (t.avg == null) return 'Marque quanto comeu em cada refeição para ver a análise do apetite.';
  let s = `Comeu em média ${t.avg}% do que foi oferecido${t.grams != null ? ` (cerca de ${t.grams} g)` : ''}`;
  s += t.left ? `, deixou comida em ${t.left} ${t.left > 1 ? 'refeições' : 'refeição'}.` : ', sem deixar comida.';
  if (y.avg != null) { const df = t.avg - y.avg; s += df > 10 ? ` Comeu mais que ontem (${y.avg}%).` : df < -10 ? ` Comeu menos que ontem (${y.avg}%).` : ` Parecido com ontem (${y.avg}%).`; }
  return s;
}
function daySummary(cat, day) {
  const d = monOf(cat.id, day)?.data || {}, f = foodDay(cat, day);
  return { f, xixi: d.xixi || [], coco: d.coco || [], vomito: d.vomito || [], comport: d.comport || [], d };
}
function monitorForm(cat, day = todayISO()) {
  const rec = monOf(cat.id, day), d = JSON.parse(JSON.stringify(rec?.data || {}));
  d.meals ||= {}; d.free ||= []; for (const k in EV) if (!Array.isArray(d[k])) d[k] = [];
  const free = isFree(cat), slots = free ? [] : slotsOf(cat), given0 = givenSet(cat, day);
  const given = new Set([...given0, ...Object.keys(d.meals).filter((h) => d.meals[h] != null)]);
  const yest = foodDay(cat, prevDay(day));
  const html = `<div class="msec"><b>🍽️ Alimentação${free ? ' (à vontade)' : ''}</b><div id="mfood"></div><div class="ana" id="mana"></div></div>
    ${EVK.map((k) => { const e = EV[k]; return `<div class="msec"><b>${e.label} <span class="cnt" data-c="${k}"></span></b><div class="evadd" data-ev="${k}"><div class="sub">1. Horário · 2. ${k === 'xixi' || k === 'coco' ? 'Como foi (pode combinar)' : 'Tipo'} · 3. Adicionar</div><input type="time" class="evh" aria-label="Horário">
      <div class="opt sm">${e.types.map(([t, lv]) => `<button type="button" data-t="${esc(t)}" class="lv-${lv}">${esc(t)}</button>`).join('')}</div>${k === 'xixi' || k === 'coco' ? '<label class="sb evph">📷 Foto (opcional)<input type="file" accept="image/*" hidden></label> <span class="phn sub"></span>' : ''}<div class="err" hidden></div><button type="button" class="sb evok">＋ Adicionar</button></div><div class="evl" data-l="${k}"></div></div>`; }).join('')}
    ${MON.map(([k, l, o]) => `<div class="msec"><b>${l}</b><div class="opt sm" data-k="${k}">${o.map((x) => `<button type="button" class="${d[k] === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div></div>`).join('')}
    ${FT('Observações do dia', 'notes', rec?.notes)}`;
  formModal(`Registro ${cat.sex === 'M' ? 'do' : 'da'} ${cat.name} · ${day === todayISO() ? 'hoje' : fd(day)}`, html, {
    mount: (s) => {
      const food = s.querySelector('#mfood');
      const drawFood = () => {
        const row = (key, label, pct, isGiven) => `<div class="mrow" data-key="${esc(key)}"><span class="mh">${esc(label)}</span><div class="opt sm">${free ? '' : `<button type="button" data-p="x" class="${!isGiven ? 'on' : ''}">Não dada</button>`}${PCT.map(([p, l]) => `<button type="button" data-p="${p}" class="${isGiven && pct === p ? 'on' : ''}">${l}</button>`).join('')}${free ? '<button type="button" data-p="del">✕</button>' : ''}</div></div>`;
        food.innerHTML = free
          ? (d.free.map((f, i) => row(i, f.h, f.pct, true)).join('') || '<div class="empty">Nenhuma refeição registrada hoje.</div>') + `<div class="tadd" style="margin-top:6px"><input type="time" id="fh" value="${nowHM()}"><button type="button" class="sb" id="fadd">＋ Refeição</button></div>`
          : slots.map((h) => row(h, h === 'dia' ? 'Ração do dia' : h, d.meals[h] ?? null, given.has(h))).join('');
        s.querySelector('#mana').textContent = appetiteText(cat, foodCalc(cat, mealsFrom(cat, d, given)), yest);
        s.querySelector('#fadd')?.addEventListener('click', () => { const h = s.querySelector('#fh').value || nowHM(); d.free.push({ h, pct: 100 }); d.free.sort((a, b) => a.h.localeCompare(b.h)); drawFood(); });
      };
      food.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-p]'); if (!b) return;
        const key = b.closest('.mrow').dataset.key, p = b.dataset.p;
        if (free) { if (p === 'del') d.free.splice(+key, 1); else d.free[+key].pct = +p; }
        else if (p === 'x') { given.delete(key); delete d.meals[key]; }
        else { given.add(key); d.meals[key] = +p; }
        drawFood();
      });
      const drawEv = (k) => {
        s.querySelector(`[data-c="${k}"]`).textContent = d[k].length ? `(${d[k].length})` : '';
        s.querySelector(`[data-l="${k}"]`).innerHTML = d[k].map((x, i) => `<span class="evc lv-${evLevel(k, x.t)}">${x.photo && photoNow(x.photo) ? `<img class="evth" src="${esc(photoNow(x.photo))}" data-pv="${esc(x.photo)}" alt="">` : ''}${esc(x.h)} · ${esc(x.t)} <button type="button" data-i="${i}">✕</button></span>`).join('');
      };
      EVK.forEach((k) => {
        drawEv(k);
        const box = s.querySelector(`[data-ev="${k}"]`), err = box.querySelector('.err');
        box.querySelector('.opt').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.classList.contains('on')) { b.classList.remove('on'); return; }
          box.querySelectorAll('.opt button.on').forEach((x) => { if (evConflict(k, x.dataset.t, b.dataset.t)) x.classList.remove('on'); });
          b.classList.add('on'); err.hidden = true;
        });
        const fin = box.querySelector('.evph input');
        fin?.addEventListener('change', () => { box.querySelector('.phn').textContent = fin.files[0] ? '1 foto escolhida' : ''; });
        box.querySelector('.evok').addEventListener('click', async () => {
          const h = box.querySelector('.evh').value, sel = [...box.querySelectorAll('.opt button.on')].map((x) => x.dataset.t), btn = box.querySelector('.evok');
          if (!h) { err.textContent = 'Escolha o horário.'; err.hidden = false; return; }
          if (!sel.length) { err.textContent = 'Escolha o tipo.'; err.hidden = false; return; }
          const ev = { h, t: sel.join(' + ') };
          if (fin?.files[0]) { btn.disabled = true; btn.textContent = 'Enviando foto…'; try { ev.photo = await uploadPhoto(fin.files[0], k); await photoUrl(ev.photo); } catch (e2) { err.textContent = e2.message; err.hidden = false; btn.disabled = false; btn.textContent = '＋ Adicionar'; return; } fin.value = ''; box.querySelector('.phn').textContent = ''; btn.disabled = false; btn.textContent = '＋ Adicionar'; }
          d[k].push(ev); d[k].sort((a, b) => a.h.localeCompare(b.h));
          box.querySelector('.evh').value = ''; box.querySelectorAll('.opt button.on').forEach((x) => x.classList.remove('on')); err.hidden = true; drawEv(k);
        });
        s.querySelector(`[data-l="${k}"]`).addEventListener('click', (e) => { if (e.target.dataset.pv) return viewPhoto(photoNow(e.target.dataset.pv)); const i = e.target.dataset.i; if (i === undefined) return; d[k].splice(+i, 1); drawEv(k); });
      });
      s.querySelectorAll('.opt[data-k]').forEach((g) => g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const on = b.classList.contains('on'); g.querySelectorAll('button').forEach((x) => x.classList.remove('on')); if (!on) b.classList.add('on'); d[g.dataset.k] = on ? null : b.textContent; }));
      drawFood();
      return () => d;
    },
    onSave: async (f, getD) => {
      const data = getD();
      for (const k of Object.keys(data.meals)) if (!given.has(k)) delete data.meals[k];
      const row = { cat_id: cat.id, type: 'monitor', date: day, data, notes: f.get('notes') || null };
      const { data: saved, error } = rec ? await sb.from('records').update(row).eq('id', rec.id).select().single() : await sb.from('records').insert(row).select().single();
      if (error) throw error;
      const i = S.records.findIndex((x) => x.id === saved.id); if (i >= 0) S.records[i] = saved; else S.records.unshift(saved);
      const want = free ? (data.free.length ? new Set(['dia']) : new Set()) : given;
      for (const h of want) if (!given0.has(h)) { const r = await sb.from('care_logs').insert({ cat_id: cat.id, kind: 'racao', slot: h, log_date: day }).select().single(); if (!r.error) S.logs.push(r.data); }
      for (const h of given0) if (!want.has(h)) { await sb.from('care_logs').delete().eq('cat_id', cat.id).eq('kind', 'racao').eq('slot', h).eq('log_date', day); S.logs = S.logs.filter((l) => !(l.cat_id === cat.id && l.kind === 'racao' && l.slot === h && l.log_date === day)); }
    },
  });
}

/* ---------- navegação ---------- */
const NAV = [['inicio', '🏠', 'Início'], ['saude', '💚', 'Saúde'], ['cotacao', '🛒', 'Cotação']];
const page = (key, html) => `<div class="wrap">${html}</div><nav class="nav">${NAV.map(([k, i, l]) => `<a href="#/${k}" class="${k === key ? 'on' : ''}"><i>${i}</i>${l}</a>`).join('')}</nav>`;
const petStrip = (route) => `<div class="pets">${S.cats.map((c) => { const u = photoNow(c.photo_path); return `<div class="pet ${c.id === S.sel ? 'on' : ''}" data-act="sel" data-id="${c.id}" data-r="${route}"><div class="av">${u ? `<img src="${esc(u)}" alt="">` : '🐱'}</div><b>${esc(c.name)}</b><span>${esc(age(c.birth_date) || 'gato')}</span></div>`; }).join('')}</div>`;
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
    ({ pets: () => viewConfig('pets'), agenda: viewAgenda, saude: () => viewSaude(p[1] || 'monitor'), perfil: () => viewConfig('tutor'), config: () => viewConfig(p[1]) }[v] || viewInicio)();
  } catch (e) { fail(e); }
}
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

/* ---------- início ---------- */
function bellItems() {
  const out = [], day = todayISO();
  for (const c of S.cats) {
    const done = new Set(S.logs.filter((l) => l.cat_id === c.id && l.log_date === day).map((l) => lk(l.kind, l.medication_id, l.slot)));
    tasksFor(c, medsOf(c.id), day).filter((x) => !done.has(lk(x.kind, x.med, x.slot))).forEach((x) => out.push({ cat: c, task: x, h: x.slot === 'dia' ? '99' : x.slot, late: x.slot !== 'dia' && x.slot < nowHM() }));
    upcoming(c).filter((u) => u.days <= 0).forEach((u) => out.push({ cat: c, ev: u, h: u.hora || '98', late: u.days < 0 }));
    medsOf(c.id).filter(lowStock).forEach((m) => out.push({ cat: c, stock: m, h: '97' }));
  }
  return out.sort((a, b) => a.h.localeCompare(b.h));
}
function openBell() {
  const items = bellItems(), ic = { racao: '🍽️', agua: '💧', areia: '🪣', remedio: '💊' };
  const html = items.length ? items.map((x) => {
    if (x.task) return `<div class="chk" data-bell="1" data-cat="${x.cat.id}" data-kind="${x.task.kind}" data-slot="${esc(x.task.slot)}" data-med="${x.task.med || ''}"><div class="bx"></div><div class="w"><b>${ic[x.task.kind]} ${esc(x.task.title)}</b><span class="sub">${esc(x.cat.name)}${x.task.det ? ' · ' + esc(x.task.det) : ''}</span></div><div class="t" style="${x.late ? 'color:var(--bad);font-weight:800' : ''}">${x.task.slot === 'dia' ? 'hoje' : x.late ? 'atrasado' : x.task.slot}</div></div>`;
    if (x.ev) return `<div class="row"><span style="font-size:22px">📅</span><div class="g"><b>${esc(x.ev.title)}</b><span class="sub">${esc(x.cat.name)} · ${esc(x.ev.kind)}${x.ev.hora ? ' às ' + esc(x.ev.hora) : ''}</span></div>${dueBadge(x.ev.date)}</div>`;
    return `<div class="row"><span style="font-size:22px">📦</span><div class="g"><b>${esc(x.stock.name)} acabando</b><span class="sub">${esc(x.cat.name)} · restam ${br(x.stock.stock)} doses</span></div><span class="bd bad">repor</span></div>`;
  }).join('') : '<div class="empty" style="text-align:center;padding:20px">Tudo feito por hoje 🎉</div>';
  modal('O que falta hoje', `<div class="sub" style="margin:-8px 0 10px">Toque para marcar como feito.</div>${html}<button type="button" class="btn gh" data-close>Fechar</button>`, (s) => {
    s.parentElement.dataset.rr = '1';
    s.querySelector('[data-close]').onclick = () => { closeModal(); render(); };
    s.addEventListener('click', async (e) => { const el = e.target.closest('[data-bell]'); if (!el) return; el.classList.add('done'); el.querySelector('.bx').textContent = '✓'; await ACT.toggle(el); openBell(); });
  });
}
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
  const nome = S.settings.tutor?.nome, nb = bellItems().length;
  const head = `<div class="bar"><div style="flex:1"><div class="sub">Bem-vinda${nome ? ', ' + esc(nome.split(' ')[0]) : ''}</div><h1>Meus gatos</h1></div>
    <button class="ib bell" data-act="bell" aria-label="O que falta hoje">🔔${nb ? `<em>${nb}</em>` : ''}</button><button class="ib" data-go="#/agenda" aria-label="Agenda">📅</button><button class="ib" data-go="#/config" aria-label="Configurações">⚙️</button></div>`;
  if (!S.cats.length) return (app.innerHTML = page('inicio', head + emptyCats()));
  const cat = selCat(), day = todayISO(), t = tasksFor(cat, medsOf(cat.id), day), ws = weightsOf(cat.id), lw = ws[ws.length - 1];
  const logs = new Map(logsOf(cat.id).filter((l) => l.log_date === day).map((l) => [lk(l.kind, l.medication_id, l.slot), l]));
  const n = t.filter((x) => logs.has(lk(x.kind, x.med, x.slot))).length;
  const ds = daySummary(cat, day);
  const pend = t.filter((x) => !logs.has(lk(x.kind, x.med, x.slot)) && x.kind === 'remedio').map((x) => ({ icon: '💊', title: x.title, sub: x.slot === 'dia' ? 'Hoje' : `Hoje, às ${x.slot}`, badge: x.slot !== 'dia' && x.slot < nowHM() ? '<span class="bd bad">atrasado</span>' : '<span class="bd warn">pendente</span>' }));
  const nexts = upcoming(cat).slice(0, 5).map((u) => ({ icon: { vacina: '💉', parasita: '🪲', consulta: '🩺', higiene: '🛁', evento: '📅', med: '💊' }[u.type] || '📅', title: u.title, sub: u.days === 0 ? 'Hoje' : u.days < 0 ? `Atrasado ${-u.days} d` : `Daqui a ${u.days} ${u.days === 1 ? 'dia' : 'dias'}`, badge: u.days <= 3 ? dueBadge(u.date) : '' }));
  const cuid = [...pend, ...nexts];
  const medsToday = t.filter((x) => x.kind === 'remedio');
  const medCard = !medsToday.length ? '' : pend.length ? `<div class="stat" style="border:2px solid var(--bad)"><div class="l">💊 Remédio pendente</div><div class="v" style="color:var(--bad)">${pend.length}</div><div class="sub">${esc(pend[0].title)}</div></div>` : '<div class="stat"><div class="l">💊 Remédios de hoje</div><div class="v" style="color:var(--ok)">✓</div><div class="sub">todos dados</div></div>';
  const chk = (x) => { const g = logs.get(lk(x.kind, x.med, x.slot)), late = !g && x.slot !== 'dia' && x.slot < nowHM();
    return `<div class="chk ${g ? 'done' : ''}" data-act="toggle" data-cat="${cat.id}" data-kind="${x.kind}" data-slot="${esc(x.slot)}" data-med="${x.med || ''}"><div class="bx">${g ? '✓' : ''}</div><div class="w"><b>${esc(x.title)}</b><span class="sub">${esc(x.det)}</span></div><div class="t" style="${late ? 'color:var(--bad);font-weight:800' : ''}">${g ? 'feito ' + new Date(g.done_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : late ? 'atrasado' : ''}</div></div>`; };
  app.innerHTML = page('inicio', `${head}${petStrip('inicio')}
    <div class="bar" style="margin:4px 2px 8px"><h2 style="flex:1;margin:0;font-size:19px">Resumo ${cat.sex === 'M' ? 'do' : 'da'} ${esc(cat.name)}</h2><span class="sub">Hoje</span></div>
    <div class="stats" style="${medCard ? '' : 'grid-template-columns:1fr'}"><div class="stat"><div class="l">⚖️ Peso atual</div><div class="v">${lw ? br(lw.kg) + ' kg' : '-'}</div><div class="sub">${lw ? 'em ' + fd(lw.measured_on) : 'sem registro'}</div></div>${medCard}</div>
    ${section('Hoje', t.map(chk).join(''))}
    <div class="card" data-act="monitor" data-cat="${cat.id}" style="cursor:pointer"><h2>📋 Registro do dia<span class="sp"></span><span class="sb">Abrir</span></h2>
      <div class="three" style="grid-template-columns:repeat(4,1fr);text-align:center"><div><span class="sub">🍽️ Comeu</span><div style="font-size:20px;font-weight:800">${ds.f.avg != null ? ds.f.avg + '%' : '-'}</div></div><div><span class="sub">🚽 Xixi</span><div style="font-size:20px;font-weight:800">${ds.xixi.length}</div></div><div><span class="sub">💩 Cocô</span><div style="font-size:20px;font-weight:800">${ds.coco.length}</div></div><div><span class="sub">🤮 Vômito</span><div style="font-size:20px;font-weight:800;${ds.vomito.length ? 'color:var(--bad)' : ''}">${ds.vomito.length}</div></div></div>
      <div class="sub" style="margin-top:6px">Quanto comeu em cada refeição, xixi, cocô, vômito, sono, atividade e humor.</div></div>
    ${section('Evolução do peso', weightChartBig(ws))}
    ${section('Próximos cuidados', cuid.length ? cuid.map((x) => `<div class="row"><span style="font-size:24px">${x.icon}</span><div class="g"><b>${esc(x.title)}</b><span class="sub">${esc(x.sub)}</span></div>${x.badge}</div>`).join('') : '<div class="empty">Nada pendente. 🎉</div>')}
    <button class="embtn" data-go="#/emergencia"><span>🚨</span><div><b>Emergência</b><small>Dados do gato, veterinária e contatos para mostrar na hora</small></div><i>›</i></button>`);
}

/* ---------- pets ---------- */
function petsGrid() {
  const cards = S.cats.map((c) => { const u = photoNow(c.photo_path), ws = weightsOf(c.id), lw = ws[ws.length - 1];
    return `<div class="cc" data-go="#/pets/${c.id}"><div class="ph">${u ? `<img src="${esc(u)}" alt="">` : '🐱'}</div><div class="in"><div class="nm">${esc(c.name)}</div><div class="sub">${esc([age(c.birth_date), { F: 'fêmea', M: 'macho' }[c.sex], lw ? br(lw.kg) + ' kg' : ''].filter(Boolean).join(' · ') || 'Toque para completar o perfil')}</div></div></div>`; }).join('');
  return `<div class="bar" style="margin:0 0 6px"><div class="sub" style="flex:1">Toque em um gato para ver e editar o perfil dele.</div><button class="sb" data-act="addCat">＋ Adicionar gato</button></div><div class="grid">${cards}<div class="cc addc" data-act="addCat">＋ Adicionar gato</div></div>`;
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
  app.innerHTML = page('', `${heroHTML(cat, '#/config/pets')}
    ${section('📋 Dados', `<div class="facts">${fact('Nome', cat.name)}${fact('Nascimento', fd(cat.birth_date))}${fact('Sexo', { F: 'Fêmea', M: 'Macho' }[cat.sex])}${fact('Raça', cat.breed)}${fact('Pelagem', cat.color)}${fact('Castrado(a)', cat.neutered === true ? 'Sim' + (e.castr ? ' em ' + fd(e.castr) : '') : cat.neutered === false ? 'Não' : '')}${fact('Microchip', cat.microchip)}${fact('Tipo sanguíneo', e.sangue)}${fact('Origem', e.origem)}${fact('Seguro / plano', e.plano)}</div>`, `<button class="sb" data-act="editCat" data-id="${cat.id}">Editar</button>`)}
    ${section('⚖️ Controle de peso', `${lw ? `<div style="font-size:32px;font-weight:800">${br(lw.kg)} kg</div><div class="sub">em ${fd(lw.measured_on)}${trend ? ' · ' + esc(trend) : ''}</div>` : '<div class="empty">Nenhuma pesagem ainda.</div>'}
      ${cat.weight_goal ? `<div class="sub" style="margin-top:4px">Meta: ${br(cat.weight_goal)} kg ${goalTxt ? '· ' + goalTxt : ''}</div>` : ''}
      ${ws.length > 1 ? weightChartBig(ws) : ''}${[...ws].reverse().slice(0, 8).map((w) => `<div class="row"><div class="g">${fd(w.measured_on)}</div><b>${br(w.kg)} kg</b><button class="sb" data-act="delW" data-wid="${w.id}" style="background:none;color:var(--bad)">✕</button></div>`).join('')}`, `<button class="sb" data-act="addW" data-id="${cat.id}">＋ Peso</button>`)}
    ${section('🍽️ Alimentação', `<div class="facts">${fact('Ração', cat.food_name)}${fact('Quantidade por dia', cat.food_grams_per_day ? br(cat.food_grams_per_day) + ' g' : '')}<div style="grid-column:1/-1"><span>Horários</span>${e.meal_mode === 'livre' ? 'À vontade (livre)' : sortT(cat.meal_times).join(', ') || '-'}</div>${fact('Restrições', e.restricoes)}${fact('Suplementos', e.suplementos)}${fact('Petiscos / sachê', e.petisco)}${fact('Água', e.agua)}</div>
      <div style="font-weight:800;margin:14px 0 4px">Mudanças de dieta</div>${dietas.length ? dietas.map((r) => `<div class="row cl" data-act="editRec" data-rid="${r.id}"><div class="g"><b>${esc(r.title || 'Mudança')}</b><span class="sub">${[fd(r.date), r.data?.motivo].filter(Boolean).map(esc).join(' · ')}</span></div></div>`).join('') : '<div class="empty">Nenhuma mudança registrada.</div>'}`,
      `<button class="sb" data-act="editFood" data-id="${cat.id}">Editar</button> <button class="sb" data-act="newRec" data-type="dieta" data-id="${cat.id}">＋ Dieta</button>`)}
    ${section('🩺 Veterinária', `<div class="facts">${fact('Nome', cat.vet_name)}${fact('Clínica', e.vet_clinica)}<div><span>Telefone / WhatsApp</span>${cat.vet_phone ? `<a href="tel:${esc(cat.vet_phone)}">${esc(cat.vet_phone)}</a>` : '-'}</div>${fact('Endereço', e.vet_end)}${fact('Emergência 24h', e.vet24)}</div>`, `<button class="sb" data-act="editVet" data-id="${cat.id}">Editar</button>`)}
    ${cat.notes ? section('📝 Observações', `<div style="white-space:pre-wrap">${esc(cat.notes)}</div>`) : ''}
    <button class="btn dg" data-act="delCat" data-id="${cat.id}">Apagar ${esc(cat.name)}</button>`);
}

/* ---------- agenda (todos os gatos) ---------- */
function viewAgenda() {
  const all = [];
  S.cats.forEach((c) => upcoming(c).forEach((u) => all.push({ ...u, cat: c })));
  all.sort((a, b) => a.date.localeCompare(b.date) || (a.hora || '').localeCompare(b.hora || ''));
  const grp = (x) => (x.days < 0 ? 'Atrasados' : x.days === 0 ? 'Hoje' : x.days === 1 ? 'Amanhã' : x.days <= 7 ? 'Próximos 7 dias' : 'Mais pra frente');
  const groups = {}; all.forEach((x) => (groups[grp(x)] ||= []).push(x));
  const ic = { vacina: '💉', parasita: '🪲', consulta: '🩺', higiene: '🛁', evento: '📅', med: '💊' };
  const off = S.agOff || 0, today = todayISO();
  const week = [...Array(7)].map((_, i) => { const d = iso(new Date(Date.now() + (off * 7 + i) * 86400000)); const n = all.filter((x) => x.date === d).length; return `<div class="wd ${d === today ? 'td' : ''} ${d === S.agDay ? 'on' : ''}" data-act="agDay" data-d="${d}"><span>${parse(d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span><b>${parse(d).getDate()}</b><i class="${n ? 'p' : ''}"></i></div>`; }).join('');
  const row = (u) => `<div class="row cl" data-act="editRec" data-type="${u.type || ''}" data-rid="${u.rid || ''}" data-med="${u.med || ''}" data-id="${u.cat.id}">
      <span style="font-size:22px">${ic[u.type] || '📅'}</span><div class="g"><b>${esc(u.title)}</b><span class="sub">${esc(u.cat.name)} · ${esc(u.kind)} · ${fd(u.date)}${u.hora ? ' às ' + esc(u.hora) : ''}</span></div>${dueBadge(u.date, 'agendado')}</div>`;
  const tl = { vacina: 'Vacina', parasita: 'Antiparasitário', consulta: 'Consulta', higiene: 'Cuidado', evento: 'Compromisso', exame: 'Exame' };
  const past = S.records.filter((r) => tl[r.type] && r.date && r.date < today).map((r) => ({ date: r.date, title: r.title || tl[r.type], kind: tl[r.type], type: r.type, rid: r.id, hora: r.data?.hora, cat: catById(r.cat_id) })).filter((x) => x.cat).sort((a, b) => b.date.localeCompare(a.date));
  const dayItems = S.agDay ? [...past.filter((x) => x.date === S.agDay), ...all.filter((x) => x.date === S.agDay)] : [];
  const months = {}; past.forEach((x) => (months[x.date.slice(0, 7)] ||= []).push(x));
  const histBox = Object.keys(months).length ? section('📚 Histórico', Object.entries(months).map(([m, l], i) => `<details class="hm" ${i === 0 ? 'open' : ''}><summary>${parse(m + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })} <span class="sub">· ${l.length}</span></summary>${l.map(row).join('')}</details>`).join('')) : '';
  const dayBox = S.agDay ? section(`📌 ${parse(S.agDay).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}`, dayItems.length ? dayItems.map(row).join('') : `<div class="empty">Nada marcado nesse dia.</div>`, `<button class="sb" data-act="agDay" data-d="">Ver tudo</button>`) : '';
  app.innerHTML = page('', `<div class="bar"><button class="ib" data-go="#/inicio" aria-label="Voltar">‹</button><h1 style="flex:1">Agenda</h1>${S.cats.length ? '<button class="sb" data-act="newRec" data-type="evento">＋ Compromisso</button>' : ''}</div>
    <div class="wkn"><button class="ib" data-act="agWeek" data-n="-1" aria-label="Semana anterior">‹</button><div class="week">${week}</div><button class="ib" data-act="agWeek" data-n="1" aria-label="Próxima semana">›</button></div>
    <div class="sub" style="margin:-4px 2px 12px;text-align:center">Toque em um dia para ver o que tem marcado. A bolinha indica compromisso.</div>
    ${S.agDay ? dayBox : Object.keys(groups).length ? ['Atrasados', 'Hoje', 'Amanhã', 'Próximos 7 dias', 'Mais pra frente'].filter((g) => groups[g]).map((g) => section(g, groups[g].map(row).join(''))).join('')
      : section('Nada agendado', '<div class="empty">Consultas, reforços de vacina, antiparasitários, retornos e fim de tratamento aparecem aqui sozinhos. Use “＋ Compromisso” para marcar uma consulta ou check-up.</div>')}
    ${S.agDay ? '' : histBox}
    <div class="sub" style="margin:4px">As tarefas do dia (ração, água, areia, remédio) ficam no 🔔 do Início.</div>`);
}

/* ---------- saúde ---------- */
const SUBS = [['monitor', '📋 Monitoramento'], ['alimentacao', '🍽️ Ração e água'], ['remedios', '💊 Remédios'], ['vacinas', '💉 Vacinas'], ['parasitas', '🪲 Antiparasitários'], ['exames', '🧪 Exames'], ['consultas', '🩺 Consultas'], ['diario', '📝 Sintomas'], ['higiene', '🛁 Higiene'], ['timeline', '🕒 Linha do tempo'], ['ficha', '🩹 Ficha médica']];
function viewSaude(sub) {
  if (!S.cats.length) return (app.innerHTML = page('saude', `<div class="bar"><h1>Saúde</h1></div>${emptyCats()}`));
  const cat = selCat();
  const ai = `<div class="card"><h2>🤖 Dúvida sobre ${cat.sex === 'M' ? 'o' : 'a'} ${esc(cat.name)}?</h2><div class="ai">
    <button data-act="askGemini" data-id="${cat.id}">✨ Consultar grátis com o Gemini<small>em breve</small></button>
    <button data-act="askClaude" data-id="${cat.id}">🧡 Perguntar ao Claude<small>leva o histórico junto</small></button></div>
    <div class="sub" style="margin-top:8px">A IA orienta quando procurar a veterinária. Não faz diagnóstico nem receita remédio.</div></div>`;
  if (!SAUDE[sub]) sub = 'monitor';
  const body = SAUDE[sub](cat), ix = SUBS.findIndex(([k]) => k === sub), prev = SUBS[(ix - 1 + SUBS.length) % SUBS.length], next = SUBS[(ix + 1) % SUBS.length];
  app.innerHTML = page('saude', `<div class="bar"><h1>Saúde</h1></div>${petStrip('saude/' + sub)}
    <div class="chipnav"><a class="ib" href="#/saude/${prev[0]}" aria-label="Anterior">‹</a><nav class="chips">${SUBS.map(([k, l]) => `<a href="#/saude/${k}" class="${k === sub ? 'on' : ''}">${l}</a>`).join('')}</nav><a class="ib" href="#/saude/${next[0]}" aria-label="Próximo">›</a></div>
    ${body}
    <div class="pnav"><a href="#/saude/${prev[0]}">‹ ${prev[1]}</a><a href="#/saude/${next[0]}">${next[1]} ›</a></div>${ai}`);
  app.querySelector('.chips a.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
const SAUDE = {
  monitor(cat) {
    const days = [...Array(14)].map((_, i) => iso(new Date(Date.now() - (13 - i) * 86400000)));
    const cell = (lv, txt = '') => `<td><span class="dot ${lv}">${txt}</span></td>`;
    const evRow = (k) => `<tr><td>${EV[k].label}</td>${days.map((d) => { const m = monOf(cat.id, d), a = m?.data?.[k] || []; return m ? cell(k === 'vomito' && !a.length ? 'ok' : lvMax(a.map((x) => evLevel(k, x.t))), a.length || '') : cell(''); }).join('')}</tr>`;
    const rows = `<tr><td>🍽️ Comeu</td>${days.map((d) => cell(pctLevel(foodDay(cat, d).avg))).join('')}</tr>` + EVK.map(evRow).join('') +
      MON.map(([k, l, o]) => `<tr><td>${l.replace(/ \(.*\)/, '')}</td>${days.map((d) => cell(monLevel(monOf(cat.id, d)?.data?.[k], o))).join('')}</tr>`).join('');
    const t = todayISO(), ds = daySummary(cat, t), alerts = [];
    days.slice(-3).forEach((d) => {
      const m = monOf(cat.id, d); if (!m) return;
      EVK.forEach((k) => (m.data?.[k] || []).filter((x) => evLevel(k, x.t) !== 'ok').forEach((x) => alerts.push([evLevel(k, x.t), `${fdShort(d)} ${x.h}: ${EV[k].label.replace(/^\S+\s/, '')} ${x.t.toLowerCase()}`])));
      MON.forEach(([k, l, o]) => { const lv = monLevel(m.data?.[k], o); if (lv === 'bad' || lv === 'warn') alerts.push([lv, `${fdShort(d)}: ${l.replace(/^\S+\s/, '').replace(/ \(.*\)/, '')} ${m.data[k].toLowerCase()}`]); });
      const f = foodDay(cat, d); if (f.avg != null && f.avg < 75) alerts.push([f.avg < 50 ? 'bad' : 'warn', `${fdShort(d)}: comeu só ${f.avg}% do oferecido`]);
    });
    const urgent = alerts.some(([lv]) => lv === 'bad');
    return section('📋 Registro de hoje', `<div class="three" style="grid-template-columns:repeat(4,1fr);text-align:center;margin-bottom:8px"><div><span class="sub">🍽️ Comeu</span><div style="font-size:20px;font-weight:800">${ds.f.avg != null ? ds.f.avg + '%' : '-'}</div></div><div><span class="sub">🚽 Xixi</span><div style="font-size:20px;font-weight:800">${ds.xixi.length}</div></div><div><span class="sub">💩 Cocô</span><div style="font-size:20px;font-weight:800">${ds.coco.length}</div></div><div><span class="sub">🤮 Vômito</span><div style="font-size:20px;font-weight:800">${ds.vomito.length}</div></div></div>
      <div class="ana">🧠 ${esc(appetiteText(cat, ds.f, foodDay(cat, prevDay(t))))}</div>${EVK.flatMap((k) => ds[k].map((x) => ({ k, ...x }))).sort((a, b) => a.h.localeCompare(b.h)).map((x) => `<div class="row">${x.photo && photoNow(x.photo) ? `<img class="thumb" src="${esc(photoNow(x.photo))}" data-act="pview" data-path="${esc(x.photo)}" alt="" style="cursor:pointer">` : `<span class="dot ${evLevel(x.k, x.t)}"></span>`}<div class="g"><b>${esc(x.h)} · ${EV[x.k].label}</b><span class="sub">${esc(x.t)}</span></div></div>`).join('')}`, `<button class="sb" data-act="monitor" data-cat="${cat.id}">${monOf(cat.id, t) ? 'Editar' : 'Preencher'}</button>`) +
      (alerts.length ? section('⚠️ O que mudou nos últimos 3 dias', alerts.map(([lv, a]) => `<div class="row"><span class="dot ${lv}"></span><div class="g">${esc(a)}</div></div>`).join('') + `<div class="sub" style="margin-top:6px">${urgent ? 'Tem item em vermelho: vale falar com a veterinária logo. Sangue, esforço para fazer xixi sem sair nada ou vômito escuro pedem atendimento sem demora.' : 'Se a mudança continuar ou piorar, vale falar com a veterinária.'}</div>`) : '') +
      section('Últimos 14 dias', `<div class="mgrid"><table><tr><th></th>${days.map((d) => `<th>${parse(d).getDate()}</th>`).join('')}</tr>${rows}</table></div><div class="sub" style="margin-top:8px">🟢 normal · 🟡 diferente · 🔴 atenção · números = quantas vezes · cinza = não registrado</div>
        <div style="font-size:13px;color:var(--mut);font-weight:700;margin-top:12px">Editar outro dia</div><div class="opt sm">${days.slice(-7).map((d) => `<button type="button" data-act="monitor" data-cat="${cat.id}" data-day="${d}">${fdShort(d)}</button>`).join('')}</div>`);
  },
  alimentacao(cat) {
    const days = [...Array(14)].map((_, i) => iso(new Date(Date.now() - i * 86400000)));
    const water = (d) => S.logs.some((l) => l.cat_id === cat.id && l.log_date === d && l.kind === 'agua');
    const data = days.map((d) => ({ d, ms: mealsFrom(cat, monOf(cat.id, d)?.data || {}, givenSet(cat, d)), f: foodDay(cat, d), w: water(d) }));
    const chart = [...data].reverse(), W = 340, H = 120, bw = (W - 20) / chart.length;
    const bars = `<svg viewBox="0 0 ${W} ${H + 18}" style="width:100%;height:auto;display:block">${[0, 50, 100].map((v) => `<line x1="18" x2="${W}" y1="${H - (v / 100) * (H - 6)}" y2="${H - (v / 100) * (H - 6)}" stroke="var(--line)"/><text x="14" y="${H - (v / 100) * (H - 6) + 3}" font-size="9" text-anchor="end" fill="var(--mut)">${v}</text>`).join('')}
      ${chart.map((x, i) => { const v = x.f.avg; const hgt = v == null ? 0 : Math.max(2, (v / 100) * (H - 6)); return `<rect x="${20 + i * bw + 2}" y="${H - hgt}" width="${bw - 4}" height="${hgt}" rx="3" fill="${v == null ? 'var(--line)' : v >= 90 ? 'var(--ok)' : v >= 50 ? 'var(--warn)' : 'var(--bad)'}"/><text x="${20 + i * bw + bw / 2}" y="${H + 13}" font-size="9" text-anchor="middle" fill="var(--mut)">${parse(x.d).getDate()}</text>`; }).join('')}</svg>`;
    const t = data[0], y = data[1];
    const week = data.slice(0, 7).filter((x) => x.f.avg != null), wavg = week.length ? Math.round(week.reduce((s, x) => s + x.f.avg, 0) / week.length) : null;
    const grams7 = data.slice(0, 7).filter((x) => x.f.grams != null);
    return section('🧠 Análise do apetite', `<div class="ana">${esc(appetiteText(cat, t.f, y.f))}</div>
      <div class="three" style="margin-top:10px"><div><span class="sub">Média 7 dias</span><div style="font-size:22px;font-weight:800">${wavg != null ? wavg + '%' : '-'}</div></div><div><span class="sub">Comido/dia (7 d)</span><div style="font-size:22px;font-weight:800">${grams7.length ? Math.round(grams7.reduce((s, x) => s + x.f.grams, 0) / grams7.length) + ' g' : '-'}</div></div><div><span class="sub">Água trocada</span><div style="font-size:22px;font-weight:800">${data.slice(0, 7).filter((x) => x.w).length}/7</div></div></div>`, `<button class="sb" data-act="monitor" data-cat="${cat.id}">Registrar</button>`) +
      section('📊 Quanto comeu por dia (%)', bars) +
      section('🗓️ Registro das refeições', data.map((x) => `<div class="row cl" data-act="monitor" data-cat="${cat.id}" data-day="${x.d}"><div class="g"><b>${x.d === todayISO() ? 'Hoje' : cap(parse(x.d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }))}</b>
        <span class="meals">${x.ms.length ? x.ms.map((m) => `<span class="mpill ${m.given ? pctLevel(m.pct) || 'p' : ''}" title="${esc(m.h)}">${m.h === 'dia' ? 'dia' : esc(m.h)} ${!m.given ? '✕' : m.pct != null ? m.pct + '%' : '✓'}</span>`).join('') : '<span class="sub">sem refeições</span>'}${x.w ? '<span class="mpill p">💧 água</span>' : ''}</span></div>
        <b style="font-size:16px">${x.f.avg != null ? x.f.avg + '%' : ''}</b></div>`).join('') + '<div class="sub" style="margin-top:6px">Toque em um dia para editar. ✕ = refeição não dada · ✓ = dada sem marcar quanto comeu.</div>');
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
  timeline(cat) {
    const ic = { vacina: '💉', parasita: '🪲', exame: '🧪', consulta: '🩺', diario: '📝', higiene: '🛁', evento: '📅', condicao: '🩹', dieta: '🍽️', monitor: '📋' };
    const items = [];
    S.records.filter((r) => r.cat_id === cat.id && r.date && r.type !== 'monitor').forEach((r) => items.push({ d: r.date, t: `${ic[r.type] || '•'} ${r.title || SPEC[r.type]?.label || r.type}`, s: SPEC[r.type]?.label || '', rid: r.id }));
    weightsOf(cat.id).forEach((w) => items.push({ d: w.measured_on, t: `⚖️ Pesagem: ${br(w.kg)} kg`, s: 'peso' }));
    medsOf(cat.id).forEach((m) => m.start_date && items.push({ d: m.start_date, t: `💊 Início: ${m.name}`, s: m.dose || 'remédio' }));
    S.records.filter((r) => r.cat_id === cat.id && r.type === 'monitor').forEach((r) => { const bad = [...MON.filter(([k, , o]) => monLevel(r.data?.[k], o) === 'bad').map(([k]) => r.data[k]), ...EVK.flatMap((k) => (r.data?.[k] || []).filter((x) => evLevel(k, x.t) === 'bad').map((x) => `${EV[k].label.replace(/^\S+\s/, '')}: ${x.t.toLowerCase()}`))]; if (bad.length) items.push({ d: r.date, t: `⚠️ ${bad.join(', ')}`, s: 'registro do dia' }); });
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
const QCAT = [['racao', '🍽️', 'Ração', 'Golden'], ['areia', '🪣', 'Areia', 'Pipicat'], ['petisco', '🍬', 'Petisco/sachê', 'Whiskas'], ['outro', '📦', 'Outros', 'Produto']];
function viewCotacao() {
  const cat = S.qCat || 'racao', [, cic, clab, ph] = QCAT.find((x) => x[0] === cat);
  const qd = (q) => q.data || q.created_at?.slice(0, 10) || todayISO(), mon = (d) => d.slice(0, 7), curM = mon(todayISO());
  const mlabel = (m) => parse(m + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const qs = S.quotes.filter((q) => (q.categoria || 'racao') === cat).sort((a, b) => qd(a).localeCompare(qd(b)));
  const groups = {}; qs.forEach((q) => (groups[mon(qd(q))] ||= []).push(q));
  const bestOf = (l) => { const v = l.filter(ppk); return v.length ? v.reduce((a, b) => (ppk(a) <= ppk(b) ? a : b)) : null; };
  const card = (q, best) => `<div class="qc ${best && q.id === best.id ? 'best' : ''} ${q.escolhido ? 'pick' : ''}" data-act="editQ" data-qid="${q.id}">
    <button class="pkb" data-act="qPick" data-qid="${q.id}" aria-label="Marcar como escolhido">${q.escolhido ? '✅' : '◻️'}</button>
    <div class="qm"><b>${esc(q.marca || 'Sem marca')}</b><span class="sub">${esc(q.loja || 'Loja?')} · ${q.peso_kg != null ? br(q.peso_kg) + ' kg' : '? kg'} · ${q.preco != null ? 'R$ ' + br((+q.preco).toFixed(2)) : 'R$ ?'}</span><span class="sub">${fd(qd(q))}</span></div>
    <div class="qp">${ppk(q) ? `<b>R$ ${br(ppk(q).toFixed(2))}</b><span class="sub">por kg</span>` : '<span class="sub">-</span>'}${best && q.id === best.id ? '<i>🏆 mais barato</i>' : ''}</div></div>`;
  const table = (l) => { const best = bestOf(l); return l.length ? [...l].sort((a, b) => (ppk(a) || 1e9) - (ppk(b) || 1e9)).map((q) => card(q, best)).join('') : '<div class="empty">Nenhum preço anotado ainda.</div>'; };
  const cur = groups[curM] || [], best = bestOf(cur), pick = cur.find((q) => q.escolhido);
  const pastM = Object.keys(groups).filter((m) => m !== curM).sort().reverse();
  const hist = pastM.map((m) => { const l = groups[m], b = bestOf(l), pk = l.find((q) => q.escolhido);
    return `<details class="hm"><summary>${mlabel(m)} <span class="sub">· ${l.length} preço${l.length > 1 ? 's' : ''}${pk ? ` · ✅ ${esc(pk.marca || '')}${pk.loja ? ' na ' + esc(pk.loja) : ''}${ppk(pk) ? ' R$ ' + br(ppk(pk).toFixed(2)) + '/kg' : ''}` : b ? ` · 🏆 ${esc(b.marca || '')} R$ ${br(ppk(b).toFixed(2))}/kg` : ''}</span></summary>${table(l)}</details>`; }).join('');
  const byBrand = {}; qs.filter(ppk).forEach((q) => (byBrand[(q.marca || 'Sem marca').trim()] ||= []).push(q));
  const evo = Object.entries(byBrand).filter(([, l]) => l.length > 1).map(([m, l]) => `<div class="hb"><b>${esc(m)}</b>${l.map((q, i) => { const pr = i ? ppk(l[i - 1]) : null, d = pr ? ppk(q) - pr : 0; return `<div class="hl"><span>${fd(qd(q))}</span><span>${esc(q.loja || '-')} · ${br(q.peso_kg)} kg</span><span>R$ ${br(ppk(q).toFixed(2))}/kg ${pr ? (Math.abs(d) < 0.005 ? '<i class="sub">=</i>' : d > 0 ? '<i style="color:var(--bad)">▲</i>' : '<i style="color:var(--ok)">▼</i>') : ''}</span></div>`; }).join('')}</div>`).join('');
  app.innerHTML = page('cotacao', `<div class="bar"><button class="ib" data-go="#/inicio" aria-label="Voltar">‹</button><h1>🛒 Cotação</h1></div>
    <div class="chips" style="margin-bottom:12px">${QCAT.map(([k, i, l]) => `<button class="chip ${k === cat ? 'on' : ''}" data-act="qCat" data-k="${k}">${i} ${l}</button>`).join('')}</div>
    ${best ? `<div class="card" style="border:2px solid var(--ok)"><div class="sub">🏆 ${clab}: mais em conta por quilo neste mês</div><div style="font-size:22px;font-weight:800">${esc(best.marca || '')}${best.loja ? ' na ' + esc(best.loja) : ''}</div><div>R$ ${br(ppk(best).toFixed(2))}/kg · ${br(best.peso_kg)} kg por R$ ${br((+best.preco).toFixed(2))}</div>
      ${pick ? `<div style="margin-top:6px">✅ Escolhido: <b>${esc(pick.marca || '')}${pick.loja ? ' na ' + esc(pick.loja) : ''}</b>${ppk(pick) ? ` · R$ ${br(ppk(pick).toFixed(2))}/kg` : ''}</div>` : ''}</div>` : ''}
    <div class="card" id="qwrap"><h2>${cic} Cotação de ${mlabel(curM)}<span class="sp"></span><button class="sb" data-act="newQ">＋ Preço</button></h2>${table(cur)}
      <div class="sub" style="margin-top:8px">Toque num preço para editar. Toque em ◻️ para marcar o que você comprou.</div>
      ${hist ? `<div style="font-weight:800;margin:16px 0 4px">📚 Cotações anteriores</div><div class="sub" style="margin-bottom:6px">Cada mês fica salvo aqui. Toque para abrir.</div>${hist}` : '<div class="sub" style="margin-top:8px">📚 No mês que vem, esta cotação vai para o histórico e uma tabela nova começa.</div>'}</div>
    ${evo ? section('📈 Evolução do preço por marca', evo + '<div class="sub" style="margin-top:6px">▲ subiu · ▼ baixou em relação à cotação anterior da mesma marca.</div>') : ''}`);
}
function quoteForm(q) {
  const cat = q?.categoria || S.qCat || 'racao', ph = QCAT.find((x) => x[0] === cat)[3], uniq = (k) => [...new Set(S.quotes.map((x) => x[k]).filter(Boolean))].sort();
  formModal(q ? 'Editar preço' : 'Novo preço', `${F('Data', 'data', q?.data || q?.created_at?.slice(0, 10) || todayISO(), 'date')}
    <div class="two">${FL('Loja', 'loja', uniq('loja'), q?.loja || '', 'Cobasi')}${FL('Marca', 'marca', uniq('marca'), q?.marca || '', ph)}</div>
    <div class="two">${F('Peso (kg)', 'peso_kg', q?.peso_kg != null ? br(q.peso_kg) : '', 'text', 'inputmode="decimal" placeholder="10,1"')}${F('Preço (R$)', 'preco', q?.preco != null ? br(q.preco) : '', 'text', 'inputmode="decimal" placeholder="150"')}</div>
    ${cat === 'petisco' ? '<div class="sub" style="margin:-4px 0 10px">Sachê: coloque o peso em kg (85 g = 0,085).</div>' : ''}`, {
    onSave: async (f) => {
      const vals = { data: f.get('data') || todayISO(), loja: f.get('loja').trim() || null, marca: f.get('marca').trim() || null, peso_kg: num(f.get('peso_kg')), preco: num(f.get('preco')) };
      if (!vals.loja && !vals.marca && vals.preco === null) throw new Error('Preencha pelo menos a marca e o preço.');
      const { data, error } = q ? await sb.from('price_quotes').update(vals).eq('id', q.id).select().single() : await sb.from('price_quotes').insert({ ...vals, categoria: cat }).select().single();
      if (error) throw error;
      if (q) S.quotes[S.quotes.findIndex((x) => x.id === q.id)] = data; else S.quotes.push(data);
    },
    onDel: q ? async () => { const { error } = await sb.from('price_quotes').delete().eq('id', q.id); if (error) throw error; S.quotes = S.quotes.filter((x) => x.id !== q.id); } : null,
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
  if (mons.length) L.push(`Registro diário (últimos 7 dias): ${mons.map(([d, m]) => { const f = foodDay(cat, d), x = m.data || {}; return `${fd(d)}: ${[f.avg != null ? `comeu ${f.avg}% do oferecido` : '', ...EVK.map((k) => (x[k] || []).length ? `${EV[k].label.replace(/^\S+\s/, '').toLowerCase()} ${x[k].length}x (${x[k].map((e) => e.t.toLowerCase()).join(', ')})` : ''), ...MON.filter(([k]) => x[k]).map(([k, l]) => `${l.replace(/^\S+\s/, '').replace(/ \(.*\)/, '').toLowerCase()} ${x[k].toLowerCase()}`)].filter(Boolean).join(', ')}${m.notes ? '. Obs: ' + m.notes : ''}`; }).join(' | ')}.`);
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
  bell: () => openBell(),
  agDay: (el) => { S.agDay = el.dataset.d === S.agDay ? '' : el.dataset.d; viewAgenda(); },
  agWeek: (el) => { S.agOff = (S.agOff || 0) + +el.dataset.n; S.agDay = ''; viewAgenda(); },
  qCat: (el) => { S.qCat = el.dataset.k; viewCotacao(); },
  newQ: () => quoteForm(null),
  editQ: (el) => quoteForm(S.quotes.find((x) => x.id === el.dataset.qid)),
  async qPick(el) {
    const q = S.quotes.find((x) => x.id === el.dataset.qid); if (!q) return;
    const m = (x) => (x.data || x.created_at || '').slice(0, 7), on = !q.escolhido;
    const others = S.quotes.filter((x) => x.id !== q.id && x.escolhido && (x.categoria || 'racao') === (q.categoria || 'racao') && m(x) === m(q));
    try {
      if (on && others.length) { const { error } = await sb.from('price_quotes').update({ escolhido: false }).in('id', others.map((x) => x.id)); if (error) throw error; others.forEach((x) => (x.escolhido = false)); }
      const { error } = await sb.from('price_quotes').update({ escolhido: on }).eq('id', q.id); if (error) throw error; q.escolhido = on; viewCotacao();
    } catch (e) { fail(e); }
  },
  pview: (el) => viewPhoto(photoNow(el.dataset.path)),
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
    formModal('Alimentação', `<label class="f">Como você oferece a ração?<select name="mode"><option value="horarios" ${(e.meal_mode || 'horarios') === 'horarios' ? 'selected' : ''}>Em horários fixos</option><option value="livre" ${e.meal_mode === 'livre' ? 'selected' : ''}>À vontade (livre, o pote fica cheio)</option></select></label>${F('Ração (marca / linha)', 'food', cat.food_name)}${F('Quantidade por dia (g)', 'grams', cat.food_grams_per_day ?? '', 'text', 'inputmode="decimal"')}${timesField('Horários da ração (só para horários fixos)', cat.meal_times)}${F('Restrições alimentares', 'restricoes', e.restricoes)}${F('Suplementos prescritos', 'suplementos', e.suplementos)}${F('Petiscos / sachê', 'petisco', e.petisco)}${F('Água (fonte, pote, observações)', 'agua', e.agua)}`, {
      mount: (s) => mountTimes(s),
      onSave: async (f, getT) => { const g = num(f.get('grams')); await saveCat(cat, { food_name: f.get('food') || null, food_grams_per_day: g > 0 ? g : null, meal_times: getT(), extra: { ...e, meal_mode: f.get('mode') || 'horarios', restricoes: f.get('restricoes') || null, suplementos: f.get('suplementos') || null, petisco: f.get('petisco') || null, agua: f.get('agua') || null } }); },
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
    if (S.sel === cat.id) S.sel = S.cats[0]?.id || null; location.hash = '#/config/pets';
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
const CFG = [['aparencia', '🎨 Aparência'], ['conta', '🔐 Conta'], ['tutor', '👤 Tutor'], ['pets', '🐾 Pets']];
function viewConfig(sub) {
  sub = CFG.some(([k]) => k === sub) ? sub : 'aparencia';
  const t = { ...PRESETS.clara, ...S.settings.theme }, tu = S.settings.tutor || {};
  if (sub === 'aparencia' && !document.getElementById('allfonts')) { const l = document.createElement('link'); l.id = 'allfonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + FONTS.map((f) => 'family=' + encodeURIComponent(f) + ':wght@700').join('&') + '&display=swap'; document.head.appendChild(l); }
  const body = {
    aparencia: () => section('🎨 Aparência', `<div class="sub" style="margin-bottom:10px">Escolha um tema pronto ou monte o seu.</div>
      <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<div class="pre ${t.preset === k ? 'on' : ''}" data-act="preset" data-k="${k}" style="background:${p.bg};color:${p.mode === 'escuro' ? '#f3f0ea' : '#1f1d29'};font-family:'${p.font}'">
        <div class="sw"><i style="background:${p.p}"></i><i style="background:${p.a}"></i></div><b>${p.name}</b></div>`).join('')}</div>
      <form id="thf"><div class="three">${F('Cor principal', 'p', t.p, 'color')}${F('Cor de destaque', 'a', t.a, 'color')}${F('Fundo', 'bg', t.bg, 'color')}</div>
      <div class="two"><label class="f">Modo<select name="mode"><option ${t.mode === 'claro' ? 'selected' : ''}>claro</option><option ${t.mode === 'escuro' ? 'selected' : ''}>escuro</option></select></label>
      <label class="f">Fonte<select name="font">${FONTS.map((x) => `<option ${x === t.font ? 'selected' : ''} style="font-family:'${x}'">${x}</option>`).join('')}</select></label></div>
      <button class="btn">Salvar aparência</button></form>`),
    conta: () => section('🔐 Conta', `<div class="sub" style="margin-bottom:10px">Entrou como ${esc(user.email)}</div><button class="btn gh" data-act="chpw" style="border:1.5px solid var(--line)">Trocar senha</button><button class="btn dg" data-act="logout">Sair da conta</button>`),
    tutor: () => section('👤 Tutor(a)', `<form id="tuf">${F('Nome', 'nome', tu.nome)}<div class="two">${F('Telefone', 'tel', tu.tel, 'tel')}${F('E-mail', 'email', tu.email || user.email, 'email')}</div>${F('Endereço', 'end', tu.end)}
      <div style="font-weight:800;margin:6px 0 10px">🚨 Contato de emergência</div><div class="two">${F('Nome', 'emNome', tu.emNome)}${F('Telefone', 'emTel', tu.emTel, 'tel')}</div>${FL('Parentesco / relação', 'emRel', ['Mãe', 'Pai', 'Irmã', 'Irmão', 'Amiga', 'Amigo', 'Vizinho(a)'], tu.emRel)}
      <button class="btn">Salvar</button></form><div class="sub" style="margin-top:8px">Esses dados aparecem no modo emergência de cada gato.</div>`),
    pets: () => petsGrid(),
  }[sub]();
  app.innerHTML = page('', `<div class="bar"><button class="ib" data-go="#/inicio" aria-label="Voltar">‹</button><h1>⚙️ Configurações</h1></div>
    <nav class="chips">${CFG.map(([k, l]) => `<a href="#/config/${k}" class="${k === sub ? 'on' : ''}">${l}</a>`).join('')}</nav>${body}`);
  const thf = document.getElementById('thf');
  if (thf) {
    thf.oninput = () => { const f = new FormData(thf); applyTheme({ p: f.get('p'), a: f.get('a'), bg: f.get('bg'), mode: f.get('mode'), font: f.get('font') }); };
    thf.onsubmit = async (e) => { e.preventDefault(); const f = new FormData(thf); await saveSettings({ theme: { p: f.get('p'), a: f.get('a'), bg: f.get('bg'), mode: f.get('mode'), font: f.get('font'), preset: null } }); toast('Aparência salva'); viewConfig('aparencia'); };
  }
  const tuf = document.getElementById('tuf');
  if (tuf) tuf.onsubmit = async (e) => { e.preventDefault(); await saveSettings({ tutor: Object.fromEntries(new FormData(e.target)) }); toast('Dados salvos'); };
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
const fromRecovery = URL0.has('recuperar') || HASH0.get('type') === 'recovery';
const linkErr = URL0.get('error_code') || HASH0.get('error_code') || URL0.get('error_description') || HASH0.get('error_description');
const { data: { session } } = await sb.auth.getSession();
user = session?.user || null;
if (fromRecovery || linkErr) { history.replaceState(null, '', location.pathname); if (user && !linkErr) recovering = true; }
if (linkErr && !user) renderLogin(/expired|invalid|access_denied/i.test(linkErr) ? 'Esse link já venceu ou já foi usado. Peça outro em "Esqueci minha senha" e abra o link do e-mail mais recente.' : 'O link não funcionou: ' + linkErr); else render();
document.addEventListener('visibilitychange', async () => { if (document.hidden || !user || modalRoot.innerHTML || !S.cats) return; try { await loadAll(); render(); } catch {} });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
