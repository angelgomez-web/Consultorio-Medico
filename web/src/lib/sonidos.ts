// Sonidos cortos para el seguimiento de estudios (se pueden apagar con el botón "Sonido").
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

/** Cada sonido suena solo si el usuario no los apagó. */
function siActivo(f: (c: AudioContext) => void) {
  return () => {
    if (!sonidoActivo()) return;
    const c = contexto();
    if (c) f(c);
  };
}

export const Sonidos = {
  /** Abrir "Cargar informe": dos toques suaves, como pasar una hoja. */
  abrirInforme: siActivo((c) => {
    tono(c, 880, c.currentTime, 0.08, 0.07, 'sine');
    tono(c, 1174.66, c.currentTime + 0.06, 0.1, 0.06, 'sine');
  }),
  /** Archivo elegido: un "pop" que sube. */
  archivoCargado: siActivo((c) => {
    barrido(c, 300, 900, c.currentTime, 0.18, 0.12);
    tono(c, 1318.51, c.currentTime + 0.15, 0.12, 0.05, 'triangle');
  }),
  /** Avisar al paciente: un "envío" ascendente. */
  avisar: siActivo((c) => {
    barrido(c, 500, 1600, c.currentTime, 0.28, 0.1);
    [783.99, 1046.5].forEach((f, i) => tono(c, f, c.currentTime + 0.22 + i * 0.09, 0.18, 0.07, 'triangle'));
  }),
  /** Cobro registrado: un "cha-ching" de caja. */
  cobrado: siActivo((c) => {
    tono(c, 1567.98, c.currentTime, 0.06, 0.08, 'square');
    tono(c, 2093, c.currentTime + 0.07, 0.3, 0.07, 'triangle');
    tono(c, 2637.02, c.currentTime + 0.1, 0.35, 0.05, 'sine');
  }),
  realizado() {
    const c = contexto();
    if (!c) return;
    tono(c, 523.25, c.currentTime, 0.14, 0.12, 'triangle');
    tono(c, 659.25, c.currentTime + 0.09, 0.2, 0.12, 'triangle');
  },
  informado() {
    const c = contexto();
    if (!c) return;
    [523.25, 659.25, 783.99].forEach((f, i) => tono(c, f, c.currentTime + i * 0.07, 0.35, 0.1));
  },
};
