/**
 * Archivo del informe de un estudio (PDF o imagen), guardado dentro de Firestore en pedazos,
 * porque el plan gratuito no incluye Storage. Cada pedazo es estudios/{id}/partes/{version}_{n}
 * y lo protegen las mismas reglas que al estudio.
 */
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { Estudio } from '../types';

export const MAX_MB_ARCHIVO = 5;
export const ACEPTA_ARCHIVO = 'application/pdf,image/png,image/jpeg,image/webp';
const TAM_PARTE = 900_000; // caracteres base64 por pedazo (Firestore admite hasta 1 MB por documento)

export interface DatosArchivo {
  archivoNombre: string;
  archivoTipo: string;
  archivoTamano: number;
  archivoPartes: number;
  archivoVersion: number;
}

/** Devuelve un mensaje si el archivo no sirve, o null si está bien. */
export function validarArchivo(f: File): string | null {
  if (!ACEPTA_ARCHIVO.split(',').includes(f.type)) return 'El archivo tiene que ser PDF o una imagen (JPG, PNG o WEBP).';
  if (f.size > MAX_MB_ARCHIVO * 1024 * 1024) return `El archivo supera los ${MAX_MB_ARCHIVO} MB. Exportalo con menos resolución o en PDF.`;
  return null;
}

function aBase64(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    r.readAsDataURL(f);
  });
}

/** Sube el archivo en pedazos y devuelve los datos para guardar en el estudio. */
export async function subirArchivoEstudio(estudioId: string, f: File): Promise<DatosArchivo> {
  const error = validarArchivo(f);
  if (error) throw new Error(error);
  const b64 = await aBase64(f);
  const version = Date.now();
  const partes = Math.max(1, Math.ceil(b64.length / TAM_PARTE));
  for (let i = 0; i < partes; i++) {
    await setDoc(doc(db, 'estudios', estudioId, 'partes', `${version}_${i}`), { datos: b64.slice(i * TAM_PARTE, (i + 1) * TAM_PARTE) });
  }
  return { archivoNombre: f.name.slice(-200), archivoTipo: f.type, archivoTamano: f.size, archivoPartes: partes, archivoVersion: version };
}

export function tieneArchivo(e: Estudio): boolean {
  return !!e.archivoVersion && !!e.archivoPartes;
}

/** Junta los pedazos y devuelve el archivo original. */
export async function descargarArchivoEstudio(e: Estudio): Promise<Blob> {
  if (!tieneArchivo(e)) throw new Error('Este estudio no tiene archivo.');
  const pedazos = await Promise.all(
    Array.from({ length: e.archivoPartes! }, (_, i) => getDoc(doc(db, 'estudios', e.id, 'partes', `${e.archivoVersion}_${i}`))),
  );
  const b64 = pedazos.map((p) => {
    if (!p.exists()) throw new Error('Falta una parte del archivo. Volvé a subirlo.');
    return String(p.data().datos);
  }).join('');
  const binario = atob(b64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: e.archivoTipo || 'application/octet-stream' });
}
