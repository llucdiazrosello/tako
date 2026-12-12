// Operación Tako — app principal
import { api, getToken, setToken } from './api.js';
import { APP_NAME, DISFRACES, disfraz, JUGADORES, jugador, TUTORIAL, PUNTOS_LABEL, CARTA_CAMPOS, ESPERA, HOST, HOST_SAYS, obsImg } from './content.js';
import { startRecording, stopRecording, isRecording, disguiseVoice, playAudio, stopAudio, compressPhoto,
         subscribePush, isIOS, isStandalone, pushSupported } from './media.js';

const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $modal = document.getElementById('modal');

const S = {
  pub: null, st: null,
  view: 'welcome',          // welcome | login | pickOwn | pickTarget | main
  tab: 'hoy',               // hoy | muro | chat | detective | yo | final
  login: { name: null, pin: '', pin2: '' },
  pick: { own: null, target: null },
  rec: { round: null, secs: 0, url: null, busy: false },
  photo: { round: null, url: null },
  draft: {},                // borradores de puntos/texto por ronda
  media: {},                // audios/fotos descargados por id de respuesta
  chatSide: 'group',        // group (chat grupal) | out (a quien regalo) | in (quien me regala)
  group: [],
  revealIdx: 0, revealOpen: false,
  modal: null,              // { kind, ... }
  busy: false,
};

