// Sonidos cortos de la app: un toque suave en cada botón y uno propio para cada cambio real
// (guardar, error, borrar, cancelar, cobrar, avisar...). Se apagan con el botón "Sonido".
const CLAVE_SONIDO = 'clinica_sonido_estudios';

export function sonidoActivo(): boolean {
  return localStorage.getItem(CLAVE_SONIDO) !== 'off';
}

export function guardarSonido(activo: boolean): void {
  localStorage.setItem(CLAVE_SONIDO, activo ? 'on' : 'off');
}
let ctx: AudioContext | null = null;

function contexto(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx?.state === 'suspended') void ctx.resume();
  return ctx;
}

function tono(c: AudioContext, freq: number, inicio: number, dur: number, vol: number, tipo: OscillatorType = 'sine') {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, inicio);
  gain.gain.setValueAtTime(vol, inicio);
  gain.gain.exponentialRampToValueAtTime(0.001, inicio + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(inicio);
  osc.stop(inicio + dur);
}

function barrido(c: AudioContext, desde: number, hasta: number, inicio: number, dur: number, vol: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(desde, inicio);
  osc.frequency.exponentialRampToValueAtTime(hasta, inicio + dur);
  gain.gain.setValueAtTime(0.001, inicio);
  gain.gain.exponentialRampToValueAtTime(vol, inicio + dur * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.001, inicio + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(inicio);
  osc.stop(inicio + dur);
}

// ---------------- Tema y sonidos propios ----------------
export type TemaSonido = 'suave' | 'clinica';
const CLAVE_TEMA = 'clinica_tema_sonido';
export function temaSonido(): TemaSonido {
  // 'futurista' era el tema anterior (se reemplazó por 'clinica').
  const t = localStorage.getItem(CLAVE_TEMA);
  return t === 'clinica' || t === 'futurista' ? 'clinica' : 'suave';
}
export function guardarTemaSonido(t: TemaSonido): void {
  localStorage.setItem(CLAVE_TEMA, t);
}

/** Acciones a las que se les puede poner un sonido propio (archivo de audio). */
export const SONIDOS_PERSONALIZABLES = [
  { id: 'pasar', nombre: 'Pasar el mouse' },
  { id: 'clic', nombre: 'Clic' },
  { id: 'exito', nombre: 'Guardado / listo' },
  { id: 'error', nombre: 'Error' },
  { id: 'estado', nombre: 'Cambio de estado' },
  { id: 'cancelado', nombre: 'Turno cancelado' },
  { id: 'borrado', nombre: 'Borrar' },
  { id: 'cobrado', nombre: 'Cobrado' },
] as const;
export type SonidoPersonalizable = (typeof SONIDOS_PERSONALIZABLES)[number]['id'];

// Los archivos propios se guardan solo en esta computadora (IndexedDB del navegador).
const BASE = 'cemecard-sonidos';
function abrirBase(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('archivos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
async function operar<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await abrirBase();
  return new Promise((ok, mal) => {
    const r = f(db.transaction('archivos', modo).objectStore('archivos'));
    r.onsuccess = () => ok(r.result as T);
    r.onerror = () => mal(r.error);
  });
}

const propios = new Map<string, AudioBuffer>();
let propiosCargados = false;

async function decodificar(datos: ArrayBuffer): Promise<AudioBuffer> {
  const c = contexto();
  if (!c) throw new Error('Este navegador no reproduce audio.');
  return c.decodeAudioData(datos.slice(0));
}

/** Carga en memoria los sonidos propios guardados (se llama al habilitar el audio). */
async function cargarPropios(): Promise<void> {
  if (propiosCargados || typeof indexedDB === 'undefined') return;
  propiosCargados = true;
  try {
    const claves = await operar<IDBValidKey[]>('readonly', (s) => s.getAllKeys());
    for (const k of claves) {
      const datos = await operar<ArrayBuffer>('readonly', (s) => s.get(k));
      try { propios.set(String(k), await decodificar(datos)); } catch { /* archivo dañado: se ignora */ }
    }
  } catch { /* sin IndexedDB: solo los sonidos del tema */ }
}

export async function sonidosPropiosGuardados(): Promise<string[]> {
  await cargarPropios();
  return [...propios.keys()];
}

export async function guardarSonidoPropio(id: SonidoPersonalizable, archivo: File): Promise<void> {
  if (archivo.size > 1_000_000) throw new Error('El archivo es muy grande: usá uno de menos de 1 MB (un sonido corto).');
  const datos = await archivo.arrayBuffer();
  let buffer: AudioBuffer;
  try { buffer = await decodificar(datos); } catch { throw new Error('No se pudo leer ese audio. Probá con un .wav o .mp3.'); }
  if (buffer.duration > 4) throw new Error('El sonido dura más de 4 segundos: usá uno más corto.');
  await operar('readwrite', (s) => s.put(datos, id));
  propios.set(id, buffer);
}

export async function quitarSonidoPropio(id: SonidoPersonalizable): Promise<void> {
  await operar('readwrite', (s) => s.delete(id));
  propios.delete(id);
}

function tocarPropio(c: AudioContext, id: string): boolean {
  const b = propios.get(id);
  if (!b) return false;
  const src = c.createBufferSource();
  const gain = c.createGain();
  gain.gain.value = 0.8;
  src.buffer = b;
  src.connect(gain);
  gain.connect(c.destination);
  src.start();
  return true;
}

// ---------------- Tema "Clínica": campanas de cristal suaves con un poco de sala ----------------
// Sonidos originales, sinusoidales con ataque suave y una cola de reverberación corta:
// presentes pero discretos, como los de un equipo médico moderno.
let sala: { entrada: GainNode } | null = null;

/** Reverberación corta generada (sin archivos): da "aire" y sensación de calidad. */
function reverb(c: AudioContext): GainNode {
  if (sala) return sala.entrada;
  const largo = Math.floor(c.sampleRate * 1.1);
  const impulso = c.createBuffer(2, largo, c.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const d = impulso.getChannelData(canal);
    for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 3.2);
  }
  const conv = c.createConvolver();
  conv.buffer = impulso;
  const entrada = c.createGain();
  entrada.gain.value = 0.22;
  const brillo = c.createBiquadFilter();
  brillo.type = 'lowpass';
  brillo.frequency.value = 5200;
  entrada.connect(conv);
  conv.connect(brillo);
  brillo.connect(c.destination);
  sala = { entrada };
  return entrada;
}

/** Nota tipo campana: fundamental + armónico tenue, ataque suave y caída natural. */
function campana(c: AudioContext, freq: number, inicio: number, dur: number, vol: number, brillo = 0.18) {
  const salida = c.createGain();
  salida.gain.setValueAtTime(0.0001, inicio);
  salida.gain.exponentialRampToValueAtTime(vol, inicio + 0.008);
  salida.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);
  salida.connect(c.destination);
  salida.connect(reverb(c));
  [[1, 1], [2.01, brillo], [3.98, brillo * 0.35]].forEach(([mult, nivel]) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * mult, inicio);
    g.gain.value = nivel;
    osc.connect(g);
    g.connect(salida);
    osc.start(inicio);
    osc.stop(inicio + dur + 0.05);
  });
}

