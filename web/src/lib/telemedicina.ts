import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CLINICA } from '../config/constants';
import type { Turno } from '../types';
import { db } from './firebase';
import { fechaConDia } from './fechas';
import { linkWhatsApp } from './whatsapp';

/** Ajustes de la consulta online (los carga administración en Ajustes; los lee la página). */
export interface Telemedicina {
  activa: boolean;
  precio: number;
  linkPago: string;
  alias: string;
  medicoId: string;
}

export const TELEMEDICINA_POR_DEFECTO: Telemedicina = { activa: false, precio: 30000, linkPago: '', alias: '', medicoId: '' };

export async function leerTelemedicina(): Promise<Telemedicina> {
  const snap = await getDoc(doc(db, 'ajustesPublicos', 'telemedicina'));
  return { ...TELEMEDICINA_POR_DEFECTO, ...(snap.data() as Partial<Telemedicina> | undefined) };
}

export async function guardarTelemedicina(t: Telemedicina, uid: string): Promise<void> {
  const linkPago = t.linkPago.trim();
  if (linkPago && !/^https:\/\/\S+$/.test(linkPago)) throw new Error('El link de pago tiene que empezar con https://');
  if (t.activa && !linkPago) throw new Error('Para mostrar la consulta online en la página, cargá primero el link de pago.');
  if (t.activa && !t.medicoId) throw new Error('Elegí quién atiende las consultas online.');
  if (!Number.isFinite(t.precio) || t.precio < 0) throw new Error('El precio no es válido.');
  await setDoc(doc(db, 'ajustesPublicos', 'telemedicina'), {
    activa: t.activa, precio: Math.round(t.precio), linkPago, alias: t.alias.trim().slice(0, 60), medicoId: t.medicoId,
    actualizadoEn: serverTimestamp(), actualizadoPor: uid,
  });
}

/** La consulta online se ofrece en la página solo si está activa y tiene link de pago. */
export const telemedicinaDisponible = (t?: Telemedicina | null) => !!t && t.activa && !!t.linkPago && !!t.medicoId;

/** Sala de videollamada al azar para cada turno: CEMECARD- y 16 letras o números. */
export function nuevaSalaVideo(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const azar = crypto.getRandomValues(new Uint8Array(16));
  return `CEMECARD-${Array.from(azar, (n) => letras[n % letras.length]).join('')}`;
}

export const linkSalaVideo = (sala: string) => `https://meet.jit.si/${sala}`;

/** WhatsApp al paciente con el link de la videollamada (se manda cuando ya pagó). */
export function linkEnviarVideollamada(t: Turno): string {
  if (!t.salaVideo) return '';
  const mensaje = `Hola ${t.pacienteNombre.split(' ')[0]}, te escribimos de ${CLINICA.nombre}. Recibimos tu pago. `
    + `Tu consulta online con ${t.medicoNombre} es el ${fechaConDia(t.fecha)} a las ${t.hora} hs. `
    + `A esa hora entrá desde el celular o la compu a este link (no hace falta instalar nada): ${linkSalaVideo(t.salaVideo)}`;
  return linkWhatsApp(t.pacienteTelefono, mensaje);
}
