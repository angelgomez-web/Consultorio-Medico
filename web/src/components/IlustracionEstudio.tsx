import type { ReactNode } from 'react';
import { estiloEstudio } from '../config/constants';

/**
 * Dibujo de cada tipo de estudio (SVG propio). Usa el color del estudio;
 * en gris cuando el paciente todavía no lo tiene (eso lo resuelve el CSS del contenedor).
 */
export function IlustracionEstudio({ tipo, tam = 72 }: { tipo: string; tam?: number }) {
  const { color, bg } = estiloEstudio(tipo);
  const dibujo = DIBUJOS[tipo] ?? DIBUJOS.Consulta;
  return (
    <svg width={tam} height={tam} viewBox="0 0 72 72" aria-hidden="true" focusable="false"
      fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="36" cy="36" r="34" fill={bg} stroke="none" />
      {dibujo(color)}
    </svg>
  );
}

const DIBUJOS: Record<string, (c: string) => ReactNode> = {
  // Estetoscopio
  Consulta: (c) => (
    <>
      <path d="M24 16v12a10 10 0 0 0 20 0V16" />
      <path d="M21 16h6M41 16h6" />
      <path d="M34 38v6a10 10 0 0 0 20 0v-4" />
      <circle cx="54" cy="36" r="4.5" fill="#fff" />
      <circle cx="54" cy="36" r="1.6" fill={c} stroke="none" />
    </>
  ),
  // Planilla con corazón y tilde
  'Riesgo Quirúrgico': (c) => (
    <>
      <rect x="20" y="14" width="32" height="44" rx="4" fill="#fff" />
      <rect x="28" y="10" width="16" height="8" rx="2.5" fill={c} stroke="none" />
      <path d="M36 37.5c-5-3.2-8-6-8-9.2a4 4 0 0 1 8-1.6 4 4 0 0 1 8 1.6c0 3.2-3 6-8 9.2z" fill={c} stroke="none" />
      <path d="M27 46h18M27 51h11" strokeWidth={2.2} />
      <path d="M41 50l3 3 6-7" strokeWidth={2.8} />
    </>
  ),
  // Monitor con trazado de electrocardiograma
  ECG: () => (
    <>
      <rect x="13" y="18" width="46" height="32" rx="4" fill="#fff" />
      <path d="M17 36h9l3-7 4 14 4-19 4 15 2-3h12" strokeWidth={2.4} />
      <path d="M30 56h12M36 50v6" />
    </>
  ),
  // Corazón con ondas de ultrasonido
  EcoDoppler: (c) => (
    <>
      <path d="M32 52c-10-6.5-16-12-16-18.5a8 8 0 0 1 16-3.2 8 8 0 0 1 16 3.2C48 40 42 45.5 32 52z" fill="#fff" />
      <path d="M26 35h4l2-4 3 8 2-4h4" strokeWidth={2.2} />
      <path d="M52 26a10 10 0 0 1 0 16" opacity={0.85} />
      <path d="M57 21a17 17 0 0 1 0 26" opacity={0.55} />
      <circle cx="49" cy="34" r="1.2" fill={c} stroke="none" />
    </>
  ),
  // Perfil de cabeza y cuello con las carótidas
  'Vasos del Cuello': (c) => (
    <>
      <path d="M30 58v-9c-6-2-10-8-10-16a16 16 0 0 1 32 0c0 3-1 5-3 7l2 5-4 1v3c0 2-2 3-4 3h-3v6" fill="#fff" />
      <path d="M33 58c0-6 2-10 5-14s4-8 3-12" stroke={c} strokeWidth={3.2} />
      <path d="M38 58c0-5 2-8 4-11" stroke="#ef4444" strokeWidth={2.6} />
    </>
  ),
  // Piernas con la vena marcada
  'Eco de Miembros Inferiores': () => (
    <>
      <path d="M25 12c-1 10-2 20-1 30s1 14-1 18h7c1-6 1-12 2-20l2-28" fill="#fff" />
      <path d="M47 12c1 10 2 20 1 30s-1 14 1 18h-7c-1-6-1-12-2-20l-2-28" fill="#fff" />
      <path d="M28 18c1 8-1 14 0 22s1 12 0 16" stroke="#ef4444" strokeWidth={2.4} />
      <path d="M44 18c-1 8 1 14 0 22s-1 12 0 16" stroke="#3b82f6" strokeWidth={2.4} />
    </>
  ),
  // Grabador Holter con correa y trazado
  Holter: (c) => (
    <>
      <path d="M14 22c8-6 36-6 44 0" strokeWidth={3} />
      <rect x="22" y="26" width="28" height="30" rx="5" fill="#fff" />
      <rect x="26" y="30" width="20" height="11" rx="2" fill={c} stroke="none" opacity={0.15} />
      <path d="M27 36h4l2-4 3 7 2-3h7" strokeWidth={2} />
      <circle cx="31" cy="49" r="2.4" fill={c} stroke="none" />
      <circle cx="41" cy="49" r="2.4" />
      <path d="M50 44c4 0 6 2 6 6" strokeWidth={2} />
    </>
  ),
  // Manguito con reloj de presión
  Presurometría: (c) => (
    <>
      <rect x="10" y="24" width="30" height="20" rx="6" fill="#fff" />
      <path d="M16 30v8M22 30v8M28 30v8" strokeWidth={2} opacity={0.6} />
      <path d="M40 34h6" />
      <circle cx="52" cy="34" r="10" fill="#fff" />
      <path d="M52 34l4-5" strokeWidth={2.4} />
      <circle cx="52" cy="34" r="1.6" fill={c} stroke="none" />
      <path d="M22 44c0 6 4 10 10 12" strokeWidth={2} />
      <ellipse cx="34" cy="57" rx="4" ry="3" fill={c} stroke="none" />
    </>
  ),
  // Persona corriendo en la cinta
  Ergometría: (c) => (
    <>
      <circle cx="40" cy="15" r="4.5" fill={c} stroke="none" />
      <path d="M38 21l-5 12 7 6-2 9" />
      <path d="M33 33l-7 4-4 7" />
      <path d="M37 24l8 5 6-3" />
      <path d="M36 24l-7 1-4 6" />
      <path d="M12 52h44l4-6" strokeWidth={3} />
      <circle cx="16" cy="56" r="2.5" fill="#fff" />
      <circle cx="52" cy="56" r="2.5" fill="#fff" />
    </>
  ),
};
