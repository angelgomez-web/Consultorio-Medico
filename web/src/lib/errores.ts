import { FirebaseError } from 'firebase/app';

const MENSAJES: Record<string, string> = {
  'auth/invalid-credential': 'Correo electrónico o contraseña incorrectos.',
  'auth/wrong-password': 'Correo electrónico o contraseña incorrectos.',
  'auth/user-not-found': 'Correo electrónico o contraseña incorrectos.',
  'auth/user-disabled': 'Tu usuario está desactivado. Comunicate con la administración.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Probá iniciar sesión o recuperar la contraseña.',
  'auth/weak-password': 'La contraseña debe tener al menos 8 caracteres.',
  'auth/invalid-email': 'El correo electrónico no es válido.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos y volvé a probar.',
  'auth/network-request-failed': 'No hay conexión a internet.',
  'permission-denied': 'No tenés permiso para realizar esta acción.',
  'unavailable': 'No hay conexión con el servidor. Revisá tu internet.',
};

/** Convierte cualquier error en un mensaje claro para mostrar en pantalla. */
export function mensajeError(e: unknown): string {
  if (e instanceof FirebaseError) {
    // Errores de Cloud Functions: el servidor ya manda el mensaje en español
    if (e.code.startsWith('functions/')) {
      const codigo = e.code.replace('functions/', '');
      if (codigo === 'internal') return 'Ocurrió un error en el servidor. Probá de nuevo en unos minutos.';
      return e.message || MENSAJES[codigo] || 'No se pudo completar la operación.';
    }
    return MENSAJES[e.code] ?? MENSAJES[e.code.replace(/^firestore\//, '')] ?? 'No se pudo completar la operación.';
  }
  if (e instanceof Error) return e.message;
  return 'Ocurrió un error inesperado.';
}
