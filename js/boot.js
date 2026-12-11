// Arranque: modo observador (enlace con ?obs=CÓDIGO) o modo jugador.
const params = new URLSearchParams(location.search);
const code = params.get('obs');
if (code) localStorage.setItem('tako.obs.code', code.trim().toUpperCase());

if (localStorage.getItem('tako.obs.code')) import('./obs.js');
else import('./app.js');
