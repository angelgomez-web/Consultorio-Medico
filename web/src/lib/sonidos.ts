// Sonidos cortos para el seguimiento de estudios (se pueden apagar).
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

export const Sonidos = {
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
