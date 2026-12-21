import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { obtenerPaciente } from '../../api/datos';
import { claves } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Avatar } from '../../components/ui';

/** Ficha del paciente logueado (pacientes/{DNI}). */
export function useMiFicha() {
  const { pacienteId } = useUsuario();
  return useQuery({
    queryKey: claves.paciente(pacienteId ?? ''),
    queryFn: () => obtenerPaciente(pacienteId!),
    enabled: !!pacienteId,
  });
}

const PESTANAS = [
  { a: '/portal/turnos/nuevo', texto: '+ Sacar turno' },
  { a: '/portal/turnos', texto: '📅 Mis turnos', exacta: true },
  { a: '/portal/estudios', texto: '🔬 Mis estudios' },
  { a: '/portal/documentos', texto: '💊 Recetas y documentos' },
  { a: '/portal/perfil', texto: '👤 Mis datos' },
];

export function Portal() {
  const { usuario, cerrarSesion } = useUsuario();
  const { data: ficha } = useMiFicha();
  const location = useLocation();
  const bienvenida = (location.state as { bienvenida?: string } | null)?.bienvenida;

  return (
    <div className="contenedor portal">
      <header className="portal__cabecera">
        <div className="portal__identidad">
          <Avatar nombre={usuario.nombre} foto={usuario.fotoPerfil} tam={72} />
          <div>
            <h2>Mi Portal de Salud</h2>
            <p className="texto-suave">
              <strong>{usuario.nombre}</strong> · DNI <strong>{ficha?.dni ?? '…'}</strong> · Cobertura <strong>{ficha?.obraSocial ?? '…'}</strong>
            </p>
          </div>
        </div>
        <div className="fila-botones">
          <Link to="/" className="btn btn-outline">← Inicio</Link>
          <button type="button" className="btn btn-outline" onClick={() => void cerrarSesion()}>Cerrar sesión</button>
        </div>
      </header>

      {bienvenida === 'nuevo' && <Aviso tipo="ok">¡Bienvenido/a! Tu cuenta está activa. Ya podés sacar tu primer turno.</Aviso>}
      {bienvenida === 'vinculado' && <Aviso tipo="ok">¡Bienvenido/a! Vinculamos tu cuenta con tu ficha de la clínica: vas a ver tus turnos y estudios anteriores.</Aviso>}

      <nav className="pestanas pestanas--portal" aria-label="Secciones del portal">
        {PESTANAS.map((p) => (
          <NavLink key={p.a} to={p.a} end={p.exacta} className={({ isActive }) => `btn-nav-pill ${isActive ? 'btn-nav-solid' : 'btn-nav-outline'}`}>
            {p.texto}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
