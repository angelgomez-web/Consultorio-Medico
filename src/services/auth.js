import { STORAGE_KEYS, ROLES, OBRAS_SOCIALES_CONVENIO } from '../config/constants.js';
import { StorageService } from './storage.js';


export const AuthModule = {
  getUsuarioActivo() {
    const raw = sessionStorage.getItem(STORAGE_KEYS.SESION);
    return raw ? JSON.parse(raw) : null;
  },

  getUsuarioActual() {
    return this.getUsuarioActivo();
  },

  login(email, pass) {
    const usuarios = StorageService.getAll(STORAGE_KEYS.USUARIOS);
    const mailLimpio = email.trim().toLowerCase();
    const encontrado = usuarios.find(
      u => u.email && u.email.toLowerCase() === mailLimpio && u.pass === pass
    );
    if (!encontrado) {
      return { ok: false, error: 'Correo electrónico o contraseña incorrectos.' };
    }
    sessionStorage.setItem(STORAGE_KEYS.SESION, JSON.stringify(encontrado));
    return { ok: true, usuario: encontrado };
  },

  loginRapidoPorRol(rol) {
    const usuarios = StorageService.getAll(STORAGE_KEYS.USUARIOS);
    const encontrado = usuarios.find(u => u.rol === rol);
    if (encontrado) {
      sessionStorage.setItem(STORAGE_KEYS.SESION, JSON.stringify(encontrado));
    }
    return encontrado;
  },

  async enviarCorreo(toEmail, toName, asunto, mensaje) {
    const cfg = window.EMAILJS_CONFIG;
    if (window.emailjs && cfg && cfg.publicKey !== 'TU_PUBLIC_KEY') {
      try {
        await window.emailjs.send(cfg.serviceId, cfg.templateId, {
          to_email: toEmail,
          to_name: toName,
          asunto,
          mensaje
        });
        return true;
      } catch (err) {
        console.warn('No se pudo enviar correo via EmailJS:', err);
      }
    }
    return false;
  },

  validarDatosDisponibles(email, dni) {
    const usuarios = StorageService.getAll(STORAGE_KEYS.USUARIOS);
    if (usuarios.some(u => u.email && u.email.toLowerCase() === email.toLowerCase())) {
      return { ok: false, error: 'Ya existe una cuenta registrada con ese correo electrónico.' };
    }
    if (usuarios.some(u => u.dni === dni)) {
      return { ok: false, error: 'Ya existe un paciente registrado con ese DNI.' };
    }
    return { ok: true };
  },

  async confirmarYCrearPaciente(datos) {
    const nuevoPaciente = {
      id: 'pac-' + Date.now(),
      nombre: datos.nombre,
      dni: datos.dni,
      telefono: datos.telefono,
      email: datos.email,
      emailVerificado: true,
      obraSocial: datos.obraSocial || 'Particular',
      nroAfiliado: datos.nroAfiliado || '',
      medicoCabeceraId: datos.medicoCabeceraId || '',
      fotoPerfil: datos.fotoPerfil || '',
      pass: datos.pass,
      rol: ROLES.PACIENTE,
      creadoEn: new Date().toISOString()
    };

    await StorageService.insert(STORAGE_KEYS.USUARIOS, nuevoPaciente);
    sessionStorage.setItem(STORAGE_KEYS.SESION, JSON.stringify(nuevoPaciente));
    return { ok: true, usuario: nuevoPaciente };
  },

  logout() {
    sessionStorage.removeItem(STORAGE_KEYS.SESION);
  },

  abrirModalLogin(onSuccess) {
    const existente = document.getElementById('modal-auth-overlay');
    if (existente) existente.remove();

    const medicos = StorageService.getAll(STORAGE_KEYS.MEDICOS);
    let datosPendientesRegistro = null;
    let codigoVerificacionGenerado = '';

    const overlay = document.createElement('div');
    overlay.id = 'modal-auth-overlay';
    overlay.style.cssText = 'position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(15,23,42,0.65); display:flex; align-items:center; justify-content:center; z-index:99999; padding:1rem; box-sizing:border-box;';

    overlay.innerHTML = `
      <div style="background:#ffffff; border-radius:12px; width:100%; max-width:520px; max-height:90vh; overflow-y:auto; padding:1.75rem; position:relative; box-shadow:0 20px 45px rgba(0,0,0,0.3); box-sizing:border-box;">
        <button type="button" id="btn-cerrar-modal" style="position:absolute; top:14px; right:16px; background:none; border:none; font-size:1.6rem; color:#64748b; cursor:pointer; line-height:1;">&times;</button>

        <div style="display: flex; gap: 0.5rem; margin-bottom: 1.25rem; border-bottom: 1px solid var(--border); padding-bottom: 0.75rem;">
          <button type="button" id="tab-auth-login" class="btn-nav-pill btn-nav-solid" style="flex: 1;">Iniciar Sesión</button>
          <button type="button" id="tab-auth-registro" class="btn-nav-pill btn-nav-outline" style="flex: 1;">+ Crear Usuario</button>
        </div>

        <!-- VISTA 1: LOGIN POR CORREO -->
        <div id="vista-auth-login">
          <h3 style="color: var(--indigo); margin-bottom: 0.4rem;">Acceso al Portal</h3>
          <p style="font-size: 0.85rem; color: var(--muted); margin-bottom: 1.2rem;">
            Ingresá con tu correo electrónico y contraseña.
          </p>

          <form id="form-login-clinica">
            <div class="form-group">
              <label for="login-email">Correo electrónico</label>
              <input type="email" id="login-email" placeholder="usuario@clinica.com" required />
            </div>
            <div class="form-group">
              <label for="login-pass">Contraseña</label>
              <input type="password" id="login-pass" placeholder="••••" required />
            </div>
            <p id="login-error" class="error-msg"></p>
            <button type="submit" class="btn btn-primary" style="width: 100%;">Ingresar</button>
          </form>

          <div style="margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--border); text-align: center;">
            <p style="font-size: 0.85rem; color: var(--muted); margin-bottom: 0.5rem;">¿Todavía no tenés cuenta?</p>
            <button type="button" id="btn-ir-a-registro" class="btn btn-outline" style="width: 100%;">Crear Nuevo Usuario Paciente</button>
          </div>

          <div style="margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--border);">
            <p style="font-size: 0.78rem; color: var(--muted); margin-bottom: 0.6rem;">Acceso rápido por rol (Demo):</p>
            <div class="demo-roles-grid">
              <button type="button" class="btn btn-outline" data-demo-rol="${ROLES.PACIENTE}">Paciente</button>
              <button type="button" class="btn btn-outline" data-demo-rol="${ROLES.MEDICO}">Médico</button>
              <button type="button" class="btn btn-outline" data-demo-rol="${ROLES.RECEPCIONISTA}">Recepcionista</button>
              <button type="button" class="btn btn-outline" data-demo-rol="${ROLES.ADMIN}">Administrador</button>
            </div>
          </div>
        </div>

        <!-- VISTA 2: CREAR USUARIO -->
        <div id="vista-auth-registro" style="display: none;">
          <h3 style="color: var(--indigo); margin-bottom: 0.35rem;">Crear Cuenta de Paciente</h3>
          <p style="font-size: 0.82rem; color: var(--muted); margin-bottom: 1rem;">
            Los campos con <strong style="color:#dc2626;">*</strong> son obligatorios. Te enviaremos un código de confirmación a tu correo.
          </p>

          <form id="form-registro-paciente">
            <div class="form-group" style="display: flex; align-items: center; gap: 1rem; background: #f8fafc; padding: 0.75rem; border-radius: 8px; border: 1px solid var(--border);">
              <img id="reg-foto-preview" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%2394a3b8'%3E%3Cpath d='M12 12c2.7 0 5-2.3 5-5s-2.3-5-5-5-5 2.3-5 5 2.3 5 5 5zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z'/%3E%3C/svg%3E" alt="Vista previa" style="width: 56px; height: 56px; border-radius: 50%; object-fit: cover; background: #e2e8f0; border: 2px solid var(--celeste);" />
              <div style="flex: 1;">
                <label for="reg-foto" style="font-size: 0.82rem; margin-bottom: 0.25rem; display: block;">Foto de perfil (opcional)</label>
                <input type="file" id="reg-foto" accept="image/*" style="font-size: 0.78rem; width: 100%;" />
              </div>
            </div>

            <div class="form-group">
              <label for="reg-nombre">Nombre completo <span style="color:#dc2626;">*</span></label>
              <input type="text" id="reg-nombre" placeholder="Ej: María Laura Fernández" required />
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem;">
              <div class="form-group">
                <label for="reg-dni">DNI <span style="color:#dc2626;">*</span></label>
                <input type="text" id="reg-dni" placeholder="Sin puntos (Ej: 34567890)" required />
              </div>
              <div class="form-group">
                <label for="reg-telefono">Teléfono WhatsApp <span style="color:#dc2626;">*</span></label>
                <input type="tel" id="reg-telefono" placeholder="Ej: 3704556677" required />
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem;">
              <div class="form-group">
                <label for="reg-email">Correo electrónico <span style="color:#dc2626;">*</span></label>
                <input type="email" id="reg-email" placeholder="nombre@mail.com" required />
              </div>
              <div class="form-group">
                <label for="reg-pass">Contraseña <span style="color:#dc2626;">*</span></label>
                <input type="password" id="reg-pass" placeholder="Mínimo 4 caracteres" minlength="4" required />
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem;">
              <div class="form-group">
                <label for="reg-obra">Obra Social (opcional)</label>
                <select id="reg-obra" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;">
                  <option value="Particular">Particular / Sin obra social</option>
                  ${OBRAS_SOCIALES_CONVENIO.map(g => `
                    <optgroup label="${g.grupo}">
                      ${g.items.map(os => `<option value="${os}">${os}</option>`).join('')}
                    </optgroup>
                  `).join('')}
                </select>
              </div>
              <div class="form-group">
                <label for="reg-afiliado">N° de Afiliado (opcional)</label>
                <input type="text" id="reg-afiliado" placeholder="Ej: 00123456-00" />
              </div>
            </div>

            <div class="form-group">
              <label for="reg-medico">Médico de cabecera (opcional)</label>
              <select id="reg-medico" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;">
                <option value="">Ninguno / A elección en cada turno</option>
                ${medicos.map(m => `<option value="${m.id}">${m.nombre} (${m.especialidad})</option>`).join('')}
              </select>
            </div>

            <p id="reg-error" class="error-msg"></p>
            <button type="submit" id="btn-submit-registro" class="btn btn-primary" style="width: 100%;">Continuar y Verificar Correo</button>
          </form>
        </div>

        <!-- VISTA 3: VERIFICACIÓN DE CORREO -->
        <div id="vista-auth-verificacion" style="display: none; text-align: center;">
          <h3 style="color: var(--indigo); margin-bottom: 0.5rem;">Confirmá tu Correo Electrónico</h3>
          <p id="texto-destino-verif" style="font-size: 0.88rem; color: var(--muted); margin-bottom: 1rem;"></p>
          <div id="aviso-demo-codigo" style="background: #fef3c7; color: #92400e; padding: 0.6rem; border-radius: 6px; font-size: 0.82rem; margin-bottom: 1rem;"></div>

          <form id="form-verificar-codigo">
            <div class="form-group">
              <label for="inp-codigo-verif">Código de 6 dígitos</label>
              <input type="text" id="inp-codigo-verif" maxlength="6" placeholder="000000" style="text-align: center; font-size: 1.3rem; letter-spacing: 0.35rem; font-weight: bold;" required />
            </div>
            <p id="verif-error" class="error-msg"></p>
            <button type="submit" class="btn btn-primary" style="width: 100%;">Confirmar Código y Activar Cuenta</button>
          </form>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const cerrar = () => overlay.remove();
    document.getElementById('btn-cerrar-modal').addEventListener('click', cerrar);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) cerrar(); });

    const tabLogin = document.getElementById('tab-auth-login');
    const tabReg = document.getElementById('tab-auth-registro');
    const vistaLogin = document.getElementById('vista-auth-login');
    const vistaReg = document.getElementById('vista-auth-registro');
    const vistaVerif = document.getElementById('vista-auth-verificacion');

    const mostrarLogin = () => {
      vistaLogin.style.display = 'block';
      vistaReg.style.display = 'none';
      vistaVerif.style.display = 'none';
      tabLogin.className = 'btn-nav-pill btn-nav-solid';
      tabReg.className = 'btn-nav-pill btn-nav-outline';
    };

    const mostrarRegistro = () => {
      vistaLogin.style.display = 'none';
      vistaReg.style.display = 'block';
      vistaVerif.style.display = 'none';
      tabReg.className = 'btn-nav-pill btn-nav-solid';
      tabLogin.className = 'btn-nav-pill btn-nav-outline';
    };

    tabLogin.addEventListener('click', mostrarLogin);
    tabReg.addEventListener('click', mostrarRegistro);
    document.getElementById('btn-ir-a-registro').addEventListener('click', mostrarRegistro);

    let fotoBase64 = '';
    document.getElementById('reg-foto').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 160;
          canvas.height = 160;
          canvas.getContext('2d').drawImage(img, 0, 0, 160, 160);
          fotoBase64 = canvas.toDataURL('image/jpeg', 0.75);
          document.getElementById('reg-foto-preview').src = fotoBase64;
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('form-login-clinica').addEventListener('submit', (e) => {
      e.preventDefault();
      const res = this.login(
        document.getElementById('login-email').value,
        document.getElementById('login-pass').value
      );
      if (!res.ok) {
        document.getElementById('login-error').textContent = res.error;
        return;
      }
      cerrar();
      onSuccess(res.usuario);
    });

    document.getElementById('form-registro-paciente').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('reg-email').value.trim();
      const dni = document.getElementById('reg-dni').value.trim();
      const nombre = document.getElementById('reg-nombre').value.trim();

      const valid = this.validarDatosDisponibles(email, dni);
      if (!valid.ok) {
        document.getElementById('reg-error').textContent = valid.error;
        return;
      }

      datosPendientesRegistro = {
        nombre,
        dni,
        telefono: document.getElementById('reg-telefono').value.trim(),
        email,
        pass: document.getElementById('reg-pass').value,
        obraSocial: document.getElementById('reg-obra').value,
        nroAfiliado: document.getElementById('reg-afiliado').value.trim(),
        medicoCabeceraId: document.getElementById('reg-medico').value,
        fotoPerfil: fotoBase64
      };

      codigoVerificacionGenerado = String(Math.floor(100000 + Math.random() * 900000));
      const enviadoPorMail = await this.enviarCorreo(
        email,
        nombre,
        'Código de confirmación de cuenta - Consultorio Médico',
        `Hola ${nombre}, tu código para confirmar tu cuenta de paciente es: ${codigoVerificacionGenerado}`
      );

      vistaReg.style.display = 'none';
      vistaVerif.style.display = 'block';
      document.getElementById('texto-destino-verif').innerHTML = `Enviamos un código de 6 dígitos a <strong>${email}</strong>.`;
      document.getElementById('aviso-demo-codigo').innerHTML = enviadoPorMail
        ? `Revisá tu bandeja de entrada o carpeta de Spam.`
        : `Modo prueba (EmailJS sin configurar): tu código es <strong>${codigoVerificacionGenerado}</strong>`;
    });

    document.getElementById('form-verificar-codigo').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ingresado = document.getElementById('inp-codigo-verif').value.trim();
      if (ingresado !== codigoVerificacionGenerado) {
        document.getElementById('verif-error').textContent = 'El código ingresado no coincide.';
        return;
      }
      const res = await this.confirmarYCrearPaciente(datosPendientesRegistro);
      cerrar();
      onSuccess(res.usuario);
    });

    overlay.querySelectorAll('[data-demo-rol]').forEach(btn => {
      btn.addEventListener('click', () => {
        const user = this.loginRapidoPorRol(btn.dataset.demoRol);
        if (user) {
          cerrar();
          onSuccess(user);
        }
      });
    });
  }
};
export const AuthService = AuthModule;