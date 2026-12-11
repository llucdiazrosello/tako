// Operación Tako — contenido del juego (textos, disfraces, jugadores).

export const APP_NAME = 'Operación Tako';

// Disfraces. img: ruta de la imagen cuando exista (img/disfraces/<id>.webp). Mientras tanto, se usa el emoji.
export const DISFRACES = [
  { id: 'resacas', name: 'Súper Resacas', e: '🦸', bg: '#e63946', line: 'Salva el mundo, pero a partir de las cinco de la tarde.' },
  { id: 'pirata', name: 'El Pirata del Sombrero de Paja', e: '🏴‍☠️', bg: '#f4a261', line: 'Busca un tesoro. Casi seguro que es un kebab.' },
  { id: 'lobo', name: 'El Lobo del Polígono', e: '🐺', bg: '#2a9d8f', line: 'Te vende un boli y te cobra el IVA dos veces.' },
  { id: 'arana', name: 'El Hombre Araña en Chándal', e: '🕷️', bg: '#d62828', line: 'Un gran poder conlleva un gran chándal.' },
  { id: 'tecnero', name: 'El Tecnero de Negro', e: '🕶️', bg: '#3a3a4a', line: 'Las gafas de sol no se las quita hasta el lunes.' },
  { id: 'ninja', name: 'El Taco Ninja', e: '🌮', bg: '#6a994e', line: 'Silencioso, letal y con mucha salsa.' },
  { id: 'noel', name: 'Papá Noel de Ibiza', e: '🎅', bg: '#ff4fa3', line: 'Reparte regalos en bañador y con gafas de sol.' },
  { id: 'astronauta', name: 'El Astronauta Perdido', e: '🧑‍🚀', bg: '#457b9d', line: 'Lleva meses sin dar señales. No es Luis. ¿O sí?' },
  { id: 'mariachi', name: 'El Mariachi Fantasma', e: '👻', bg: '#7b2cbf', line: 'Canta a las cuatro de la mañana y nadie sabe de dónde sale.' },
  { id: 'cowboy', name: 'El Cowboy del Karaoke', e: '🤠', bg: '#bc6c25', line: 'Ningún micro ha sobrevivido a su versión de «Despacito».' },
  { id: 'vikingo', name: 'El Vikingo de Gimnasio', e: '🪓', bg: '#e9c46a', line: 'Día de pierna. Día de pierna. Día de pierna.' },
  { id: 'mago', name: 'El Mago de Feria', e: '🪄', bg: '#9d4edd', line: 'Su mejor truco: desaparecer cuando toca pagar.' },
].map(d => ({ img: `img/disfraces/${d.id}.webp`, ...d }));

export const disfraz = id => DISFRACES.find(d => d.id === id) || { id, name: id, e: '❓', bg: '#555', line: '' };

// Jugadores (los nombres deben coincidir con tk_names). img: muñeco real (img/munecos/<slug>.png), para la revelación.
export const JUGADORES = [
  { name: 'Lluc', slug: 'lluc', apodo: 'El Planes' },
  { name: 'Bonfi', slug: 'bonfi', apodo: 'Cuatgo' },
  { name: 'Mese', slug: 'mese', apodo: 'CEO de Demalia' },
  { name: 'Joaquín', slug: 'joaquin', apodo: 'Dios del teletrabajo' },
  { name: 'Gonza', slug: 'gonza', apodo: 'Creatividad y estrés' },
  { name: 'Luis', slug: 'luis', apodo: 'El Desaparecido' },
  { name: 'Matteo', slug: 'matteo', apodo: 'Residente del CT Ribes' },
  { name: 'Monas', slug: 'monas', apodo: 'El Currante' },
  { name: 'Nil', slug: 'nil', apodo: 'Fiestero nato' },
  { name: 'Cabús', slug: 'cabus', apodo: 'Chef de la comarca' },
  { name: 'Regue', slug: 'regue', apodo: 'Rumbo a Roma' },
  { name: 'Ton', slug: 'ton', apodo: 'Mister Ribes' },
].map(j => ({ img: `img/munecos/${j.slug}.webp`, ...j }));

export const jugador = name => JUGADORES.find(j => j.name === name) || { name, slug: '', apodo: '' };

