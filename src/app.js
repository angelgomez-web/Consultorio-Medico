import { TurnosModule } from './modules/turnos.js';
import { ROLES, ESPECIALIDADES, STORAGE_KEYS } from './config/constants.js';
import { StorageService } from './services/storage.js';
import { AuthService } from './services/auth.js';

const appContainer = document.getElementById('app');
let heroInterval = null;

function render() {
  if (heroInterval) clearInterval(heroInterval);
  const usuario = AuthService.getUsuarioActual();

  // Personal interno entra directo a su Intranet
  if (usuario && usuario.rol !== ROLES.PACIENTE) {
    renderPanelInterno(usuario);
    return;
  }

  renderPortalClinica(usuario);
}

function renderPortalClinica(paciente) {
  const slidesHero = [
    {
      tag: 'Guardias activas',
      titulo: 'Atención las 24 horas, los 365 días del año',
      desc: 'Clínica médica, pediatría y traumatología las 24 horas. Ginecología de 8 a 20 hs.',
      cta: 'Más Información',
      img: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1600&q=80'
    },
    {
      tag: 'Turnos Online',
      titulo: 'Reservá tu consulta médica sin esperas',
      desc: 'Elegí especialidad, profesional y horario disponible desde cualquier dispositivo.',
      cta: 'Sacar Turno Ahora',
      img: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1600&q=80'
    },
    {
      tag: 'Diagnóstico Integral',
      titulo: 'Tecnología médica y resultados digitales',
      desc: 'Laboratorio de análisis clínicos y diagnóstico por imágenes con entrega online.',
      cta: 'Ingresar a Mi Portal',
      img: 'https://images.unsplash.com/photo-1581594693702-fbdc51b2763b?auto=format&fit=crop&w=1600&q=80'
    }
  ];

  const novedades = [
    {
      overlayTitulo: 'Nuevo Centro Médico',
      overlaySub: 'Nuevos servicios en nuestro centro exclusivo',
      titulo: 'NUEVO CENTRO INTEGRAL',
      desc: 'Inauguramos nuevos consultorios externos con más especialidades y atención integral para vos.',
      img: 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=800&q=80'
    },
    {
      overlayTitulo: 'Circuito de la mujer',
      overlaySub: 'La detección temprana mediante estudios salva vidas',
      titulo: 'CIRCUITO DE LA MUJER',
      desc: 'Realizá todos tus controles preventivos ginecológicos y mamarios en una sola jornada.',
      img: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80'
    },
    {
      overlayTitulo: 'Chequeo Preventivo',
      overlaySub: 'Evaluación cardiológica y clínica completa',
      titulo: 'CHEQUEO MÉDICO ANUAL',
      desc: 'Programá tu control anual con laboratorio, electrocardiograma y consulta clínica.',
      img: 'https://images.unsplash.com/photo-1504813184591-01572f98c85f?auto=format&fit=crop&w=800&q=80'
    },
    {
      overlayTitulo: 'Pediatría 24hs',
      overlaySub: 'Cuidado especializado para los más chicos',
      titulo: 'GUARDIA PEDIÁTRICA',
      desc: 'Atención inmediata con profesionales especializados en urgencias infantiles.',
      img: 'https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=800&q=80'
    }
  ];

  appContainer.innerHTML = `
    <!-- TOP HEADER SUPERIOR -->
    <div class="top-header" id="inicio">
      <div class="top-header-inner">
        <a href="#inicio" class="clinic-logo">
          <div class="logo-icon">+</div>
          <div class="logo-text">
            <strong>CLÍNICA INTEGRAL</strong>
            <span>Health Institute</span>
          </div>
        </a>

        <div class="header-info-grid">
          <div class="info-item">
            <div class="info-icon">🕒</div>
            <div>
              <strong>Consultorios externos</strong>
              <span>Lun-Vie: 8 a 20hs | Sáb: 8 a 13hs</span>
            </div>
          </div>
          <div class="info-item">
            <div class="info-icon">📞</div>
            <div>
              <strong>WhatsApp 3704-967116</strong>
              <span>Conmutador: (0370) 442-6700</span>
            </div>
          </div>
          <div class="info-item">
            <div class="info-icon">📍</div>
            <div>
              <strong>Jujuy 364</strong>
              <span>Formosa Capital</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- SMART STICKY NAVBAR CON DESPLEGABLES -->
    <nav class="main-nav" id="smart-navbar">
      <div class="main-nav-inner">
        <div class="nav-links">
          <div class="nav-item">
            <a href="#inicio" class="nav-link active">Home</a>
          </div>

          <div class="nav-item">
            <a href="#mi-portal" class="nav-link">Institucional ▾</a>
            <ul class="dropdown-menu">
              <li><a href="#mi-portal">Nosotros</a></li>
              <li><a href="#novedades">Residencias Médicas</a></li>
              <li><a href="#mi-portal">Campus Virtual</a></li>
              <li><a href="#contacto">Trabajá con nosotros</a></li>
            </ul>
          </div>

          <div class="nav-item">
            <a href="#novedades" class="nav-link">Servicios ▾</a>
            <ul class="dropdown-menu">
              ${ESPECIALIDADES.map(esp => `<li><a href="#novedades">${esp}</a></li>`).join('')}
            </ul>
          </div>

          <div class="nav-item">
            <a href="#mi-portal" class="nav-link">Información ▾</a>
            <ul class="dropdown-menu">
              <li><a href="#mi-portal">Coberturas y Obras Sociales</a></li>
              <li><a href="#mi-portal">Preparación para Estudios</a></li>
              <li><a href="#ubicacion">Cómo Llegar</a></li>
            </ul>
          </div>

          <div class="nav-item">
            <a href="#ubicacion" class="nav-link">Sedes</a>
          </div>

          <div class="nav-item">
            <a href="#contacto" class="nav-link">Contacto</a>
          </div>
        </div>

        <div class="nav-action-blocks">
          <button type="button" class="btn-nav-pill btn-nav-urgencia" id="btn-urgencias">Urgencias</button>
          <button type="button" class="btn-nav-pill btn-nav-outline" id="btn-abrir-modal">
            ${paciente ? `👤 ${paciente.nombre.split(' ')[0]}` : 'Mi Portal Autogestión'}
          </button>
          <button type="button" class="btn-nav-pill btn-nav-solid" id="btn-nav-turnos">
            Turnos
          </button>
        </div>
      </div>
    </nav>

    <!-- BANNER PACIENTE SI YA INICIÓ SESIÓN -->
    ${(() => {
      if (!paciente) return '';
      const proximo = TurnosModule.listarTurnos()
        .filter(t => t.pacienteId === paciente.id && (t.estado === 'PENDIENTE' || t.estado === 'CONFIRMADO'))
        .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))[0];

      return `
        <div style="background: #f0f9ff; border-bottom: 1px solid #bae6fd; padding: 1rem 1.5rem;">
          <div style="max-width: 1140px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
              ${paciente.fotoPerfil ? `<img src="${paciente.fotoPerfil}" alt="${paciente.nombre}" style="width: 64px; height: 64px; border-radius: 50%; object-fit: cover; object-position: center top; border: 3px solid #0284c7; box-shadow: 0 4px 10px rgba(2,132,199,0.25);" />` : ''}
              <span class="badge-rol">Sesión de Paciente</span>
              <strong style="color: var(--azul-marino);">Hola, ${paciente.nombre}</strong>
              ${proximo ? `
                <span style="background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; padding: 0.25rem 0.75rem; border-radius: 999px; font-size: 0.82rem; font-weight: 600;">
                  🔔 Próximo turno: ${proximo.fecha} a las ${proximo.hora} hs (${proximo.especialidad})
                </span>
              ` : ''}
            </div>
            <div style="display: flex; gap: 0.6rem; flex-wrap: wrap;">
              <button type="button" class="btn-nav-pill btn-nav-outline" id="btn-mis-turnos-banner">Mis Turnos</button>
              <button type="button" class="btn-nav-pill btn-nav-solid" id="btn-panel-paciente">+ Nuevo Turno</button>
              <button type="button" class="btn btn-outline" id="btn-logout">Cerrar Sesión</button>
            </div>
          </div>
        </div>
      `;
    })()}

    <!-- CARRUSEL HERO PRINCIPAL CON CURVA INFERIOR -->
    <section class="hero-carousel" id="hero-carousel">
      ${slidesHero.map((s, idx) => `
        <div class="hero-slide ${idx === 0 ? 'active' : ''}" style="background-image: url('${s.img}');">
          <div class="hero-slide-overlay"></div>
          <div class="hero-slide-content">
            <div class="hero-tag">${s.tag}</div>
            <h1>${s.titulo}</h1>
            <p>${s.desc}</p>
            <button type="button" class="btn-hero-cta btn-hero-action">${s.cta}</button>
          </div>
        </div>
      `).join('')}

      <button type="button" class="carousel-arrow carousel-prev" id="hero-prev">&#10094;</button>
      <button type="button" class="carousel-arrow carousel-next" id="hero-next">&#10095;</button>

      <div class="carousel-dots" id="hero-dots">
        ${slidesHero.map((_, idx) => `<button type="button" class="carousel-dot ${idx === 0 ? 'active' : ''}" data-slide="${idx}"></button>`).join('')}
      </div>

      <div class="hero-curve">
        <svg viewBox="0 0 1440 60" preserveAspectRatio="none">
          <path d="M0,0 Q720,65 1440,0 L1440,60 L0,60 Z" fill="#ffffff"></path>
        </svg>
      </div>
    </section>

    <!-- CARRUSEL DE ÚLTIMAS NOVEDADES Y SERVICIOS -->
    <section class="novedades-section" id="novedades">
      <div class="section-heading">
        <h2>Últimas Novedades</h2>
        <div class="underline"></div>
      </div>

      <div class="cards-carousel-wrapper">
        <button type="button" class="carousel-arrow carousel-prev" id="nov-prev" style="background: #fff; color: var(--muted); box-shadow: 0 2px 10px rgba(0,0,0,0.12); left: -18px;">&#10094;</button>
        
        <div class="cards-track" id="novedades-track"></div>
        
        <button type="button" class="carousel-arrow carousel-next" id="nov-next" style="background: #fff; color: var(--muted); box-shadow: 0 2px 10px rgba(0,0,0,0.12); right: -18px;">&#10095;</button>
      </div>
    </section>

    <!-- SECCIÓN "MI PORTAL" -->
    <section class="mi-portal-section" id="mi-portal">
      <div class="mi-portal-inner">
        <img 
          src="https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=700&q=80" 
          alt="Profesional médico con celular" 
          class="portal-photo"
        />

        <div class="portal-info">
          <h2>Mi Portal</h2>
          <p class="sub">Renovado y más fácil de usar.</p>

          <ul class="portal-features">
            <li>
              <div class="feature-badge">📱</div>
              <span>Acceso rápido a turnos, resultados y secciones clave.</span>
            </li>
            <li>
              <div class="feature-badge">📋</div>
              <span>Toda tu información personal en un solo lugar.</span>
            </li>
            <li>
              <div class="feature-badge">📅</div>
              <span>Búsqueda de turnos más simple y ágil.</span>
            </li>
            <li>
              <div class="feature-badge">🔬</div>
              <span>Consulta rápida de resultados de laboratorio.</span>
            </li>
          </ul>

          <button type="button" class="btn-portal-ingresar" id="btn-mi-portal-ingresar">
            ${paciente ? 'Ir a Mis Turnos' : 'Ingresar / Crear Usuario'}
          </button>
        </div>
      </div>
    </section>

    <!-- GOOGLE MAPS DE FONDO CON MARCADOR Y BOTÓN VER MAPA -->
    <section class="map-banner-section" id="ubicacion">
      <iframe 
        class="map-iframe-bg"
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
        src="https://maps.google.com/maps?q=Jujuy%20364,%20Formosa,%20Argentina&t=&z=16&ie=UTF8&iwloc=&output=embed">
      </iframe>
      <div class="map-dark-gradient"></div>

      <div class="map-overlay-content">
        <div class="map-label">Dirección</div>
        <h2>Jujuy 364</h2>
        <p>Formosa Capital, Formosa, Argentina</p>
        <a 
          href="https://www.google.com/maps/search/?api=1&query=Jujuy+364,+Formosa,+Argentina" 
          target="_blank" 
          class="btn-ver-mapa">
          Ver mapa
        </a>
      </div>
    </section>

    <!-- FOOTER OSCURO INSTITUCIONAL -->
    <footer class="main-footer" id="contacto">
      <div class="footer-grid">
        <div class="footer-col">
          <div class="clinic-logo" style="color: #fff; margin-bottom: 1rem;">
            <div class="logo-icon" style="background: #fff; color: var(--indigo);">+</div>
            <div class="logo-text">
              <strong>CLÍNICA INTEGRAL</strong>
              <span style="color: #93c5fd;">Health Institute</span>
            </div>
          </div>
          <p style="font-size: 0.8rem; color: #94a3b8;">Atención médica de excelencia las 24 horas en Formosa Capital.</p>
        </div>

        <div class="footer-col">
          <h4>Pacientes</h4>
          <ul>
            <li><a href="#mi-portal">Turnos online</a></li>
            <li><a href="#novedades">Especialidades</a></li>
            <li><a href="#mi-portal">Coberturas médicas</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h4>Sistema Interno</h4>
          <ul>
            <li><a href="#" id="link-footer-intranet">Acceso Médicos y Recepción</a></li>
            <li><a href="#ubicacion">Sede Central — Jujuy 364</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h4>Contacto</h4>
          <p><strong>WhatsApp Turnos:</strong><br/>+54 9 3704-967116</p>
          <p style="margin-top: 0.6rem;"><strong>Dirección:</strong><br/>Jujuy 364, Formosa Capital</p>
        </div>
      </div>
    </footer>

    <!-- BOTÓN FLOTANTE CIRCULAR DE WHATSAPP -->
    <a href="https://wa.me/5493704967116?text=Hola%2C%20quisiera%20realizar%20una%20consulta%20sobre%20turnos%20m%C3%A9dicos." target="_blank" class="whatsapp-float-btn" title="Consultas por WhatsApp">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z"/>
      </svg>
    </a>
  `;

  /* =========================================================
     LÓGICA DE EFECTOS INTERACTIVOS
     ========================================================= */

  // 1. Smart Sticky Navbar
  const navbar = document.getElementById('smart-navbar');
  let lastScrollY = window.scrollY;

  window.onscroll = () => {
    const currentScrollY = window.scrollY;
    if (currentScrollY > 95) {
      navbar.classList.add('is-pinned');
      if (currentScrollY > lastScrollY) {
        navbar.classList.add('nav-hidden');
      } else {
        navbar.classList.remove('nav-hidden');
      }
    } else {
      navbar.classList.remove('is-pinned', 'nav-hidden');
    }
    lastScrollY = currentScrollY;
  };

  // 2. Carrusel Hero Principal
  let currentSlide = 0;
  const slides = document.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.carousel-dot');

  const showSlide = (index) => {
    currentSlide = (index + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === currentSlide));
    dots.forEach((d, i) => d.classList.toggle('active', i === currentSlide));
  };

  document.getElementById('hero-prev')?.addEventListener('click', () => showSlide(currentSlide - 1));
  document.getElementById('hero-next')?.addEventListener('click', () => showSlide(currentSlide + 1));
  dots.forEach(dot => {
    dot.addEventListener('click', () => showSlide(Number(dot.dataset.slide)));
  });

  heroInterval = setInterval(() => showSlide(currentSlide + 1), 5500);

  // 3. Carrusel de Tarjetas de Novedades
  let novOffset = 0;
  const track = document.getElementById('novedades-track');

  const renderNovedades = () => {
    const visibles = [];
    for (let i = 0; i < 3; i++) {
      visibles.push(novedades[(novOffset + i) % novedades.length]);
    }
    track.innerHTML = visibles.map(item => `
      <div class="promo-card">
        <div class="promo-card-img" style="background-image: url('${item.img}');">
          <div class="promo-overlay-box">
            <h3>${item.overlayTitulo}</h3>
            <span>${item.overlaySub}</span>
          </div>
        </div>
        <div class="promo-card-body">
          <h4>${item.titulo}</h4>
          <p>${item.desc}</p>
        </div>
      </div>
    `).join('');
  };

  renderNovedades();
  document.getElementById('nov-prev')?.addEventListener('click', () => {
    novOffset = (novOffset - 1 + novedades.length) % novedades.length;
    renderNovedades();
  });
  document.getElementById('nov-next')?.addEventListener('click', () => {
    novOffset = (novOffset + 1) % novedades.length;
    renderNovedades();
  });

  // 4. Control del Modal (Login + Crear Usuario) y Acciones
  const abrirModal = () => {
    AuthService.abrirModalLogin(() => render());
  };

  document.getElementById('btn-abrir-modal')?.addEventListener('click', abrirModal);
  document.getElementById('link-footer-intranet')?.addEventListener('click', (e) => {
    e.preventDefault();
    abrirModal();
  });

  const accionPaciente = () => {
    if (!paciente) {
      abrirModal();
    } else {
      window.onscroll = null;
      TurnosModule.renderPortalPaciente(appContainer, paciente, () => render());
    }
  };

  document.getElementById('btn-nav-turnos')?.addEventListener('click', accionPaciente);
  document.getElementById('btn-mi-portal-ingresar')?.addEventListener('click', accionPaciente);
  document.getElementById('btn-panel-paciente')?.addEventListener('click', accionPaciente);
  document.getElementById('btn-mis-turnos-banner')?.addEventListener('click', () => {
    window.onscroll = null;
    TurnosModule.renderPortalPaciente(appContainer, paciente, () => render(), 'lista');
  });
  document.querySelectorAll('.btn-hero-action').forEach(b => b.addEventListener('click', accionPaciente));

  document.getElementById('btn-urgencias')?.addEventListener('click', () => {
    alert('Guardia Médica 24hs - Jujuy 364, Formosa Capital. WhatsApp: 3704-967116.');
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    AuthService.logout();
    render();
  });
}

