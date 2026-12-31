import { useQuery } from '@tanstack/react-query';
import { MarcaCorazon } from '../../components/MarcaCorazon';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { turnosDelPacienteLogueado } from '../../api/datos';
import { useMedicos } from '../../api/hooks';
import { useSesion } from '../../auth/AuthContext';
import { Modal } from '../../components/ui';
import { CLINICA, DRA_SOSA, ESTADOS_ABIERTOS, OBRAS_SOCIALES_CONVENIO } from '../../config/constants';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { AuthModal } from './AuthModal';
import { GaleriaDoctora } from './GaleriaDoctora';
import { IlustracionPortal } from './IlustracionPortal';
import { ResenaGoogle } from './ResenaGoogle';
import { leerTelemedicina, telemedicinaDisponible } from '../../lib/telemedicina';
import { pesos } from '../../lib/texto';

// ---------------- Contenido de la página ----------------
// Los textos médicos son orientativos: revisarlos con los cardiólogos del centro antes de publicar.

interface Slide { tag: string; titulo: string; desc: string; cta: string; accion: 'turno' | 'portal' | 'online'; fondo: string }

/** Consulta online: aparece en el carrusel solo cuando la telemedicina está activa (con link de pago). */
function slideOnline(precio: number): Slide {
  return {
    tag: 'Consulta online',
    titulo: '¿No podés venir? Consultá por videollamada',
    desc: `Consulta con la Dra. Sosa desde tu casa, por videollamada (${pesos(precio)}). Pagás con tarjeta, Mercado Pago o transferencia.`,
    cta: 'Quiero una consulta online',
    accion: 'online',
    fondo: 'linear-gradient(120deg, #064e3b 0%, #0f766e 55%, #14b8a6 100%)',
  };
}

const SLIDES: Slide[] = [
  {
    tag: 'Prevención cardiovascular',
    titulo: 'Cuidá tu corazón hoy, para vivir mejor mañana',
    desc: 'Chequeo cardiológico completo: consulta con el especialista, electrocardiograma y ecocardiograma Doppler.',
    cta: 'Sacar turno',
    accion: 'turno' as const,
    fondo: 'linear-gradient(120deg, #7f0a1d 0%, #c8102e 55%, #e8505b 100%)',
  },
  {
    tag: 'Riesgo quirúrgico',
    titulo: '¿Te vas a operar? Hacé tu evaluación cardiológica',
    desc: 'Consulta, electrocardiograma e informe de riesgo quirúrgico para presentar a tu cirujano.',
    cta: 'Pedir turno',
    accion: 'turno' as const,
    fondo: 'linear-gradient(120deg, #0d1b4c 0%, #2e3192 60%, #4e57c9 100%)',
  },
  {
    tag: 'Informes online',
    titulo: 'Tus estudios cardiológicos, en tu celular',
    desc: 'Cuando el informe está listo, lo descargás desde Mi Portal. Sin volver al centro a buscarlo.',
    cta: 'Ingresar a Mi Portal',
    accion: 'portal' as const,
    fondo: 'linear-gradient(120deg, #0b3a5c 0%, #124874 55%, #0e88c7 100%)',
  },
];

const ESTUDIOS = [
  { nombre: 'Consulta', titulo: 'Consulta cardiológica', icono: '🩺', dura: '20 a 30 min', desc: 'Evaluación con el cardiólogo: tus antecedentes, examen físico y control de presión. Es el punto de partida de todo chequeo.' },
  { nombre: 'ECG', titulo: 'Electrocardiograma (ECG)', icono: '📈', dura: '10 min', desc: 'Registra la actividad eléctrica del corazón. Es rápido, indoloro y detecta alteraciones del ritmo y signos de enfermedad coronaria.' },
  { nombre: 'EcoDoppler', titulo: 'Ecocardiograma Doppler', icono: '❤️', dura: '30 min', desc: 'Ecografía del corazón: muestra cómo late, el tamaño de sus cavidades y cómo funcionan las válvulas.' },
  { nombre: 'Ergometría', titulo: 'Ergometría (prueba de esfuerzo)', icono: '🚴', dura: '45 min', desc: 'Evalúa cómo responde tu corazón al ejercicio en bicicleta o cinta. Ideal para apto físico y control de enfermedad coronaria.' },
  { nombre: 'Holter', titulo: 'Holter de 24 horas', icono: '⌚', dura: '24 h (colocación: 15 min)', desc: 'Un pequeño equipo registra tu electrocardiograma durante un día completo mientras hacés tu vida normal. Detecta arritmias.' },
  { nombre: 'Presurometría', titulo: 'Presurometría (MAPA)', icono: '🩸', dura: '24 h (colocación: 15 min)', desc: 'Mide tu presión arterial automáticamente durante 24 horas. Confirma o descarta hipertensión y controla el tratamiento.' },
  { nombre: 'Vasos del Cuello', titulo: 'Doppler de vasos del cuello', icono: '🧠', dura: '30 min', desc: 'Estudia las arterias carótidas y vertebrales, que llevan sangre al cerebro. Clave en la prevención del ACV.' },
  { nombre: 'Eco de Miembros Inferiores', titulo: 'Doppler de miembros inferiores', icono: '🦵', dura: '30 a 45 min', desc: 'Evalúa la circulación de las piernas: várices, trombosis y obstrucciones de las arterias.' },
  { nombre: 'Riesgo Quirúrgico', titulo: 'Riesgo quirúrgico', icono: '🏥', dura: '40 min', desc: 'Evaluación cardiológica antes de una cirugía: consulta, ECG e informe firmado para tu cirujano y anestesista.' },
];

