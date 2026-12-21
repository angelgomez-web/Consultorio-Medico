import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Aviso, Cargando } from '../components/ui';
import type { Rol } from '../config/constants';
import { useSesion } from './AuthContext';

/**
 * Muestra la pantalla solo si el usuario tiene uno de los roles permitidos.
 * Ojo: esto es para la experiencia de uso; la seguridad real la imponen
 * las reglas de Firestore y las Cloud Functions.
 */
export function RutaProtegida({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const s = useSesion();
  const location = useLocation();
  if (s.cargando) return <Cargando texto="Verificando tu sesión..." pantallaCompleta />;
  if (!s.cuenta) return <Navigate to="/" replace state={{ abrirLogin: true, volverA: location.pathname }} />;
  if (!s.rol) return <Navigate to="/completar-registro" replace />;
  if (!roles.includes(s.rol)) return <Navigate to={s.rol === 'PACIENTE' ? '/portal' : '/intranet'} replace />;
  if (!s.usuario) {
    return (
      <div className="pantalla-centrada">
        <Aviso tipo="error">No pudimos cargar tu perfil. Revisá tu conexión o comunicate con la administración.</Aviso>
        <button type="button" className="btn btn-outline" onClick={() => void s.cerrarSesion()}>Cerrar sesión</button>
      </div>
    );
  }
  return <>{children}</>;
}

/** Muestra el contenido solo si el usuario tiene alguno de los roles (para botones o secciones). */
export function SiRol({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const { rol } = useSesion();
  return rol && roles.includes(rol) ? <>{children}</> : null;
}
