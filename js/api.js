import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const TOKEN_KEY = 'tako.token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = t => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

// Llama a una función tk_* de la base de datos. Lanza Error con un mensaje legible.
export async function rpc(fn, args = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = data?.message || 'Algo ha fallado. Prueba otra vez.';
    const err = new Error(msg === 'SESION' ? 'Tu sesión ha caducado. Vuelve a entrar.' : msg);
    err.session = msg === 'SESION';
    throw err;
  }
  return data;
}

const withToken = (fn, args = {}) => rpc(fn, { p_token: getToken(), ...args });

export const api = {
  pub: () => rpc('tk_public'),
  pickInfo: () => withToken('tk_pick_info'),
  pranks: () => rpc('tk_pranks_public'),
  group: () => withToken('tk_group_list'),
  groupSend: body => withToken('tk_group_send', { p_body: body }),
  join: (name, pin) => rpc('tk_join', { p_name: name, p_pin: pin }),
  choose: (disguise, target) => withToken('tk_choose', { p_disguise: disguise, p_target: target }),
  state: () => withToken('tk_state'),
  media: id => withToken('tk_media', { p_answer: id }),
  answer: (round, content) => withToken('tk_answer', { p_round: round, p_content: content }),
  send: (to, body) => withToken('tk_send', { p_to: to, p_body: body }),
  guess: name => withToken('tk_guess', { p_name: name }),
  wish: content => withToken('tk_wish', { p_content: content }),
  pushSave: sub => withToken('tk_push_save', { p_sub: sub }),
};
