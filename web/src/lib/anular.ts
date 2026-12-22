import { anularEstudio } from '../api/datos';
import { avisar, preguntar } from './dialogos';
import { Sonidos } from './sonidos';
import type { Estudio } from '../types';

/** Pide el motivo y anula el estudio (no se borra: queda registrado). Devuelve true si se anuló. */
export async function pedirAnulacion(e: Estudio, quien: { uid: string; nombre: string }): Promise<boolean> {
  const motivo = await preguntar(
    `Vas a anular el ${e.tipo} de ${e.pacienteNombre}. No se borra: queda en su registro como "Anulado", con tu nombre y el motivo.\n\n¿Por qué se anula?`,
    { titulo: 'Anular estudio', aceptar: 'Anular estudio', cancelar: 'Volver', peligro: true },
  );
  if (motivo === null) return false;
  if (!motivo.trim()) { await avisar('Para anular hay que escribir el motivo.'); return false; }
  await anularEstudio(e.id, motivo, quien);
  Sonidos.cancelado();
  return true;
}
