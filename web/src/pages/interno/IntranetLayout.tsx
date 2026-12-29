import { useEffect, useRef, useState } from 'react';
import { CampanaAvisos } from '../../components/CampanaAvisos';
import { MarcaCorazon } from '../../components/MarcaCorazon';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useUsuario } from '../../auth/AuthContext';
import { Avatar } from '../../components/ui';
import { NOMBRE_ROL } from '../../config/constants';
import { AlertasFlotantes } from './AlertaInformes';
import { Bienvenida } from '../../components/Bienvenida';
import { despedida, textoDespedida } from '../../lib/bienvenida';
import { AvisoRespaldo } from '../../components/Respaldo';
import { seccionesPara } from './secciones';
import { useTema } from './temas';
import { guardarSonido, Sonidos, sonidoActivo } from '../../lib/sonidos';

export function IntranetLayout() {
  const { usuario, rol, cerrarSesion } = useUsuario();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [lateralAbierto, setLateralAbierto] = useState(false);
  const [sonido, setSonido] = useState(sonidoActivo);
  const { tema } = useTema();
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cerrar = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuAbierto(false);
    };
    document.addEventListener('click', cerrar);
    return () => document.removeEventListener('click', cerrar);
  }, []);

  const claseLink = ({ isActive }: { isActive: boolean }) => `side-nav-btn${isActive ? ' active' : ''}`;

  return (
    <div className="intranet" style={{ background: tema.fondo }}>
      <header className="intranet__cabecera">
        <div className="intranet__cabecera-inner">
          <button type="button" className="boton-menu" onClick={() => setLateralAbierto(!lateralAbierto)} aria-label="Abrir menú" aria-expanded={lateralAbierto}>☰</button>
          <Link to="/intranet" className="clinic-logo">
            <MarcaCorazon />
            <div className="logo-text"><strong>CEMECARD</strong><span>Sistema interno de gestión</span></div>
          </Link>
          <div className="fila-botones">
            <button type="button" className="btn btn-outline boton-sonido" data-sonido aria-pressed={sonido}
              title={sonido ? 'Sonidos activados: tocá para silenciar' : 'Sonidos apagados: tocá para activar'}
              onClick={() => { const v = !sonido; guardarSonido(v); setSonido(v); if (v) Sonidos.exito(); }}>
              {sonido ? '🔊' : '🔇'}<span className="sr-only">{sonido ? ' Sonidos activados' : ' Sonidos apagados'}</span>
            </button>
            {(rol === 'ADMIN' || rol === 'RECEPCIONISTA') && <CampanaAvisos />}
            <Link to="/" className="btn btn-outline">← Sitio público</Link>
            <div className="menu-usuario" ref={menuRef}>
              <button type="button" className="menu-usuario__boton" onClick={() => setMenuAbierto(!menuAbierto)} aria-expanded={menuAbierto} aria-haspopup="menu">
                <Avatar nombre={usuario.nombre} foto={usuario.fotoPerfil} />
                <span className="menu-usuario__texto">
                  <strong>{usuario.nombre} ▾</strong>
                  <span className="badge-rol">{NOMBRE_ROL[rol]}</span>
                </span>
              </button>
              {menuAbierto && (
                <div className="menu-usuario__lista" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setMenuAbierto(false); navigate('/intranet/perfil'); }}>👤 Mi perfil</button>
                  <button type="button" role="menuitem" onClick={() => { setMenuAbierto(false); navigate('/intranet/ajustes'); }}>⚙️ Apariencia y sonidos</button>
                  <button type="button" role="menuitem" className="texto-peligro" onClick={() => void despedida(textoDespedida(usuario.nombre, rol)).then(cerrarSesion).then(() => navigate('/'))}>🚪 Cerrar sesión</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="intranet__cuerpo">
        <aside className={`intranet__lateral${lateralAbierto ? ' abierto' : ''}`} onClick={() => setLateralAbierto(false)}>
          <nav aria-label="Secciones">
            <NavLink to="/intranet" end className={claseLink}>🏠 Inicio</NavLink>
            {seccionesPara(rol).map((s) => (
              <NavLink key={s.ruta} to={`/intranet/${s.ruta}`} className={claseLink}>{s.icono} {s.titulo}</NavLink>
            ))}
            <div className="intranet__lateral-pie">
              <NavLink to="/intranet/perfil" className={claseLink}>👤 Mi perfil</NavLink>
              <NavLink to="/intranet/ajustes" className={claseLink}>⚙️ Apariencia y sonidos</NavLink>
            </div>
          </nav>
        </aside>
        <main className="intranet__principal" id="contenido">
          {rol === 'ADMIN' && /^\/intranet\/pacientes\/?$/.test(location.pathname) && <AvisoRespaldo />}
          <Outlet />
        </main>
      </div>

      <AlertasFlotantes />
      <Bienvenida />
    </div>
  );
}
