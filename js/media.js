// Grabación de voz con distorsión «walkie-talkie del espía», fotos comprimidas y notificaciones push.
import { VAPID_PUBLIC } from './config.js';

// ───────── Voz ─────────
let recorder = null, parts = [], micStream = null, tickTimer = null;

export const isRecording = () => recorder?.state === 'recording';

export async function startRecording(maxSeconds, onTick, onAutoStop) {
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  recorder = new MediaRecorder(micStream);
  parts = [];
  recorder.ondataavailable = e => e.data.size && parts.push(e.data);
  recorder.start(250);
  let secs = 0;
  tickTimer = setInterval(() => {
    secs++;
    onTick?.(secs);
    if (secs >= maxSeconds) stopRecording().then(onAutoStop);
  }, 1000);
}

export function stopRecording() {
  clearInterval(tickTimer);
  return new Promise(resolve => {
    if (!recorder || recorder.state === 'inactive') return resolve(null);
    recorder.onstop = () => {
      micStream?.getTracks().forEach(t => t.stop());
      const blob = new Blob(parts, { type: recorder.mimeType || 'audio/mp4' });
      recorder = null;
      resolve(blob);
    };
    recorder.stop();
  });
}

// Disfraza la voz: más grave, filtro de radio, un poco de «robot» y ruido de fondo.
export async function disguiseVoice(blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const decoder = new AC();
  const input = await decoder.decodeAudioData(await blob.arrayBuffer());
  decoder.close?.();

  const RATE = 12000, SPEED = 0.78;
  const length = Math.ceil((input.duration / SPEED) * RATE);
  const ctx = new OfflineAudioContext(1, length, RATE);

  const src = ctx.createBufferSource();
  src.buffer = input;
  src.playbackRate.value = SPEED; // más lento = más grave

  const lowcut = ctx.createBiquadFilter(); lowcut.type = 'highpass'; lowcut.frequency.value = 280;
  const highcut = ctx.createBiquadFilter(); highcut.type = 'lowpass'; highcut.frequency.value = 2900;

  // Modulación tipo robot: mezcla de señal limpia y modulada por un oscilador grave
  const robot = ctx.createGain(); robot.gain.value = 0;
  const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 38;
  lfo.connect(robot.gain);
  const clean = ctx.createGain(); clean.gain.value = 0.45;

  // Saturación suave para el toque de walkie
  const drive = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) { const x = (i / 511.5) - 1; curve[i] = Math.tanh(2.2 * x); }
  drive.curve = curve;

  // Ruido de fondo muy suave
  const noiseBuf = ctx.createBuffer(1, length, RATE);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < length; i++) nd[i] = (Math.random() * 2 - 1) * 0.012;
  const noise = ctx.createBufferSource(); noise.buffer = noiseBuf;

  const out = ctx.createGain(); out.gain.value = 1.25;

  src.connect(lowcut); lowcut.connect(highcut);
  highcut.connect(robot); highcut.connect(clean);
  robot.connect(drive); clean.connect(drive);
  drive.connect(out); noise.connect(out);
  out.connect(ctx.destination);

  src.start(); lfo.start(); noise.start();
  const rendered = await ctx.startRendering();
  return toWavDataUrl(rendered.getChannelData(0), RATE);
}

function toWavDataUrl(samples, rate) {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(bytes);
  const str = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const norm = peak > 0 ? Math.min(3, 0.9 / peak) : 1;
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i] * norm)) * 0x7fff, true);
  const u8 = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(bin);
}

let player = null;
export function playAudio(src, onEnd) {
  player?.pause();
  player = new Audio(src);
  player.onended = () => onEnd?.();
  player.play().catch(() => onEnd?.());
  return player;
}
export const stopAudio = () => player?.pause();

// ───────── Fotos ─────────
export function compressPhoto(file, maxSide = 800) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ───────── Notificaciones ─────────
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

// Pide permiso y devuelve la suscripción (JSON) o lanza un Error explicando por qué no.
export async function subscribePush() {
  if (!pushSupported) throw new Error(isIOS && !isStandalone
    ? 'En iPhone primero tienes que añadir la app a la pantalla de inicio (desde Safari).'
    : 'Este navegador no admite notificaciones.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Has bloqueado las notificaciones. Actívalas en los ajustes del móvil.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
  return sub.toJSON();
}
