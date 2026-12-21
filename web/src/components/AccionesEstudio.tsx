import { CLINICA } from '../config/constants';
import { fechaConDia } from '../lib/fechas';
import { imprimirEstudio } from '../lib/imprimir';
import type { Estudio } from '../types';

/** Imprimir o descargar el informe de un estudio. */
export function AccionesEstudio({ estudio }: { estudio: Estudio }) {
  function descargarInforme() {
    const contenido =
      `${CLINICA.nombre.toUpperCase()} - ${CLINICA.direccion}\n` +
      `Fecha: ${fechaConDia(estudio.fecha)}\nPaciente: ${estudio.pacienteNombre} (DNI ${estudio.pacienteId})\n` +
      `Estudio: ${estudio.titulo} (${estudio.tipo})\nProfesional: ${estudio.profesional}\n` +
      `--------------------------------------------------\n${estudio.informe || 'Sin informe.'}\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenido], { type: 'text/plain;charset=utf-8' }));
    a.download = `Resultado_${estudio.titulo.replace(/\s+/g, '_')}_${estudio.fecha}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="fila-botones">
      <button type="button" className="btn btn-outline" onClick={() => imprimirEstudio(estudio)}>🖨️ Imprimir</button>
      <button type="button" className="btn-nav-pill btn-nav-solid" onClick={descargarInforme}>⬇️ Descargar informe</button>
    </div>
  );
}
