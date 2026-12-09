import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// Configuração do projeto Supabase (a chave publishable é pública por design; os dados são protegidos por RLS)
const SUPABASE_URL = 'https://kervlhdyzpdcvasoetie.supabase.co';
const SUPABASE_KEY = 'sb_publishable_zJ95W98-XfOuUvbG4PMtXw_1Cd3BANe';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
let user = null;
const photoCache = new Map();

/* ---------- utilitários ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDate = (s) => (s ? parseISO(s).toLocaleDateString('pt-BR') : '');
const daysUntil = (s) => Math.round((parseISO(s) - parseISO(todayISO())) / 86400000);
const sortTimes = (arr) => [...(arr || [])].sort();
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

function age(birth) {
  if (!birth) return '';
  const b = parseISO(birth), n = new Date();
  let months = (n.getFullYear() - b.getFullYear()) * 12 + (n.getMonth() - b.getMonth());
  if (n.getDate() < b.getDate()) months--;
  if (months < 0) return '';
  const y = Math.floor(months / 12), m = months % 12;
  if (y === 0) return `${m} ${m === 1 ? 'mês' : 'meses'}`;
  return m ? `${y} ${y === 1 ? 'ano' : 'anos'} e ${m} ${m === 1 ? 'mês' : 'meses'}` : `${y} ${y === 1 ? 'ano' : 'anos'}`;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2400);
}

function fail(error) {
  console.error(error);
  toast('Ops, algo deu errado: ' + (error?.message || error));
}

async function photoUrl(path) {
  if (!path) return null;
  const hit = photoCache.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data, error } = await sb.storage.from('fotos').createSignedUrl(path, 3600);
  if (error) return null;
  photoCache.set(path, { url: data.signedUrl, exp: Date.now() + 3500 * 1000 });
  return data.signedUrl;
}

async function avatarHTML(cat, big = false) {
  const url = await photoUrl(cat.photo_path);
  return `<div class="avatar${big ? ' big' : ''}">${url ? `<img src="${esc(url)}" alt="">` : '🐱'}</div>`;
}

// reduz a foto para no máximo 900px antes de subir (economiza espaço do plano grátis)
function compressImage(file, max = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao processar a foto'))), 'image/jpeg', 0.82);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('Não consegui abrir essa imagem'));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- modal ---------- */
function openModal(title, bodyHTML, onMount) {
  modalRoot.innerHTML = `<div class="overlay"><div class="sheet"><h3>${esc(title)}</h3>${bodyHTML}</div></div>`;
  const overlay = modalRoot.firstElementChild;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
  onMount?.(overlay.querySelector('.sheet'));
}
const closeModal = () => (modalRoot.innerHTML = '');

// editor de horários reutilizável (ração e remédio)
function timesEditor(container, initial) {
  let times = sortTimes(initial);
  const list = container.querySelector('.times');
  const input = container.querySelector('input[type=time]');
  const draw = () => {
    list.innerHTML = times.length
      ? times.map((t, i) => `<span>${t} <button type="button" data-i="${i}" aria-label="remover">✕</button></span>`).join('')
      : '<em class="sub">Nenhum horário</em>';
  };
  list.addEventListener('click', (e) => {
    const i = e.target.dataset.i; if (i === undefined) return;
    times.splice(Number(i), 1); draw();
  });
  container.querySelector('.add-time').addEventListener('click', () => {
    if (!input.value) return;
    if (!times.includes(input.value)) times = sortTimes([...times, input.value]);
    input.value = ''; draw();
  });
  draw();
  return () => times;
}
const timesFieldHTML = (label) => `
  <div class="f-times label f" style="margin-bottom:12px">
    <div style="font-size:14px;color:var(--muted);font-weight:600">${label}</div>
    <div class="times"></div>
    <div class="time-add"><label class="f" style="flex:1;margin:0"><input type="time"></label>
      <button type="button" class="small-btn add-time">Adicionar</button></div>
  </div>`;