/* =========================================================
   INTRANET INTERNA (Médico, Recepcionista, Admin)
   ========================================================= */
function renderPanelInterno(usuario) {
  window.onscroll = null;

  const temas = [
    { id: 'clinico', nombre: '🏥 Clínico', css: 'background: #f8fafc;' },
    { id: 'rosa', nombre: '🩹 Rosa Médico', css: 'background: linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%); background-image: radial-gradient(#fda4af 1px, transparent 1px), linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%); background-size: 26px 26px, 100% 100%;' },
    { id: 'celeste', nombre: '🩺 Celeste Estetoscopios', css: 'background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%);' },
    { id: 'naranja', nombre: '🧡 Naranja Cálido', css: 'background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%);' },
    { id: 'verde', nombre: '🌿 Verde Plantitas', css: 'background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);' },
    { id: 'ergo', nombre: '🏃‍♀️ Ergometría / Cardio', css: 'background: linear-gradient(rgba(255,255,255,0.88), rgba(255,255,255,0.92)), url("https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1600&q=80") center/cover fixed;' },
    { id: 'dra', nombre: '👩‍⚕️ Dra. Atendiendo', css: 'background: linear-gradient(rgba(255,255,255,0.88), rgba(255,255,255,0.92)), url("https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=1600&q=80") center/cover fixed;' }
  ];

  const temaGuardado = localStorage.getItem('clinica_tema_intranet') || 'clinico';
  const temaObj = temas.find(t => t.id === temaGuardado) || temas[0];

  appContainer.innerHTML = `
  <style>
      .side-nav-btn {
        width: 100%;
        text-align: left;
        padding: 0.65rem 0.9rem;
        border: none;
        background: transparent;
        border-radius: 10px;
        font-size: 0.9rem;
        font-weight: 600;
        color: #334155;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 0.6rem;
        transition: all 0.2s ease;
      }
      .side-nav-btn:hover {
        background: #f1f5f9;
        color: #0f172a;
      }
      .side-nav-btn.active {
        background: #e0f2fe;
        color: #0369a1;
      }
    </style>
    <div id="intranet-wrapper" style="min-height: 100vh; ${temaObj.css} transition: all 0.35s ease;">
      <div class="top-header" style="background: rgba(255,255,255,0.96); backdrop-filter: blur(8px); border-bottom: 2px solid #e2e8f0;">
        <div class="top-header-inner">
          <div class="clinic-logo">
            <div class="logo-icon">+</div>
            <div class="logo-text">
              <strong>CLÍNICA INTEGRAL</strong>
              <span>Sistema Interno de Gestión</span>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
            <select id="sel-tema-fondo" title="Cambiar fondo del portal" style="padding: 0.4rem 0.65rem; border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; font-size: 0.82rem; font-weight: 600; cursor: pointer;">
              ${temas.map(t => `<option value="${t.id}" ${t.id === temaGuardado ? 'selected' : ''}>${t.nombre}</option>`).join('')}
            </select>

            <button type="button" id="btn-intranet-home" class="btn btn-outline" style="font-weight: 600;">← Volver al Inicio</button>

<div style="position: relative;" id="user-menu-wrapper">
              <button type="button" id="btn-user-menu" style="display: flex; align-items: center; gap: 0.5rem; background: transparent; border: none; cursor: pointer; padding: 0.25rem 0.4rem; border-radius: 10px;">
                ${usuario.fotoPerfil
                  ? `<img src="${usuario.fotoPerfil}" alt="${usuario.nombre}" style="width: 44px; height: 44px; border-radius: 50%; object-fit: cover; object-position: center top; border: 2px solid #1e296b;" />`
                  : `<div style="width: 44px; height: 44px; border-radius: 50%; background: #1e296b; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;">${usuario.nombre.charAt(0)}</div>`
                }
                <div style="line-height: 1.2; text-align: left;">
                  <strong style="font-size: 0.9rem; color: #0f172a;">${usuario.nombre} ▾</strong><br/>
                  <span class="badge-rol" style="font-size: 0.68rem;">${usuario.rol}</span>
                </div>
              </button>

              <div id="user-dropdown" style="display: none; position: absolute; right: 0; top: 110%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 12px 30px rgba(15,23,42,0.14); min-width: 190px; z-index: 9999; overflow: hidden;">
                <button type="button" id="dd-mi-perfil" style="width: 100%; text-align: left; padding: 0.75rem 1rem; border: none; background: #fff; cursor: pointer; font-weight: 600; color: #0f172a; border-bottom: 1px solid #f1f5f9;">
                  👤 Mi Perfil
                </button>
                <button type="button" id="dd-cerrar-sesion" style="width: 100%; text-align: left; padding: 0.75rem 1rem; border: none; background: #fff; cursor: pointer; font-weight: 600; color: #dc2626;">
                  🚪 Cerrar Sesión
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

  <div style="display:flex; min-height:calc(100vh - 64px);">
  <aside style="width:240px; flex-shrink:0; background:#ffffff; border-right:1px solid #e2e8f0; padding:1rem 0.75rem; display:flex; flex-direction:column; gap:0.25rem;">
    <button type="button" class="side-nav-btn" data-side-tab="inicio">🏠 Inicio</button>
    <button type="button" class="side-nav-btn" data-side-tab="turnos">📅 Agenda de Turnos</button>
    <button type="button" class="side-nav-btn" data-side-tab="pacientes">👥 Pacientes</button>
    <button type="button" class="side-nav-btn" data-side-tab="historias">📋 Historias Clínicas</button>
    <button type="button" class="side-nav-btn" data-side-tab="estudios">🔬 Estudios</button>
    <button type="button" class="side-nav-btn" data-side-tab="recetas">💊 Receta Electrónica</button>
    <button type="button" class="side-nav-btn" data-side-tab="estadisticas">📊 Estadísticas</button>
    <button type="button" class="side-nav-btn" data-side-tab="horarios">🕒 Horarios Médicos</button>
    <button type="button" class="side-nav-btn" data-side-tab="feriados">🚫 Feriados</button>
    <button type="button" class="side-nav-btn" data-side-tab="perfil">👤 Mi Perfil</button>
    <div style="margin-top:auto; border-top:1px solid #e2e8f0; padding-top:0.5rem;">
      <button type="button" class="side-nav-btn" data-side-tab="ajustes">⚙️ Ajustes</button>
    </div>
  </aside>
  <main id="intranet-main" style="flex:1; padding:1.5rem; overflow-x:auto;"></main>
</div>
    </div>

    <!-- BOTÓN Y PANEL FLOTANTE DE GLADYS BOT -->
    <button type="button" id="btn-gladys-bot" title="Consultar a Gladys Bot (Cardióloga IA)"
      style="position: fixed; bottom: 24px; right: 24px; z-index: 9000; background: linear-gradient(135deg, #db2777, #7c3aed); color: #fff; border: none; border-radius: 999px; padding: 0.85rem 1.25rem; font-weight: 700; font-size: 0.92rem; box-shadow: 0 10px 25px rgba(124,58,237,0.4); cursor: pointer; display: flex; align-items: center; gap: 0.5rem;">
      👩‍⚕️ Gladys Bot
    </button>

    <div id="gladys-panel" style="display: none; position: fixed; bottom: 86px; right: 24px; width: 340px; max-width: calc(100vw - 32px); background: #fff; border-radius: 14px; box-shadow: 0 20px 45px rgba(0,0,0,0.28); z-index: 9001; overflow: hidden; border: 1px solid #e2e8f0;">
      <div style="background: linear-gradient(135deg, #db2777, #7c3aed); color: #fff; padding: 0.9rem 1rem; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <strong>👩‍⚕️ Gladys Bot</strong>
          <div style="font-size: 0.72rem; opacity: 0.9;">Asistente Cardióloga IA</div>
        </div>
        <button type="button" id="btn-cerrar-gladys" style="background: none; border: none; color: #fff; font-size: 1.4rem; cursor: pointer;">&times;</button>
      </div>
      <div id="gladys-mensajes" style="height: 250px; overflow-y: auto; padding: 0.85rem; font-size: 0.84rem; display: flex; flex-direction: column; gap: 0.6rem; background: #faf5ff;">
        <div style="background: #fff; padding: 0.6rem 0.75rem; border-radius: 10px; border: 1px solid #e9d5ff;">
          Hola Dra., soy <strong>Gladys Bot</strong> ❤️. Consultame dudas rápidas sobre <em>Riesgo Quirúrgico, ECG, EcoDoppler, Holter, Presurometría o Ergometría</em>.
        </div>
      </div>
      <form id="form-gladys" style="display: flex; gap: 0.4rem; padding: 0.6rem; border-top: 1px solid #e2e8f0; background: #fff;">
        <input type="text" id="inp-gladys" placeholder="Ej: valores normales presurometría..." style="flex: 1; padding: 0.5rem 0.7rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.84rem;" required />
        <button type="submit" style="background: #7c3aed; color: #fff; border: none; border-radius: 8px; padding: 0.5rem 0.85rem; font-weight: 700; cursor: pointer;">Enviar</button>
      </form>
    </div>
  `;

  const main = document.getElementById('intranet-main');
  TurnosModule.renderAgendaInterna(main, usuario, () => renderPanelInterno(usuario), 'inicio');
document.querySelectorAll('[data-side-tab]').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.sideTab;
    TurnosModule.renderAgendaInterna(main, usuario, () => renderPanelInterno(usuario), tab);
  });
});
  document.getElementById('btn-intranet-home').addEventListener('click', () => renderPortalClinica(null));
