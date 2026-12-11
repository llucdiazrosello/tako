// Operación Tako — modo observador (para los del grupo que no juegan).
// Ven las pistas, qué disfraz regala a qué disfraz y quién lo ha descubierto. Nunca nombres reales hasta el final.
import { rpc } from './api.js';
import { DISFRACES, disfraz, JUGADORES, jugador, HOST, PUNTOS_LABEL } from './content.js';
import { playAudio } from './media.js';

const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $modal = document.getElementById('modal');

const CODE_KEY = 'tako.obs.code', TOKEN_KEY = 'tako.obs.token';
const code = () => localStorage.getItem(CODE_KEY);
const token = () => localStorage.getItem(TOKEN_KEY);

const S = { pub: null, st: null, tab: 'pistas', login: null, modal: null, media: {}, busy: false, revealIdx: 0, revealOpen: false,
  pranks: [], pinfo: null, group: [], pk: { kind: 'bulo', disguise: null, sticker: '🤡', text: '' } };

const api = {
  pub: () => rpc('tk_obs_public', { p_code: code() }),
  join: (name, pin) => rpc('tk_obs_join', { p_code: code(), p_name: name, p_pin: pin }),
  state: () => rpc('tk_obs_state', { p_token: token() }),
  media: id => rpc('tk_obs_media', { p_token: token(), p_answer: id }),
  guess: (disguise, name) => rpc('tk_obs_guess', { p_token: token(), p_disguise: disguise, p_name: name }),
  pranks: () => rpc('tk_pranks_public'),
  group: () => rpc('tk_obs_group_list', { p_token: token() }),
  groupSend: body => rpc('tk_obs_group_send', { p_token: token(), p_body: body }),
  prankInfo: () => rpc('tk_obs_prank_info', { p_token: token() }),
  prank: (disguise, kind, content) => rpc('tk_obs_prank', { p_token: token(), p_disguise: disguise, p_kind: kind, p_content: content }),
};

// ───────── Utilidades ─────────
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Madrid';
const fmtWhen = iso => new Date(iso).toLocaleString('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtDay = iso => new Date(iso).toLocaleDateString('es-ES', { timeZone: TZ, day: 'numeric', month: 'numeric' });
let toastTimer;
function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show ' + kind;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 3000);
}
const stickerOf = id => S.pranks.find(p => p.disguise === id && p.kind === 'pegatina')?.content;
function art(id, cls = '') {
  const d = disfraz(id);
  const st = stickerOf(id);
  const sticker = st ? `<i class="sticker">${esc(st)}</i>` : '';
  return d.img
    ? `<div class="art ${cls}" style="--bg:${d.bg}"><img src="${esc(d.img)}" alt="${esc(d.name)}">${sticker}</div>`
    : `<div class="art ${cls}" style="--bg:${d.bg}"><span>${d.e}</span>${sticker}</div>`;
}
function face(name, cls = '') {
  const j = jugador(name);
  return j.img ? `<div class="face ${cls}"><img src="${esc(j.img)}" alt="${esc(name)}"></div>` : `<div class="face ${cls}"><span>${esc(name.slice(0, 2))}</span></div>`;
}
// Muñecos de los observadores (los que aún no tienen, salen con 👀)
const OBS_SLUG = { 'Joan Marc': 'joanmarc', 'David': 'david', 'Trapo': 'trapo', 'Simón': 'simon', 'Graells': 'graells', 'Servat': 'servat', 'Laurenz': 'laurenz', 'Sean': 'sean' };
const OBS_HAS_IMG = new Set(['joanmarc', 'david', 'trapo', 'simon', 'graells', 'servat', 'laurenz', 'sean']);
function obsFace(name, cls = '') {
  const slug = OBS_SLUG[name];
  return OBS_HAS_IMG.has(slug)
    ? `<div class="face ${cls}"><img src="img/obs/${slug}.webp" alt="${esc(name)}"></div>`
    : `<div class="face ${cls}"><span style="font-size:1.8em">👀</span></div>`;
}
const host = (cls = '') => `<div class="host ${cls}"><img src="${esc(HOST.img)}" alt="${esc(HOST.name)}"></div>`;
const says = text => `<div class="says">${host('sm')}<p><b>${esc(HOST.name)}:</b> ${text}</p></div>`;
const linkOf = d => S.st.links.find(l => l.disguise === d);
const gifterOf = d => S.st.links.find(l => l.target === d);

