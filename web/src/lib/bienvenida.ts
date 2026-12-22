/**
 * Bienvenida por voz al entrar a la intranet: una secuencia electrónica de "encendido"
 * y una voz sintética (las voces del sistema, sin servicios externos) con el resumen del día.
 * Suena una vez por día y por usuario en cada computadora. Se apaga en "Apariencia y sonidos".
 */
import { sonidoActivo } from './sonidos';

const CLAVE = 'cemecard-bienvenida-voz';

export function bienvenidaActiva(): boolean {
  try { return localStorage.getItem(CLAVE) !== 'no'; } catch { return true; }
}
export function guardarBienvenida(activa: boolean): void {
  try { localStorage.setItem(CLAVE, activa ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
}

const RECIEN = 'cemecard-recien-ingreso';

/** Se llama al iniciar sesión con usuario y contraseña: la próxima pantalla da la bienvenida. */
export function marcarInicioDeSesion(): void {
  try { sessionStorage.setItem(RECIEN, '1'); } catch { /* sin almacenamiento */ }
}
function recienIngreso(): boolean {
  try { const si = sessionStorage.getItem(RECIEN) === '1'; sessionStorage.removeItem(RECIEN); return si; } catch { return false; }
}

/** "Encendido": barrido grave que sube, pulsos de datos y un acorde limpio. */
function encendido(): number {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return 0;
  const c = new Ctx();
  const t = c.currentTime + 0.05;
  const salida = c.createGain();
  salida.gain.value = 0.22;
  salida.connect(c.destination);
  const voz = (tipo: OscillatorType, f0: number, f1: number, ini: number, dur: number, vol: number) => {
    const o = c.createOscillator();
    const g = c.createGain();
    const filtro = c.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.setValueAtTime(600, ini);
    filtro.frequency.exponentialRampToValueAtTime(5000, ini + dur);
    o.type = tipo;
    o.frequency.setValueAtTime(f0, ini);
    o.frequency.exponentialRampToValueAtTime(f1, ini + dur);
    g.gain.setValueAtTime(0.0001, ini);
    g.gain.exponentialRampToValueAtTime(vol, ini + Math.min(0.08, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, ini + dur);
    o.connect(filtro).connect(g).connect(salida);
    o.start(ini);
    o.stop(ini + dur + 0.05);
  };
  voz('sawtooth', 55, 220, t, 0.9, 0.5);           // barrido de arranque
  voz('sine', 110, 440, t, 0.9, 0.35);
  [0, 1, 2, 3, 4].forEach((i) => voz('square', 1400 + i * 260, 1500 + i * 260, t + 0.75 + i * 0.07, 0.05, 0.12)); // pulsos de datos
  [523.25, 783.99, 1046.5].forEach((f, i) => voz('triangle', f, f, t + 1.15 + i * 0.04, 1.1, 0.22)); // acorde listo
  setTimeout(() => void c.close(), 3000);
  return 1500;
}

function elegirVoz(): SpeechSynthesisVoice | null {
  const voces = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es'));
  const puntaje = (v: SpeechSynthesisVoice) =>
    (/natural|online|neural/i.test(v.name) ? 10 : 0)
    + (/es-ar/i.test(v.lang) ? 5 : /es-(419|mx|us|uy|cl|co)/i.test(v.lang) ? 3 : 0);
  return voces.sort((a, b) => puntaje(b) - puntaje(a))[0] ?? null;
}

function saludoDelMomento(): string {
  const h = new Date().getHours();
  return h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

export function textoBienvenida(nombre: string, resumen: string[], rol?: string | null): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? '';
  // Administración: el analista del sistema.
  const saludo = rol === 'ADMIN' ? 'Bienvenido, Analista.' : `${saludoDelMomento()}, ${primero}.`;
  return [saludo, 'Sistema CEMECARD en línea.', ...resumen, 'Que tengas una excelente jornada.'].join(' ');
}

/** Hablar ya (por ejemplo, el botón "Probar"). */
export function decir(texto: string): void {
  if (!('speechSynthesis' in window)) return;
  const espera = encendido();
  const hablar = () => {
    const u = new SpeechSynthesisUtterance(texto);
    const v = elegirVoz();
    if (v) u.voice = v;
    u.lang = v?.lang ?? 'es-AR';
    u.rate = 1.02;
    u.pitch = 0.85;   // un poco más grave: tono de asistente
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };
  setTimeout(() => {
    if (speechSynthesis.getVoices().length) hablar();
    else speechSynthesis.addEventListener('voiceschanged', hablar, { once: true });
  }, espera);
}

/**
 * Solo justo después de iniciar sesión (no al recargar la página). Los navegadores no dejan sonar
 * sin un toque previo: si se bloquea, suena con el primer clic o tecla.
 */
export function bienvenidaAlIngresar(texto: () => Promise<string>): void {
  if (!recienIngreso() || !bienvenidaActiva() || !sonidoActivo() || !('speechSynthesis' in window)) return;
  let hecho = false;
  const lanzar = async () => {
    if (hecho) return;
    hecho = true;
    quitar();
    decir(await texto().catch(() => textoBienvenida('', [])));
  };
  const alGesto = () => void lanzar();
  const quitar = () => { removeEventListener('pointerdown', alGesto, true); removeEventListener('keydown', alGesto, true); };
  const activo = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive;
  if (activo) void lanzar();
  else { addEventListener('pointerdown', alGesto, true); addEventListener('keydown', alGesto, true); }
}

/** "Apagado": acorde que baja y se apaga. */
function apagado(): void {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  const c = new Ctx();
  const t = c.currentTime + 0.05;
  [1046.5, 783.99, 523.25].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t + i * 0.12);
    o.frequency.exponentialRampToValueAtTime(f / 2, t + i * 0.12 + 0.6);
    g.gain.setValueAtTime(0.0001, t + i * 0.12);
    g.gain.exponentialRampToValueAtTime(0.05, t + i * 0.12 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.6);
    o.connect(g).connect(c.destination);
    o.start(t + i * 0.12);
    o.stop(t + i * 0.12 + 0.7);
  });
  setTimeout(() => void c.close(), 1500);
}

export function textoDespedida(nombre: string, rol?: string | null): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? '';
  return `${rol === 'ADMIN' ? 'Hasta luego, Analista.' : `Hasta luego, ${primero}.`} Cerrando sesión.`;
}

/** Despedirse y recién después cerrar la sesión (máximo unos segundos, por si la voz no arranca). */
export function despedida(texto: string): Promise<void> {
  if (!bienvenidaActiva() || !sonidoActivo() || !('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((listo) => {
    let terminado = false;
    const fin = () => { if (!terminado) { terminado = true; listo(); } };
    setTimeout(fin, 6000);
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      const v = elegirVoz();
      if (v) u.voice = v;
      u.lang = v?.lang ?? 'es-AR';
      u.rate = 1.02;
      u.pitch = 0.85;
      u.onend = () => { apagado(); setTimeout(fin, 700); };
      u.onerror = fin;
      speechSynthesis.speak(u);
    } catch { fin(); }
  });
}