/* ---------- autenticação ---------- */
function renderLogin(msg = '', ok = false) {
  app.innerHTML = `
    <div class="login">
      <div class="logo">🐾</div>
      <h1>Meus Gatos</h1>
      <div class="sub">Entre com a sua conta</div>
      <form id="login-form">
        <label class="f">E-mail<input type="email" name="email" autocomplete="username" required></label>
        <label class="f">Senha<input type="password" name="password" autocomplete="current-password" required></label>
        ${msg ? `<div class="err"${ok ? ' style="color:var(--ok)"' : ''}>${esc(msg)}</div>` : ''}
        <button class="btn" type="submit">Entrar</button>
        <button class="btn ghost" type="button" id="forgot">Esqueci minha senha</button>
      </form>
    </div>`;
  document.getElementById('forgot').addEventListener('click', async () => {
    const email = document.querySelector('#login-form [name=email]').value.trim();
    if (!email) return renderLogin('Digite seu e-mail acima e toque de novo em "Esqueci minha senha".');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '?recuperar=1' });
    if (error) return renderLogin(error.message);
    renderLogin('Pronto! Se esse e-mail tiver conta, chegou um link para criar uma senha nova. Veja também o spam.', true);
  });
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    e.target.querySelector('button').disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email').trim(), password: f.get('password') });
    if (error) renderLogin(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
  });
}

let recovering = false;
function renderNewPassword(msg = '') {
  app.innerHTML = `
    <div class="login">
      <div class="logo">🔑</div>
      <h1>Nova senha</h1>
      <div class="sub">Crie a senha que você vai usar para entrar</div>
      <form id="pw-form">
        <label class="f">Nova senha<input type="password" name="p1" autocomplete="new-password" minlength="6" required></label>
        <label class="f">Repita a senha<input type="password" name="p2" autocomplete="new-password" minlength="6" required></label>
        ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
        <button class="btn" type="submit">Salvar senha</button>
        ${user ? '<button class="btn ghost" type="button" id="pw-cancel">Cancelar</button>' : ''}
      </form>
    </div>`;
  document.getElementById('pw-cancel')?.addEventListener('click', () => { recovering = false; route(); });
  document.getElementById('pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.get('p1') !== f.get('p2')) return renderNewPassword('As senhas não são iguais.');
    e.target.querySelector('button').disabled = true;
    const { error } = await sb.auth.updateUser({ password: f.get('p1') });
    if (error) return renderNewPassword(error.message);
    recovering = false;
    toast('Senha alterada!');
    location.hash = '#/';
    route();
  });
}

/* ---------- roteamento ---------- */
async function route() {
  if (recovering) return renderNewPassword();
  if (!user) return renderLogin();
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  try {
    if (parts[0] === 'gato' && parts[1]) await renderCat(parts[1], parts[2] || 'hoje');
    else await renderHome();
  } catch (e) { fail(e); }
}
window.addEventListener('hashchange', route);

/* ---------- dados do dia ---------- */
function buildTasks(cat, meds) {
  const tasks = [];
  const meals = sortTimes(cat.meal_times);
  const perMeal = cat.food_grams_per_day && meals.length ? Math.round((cat.food_grams_per_day / meals.length) * 10) / 10 : null;
  if (meals.length) {
    meals.forEach((t) => tasks.push({ kind: 'racao', slot: t, medId: null, title: `Ração das ${t}`,
      detail: [cat.food_name, perMeal ? `${perMeal} g` : ''].filter(Boolean).join(' · ') }));
  } else {
    tasks.push({ kind: 'racao', slot: 'dia', medId: null, title: 'Ração do dia',
      detail: [cat.food_name, cat.food_grams_per_day ? `${cat.food_grams_per_day} g` : ''].filter(Boolean).join(' · ') });
  }
  tasks.push({ kind: 'agua', slot: 'dia', medId: null, title: 'Água fresca', detail: 'Trocar e completar o pote' });
  const today = todayISO();
  meds.filter((m) => m.active && (!m.start_date || m.start_date <= today) && (!m.end_date || m.end_date >= today))
    .forEach((m) => {
      const times = sortTimes(m.times);
      (times.length ? times : ['dia']).forEach((t) => tasks.push({
        kind: 'remedio', slot: t, medId: m.id, title: `${m.name}${t !== 'dia' ? ` às ${t}` : ''}`, detail: m.dose || '' }));
    });
  return tasks;
}
const logKey = (kind, medId, slot) => `${kind}|${medId || ''}|${slot}`;

