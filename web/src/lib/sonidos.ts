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
export type TemaSonido = 'suave' | 'futurista';
const CLAVE_TEMA = 'clinica_tema_sonido';
export function temaSonido(): TemaSonido {
  return localStorage.getItem(CLAVE_TEMA) === 'futurista' ? 'futurista' : 'suave';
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

// ---------------- Sonidos del tema "Futurista" (originales, estilo consola retro) ----------------
function bip(c: AudioContext, freq: number, inicio: number, dur: number, vol: number, tipo: OscillatorType = 'square', hasta?: number) {
  const osc = c.createOscillator();
  const filtro = c.createBiquadFilter();
  const gain = c.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, inicio);
  if (hasta) osc.frequency.exponentialRampToValueAtTime(hasta, inicio + dur);
  filtro.type = 'lowpass';
  filtro.frequency.value = 3200;
  gain.gain.setValueAtTime(vol, inicio);
  gain.gain.setValueAtTime(vol, inicio + dur * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0008, inicio + dur);
  osc.connect(filtro);
  filtro.connect(gain);
  gain.connect(c.destination);
  osc.start(inicio);
  osc.stop(inicio + dur);
}

/** Chasquido de ruido filtrado: el "chk" metálico de las consolas. */
function ruido(c: AudioContext, inicio: number, dur: number, vol: number, frecuencia = 2500, q = 1.2) {
  const largo = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, largo, c.sampleRate);
  const datos = buffer.getChannelData(0);
  for (let i = 0; i < largo; i++) datos[i] = (Math.random() * 2 - 1) * (1 - i / largo);
  const src = c.createBufferSource();
  const filtro = c.createBiquadFilter();
  const gain = c.createGain();
  src.buffer = buffer;
  filtro.type = 'bandpass';
  filtro.frequency.value = frecuencia;
  filtro.Q.value = q;
  gain.gain.value = vol;
  src.connect(filtro);
  filtro.connect(gain);
  gain.connect(c.destination);
  src.start(inicio);
}

/** Tono "de computadora": onda cuadrada con un leve temblor (vibrato rápido). */
function zumbido(c: AudioContext, freq: number, inicio: number, dur: number, vol: number, tipo: OscillatorType = 'square') {
  const osc = c.createOscillator();
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  const gain = c.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, inicio);
  lfo.frequency.value = 38;
  lfoGain.gain.value = freq * 0.03;
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);
  gain.gain.setValueAtTime(vol, inicio);
  gain.gain.setValueAtTime(vol, inicio + dur * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0008, inicio + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(inicio); lfo.start(inicio);
  osc.stop(inicio + dur); lfo.stop(inicio + dur);
}

type Fx = (c: AudioContext, t: number) => void;
const FUTURISTA: Record<string, Fx> = {
  // Pasar el mouse: "tsk" de ruido muy corto + blip grave
  pasar: (c, t) => { ruido(c, t, 0.025, 0.25, 4200, 2); bip(c, 520, t, 0.03, 0.025); },
  // Clic: "chk-chk" metálico
  clic: (c, t) => { ruido(c, t, 0.03, 0.5, 2600, 1.5); ruido(c, t + 0.045, 0.035, 0.35, 1600, 1.5); bip(c, 140, t, 0.05, 0.05); },
  // Guardado: "bip-biiip" electrónico con temblor
  exito: (c, t) => { zumbido(c, 660, t, 0.09, 0.035); zumbido(c, 990, t + 0.11, 0.2, 0.035); },
  // Error: "acceso denegado" grave y áspero
  error: (c, t) => { zumbido(c, 110, t, 0.18, 0.06, 'sawtooth'); zumbido(c, 98, t + 0.2, 0.3, 0.06, 'sawtooth'); ruido(c, t, 0.15, 0.2, 400, 0.8); },
  estado: (c, t) => { ruido(c, t, 0.02, 0.3, 3000, 2); zumbido(c, 880, t + 0.02, 0.07, 0.03); zumbido(c, 1320, t + 0.1, 0.08, 0.03); },
  cancelado: (c, t) => { zumbido(c, 392, t, 0.12, 0.04); zumbido(c, 262, t + 0.14, 0.26, 0.04); },
  borrado: (c, t) => { bip(c, 900, t, 0.35, 0.05, 'sawtooth', 60); ruido(c, t + 0.05, 0.3, 0.25, 900, 0.7); },
  cobrado: (c, t) => { ruido(c, t, 0.03, 0.4, 3500, 2); zumbido(c, 1568, t + 0.03, 0.08, 0.035); zumbido(c, 2093, t + 0.12, 0.25, 0.035); zumbido(c, 2093, t + 0.4, 0.2, 0.012); },
  abrirInforme: (c, t) => { ruido(c, t, 0.12, 0.25, 1800, 0.9); bip(c, 300, t, 0.14, 0.03, 'square', 900); },
  archivoCargado: (c, t) => [523, 784, 1046].forEach((f, i) => zumbido(c, f, t + i * 0.06, 0.06, 0.03)),
  avisar: (c, t) => { bip(c, 200, t, 0.3, 0.035, 'sawtooth', 1800); ruido(c, t + 0.28, 0.04, 0.4, 3000, 2); },
  realizado: (c, t) => { zumbido(c, 587, t, 0.08, 0.04); zumbido(c, 880, t + 0.1, 0.16, 0.04); },
  informado: (c, t) => [392, 587, 784, 1175].forEach((f, i) => zumbido(c, f, t + i * 0.07, 0.1, 0.03)),
};

/** Cada sonido suena solo si el usuario no los apagó: primero el propio, si no el del tema elegido. */
function siActivo(id: string, suave: (c: AudioContext) => void) {
  return () => {
    if (!sonidoActivo()) return;
    const c = contexto();
    if (!c) return;
    if (tocarPropio(c, id)) return;
    const fx = temaSonido() === 'futurista' ? FUTURISTA[id] : undefined;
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
