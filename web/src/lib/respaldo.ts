import { collection, getDocs, type DocumentData } from 'firebase/firestore';
import { armarXlsx, type Fila } from './xlsx';
import { db } from './firebase';
import { hoyLocal } from './fechas';

/**
 * Respaldo completo en un Excel (.xlsx), una hoja por tema. Solo lo puede bajar la administración
 * (las reglas de Firestore no dejan leer todo a nadie más). El plan gratuito no tiene copias
 * automáticas: por eso la app recuerda bajarlo una vez por semana.
 */

const CLAVE = 'cemecard_ultimo_respaldo';
export const DIAS_ENTRE_RESPALDOS = 7;

export function ultimoRespaldo(): string | null {
  return localStorage.getItem(CLAVE);
}

/** Días desde el último respaldo bajado en esta computadora (null = nunca). */
export function diasSinRespaldo(): number | null {
  const u = ultimoRespaldo();
  if (!u) return null;
  return Math.floor((Date.now() - new Date(u).getTime()) / 86_400_000);
}

export function hayQueRespaldar(): boolean {
  const d = diasSinRespaldo();
  return d === null || d >= DIAS_ENTRE_RESPALDOS;
}

async function leer(ruta: string): Promise<Fila[]> {
  const snap = await getDocs(collection(db, ruta));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }));
}

/** Lee todo, arma el Excel y lo descarga. Devuelve cuántos registros guardó. */
export async function descargarRespaldo(alAvanzar?: (texto: string) => void): Promise<number> {
  alAvanzar?.('Leyendo pacientes y turnos…');
  const [pacientes, turnos, estudios, documentos, historias, medicos, agendas, feriados, usuarios] = await Promise.all([
    leer('pacientes'), leer('turnos'), leer('estudios'), leer('documentos'), leer('historias'),
    leer('medicos'), leer('agendas'), leer('feriados'), leer('usuarios'),
  ]);
  alAvanzar?.('Leyendo evoluciones de las historias clínicas…');
  const evoluciones: Fila[] = [];
  for (let i = 0; i < historias.length; i += 20) {
    const lote = await Promise.all(historias.slice(i, i + 20).map(async (h) =>
      (await leer(`historias/${h.id}/evoluciones`)).map((ev) => ({ paciente: h.id, ...ev }))));
    lote.forEach((l) => evoluciones.push(...l));
  }
  alAvanzar?.('Armando el Excel…');
  const hojas = [
    { nombre: 'Información', filas: [{ id: 'Respaldo de CEMECARD', fecha: new Date().toLocaleString('es-AR'), aclaracion: 'Los archivos adjuntos de los estudios (PDF/imágenes) no se incluyen: quedan guardados en el sistema.' }] },
    { nombre: 'Pacientes', filas: pacientes },
    { nombre: 'Turnos y cobros', filas: turnos },
    { nombre: 'Estudios', filas: estudios },
    { nombre: 'Historias clínicas', filas: historias },
    { nombre: 'Evoluciones', filas: evoluciones },
    { nombre: 'Recetas y documentos', filas: documentos },
    { nombre: 'Profesionales', filas: medicos },
    { nombre: 'Horarios', filas: agendas },
    { nombre: 'Feriados', filas: feriados },
    { nombre: 'Usuarios del equipo', filas: usuarios },
  ];
  const datos = armarXlsx(hojas);
  const blob = new Blob([datos as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CEMECARD-respaldo-${hoyLocal()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  localStorage.setItem(CLAVE, new Date().toISOString());
  return hojas.reduce((s, h) => s + h.filas.length, 0) - 1;
}
