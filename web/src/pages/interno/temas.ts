import { useSyncExternalStore } from 'react';

export const TEMAS = [
  { id: 'clinico', nombre: '🏥 Clínico', fondo: '#f8fafc' },
  { id: 'rosa', nombre: '🩹 Rosa médico', fondo: 'radial-gradient(#fda4af 1px, transparent 1px) 0 0 / 26px 26px, linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)' },
  { id: 'celeste', nombre: '🩺 Celeste', fondo: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)' },
  { id: 'naranja', nombre: '🧡 Naranja cálido', fondo: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)' },
  { id: 'verde', nombre: '🌿 Verde plantitas', fondo: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)' },
  { id: 'ergo', nombre: '🏃‍♀️ Ergometría / Cardio', fondo: 'linear-gradient(rgba(255,255,255,0.88), rgba(255,255,255,0.92)), url("https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1600&q=80") center/cover fixed' },
  { id: 'dra', nombre: '👩‍⚕️ Dra. atendiendo', fondo: 'linear-gradient(rgba(255,255,255,0.88), rgba(255,255,255,0.92)), url("https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=1600&q=80") center/cover fixed' },
];

const CLAVE = 'clinica_tema_intranet';
const oyentes = new Set<() => void>();

function leer(): string {
  return localStorage.getItem(CLAVE) ?? 'clinico';
}

export function useTema() {
  const id = useSyncExternalStore(
    (cb) => { oyentes.add(cb); return () => oyentes.delete(cb); },
    leer,
  );
  const tema = TEMAS.find((t) => t.id === id) ?? TEMAS[0];
  const elegir = (nuevo: string) => {
    localStorage.setItem(CLAVE, nuevo);
    oyentes.forEach((cb) => cb());
  };
  return { tema, elegir };
}