// ───────── Datos ─────────
async function load(quiet = false) {
  try {
    if (token()) [S.st, S.pranks, S.pinfo, S.group] = await Promise.all([api.state(), api.pranks(), api.prankInfo(), api.group()]);
    else S.pub = await api.pub();
  } catch (e) {
    if (e.session) { localStorage.removeItem(TOKEN_KEY); S.st = null; return load(quiet); }
    if (/Código de observador/.test(e.message)) { localStorage.removeItem(CODE_KEY); location.href = location.pathname; return; }
    if (!quiet) toast(e.message, 'err');
  }
  render();
}

// ───────── Render ─────────
function render() {
  $tabs.hidden = !S.st;
  if (!S.st) { $app.innerHTML = loginView(); $tabs.innerHTML = ''; return renderModal(); }
  const tabs = [
    ...(S.st.final ? [{ id: 'final', e: '🎉', l: 'Revelación' }] : []),
    { id: 'pistas', e: '🧱', l: 'Pistas' }, { id: 'mapa', e: '🎁', l: 'Quién a quién' }, { id: 'porra', e: '🎯', l: 'Porra' },
    ...(S.st.final ? [] : [{ id: 'trastadas', e: '😈', l: 'Trastadas' }]),
    { id: 'grupo', e: '💬', l: 'Grupo' },
  ];
  const unread = S.tab === 'grupo' ? 0 : S.group.filter(m => !m.mine && m.id > Number(localStorage.getItem('tako.obs.seen') || 0)).length;
  if (S.tab === 'grupo' && S.group.length) localStorage.setItem('tako.obs.seen', String(S.group.at(-1).id));
  $tabs.innerHTML = tabs.map(t => `<button class="tab ${S.tab === t.id ? 'on' : ''}" data-tab="${t.id}"><span>${t.e}</span>${t.l}${t.id === 'grupo' && unread ? `<i class="badge">${unread}</i>` : ''}</button>`).join('');
  const views = { pistas, mapa, porra, trastadas, grupo, final: finalView };
  setTimeout(() => { const b = document.getElementById('group-thread'); if (b) b.scrollTop = b.scrollHeight; }, 0);
  $app.innerHTML = `<header class="top">${obsFace(S.st.me.name, 'xs')}<div><small>👀 Modo observador</small><b>${esc(S.st.me.name)}</b></div>
    <button class="icon" data-act="refresh" aria-label="Actualizar">↻</button></header>${(views[S.tab] || pistas)()}`;
  renderModal();
}

function loginView() {
  const names = S.pub?.names || [];
  const sel = names.find(n => n.name === S.login);
  return `<section class="hero">${host('lg bob')}<h1>Operación Tako</h1>
    <p class="lead">👀 <b>Modo observador.</b> Sigue la partida desde fuera: todas las pistas, quién regala a quién (sin nombres) y tu porra. Sin tocar nada del juego.</p></section>
    <div class="names">${names.map(n => `<button class="name ${S.login === n.name ? 'on' : ''}" data-act="name" data-name="${esc(n.name)}">${obsFace(n.name, 'sm')}<span>${esc(n.name)}</span>${n.joined ? '<i>🔑</i>' : ''}</button>`).join('')}</div>
    ${sel ? `<form class="card pin" data-form="login">
      <label>${sel.joined ? 'Tu PIN de 4 números' : 'Crea un PIN de 4 números'}<input name="pin" type="password" inputmode="numeric" maxlength="4" required autofocus></label>
      ${sel.joined ? '' : '<label>Repítelo<input name="pin2" type="password" inputmode="numeric" maxlength="4" required></label>'}
      <button class="btn wide" ${S.busy ? 'disabled' : ''}>Entrar como ${esc(sel.name)}</button></form>` : ''}
    <button class="link" data-act="exit">Soy jugador, no observador</button>`;
}

