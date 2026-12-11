import { ROLES } from './config/constants.js';
import { StorageService } from './services/storage.js';
import { AuthService } from './services/auth.js';

const appContainer = document.getElementById('app');

function init() {
  StorageService.init();
  render();
}

function render() {
  const usuario = AuthService.getUsuarioActual();
  if (!usuario) {
    renderLogin();
  } else {
    renderDashboard(usuario);
  }
}

function renderLogin() {
  appContainer.innerHTML = `
    <div class="login-wrapper">
      <div class="card login-card">
        <h2>Clínica Integral</h2>
        <p class="subtitle">Ingresá al sistema de gestión de turnos</p>
        
        <form id="login-form">
          <div class="form-group">
            <label for="email">Correo electrónico</label>
            <input type="email" id="email" placeholder="ej: recepcion@consultorio.com" required />
          </div>
          <div class="form-group">
            <label for="pass">Contraseña</label>
            <input type="password" id="pass" placeholder="••••" required />
          </div>
          <p id="login-error" class="error-msg"></p>
          <button type="submit" class="btn btn-primary">Ingresar</button>
        </form>

        <div class="demo-roles">
          <span class="subtitle">Acceso rápido de prueba (4 roles):</span>
          <div class="demo-grid">
            <button type="button" class="btn btn-outline" data-demo="paciente@consultorio.com">Paciente</button>
            <button type="button" class="btn btn-outline" data-demo="medico@consultorio.com">Médico</button>
            <button type="button" class="btn btn-outline" data-demo="recepcion@consultorio.com">Recepcionista</button>
            <button type="button" class="btn btn-outline" data-demo="admin@consultorio.com">Administrador</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const pass = document.getElementById('pass').value.trim();
    const res = AuthService.login(email, pass);

    if (!res.ok) {
      document.getElementById('login-error').textContent = res.error;
      return;
    }
    render();
  });

  document.querySelectorAll('[data-demo]').forEach(btn => {
    btn.addEventListener('click', () => {
      AuthService.login(btn.dataset.demo, '1234');
      render();
    });
  });
}

function renderDashboard(usuario) {
  const panelesPorRol = {
    [ROLES.PACIENTE]: `
      <div class="card"><h3>Sacar Nuevo Turno</h3><p class="subtitle">Elegí especialidad, profesional y horario disponible.</p></div>
      <div class="card"><h3>Mis Turnos</h3><p class="subtitle">Consultá o cancelá tus próximas citas médicas.</p></div>
    `,
    [ROLES.MEDICO]: `
      <div class="card"><h3>Agenda del Día</h3><p class="subtitle">Pacientes citados hoy y en sala de espera.</p></div>
      <div class="card"><h3>Historias Clínicas</h3><p class="subtitle">Registro de diagnósticos, evolución y recetas.</p></div>
    `,
    [ROLES.RECEPCIONISTA]: `
      <div class="card"><h3>Agenda Global</h3><p class="subtitle">Asignación de turnos, reprogramaciones y recepción.</p></div>
      <div class="card"><h3>Pacientes y Cobros</h3><p class="subtitle">Alta de pacientes, obras sociales y caja diaria.</p></div>
    `,
    [ROLES.ADMIN]: `
      <div class="card"><h3>Staff Médico y Usuarios</h3><p class="subtitle">Gestión de profesionales, especialidades y permisos.</p></div>
      <div class="card"><h3>Reportes y Aranceles</h3><p class="subtitle">Facturación de la clínica, estadísticas y configuración.</p></div>
    `
  };

  appContainer.innerHTML = `
    <header class="navbar">
      <div class="brand">Clínica Integral</div>
      <div class="nav-user">
        <span>${usuario.nombre}</span>
        <span class="badge-rol">${usuario.rol}</span>
        <button id="btn-logout" class="btn btn-outline">Salir</button>
      </div>
    </header>

    <main class="container">
      <h2>Panel de Control</h2>
      <p class="subtitle">Bienvenido/a al sistema de gestión de la clínica.</p>
      <div class="grid-cards">
        ${panelesPorRol[usuario.rol] || ''}
      </div>
    </main>
  `;

  document.getElementById('btn-logout').addEventListener('click', () => {
    AuthService.logout();
    render();
  });
}

init();