/* ---------- tela inicial ---------- */
async function renderHome() {
  const today = todayISO();
  const [cats, meds, logs] = await Promise.all([
    sb.from('cats').select('*').order('created_at'),
    sb.from('medications').select('*'),
    sb.from('care_logs').select('cat_id,kind,medication_id,slot').eq('log_date', today),
  ]);
  if (cats.error) throw cats.error;
  const cards = await Promise.all((cats.data || []).map(async (c) => {
    const tasks = buildTasks(c, (meds.data || []).filter((m) => m.cat_id === c.id));
    const done = new Set((logs.data || []).filter((l) => l.cat_id === c.id).map((l) => logKey(l.kind, l.medication_id, l.slot)));
    const n = tasks.filter((t) => done.has(logKey(t.kind, t.medId, t.slot))).length;
    const pct = tasks.length ? Math.round((n / tasks.length) * 100) : 0;
    return `<div class="card cat-card" data-id="${c.id}">
      ${await avatarHTML(c)}
      <div style="flex:1">
        <div class="name">${esc(c.name)}</div>
        <div class="sub">${esc(age(c.birth_date) || 'Idade não informada')}</div>
        <div class="sub" style="margin-top:6px">Hoje: ${n} de ${tasks.length} cuidados</div>
        <div class="progress"><i style="width:${pct}%"></i></div>
      </div></div>`;
  }));
  app.innerHTML = `<div class="wrap">
    <div class="top"><h1>Meus gatos</h1><button class="icon-btn" id="chpw" title="Trocar senha">🔑</button><button class="icon-btn" id="logout" title="Sair">⎋</button></div>
    <div class="grid">${cards.join('')}
      <div class="card cat-card add-card" id="add-cat">＋ Adicionar gato</div>
    </div></div>`;
  app.querySelectorAll('.cat-card[data-id]').forEach((el) => el.addEventListener('click', () => (location.hash = `#/gato/${el.dataset.id}/hoje`)));
  document.getElementById('add-cat').addEventListener('click', () => catForm(null));
  document.getElementById('chpw').addEventListener('click', () => { recovering = true; renderNewPassword(); });
  document.getElementById('logout').addEventListener('click', async () => {
    if (confirm('Sair da conta neste aparelho?')) await sb.auth.signOut();
  });
}

/* ---------- tela do gato ---------- */
async function renderCat(id, tab) {
  const { data: cat, error } = await sb.from('cats').select('*').eq('id', id).single();
  if (error) { location.hash = '#/'; return; }
  const tabs = [['hoje', 'Hoje'], ['saude', 'Saúde'], ['remedios', 'Remédios'], ['perfil', 'Perfil']];
  app.innerHTML = `<div class="wrap">
    <div class="top"><button class="icon-btn" id="back">‹</button><div style="flex:1"></div></div>
    <div class="cat-head">${await avatarHTML(cat, true)}
      <div><h1>${esc(cat.name)}</h1><div class="sub">${esc(age(cat.birth_date) || '')}</div></div></div>
    <nav class="tabs">${tabs.map(([k, l]) => `<a href="#/gato/${id}/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div id="tab"></div></div>`;
  document.getElementById('back').addEventListener('click', () => (location.hash = '#/'));
  const el = document.getElementById('tab');
  if (tab === 'saude') return tabSaude(cat, el);
  if (tab === 'remedios') return tabRemedios(cat, el);
  if (tab === 'perfil') return tabPerfil(cat, el);
  return tabHoje(cat, el);
}