function answerHTML(r, a, withArt = true) {
  const who = withArt ? `<button class="who" data-act="ficha" data-id="${a.disguise}">${art(a.disguise, 'xs')}<span>${esc(disfraz(a.disguise).name)}</span></button>` : '';
  let what;
  if (r.kind === 'voz') what = `<button class="btn sm ghost" data-act="play" data-id="${a.id}">▶ Escuchar</button>`;
  else if (r.kind === 'foto') what = S.media[a.id] ? `<img class="photo" src="${S.media[a.id]}" alt="Foto">` : `<button class="btn sm ghost" data-act="photo" data-id="${a.id}">🖼️ Ver foto</button>`;
  else if (r.kind === 'puntos') {
    let d = {}; try { d = JSON.parse(a.content); } catch {}
    what = `<div class="bars">${r.options.map(o => `<div><span>${o.e}</span><i style="--v:${(d[o.t] || 0) * 10}%"></i><b>${d[o.t] ?? '–'}</b></div>`).join('')}</div>`;
  } else what = `<p class="said">${esc(a.content)}</p>`;
  return `<div class="ans">${who}${what}</div>`;
}

function pistas() {
  const { rounds, players, next_round: next } = S.st;
  const ready = players.filter(p => p.ready).length;
  let html = says(ready < 12
    ? `Bienvenido a la grada, ${esc(S.st.me.name)}. Ya tienen disfraz <b>${ready} de 12</b>. Toca un disfraz para ver su ficha.`
    : `Bienvenido a la grada, ${esc(S.st.me.name)}. Aquí ves todas las pistas. Toca un disfraz para ver su ficha.`);
  html += `<div class="strip">${DISFRACES.map(d => `<button class="mini" data-act="ficha" data-id="${d.id}">${art(d.id, 'sm')}${S.st.porra[d.id] ? '<i>🎯</i>' : ''}</button>`).join('')}</div>`;
  if (!rounds.length) html += `<div class="card center"><p>Todavía no hay pistas. La primera ronda llega el <b>${esc(fmtWhen(next?.opens_at || '2026-12-11T20:00:00Z'))}</b>.</p></div>`;
  html += [...rounds].reverse().map(r => `<div class="card"><p class="eyebrow">Ronda ${r.id} · ${esc(fmtDay(r.opens_at))} · ${r.answers.length}/12</p><h3 class="q">${esc(r.prompt)}</h3>
    ${r.answers.length ? r.answers.map(a => answerHTML(r, a)).join('') : '<p class="muted">Nadie ha contestado todavía.</p>'}</div>`).join('');
  return html;
}

// Cadenas de regalos: A → B → C → … (sin nombres)
function chains() {
  const next = Object.fromEntries(S.st.links.map(l => [l.disguise, l.target]));
  const hasGifter = new Set(S.st.links.map(l => l.target));
  const seen = new Set(), out = [];
  const starts = [...S.st.links.map(l => l.disguise).filter(d => !hasGifter.has(d)), ...S.st.links.map(l => l.disguise)];
  for (const s of starts) {
    if (seen.has(s)) continue;
    const chain = [s]; seen.add(s);
    let cur = next[s], loop = false;
    while (cur) {
      if (cur === s) { loop = true; break; }
      if (seen.has(cur)) { chain.push(cur); break; }
      chain.push(cur); seen.add(cur); cur = next[cur];
    }
    out.push({ chain, loop });
  }
  return out;
}

function mapa() {
  const { links } = S.st;
  if (!links.length) return says('Todavía nadie ha elegido. Cuando entren, aquí verás quién regala a quién.');
  const cs = chains();
  return says(`Así van los regalos: cada flecha es «le regala a». <b>${links.length} de 12</b> ya han elegido.`)
    + cs.map(({ chain, loop }) => `<div class="card"><p class="eyebrow">${loop ? `🔁 Círculo cerrado de ${chain.length}` : '➡️ Cadena abierta'}</p>
      <div class="chain">${chain.map((d, i) => `<button class="link-d" data-act="ficha" data-id="${d}">${art(d, 'sm')}<small>${esc(disfraz(d).name)}</small></button>${i < chain.length - 1 || loop ? '<span class="arr">🎁→</span>' : ''}`).join('')}
      ${loop ? `<button class="link-d" data-act="ficha" data-id="${chain[0]}">${art(chain[0], 'sm')}<small>…y vuelta</small></button>` : ''}</div></div>`).join('');
}

