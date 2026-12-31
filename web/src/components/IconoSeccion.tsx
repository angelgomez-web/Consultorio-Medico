import type { ReactNode } from 'react';

/** Íconos de línea (mismo trazo y tamaño) para las tarjetas del Inicio. */
const TRAZOS: Record<string, ReactNode> = {
  turnos: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  pacientes: <><circle cx="9" cy="7" r="4" /><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85" /></>,
  estudios: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  documentos: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  estadisticas: <path d="M18 20V10M12 20V4M6 20v-6" />,
  horarios: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  feriados: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M10 14l4 4M14 14l-4 4" /></>,
  galeria: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></>,
  telemedicina: <><rect x="2" y="6" width="14" height="12" rx="2" /><path d="M22 8l-6 4 6 4V8z" /></>,
  equipo: <><circle cx="11" cy="8" r="4" /><path d="M4 21v-1a7 7 0 0 1 14 0v1M20 6v6M17 9h6" /></>,
};

export function IconoSeccion({ ruta }: { ruta: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TRAZOS[ruta] ?? <circle cx="12" cy="12" r="9" />}
    </svg>
  );
}