async function tabHoje(cat, el) {
  const today = todayISO();
  const [meds, logs] = await Promise.all([
    sb.from('medications').select('*').eq('cat_id', cat.id),
    sb.from('care_logs').select('*').eq('cat_id', cat.id).eq('log_date', today),
  ]);
  const tasks = buildTasks(cat, meds.data || []);
  const logMap = new Map((logs.data || []).map((l) => [logKey(l.kind, l.medication_id, l.slot), l]));
  const section = (kind, title, emoji) => {
    const list = tasks.filter((t) => t.kind === kind);
    if (!list.length) return '';
    return `<div class="card"><h2>${emoji} ${title}</h2>${list.map((t) => {
      const log = logMap.get(logKey(t.kind, t.medId, t.slot));
      const late = !log && t.slot !== 'dia' && t.slot < nowHM();
      const when = log ? `Feito às ${new Date(log.done_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : late ? 'Atrasado' : '';
      return `<div class="check ${log ? 'done' : ''}" data-kind="${t.kind}" data-slot="${esc(t.slot)}" data-med="${t.medId || ''}" data-log="${log?.id || ''}">
        <div class="box">${log ? '✓' : ''}</div>
        <div class="what"><b>${esc(t.title)}</b><span class="sub">${esc(t.detail)}</span></div>
        <div class="when" style="${late ? 'color:var(--bad);font-weight:700' : ''}">${when}</div></div>`;
    }).join('')}</div>`;
  };
  const dateLabel = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  el.innerHTML = `<div class="sub" style="margin:0 4px 10px;text-transform:capitalize">${dateLabel}</div>
    ${section('racao', 'Ração', '🍽️')}${section('agua', 'Água', '💧')}
    ${section('remedio', 'Remédios', '💊') || '<div class="card"><h2>💊 Remédios</h2><div class="empty">Nenhum remédio em uso hoje.</div></div>'}
    ${!cat.meal_times?.length ? '<div class="sub" style="margin:4px">Dica: cadastre os horários de ração no Perfil para ter um item por refeição.</div>' : ''}`;
  el.querySelectorAll('.check').forEach((row) => row.addEventListener('click', async () => {
    row.style.opacity = .5;
    const { kind, slot, med, log } = row.dataset;
    const res = log
      ? await sb.from('care_logs').delete().eq('id', log)
      : await sb.from('care_logs').insert({ cat_id: cat.id, kind, slot, medication_id: med || null, log_date: today });
    if (res.error && res.error.code !== '23505') fail(res.error);
    tabHoje(cat, el);
  }));
}

function weightChart(points) {
  if (points.length < 2) return '';
  const w = 320, h = 120, p = 14;
  const xs = points.map((pt) => parseISO(pt.measured_on).getTime());
  const ys = points.map((pt) => Number(pt.kg));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (y1 - y0 < 0.4) { y0 -= 0.2; y1 += 0.2; }
  const X = (x) => p + ((x - x0) / (x1 - x0 || 1)) * (w - 2 * p);
  const Y = (y) => h - p - ((y - y0) / (y1 - y0)) * (h - 2 * p);
  const d = points.map((pt, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${points.map((pt, i) => `<circle cx="${X(xs[i])}" cy="${Y(ys[i])}" r="3.5" fill="var(--accent)"/>`).join('')}</svg>`;
}

