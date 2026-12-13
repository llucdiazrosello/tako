# Grabadora — contexto del proyecto

Web app instalable (PWA) que replica la estética y el funcionamiento de una grabadora de cinta digital de bolsillo estilo Teenage Engineering TP-7: cuerpo de aluminio, disco motorizado que se arrastra para moverse por el audio, pantalla OLED y tres teclas de transporte.

- Vive en la carpeta `grabadora/` del repo `llucdiazrosello/tako` (el repo del amigo invisible "Operación Tako"). No es un repo propio: se decidió no crear uno nuevo.
- URL prevista: https://llucdiazrosello.github.io/tako/grabadora/
- Idioma de la interfaz y de las respuestas al usuario: español.

## Estado actual

- Código terminado, subido a `main` (commit `d24e2b0`) y probado en Chromium con micrófono simulado: grabar, reproducir, arrastrar el disco, avance/retroceso rápido, memo, persistencia tras recargar. Sin errores de consola. **No probado aún en un iPhone ni en un Android reales.**
- **Pendiente:** el link no abre porque el repo `tako` es **privado** y GitHub Pages gratis solo funciona en repos públicos. El usuario decidió **hacer público el repo `tako`** (se revisó todo el historial: no hay claves secretas; la única es la `sb_publishable_…` de Supabase en `js/config.js`, que es pública por diseño).
- Pasos para desbloquearlo (desde la carpeta local del repo, con `gh` autenticado):
  ```bash
  git pull
  gh repo edit llucdiazrosello/tako --visibility public --accept-visibility-change-consequences
  gh api -X POST repos/llucdiazrosello/tako/pages -f "source[branch]=main" -f "source[path]=/"
  ```
  O en la web: Settings → General → Change visibility → Public; luego Settings → Pages → Deploy from a branch → `main` / `(root)`.
- Instalar en el móvil: iPhone → Safari → Compartir → Añadir a pantalla de inicio. Android → Chrome → ⋮ → Instalar aplicación.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Toda la app: HTML + CSS + JS en un solo archivo, sin dependencias salvo Google Fonts (Inter, Space Mono). |
| `manifest.webmanifest` | PWA: `start_url`/`scope` = `./`, standalone, vertical, fondo `#121214`. |
| `sw.js` | Service worker propio (scope `/tako/grabadora/`), red primero y caché como respaldo. Caché `grabadora-v1`: **sube la versión** al cambiar archivos del shell. |
| `icons/` | `icon-180.png` (apple-touch-icon), `icon-192.png`, `icon-512.png` (maskable). Generados con Playwright desde HTML del disco. |

Ojo: el `sw.js` de la raíz del Tako borra en `activate` todas las cachés que no sean la suya (`tako-v17`), incluida `grabadora-v*`. No rompe nada (la grabadora vuelve a cachear al abrirse con red), solo afecta al modo sin conexión.

## Controles (mapeo del TP-7)

| Control | Acción |
|---|---|
| ● | Graba una pista nueva; ● o ■ para parar. En modo borrar, confirma. |
| ▶ | Reproduce / pausa. |
| ■ | Para (si ya está parado, vuelve a 0). Mantener 0,9 s → «¿borrar?» (● sí, ■ no). |
| − / + | Pista anterior / siguiente. |
| Disco | Arrastrar en círculo: horario = adelante, antihorario = atrás, con sonido de scratch. Si sonaba, al soltar sigue. 1 vuelta = 1,8 s de audio (33⅓ rpm). |
| Lateral izquierdo (2 botones, donde están los de volumen del iPhone) | Mantener = cue ×8 adelante/atrás; toque corto = salto de 3 s. |
| Lateral derecho (memo) | Mantener = graba al instante; soltar = para. |
| Teclado | ↑/↓ cue, espacio ▶, R ●, S ■, ←/→ pistas, Supr borrar, Esc cancelar. |
| Debajo del aparato | Compartir pista (WAV vía `navigator.share` o descarga), Importar audio, Color (aluminio/negro, en `localStorage`). |

## Decisiones y límites

- **Los botones de volumen físicos del iPhone NO se pueden leer desde una web** (ni en Safari ni como PWA instalada). Por eso los botones de cue están dibujados en el borde izquierdo, en la misma posición. La única vía real sería una app nativa iOS (Swift: `WKWebView` cargando esta página + KVO de `AVAudioSession.outputVolume` + `MPVolumeView` oculto para quitar el HUD y devolver el volumen al valor base tras cada pulsación). Requiere Mac + Xcode; no se ha hecho. La web ya expone el puente: `window.grabadora.vol(+1|-1)` (cada llamada alarga el cue 380 ms, pensado para pulsaciones repetidas), además de `.play()`, `.rec()`, `.stop()`.
- No se usa el nombre ni el logo de Teenage Engineering: la serigrafía pone «field recorder · 7». Copia de estética y funcionamiento, no de marca.
- El micrófono exige HTTPS: servirla por la wifi local con `http://IP` no permite grabar. Hace falta GitHub Pages (o cualquier hosting HTTPS).
- Un artifact de claude.ai tampoco sirve: el sandbox bloquea el micrófono.

## Cómo funciona por dentro (`index.html`)

- **Estado** `S`: `tracks`, `cur`, `pos` (segundos), `mode` (`stop | play | rec | cue | scrub | del`), `angle` del disco, `level`.
- **Almacenamiento:** IndexedDB `grabadora`, store `tracks` (`{id, sr, pcm: Int16Array mono, created}`). Si se cambia el formato, migrar: los usuarios ya tienen pistas guardadas.
- **Grabación:** `getUserMedia` sin cancelación de eco, supresión de ruido ni AGC → `ScriptProcessor(4096)` → trozos Int16. Los tracks del micro se paran al terminar (en iOS, si el micro sigue abierto, el audio sale por el auricular).
- **Reproducción:** `AudioBufferSourceNode`; para ir hacia atrás se usa una copia invertida del buffer (`t.rev`). La posición se calcula con el reloj: `p0 + dir·rate·(now − t0)` (`srcPos()`).
- **Scrub:** la velocidad angular del dedo se convierte en `playbackRate` (0,06–16) de una fuente que va por un `GainNode` aparte (`scrubG`); se reinicia si cambia el sentido o se desvía más de 90 ms; se silencia si el dedo para más de 70 ms.
- **Pantalla:** `<canvas>` dibujado a 240×120 lógicos en cada frame: icono de modo, nº de pista, kHz, tiempo grande, forma de onda (120 picos cacheados en `t.peaks`) con cabezal rojo, tiempo restante y vúmetro de 10 segmentos. LED encima: rojo = grabando, verde = reproduciendo, naranja = cue/scrub.
- Al ocultarse la app (`visibilitychange`) se para la grabación y la reproducción.

## Pruebas

Servir la raíz del repo (`python3 -m http.server 8765` en `tako/`) y abrir `http://localhost:8765/grabadora/` (localhost sí cuenta como seguro para el micro). Para Playwright: Chromium con `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`, permiso `microphone` y emulación `iPhone 13`.

## Ideas pendientes

- Probar en iPhone y Android reales (latencia del scrub, salida por altavoz tras grabar).
- App nativa iOS para usar los botones de volumen (ver arriba).
- Marcas dentro de una pista, renombrar pistas, ganancia de entrada.