function porra() {
  const opts = JUGADORES.map(j => j.name);
  const used = {};
  Object.values(S.st.porra).forEach(n => (used[n] = (used[n] || 0) + 1));
  return says('¿Quién crees que se esconde detrás de cada disfraz? Solo lo ves tú. El 27 sale el ranking de observadores.')
    + `<div class="card">${DISFRACES.map(d => {
      const v = S.st.porra[d.id] || '';
      return `<div class="line porra">${art(d.id, 'sm')}<span>${esc(d.name)}</span>
        <select data-act="porra" data-id="${d.id}" ${S.st.final ? 'disabled' : ''}>
          <option value="">¿?</option>${opts.map(n => `<option ${v === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
        </select>${v && used[v] > 1 ? '<i title="Repetido">⚠️</i>' : ''}</div>`;
    }).join('')}</div><p class="small muted center">⚠️ = has puesto el mismo nombre en dos disfraces.</p>`;
}

function groupMsgHTML(m) {
  const slug = OBS_SLUG[m.obs];
  const avatar = m.kind === 'player'
    ? `<button class="gav" data-act="ficha" data-id="${m.disguise}" aria-label="Ver ficha">${art(m.disguise, 'chat')}</button>`
    : `<div class="gav grada">${OBS_HAS_IMG.has(slug) ? `<img src="img/obs/${slug}.webp" alt="">` : '<span>👀</span>'}<i>👀</i></div>`;
  return `<div class="grow ${m.mine ? 'me' : ''}">${avatar}<div class="msg gm ${m.mine ? 'me' : ''} ${m.kind === 'obs' ? 'grada' : ''}"><p>${esc(m.body)}</p><small>${esc(fmtDay(m.at))}</small></div></div>`;
}
const groupThreadHTML = () => S.group.length ? S.group.map(groupMsgHTML).join('') : '<p class="muted center small">Nadie ha dicho nada todavía.</p>';
function grupo() {
  return `<div class="card chatbox"><div class="chathead">🌮 Chat del Tako</div>
    <p class="small muted">Aquí escriben los jugadores (con su disfraz) y la grada. Tú sales con tu muñeco y un 👀; los jugadores, con el de su disfraz. Nadie ve nombres. Ni una pista de quién regala a quién, que te conozco.</p>
    <div class="thread" id="group-thread">${groupThreadHTML()}</div>
    <form class="send" data-form="group"><input name="t" maxlength="300" autocomplete="off" placeholder="Escribe al grupo…" required><button class="btn">➤</button></form></div>`;
}

const PK = {
  bulo: { e: '📢', l: 'Bulo', help: 'Un rumor sobre ese disfraz: les llega una notificación a TODOS los jugadores y se queda 24 h en su ficha. Sale como «un observador dice…», sin tu nombre.' },
  pegatina: { e: '🤡', l: 'Pegatina', help: 'Un emoji encima de su disfraz durante 24 h, en todas las pantallas.' },
  susurro: { e: '🔔', l: 'Susurro', help: 'Una notificación anónima directa a su móvil. Solo la ve él.' },
};
function trastadas() {
  const { used_today, left_today = 4, mine } = S.pinfo || { used_today: false, left_today: 4, mine: [] };
  const pk = S.pk;
  let html = says(`Tienes <b>${left_today} de 4</b> trastadas hoy, a repartir como quieras. Nadie sabrá que has sido tú. Tú tampoco sabrás a quién se la haces. 😈`);
  if (used_today) html += `<div class="card center"><p>Ya has hecho tus 4 trastadas de hoy. Mañana más.</p></div>`;
  else html += `<div class="card"><h3>1. ¿Qué trastada?</h3>
    <div class="pk-kinds">${Object.entries(PK).map(([k, v]) => `<button class="${pk.kind === k ? 'on' : ''}" data-act="pk-kind" data-k="${k}"><span>${v.e}</span>${v.l}</button>`).join('')}</div>
    <p class="small muted">${PK[pk.kind].help}</p>
    <h3>2. ¿A qué disfraz?</h3>
    <div class="pk-grid">${DISFRACES.map(d => `<button class="${pk.disguise === d.id ? 'on' : ''}" data-act="pk-dis" data-id="${d.id}" title="${esc(d.name)}">${art(d.id, 'sm')}</button>`).join('')}</div>
    ${pk.disguise ? `<p class="small">Elegido: <b>${esc(disfraz(pk.disguise).name)}</b></p>` : ''}
    <h3>3. ${pk.kind === 'pegatina' ? '¿Qué pegatina?' : '¿Qué le dices?'}</h3>
    ${pk.kind === 'pegatina'
      ? `<div class="pk-stickers">${['💩', '🤡', '🧻', '🐔', '🍼'].map(s => `<button class="${pk.sticker === s ? 'on' : ''}" data-act="pk-st" data-s="${s}">${s}</button>`).join('')}</div>`
      : `<input id="pk-text" maxlength="100" placeholder="${pk.kind === 'bulo' ? 'Dicen que…' : 'Te estoy vigilando…'}" value="${esc(pk.text)}">`}
    <button class="btn wide" data-act="pk-send" ${pk.disguise && !S.busy ? '' : 'disabled'}>😈 Lanzar trastada</button></div>`;
  if (mine.length) html += `<div class="card"><h3>Tus trastadas</h3>${mine.map(p => `<div class="line">${art(p.disguise, 'xs')}<span>${PK[p.kind].e} ${esc(p.content)}</span><small>${esc(fmtDay(p.at))}</small></div>`).join('')}</div>`;
  return html;
}

function fichaHTML(id) {
  const d = disfraz(id);
  const { rounds, porra: mine } = S.st;
  const to = linkOf(id), from = gifterOf(id);
  const items = rounds.map(r => ({ r, a: r.answers.find(a => a.disguise === id) })).filter(x => x.a);
  return `<div class="ficha">${art(id, 'lg')}<h2>${esc(d.name)}</h2><p class="muted">${esc(d.line)}</p>
    <div class="row wrap" style="justify-content:center">
      ${to ? `<span class="tag">🎁 Regala a ${esc(disfraz(to.target).name)}</span>` : '<span class="tag gray">Todavía sin dueño</span>'}
      ${from ? `<span class="tag">🎭 Le regala ${esc(disfraz(from.disguise).name)}</span>` : ''}
      ${mine[id] ? `<span class="tag">🎯 Tu porra: ${esc(mine[id])}</span>` : ''}
    </div>
    ${S.pranks.filter(p => p.disguise === id && p.kind === 'bulo').map(b => `<p class="bulo">📢 Bulo de la grada: «${esc(b.content)}»</p>`).join('')}
    ${S.st.final ? '' : `<button class="btn sm" data-act="pk-for" data-id="${id}">😈 Hacerle una trastada</button>`}
    ${items.length ? items.map(({ r, a }) => `<div class="fitem"><small>Ronda ${r.id} · ${esc(r.title)}</small>${answerHTML(r, a, false)}</div>`).join('') : '<p class="muted">Sin pistas todavía.</p>'}</div>`;
}

function finalView() {
  const all = S.st.reveal_all || [];
  const i = Math.min(S.revealIdx, all.length);
  if (i === all.length) {
    const rank = [...(S.st.ranking || [])].sort((a, b) => b.hits - a.hits);
    return says('Se acabó. Así ha ido la porra de la grada.') + `<div class="card"><h2>🏆 Ranking de observadores</h2>
      ${rank.map((o, k) => `<div class="line"><b>${k + 1}.</b>${obsFace(o.name, 'xs')}<span>${esc(o.name)}</span><small>${o.hits} de 12</small></div>`).join('')}</div>
      <button class="link" data-act="rev-restart">↺ Volver a empezar</button>`;
  }
  const p = all[i];
  const guess = S.st.porra[p.disguise];
  return `<div class="card reveal stage"><p class="eyebrow">${i + 1} de ${all.length}</p>${art(p.disguise, 'lg')}<h2>${esc(disfraz(p.disguise).name)}</h2>
    ${S.revealOpen
      ? `<p>era…</p>${face(p.name, 'xl pop')}<h1 class="pop">${esc(p.name)}</h1>
         <p class="small">Tu porra: ${guess ? `${esc(guess)} ${guess === p.name ? '✅' : '❌'}` : 'sin respuesta'}</p>
         <button class="btn wide" data-act="rev-next">${i + 1 < all.length ? 'Siguiente →' : 'Ver ranking 🏆'}</button>`
      : `<button class="btn big wide" data-act="rev-open">¿Quién era? 🥁</button>`}</div>`;
}

function renderModal() {
  $modal.hidden = !S.modal;
  if (!S.modal) { $modal.innerHTML = ''; return; }
  $modal.innerHTML = `<div class="sheet"><button class="x" data-act="close" aria-label="Cerrar">✕</button>${fichaHTML(S.modal.id)}</div>`;
}

// ───────── Eventos ─────────
document.addEventListener('click', async e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { S.tab = tab.dataset.tab; window.scrollTo(0, 0); return render(); }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'SELECT') return;
  const d = el.dataset;
  switch (d.act) {
    case 'name': S.login = d.name; return render();
    case 'exit': localStorage.removeItem(CODE_KEY); localStorage.removeItem(TOKEN_KEY); location.href = location.pathname; return;
    case 'refresh': await load(); return toast('Actualizado');
    case 'ficha': S.modal = { id: d.id }; return renderModal();
    case 'close': S.modal = null; return renderModal();
    case 'play':
      try { el.textContent = '⏳'; S.media[d.id] ||= await api.media(+d.id); el.textContent = '🔊 Sonando…'; playAudio(S.media[d.id], () => (el.textContent = '▶ Escuchar')); }
      catch (err) { el.textContent = '▶ Escuchar'; toast(err.message, 'err'); }
      return;
    case 'photo':
      try { el.textContent = '⏳'; S.media[d.id] = await api.media(+d.id); render(); } catch (err) { toast(err.message, 'err'); }
      return;
    case 'pk-for': S.pk.disguise = d.id; S.modal = null; S.tab = 'trastadas'; window.scrollTo(0, 0); return render();
    case 'pk-kind': S.pk.kind = d.k; return render();
    case 'pk-dis': S.pk.disguise = d.id; return render();
    case 'pk-st': S.pk.sticker = d.s; return render();
    case 'pk-send': {
      const content = S.pk.kind === 'pegatina' ? S.pk.sticker : (document.getElementById('pk-text')?.value || '').trim();
      S.busy = true; render();
      try { await api.prank(S.pk.disguise, S.pk.kind, content); toast('😈 Trastada lanzada'); S.pk = { kind: 'bulo', disguise: null, sticker: '🤡', text: '' }; await load(true); }
      catch (err) { toast(err.message, 'err'); }
      S.busy = false; return render();
    }
    case 'rev-open': S.revealOpen = true; return render();
    case 'rev-next': S.revealIdx++; S.revealOpen = false; window.scrollTo(0, 0); return render();
    case 'rev-restart': S.revealIdx = 0; S.revealOpen = false; return render();
  }
});
$modal.addEventListener('click', e => { if (e.target === $modal) { S.modal = null; renderModal(); } });

document.addEventListener('input', e => { if (e.target.id === 'pk-text') S.pk.text = e.target.value; });

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.act !== 'porra') return;
  try { await api.guess(el.dataset.id, el.value); S.st.porra[el.dataset.id] = el.value || undefined; if (!el.value) delete S.st.porra[el.dataset.id]; toast('🎯 Porra guardada'); render(); }
  catch (err) { toast(err.message, 'err'); }
});

document.addEventListener('submit', async e => {
  const g = e.target.closest('form[data-form="group"]');
  if (g) {
    e.preventDefault();
    const body = new FormData(g).get('t').trim();
    if (!body) return;
    try { await api.groupSend(body); g.reset(); S.group = await api.group(); const b = document.getElementById('group-thread'); if (b) { b.innerHTML = groupThreadHTML(); b.scrollTop = b.scrollHeight; } }
    catch (err) { toast(err.message, 'err'); }
    return;
  }
  const f = e.target.closest('form[data-form="login"]');
  if (!f) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(f));
  if (!/^\d{4}$/.test(data.pin)) return toast('El PIN son 4 números', 'err');
  if ('pin2' in data && data.pin !== data.pin2) return toast('Los PIN no coinciden', 'err');
  S.busy = true; render();
  try { const r = await api.join(S.login, data.pin); localStorage.setItem(TOKEN_KEY, r.token); await load(); }
  catch (err) { toast(err.message, 'err'); }
  S.busy = false; render();
});

setInterval(() => { if (document.visibilityState === 'visible' && S.st && !S.modal && !['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) load(true); }, 60000);

// Chat grupal: refresco rápido del hilo sin repintar
setInterval(async () => {
  if (document.visibilityState !== 'visible' || !S.st) return;
  try {
    const g = await api.group();
    const changed = g.length !== S.group.length || g.at(-1)?.id !== S.group.at(-1)?.id;
    S.group = g;
    if (!changed) return;
    const b = document.getElementById('group-thread');
    if (b) { b.innerHTML = groupThreadHTML(); b.scrollTop = b.scrollHeight; localStorage.setItem('tako.obs.seen', String(g.at(-1)?.id || 0)); }
    else if (!['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) render();
  } catch {}
}, 8000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.st) load(true); });

// Quitar ?obs=… de la barra de direcciones (ya está guardado)
if (location.search) history.replaceState(null, '', location.pathname);
load();