async function tabSaude(cat, el) {
  const [ws, vs] = await Promise.all([
    sb.from('weights').select('*').eq('cat_id', cat.id).order('measured_on'),
    sb.from('vaccines').select('*').eq('cat_id', cat.id).order('applied_on', { ascending: false }),
  ]);
  const weights = ws.data || [], vaccines = vs.data || [];
  const last = weights[weights.length - 1], prev = weights[weights.length - 2];
  let trend = '';
  if (last && prev) {
    const diff = Math.round((last.kg - prev.kg) * 100) / 100;
    trend = diff === 0 ? 'estável' : `${diff > 0 ? '+' : ''}${diff.toFixed(2).replace('.', ',')} kg desde ${fmtDate(prev.measured_on)}`;
  }
  const vacBadge = (v) => {
    if (!v.next_due) return '<span class="badge mute">sem reforço</span>';
    const d = daysUntil(v.next_due);
    if (d < 0) return `<span class="badge bad">vencida há ${-d} d</span>`;
    if (d <= 30) return `<span class="badge warn">vence em ${d} d</span>`;
    return `<span class="badge ok">em dia</span>`;
  };
  el.innerHTML = `
    <div class="card"><h2>⚖️ Peso<span class="spacer"></span><button class="small-btn" id="add-w">＋ Peso</button></h2>
      ${last ? `<div style="font-size:28px;font-weight:800">${String(last.kg).replace('.', ',')} kg</div>
        <div class="sub">em ${fmtDate(last.measured_on)}${trend ? ' · ' + esc(trend) : ''}</div>` : '<div class="empty">Nenhuma pesagem ainda.</div>'}
      ${weightChart(weights)}
      ${[...weights].reverse().slice(0, 6).map((w) => `<div class="row"><div class="grow">${fmtDate(w.measured_on)}</div>
        <b>${String(w.kg).replace('.', ',')} kg</b><button class="link" data-delw="${w.id}">✕</button></div>`).join('')}
    </div>
    <div class="card"><h2>💉 Vacinas<span class="spacer"></span><button class="small-btn" id="add-v">＋ Vacina</button></h2>
      ${vaccines.length ? vaccines.map((v) => `<div class="row" data-v="${v.id}" style="cursor:pointer">
        <div class="grow"><b>${esc(v.name)}</b><span class="sub">Aplicada ${fmtDate(v.applied_on) || '?'}${v.next_due ? ` · reforço ${fmtDate(v.next_due)}` : ''}</span></div>
        ${vacBadge(v)}</div>`).join('') : '<div class="empty">Nenhuma vacina registrada.</div>'}
    </div>
    <div class="card"><h2>🧪 Exames</h2><div class="empty">Em breve: histórico de exames com comparação dos indicadores.</div></div>`;

  el.querySelector('#add-w').addEventListener('click', () => openModal('Nova pesagem', `
    <form><div class="two"><label class="f">Peso (kg)<input name="kg" inputmode="decimal" placeholder="4,2" required></label>
      <label class="f">Data<input type="date" name="d" value="${todayISO()}" required></label></div>
      <button class="btn">Salvar</button><button type="button" class="btn ghost" data-close>Cancelar</button></form>`, (s) => {
    s.querySelector('[data-close]').onclick = closeModal;
    s.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const kg = parseFloat(String(f.get('kg')).replace(',', '.'));
      if (!(kg > 0 && kg < 30)) return toast('Peso inválido');
      const { error } = await sb.from('weights').insert({ cat_id: cat.id, kg, measured_on: f.get('d') });
      if (error) return fail(error);
      closeModal(); tabSaude(cat, el);
    };
  }));
  el.querySelectorAll('[data-delw]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar esta pesagem?')) return;
    const { error } = await sb.from('weights').delete().eq('id', b.dataset.delw);
    if (error) return fail(error);
    tabSaude(cat, el);
  }));
  el.querySelector('#add-v').addEventListener('click', () => vaccineForm(cat, null, () => tabSaude(cat, el)));
  el.querySelectorAll('[data-v]').forEach((r) => r.addEventListener('click', () =>
    vaccineForm(cat, vaccines.find((v) => v.id === r.dataset.v), () => tabSaude(cat, el))));
}

