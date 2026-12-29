import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, useLocation, useParams } from 'react-router-dom';
import { PieLegal } from './components/PieLegal';
import { RutaProtegida } from './auth/RutaProtegida';
import { ErrorDeRuta } from './components/ErrorDeRuta';
import { Cargando } from './components/ui';
import { CompletarRegistro } from './pages/publico/CompletarRegistro';
import { Privacidad } from './pages/publico/Privacidad';
import { Inicio } from './pages/publico/Inicio';

// La intranet y el portal se cargan solo cuando se usan (la página pública queda liviana).
const SacarTurno = lazy(() => import('./pages/publico/SacarTurno').then((m) => ({ default: m.SacarTurno })));
const Portal = lazy(() => import('./pages/paciente/Portal').then((m) => ({ default: m.Portal })));
const NuevoTurno = lazy(() => import('./pages/paciente/NuevoTurno').then((m) => ({ default: m.NuevoTurno })));
const MisTurnos = lazy(() => import('./pages/paciente/MisTurnos').then((m) => ({ default: m.MisTurnos })));
const MisEstudios = lazy(() => import('./pages/paciente/MisEstudios').then((m) => ({ default: m.MisEstudios })));
const MisDocumentos = lazy(() => import('./pages/paciente/MisEstudios').then((m) => ({ default: m.MisDocumentos })));
const MisDatos = lazy(() => import('./pages/paciente/MisDatos').then((m) => ({ default: m.MisDatos })));

const IntranetLayout = lazy(() => import('./pages/interno/IntranetLayout').then((m) => ({ default: m.IntranetLayout })));
const Tablero = lazy(() => import('./pages/interno/Tablero').then((m) => ({ default: m.Tablero })));
const Turnero = lazy(() => import('./pages/interno/Turnero').then((m) => ({ default: m.Turnero })));
const Pacientes = lazy(() => import('./pages/interno/Pacientes').then((m) => ({ default: m.Pacientes })));
const PacienteDetalle = lazy(() => import('./pages/interno/PacienteDetalle').then((m) => ({ default: m.PacienteDetalle })));
const Estudios = lazy(() => import('./pages/interno/Estudios').then((m) => ({ default: m.Estudios })));
const Documentos = lazy(() => import('./pages/interno/Documentos').then((m) => ({ default: m.Documentos })));
const Estadisticas = lazy(() => import('./pages/interno/Estadisticas').then((m) => ({ default: m.Estadisticas })));
const Horarios = lazy(() => import('./pages/interno/Horarios').then((m) => ({ default: m.Horarios })));
const Feriados = lazy(() => import('./pages/interno/Feriados').then((m) => ({ default: m.Feriados })));
const Equipo = lazy(() => import('./pages/interno/Equipo').then((m) => ({ default: m.Equipo })));
const MiPerfil = lazy(() => import('./pages/interno/MiPerfil').then((m) => ({ default: m.MiPerfil })));
const Galeria = lazy(() => import('./components/AdminGaleria').then((m) => ({ default: m.PaginaGaleria })));
const Telemedicina = lazy(() => import('./components/AjustesTelemedicina').then((m) => ({ default: m.PaginaTelemedicina })));
const Ajustes = lazy(() => import('./pages/interno/MiPerfil').then((m) => ({ default: m.Ajustes })));

const conCarga = (el: ReactNode) => <Suspense fallback={<Cargando />}>{el}</Suspense>;

/** Redirige /intranet/pacientes/:dni y /intranet/historias/:dni a la pestaña que corresponde. */
function IrAPestana({ pestana }: { pestana: string }) {
  const { dni = '' } = useParams();
  return <Navigate to={`/intranet/pacientes/${dni}/${pestana}`} replace />;
}

/** Todas las pantallas llevan la leyenda de privacidad al pie (el inicio ya la tiene en su pie). */
function ConPieLegal() {
  const { pathname } = useLocation();
  return <>{<Outlet />}{pathname !== '/' && <PieLegal />}</>;
}

const router = createBrowserRouter([{
  element: <ConPieLegal />,
  // Cualquier error de una pantalla (o una versión vieja de la app) muestra un aviso claro
  errorElement: <ErrorDeRuta />,
  children: [
  { path: '/', element: <Inicio /> },
  { path: '/completar-registro', element: <CompletarRegistro /> },
  { path: '/privacidad', element: <Privacidad /> },
  { path: '/turnos', element: conCarga(<SacarTurno />) },
  {
    path: '/portal',
    element: <RutaProtegida roles={['PACIENTE']}>{conCarga(<Portal />)}</RutaProtegida>,
    children: [
      { index: true, element: <Navigate to="turnos" replace /> },
      { path: 'turnos', element: conCarga(<MisTurnos />) },
      { path: 'turnos/nuevo', element: conCarga(<NuevoTurno />) },
      { path: 'estudios', element: conCarga(<MisEstudios />) },
      { path: 'documentos', element: conCarga(<MisDocumentos />) },
      { path: 'perfil', element: conCarga(<MisDatos />) },
    ],
  },
  {
    path: '/intranet',
    element: <RutaProtegida roles={['MEDICO', 'RECEPCIONISTA', 'ADMIN']}>{conCarga(<IntranetLayout />)}</RutaProtegida>,
    children: [
      { index: true, element: conCarga(<Tablero />) },
      { path: 'turnos', element: conCarga(<Turnero />) },
      { path: 'pacientes', element: conCarga(<Pacientes />) },
      // Links viejos: la ficha y la historia ahora son pestañas de la misma pantalla.
      { path: 'pacientes/:dni', element: <IrAPestana pestana="ficha" /> },
      { path: 'pacientes/:dni/:pestana', element: conCarga(<PacienteDetalle />) },
      { path: 'historias', element: <Navigate to="/intranet/pacientes" replace /> },
      { path: 'historias/:dni', element: <IrAPestana pestana="ficha" /> },
      { path: 'estudios', element: conCarga(<Estudios />) },
      { path: 'documentos', element: <RutaProtegida roles={['MEDICO', 'RECEPCIONISTA', 'ADMIN']}>{conCarga(<Documentos />)}</RutaProtegida> },
      { path: 'estadisticas', element: conCarga(<Estadisticas />) },
      { path: 'horarios', element: conCarga(<Horarios />) },
      { path: 'feriados', element: conCarga(<Feriados />) },
      { path: 'equipo', element: <RutaProtegida roles={['ADMIN']}>{conCarga(<Equipo />)}</RutaProtegida> },
      { path: 'perfil', element: conCarga(<MiPerfil />) },
      { path: 'ajustes', element: conCarga(<Ajustes />) },
      { path: 'galeria', element: <RutaProtegida roles={['ADMIN']}>{conCarga(<Galeria />)}</RutaProtegida> },
      { path: 'telemedicina', element: <RutaProtegida roles={['ADMIN']}>{conCarga(<Telemedicina />)}</RutaProtegida> },
    ],
  },
  {
    path: '*',
    element: (
      <div className="pantalla-centrada">
        <h2>Página no encontrada</h2>
        <Link to="/" className="btn btn-primary">Ir al inicio</Link>
      </div>
    ),
  },
]}]);

export function App() {
  return <RouterProvider router={router} />;
}
