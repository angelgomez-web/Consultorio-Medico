import { onIdTokenChanged, signOut, type User } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { olvidarPerfil, perfilActual } from '../api/datos';
import { ROLES_PERSONAL, type Rol } from '../config/constants';
import { auth } from '../lib/firebase';
import type { Usuario } from '../types';

interface EstadoSesion {
  cargando: boolean;
  /** Cuenta de Firebase (existe aunque el registro no esté completo). */
  cuenta: User | null;
  /** Rol del perfil usuarios/{uid}. null = registro sin completar (o usuario desactivado). */
  rol: Rol | null;
  medicoId: string | null;
  pacienteId: string | null;
  /** Perfil en Firestore (usuarios/{uid}). */
  usuario: Usuario | null;
  /** Tiene perfil, pero la administración lo desactivó. */
  desactivado?: boolean;
}

interface ValorSesion extends EstadoSesion {
  esPersonal: boolean;
  /**
   * Vuelve a leer el perfil. Con forzar: también recarga la cuenta y renueva el token
   * (solo hace falta después de confirmar el correo).
   */
  recargar: (forzar?: boolean) => Promise<EstadoSesion>;
  cerrarSesion: () => Promise<void>;
}

const Contexto = createContext<ValorSesion | null>(null);

const INICIAL: EstadoSesion = { cargando: true, cuenta: null, rol: null, medicoId: null, pacienteId: null, usuario: null };

async function leerSesion(cuenta: User | null, forzar = false): Promise<EstadoSesion> {
  if (!cuenta) return { ...INICIAL, cargando: false };
  // Token nuevo si se pide (p. ej. después de confirmar el correo): las reglas leen email_verified de ahí.
  if (forzar) await cuenta.getIdToken(true);
  olvidarPerfil();
  const perfil = await perfilActual(cuenta.uid);
  const usuario = perfil && perfil.activo !== false ? perfil : null;
  const rol = (usuario?.rol as Rol | undefined) ?? null;
  return {
    cargando: false,
    cuenta,
    rol,
    medicoId: usuario?.medicoId ?? null,
    pacienteId: usuario?.pacienteId ?? null,
    usuario,
    desactivado: !!perfil && perfil.activo === false,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>(INICIAL);

  useEffect(() => {
    return onIdTokenChanged(auth, async (cuenta) => {
      try {
        setEstado(await leerSesion(cuenta));
      } catch {
        setEstado({ ...INICIAL, cargando: false, cuenta });
      }
    });
  }, []);

  const recargar = useCallback(async (forzar = false) => {
    const cuenta = auth.currentUser;
    if (cuenta && forzar) await cuenta.reload();
    const nuevo = await leerSesion(auth.currentUser, forzar);
    setEstado(nuevo);
    return nuevo;
  }, []);

  const cerrarSesion = useCallback(async () => {
    await signOut(auth);
  }, []);

  const valor = useMemo<ValorSesion>(() => ({
    ...estado,
    esPersonal: !!estado.rol && ROLES_PERSONAL.includes(estado.rol),
    recargar,
    cerrarSesion,
  }), [estado, recargar, cerrarSesion]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ValorSesion {
  const v = useContext(Contexto);
  if (!v) throw new Error('useSesion debe usarse dentro de <AuthProvider>');
  return v;
}

/** Igual que useSesion, pero garantiza que hay un usuario con perfil (para pantallas protegidas). */
export function useUsuario(): ValorSesion & { usuario: Usuario; rol: Rol } {
  const s = useSesion();
  if (!s.usuario || !s.rol) throw new Error('Pantalla protegida sin usuario');
  return s as ValorSesion & { usuario: Usuario; rol: Rol };
}