function vaccineForm(cat, v, done) {
  openModal(v ? 'Editar vacina' : 'Nova vacina', `
    <form>
      <label class="f">Vacina<input name="name" list="vac-list" value="${esc(v?.name)}" placeholder="Ex.: V4, Antirrábica" required>
        <datalist id="vac-list"><option>V3</option><option>V4</option><option>V5</option><option>Antirrábica</option><option>FeLV</option></datalist></label>
      <div class="two"><label class="f">Aplicada em<input type="date" name="applied" value="${esc(v?.applied_on || todayISO())}"></label>
        <label class="f">Próximo reforço<input type="date" name="next" value="${esc(v?.next_due || '')}"></label></div>
      <label class="f">Observações<textarea name="notes">${esc(v?.notes)}</textarea></label>
      <button class="btn">Salvar</button>
      ${v ? '<button type="button" class="btn danger" data-del style="margin-top:8px">Apagar</button>' : ''}
      <button type="button" class="btn ghost" data-close>Cancelar</button>
    </form>`, (s) => {
    s.querySelector('[data-close]').onclick = closeModal;
    s.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm('Apagar esta vacina?')) return;
      const { error } = await sb.from('vaccines').delete().eq('id', v.id);
      if (error) return fail(error);
      closeModal(); done();
    });
    s.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const row = { cat_id: cat.id, name: f.get('name').trim(), applied_on: f.get('applied') || null, next_due: f.get('next') || null, notes: f.get('notes') || null };
      const { error } = v ? await sb.from('vaccines').update(row).eq('id', v.id) : await sb.from('vaccines').insert(row);
      if (error) return fail(error);
      closeModal(); done();
    };
  });
}

async function tabRemedios(cat, el) {
  const { data, error } = await sb.from('medications').select('*').eq('cat_id', cat.id).order('created_at', { ascending: false });
  if (error) throw error;
  const meds = data || [];
  const today = todayISO();
  const status = (m) => {
    if (!m.active) return '<span class="badge mute">pausado</span>';
    if (m.end_date && m.end_date < today) return '<span class="badge mute">terminou</span>';
    return '<span class="badge ok">em uso</span>';
  };
  el.innerHTML = `<div class="card"><h2>💊 Remédios<span class="spacer"></span><button class="small-btn" id="add-m">＋ Remédio</button></h2>
    ${meds.length ? meds.map((m) => `<div class="row" data-m="${m.id}" style="cursor:pointer"><div class="grow">
      <b>${esc(m.name)}</b><span class="sub">${esc([m.dose, sortTimes(m.times).join(', '), m.end_date ? `até ${fmtDate(m.end_date)}` : 'uso contínuo'].filter(Boolean).join(' · '))}</span>
      </div>${status(m)}</div>`).join('') : '<div class="empty">Nenhum remédio cadastrado.</div>'}</div>
    <div class="sub" style="margin:4px">Os horários aparecem como itens para marcar na aba Hoje. Alertas no celular chegam na próxima versão.</div>`;
  el.querySelector('#add-m').addEventListener('click', () => medForm(cat, null, () => tabRemedios(cat, el)));
  el.querySelectorAll('[data-m]').forEach((r) => r.addEventListener('click', () =>
    medForm(cat, meds.find((m) => m.id === r.dataset.m), () => tabRemedios(cat, el))));
}

function medForm(cat, m, done) {
  openModal(m ? 'Editar remédio' : 'Novo remédio', `
    <form>
      <label class="f">Nome<input name="name" value="${esc(m?.name)}" required></label>
      <label class="f">Dose<input name="dose" value="${esc(m?.dose)}" placeholder="Ex.: 1/2 comprimido, 0,5 ml"></label>
      ${timesFieldHTML('Horários')}
      <div class="two"><label class="f">Início<input type="date" name="start" value="${esc(m?.start_date || todayISO())}"></label>
        <label class="f">Fim (vazio = contínuo)<input type="date" name="end" value="${esc(m?.end_date || '')}"></label></div>
      <label class="f">Observações<textarea name="notes">${esc(m?.notes)}</textarea></label>
      ${m ? `<label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="active" style="width:auto;margin:0" ${m.active ? 'checked' : ''}> Em uso</label>` : ''}
      <button class="btn">Salvar</button>
      ${m ? '<button type="button" class="btn danger" data-del style="margin-top:8px">Apagar</button>' : ''}
      <button type="button" class="btn ghost" data-close>Cancelar</button>
    </form>`, (s) => {
    const getTimes = timesEditor(s.querySelector('.f-times'), m?.times);
    s.querySelector('[data-close]').onclick = closeModal;
    s.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm('Apagar este remédio e o histórico de doses dele?')) return;
      const { error } = await sb.from('medications').delete().eq('id', m.id);
      if (error) return fail(error);
      closeModal(); done();
    });
    s.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const row = { cat_id: cat.id, name: f.get('name').trim(), dose: f.get('dose') || null, times: getTimes(),
        start_date: f.get('start') || null, end_date: f.get('end') || null, notes: f.get('notes') || null,
        active: m ? f.get('active') === 'on' : true };
      const { error } = m ? await sb.from('medications').update(row).eq('id', m.id) : await sb.from('medications').insert(row);
      if (error) return fail(error);
      closeModal(); done();
    };
  });
}