const btnUserMenu = document.getElementById('btn-user-menu');
const userDropdown = document.getElementById('user-dropdown');
btnUserMenu?.addEventListener('click', (e) => {
  e.stopPropagation();
  userDropdown.style.display = userDropdown.style.display === 'block' ? 'none' : 'block';
});
document.addEventListener('click', () => {
  if (userDropdown) userDropdown.style.display = 'none';
});

document.getElementById('dd-mi-perfil')?.addEventListener('click', () => {
  userDropdown.style.display = 'none';
  TurnosModule.renderAgendaInterna(main, usuario, () => renderPanelInterno(usuario), 'perfil');
});

document.getElementById('dd-cerrar-sesion')?.addEventListener('click', () => {
  AuthService.logout();
  render();
});

  document.getElementById('sel-tema-fondo').addEventListener('change', (e) => {
    const nuevo = e.target.value;
    localStorage.setItem('clinica_tema_intranet', nuevo);
    const encontrado = temas.find(t => t.id === nuevo);
    if (encontrado) {
      document.getElementById('intranet-wrapper').style.cssText = `min-height: 100vh; ${encontrado.css} transition: all 0.35s ease;`;
    }
  });
// Lógica Gladys Bot
const gPanel = document.getElementById('gladys-panel');
const moverAlerta = (chatAbierto) => {
  const todos = Array.from(document.querySelectorAll('div'));
  const alerta = todos.find(el =>
    el.style.position === 'fixed' &&
    (el.textContent.includes('INFORMES ATRASADOS') || el.textContent.includes('Informes'))
  );
  if (alerta) {
    alerta.style.transition = 'bottom 0.25s ease';
    alerta.style.bottom = chatAbierto ? '540px' : '90px';
  }
};