const PREPARACION: { estudio: string; pasos: string[] }[] = [
  { estudio: 'Consulta cardiológica', pasos: ['Traé tus estudios cardiológicos anteriores y análisis recientes.', 'Anotá los medicamentos que tomás y las dosis.', 'DNI y credencial de tu obra social.'] },
  { estudio: 'Riesgo quirúrgico', pasos: ['Traé la orden del cirujano con el tipo de cirugía.', 'Análisis de laboratorio recientes y estudios previos.', 'Lista de medicamentos que tomás.'] },
  { estudio: 'Electrocardiograma (ECG)', pasos: ['No necesita preparación.', 'Evitá ponerte cremas o aceites en el pecho ese día.', 'Si tenés mucho vello en el pecho, afeitalo antes del turno.'] },
  { estudio: 'Ecocardiograma Doppler', pasos: ['No necesita ayuno ni preparación.', 'Vení con ropa cómoda, fácil de quitar de la cintura para arriba.', 'Traé tus estudios previos: el electrocardiograma es indispensable. Si tenés radiografía de tórax, traela también.'] },
  { estudio: 'Ergometría', pasos: ['Traé 10 electrodos marca 3M.', 'Ropa deportiva y zapatillas.', 'Comé liviano hasta 2 horas antes. No fumes ese día.', 'Si tomás medicación para el corazón, consultá con tu médico si debés suspenderla. No la dejes por tu cuenta.'] },
  { estudio: 'Holter de 24 horas', pasos: ['Traé 7 electrodos marca 3M y 1 pila tamaño AA (doble A), marca Energizer o Duracell.', 'Si tenés marcapasos, traé el tipo y modelo.', 'Vení bañado: el equipo no se puede mojar durante las 24 horas.', 'Usá ropa holgada.', 'Al día siguiente, a la misma hora, volvés a devolverlo.'] },
  { estudio: 'Presurometría (MAPA)', pasos: ['Traé 2 pilas tamaño AA (doble A), marca Energizer o Duracell.', 'Usá una prenda de manga holgada.', 'Durante el estudio no mojes el equipo y anotá tus actividades y horarios de medicación.', 'Al día siguiente volvés a devolverlo.'] },
  { estudio: 'Doppler de vasos del cuello y de miembros inferiores', pasos: ['No necesitan preparación.', 'Ropa cómoda; evitá collares y cadenas para el de cuello.'] },
];

const CUANDO_CONSULTAR = [
  'Dolor, opresión o ardor en el pecho al caminar o hacer esfuerzo.',
  'Falta de aire o cansancio que antes no tenías.',
  'Palpitaciones, latidos irregulares o mareos.',
  'Presión arterial alta, colesterol alto o diabetes.',
  'Antecedentes familiares de infarto o muerte súbita.',
  'Si fumás o tenés sobrepeso.',
  'Antes de empezar un deporte o un plan de ejercicio.',
  'Antes de una cirugía programada.',
];

const PROGRAMAS = [
  { titulo: 'Chequeo cardiovascular anual', sub: 'Consulta + ECG + Ecocardiograma', desc: 'Una vez al año, en pocas visitas, sabés cómo está tu corazón. Recomendado desde los 40 años o antes si tenés factores de riesgo.', fondo: 'linear-gradient(135deg, #7f0a1d, #c8102e)' },
  { titulo: 'Corazón y deporte', sub: 'Apto físico con ergometría', desc: 'Antes de entrenar o competir, evaluá tu corazón con consulta, ECG y prueba de esfuerzo.', fondo: 'linear-gradient(135deg, #0d1b4c, #2e3192)' },
  { titulo: 'Hipertensión bajo control', sub: 'Presurometría de 24 horas', desc: 'La presión alta no duele, pero daña. Con el MAPA confirmamos el diagnóstico y ajustamos tu tratamiento.', fondo: 'linear-gradient(135deg, #0b3a5c, #0e88c7)' },
  { titulo: 'Prevención del ACV', sub: 'Doppler de vasos del cuello', desc: 'Detectar a tiempo las placas en las carótidas permite prevenir un accidente cerebrovascular.', fondo: 'linear-gradient(135deg, #4a0d6b, #7c3aed)' },
];