async function tabPerfil(cat, el) {
  const sexo = { F: 'Fêmea', M: 'Macho' }[cat.sex] || 'Não informado';
  const castr = cat.neutered === true ? 'Sim' : cat.neutered === false ? 'Não' : 'Não informado';
  el.innerHTML = `<div class="card"><h2>📋 Dados<span class="spacer"></span><button class="small-btn" id="edit">Editar</button></h2>
    <div class="facts">
      <div><span>Nascimento</span>${fmtDate(cat.birth_date) || '-'}</div>
      <div><span>Sexo</span>${sexo}</div>
      <div><span>Raça</span>${esc(cat.breed) || '-'}</div>
      <div><span>Cor</span>${esc(cat.color) || '-'}</div>
      <div><span>Castrado(a)</span>${castr}</div>
      <div><span>Microchip</span>${esc(cat.microchip) || '-'}</div>
    </div></div>
    <div class="card"><h2>🍽️ Alimentação</h2><div class="facts">
      <div><span>Ração</span>${esc(cat.food_name) || '-'}</div>
      <div><span>Quantidade por dia</span>${cat.food_grams_per_day ? cat.food_grams_per_day + ' g' : '-'}</div>
      <div style="grid-column:1/-1"><span>Horários</span>${sortTimes(cat.meal_times).join(', ') || '-'}</div>
    </div></div>
    <div class="card"><h2>🩺 Veterinária</h2><div class="facts">
      <div><span>Nome</span>${esc(cat.vet_name) || '-'}</div>
      <div><span>Telefone</span>${cat.vet_phone ? `<a href="tel:${esc(cat.vet_phone)}">${esc(cat.vet_phone)}</a>` : '-'}</div>
    </div></div>
    ${cat.notes ? `<div class="card"><h2>📝 Observações</h2><div style="white-space:pre-wrap">${esc(cat.notes)}</div></div>` : ''}`;
  el.querySelector('#edit').addEventListener('click', () => catForm(cat));
}