// El presentador. img: se usa si existe; si no, un taco con brillo dorado.
export const HOST = { name: 'El Tako de Oro', img: 'img/tako-oro.webp' };

export const TUTORIAL = [
  { host: true, title: 'Soy el Tako de Oro', text: 'El taco más brillante del grupo. Este año el amigo invisible lo organizo yo, y va de espías: nadie sabe quién es quién hasta la comida del 27.' },
  { e: '🎭', title: 'Elige tu disfraz', text: 'Escoges uno de mis 12 personajes. Durante todo el juego serás ese personaje y nadie sabrá que eres tú. Ni a tu madre se lo digas.' },
  { e: '🎁', title: 'Elige a quién regalas', text: 'Después escoges otro personaje. A quien se esconda detrás le haces el regalo. Problema: no tienes ni idea de quién es.' },
  { e: '🕵️', title: 'Investiga', text: 'Cada noche a las 21:00 os suelto una ronda de pistas: audios con la voz distorsionada, fotos, preguntas trampa… Y puedes escribir a tu personaje por un chat anónimo.' },
  { e: '🎯', title: 'Acusa', text: 'Una acusación cada 2 días, así que piénsala bien. Cuanto antes aciertes, más puntos. El 20/12 os lo digo yo a los que no lo hayáis adivinado, para que os dé tiempo a comprar el regalo.' },
  { host: true, title: 'La gran revelación', text: 'El 27/12, en la comida, levanto todas las máscaras. Trae el regalo. Y no, calcetines no, que te estoy vigilando.' },
];

// Frases del Tako de Oro en la pantalla «Hoy», según el momento del juego
export const HOST_SAYS = {
  waiting: ['Todavía falta gente por entrar. Si no aparecen, los busco yo.', 'Aún hay sillas vacías en mi taquería. Sospecho de Luis.'],
  before: ['Calentando las tortillas. La primera ronda de pistas llega pronto.', 'Mirad bien los disfraces. Alguno ya se está delatando solo.'],
  pending: ['Tienes una ronda sin contestar. No me hagas ir a buscarte.', 'Contesta, que el resto ya está cotilleando las respuestas.'],
  done: ['Todo contestado. Ahora a investigar, que el regalo no se compra solo.', 'Mira la ficha de tu personaje. Las pistas están ahí, figura.', '¿Has probado a escribirle por el chat? Los nervios delatan.'],
  revealed: ['Ya sabes a quién regalas. Ni una palabra hasta la comida.', 'Ahora te toca comprar algo decente. Te estoy vigilando.'],
  final: ['Ha llegado el día. Que caigan las máscaras.'],
};

export const PUNTOS_LABEL = ['', 'Lo odio', 'Puaj', 'Meh', 'Bueno…', 'Normal', 'Me mola', 'Bastante', 'Mucho', 'Muchísimo', 'MI VIDA'];

export const CARTA_CAMPOS = [
  { k: 'talla', label: 'Talla de camiseta / sudadera', ph: 'M, L, XXL de corazón…', max: 40 },
  { k: 'quiero', label: 'Lo que de verdad quiero', ph: 'Sé concreto, que luego llega un llavero', max: 200 },
  { k: 'merezco', label: 'Lo que me merezco (sé sincero)', ph: 'Carbón, una ducha, un abrazo…', max: 200 },
  { k: 'prohibido', label: 'Prohibido regalarme', ph: 'Calcetines, colonia de gasolinera…', max: 200 },
];

// Frases del perfil cuando aún falta gente por entrar
export const ESPERA = [
  'Esperando a los rezagados…',
  'Alguien todavía no ha abierto el enlace. Sospechamos de Luis.',
  'Aún faltan figuras. La cuota de que Luis entre hoy está a 7 €.',
];

// Observadores (la grada): nombre → muñeco
export const OBSERVADORES = { 'Joan Marc': 'joanmarc', 'David': 'david', 'Trapo': 'trapo', 'Simón': 'simon', 'Graells': 'graells', 'Servat': 'servat', 'Laurenz': 'laurenz', 'Sean': 'sean' };
export const obsImg = name => OBSERVADORES[name] ? `img/obs/${OBSERVADORES[name]}.webp` : null;
