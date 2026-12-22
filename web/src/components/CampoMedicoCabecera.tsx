import { useId } from 'react';
import { normalizar } from '../lib/texto';
import type { Medico } from '../types';
import { Campo } from './ui';

/**
 * Médico de cabecera: texto libre (muchos pacientes vienen de otros consultorios).
 * Sugiere a los profesionales del centro, pero se puede escribir cualquier nombre.
 */
export function CampoMedicoCabecera({ valor, alCambiar, medicos, etiqueta = 'Médico de cabecera' }: {
  valor: string;
  alCambiar: (texto: string) => void;
  medicos: Medico[];
  etiqueta?: string;
}) {
  const idLista = useId();
  return (
    <Campo etiqueta={etiqueta} ayuda="Escribí el nombre, aunque sea de otro consultorio.">
      <input value={valor} onChange={(e) => alCambiar(e.target.value)} list={idLista} maxLength={120} placeholder="Ej: Dr. Pérez (Clínica X)" />
      <datalist id={idLista}>{medicos.map((m) => <option key={m.id} value={m.nombre} />)}</datalist>
    </Campo>
  );
}

/** Si lo escrito coincide con un profesional del centro, su id (para vincularlo); si no, ''. */
export function idMedicoPorNombre(texto: string, medicos: Medico[]): string {
  const t = normalizar(texto.trim());
  return t ? medicos.find((m) => normalizar(m.nombre) === t)?.id ?? '' : '';
}

/** Texto a mostrar: lo escrito, o el nombre del profesional del centro si solo hay id (fichas viejas). */
export function textoMedicoCabecera(p: { medicoCabecera?: string; medicoCabeceraId?: string }, medicos: Medico[]): string {
  return p.medicoCabecera ?? (p.medicoCabeceraId ? medicos.find((m) => m.id === p.medicoCabeceraId)?.nombre ?? '' : '');
}