/* ---------- cadastro / edição do gato ---------- */
function catForm(cat) {
  openModal(cat ? `Editar ${cat.name}` : 'Novo gato', `
    <form>
      <label class="f">Foto<input type="file" name="photo" accept="image/*"></label>
      <label class="f">Nome<input name="name" value="${esc(cat?.name)}" required></label>
      <div class="two"><label class="f">Nascimento<input type="date" name="birth" value="${esc(cat?.birth_date || '')}"></label>
        <label class="f">Sexo<select name="sex"><option value="">-</option>
          <option value="F" ${cat?.sex === 'F' ? 'selected' : ''}>Fêmea</option><option value="M" ${cat?.sex === 'M' ? 'selected' : ''}>Macho</option></select></label></div>
      <div class="two"><label class="f">Raça<input name="breed" value="${esc(cat?.breed)}" placeholder="SRD"></label>
        <label class="f">Cor<input name="color" value="${esc(cat?.color)}"></label></div>
      <div class="two"><label class="f">Castrado(a)<select name="neutered"><option value="">-</option>
          <option value="1" ${cat?.neutered === true ? 'selected' : ''}>Sim</option><option value="0" ${cat?.neutered === false ? 'selected' : ''}>Não</option></select></label>
        <label class="f">Microchip<input name="chip" value="${esc(cat?.microchip)}"></label></div>
      <label class="f">Ração (marca/linha)<input name="food" value="${esc(cat?.food_name)}"></label>
      <label class="f">Quantidade por dia (g)<input name="grams" inputmode="decimal" value="${esc(cat?.food_grams_per_day ?? '')}"></label>
      ${timesFieldHTML('Horários da ração')}
      <div class="two"><label class="f">Veterinária<input name="vet" value="${esc(cat?.vet_name)}"></label>
        <label class="f">Telefone<input name="vetphone" type="tel" value="${esc(cat?.vet_phone)}"></label></div>
      <label class="f">Observações<textarea name="notes" placeholder="Alergias, manias, histórico...">${esc(cat?.notes)}</textarea></label>
      <div class="err" hidden></div>
      <button class="btn">Salvar</button>
      ${cat ? '<button type="button" class="btn danger" data-del style="margin-top:8px">Apagar gato</button>' : ''}
      <button type="button" class="btn ghost" data-close>Cancelar</button>
    </form>`, (s) => {
    const getTimes = timesEditor(s.querySelector('.f-times'), cat?.meal_times);
    s.querySelector('[data-close]').onclick = closeModal;
    s.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm(`Apagar ${cat.name} e TODO o histórico? Isso não pode ser desfeito.`)) return;
      const { error } = await sb.from('cats').delete().eq('id', cat.id);
      if (error) return fail(error);
      if (cat.photo_path) await sb.storage.from('fotos').remove([cat.photo_path]);
      closeModal(); location.hash = '#/'; route();
    });
    s.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('.btn'); btn.disabled = true; btn.textContent = 'Salvando…';
      const f = new FormData(e.target);
      const grams = parseFloat(String(f.get('grams')).replace(',', '.'));
      const row = {
        name: f.get('name').trim(), birth_date: f.get('birth') || null, sex: f.get('sex') || null,
        breed: f.get('breed') || null, color: f.get('color') || null,
        neutered: f.get('neutered') === '' ? null : f.get('neutered') === '1', microchip: f.get('chip') || null,
        food_name: f.get('food') || null, food_grams_per_day: grams > 0 ? grams : null, meal_times: getTimes(),
        vet_name: f.get('vet') || null, vet_phone: f.get('vetphone') || null, notes: f.get('notes') || null,
      };
      try {
        let saved;
        if (cat) {
          const r = await sb.from('cats').update(row).eq('id', cat.id).select().single();
          if (r.error) throw r.error; saved = r.data;
        } else {
          const r = await sb.from('cats').insert(row).select().single();
          if (r.error) throw r.error; saved = r.data;
        }
        const file = f.get('photo');
        if (file && file.size) {
          const blob = await compressImage(file);
          const path = `${user.id}/${saved.id}-${Date.now()}.jpg`;
          const up = await sb.storage.from('fotos').upload(path, blob, { contentType: 'image/jpeg' });
          if (up.error) throw up.error;
          if (saved.photo_path) await sb.storage.from('fotos').remove([saved.photo_path]);
          const r = await sb.from('cats').update({ photo_path: path }).eq('id', saved.id);
          if (r.error) throw r.error;
        }
        closeModal();
        if (cat) route(); else location.hash = `#/gato/${saved.id}/hoje`;
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Salvar';
        const box = s.querySelector('.err'); box.hidden = false; box.textContent = err.message || String(err);
      }
    };
  });
}

/* ---------- início ---------- */
sb.auth.onAuthStateChange((event, session) => {
  const was = user?.id;
  user = session?.user || null;
  if (event === 'PASSWORD_RECOVERY') { recovering = true; return renderNewPassword(); }
  if (user?.id !== was) route();
});
const cameFromRecovery = new URLSearchParams(location.search).has('recuperar');
const { data: { session } } = await sb.auth.getSession();
user = session?.user || null;
if (cameFromRecovery) {
  history.replaceState(null, '', location.pathname);
  if (user) recovering = true;
}
route();

// recarrega a aba Hoje quando o app volta pro primeiro plano (ex.: virou o dia)
document.addEventListener('visibilitychange', () => { if (!document.hidden && user && !modalRoot.innerHTML) route(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