// ───────── Utilidades ─────────
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Madrid';
const fmtWhen = iso => new Date(iso).toLocaleString('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtDay = iso => new Date(iso).toLocaleDateString('es-ES', { timeZone: TZ, day: 'numeric', month: 'numeric' });
const fmtTime = iso => new Date(iso).toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
function fmtLeft(iso) {
  let s = Math.max(0, Math.round((new Date(iso) - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}
const del = id => { const n = disfraz(id).name; return n.startsWith('El ') ? 'del ' + n.slice(3) : 'de ' + n; };
const after = iso => iso && Date.now() >= new Date(iso).getTime();

let toastTimer;
function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show ' + kind;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 3200);
}

// Trastadas de la grada activas
const stickerOf = id => (S.pranks || []).find(p => p.disguise === id && p.kind === 'pegatina')?.content;
const bulosOf = id => (S.pranks || []).filter(p => p.disguise === id && p.kind === 'bulo');

function art(id, cls = '') {
  const d = disfraz(id);
  const st = stickerOf(id);
  const sticker = st ? `<i class="sticker">${esc(st)}</i>` : '';
  return d.img
    ? `<div class="art ${cls}" style="--bg:${d.bg}"><img src="${esc(d.img)}" alt="${esc(d.name)}">${sticker}</div>`
    : `<div class="art ${cls}" style="--bg:${d.bg}" aria-label="${esc(d.name)}"><span>${d.e}</span>${sticker}</div>`;
}
function bulosCard() {
  const list = (S.pranks || []).filter(p => p.kind === 'bulo');
  if (!list.length) return '';
  return `<div class="card bulos"><h3>📢 Bulos de la grada</h3><p class="small muted">Los escriben los observadores (los que no juegan), no los disfraces. Pueden ser verdad… o no.</p>
    ${list.map(b => `<div class="line" data-act="ficha" data-id="${b.disguise}">${art(b.disguise, 'xs')}<span><small class="muted">Un observador sobre ${esc(disfraz(b.disguise).name)}:</small><br>«${esc(b.content)}»</span></div>`).join('')}</div>`;
}
function host(cls = '') {
  return HOST.img
    ? `<div class="host ${cls}"><img src="${esc(HOST.img)}" alt="${esc(HOST.name)}"></div>`
    : `<div class="host ${cls}"><span>🌮</span></div>`;
}
// Bocadillo del Tako de Oro
function hostSays(text) {
  return `<div class="says">${host('sm')}<p><b>${esc(HOST.name)}:</b> ${text}</p></div>`;
}
const pickLine = list => list[Math.floor(Date.now() / 36e5) % list.length]; // cambia cada hora

function face(name, cls = '') {
  const j = jugador(name);
  return j.img
    ? `<div class="face ${cls}"><img src="${esc(j.img)}" alt="${esc(name)}" loading="lazy"></div>`
    : `<div class="face ${cls}"><span>${esc((name || '?').slice(0, 2).toUpperCase())}</span></div>`;
}
// Muñeco de cuerpo entero (revelaciones)
function figure(name, cls = '') {
  const j = jugador(name);
  return j.img ? `<div class="figure ${cls}"><img src="${esc(j.img)}" alt="${esc(name)}"></div>` : face(name, 'lg ' + cls);
}

// ───────── Carga de datos ─────────
async function load({ quiet = false } = {}) {
  try {
    const [pub, st, pranks] = await Promise.all([api.pub(), getToken() ? api.state() : Promise.resolve(null), api.pranks().catch(() => [])]);
    S.pub = pub; S.st = st; S.pranks = pranks || [];
    if (st) S.group = await api.group().catch(() => S.group);
    if (st && !st.me.disguise) S.pickInfo = await api.pickInfo();
    if (st) {
      if (!st.me.disguise) { if (!['pickOwn', 'pickTarget'].includes(S.view)) S.view = 'pickOwn'; }
      else if (['welcome', 'login', 'pickOwn', 'pickTarget'].includes(S.view)) S.view = 'main';
      if (st.final && S.view === 'main' && !S._finalShown) { S.tab = 'final'; S._finalShown = true; }
    }
  } catch (e) {
    if (e.session) { setToken(null); S.st = null; S.view = 'login'; }
    if (!quiet) toast(e.message, 'err');
  }
  render();
}

// No repintar mientras alguien escribe
const typing = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) && document.activeElement.type !== 'range';

// ───────── Render ─────────
function render() {
  const views = { welcome, login, pickOwn, pickTarget, main };
  if (S._lastView !== S.view) { window.scrollTo(0, 0); S._lastView = S.view; }
  $app.innerHTML = (views[S.view] || welcome)();
  $tabs.hidden = S.view !== 'main';
  if (S.view === 'main') $tabs.innerHTML = tabsHTML();
  renderModal();
  if (S.view === 'main' && S.tab === 'chat') {
    const box = document.querySelector('.thread');
    if (box) box.scrollTop = box.scrollHeight;
    markChatSeen();
  }
}

function welcome() {
  return `<section class="hero">
    <div class="papel"></div>
    ${host('xl bob')}
    <h1>${APP_NAME}</h1>
    <p class="lead">Soy <b>el Tako de Oro</b> y este año el amigo invisible lo organizo yo. Doce disfraces, doce espías y una comida el <b>27 de diciembre</b>.</p>
    <button class="btn big" data-act="go-login">Entrar</button>
    <button class="btn ghost" data-act="tutorial">¿Cómo se juega?</button>
    ${installHint()}
    ${S.obsForm
      ? `<form class="card pin" data-form="obs"><label>Código de la grada<input name="code" maxlength="10" autocomplete="off" required style="letter-spacing:4px;text-transform:uppercase"></label>
         <button class="btn wide">Entrar a la grada</button></form>`
      : '<button class="link" data-act="obs-form">👀 Soy de la grada (no juego, solo miro)</button>'}
  </section>`;
}

function installHint() {
  if (isStandalone) return '';
  return `<p class="hint small">${isIOS
    ? '📲 Ábrelo en <b>Safari</b> → botón <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>. Así te llegarán los avisos.'
    : '📲 Instálala: menú <b>⋮</b> de Chrome → <b>Instalar aplicación</b> (o «Añadir a pantalla de inicio»).'}</p>`;
}

function login() {
  const names = S.pub?.names || JUGADORES.map(j => ({ name: j.name, joined: false }));
  const sel = names.find(n => n.name === S.login.name);
  return `<section class="screen">
    <h2>¿Quién eres?</h2>
    <p class="muted">Elige tu nombre. Si ya habías entrado, te pedirá tu PIN.</p>
    <div class="names">${names.map(n => `<button class="name ${S.login.name === n.name ? 'on' : ''}" data-act="login-name" data-name="${esc(n.name)}">
      ${face(n.name, 'sm')}<span>${esc(n.name)}</span>${n.joined ? '<i title="Ya ha entrado">🔑</i>' : ''}</button>`).join('')}</div>
    ${sel ? `<form class="card pin" data-form="login">
      ${sel.joined
        ? `<label>Tu PIN de 4 números<input name="pin" type="password" inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="current-password" required autofocus></label>`
        : `<label>Crea un PIN de 4 números<input name="pin" type="password" inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="new-password" required autofocus></label>
           <label>Repítelo<input name="pin2" type="password" inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="new-password" required></label>
           <p class="small muted">Apúntatelo: lo necesitarás para entrar desde otro móvil. Así nadie entra haciéndose pasar por ti.</p>`}
      <button class="btn wide" ${S.busy ? 'disabled' : ''}>${sel.joined ? 'Entrar' : `Soy ${esc(sel.name)}, entrar`}</button>
    </form>` : ''}
    <button class="link" data-act="go-welcome">← Volver</button>
  </section>`;
}

function blockedTargets(own) {
  const takenD = new Set(S.pickInfo?.taken_disguises || []);
  const takenT = new Set(S.pickInfo?.taken_targets || []);
  const all = DISFRACES.map(d => d.id);
  const U = all.filter(id => !takenD.has(id) && id !== own);
  return id => {
    const R = all.filter(x => !takenT.has(x) && x !== id);
    return U.length === 1 && R.length === 1 && U[0] === R[0];
  };
}

function pickOwn() {
  const taken = new Set(S.pickInfo?.taken_disguises || []);
  return `<section class="screen">
    <p class="step">Paso 1 de 2</p>
    <h2>Elige tu disfraz</h2>
    <p class="muted">Serás este personaje todo el juego. Nadie sabrá que eres tú… si no te delatas.</p>
    <div class="grid">${DISFRACES.map(d => {
      const off = taken.has(d.id);
      return `<button class="dcard ${S.pick.own === d.id ? 'on' : ''}" data-act="pick-own" data-id="${d.id}" ${off ? 'disabled' : ''}>
        ${art(d.id)}<b>${esc(d.name)}</b><small>${off ? '🔒 Pillado' : esc(d.line)}</small></button>`;
    }).join('')}</div>
    <div class="sticky"><button class="btn wide" data-act="to-target" ${S.pick.own ? '' : 'disabled'}>${S.pick.own ? `Ser ${esc(disfraz(S.pick.own).name)} →` : 'Elige uno'}</button></div>
  </section>`;
}

function pickTarget() {
  const taken = new Set(S.pickInfo?.taken_targets || []);
  const blocked = blockedTargets(S.pick.own);
  return `<section class="screen">
    <p class="step">Paso 2 de 2</p>
    <h2>¿A quién regalas?</h2>
    <p class="muted">Elige un personaje. Quien se esconda detrás (o quien lo elija más tarde) recibirá tu regalo. Ni idea de quién es, ¿verdad?</p>
    <div class="grid">${DISFRACES.filter(d => d.id !== S.pick.own).map(d => {
      const off = taken.has(d.id) || blocked(d.id);
      return `<button class="dcard ${S.pick.target === d.id ? 'on' : ''}" data-act="pick-target" data-id="${d.id}" ${off ? 'disabled' : ''}>
        ${art(d.id)}<b>${esc(d.name)}</b><small>${taken.has(d.id) ? '🎁 Ya tiene regalador' : off ? '🚫 No disponible' : esc(d.line)}</small></button>`;
    }).join('')}</div>
    <div class="sticky row">
      <button class="btn ghost" data-act="to-own">← Disfraz</button>
      <button class="btn" data-act="confirm-pick" ${S.pick.target ? '' : 'disabled'}>Confirmar</button>
    </div>
  </section>`;
}

// ───────── Pantalla principal ─────────
const TABS = [
  { id: 'hoy', e: '🌮', l: 'Hoy' },
  { id: 'muro', e: '🧱', l: 'Pistas' },
  { id: 'chat', e: '💬', l: 'Chat' },
  { id: 'detective', e: '🕵️', l: 'Acusar' },
  { id: 'yo', e: '🎭', l: 'Yo' },
];

function tabsHTML() {
  const list = S.st?.final ? [{ id: 'final', e: '🎉', l: 'Revelación' }, ...TABS.filter(t => t.id !== 'detective')] : TABS;
  const badge = { hoy: pendingRounds().length, chat: unreadChat() };
  return list.map(t => `<button class="tab ${S.tab === t.id ? 'on' : ''}" data-tab="${t.id}">
    <span>${t.e}</span>${esc(t.l)}${badge[t.id] ? `<i class="badge">${badge[t.id]}</i>` : ''}</button>`).join('');
}

function main() {
  const tabs = { hoy, muro, chat, detective, yo, final: finalTab };
  const me = S.st.me;
  return `<header class="top">${art(me.disguise, 'xs')}<div><small>${esc(me.name)} es…</small><b>${esc(disfraz(me.disguise).name)}</b></div>
    <button class="icon" data-act="refresh" aria-label="Actualizar">↻</button></header>
    ${(tabs[S.tab] || hoy)()}`;
}

const pendingRounds = () => S.st && !S.st.final ? S.st.rounds.filter(r => !r.mine) : [];

function hoy() {
  const { me, reveal, next_round: next, final, cfg } = S.st;
  const pend = pendingRounds();
  const waiting = (S.pub?.names || []).filter(n => !n.ready);
  let html = '';

  const mood = final ? 'final' : waiting.length ? 'waiting' : !S.st.rounds.length ? 'before' : pend.length ? 'pending' : reveal ? 'revealed' : 'done';
  html += hostSays(esc(pickLine(HOST_SAYS[mood])));

  const mine = (S.pranks || []).filter(p => p.disguise === me.disguise);
  if (mine.length && !final) html += `<div class="card warn"><h3>👀 La grada te ha hecho una trastada</h3>${mine.map(p => p.kind === 'pegatina'
    ? `<p>Tu disfraz lleva un <b>${esc(p.content)}</b> encima hasta mañana.</p>` : `<p>Un observador ha soltado un bulo sobre ti y le ha llegado a todo el mundo: «${esc(p.content)}»</p>`).join('')}<p class="small muted">No se sabe quién ha sido. Ni lo sabrás.</p></div>`;
  if (final) html += `<div class="card glow" data-tab="final"><h3>🎭 La gran revelación está abierta</h3><p>Toca para ver quién era cada disfraz.</p></div>`;

  html += `<div class="card duo">
    <div>${art(me.disguise)}<small>Tú eres</small><b>${esc(disfraz(me.disguise).name)}</b></div>
    <div class="arrow">🎁→</div>
    <div>${art(me.target)}<small>Regalas a</small><b>${esc(disfraz(me.target).name)}</b>
      ${reveal ? `<span class="tag ok">Es ${esc(reveal.name)}</span>` : '<span class="tag">¿Quién será?</span>'}</div>
  </div>`;

  if (pend.length) html += roundCard(pend[0], pend.length);
  else if (!final) {
    html += next
      ? `<div class="card center"><p class="muted">${S.st.rounds.length ? 'Todo contestado. Próxima ronda de pistas:' : 'La primera ronda de pistas llega el'}</p><p class="big">${esc(fmtWhen(next.opens_at))}</p><p class="countdown" data-until="${esc(next.opens_at)}">en ${fmtLeft(next.opens_at)}</p></div>`
      : `<div class="card center"><p>No hay más rondas. Ahora toca investigar, comprar el regalo y presentarse el <b>27</b>.</p></div>`;
  }

  if (!final && reveal && !reveal.by_guess) html += `<div class="card"><h3>🔓 Se acabó el misterio</h3><p>Detrás ${esc(del(me.target))} está <b>${esc(reveal.name)}</b>. Mira su carta en la pestaña Acusar.</p></div>`;
  if (!final && after(cfg.wish_at) && !me.wish) html += `<div class="card" data-tab="yo"><h3>💌 Tu carta de deseos</h3><p>Ya está abierta. La leerá quien te regala. Toca para escribirla.</p></div>`;
  if (!me.push) html += pushCard();
  if (waiting.length) html += `<div class="card"><h3>⏳ ${S.pub.names.length - waiting.length} de ${S.pub.names.length} ya tienen disfraz</h3>
    <p class="muted small">${ESPERA[waiting.length % ESPERA.length]}</p>
    <div class="chips">${waiting.map(n => `<span class="chip gray">${esc(n.name)}</span>`).join('')}</div></div>`;
  return html;
}

function pushCard() {
  let how = '';
  if (isIOS && !isStandalone) how = `<ol class="small"><li>Abre esta página en <b>Safari</b>.</li><li>Pulsa <b>Compartir</b> (el cuadrado con la flecha).</li><li><b>Añadir a pantalla de inicio</b>.</li><li>Abre la app desde el icono 🌮 y vuelve aquí.</li></ol>`;
  else if (!pushSupported) how = '<p class="small muted">Este navegador no admite avisos. Prueba con Chrome (Android) o Safari (iPhone).</p>';
  return `<div class="card warn"><h3>🔔 Activa los avisos</h3><p class="small">Cada noche a las 21:00 llega una ronda de pistas, y te avisamos si tu personaje te escribe.</p>
    ${how || '<button class="btn" data-act="push">Activar avisos</button>'}</div>`;
}

// Tarjeta para contestar una ronda
function roundCard(r, total) {
  const head = `<div class="card round"><p class="eyebrow">Ronda ${r.id} · ${esc(r.title)}${total > 1 ? ` · te faltan ${total}` : ''}</p><h3 class="q">${esc(r.prompt)}</h3>`;
  let body = '';
  if (r.kind === 'opciones') {
    body = `<div class="opts">${r.options.map(o => `<button class="opt" data-act="ans-opt" data-round="${r.id}" data-val="${esc(o.e + ' ' + o.t)}"><span>${o.e}</span>${esc(o.t)}</button>`).join('')}</div>
      <p class="small muted">Solo la verá quien te regala (y la grada). Nadie más.</p>`;
  } else if (r.kind === 'puntos') {
    const d = S.draft[r.id] ||= Object.fromEntries(r.options.map(o => [o.t, 5]));
    body = `<div class="sliders">${r.options.map(o => `<label><span>${o.e} ${esc(o.t)}</span>
      <input type="range" min="1" max="10" value="${d[o.t]}" data-act="slide" data-round="${r.id}" data-k="${esc(o.t)}">
      <b data-out="${r.id}-${esc(o.t)}">${d[o.t]} · ${PUNTOS_LABEL[d[o.t]]}</b></label>`).join('')}</div>
      <button class="btn wide" data-act="ans-puntos" data-round="${r.id}">Enviar puntuación</button>`;
  } else if (r.kind === 'texto') {
    body = `<form data-form="ans-texto" data-round="${r.id}"><textarea name="t" maxlength="300" rows="3" required placeholder="Escribe aquí…">${esc(S.draft[r.id] || '')}</textarea>
      <button class="btn wide">Enviar</button></form>`;
  } else if (r.kind === 'voz') {
    const mine = S.rec.round === r.id;
    if (mine && S.rec.url) body = `<p class="small">Así suena tu voz disfrazada:</p><div class="row">
      <button class="btn ghost" data-act="rec-play">▶ Escuchar</button><button class="btn ghost" data-act="rec-redo">↺ Repetir</button>
      <button class="btn" data-act="rec-send" data-round="${r.id}">Enviar</button></div>`;
    else if (mine && S.rec.busy) body = `<p class="center">🎛️ Disfrazando tu voz…</p>`;
    else if (mine && isRecording()) body = `<button class="btn red wide pulse" data-act="rec-stop">⏹ Parar (${S.rec.secs}/15 s)</button>`;
    else body = `<button class="btn wide" data-act="rec-start" data-round="${r.id}">🎙️ Grabar (máx. 15 s)</button>
      <p class="small muted">Tu voz saldrá más grave y con efecto walkie-talkie. Escúchala antes de enviar.</p>`;
  } else if (r.kind === 'foto') {
    const mine = S.photo.round === r.id && S.photo.url;
    body = mine
      ? `<img class="preview" src="${S.photo.url}" alt="Tu foto"><div class="row"><label class="btn ghost">↺ Otra<input type="file" accept="image/*" capture="environment" data-act="photo" data-round="${r.id}" hidden></label>
         <button class="btn" data-act="photo-send" data-round="${r.id}">Enviar</button></div>`
      : `<label class="btn wide">📸 Hacer foto<input type="file" accept="image/*" capture="environment" data-act="photo" data-round="${r.id}" hidden></label>
         <p class="small muted">⚠️ Que no salgas tú, ni tus manos, ni nada que te delate.</p>`;
  }
  return head + body + `<p class="small muted">${r.count} de 12 ya han contestado. Cuando contestes, verás la respuesta de tu personaje 🎁.</p></div>`;
}

// Respuesta en el muro
function answerHTML(r, a, { withArt = true } = {}) {
  const who = withArt ? `<button class="who" data-act="ficha" data-id="${a.disguise}">${art(a.disguise, 'xs')}<span>${esc(disfraz(a.disguise).name)}</span></button>` : '';
  let what = '';
  if (r.kind === 'voz') what = `<button class="btn sm ghost" data-act="play" data-id="${a.id}">▶ Escuchar</button>`;
  else if (r.kind === 'foto') what = S.media[a.id] ? `<img class="photo" src="${S.media[a.id]}" alt="Foto">` : `<button class="btn sm ghost" data-act="load-photo" data-id="${a.id}">🖼️ Ver foto</button>`;
  else if (r.kind === 'puntos') {
    let d = {}; try { d = JSON.parse(a.content); } catch {}
    what = `<div class="bars">${r.options.map(o => `<div><span>${o.e}</span><i style="--v:${(d[o.t] || 0) * 10}%"></i><b>${d[o.t] ?? '–'}</b></div>`).join('')}</div>`;
  } else what = `<p class="said">${esc(a.content)}</p>`;
  return `<div class="ans ${a.disguise === S.st.me.target ? 'target' : ''} ${a.disguise === S.st.me.disguise ? 'mine' : ''}">${who}${what}</div>`;
}

function muro() {
  const { rounds, me } = S.st;
  const strip = `<div class="strip">${DISFRACES.map(d => `<button class="mini" data-act="ficha" data-id="${d.id}">
    ${art(d.id, 'sm')}${d.id === me.target ? '<i>🎁</i>' : d.id === me.disguise ? '<i>tú</i>' : ''}</button>`).join('')}</div>
    <p class="small muted center">Solo ves las pistas de tu personaje 🎁 y las tuyas. Las de los demás son secretas.</p>` + bulosCard();
  if (!rounds.length) return strip + `<div class="card center"><p>Todavía no hay pistas. La primera ronda llega el <b>${esc(fmtWhen(S.st.next_round?.opens_at || '2026-12-11T20:00:00Z'))}</b>.</p></div>`;
  return strip + [...rounds].reverse().map(r => `<div class="card"><p class="eyebrow">Ronda ${r.id} · ${esc(fmtDay(r.opens_at))}</p><h3 class="q">${esc(r.prompt)}</h3>
    ${r.answers ? roundMine(r)
      : `<p class="locked">🔒 Contesta tú primero para ver la respuesta de tu personaje (${r.count}/12 ya lo han hecho).</p><button class="btn sm" data-tab="hoy">Contestar</button>`}
  </div>`).join('');
}

// Respuestas visibles de una ronda: la de tu personaje y la tuya
function roundMine(r) {
  const { me } = S.st;
  const t = r.answers.find(a => a.disguise === me.target);
  const mine = r.answers.find(a => a.disguise === me.disguise);
  return `<p class="who-lbl">🎁 Tu personaje</p>${t ? answerHTML(r, t) : '<p class="muted small">Todavía no ha contestado.</p>'}
    ${mine ? `<p class="who-lbl">🎭 Tú</p>${answerHTML(r, mine)}` : ''}`;
}

function fichaHTML(id) {
  const d = disfraz(id);
  const { rounds, me } = S.st;
  const items = rounds.map(r => ({ r, a: r.answers?.find(a => a.disguise === id), locked: !r.answers })).filter(x => x.a || x.locked);
  return `<div class="ficha">${art(id, 'lg')}<h2>${esc(d.name)}</h2><p class="muted">${esc(d.line)}</p>
    ${id === me.target ? '<p class="tag">🎁 Es tu personaje</p>' : id === me.disguise ? '<p class="tag">🎭 Eres tú</p>' : ''}
    ${bulosOf(id).map(b => `<p class="bulo">📢 Un observador dice sobre este disfraz: «${esc(b.content)}»<br><small class="muted">No lo ha escrito el disfraz. Puede ser verdad o mentira.</small></p>`).join('')}
    ${id !== me.target && id !== me.disguise && !S.st.final ? '<p class="locked small">🔒 Solo puedes ver las pistas de tu personaje 🎁. Las de este disfraz son secretas.</p>'
      : items.length ? items.map(({ r, a, locked }) => `<div class="fitem"><small>Ronda ${r.id} · ${esc(r.title)}</small>
      ${locked ? '<p class="locked small">🔒 Contesta esta ronda para verla</p>' : answerHTML(r, a, { withArt: false })}</div>`).join('')
      : '<p class="muted">Sin pistas todavía.</p>'}</div>`;
}

// ───────── Chat ─────────
const seenKey = side => `tako.seen.${side}`;
function unreadChat() {
  if (!S.st) return 0;
  const count = (list, side) => list.filter(m => !m.mine && m.id > Number(localStorage.getItem(seenKey(side)) || 0)).length;
  return count(S.st.chat_out, 'out') + count(S.st.chat_in, 'in') + count(S.group || [], 'group');
}
const chatList = side => side === 'group' ? (S.group || []) : side === 'out' ? S.st.chat_out : S.st.chat_in;
function markChatSeen() {
  const list = chatList(S.chatSide);
  const last = list.at(-1);
  if (last) localStorage.setItem(seenKey(S.chatSide), String(last.id));
  $tabs.innerHTML = tabsHTML();
}

// Mensaje del chat grupal: solo el muñeco (disfraz si es jugador, su chibi si es de la grada). Nunca nombres.
function groupMsgHTML(m) {
  const avatar = m.kind === 'player'
    ? `<button class="gav" data-act="ficha" data-id="${m.disguise}" aria-label="Ver ficha">${art(m.disguise, 'chat')}</button>`
    : `<div class="gav grada">${obsImg(m.obs) ? `<img src="${esc(obsImg(m.obs))}" alt="">` : '<span>👀</span>'}<i>👀</i></div>`;
  return `<div class="grow ${m.mine ? 'me' : ''}">${avatar}<div class="msg gm ${m.mine ? 'me' : ''} ${m.kind === 'obs' ? 'grada' : ''}"><p>${esc(m.body)}</p><small>${esc(fmtDay(m.at))} ${esc(fmtTime(m.at))}</small></div></div>`;
}
function groupThreadHTML() {
  return S.group.length ? S.group.map(groupMsgHTML).join('') : '<p class="muted center small">Nadie ha dicho nada todavía. Rompe el hielo… sin delatarte.</p>';
}

function chat() {
  const { me, chat_out, chat_in, final } = S.st;
  const side = S.chatSide;
  const segs = `<div class="seg three">
      <button class="${side === 'group' ? 'on' : ''}" data-act="chat-side" data-side="group">🌮 Grupo</button>
      <button class="${side === 'out' ? 'on' : ''}" data-act="chat-side" data-side="out">🎁 Regalo a</button>
      <button class="${side === 'in' ? 'on' : ''}" data-act="chat-side" data-side="in">🎭 Me regala</button>
    </div>`;
  if (side === 'group') return segs + `<div class="card chatbox">
      <div class="chathead">🌮 Chat del Tako</div>
      <p class="small muted">Cada jugador sale con el muñeco de su disfraz; los de la grada (👀), con el suyo. Nadie ve nombres. Tú escribes como ${art(me.disguise, 'xs inline')}… y cuidado, que te delatas.</p>
      <div class="thread" id="group-thread">${groupThreadHTML()}</div>
      <form class="send" data-form="chat"><input name="t" maxlength="300" autocomplete="off" placeholder="Escribe al grupo…" required><button class="btn">➤</button></form>
    </div>`;
  const list = side === 'out' ? chat_out : chat_in;
  const other = side === 'out' ? `${art(me.target, 'xs')} ${esc(disfraz(me.target).name)}` : '🎁 Tu Amigo Invisible';
  const canWrite = !final && (side === 'out' || chat_in.some(m => !m.mine));
  return segs + `
    <div class="card chatbox">
      <div class="chathead">${other}</div>
      <p class="small muted">${side === 'out'
        ? 'Pregúntale lo que quieras. No sabe quién eres tú. Cuidado con cómo escribes, que te delatas.'
        : 'Quien te regala te puede escribir aquí. Tú tampoco sabes quién es. Puedes despistar, pero no mentir sobre lo que te gusta (o te regalarán un llavero).'}</p>
      <div class="thread">${list.length ? list.map(m => `<div class="msg ${m.mine ? 'me' : ''}"><p>${esc(m.body)}</p><small>${esc(fmtDay(m.at))} ${esc(fmtTime(m.at))}</small></div>`).join('')
        : `<p class="muted center small">${side === 'in' ? 'Cuando quien te regala te escriba, aparecerá aquí y podrás contestarle.' : 'Sin mensajes. Rompe el hielo.'}</p>`}</div>
      ${canWrite ? `<form class="send" data-form="chat"><input name="t" maxlength="500" autocomplete="off" placeholder="Escribe…" required><button class="btn">➤</button></form>` : ''}
    </div>`;
}

// ───────── Detective ─────────
function detective() {
  const { me, reveal, cfg } = S.st;
  let html = '';
  if (reveal) {
    html += `<div class="card reveal">${art(me.target)}<p>Detrás ${esc(del(me.target))} se esconde…</p>
      ${figure(reveal.name)}<h2>${esc(reveal.name)}</h2>
      ${reveal.by_guess ? `<p class="tag ok">¡Lo descubriste tú! +${me.guesses.find(g => g.correct)?.points || 0} puntos</p>` : '<p class="small muted">Revelado automáticamente. Más suerte el año que viene, Sherlock.</p>'}
      ${wishView(reveal.wish, reveal.name)}
      <p class="small muted">Shhh. Que no se entere de que lo sabes hasta la comida.</p></div>`;
  } else if (!S.st.all_ready) {
    const left = (S.pub?.names || []).filter(n => !n.ready).length;
    html += `<div class="card center">${art(me.target)}<p>Las acusaciones se abren cuando los 12 tengáis disfraz.${left ? ` Faltan <b>${left}</b>.` : ''}</p><p class="small muted">Mientras tanto, investiga en Pistas y por el chat.</p></div>`;
  } else {
    const wrong = new Set(me.guesses.filter(g => !g.correct).map(g => g.guessed));
    const pts = 10 * Math.max(1, Math.ceil((new Date(cfg.reveal_at) - Date.now()) / 864e5));
    html += `<div class="card"><h3>¿Quién se esconde detrás ${esc(del(me.target))}?</h3>
      ${me.guessed_today ? `<p class="locked">⏳ Ya has usado la acusación de este turno. La próxima se abre el <b>${esc(fmtWhen(me.next_guess_at))}</b>.</p>` : `<p class="small muted">Una acusación cada 2 días (no se acumulan). Si aciertas hoy: <b>${pts} puntos</b>. Cada día que pasa valen menos.</p>`}
      <div class="names">${JUGADORES.filter(j => j.name !== me.name).map(j => `<button class="name" data-act="guess" data-name="${esc(j.name)}" ${me.guessed_today || wrong.has(j.name) ? 'disabled' : ''}>
        ${face(j.name, 'sm')}<span>${esc(j.name)}</span>${wrong.has(j.name) ? '<i>❌</i>' : ''}</button>`).join('')}</div>
      <p class="small muted">El ${esc(fmtWhen(cfg.reveal_at))} se revela solo, para que te dé tiempo a comprar el regalo.</p></div>`;
  }
  return html;
}

function wishView(w, name) {
  if (!w) return `<p class="small muted">${esc(name)} no ha escrito carta de deseos. Improvisa.</p>`;
  return `<div class="wish"><p class="eyebrow">💌 Carta de deseos de ${esc(name)}</p>${CARTA_CAMPOS.filter(c => w[c.k]).map(c => `<p><small>${esc(c.label)}</small>${esc(w[c.k])}</p>`).join('')}</div>`;
}

// ───────── Yo ─────────
function yo() {
  const { me, cfg, final } = S.st;
  const open = after(cfg.wish_at);
  const w = me.wish || {};
  return `<div class="card center">${art(me.disguise, 'lg')}<h2>${esc(disfraz(me.disguise).name)}</h2><p class="muted">${esc(disfraz(me.disguise).line)}</p>
      <p class="small">Eres <b>${esc(me.name)}</b>. Que no se entere nadie.</p></div>
    <div class="card"><h3>💌 Carta de deseos</h3>
      ${!open ? `<p class="locked">🔒 Se abre el ${esc(fmtWhen(cfg.wish_at))}.</p>`
        : final ? wishView(me.wish, me.name)
        : `<p class="small muted">La leerá quien te regala cuando sepa que eres tú (como muy tarde el 20/12). Sin pistas sobre quién eres, listillo.</p>
        <form data-form="wish">${CARTA_CAMPOS.map(c => `<label>${esc(c.label)}<input name="${c.k}" maxlength="${c.max}" placeholder="${esc(c.ph)}" value="${esc(w[c.k] || '')}"></label>`).join('')}
        <button class="btn wide">${me.wish ? 'Actualizar carta' : 'Guardar carta'}</button></form>`}
    </div>
    ${me.push ? `<div class="card"><h3>🔔 Avisos activados</h3><p class="small muted">Si dejan de llegarte, vuelve a activarlos.</p><button class="btn sm ghost" data-act="push">Reactivar</button></div>` : pushCard()}
    <div class="card"><h3>Ayuda</h3><div class="row wrap">
      <button class="btn sm ghost" data-act="tutorial">¿Cómo se juega?</button>
      <button class="btn sm ghost" data-act="logout">Cerrar sesión</button></div>
      <p class="small muted">Para entrar desde otro móvil: tu nombre + tu PIN.</p></div>`;
}

// ───────── Revelación final ─────────
function finalTab() {
  const all = S.st.reveal_all || [];
  if (!all.length) return '<div class="card"><p>No hay nada que revelar.</p></div>';
  const i = Math.min(S.revealIdx, all.length);
  if (i === all.length) return awards(all);
  const p = all[i];
  return `<div class="card reveal stage">
    ${i === 0 && !S.revealOpen ? hostSays('Ha llegado el momento. Uno a uno, voy a levantar las máscaras.') : ''}
    <p class="eyebrow">${i + 1} de ${all.length}</p>${art(p.disguise, 'lg')}<h2>${esc(disfraz(p.disguise).name)}</h2>
    ${S.revealOpen
      ? `<p>era…</p>${figure(p.name, 'big pop')}<h1 class="pop">${esc(p.name)}</h1>
         <p class="small">y le regalaba a <b>${esc(disfraz(p.target).name)}</b>, que era <b>${esc(p.target_name || '¿nadie?')}</b></p>
         <p class="small muted">${p.guessed ? `🕵️ Lo adivinó (${p.points} puntos)` : '🙈 No lo adivinó'}${p.wrong ? ` · ${p.wrong} acusaciones fallidas` : ''}</p>
         <button class="btn wide" data-act="rev-next">${i + 1 < all.length ? 'Siguiente disfraz →' : 'Ver los premios 🏆'}</button>`
      : `<p class="muted">${esc(disfraz(p.disguise).line)}</p><button class="btn big wide" data-act="rev-open">¿Quién se escondía? 🥁</button>`}
    ${i > 0 ? '<button class="link" data-act="rev-prev">← Anterior</button>' : ''}
  </div>`;
}

function awards(all) {
  const answers = {};
  for (const r of S.st.rounds) for (const a of r.answers || []) answers[a.disguise] = (answers[a.disguise] || 0) + 1;
  const by = (f, dir = -1) => [...all].sort((a, b) => dir * (f(a) - f(b)))[0];
  const best = by(p => p.points);
  const worst = by(p => p.wrong);
  const ghost = by(p => answers[p.disguise] || 0, 1);
  const talk = by(p => answers[p.disguise] || 0);
  const rank = [...all].sort((a, b) => b.points - a.points);
  const prize = (e, t, p, why) => `<div class="prize"><span>${e}</span><div><b>${t}</b><p>${face(p.name, 'xs')} ${esc(p.name)} <small>${esc(why)}</small></p></div></div>`;
  return `${hostSays('Y ahora, mis premios. Los ha decidido el Tako de Oro y no se aceptan reclamaciones.')}<div class="card"><h2>🏆 Premios Tako 2026</h2>
    ${best.points > 0 ? prize('🕵️', 'Sherlock del Tako', best, `${best.points} puntos`) : ''}
    ${worst.wrong > 0 ? prize('🤡', 'Detective de pacotilla', worst, `${worst.wrong} acusaciones fallidas`) : ''}
    ${prize('👻', 'Premio Luis al más desaparecido', ghost, `${answers[ghost.disguise] || 0} rondas contestadas`)}
    ${prize('🎙️', 'El que más ha largado', talk, `${answers[talk.disguise] || 0} rondas contestadas`)}
  </div>
  <div class="card"><h3>Clasificación de detectives</h3>${rank.map((p, k) => `<div class="line"><b>${k + 1}.</b>${face(p.name, 'xs')}<span>${esc(p.name)}</span><small>${p.points} pts</small></div>`).join('')}</div>
  <button class="link" data-act="rev-restart">↺ Volver a empezar la revelación</button>`;
}

// ───────── Modales ─────────
function renderModal() {
  const m = S.modal;
  $modal.hidden = !m;
  if (!m) { $modal.innerHTML = ''; return; }
  let inner = '';
  if (m.kind === 'tutorial') {
    const t = TUTORIAL[m.step];
    inner = `<div class="tut">${t.host ? host('lg bob') : `<div class="logo">${t.e}</div>`}<h2>${esc(t.title)}</h2><p>${esc(t.text)}</p>
      <div class="dots">${TUTORIAL.map((_, k) => `<i class="${k === m.step ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row">${m.step > 0 ? '<button class="btn ghost" data-act="tut-prev">←</button>' : ''}
      ${m.step < TUTORIAL.length - 1 ? '<button class="btn" data-act="tut-next">Siguiente</button>' : '<button class="btn" data-act="close">¡A jugar!</button>'}</div></div>`;
  } else if (m.kind === 'ficha') inner = fichaHTML(m.id);
  else if (m.kind === 'confirm-pick') {
    inner = `<div class="center"><h2>¿Seguro?</h2><div class="duo">
      <div>${art(S.pick.own)}<small>Serás</small><b>${esc(disfraz(S.pick.own).name)}</b></div><div class="arrow">🎁→</div>
      <div>${art(S.pick.target)}<small>Regalarás a</small><b>${esc(disfraz(S.pick.target).name)}</b></div></div>
      <p class="small muted">No hay vuelta atrás. Ni llorando.</p>
      <div class="row"><button class="btn ghost" data-act="close">Cambiar</button><button class="btn" data-act="do-pick" ${S.busy ? 'disabled' : ''}>¡Hecho!</button></div></div>`;
  } else if (m.kind === 'confirm-guess') {
    inner = `<div class="center"><h2>¿Acusas a ${esc(m.name)}?</h2>${face(m.name, 'lg')}<p>¿Crees que ${esc(m.name)} se esconde detrás ${esc(del(S.st.me.target))}?</p>
      <p class="small muted">Solo tienes una acusación cada 2 días. Piénsalo bien.</p>
      <div class="row"><button class="btn ghost" data-act="close">Mejor no</button><button class="btn" data-act="do-guess" data-name="${esc(m.name)}" ${S.busy ? 'disabled' : ''}>¡Es él!</button></div></div>`;
  } else if (m.kind === 'guess-result') {
    inner = m.correct
      ? `<div class="center"><div class="logo">🎯</div><h2>¡BINGO!</h2>${figure(m.name)}<p>Era <b>${esc(m.name)}</b>. +${m.points} puntos.</p><p class="small muted">Ahora calladito hasta la comida.</p><button class="btn" data-act="close">Hecho</button></div>`
      : `<div class="center"><div class="logo">❌</div><h2>Nope</h2><p>No es <b>${esc(m.name)}</b>. Tu próxima acusación llega en el siguiente turno.</p><button class="btn" data-act="close">Vale…</button></div>`;
  }
  $modal.innerHTML = `<div class="sheet"><button class="x" data-act="close" aria-label="Cerrar">✕</button>${inner}</div>`;
}

// ───────── Acciones ─────────
async function act(name, el) {
  const d = el.dataset;
  switch (name) {
    case 'go-login': S.view = 'login'; render(); load({ quiet: true }); break;
    case 'go-welcome': S.view = 'welcome'; render(); break;
    case 'obs-form': S.obsForm = true; render(); break;
    case 'tutorial': S.modal = { kind: 'tutorial', step: 0 }; renderModal(); break;
    case 'tut-next': S.modal.step++; renderModal(); break;
    case 'tut-prev': S.modal.step--; renderModal(); break;
    case 'close': S.modal = null; renderModal(); render(); break;
    case 'refresh': await load(); toast('Actualizado'); break;
    case 'login-name': S.login.name = d.name; render(); break;
    case 'pick-own': S.pick.own = d.id; S.pick.target = null; render(); break;
    case 'to-target': S.view = 'pickTarget'; window.scrollTo(0, 0); render(); load({ quiet: true }); break;
    case 'to-own': S.view = 'pickOwn'; render(); break;
    case 'pick-target': S.pick.target = d.id; render(); break;
    case 'confirm-pick': S.modal = { kind: 'confirm-pick' }; renderModal(); break;
    case 'do-pick': return busy(async () => {
      try {
        await api.choose(S.pick.own, S.pick.target);
        S.modal = null; S.view = 'main'; S.tab = 'hoy';
        toast(`¡Hecho! Eres ${disfraz(S.pick.own).name}`);
        await load();
      } catch (e) {
        S.modal = null; toast(e.message, 'err');
        S.pick.target = null;
        if (/disfraz/.test(e.message)) { S.pick.own = null; S.view = 'pickOwn'; }
        await load({ quiet: true });
      }
    });
    case 'ans-opt': return sendAnswer(+d.round, d.val);
    case 'ans-puntos': return sendAnswer(+d.round, JSON.stringify(S.draft[d.round]));
    case 'rec-start':
      try {
        S.rec = { round: +d.round, secs: 0, url: null, busy: false };
        await startRecording(15, s => { S.rec.secs = s; const b = document.querySelector('[data-act="rec-stop"]'); if (b) b.textContent = `⏹ Parar (${s}/15 s)`; }, onRecorded);
        render();
      } catch { S.rec.round = null; toast('No puedo usar el micrófono. Dale permiso en los ajustes.', 'err'); }
      break;
    case 'rec-stop': onRecorded(await stopRecording()); break;
    case 'rec-play': playAudio(S.rec.url); break;
    case 'rec-redo': stopAudio(); S.rec.url = null; render(); break;
    case 'rec-send': stopAudio(); return sendAnswer(+d.round, S.rec.url, () => (S.rec = { round: null, secs: 0, url: null }));
    case 'photo-send': return sendAnswer(+d.round, S.photo.url, () => (S.photo = { round: null, url: null }));
    case 'play': {
      const id = +d.id;
      try {
        el.textContent = '⏳';
        S.media[id] ||= await api.media(id);
        el.textContent = '🔊 Sonando…';
        playAudio(S.media[id], () => (el.textContent = '▶ Escuchar'));
      } catch (e) { el.textContent = '▶ Escuchar'; toast(e.message, 'err'); }
      break;
    }
    case 'load-photo': {
      try { el.textContent = '⏳'; S.media[+d.id] = await api.media(+d.id); render(); } catch (e) { toast(e.message, 'err'); }
      break;
    }
    case 'ficha': S.modal = { kind: 'ficha', id: d.id }; renderModal(); break;
    case 'chat-side': S.chatSide = d.side; render(); break;
    case 'guess': S.modal = { kind: 'confirm-guess', name: d.name }; renderModal(); break;
    case 'do-guess': return busy(async () => {
      try {
        const r = await api.guess(d.name);
        S.modal = { kind: 'guess-result', name: d.name, ...r };
        await load({ quiet: true });
      } catch (e) { S.modal = null; toast(e.message, 'err'); renderModal(); }
    });
    case 'push': return busy(async () => {
      try { await api.pushSave(await subscribePush()); toast('🔔 Avisos activados'); await load({ quiet: true }); }
      catch (e) { toast(e.message, 'err'); }
    });
    case 'logout': setToken(null); S.st = null; S.view = 'welcome'; S.login = { name: null }; render(); break;
    case 'rev-open': S.revealOpen = true; render(); break;
    case 'rev-next': S.revealIdx++; S.revealOpen = false; render(); window.scrollTo(0, 0); break;
    case 'rev-prev': S.revealIdx = Math.max(0, S.revealIdx - 1); S.revealOpen = false; render(); break;
    case 'rev-restart': S.revealIdx = 0; S.revealOpen = false; render(); break;
  }
}

async function onRecorded(blob) {
  if (!blob) return;
  S.rec.busy = true; render();
  try { S.rec.url = await disguiseVoice(blob); }
  catch { toast('No he podido procesar el audio. Prueba otra vez.', 'err'); S.rec.round = null; }
  S.rec.busy = false; render();
}

async function sendAnswer(round, content, onDone) {
  if (!content) return;
  return busy(async () => {
    try {
      await api.answer(round, content);
      delete S.draft[round];
      onDone?.();
      toast('✅ Enviado. Ya puedes ver la respuesta de tu personaje.');
      await load({ quiet: true });
    } catch (e) { toast(e.message, 'err'); }
  });
}

async function busy(fn) {
  if (S.busy) return;
  S.busy = true; render();
  try { await fn(); } finally { S.busy = false; render(); }
}

// ───────── Eventos ─────────
document.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab && !e.target.closest('[data-act]')) {
    S.tab = tab.dataset.tab; S.modal = null; window.scrollTo(0, 0); render(); return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'INPUT') return;
  if (el === $modal && e.target !== $modal) return;
  act(el.dataset.act, el);
});
$modal.addEventListener('click', e => { if (e.target === $modal) { S.modal = null; renderModal(); } });

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.act === 'slide') {
    const v = +el.value;
    S.draft[el.dataset.round][el.dataset.k] = v;
    const out = document.querySelector(`[data-out="${el.dataset.round}-${CSS.escape(el.dataset.k)}"]`);
    if (out) out.textContent = `${v} · ${PUNTOS_LABEL[v]}`;
  }
  if (el.name === 't' && el.closest('[data-form="ans-texto"]')) S.draft[el.closest('form').dataset.round] = el.value;
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.act === 'photo' && el.files?.[0]) {
    try { S.photo = { round: +el.dataset.round, url: await compressPhoto(el.files[0]) }; render(); }
    catch { toast('No he podido leer la foto', 'err'); }
  }
});

document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(f));
  switch (f.dataset.form) {
    case 'login': {
      const sel = S.pub?.names.find(n => n.name === S.login.name);
      if (!/^\d{4}$/.test(data.pin)) return toast('El PIN son 4 números', 'err');
      if (sel && !sel.joined && data.pin !== data.pin2) return toast('Los PIN no coinciden', 'err');
      return busy(async () => {
        try {
          const r = await api.join(S.login.name, data.pin);
          setToken(r.token);
          S.view = 'pickOwn';
          if (r.new) S.modal = { kind: 'tutorial', step: 0 };
          await load();
        } catch (err) { toast(err.message, 'err'); }
      });
    }
    case 'obs': {
      const code = (data.code || '').trim().toUpperCase();
      if (!code) return;
      localStorage.setItem('tako.obs.code', code);
      location.href = location.pathname;
      return;
    }
    case 'ans-texto': return sendAnswer(+f.dataset.round, data.t.trim());
    case 'chat': {
      const body = data.t.trim();
      if (!body) return;
      return busy(async () => {
        try {
          if (S.chatSide === 'group') { await api.groupSend(body); f.reset(); S.group = await api.group(); render(); }
          else { await api.send(S.chatSide === 'out' ? 'target' : 'gifter', body); f.reset(); await load({ quiet: true }); }
        }
        catch (err) { toast(err.message, 'err'); }
      });
    }
    case 'wish': return busy(async () => {
      try { await api.wish(data); toast('💌 Carta guardada'); await load({ quiet: true }); }
      catch (err) { toast(err.message, 'err'); }
    });
  }
});

// Cuenta atrás en vivo
setInterval(() => {
  document.querySelectorAll('.countdown[data-until]').forEach(el => {
    if (after(el.dataset.until)) { el.removeAttribute('data-until'); load({ quiet: true }); }
    else el.textContent = 'en ' + fmtLeft(el.dataset.until);
  });
}, 30000);

// Refrescar periódicamente y al volver a la app
setInterval(() => { if (document.visibilityState === 'visible' && S.st && !typing() && !isRecording() && !S.busy) load({ quiet: true }); }, 30000);

// Chat grupal: refresco rápido solo del hilo (sin repintar la pantalla, para no cortar lo que escribes)
setInterval(async () => {
  if (document.visibilityState !== 'visible' || !S.st?.me?.disguise) return;
  try {
    const g = await api.group();
    const changed = g.length !== S.group.length || g.at(-1)?.id !== S.group.at(-1)?.id;
    S.group = g;
    if (!changed) return;
    const box = document.getElementById('group-thread');
    if (box) { box.innerHTML = groupThreadHTML(); box.scrollTop = box.scrollHeight; markChatSeen(); }
    else $tabs.innerHTML = tabsHTML();
  } catch {}
}, 8000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.st) load({ quiet: true }); });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'refresh' && S.st && !typing()) load({ quiet: true }); });
}

// Arranque
if (getToken()) S.view = 'main';
load({ quiet: !getToken() });