function useNavbarInteligente() {
  const [fijada, setFijada] = useState(false);
  const [oculta, setOculta] = useState(false);
  const ultimo = useRef(0);
  useEffect(() => {
    const alScroll = () => {
      const y = window.scrollY;
      setFijada(y > 95);
      setOculta(y > 95 && y > ultimo.current);
      ultimo.current = y;
    };
    window.addEventListener('scroll', alScroll, { passive: true });
    return () => window.removeEventListener('scroll', alScroll);
  }, []);
  return `main-nav${fijada ? ' is-pinned' : ''}${oculta ? ' nav-hidden' : ''}`;
}

/** Trazo de electrocardiograma animado, decorativo. */
function TrazoECG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 60 H140 L155 60 L165 45 L175 60 H200 L210 70 L222 10 L236 100 L246 60 H290 L305 48 L320 60 H600" />
    </svg>
  );
}

function Logo({ claro = false }: { claro?: boolean }) {
  return (
    <>
      <MarcaCorazon />
      <div className="logo-text">
        <strong className={claro ? undefined : 'logo-cemecard'}>{CLINICA.nombre}</strong>
        <span>{CLINICA.nombreCompleto}</span>
      </div>
    </>
  );
}

function iniciales(nombre: string): string {
  return nombre.replace(/^(dr|dra|lic)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

function irArriba() {
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' });
}

export function Inicio() {
  const s = useSesion();
  const navigate = useNavigate();
  const location = useLocation();
  const estadoNav = location.state as { abrirLogin?: boolean; volverA?: string } | null;
  const [loginAbierto, setLoginAbierto] = useState(!!estadoNav?.abrirLogin);
  const [alarmaAbierto, setAlarmaAbierto] = useState(false);
  const [slide, setSlide] = useState(0);
  const [progOffset, setProgOffset] = useState(0);
  const claseNav = useNavbarInteligente();
  const [menuAbierto, setMenuAbierto] = useState(false);
  // Botón "Volver arriba": aparece después de bajar un poco.
  const [verArriba, setVerArriba] = useState(false);
  useEffect(() => {
    const alBajar = () => setVerArriba(window.scrollY > 600);
    alBajar();
    addEventListener('scroll', alBajar, { passive: true });
    return () => removeEventListener('scroll', alBajar);
  }, []);
  const paciente = s.rol === 'PACIENTE' ? s.usuario : null;

  const { data: misTurnos = [] } = useQuery({
    queryKey: ['mis-turnos', s.cuenta?.uid],
    queryFn: () => turnosDelPacienteLogueado(s.cuenta!.uid),
    enabled: !!paciente,
  });
  const hoy = hoyLocal();
  const proximo = misTurnos
    .filter((t) => ESTADOS_ABIERTOS.includes(t.estado) && t.fecha >= hoy)
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))[0];

  const { data: tele } = useQuery({ queryKey: ['telemedicina'], queryFn: leerTelemedicina, staleTime: 60_000 });
  const slides: Slide[] = telemedicinaDisponible(tele) && tele ? [SLIDES[0], slideOnline(tele.precio), ...SLIDES.slice(1)] : SLIDES;
  useEffect(() => {
    const id = setInterval(() => setSlide((x) => (x + 1) % slides.length), 6500);
    return () => clearInterval(id);
  }, [slides.length]);

  function irAlPortal() {
    if (!s.cuenta) return setLoginAbierto(true);
    if (!s.rol) return navigate('/completar-registro');
    navigate(s.rol === 'PACIENTE' ? '/portal' : '/intranet');
  }
  // Sin cuenta: la página de turnos simple (no hace falta registrarse). Con cuenta de paciente: su portal.
  function sacarTurno() {
    navigate(paciente ? '/portal/turnos/nuevo' : '/turnos');
  }
  function consultaOnline() {
    navigate('/turnos?online=1');
  }
  function sacarTurnoCon(medicoId: string) {
    const m = encodeURIComponent(medicoId);
    navigate(paciente ? `/portal/turnos/nuevo?medico=${m}` : `/turnos?medico=${m}`);
  }

  // Profesionales que la administración habilitó para mostrarse en la página (la Dra. Sosa tiene su propia sección)
  const { data: medicos = [] } = useMedicos();
  // La Dra. Sosa puede estar cargada con el id "sosa" (carga inicial) o a mano desde Equipo: se la busca por nombre.
  const idSosa = medicos.find((m) => m.id === DRA_SOSA.medicoId)?.id
    ?? medicos.find((m) => /sosa|gladys/i.test(m.nombre))?.id
    ?? DRA_SOSA.medicoId;
  const otrosProfesionales = medicos.filter((m) => m.mostrarEnWeb && m.id !== idSosa);

  const programasVisibles = [0, 1, 2].map((i) => PROGRAMAS[(progOffset + i) % PROGRAMAS.length]);

  return (
    <>
      <div className="top-header" id="inicio">
        <div className="top-header-inner">
          <a href="#inicio" className="clinic-logo"><Logo /></a>
          <div className="header-info-grid">
            <div className="info-item"><div className="info-icon">🕒</div><div><strong>Lunes a viernes</strong><span>8 a 12 hs y desde las 17 hs</span></div></div>
            <div className="info-item"><div className="info-icon">📞</div><div><strong>WhatsApp {CLINICA.whatsappTexto}</strong>{CLINICA.conmutador ? <span>Teléfono: {CLINICA.conmutador}</span> : <span>Turnos y consultas</span>}</div></div>
            <div className="info-item"><div className="info-icon">📍</div><div><strong>{CLINICA.direccion.split(',')[0]}</strong><span>{CLINICA.direccion.split(',')[1]?.trim()}</span></div></div>
          </div>
        </div>
      </div>

      <nav className={`${claseNav}${menuAbierto ? ' menu-abierto' : ''}`} aria-label="Principal">
        <div className="main-nav-inner">
          {/* Celular: barra compacta con menú hamburguesa y el botón de turnos siempre a mano */}
          <div className="nav-movil">
            <button type="button" className="nav-hamburguesa" aria-expanded={menuAbierto} aria-controls="menu-principal"
              onClick={() => setMenuAbierto((v) => !v)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                {menuAbierto ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
              <span>{menuAbierto ? 'Cerrar' : 'Menú'}</span>
            </button>
            <button type="button" className="btn-nav-pill btn-nav-solid" onClick={sacarTurno}>Sacar turno</button>
          </div>
          <div className="nav-links" id="menu-principal" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMenuAbierto(false); }}>
            <div className="nav-item"><a href="#inicio" className="nav-link active">Inicio</a></div>
            <div className="nav-item"><a href="#la-doctora" className="nav-link">La doctora</a></div>
            <div className="nav-item">
              <a href="#estudios" className="nav-link">Estudios ▾</a>
              <ul className="dropdown-menu">{ESTUDIOS.map((e) => <li key={e.nombre}><a href="#estudios">{e.titulo}</a></li>)}</ul>
            </div>
            <div className="nav-item"><a href="#cuando-consultar" className="nav-link">¿Cuándo consultar?</a></div>
            <div className="nav-item"><a href="#preparacion" className="nav-link">Preparación</a></div>
            <div className="nav-item"><a href="#coberturas" className="nav-link">Coberturas</a></div>
            <div className="nav-item"><a href="#contacto" className="nav-link">Contacto</a></div>
          </div>
          <div className="nav-action-blocks">
            <button type="button" className="btn-nav-pill btn-nav-urgencia" onClick={() => setAlarmaAbierto(true)}>Señales de alarma</button>
            {/* Siempre el mismo ancho, con o sin sesión: así no se mueve nada al cargar. */}
            <button type="button" className="btn-nav-pill btn-nav-outline btn-nav-portal" onClick={irAlPortal}
              title={s.usuario ? `Sesión iniciada: ${s.usuario.nombre}` : 'Ingresar a Mi Portal'}>
              <span className="btn-nav-avatar" aria-hidden="true">
                {s.usuario?.fotoPerfil
                  ? <img src={s.usuario.fotoPerfil} alt="" />
                  : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>}
              </span>
              Mi Portal
            </button>
            <button type="button" className="btn-nav-pill btn-nav-solid" onClick={sacarTurno}>Turnos</button>
          </div>
        </div>
      </nav>

      {paciente && (
        <div className="banner-paciente">
          <div className="banner-paciente__inner">
            <div className="banner-paciente__info">
              {paciente.fotoPerfil && <img src={paciente.fotoPerfil} alt="" className="banner-paciente__foto" />}
              <span className="badge-rol">Sesión de paciente</span>
              <strong>Hola, {paciente.nombre}</strong>
              {proximo && (
                <span className="banner-paciente__proximo">🔔 Próximo turno: {fechaConDia(proximo.fecha)} a las {proximo.hora} hs ({proximo.motivo || proximo.especialidad})</span>
              )}
            </div>
            <div className="fila-botones">
              <Link to="/portal/turnos" className="btn-nav-pill btn-nav-outline">Mis turnos</Link>
              <Link to="/portal/turnos/nuevo" className="btn-nav-pill btn-nav-solid">+ Nuevo turno</Link>
              <button type="button" className="btn btn-outline" onClick={() => void s.cerrarSesion()}>Cerrar sesión</button>
            </div>
          </div>
        </div>
      )}

      <section className="hero-carousel hero-cardio" aria-roledescription="carrusel" aria-label="Destacados">
        {slides.map((sl, i) => (
          <div key={sl.titulo} className={`hero-slide ${i === slide ? 'active' : ''}`} style={{ backgroundImage: sl.fondo }} aria-hidden={i !== slide}>
            <TrazoECG className="hero-ecg" />
            <div className="hero-corazon" aria-hidden="true">♥</div>
            <div className="hero-slide-content">
              <div className="hero-tag">{sl.tag}</div>
              <h1>{sl.titulo}</h1>
              <p>{sl.desc}</p>
              <button type="button" className="btn-hero-cta btn-hero-cta--blanco" onClick={sl.accion === 'portal' ? irAlPortal : sl.accion === 'online' ? consultaOnline : sacarTurno} tabIndex={i === slide ? 0 : -1}>{sl.cta}</button>
            </div>
          </div>
        ))}
        <button type="button" className="carousel-arrow carousel-prev" onClick={() => setSlide((slide - 1 + slides.length) % slides.length)} aria-label="Anterior">&#10094;</button>
        <button type="button" className="carousel-arrow carousel-next" onClick={() => setSlide((slide + 1) % slides.length)} aria-label="Siguiente">&#10095;</button>
        <div className="carousel-dots">
          {slides.map((sl, i) => <button key={sl.titulo} type="button" className={`carousel-dot ${i === slide ? 'active' : ''}`} onClick={() => setSlide(i)} aria-label={`Ir a la diapositiva ${i + 1}`} />)}
        </div>
        <div className="hero-curve">
          <svg viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0,0 Q720,65 1440,0 L1440,60 L0,60 Z" fill="#ffffff" /></svg>
        </div>
      </section>

      <section className="franja-valores" aria-label="Por qué elegirnos">
        <div><span aria-hidden="true">❤️</span><strong>100% cardiología</strong><p>Un centro dedicado solo al corazón y la circulación.</p></div>
        <div><span aria-hidden="true">🔬</span><strong>{ESTUDIOS.length} estudios en un lugar</strong><p>Consulta, diagnóstico e informe sin ir de un lado a otro.</p></div>
        <div><span aria-hidden="true">📱</span><strong>Turnos online</strong><p>Sacá o cancelá tu turno desde el celular, cuando quieras.</p></div>
        <div><span aria-hidden="true">📄</span><strong>Informes en tu portal</strong><p>Descargá tus estudios apenas están listos.</p></div>
      </section>

      <section className="seccion-publica seccion-medica" id="la-doctora" aria-labelledby="titulo-doctora">
        <div className="seccion-medica__foto">
          {DRA_SOSA.foto
            ? <img src={DRA_SOSA.foto} alt={`Foto de la ${DRA_SOSA.nombreCompleto || DRA_SOSA.nombre}`} />
            : <div className="seccion-medica__iniciales" aria-hidden="true">♥</div>}
        </div>
        <div className="seccion-medica__texto">
          <span className="hero-tag seccion-medica__tag">Conocé a tu cardióloga</span>
          <h2 id="titulo-doctora">{DRA_SOSA.nombreCompleto || DRA_SOSA.nombre}</h2>
          <p className="seccion-medica__titulo">
            {DRA_SOSA.titulo}{DRA_SOSA.matricula && <> · {DRA_SOSA.matricula}</>}
          </p>
          <ul className="seccion-medica__especialidades" aria-label="Especialidades">
            {DRA_SOSA.especialidades.map((e) => <li key={e}>{e}</li>)}
          </ul>
          <ul className="seccion-medica__trayectoria">
            {DRA_SOSA.trayectoria.map((t) => <li key={t}>{t}</li>)}
          </ul>
          <div className="seccion-medica__horarios">
            <strong>🕒 Horarios de atención</strong>
            <dl>
              {DRA_SOSA.horarios.map((h) => (
                <div key={h.dias}><dt>{h.dias}</dt><dd>{h.horas}</dd></div>
              ))}
            </dl>
          </div>
          <div className="seccion-medica__acciones">
            <button type="button" className="btn-hero-cta" onClick={() => sacarTurnoCon(idSosa)}>Sacar turno con la {DRA_SOSA.nombre}</button>
            <a className="btn-ig btn-ig--solido" href={CLINICA.instagramMensaje} target="_blank" rel="noopener noreferrer">💬 Escribile por Instagram</a>
            <a className="link-boton" href={CLINICA.instagram} target="_blank" rel="noopener noreferrer">Ver su Instagram →</a>
          </div>
        </div>
      </section>

      <GaleriaDoctora />

      {otrosProfesionales.length > 0 && (
        <section className="seccion-publica" id="profesionales" aria-labelledby="titulo-profesionales">
          <div className="section-heading"><h2 id="titulo-profesionales">Nuestros profesionales</h2><div className="underline underline--rojo" /></div>
          <p className="seccion-publica__intro">Especialistas que atienden en {CLINICA.nombre}. Sacá turno online con quien prefieras.</p>
          <div className="grilla-profesionales">
            {otrosProfesionales.map((m) => (
              <article key={m.id} className="tarjeta-profesional">
                <div className="tarjeta-profesional__avatar" aria-hidden="true">{iniciales(m.nombre)}</div>
                <h3>{m.nombre}</h3>
                <p className="tarjeta-profesional__esp">{m.especialidad}</p>
                {m.matricula && <p className="tarjeta-profesional__mat">{m.matricula}</p>}
                <button type="button" className="link-boton" onClick={() => sacarTurnoCon(m.id)}>Sacar turno →</button>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="seccion-publica" id="estudios">
        <div className="section-heading"><h2>Nuestros estudios cardiológicos</h2><div className="underline underline--rojo" /></div>
        <p className="seccion-publica__intro">Todo lo que tu corazón necesita para un diagnóstico completo, con cardiólogos especialistas y equipamiento de última generación.</p>
        <div className="grilla-estudios">
          {ESTUDIOS.map((e) => (
            <article className="tarjeta-estudio" key={e.nombre}>
              <div className="tarjeta-estudio__icono" aria-hidden="true">{e.icono}</div>
              <h3>{e.titulo}</h3>
              <p>{e.desc}</p>
              <div className="tarjeta-estudio__pie">
                <span className="tarjeta-estudio__dura">⏱ {e.dura}</span>
                <button type="button" className="link-boton" onClick={sacarTurno}>Sacar turno →</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="seccion-cuando" id="cuando-consultar">
        <div className="seccion-cuando__inner">
          <div>
            <div className="hero-tag">Prevención</div>
            <h2>¿Cuándo consultar al cardiólogo?</h2>
            <p>Las enfermedades del corazón son la primera causa de muerte en Argentina, y muchas se pueden prevenir o tratar a tiempo. Pedí tu turno si te pasa algo de esto:</p>
            <button type="button" className="btn-hero-cta btn-hero-cta--blanco" onClick={sacarTurno}>Pedir mi turno</button>
          </div>
          <ul className="lista-cuando">
            {CUANDO_CONSULTAR.map((c) => <li key={c}><span aria-hidden="true">♥</span>{c}</li>)}
          </ul>
        </div>
        <p className="seccion-cuando__alerta">
          🚨 Si tenés <strong>dolor de pecho intenso que dura más de 15 minutos</strong>, falta de aire repentina o te desmayaste, no esperes un turno: <strong>llamá al 107</strong>.
          <button type="button" className="link-boton link-boton--claro" onClick={() => setAlarmaAbierto(true)}>Ver señales de alarma</button>
        </p>
      </section>

      <section className="novedades-section" id="programas">
        <div className="section-heading"><h2>Programas de prevención</h2><div className="underline underline--rojo" /></div>
        <div className="cards-carousel-wrapper">
          <button type="button" className="carousel-arrow carousel-prev flecha-novedades flecha-novedades--izq" onClick={() => setProgOffset((progOffset - 1 + PROGRAMAS.length) % PROGRAMAS.length)} aria-label="Anterior">&#10094;</button>
          <div className="cards-track">
            {programasVisibles.map((n) => (
              <div className="promo-card" key={n.titulo} onClick={sacarTurno} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && sacarTurno()}>
                <div className="promo-card-img promo-card-img--cardio" style={{ backgroundImage: n.fondo }}>
                  <TrazoECG className="promo-ecg" />
                  <div className="promo-overlay-box promo-overlay-box--transparente"><h3>{n.titulo}</h3><span>{n.sub}</span></div>
                </div>
                <div className="promo-card-body"><h4>{n.titulo.toUpperCase()}</h4><p>{n.desc}</p></div>
              </div>
            ))}
          </div>
          <button type="button" className="carousel-arrow carousel-next flecha-novedades flecha-novedades--der" onClick={() => setProgOffset((progOffset + 1) % PROGRAMAS.length)} aria-label="Siguiente">&#10095;</button>
        </div>
      </section>

      <section className="seccion-publica seccion-publica--suave" id="preparacion">
        <div className="section-heading"><h2>Cómo prepararte para tu estudio</h2><div className="underline underline--rojo" /></div>
        <p className="seccion-publica__intro">Llegá 10 minutos antes con tu DNI, la orden médica y la credencial de tu obra social. Si tu médico te dio otra indicación, seguí la de tu médico.</p>
        <div className="lista-preparacion">
          {PREPARACION.map((p) => (
            <details key={p.estudio} className="preparacion">
              <summary>{p.estudio}</summary>
              <ul>{p.pasos.map((x) => <li key={x}>{x}</li>)}</ul>
            </details>
          ))}
        </div>
      </section>

      <section className="mi-portal-section" id="mi-portal">
        <div className="mi-portal-inner">
          <IlustracionPortal className="portal-photo portal-photo--ilustracion" />
          <div className="portal-info">
            <h2>Mi Portal {CLINICA.nombre}</h2>
            <p className="sub">Tu corazón, siempre a mano.</p>
            <ul className="portal-features">
              <li><div className="feature-badge">📅</div><span>Sacá, mirá y cancelá tus turnos en segundos.</span></li>
              <li><div className="feature-badge">📄</div><span>Descargá los informes de tus estudios apenas están listos.</span></li>
              <li><div className="feature-badge">💊</div><span>Tus recetas y certificados, siempre disponibles.</span></li>
              <li><div className="feature-badge">🔒</div><span>Tus datos de salud, protegidos y solo para vos.</span></li>
            </ul>
            <button type="button" className="btn-portal-ingresar" onClick={irAlPortal}>{paciente ? 'Ir a mis turnos' : 'Ingresar / Crear usuario'}</button>
          </div>
        </div>
      </section>

      <section className="seccion-publica" id="coberturas">
        <div className="section-heading"><h2>Obras sociales y prepagas</h2><div className="underline underline--rojo" /></div>
        <p className="seccion-publica__intro">Atendemos a pacientes particulares y de las siguientes coberturas. Si la tuya no figura, consultanos por WhatsApp.</p>
        {OBRAS_SOCIALES_CONVENIO.map((g) => (
          <div key={g.grupo} className="coberturas">
            <h3>{g.grupo}</h3>
            <ul>{g.items.filter((x) => !x.startsWith('Otra')).map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        ))}
      </section>

      <section className="franja-cta">
        <div>
          <h2>Tu corazón no espera. Vos tampoco.</h2>
          <p>Sacá tu turno online en menos de un minuto.</p>
        </div>
        <button type="button" className="btn-hero-cta btn-hero-cta--blanco" onClick={sacarTurno}>Sacar turno ahora</button>
      </section>

      <ResenaGoogle />

      <section className="map-banner-section" id="ubicacion">
        <iframe
          className="map-iframe-bg"
          title={`Mapa: ${CLINICA.direccion}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          src={`https://maps.google.com/maps?q=${encodeURIComponent(`${CLINICA.direccion}, Argentina`)}&t=&z=16&ie=UTF8&iwloc=&output=embed`}
        />
        <div className="map-dark-gradient" />
        <div className="map-overlay-content">
          <div className="map-label">Dónde estamos</div>
          <h2>{CLINICA.direccion.split(',')[0]}</h2>
          <p>{CLINICA.direccion.split(',')[1]?.trim()}, Argentina</p>
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${CLINICA.direccion}, Argentina`)}`} target="_blank" rel="noopener noreferrer" className="btn-ver-mapa">Ver mapa</a>
        </div>
      </section>

      <footer className="main-footer" id="contacto">
        <div className="footer-grid">
          <div className="footer-col">
            <div className="clinic-logo logo-footer"><Logo claro /></div>
            <p className="footer-texto">Centro médico dedicado exclusivamente a la salud de tu corazón: prevención, diagnóstico y seguimiento cardiológico.</p>
          </div>
          <div className="footer-col">
            <h4>Pacientes</h4>
            <ul>
              <li><button type="button" className="link-footer" onClick={sacarTurno}>Turnos online</button></li>
              <li><a href="#estudios">Estudios</a></li>
              <li><a href="#preparacion">Preparación para estudios</a></li>
              <li><a href="#coberturas">Obras sociales</a></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>Equipo del centro</h4>
            <ul>
              <li><button type="button" className="link-footer" onClick={irAlPortal}>Acceso médicos y recepción</button></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>Contacto</h4>
            <ul className="footer-contacto">
              <li>📍 {CLINICA.direccion}</li>
              <li>💬 <a href={`https://wa.me/${CLINICA.whatsapp}`} target="_blank" rel="noopener noreferrer">{CLINICA.whatsappTexto}</a></li>
              {CLINICA.conmutador && <li>📞 {CLINICA.conmutador}</li>}
              <li>🕒 {DRA_SOSA.horarios.map((h) => `${h.dias.replace('Lunes a jueves', 'Lun a jue').replace('Viernes', 'Vie')} ${h.horas.replace(/:00/g, '').replace(/ hs$/, '').replace(/\b0(\d)/g, '$1')}`).join(' · ')} hs</li>
              <li className="footer-contacto__ig"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.6" cy="6.4" r="1" fill="currentColor" stroke="none" /></svg> <a href={CLINICA.instagram} target="_blank" rel="noopener noreferrer">{CLINICA.instagramUsuario}</a></li>
            </ul>
          </div>
        </div>
        <div className="footer-promo">
          <div className="footer-promo__texto">
            <p className="footer-promo__titulo">¿Querés una página o un sistema como este?</p>
            <p>
              Sitios web y sistemas de gestión a medida para consultorios, profesionales y comercios:
              turnos online, pacientes y clientes, estadísticas y cobros.
            </p>
            <p className="footer-promo__autor">
              <strong>Angel Ezequiel Gómez Sosa</strong> · Analista Universitario en Sistemas de Información (UNC)
            </p>
          </div>
          <a
            className="footer-promo__wa"
            href={`https://wa.me/5493518140599?text=${encodeURIComponent('Hola Angel, vi la página de CEMECARD y quiero consultarte por una página o sistema.')}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.43 9.44-9.43a9.4 9.4 0 0 1 9.43 9.44c0 5.2-4.24 9.43-9.44 9.43m8.03-17.46A11.3 11.3 0 0 0 12.05.7C5.8.7.7 5.8.7 12.05c0 2 .52 3.95 1.52 5.67L.6 23.3l5.72-1.5a11.3 11.3 0 0 0 5.72 1.46h.01c6.25 0 11.35-5.09 11.35-11.35 0-3.03-1.18-5.88-3.32-8.02" /></svg>
            Escribime por WhatsApp · 351 814-0599
          </a>
        </div>
        <p className="footer-legal">© {new Date().getFullYear()} {CLINICA.nombre} · <Link to="/privacidad">Ver política de privacidad</Link> · <a href="#inicio" onClick={(e) => { e.preventDefault(); irArriba(); }}>Volver arriba ↑</a></p>
      </footer>

      {verArriba && (
        <button type="button" className="volver-arriba" onClick={irArriba} title="Volver arriba" aria-label="Volver arriba">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
        </button>
      )}

      <a
        href={`https://wa.me/${CLINICA.whatsapp}?text=${encodeURIComponent(`Hola ${CLINICA.nombre}, quisiera consultar por un turno.`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="whatsapp-float-btn"
        title="Consultas por WhatsApp"
        aria-label="Consultas por WhatsApp"
      >
        <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z" /></svg>
      </a>

      <AuthModal abierto={loginAbierto} alCerrar={() => setLoginAbierto(false)} volverA={estadoNav?.volverA} />
      <Modal titulo="🚨 Señales de alarma cardíaca" abierto={alarmaAbierto} alCerrar={() => setAlarmaAbierto(false)}>
        <p>Si vos o alguien cerca tiene alguno de estos síntomas, <strong>no esperes un turno</strong>:</p>
        <ul className="lista-alarma">
          <li>Dolor u opresión en el pecho que dura más de 15 minutos o no se va con el reposo.</li>
          <li>Dolor que se extiende al brazo izquierdo, la mandíbula, el cuello o la espalda.</li>
          <li>Falta de aire repentina, sudor frío, náuseas o mareos intensos.</li>
          <li>Desmayo o pérdida de conocimiento.</li>
          <li>Palpitaciones muy rápidas con malestar o mareo.</li>
        </ul>
        <p className="aviso aviso--error"><strong>Llamá al 107 (SAME)</strong> o andá a la guardia más cercana. Cada minuto cuenta.</p>
        <p className="texto-suave">Para consultas que no son urgentes: WhatsApp <a href={`https://wa.me/${CLINICA.whatsapp}`} target="_blank" rel="noopener noreferrer">{CLINICA.whatsappTexto}</a>.</p>
      </Modal>
    </>
  );
}
