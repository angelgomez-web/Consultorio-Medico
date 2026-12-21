import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2/options';
import { ROLES, type Rol } from './logic/dominio.js';

initializeApp();
export const db = getFirestore();
export const auth = getAuth();

/** Región más cercana a Formosa (São Paulo). */
export const REGION = 'southamerica-east1';

// Límite de instancias para acotar costos ante picos o abuso.
setGlobalOptions({ region: REGION, maxInstances: 10 });

export interface Llamante {
  uid: string;
  rol: Rol | null;
  medicoId: string | null;
  pacienteId: string | null;
  email: string | null;
  emailVerificado: boolean;
}

export function llamante(req: CallableRequest<unknown>): Llamante {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
  const t = req.auth.token as Record<string, unknown>;
  const rol = ROLES.includes(t.rol as Rol) ? (t.rol as Rol) : null;
  return {
    uid: req.auth.uid,
    rol,
    medicoId: typeof t.medicoId === 'string' ? t.medicoId : null,
    pacienteId: typeof t.pacienteId === 'string' ? t.pacienteId : null,
    email: typeof t.email === 'string' ? t.email.toLowerCase() : null,
    emailVerificado: t.email_verified === true,
  };
}

export function exigirRol(u: Llamante, roles: readonly Rol[]): asserts u is Llamante & { rol: Rol } {
  if (!u.rol || !roles.includes(u.rol)) {
    throw new HttpsError('permission-denied', 'No tenés permiso para realizar esta acción.');
  }
}

// ---------- Validación de entradas ----------
export function texto(valor: unknown, campo: string, opts: { min?: number; max?: number; opcional?: boolean } = {}): string {
  const { min = 1, max = 200, opcional = false } = opts;
  if (valor === undefined || valor === null || valor === '') {
    if (opcional) return '';
    throw new HttpsError('invalid-argument', `Falta el campo "${campo}".`);
  }
  if (typeof valor !== 'string') throw new HttpsError('invalid-argument', `El campo "${campo}" no es válido.`);
  const limpio = valor.trim();
  if (limpio.length < min && !(opcional && limpio.length === 0)) {
    throw new HttpsError('invalid-argument', `El campo "${campo}" es demasiado corto.`);
  }
  if (limpio.length > max) throw new HttpsError('invalid-argument', `El campo "${campo}" es demasiado largo.`);
  return limpio;
}

export function dniValido(valor: unknown): string {
  const dni = String(valor ?? '').replace(/\D/g, '');
  if (!/^\d{6,9}$/.test(dni)) throw new HttpsError('invalid-argument', 'El DNI debe tener entre 6 y 9 números, sin puntos.');
  return dni;
}

export function telefonoValido(valor: unknown, opcional = false): string {
  const tel = String(valor ?? '').replace(/[^\d+]/g, '');
  if (!tel && opcional) return '';
  if (tel.replace(/\D/g, '').length < 8) throw new HttpsError('invalid-argument', 'El teléfono no es válido.');
  return tel;
}

export function emailValido(valor: unknown, opcional = false): string {
  const email = String(valor ?? '').trim().toLowerCase();
  if (!email && opcional) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new HttpsError('invalid-argument', 'El correo electrónico no es válido.');
  }
  return email;
}

/** Foto de perfil chica en base64 (la app ya la reduce a 160×160). */
export function fotoValida(valor: unknown): string {
  if (!valor) return '';
  if (typeof valor !== 'string' || !valor.startsWith('data:image/') || valor.length > 200_000) {
    throw new HttpsError('invalid-argument', 'La foto de perfil no es válida o es demasiado grande.');
  }
  return valor;
}
