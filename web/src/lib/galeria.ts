/**
 * Fotos de "Formación continua" en la página: las sube y las quita administración.
 * Como el plan gratis no tiene Storage, cada foto se guarda achicada (JPEG de buena calidad)
 * dentro de un documento: galeria/{id}. Las ve cualquiera (son públicas).
 */
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

export const MAX_FOTOS = 8;
/** Lado más largo de la foto guardada: nítida en pantallas grandes y de celular. */
const LADO_MAX = 1600;
/** Firestore admite ~1 MB por documento: la foto en base64 tiene que quedar por debajo. */
const MAX_BASE64 = 900_000;

export interface FotoGaleria {
  id: string;
  datos: string;
  tipo: string;
  pie: string;
  orden: number;
  /** Encuadre de la foto recortada: 'left' | 'center' | 'right' (o "70% center"). */
  posicion: string;
}

export const ENCUADRES = [
  { valor: 'left center', texto: 'Izquierda' },
  { valor: 'center', texto: 'Centro' },
  { valor: 'right center', texto: 'Derecha' },
] as const;

export function srcFoto(f: Pick<FotoGaleria, 'datos' | 'tipo'>): string {
  return `data:${f.tipo};base64,${f.datos}`;
}

/** ¿Ya se manejan las fotos desde el sistema? (si no, la página muestra las de fábrica). */
export async function leerGaleria(): Promise<{ propias: boolean; fotos: FotoGaleria[] }> {
  const [cfg, snap] = await Promise.all([getDoc(doc(db, 'ajustesPublicos', 'galeria')), getDocs(collection(db, 'galeria'))]);
  const fotos = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<FotoGaleria, 'id'>) }))
    .sort((a, b) => a.orden - b.orden);
  return { propias: cfg.exists() && cfg.data().propias === true, fotos };
}

function cargarImagen(f: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo abrir la imagen. Probá con una foto JPG o PNG.'));
    img.src = URL.createObjectURL(f);
  });
}

/** Achica la foto (sin deformarla) y la pasa a JPEG; si queda muy pesada, baja un poco la calidad. */
export async function comprimirFoto(f: File): Promise<{ datos: string; tipo: string }> {
  if (!f.type.startsWith('image/')) throw new Error('El archivo tiene que ser una foto (JPG, PNG o WEBP).');
  const img = await cargarImagen(f);
  for (const [lado, calidad] of [[LADO_MAX, 0.88], [LADO_MAX, 0.78], [1280, 0.78], [1024, 0.72]] as const) {
    const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Este navegador no puede preparar la foto.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const datos = canvas.toDataURL('image/jpeg', calidad).split(',')[1] ?? '';
    if (datos.length <= MAX_BASE64) return { datos, tipo: 'image/jpeg' };
  }
  throw new Error('La foto es demasiado grande. Probá con otra.');
}

/** Desde ahora la página muestra solo las fotos subidas al sistema (las de fábrica dejan de verse). */
export async function marcarPropias(uid: string) {
  await setDoc(doc(db, 'ajustesPublicos', 'galeria'), { propias: true, actualizadoEn: serverTimestamp(), actualizadoPor: uid });
}

export async function subirFoto(f: File, pie: string, orden: number, uid: string): Promise<void> {
  const { datos, tipo } = await comprimirFoto(f);
  await setDoc(doc(collection(db, 'galeria')), {
    datos, tipo, pie: pie.trim().slice(0, 200), orden, posicion: 'center', creadoEn: serverTimestamp(), creadoPor: uid,
  });
  await marcarPropias(uid);
}

export async function actualizarFoto(id: string, cambios: Partial<Pick<FotoGaleria, 'pie' | 'posicion'>>): Promise<void> {
  await updateDoc(doc(db, 'galeria', id), {
    ...(cambios.pie !== undefined ? { pie: cambios.pie.trim().slice(0, 200) } : {}),
    ...(cambios.posicion !== undefined ? { posicion: cambios.posicion } : {}),
  });
}

/** Intercambia el lugar de dos fotos. */
export async function moverFoto(a: FotoGaleria, b: FotoGaleria): Promise<void> {
  const lote = writeBatch(db);
  lote.update(doc(db, 'galeria', a.id), { orden: b.orden });
  lote.update(doc(db, 'galeria', b.id), { orden: a.orden });
  await lote.commit();
}

export async function quitarFoto(id: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, 'galeria', id));
  await marcarPropias(uid);
}

/** Pasa las fotos de fábrica al sistema (para poder quitarlas o reordenarlas). */
export async function importarFotosDeFabrica(fotos: { src: string; pie: string; posicion?: string }[], uid: string): Promise<void> {
  let orden = 0;
  for (const f of fotos) {
    const blob = await (await fetch(f.src)).blob();
    const { datos, tipo } = await comprimirFoto(new File([blob], 'foto.jpg', { type: blob.type || 'image/jpeg' }));
    await setDoc(doc(collection(db, 'galeria')), { datos, tipo, pie: f.pie, orden: orden++, posicion: f.posicion ?? 'center', creadoEn: serverTimestamp(), creadoPor: uid });
  }
  await marcarPropias(uid);
}