/** Toque seco y redondo (madera suave), para clics. */
function toque(c: AudioContext, freq: number, inicio: number, vol: number) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, inicio);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.62, inicio + 0.05);
  g.gain.setValueAtTime(0.0001, inicio);
  g.gain.exponentialRampToValueAtTime(vol, inicio + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.07);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(inicio);
  osc.stop(inicio + 0.08);
}

/** Soplo de aire filtrado (para borrar, abrir paneles). */
function soplo(c: AudioContext, inicio: number, dur: number, vol: number, desde: number, hasta: number) {
  const largo = Math.floor(c.sampleRate * dur);
  const b = c.createBuffer(1, largo, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < largo; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  const filtro = c.createBiquadFilter();
  const g = c.createGain();
  src.buffer = b;
  filtro.type = 'lowpass';
  filtro.frequency.setValueAtTime(desde, inicio);
  filtro.frequency.exponentialRampToValueAtTime(hasta, inicio + dur);
  g.gain.setValueAtTime(0.0001, inicio);
  g.gain.exponentialRampToValueAtTime(vol, inicio + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);
  src.connect(filtro);
  filtro.connect(g);
  g.connect(c.destination);
  g.connect(reverb(c));
  src.start(inicio);
}

type Fx = (c: AudioContext, t: number) => void;
// Notas (Hz): A4 440 · C5 523 · D5 587 · E5 659 · G5 784 · A5 880 · B5 988 · C6 1047 · D6 1175 · E6 1319 · G6 1568
const CLINICA: Record<string, Fx> = {
  pasar: (c, t) => campana(c, 1568, t, 0.12, 0.018, 0.08),
  clic: (c, t) => { toque(c, 1100, t, 0.09); campana(c, 2093, t + 0.005, 0.09, 0.012, 0.05); },
  exito: (c, t) => { campana(c, 784, t, 0.55, 0.07); campana(c, 1175, t + 0.09, 0.8, 0.065); },
  error: (c, t) => { campana(c, 440, t, 0.35, 0.08, 0.1); campana(c, 349, t + 0.16, 0.55, 0.08, 0.1); },
  estado: (c, t) => { campana(c, 988, t, 0.35, 0.05); campana(c, 1319, t + 0.07, 0.45, 0.045); },
  cancelado: (c, t) => { campana(c, 659, t, 0.4, 0.06); campana(c, 523, t + 0.12, 0.7, 0.055); },
  borrado: (c, t) => { soplo(c, t, 0.35, 0.09, 3500, 300); campana(c, 392, t + 0.05, 0.5, 0.04, 0.06); },
  cobrado: (c, t) => [1047, 1319, 1568, 2093].forEach((f, i) => campana(c, f, t + i * 0.075, 0.9 - i * 0.1, 0.055)),
  abrirInforme: (c, t) => { soplo(c, t, 0.22, 0.05, 600, 4000); campana(c, 1175, t + 0.12, 0.4, 0.04); },
  archivoCargado: (c, t) => { campana(c, 880, t, 0.35, 0.05); campana(c, 1319, t + 0.08, 0.5, 0.05); },
  avisar: (c, t) => [784, 988, 1175, 1568].forEach((f, i) => campana(c, f, t + i * 0.06, 0.5, 0.045)),
  realizado: (c, t) => { campana(c, 659, t, 0.45, 0.065); campana(c, 988, t + 0.09, 0.6, 0.06); },
  informado: (c, t) => [523, 659, 784, 1047].forEach((f, i) => campana(c, f, t + i * 0.08, 1.1, 0.055)),
};

/** Cada sonido suena solo si el usuario no los apagó: primero el propio, si no el del tema elegido. */
function siActivo(id: string, suave: (c: AudioContext) => void) {
  return () => {
    if (!sonidoActivo()) return;
    const c = contexto();
    if (!c) return;
    if (tocarPropio(c, id)) return;
    const fx = temaSonido() === 'clinica' ? CLINICA[id] : undefined;
    if (fx) fx(c, c.currentTime); else suave(c);
  };
}

export const Sonidos = {
  /** Abrir "Cargar informe": dos toques suaves, como pasar una hoja. */
  abrirInforme: siActivo('abrirInforme', (c) => {
    tono(c, 880, c.currentTime, 0.08, 0.07, 'sine');
    tono(c, 1174.66, c.currentTime + 0.06, 0.1, 0.06, 'sine');
  }),
  /** Archivo elegido: un "pop" que sube. */
  archivoCargado: siActivo('archivoCargado', (c) => {
    barrido(c, 300, 900, c.currentTime, 0.18, 0.12);
    tono(c, 1318.51, c.currentTime + 0.15, 0.12, 0.05, 'triangle');
  }),
  /** Avisar al paciente: un "envío" ascendente. */
  avisar: siActivo('avisar', (c) => {
    barrido(c, 500, 1600, c.currentTime, 0.28, 0.1);
    [783.99, 1046.5].forEach((f, i) => tono(c, f, c.currentTime + 0.22 + i * 0.09, 0.18, 0.07, 'triangle'));
  }),
  /** Cobro registrado: un "cha-ching" de caja. */
  cobrado: siActivo('cobrado', (c) => {
    tono(c, 1567.98, c.currentTime, 0.06, 0.08, 'square');
    tono(c, 2093, c.currentTime + 0.07, 0.3, 0.07, 'triangle');
    tono(c, 2637.02, c.currentTime + 0.1, 0.35, 0.05, 'sine');
  }),
  /** Clic: un "toc" corto al tocar cualquier botón, enlace u opción. */
  clic: siActivo('clic', (c) => {
    tono(c, 1200, c.currentTime, 0.05, 0.07, 'triangle');
    tono(c, 700, c.currentTime + 0.025, 0.06, 0.04, 'sine');
  }),
  /** Pasar el mouse por encima: un roce muy corto. */
  pasar: siActivo('pasar', (c) => tono(c, 1320, c.currentTime, 0.06, 0.06, 'triangle')),
  /** Algo se guardó bien: dos notas que suben. */
  exito: siActivo('exito', (c) => {
    tono(c, 659.25, c.currentTime, 0.12, 0.09, 'triangle');
    tono(c, 987.77, c.currentTime + 0.08, 0.22, 0.09, 'triangle');
  }),
  /** Algo falló: dos notas graves que bajan. */
  error: siActivo('error', (c) => {
    tono(c, 311.13, c.currentTime, 0.16, 0.1, 'square');
    tono(c, 233.08, c.currentTime + 0.14, 0.26, 0.09, 'square');
  }),
  /** Se borró algo: un barrido que cae. */
  borrado: siActivo('borrado', (c) => barrido(c, 900, 180, c.currentTime, 0.32, 0.1)),
  /** Turno cancelado: una nota que se apaga. */
  cancelado: siActivo('cancelado', (c) => {
    tono(c, 523.25, c.currentTime, 0.12, 0.08, 'sine');
    tono(c, 392, c.currentTime + 0.1, 0.3, 0.08, 'sine');
  }),
  /** Cambio de estado de un turno: un "tic-tac" claro. */
  estado: siActivo('estado', (c) => {
    tono(c, 880, c.currentTime, 0.07, 0.08, 'triangle');
    tono(c, 1318.51, c.currentTime + 0.06, 0.12, 0.07, 'triangle');
  }),
  realizado: siActivo('realizado', (c) => {
    tono(c, 523.25, c.currentTime, 0.14, 0.12, 'triangle');
    tono(c, 659.25, c.currentTime + 0.09, 0.2, 0.12, 'triangle');
  }),
  informado: siActivo('informado', (c) => {
    [523.25, 659.25, 783.99].forEach((f, i) => tono(c, f, c.currentTime + i * 0.07, 0.35, 0.1));
  }),
};

/**
 * Toque suave en cada botón de la intranet y del portal. Los botones que ya tienen
 * su propio sonido (data-sonido) no suenan dos veces. Se instala una sola vez.
 */
export function instalarSonidoDeBotones(): void {
  // El navegador no deja sonar nada hasta que la persona toca la página: al primer clic o tecla se habilita.
  const habilitar = () => { if (sonidoActivo()) { contexto(); void cargarPropios(); } };
  document.addEventListener('pointerdown', habilitar, { capture: true });
  document.addEventListener('keydown', habilitar, { capture: true });

  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement | null)?.closest('button, a, summary, select, input[type="checkbox"], input[type="radio"], .side-nav-btn, .cuadro-dato, .mapa-estudio');
    if (!el || el.hasAttribute('data-sonido') || (el as HTMLButtonElement).disabled) return;
    if (!/^\/(intranet|portal)/.test(location.pathname)) return;
    Sonidos.clic();
  }, { capture: true });

  // Al pasar el mouse (solo con mouse, no con el dedo) por botones, enlaces, menú y tarjetas tocables.
  let ultimo: Element | null = null;
  let ultimaVez = 0;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!/^\/(intranet|portal)/.test(location.pathname)) return;
    const el = (e.target as HTMLElement | null)?.closest('button:not(:disabled), a, summary, select, input:not([type="hidden"]):not(:disabled), textarea, label:has(input), [role="button"], [role="tab"], .chip, .side-nav-btn, .cuadro-dato, .mapa-estudio, tbody tr, .card');
    if (!el || el === ultimo) return;
    ultimo = el;
    const ahora = performance.now();
    if (ahora - ultimaVez < 90) return; // al barrer rápido con el mouse no se amontonan
    ultimaVez = ahora;
    Sonidos.pasar();
  });
  document.addEventListener('pointerout', (e) => {
    const el = (e.target as HTMLElement | null)?.closest('*');
    if (el && ultimo && !ultimo.contains(e.relatedTarget as Node | null)) ultimo = null;
  });
}
