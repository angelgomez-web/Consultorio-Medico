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
  /** Clic: un "toc" corto al tocar cualquier botón, enlace u opción. */
  clic: siActivo((c) => {
    tono(c, 1200, c.currentTime, 0.05, 0.07, 'triangle');
    tono(c, 700, c.currentTime + 0.025, 0.06, 0.04, 'sine');
  }),
  /** Pasar el mouse por encima: un roce muy corto y bajito. */
  pasar: siActivo((c) => tono(c, 1320, c.currentTime, 0.06, 0.06, 'triangle')),
  /** Algo se guardó bien: dos notas que suben. */
  exito: siActivo((c) => {
    tono(c, 659.25, c.currentTime, 0.12, 0.09, 'triangle');
    tono(c, 987.77, c.currentTime + 0.08, 0.22, 0.09, 'triangle');
  }),
  /** Algo falló: dos notas graves que bajan. */
  error: siActivo((c) => {
    tono(c, 311.13, c.currentTime, 0.16, 0.1, 'square');
    tono(c, 233.08, c.currentTime + 0.14, 0.26, 0.09, 'square');
  }),
  /** Se borró algo: un barrido que cae. */
  borrado: siActivo((c) => barrido(c, 900, 180, c.currentTime, 0.32, 0.1)),
  /** Turno cancelado: una nota que se apaga. */
  cancelado: siActivo((c) => {
    tono(c, 523.25, c.currentTime, 0.12, 0.08, 'sine');
    tono(c, 392, c.currentTime + 0.1, 0.3, 0.08, 'sine');
  }),
  /** Cambio de estado de un turno: un "tic-tac" claro. */
  estado: siActivo((c) => {
    tono(c, 880, c.currentTime, 0.07, 0.08, 'triangle');
    tono(c, 1318.51, c.currentTime + 0.06, 0.12, 0.07, 'triangle');
  }),
  realizado() {
    if (!sonidoActivo()) return;
    const c = contexto();
    if (!c) return;
    tono(c, 523.25, c.currentTime, 0.14, 0.12, 'triangle');
    tono(c, 659.25, c.currentTime + 0.09, 0.2, 0.12, 'triangle');
  },
  informado() {
    if (!sonidoActivo()) return;
    const c = contexto();
    if (!c) return;
    [523.25, 659.25, 783.99].forEach((f, i) => tono(c, f, c.currentTime + i * 0.07, 0.35, 0.1));
  },
};

/**
 * Toque suave en cada botón de la intranet y del portal. Los botones que ya tienen
 * su propio sonido (data-sonido) no suenan dos veces. Se instala una sola vez.
 */
export function instalarSonidoDeBotones(): void {
  // El navegador no deja sonar nada hasta que la persona toca la página: al primer clic o tecla se habilita.
  const habilitar = () => { if (sonidoActivo()) contexto(); };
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