document.getElementById('btn-gladys-bot').addEventListener('click', () => {
  const abrir = gPanel.style.display === 'none' || gPanel.style.display === '';
  gPanel.style.display = abrir ? 'block' : 'none';
  moverAlerta(abrir);
});

document.getElementById('btn-cerrar-gladys').addEventListener('click', () => {
  gPanel.style.display = 'none';
  moverAlerta(false);
});

  document.getElementById('form-gladys').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('inp-gladys');
    const q = inp.value.trim();
    if (!q) return;
    const box = document.getElementById('gladys-mensajes');
    box.innerHTML += `<div style="align-self: flex-end; background: #7c3aed; color: #fff; padding: 0.5rem 0.75rem; border-radius: 10px; max-width: 85%;">${q}</div>`;
    inp.value = '';

    const ql = q.toLowerCase();
    let resp = 'Te sugiero correlacionar los hallazgos con la clínica del paciente, factores de riesgo cardiovascular y estudios previos. Podés consultar sobre ECG, Holter, Presurometría, Ergometría, EcoDoppler o Riesgo Quirúrgico.';
    if (ql.includes('holter')) resp = '<strong>Holter 24hs:</strong> Evaluar ritmo de base, FC mín/máx/promedio, extrasístoles supraventriculares/ventriculares, pausas >2.0s y cambios del segmento ST.';
    else if (ql.includes('presuro') || ql.includes('mapa')) resp = '<strong>Presurometría (MAPA):</strong> Referencia promedio 24hs &lt;130/80 mmHg, diurno &lt;135/85 mmHg, nocturno &lt;120/70 mmHg. Verificar patrón dipper (descenso nocturno 10-20%).';
    else if (ql.includes('ecg') || ql.includes('electro')) resp = '<strong>ECG:</strong> Revisar frecuencia, ritmo sinusal, eje QRS, PR (120-200 ms), QRS (&lt;120 ms), QTc y alteraciones de repolarización (ST-T).';
    else if (ql.includes('ergo')) resp = '<strong>Ergometría:</strong> Registrar METs alcanzados, % de FC máxima teórica (220 - edad), respuesta presórica, arritmias de esfuerzo y descenso del ST ≥1 mm.';
    else if (ql.includes('riesgo') || ql.includes('rq')) resp = '<strong>Riesgo Quirúrgico:</strong> Evaluar capacidad funcional (≥4 METs), índice de Lee revisado, tipo de cirugía, ECG actual y necesidad de eco-estrés o control de TA/glucemia.';
    else if (ql.includes('doppler') || ql.includes('cuello') || ql.includes('miembros')) resp = '<strong>EcoDoppler:</strong> Valorar espesor íntima-media, presencia de placas, porcentaje de estenosis por velocidades Doppler y permeabilidad/reflujo venoso en miembros inferiores.';

    setTimeout(() => {
      box.innerHTML += `<div style="align-self: flex-start; background: #fff; padding: 0.6rem 0.75rem; border-radius: 10px; border: 1px solid #e9d5ff; max-width: 90%;">👩‍⚕️ ${resp}</div>`;
      box.scrollTop = box.scrollHeight;
    }, 250);
  });
}

async function init() {
  await StorageService.init();
  render();
}

init();