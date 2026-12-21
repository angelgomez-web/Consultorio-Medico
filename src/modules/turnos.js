import {
  STORAGE_KEYS,
  ESTADOS_TURNO,
  ESTADOS_STYLE,
  ESPECIALIDADES,
  TIPOS_ESTUDIO,
  ROLES,
  OBRAS_SOCIALES_CONVENIO
} from '../config/constants.js';
import { StorageService } from '../services/storage.js';
import { AuthService } from '../services/auth.js';
const SoundFX = {
  ctx: null,
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  },
  // Latido realista "lub-dub"
  latido() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pulso = (offset, freq, dur, vol) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + offset + dur);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(vol, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur);
    };
    pulso(0, 95, 0.14, 0.25);     // "Lub"
    pulso(0.22, 115, 0.12, 0.16); // "Dub"
  },
  // Sonido suave al pasar a "Realizado"
  realizado() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // Do5
    osc.frequency.setValueAtTime(659.25, now + 0.09); // Mi5
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  },
  // Acorde alegre al subir informe ("Informado")
  informado() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.07);
      gain.gain.setValueAtTime(0.1, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.35);
    });
  }
};
let chartsActivos = [];

function destruirCharts() {
  chartsActivos.forEach(c => { try { c.destroy(); } catch {} });
  chartsActivos = [];
}

function getEstudioMeta(nombre) {
  return (TIPOS_ESTUDIO || []).find(e => e.nombre === nombre) || { nombre: nombre || 'Consulta', color: '#0284c7', bg: '#e0f2fe' };
}

function getEstadoMeta(estado) {
  const map = ESTADOS_STYLE || {
    PENDIENTE: { label: 'PENDIENTE', color: '#b45309', bg: '#fef3c7', border: '#f59e0b' },
    CONFIRMADO: { label: 'CONFIRMADO', color: '#0369a1', bg: '#e0f2fe', border: '#0ea5e9' },
    EN_ESPERA: { label: 'EN ESPERA', color: '#6d28d9', bg: '#ede9fe', border: '#8b5cf6' },
    ATENDIDO: { label: 'ATENDIDO', color: '#15803d', bg: '#dcfce7', border: '#22c55e' },
    CANCELADO: { label: 'CANCELADO', color: '#b91c1c', bg: '#fee2e2', border: '#ef4444' }
  };
  return map[estado] || { label: estado, color: '#334155', bg: '#f1f5f9', border: '#cbd5e1' };
}

function generarRangoHoras(inicio, fin, intervaloMin = 30) {
  if (!inicio || !fin) return [];
  const [h1, m1] = inicio.split(':').map(Number);
  const [h2, m2] = fin.split(':').map(Number);
  let actual = h1 * 60 + m1;
  const limite = h2 * 60 + m2;
  const out = [];
  const paso = Math.max(10, Number(intervaloMin) || 30);
  while (actual <= limite) {
    const hh = String(Math.floor(actual / 60)).padStart(2, '0');
    const mm = String(actual % 60).padStart(2, '0');
    out.push(`${hh}:${mm}`);
    actual += paso;
  }
  return out;
}

export const TurnosModule = {
  calcularEdad(fechaNac) {
  if (!fechaNac) return '';
  const hoy = new Date();
  const nac = new Date(fechaNac + 'T12:00:00');
  let edad = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
  return edad >= 0 ? `${edad} años` : '';
},

abrirModalAltaPaciente(dniInicial = '', onGuardado = null) {
  document.getElementById('modal-alta-pac-rapida')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'modal-alta-pac-rapida';
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.55); display:flex; align-items:center; justify-content:center; z-index:9999; padding:1rem;';

  overlay.innerHTML = `
    <div style="background:#fff; border-radius:12px; width:100%; max-width:520px; padding:1.5rem; box-shadow:0 20px 40px rgba(0,0,0,0.2); border-top:4px solid #0d9488; font-size:0.95rem; color:#0f172a;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
        <h3 style="margin:0; color:#0f172a;">Alta Rápida de Paciente</h3>
        <button type="button" id="btn-cerrar-modal-pac" style="background:none; border:none; font-size:1.3rem; cursor:pointer; color:#64748b;">✕</button>
      </div>
      <form id="form-modal-alta-pac" style="display:grid; grid-template-columns:1fr 1fr; gap:0.85rem;">
        <div class="form-group" style="grid-column:1/-1;">
          <label style="font-weight:600;">Nombre y Apellido *</label>
          <input type="text" id="mp-nombre" required style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div class="form-group">
          <label style="font-weight:600;">DNI *</label>
          <input type="text" id="mp-dni" value="${dniInicial}" required style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div class="form-group">
          <label style="font-weight:600;">WhatsApp *</label>
          <input type="tel" id="mp-tel" required placeholder="3704556677" style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div class="form-group">
          <label style="font-weight:600;">Fecha de Nacimiento *</label>
          <input type="date" id="mp-fnac" required style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
          <div id="mp-edad-preview" style="font-size:0.82rem; font-weight:700; color:#0d9488; margin-top:0.2rem;"></div>
        </div>
        <div class="form-group">
          <label style="font-weight:600;">Obra Social</label>
          <input type="text" id="mp-os" value="Particular" style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div class="form-group">
          <label style="font-weight:600;">Peso (kg) <span style="color:#64748b; font-weight:400;">(opcional)</span></label>
          <input type="number" step="0.1" id="mp-peso" placeholder="Ej: 72.5" style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div class="form-group">
          <label style="font-weight:600;">Altura (cm) <span style="color:#64748b; font-weight:400;">(opcional)</span></label>
          <input type="number" id="mp-altura" placeholder="Ej: 170" style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div class="form-group" style="grid-column:1/-1;">
          <label style="font-weight:600;">Médico de Cabecera <span style="color:#64748b; font-weight:400;">(opcional)</span></label>
          <input type="text" id="mp-medico-cab" placeholder="Nombre del profesional" style="width:100%; padding:0.6rem; font-size:0.95rem; border:1px solid #cbd5e1; border-radius:6px;" />
        </div>
        <div style="grid-column:1/-1; display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.5rem;">
          <button type="button" id="btn-cancelar-modal-pac" class="btn-nav-pill btn-nav-outline">Cancelar</button>
          <button type="submit" class="btn-nav-pill btn-nav-solid">Guardar Paciente</button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(overlay);

  const inFnac = document.getElementById('mp-fnac');
  const edadPrev = document.getElementById('mp-edad-preview');
  inFnac?.addEventListener('change', () => {
    const edad = this.calcularEdad(inFnac.value);
    if (edadPrev) edadPrev.textContent = edad ? `Edad: ${edad}` : '';
  });

  const cerrar = () => overlay.remove();
  document.getElementById('btn-cerrar-modal-pac')?.addEventListener('click', cerrar);
  document.getElementById('btn-cancelar-modal-pac')?.addEventListener('click', cerrar);

  document.getElementById('form-modal-alta-pac')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nuevoPac = {
      id: 'pac_' + Date.now(),
      nombre: document.getElementById('mp-nombre').value.trim(),
      dni: document.getElementById('mp-dni').value.trim(),
      telefono: document.getElementById('mp-tel').value.trim(),
      fechaNacimiento: document.getElementById('mp-fnac').value,
      obraSocial: document.getElementById('mp-os').value.trim() || 'Particular',
      peso: document.getElementById('mp-peso').value.trim(),
      altura: document.getElementById('mp-altura').value.trim(),
      medicoCabecera: document.getElementById('mp-medico-cab').value.trim(),
      estudiosIndicados: []
    };

    const key = STORAGE_KEYS.PACIENTES || 'ci_pacientes';
    const todos = StorageService.getAll(key);
    todos.push(nuevoPac);
    StorageService.saveAll(key, todos);

    cerrar();
    if (typeof onGuardado === 'function') onGuardado(nuevoPac);
  });
},
renderAvanceEstudios(paciente, estudiosIndicados = []) {
  const total = estudiosIndicados.length;
  const indicados = estudiosIndicados.filter(e => !e.estado || e.estado === 'Indicado' || e.estado === 'Pendiente').length;
  const realizados = estudiosIndicados.filter(e => e.estado === 'Realizado').length;
  const informados = estudiosIndicados.filter(e => e.estado === 'Informado').length;
  const completados = realizados + informados;
  const porcentaje = total > 0 ? Math.round((informados / total) * 100) : 0;

  const getCategoria = (nombre = '') => {
    const n = nombre.toLowerCase();
    if (n.includes('rmn') || n.includes('reson') || n.includes('neuro') || n.includes('cerebro') || n.includes('tac')) return { icon: '🧠', zona: 0, label: 'Neurología / Imágenes' };
    if (n.includes('ecg') || n.includes('electro') || n.includes('cardio') || n.includes('ergo')) return { icon: '❤️', zona: 1, label: 'Cardiología' };
    if (n.includes('tórax') || n.includes('torax') || n.includes('pulm') || n.includes('espiro')) return { icon: '🫁', zona: 2, label: 'Respiratorio / Tórax' };
    if (n.includes('eco') || n.includes('abdom') || n.includes('endo') || n.includes('gastro')) return { icon: '🩺', zona: 3, label: 'Abdomen / Ecografía' };
    if (n.includes('lab') || n.includes('sangre') || n.includes('hemo') || n.includes('orina') || n.includes('gluc')) return { icon: '🧪', zona: 4, label: 'Laboratorio' };
    return { icon: '🦴', zona: 5, label: 'Óseo / Articular' };
  };

  const getEstilosEstado = (estado) => {
    if (estado === 'Informado') {
      return { color: '#10b981', bg: '#ecfdf5', text: '#059669', badge: '✓ Informado', sub: 'Informe cargado', pulso: false };
    }
    if (estado === 'Realizado') {
      return { color: '#0284c7', bg: '#e0f2fe', text: '#0369a1', badge: 'Realizado', sub: 'En proceso de informe', pulso: true };
    }
    return { color: '#f59e0b', bg: '#fffbeb', text: '#b45309', badge: 'Indicado', sub: 'Pendiente de realización', pulso: true };
  };

  const filasHTML = total === 0
    ? `<p style="color:#64748b; font-size:0.95rem; margin:1.5rem 0; text-align:center;">Sin estudios indicados todavía. Tocá <strong>"+ Indicar estudio"</strong> para comenzar el seguimiento.</p>`
    : estudiosIndicados.map((e, i) => {
        const cat = getCategoria(e.nombre || e.tipo || '');
        const est = getEstilosEstado(e.estado);
        return `
          <div class="seg-fila" data-estudio-idx="${i}" style="display:flex; align-items:center; justify-content:space-between; gap:0.85rem; padding:0.75rem 1rem; background:#fff; border:1px solid #e2e8f0; border-right:5px solid ${est.color}; border-radius:12px; box-shadow:0 2px 6px rgba(15,23,42,0.04); transition:transform 0.2s;">
            <div style="display:flex; align-items:center; gap:0.75rem; min-width:0;">
              <div style="width:42px; height:42px; border-radius:50%; background:${est.bg}; border:2px solid ${est.color}; display:flex; align-items:center; justify-content:center; font-size:1.25rem; flex-shrink:0;" class="${est.pulso ? 'seg-latido' : ''}">
                ${cat.icon}
              </div>
              <div style="min-width:0;">
                <div style="font-weight:700; color:#0f172a; font-size:0.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${e.nombre || 'Estudio'}</div>
                <div style="font-size:0.78rem; color:#64748b;">${cat.label}${e.fecha ? ` • ${e.fecha}` : ''}</div>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.25rem; flex-shrink:0;">
              <span class="${est.pulso ? 'seg-pulso-badge' : ''}" style="background:${est.color}; color:#fff; padding:0.22rem 0.7rem; border-radius:999px; font-size:0.75rem; font-weight:700; letter-spacing:0.01em;">
                ${est.badge}
              </span>
              <div style="display:flex; align-items:center; gap:0.4rem;">
                <span style="font-size:0.72rem; color:#64748b;">${est.sub}</span>
                ${e.estado !== 'Informado' ? `
                  <button type="button" class="btn-avanzar-estudio" data-idx="${i}" data-next="${e.estado === 'Realizado' ? 'Informado' : 'Realizado'}" style="border:1px solid ${est.color}; background:${est.bg}; color:${est.text}; border-radius:6px; padding:0.12rem 0.45rem; font-size:0.7rem; font-weight:700; cursor:pointer;">
                    ${e.estado === 'Realizado' ? 'Subir informe' : 'Marcar realizado'}
                  </button>
                ` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');

  return `
    <style>
      @keyframes segLatido {
        0%, 100% { transform: scale(1); }
        14% { transform: scale(1.12); }
        28% { transform: scale(1); }
        42% { transform: scale(1.08); }
        70% { transform: scale(1); }
      }
      @keyframes segTrazoECG {
        0% { stroke-dashoffset: 600; }
        100% { stroke-dashoffset: 0; }
      }
      @keyframes segPulsoRing {
        0% { box-shadow: 0 0 0 0 rgba(2, 132, 199, 0.35); }
        70% { box-shadow: 0 0 0 8px rgba(2, 132, 199, 0); }
        100% { box-shadow: 0 0 0 0 rgba(2, 132, 199, 0); }
      }
      .seg-latido { animation: segLatido 1.4s ease-in-out infinite; }
      .seg-pulso-badge { animation: segPulsoRing 1.6s infinite; }
      .seg-ecg-linea { stroke-dasharray: 600; animation: segTrazoECG 2.8s linear infinite; }
      .seg-fila:hover { transform: translateX(3px); }
    </style>

    <div class="seg-wrapper" data-pac-id="${paciente?.id || ''}" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:16px; padding:1.25rem; margin-top:1rem;">
      <!-- Cabecera con ECG animado y control de sonido -->
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
        <div>
          <h3 style="margin:0; font-size:1.1rem; color:#0f172a;">Seguimiento de Estudios del Paciente</h3>
          <div style="font-size:0.8rem; color:#64748b;">Indicado → Realizado → Informado</div>
        </div>
        <div style="display:flex; align-items:center; gap:0.75rem;">
          <svg width="160" height="32" viewBox="0 0 220 40" style="overflow:visible;">
            <path d="M0 22 L40 22 L52 10 L62 34 L74 4 L86 38 L98 22 L140 22 L152 12 L162 30 L174 8 L186 34 L196 22 L220 22"
                  fill="none" stroke="#0d9488" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="seg-ecg-linea"/>
          </svg>
          <button type="button" id="btn-toggle-sonido-seg" style="border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:999px; padding:0.35rem 0.75rem; font-size:0.78rem; font-weight:700; cursor:pointer;">
            🔊 Latido: ON
          </button>
        </div>
      </div>

      <!-- Cuerpo principal: Silueta + Filas + Resumen -->
      <div style="display:grid; grid-template-columns:110px 1fr 165px; gap:1rem; align-items:start;">
        <!-- Silueta anatómica -->
        <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:0.5rem; display:flex; justify-content:center;">
          <svg viewBox="0 0 80 200" width="76" height="190">
            <circle cx="40" cy="20" r="14" fill="${total ? '#334155' : '#cbd5e1'}"/>
            <rect x="24" y="38" width="32" height="58" rx="10" fill="${informados ? '#10b981' : realizados ? '#0284c7' : '#f59e0b'}"/>
            <rect x="10" y="42" width="12" height="52" rx="6" fill="#94a3b8"/>
            <rect x="58" y="42" width="12" height="52" rx="6" fill="#94a3b8"/>
            <rect x="25" y="100" width="13" height="72" rx="6" fill="#475569"/>
            <rect x="42" y="100" width="13" height="72" rx="6" fill="#475569"/>
          </svg>
        </div>

        <!-- Lista de estudios -->
        <div style="display:flex; flex-direction:column; gap:0.65rem;">
          ${filasHTML}
        </div>

        <!-- Resumen lateral -->
        <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:0.9rem; text-align:center;">
          <div style="font-size:0.78rem; font-weight:700; color:#334155; margin-bottom:0.5rem;">Resumen</div>
          <div style="font-size:1.35rem; font-weight:800; color:#0f172a;">${informados} de ${total}</div>
          <div style="font-size:0.72rem; color:#64748b; margin-bottom:0.65rem;">Informados (${porcentaje}%)</div>
          <div style="text-align:left; font-size:0.75rem; display:flex; flex-direction:column; gap:0.35rem;">
            <div style="display:flex; justify-content:space-between;"><span style="color:#b45309; font-weight:700;">Indicado</span><span>${indicados}</span></div>
            <div style="display:flex; justify-content:space-between;"><span style="color:#0369a1; font-weight:700;">Realizado</span><span>${realizados}</span></div>
            <div style="display:flex; justify-content:space-between;"><span style="color:#059669; font-weight:700;">Informado</span><span>${informados}</span></div>
          </div>
          <div style="margin-top:0.65rem; font-size:0.7rem; color:#94a3b8;">${completados}/${total} en curso o listos</div>
        </div>
      </div>
    </div>
  `;
},
  getHoyLocal() {
    const ahora = new Date();
    const y = ahora.getFullYear();
    const m = String(ahora.getMonth() + 1).padStart(2, '0');
    const d = String(ahora.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  formatearFechaConDia(fechaISO) {
    if (!fechaISO) return '';
    const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const dt = new Date(fechaISO + 'T12:00:00');
    const [y, m, d] = fechaISO.split('-');
    return `${dias[dt.getDay()]} ${d}/${m}/${y}`;
  },

  listarTurnos() {
    return StorageService.getAll(STORAGE_KEYS.TURNOS);
  },

  listarEstudios() {
    return StorageService.getAll(STORAGE_KEYS.ESTUDIOS || 'clinica_estudios');
  },

  listarHistorias() {
    return StorageService.getAll(STORAGE_KEYS.HISTORIAS || 'clinica_historias');
  },

  listarRecetas() {
    return StorageService.getAll(STORAGE_KEYS.RECETAS || 'clinica_recetas');
  },

  listarPacientes() {
    return StorageService.getAll(STORAGE_KEYS.USUARIOS).filter(u => u.rol === ROLES.PACIENTE);
  },

  listarMedicos(especialidad = '') {
    const medicos = StorageService.getAll(STORAGE_KEYS.MEDICOS);
    if (!especialidad) return medicos;
    return medicos.filter(m => m.especialidad === especialidad);
  },

  listarFeriados() {
    return StorageService.getAll(STORAGE_KEYS.FERIADOS).sort((a, b) => a.fecha.localeCompare(b.fecha));
  },

  obtenerAgendaMedico(medicoId) {
    const agendas = StorageService.getAll(STORAGE_KEYS.AGENDAS);
    return agendas.find(a => a.medicoId === medicoId) || {
      id: 'ag-' + medicoId,
      medicoId,
      diasSemana: [1, 2, 3, 4, 5],
      manana: true,
      mananaInicio: '08:00',
      mananaFin: '12:00',
      tarde: true,
      tardeInicio: '14:00',
      tardeFin: '18:00',
      duracionTurno: 30,
      fechasBloqueadas: []
    };
  },

  calcularDetalleArancel(medico, modalidadPago) {
    const base = medico?.valorConsulta || 15000;
    if (modalidadPago === 'Particular') {
      return { total: base, textoResumen: `Particular: $${base.toLocaleString('es-AR')}` };
    }
    return { total: 0, textoResumen: 'Cubierto por Obra Social / Prepaga' };
  },

  evaluarVentanaRecordatorio(turno) {
    if (turno.estado !== ESTADOS_TURNO.PENDIENTE && turno.estado !== ESTADOS_TURNO.CONFIRMADO) {
      return null;
    }
    const ahora = new Date();
    const fechaHoraTurno = new Date(`${turno.fecha}T${turno.hora}:00`);
    const diffMinutos = (fechaHoraTurno.getTime() - ahora.getTime()) / (1000 * 60);
    const esMismoDia = turno.fecha === this.getHoyLocal();

    if (esMismoDia && diffMinutos > 0 && diffMinutos <= 35 && !turno.recordatorio30mEnviado) {
      return { tipo: '30M', etiqueta: '⏰ Recordatorio 30 min' };
    }
    if (diffMinutos > 35 && diffMinutos <= 1440 && !turno.recordatorio24hEnviado) {
      return { tipo: '24H', etiqueta: '🔔 Recordatorio 24 hs' };
    }
    return null;
  },

  generarLinkWhatsApp(turno, tipoMensaje = 'CONFIRMACION') {
    const telRaw = turno.pacienteTelefono || '';
    if (!telRaw) return '';
    let tel = telRaw.replace(/\D/g, '');
    if (!tel.startsWith('54')) tel = '549' + tel;

    let encabezado = `✅ *CONFIRMACIÓN DE TURNO MÉDICO*`;
    if (tipoMensaje === '24H') encabezado = `🔔 *RECORDATORIO DE TURNO (Mañana)*`;
    if (tipoMensaje === '30M') encabezado = `⏰ *RECORDATORIO: Tu turno es en 30 minutos*`;

    const fechaLindo = this.formatearFechaConDia(turno.fecha);
    const texto = `${encabezado}%0A` +
      `Paciente: *${turno.pacienteNombre}*%0A` +
      `Estudio / Motivo: *${turno.motivo || 'Consulta'}*%0A` +
      `Profesional: *${turno.medicoNombre}*%0A` +
      `Fecha y hora: *${fechaLindo} a las ${turno.hora} hs*%0A` +
      `Cobertura: ${turno.obraSocial}%0A` +
      `Dirección: Jujuy 364, Formosa Capital.`;

    return `https://wa.me/${tel}?text=${texto}`;
  },

  generarLinkWhatsAppEstudio(estudio, telefono) {
    if (!telefono) return '';
    let tel = telefono.replace(/\D/g, '');
    if (!tel.startsWith('54')) tel = '549' + tel;
    const texto = `🔬 *RESULTADO DE ESTUDIO MÉDICO*%0A` +
      `Paciente: *${estudio.pacienteNombre}*%0A` +
      `Estudio: *${estudio.titulo}* (${estudio.tipo})%0A` +
      `Fecha: *${this.formatearFechaConDia(estudio.fecha)}*%0A` +
      `Informe: ${estudio.detalle || 'Disponible en tu Portal de Paciente.'}%0A` +
      `Clínica Integral — Jujuy 364, Formosa Capital.`;
    return `https://wa.me/${tel}?text=${texto}`;
  },

  async enviarEmailNotificacion(toEmail, toName, asunto, mensaje) {
    const cfg = window.EMAILJS_CONFIG;
    if (window.emailjs && cfg && cfg.publicKey !== 'TU_PUBLIC_KEY' && toEmail) {
      try {
        await window.emailjs.send(cfg.serviceId, cfg.templateId, {
          to_email: toEmail,
          to_name: toName,
          asunto,
          mensaje
        });
        return true;
      } catch (err) {
        console.warn('Error al enviar email:', err);
      }
    }
    return false;
  },

  async procesarRecordatoriosAutomaticosEmail() {
    const turnos = this.listarTurnos();
    for (const t of turnos) {
      const ventana = this.evaluarVentanaRecordatorio(t);
      if (!ventana) continue;
      if (t.pacienteEmail) {
        const asunto = ventana.tipo === '30M'
          ? `⏰ Tu turno médico es en 30 minutos (${t.hora} hs)`
          : `🔔 Recordatorio: tenés turno médico mañana a las ${t.hora} hs`;
        const mensaje = `Hola ${t.pacienteNombre}, te recordamos tu turno de ${t.motivo || 'Consulta'} con ${t.medicoNombre} el ${this.formatearFechaConDia(t.fecha)} a las ${t.hora} hs.`;
        await this.enviarEmailNotificacion(t.pacienteEmail, t.pacienteNombre, asunto, mensaje);
      }
      const campoFlag = ventana.tipo === '30M' ? { recordatorio30mEnviado: true } : { recordatorio24hEnviado: true };
      await StorageService.update(STORAGE_KEYS.TURNOS, t.id, campoFlag);
    }
  },

  evaluarDisponibilidad(medicoId, fecha) {
    if (!medicoId || !fecha) return { ok: false, motivo: 'Seleccioná médico y fecha', slots: [] };
    const hoy = this.getHoyLocal();
    if (fecha < hoy) return { ok: false, motivo: 'No se pueden reservar fechas anteriores a hoy.', slots: [] };

    const feriado = this.listarFeriados().find(f => f.fecha === fecha);
    if (feriado) return { ok: false, motivo: `Clínica cerrada: ${feriado.motivo}`, slots: [] };

    const agenda = this.obtenerAgendaMedico(medicoId);
    if ((agenda.fechasBloqueadas || []).includes(fecha)) {
      return { ok: false, motivo: 'El profesional no atiende en esta fecha (licencia / bloqueo).', slots: [] };
    }

    const diaSemana = new Date(fecha + 'T12:00:00').getDay();
    if (!(agenda.diasSemana || []).includes(diaSemana)) {
      return { ok: false, motivo: 'El profesional no tiene consultorio este día de la semana.', slots: [] };
    }

    let horariosBase = [];
    const dur = agenda.duracionTurno || 30;
    if (agenda.manana) {
      horariosBase.push(...generarRangoHoras(agenda.mananaInicio || '08:00', agenda.mananaFin || '12:00', dur));
    }
    if (agenda.tarde) {
      horariosBase.push(...generarRangoHoras(agenda.tardeInicio || '14:00', agenda.tardeFin || '18:00', dur));
    }
    if (horariosBase.length === 0) {
      return { ok: false, motivo: 'El profesional no tiene turnos habilitados.', slots: [] };
    }

    const turnosOcupados = this.listarTurnos()
      .filter(t => t.medicoId === medicoId && t.fecha === fecha && t.estado !== ESTADOS_TURNO.CANCELADO)
      .map(t => t.hora);

    const ahora = new Date();
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();

    const slots = horariosBase.map(hora => {
      const [hh, mm] = hora.split(':').map(Number);
      if (fecha === hoy && (hh * 60 + mm) <= minutosAhora) {
        return { hora, disponible: false, estadoTexto: 'Horario pasado' };
      }
      if (turnosOcupados.includes(hora)) {
        return { hora, disponible: false, estadoTexto: 'Ocupado' };
      }
      return { hora, disponible: true, estadoTexto: 'Disponible' };
    });

    const hayLibres = slots.some(s => s.disponible);
    return { ok: hayLibres, motivo: hayLibres ? '' : 'No quedan horarios disponibles para esta fecha.', slots };
  },

  async asegurarHistoriaClinica(pacienteData) {
    const key = STORAGE_KEYS.HISTORIAS || 'clinica_historias';
    const existentes = this.listarHistorias();
    const ya = existentes.find(h => h.pacienteId === pacienteData.id || (pacienteData.dni && h.pacienteDni === pacienteData.dni));
    if (ya) return ya;
    const nueva = {
      id: 'hc-' + (pacienteData.id || Date.now()),
      pacienteId: pacienteData.id,
      pacienteNombre: pacienteData.nombre,
      pacienteDni: pacienteData.dni || 'S/D',
      antecedentes: '',
      alergias: '',
      medicacionActual: '',
      evoluciones: [],
      creadaEn: new Date().toISOString()
    };
    await StorageService.insert(key, nueva);
    return nueva;
  },

  async crearTurno(datos) {
    const evalDisp = this.evaluarDisponibilidad(datos.medicoId, datos.fecha);
    const slotElegido = evalDisp.slots.find(s => s.hora === datos.hora && s.disponible);
    if (!slotElegido) return { ok: false, error: 'El horario seleccionado ya no está disponible.' };

    const medico = this.listarMedicos().find(m => m.id === datos.medicoId);
    const modalidad = datos.modalidadPago || 'Obra Social';
    const arancelInfo = this.calcularDetalleArancel(medico, modalidad);
    const coberturaFinal = modalidad === 'Particular' ? arancelInfo.textoResumen : (datos.obraSocial || 'Obra Social');
    const esHoy = datos.fecha === this.getHoyLocal();

    const pacId = datos.pacienteId || 'ext-' + Date.now();
    await this.asegurarHistoriaClinica({
      id: pacId,
      nombre: datos.pacienteNombre,
      dni: datos.pacienteDni
    });

    const nuevoTurno = {
      id: 't-' + Date.now(),
      pacienteId: pacId,
      pacienteNombre: datos.pacienteNombre,
      pacienteDni: datos.pacienteDni || 'S/D',
      pacienteTelefono: datos.pacienteTelefono || '',
      pacienteEmail: datos.pacienteEmail || '',
      modalidadPago: modalidad,
      obraSocial: coberturaFinal,
      obraSocialNombre: datos.obraSocial || 'Particular',
      arancelTotal: arancelInfo.total,
      medicoId: medico.id,
      medicoNombre: medico.nombre,
      especialidad: medico.especialidad,
      fecha: datos.fecha,
      hora: datos.hora,
      motivo: datos.motivo || 'Consulta',
      estado: ESTADOS_TURNO.PENDIENTE,
      creadoPorNombre: datos.creadoPorNombre || 'Autogestión Web',
      creadoPorRol: datos.creadoPorRol || 'PACIENTE',
      recordatorio24hEnviado: esHoy,
      recordatorio30mEnviado: false,
      creadoEn: new Date().toISOString()
    };

    await StorageService.insert(STORAGE_KEYS.TURNOS, nuevoTurno);
    return { ok: true, turno: nuevoTurno };
  },

  async cambiarEstado(turnoId, nuevoEstado) {
    const cambios = { estado: nuevoEstado };
    if (nuevoEstado === ESTADOS_TURNO.CANCELADO) {
      cambios.canceladoEn = new Date().toISOString();
    }
    return await StorageService.update(STORAGE_KEYS.TURNOS, turnoId, cambios);
  },
async registrarAuditoria(usuario, accion, detalle = {}) {
    await StorageService.insert('clinica_auditoria', {
      id: 'aud-' + Date.now(),
      usuarioId: usuario?.id || 'anon',
      usuarioNombre: usuario?.nombre || 'Sistema',
      rol: usuario?.rol || 'N/A',
      accion,
      detalle,
      fechaHora: new Date().toISOString()
    });
  },
  verEstudio(estudio) {
    if (estudio.archivoBase64) {
      const win = window.open();
      if (win) {
        win.document.write(`<title>${estudio.titulo}</title><body style="margin:0;text-align:center;background:#0f172a;">
          ${estudio.archivoBase64.startsWith('data:application/pdf')
            ? `<iframe src="${estudio.archivoBase64}" style="width:100vw;height:100vh;border:0;"></iframe>`
            : `<img src="${estudio.archivoBase64}" style="max-width:100%;max-height:100vh;" />`}
        </body>`);
      }
      return;
    }
    alert(`ESTUDIO: ${estudio.titulo}\nPaciente: ${estudio.pacienteNombre}\nFecha: ${this.formatearFechaConDia(estudio.fecha)}\n\n${estudio.detalle || 'Sin observaciones.'}`);
  },

  imprimirEstudio(estudio) {
    const win = window.open('', '_blank', 'width=850,height=650');
    if (!win) return;
    win.document.write(`
      <html><head><title>Imprimir ${estudio.titulo}</title></head>
      <body style="font-family: Arial, sans-serif; padding: 2rem; color: #0f172a;">
        <h2 style="color:#1e296b; margin:0;">CLÍNICA INTEGRAL — Formosa Capital</h2>
        <p style="margin:0 0 1rem; color:#475569;">Jujuy 364 | WhatsApp: +54 9 3704-967116</p>
        <hr/>
        <h3>${estudio.titulo} (${estudio.tipo})</h3>
        <p><strong>Paciente:</strong> ${estudio.pacienteNombre} | <strong>DNI:</strong> ${estudio.pacienteDni}</p>
        <p><strong>Fecha:</strong> ${this.formatearFechaConDia(estudio.fecha)} | <strong>Profesional:</strong> ${estudio.profesional}</p>
        <div style="margin-top:1rem; padding:1rem; border:1px solid #cbd5e1; border-radius:6px; white-space:pre-wrap;">${estudio.detalle || ''}</div>
        ${estudio.archivoBase64 && estudio.archivoBase64.startsWith('data:image') ? `<img src="${estudio.archivoBase64}" style="max-width:100%; margin-top:1rem;"/>` : ''}
        <script>window.onload = function(){ window.print(); }</script>
      </body></html>
    `);
    win.document.close();
  },

  descargarEstudio(estudio) {
    if (estudio.archivoBase64) {
      const link = document.createElement('a');
      link.href = estudio.archivoBase64;
      link.download = estudio.archivoNombre || `${estudio.titulo.replace(/\s+/g, '_')}.pdf`;
      link.click();
      return;
    }
    const contenido = `CLÍNICA INTEGRAL - FORMOSA CAPITAL (Jujuy 364)\n` +
      `Fecha: ${this.formatearFechaConDia(estudio.fecha)}\n` +
      `Paciente: ${estudio.pacienteNombre} (DNI: ${estudio.pacienteDni})\n` +
      `Estudio: ${estudio.titulo} (${estudio.tipo})\n` +
      `Profesional: ${estudio.profesional}\n--------------------------------------------------\n${estudio.detalle}\n`;
    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Resultado_${estudio.titulo.replace(/\s+/g, '_')}_${estudio.fecha}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  },

  imprimirReceta(receta) {
    const win = window.open('', '_blank', 'width=800,height=650');
    if (!win) return;
    win.document.write(`
      <html><head><title>Receta Electrónica</title></head>
      <body style="font-family: Arial, sans-serif; padding: 2.5rem; color:#0f172a;">
        <div style="border: 2px solid #1e296b; border-radius: 10px; padding: 1.5rem;">
          <h2 style="color:#1e296b; margin:0;">CLÍNICA INTEGRAL — RECETA ELECTRÓNICA</h2>
          <p style="margin:0; color:#475569;">Jujuy 364, Formosa Capital | WhatsApp: +54 9 3704-967116</p>
          <hr style="margin: 1rem 0;" />
          <p><strong>Paciente:</strong> ${receta.pacienteNombre} &nbsp;|&nbsp; <strong>DNI:</strong> ${receta.pacienteDni}</p>
          <p><strong>Fecha:</strong> ${this.formatearFechaConDia(receta.fecha)}</p>
          <div style="margin: 1.5rem 0; min-height: 120px; white-space: pre-wrap; font-size: 1.05rem;"><strong>Rp/</strong>\n${receta.prescripcion}</div>
          <div style="margin-top: 2rem; text-align: right;">
            ${receta.firmaBase64 ? `<img src="${receta.firmaBase64}" style="max-height: 85px; display:block; margin-left:auto;" />` : ''}
            <strong>${receta.medicoNombre}</strong><br/>
            <span style="font-size:0.85rem; color:#475569;">Firma Digital Autorizada</span>
          </div>
        </div>
        <script>window.onload = function(){ window.print(); }</script>
      </body></html>
    `);
    win.document.close();
  },

  // ==========================================
  // PORTAL DEL PACIENTE
  // ==========================================
  renderPortalPaciente(container, pacienteActual, onVolver, tabInicial = 'nuevo') {
    const paciente = AuthService.getUsuarioActual() || pacienteActual;
    this.procesarRecordatoriosAutomaticosEmail();
    const hoy = this.getHoyLocal();
    const todosMisTurnos = this.listarTurnos().filter(t => t.pacienteId === paciente.id);
    const misTurnos = todosMisTurnos.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
    const misEstudios = this.listarEstudios().filter(e => e.pacienteId === paciente.id || (paciente.dni && e.pacienteDni === paciente.dni));
    const misRecetas = this.listarRecetas().filter(r => r.pacienteId === paciente.id || (paciente.dni && r.pacienteDni === paciente.dni));
    const medCabecera = paciente.medicoCabeceraId ? this.listarMedicos().find(m => m.id === paciente.medicoCabeceraId) : null;

    container.innerHTML = `
      <div style="max-width: 1120px; margin: 2rem auto; padding: 0 1.5rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; gap: 1rem;">
          <div style="display: flex; align-items: center; gap: 1rem;">
            ${paciente.fotoPerfil ? `<img src="${paciente.fotoPerfil}" alt="${paciente.nombre}" style="width: 84px; height: 84px; min-width: 84px; aspect-ratio: 1 / 1; flex-shrink: 0; border-radius: 50%; object-fit: cover; object-position: top center; border: 3px solid #0284c7; box-shadow: 0 4px 12px rgba(2,132,199,0.25);" />` : ''}            <div>
              <h2 style="color: var(--indigo);">Mi Portal de Salud</h2>
              <p style="color: var(--muted); font-size: 0.92rem;"><strong>${paciente.nombre}</strong> | DNI: <strong>${paciente.dni || 'S/D'}</strong> | Cobertura: <strong>${paciente.obraSocial || 'Particular'}</strong></p>
            </div>
          </div>
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
            <button type="button" id="tab-pac-nuevo" class="btn-nav-pill ${tabInicial === 'nuevo' ? 'btn-nav-solid' : 'btn-nav-outline'}">+ Sacar Turno</button>
            <button type="button" id="tab-pac-lista" class="btn-nav-pill ${tabInicial === 'lista' ? 'btn-nav-solid' : 'btn-nav-outline'}">📅 Mis Turnos (${misTurnos.length})</button>
            <button type="button" id="tab-pac-estudios" class="btn-nav-pill ${tabInicial === 'estudios' ? 'btn-nav-solid' : 'btn-nav-outline'}">🔬 Mis Estudios (${misEstudios.length})</button>
            <button type="button" id="tab-pac-recetas" class="btn-nav-pill ${tabInicial === 'recetas' ? 'btn-nav-solid' : 'btn-nav-outline'}">💊 Mis Recetas (${misRecetas.length})</button>
            <button type="button" id="tab-pac-perfil" class="btn-nav-pill ${tabInicial === 'perfil' ? 'btn-nav-solid' : 'btn-nav-outline'}">👤 Mis Datos</button>
            <button type="button" id="btn-volver-portal" class="btn btn-outline">← Inicio</button>
          </div>
        </div>

        ${tabInicial === 'nuevo' ? `
          <div class="card" style="max-width: 650px; margin: 0 auto;">
            <h3 style="color: var(--azul-marino); margin-bottom: 1rem;">Solicitar Nuevo Turno</h3>
            <form id="form-nuevo-turno">
              <div class="form-group">
                <label>Especialidad</label>
                <select id="turno-especialidad" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;" required>
                  <option value="">Seleccioná una especialidad...</option>
                  ${ESPECIALIDADES.map(e => `<option value="${e}" ${medCabecera && medCabecera.especialidad === e ? 'selected' : ''}>${e}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Profesional</label>
                <select id="turno-medico" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;" required disabled>
                  <option value="">Primero elegí especialidad</option>
                </select>
              </div>
              <div class="form-group">
                <label>Estudio / Motivo de Consulta *</label>
                <select id="turno-motivo" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px; font-weight:600;" required>
                  ${(TIPOS_ESTUDIO || []).map(est => `<option value="${est.nombre}">${est.nombre}</option>`).join('')}
                </select>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem;">
                <div class="form-group">
                  <label>Modalidad</label>
                  <select id="turno-modalidad" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;">
                    <option value="Obra Social" ${paciente.obraSocial && paciente.obraSocial !== 'Particular' ? 'selected' : ''}>Obra Social / Prepaga</option>
                    <option value="Particular" ${!paciente.obraSocial || paciente.obraSocial === 'Particular' ? 'selected' : ''}>Particular</option>
                  </select>
                </div>
                <div class="form-group" id="box-obra-social">
                  <label>Obra Social (ACLISA / APS)</label>
                  <select id="turno-obra-nombre" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;">
                    <option value="">Seleccioná...</option>
                    ${OBRAS_SOCIALES_CONVENIO.map(g => `<optgroup label="${g.grupo}">${g.items.map(os => `<option value="${os}" ${paciente.obraSocial === os ? 'selected' : ''}>${os}</option>`).join('')}</optgroup>`).join('')}
                  </select>
                </div>
              </div>
              <div class="form-group">
                <label>Fecha</label>
                <input type="date" id="turno-fecha" min="${hoy}" value="${hoy}" required />
              </div>
              <div class="form-group">
                <label>Horario Disponible</label>
                <select id="turno-hora" style="width:100%; padding:0.65rem; border:1px solid var(--border); border-radius:6px;" required disabled></select>
                <small id="turno-aviso-agenda" style="display:block; margin-top:0.35rem; color:#dc2626; font-weight:600;"></small>
              </div>
              <p id="turno-feedback" class="error-msg"></p>
              <button type="submit" id="btn-confirmar-turno" class="btn btn-primary">Confirmar Reserva</button>
            </form>
          </div>
        ` : tabInicial === 'lista' ? `
          <div class="card">
            <h3 style="color: var(--azul-marino); margin-bottom: 1rem;">Mis Turnos (${misTurnos.length})</h3>
            ${misTurnos.length === 0 ? `<p style="color:var(--muted);">No tenés turnos registrados.</p>` : misTurnos.map(t => this.renderTarjetaTurnoPaciente(t)).join('')}
          </div>
        ` : tabInicial === 'estudios' ? `
          <div class="card">
            <h3 style="color: var(--azul-marino); margin-bottom: 1rem;">Mis Estudios y Resultados</h3>
            ${misEstudios.length === 0 ? `<p style="color:var(--muted);">Aún no hay estudios cargados.</p>` : misEstudios.map(est => `
              <div style="border:1px solid #cbd5e1; border-left:5px solid #0284c7; border-radius:8px; padding:1rem; margin-bottom:0.75rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <div>
                  <strong>${est.titulo}</strong> <span style="font-size:0.75rem; background:#e0f2fe; color:#0369a1; padding:0.15rem 0.5rem; border-radius:999px;">${est.tipo}</span>
                  <div style="font-size:0.85rem; color:#334155;">📅 ${this.formatearFechaConDia(est.fecha)} | 👨‍⚕️ ${est.profesional}</div>
                </div>
                <div style="display:flex; gap:0.4rem;">
                  <button type="button" data-ver-est="${est.id}" class="btn btn-outline">👁️ Ver</button>
                  <button type="button" data-imp-est="${est.id}" class="btn btn-outline">🖨️ Imprimir</button>
                  <button type="button" data-desc-est="${est.id}" class="btn-nav-pill btn-nav-solid">⬇️ Descargar</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : tabInicial === 'recetas' ? `
          <div class="card">
            <h3 style="color: var(--azul-marino); margin-bottom: 1rem;">Mis Recetas Electrónicas</h3>
            ${misRecetas.length === 0 ? `<p style="color:var(--muted);">Todavía no tenés recetas emitidas.</p>` : misRecetas.map(r => `
              <div style="border:1px solid #cbd5e1; border-left:5px solid #16a34a; border-radius:8px; padding:1rem; margin-bottom:0.75rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <div>
                  <strong>Receta del ${this.formatearFechaConDia(r.fecha)}</strong> — ${r.medicoNombre}
                  <div style="font-size:0.85rem; color:#334155; margin-top:0.25rem; white-space:pre-wrap;">${r.prescripcion}</div>
                </div>
                <button type="button" data-imp-rec="${r.id}" class="btn-nav-pill btn-nav-solid">🖨️ Imprimir Receta</button>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="card" style="max-width: 650px; margin: 0 auto;">
            <h3 style="color: var(--azul-marino); margin-bottom: 1rem;">Mis Datos Personales</h3>
            <p style="font-size:0.82rem; color:#64748b; margin-bottom:1rem;">Podés actualizar tu teléfono y obra social. Para cambios de DNI o nombre consultá con recepción.</p>
            <form id="form-perfil-pac">
              <div class="form-group"><label>Nombre completo</label><input type="text" value="${paciente.nombre || ''}" disabled style="background:#f1f5f9;" /></div>
              <div class="form-group"><label>DNI</label><input type="text" value="${paciente.dni || ''}" disabled style="background:#f1f5f9;" /></div>
              <div class="form-group"><label>Teléfono WhatsApp</label><input type="tel" id="perf-tel" value="${paciente.telefono || ''}" required /></div>
              <div class="form-group"><label>Obra Social</label><input type="text" id="perf-os" value="${paciente.obraSocial || 'Particular'}" /></div>
              <button type="submit" class="btn btn-primary">Guardar Cambios</button>
            </form>
          </div>
        `}
      </div>
    `;

    document.getElementById('btn-volver-portal').addEventListener('click', onVolver);
    document.getElementById('tab-pac-nuevo').addEventListener('click', () => this.renderPortalPaciente(container, paciente, onVolver, 'nuevo'));
    document.getElementById('tab-pac-lista').addEventListener('click', () => this.renderPortalPaciente(container, paciente, onVolver, 'lista'));
    document.getElementById('tab-pac-estudios').addEventListener('click', () => this.renderPortalPaciente(container, paciente, onVolver, 'estudios'));
    document.getElementById('tab-pac-recetas').addEventListener('click', () => this.renderPortalPaciente(container, paciente, onVolver, 'recetas'));
    document.getElementById('tab-pac-perfil').addEventListener('click', () => this.renderPortalPaciente(container, paciente, onVolver, 'perfil'));

    if (tabInicial === 'estudios') {
      container.querySelectorAll('[data-ver-est]').forEach(b => b.addEventListener('click', () => this.verEstudio(misEstudios.find(x => x.id === b.dataset.verEst))));
      container.querySelectorAll('[data-imp-est]').forEach(b => b.addEventListener('click', () => this.imprimirEstudio(misEstudios.find(x => x.id === b.dataset.impEst))));
      container.querySelectorAll('[data-desc-est]').forEach(b => b.addEventListener('click', () => this.descargarEstudio(misEstudios.find(x => x.id === b.dataset.descEst))));
    }
    if (tabInicial === 'recetas') {
      container.querySelectorAll('[data-imp-rec]').forEach(b => b.addEventListener('click', () => this.imprimirReceta(misRecetas.find(x => x.id === b.dataset.impRec))));
    }
    
    if (tabInicial === 'perfil') {
      document.getElementById('form-perfil-pac').addEventListener('submit', async (e) => {
        e.preventDefault();
        const act = await AuthService.actualizarPerfilPaciente(paciente.id, {
          telefono: document.getElementById('perf-tel').value.trim(),
          obraSocial: document.getElementById('perf-os').value.trim()
        });
        alert('Datos actualizados.');
        this.renderPortalPaciente(container, act || paciente, onVolver, 'perfil');
      });
    }
    if (tabInicial === 'nuevo') {
      const selEsp = document.getElementById('turno-especialidad');
      const selMed = document.getElementById('turno-medico');
      const selFecha = document.getElementById('turno-fecha');
      const selHora = document.getElementById('turno-hora');
      const aviso = document.getElementById('turno-aviso-agenda');
      const actualizarHorarios = () => {
        const ev = this.evaluarDisponibilidad(selMed.value, selFecha.value);
        aviso.textContent = ev.motivo;
        selHora.disabled = !ev.slots.length;
        selHora.innerHTML = ev.slots.map(s => s.disponible ? `<option value="${s.hora}">${s.hora} hs</option>` : `<option value="${s.hora}" disabled>${s.hora} hs (${s.estadoTexto})</option>`).join('');
      };
      const cargarMed = () => {
        const meds = this.listarMedicos(selEsp.value);
        selMed.disabled = !meds.length;
        selMed.innerHTML = meds.map(m => `<option value="${m.id}">${m.nombre}</option>`).join('');
        actualizarHorarios();
      };
      if (selEsp.value) cargarMed();
      selEsp.addEventListener('change', cargarMed);
      selMed.addEventListener('change', actualizarHorarios);
      selFecha.addEventListener('change', actualizarHorarios);

      document.getElementById('form-nuevo-turno').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await this.crearTurno({
          pacienteId: paciente.id,
          pacienteNombre: paciente.nombre,
          pacienteDni: paciente.dni,
          pacienteTelefono: paciente.telefono || '',
          pacienteEmail: paciente.email || '',
          modalidadPago: document.getElementById('turno-modalidad').value,
          obraSocial: document.getElementById('turno-obra-nombre').value,
          medicoId: selMed.value,
          fecha: selFecha.value,
          hora: selHora.value,
          motivo: document.getElementById('turno-motivo').value,
          creadoPorNombre: paciente.nombre,
          creadoPorRol: ROLES.PACIENTE
        });
        if (!res.ok) { document.getElementById('turno-feedback').textContent = res.error; return; }
        this.renderPortalPaciente(container, paciente, onVolver, 'lista');
      });
    }
    container.querySelectorAll('[data-cancelar]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (confirm('¿Cancelar este turno?')) {
          await this.cambiarEstado(btn.dataset.cancelar, ESTADOS_TURNO.CANCELADO);
          this.renderPortalPaciente(container, paciente, onVolver, 'lista');
        }
      });
    });
  },

  renderTarjetaTurnoPaciente(t) {
    const em = getEstadoMeta(t.estado);
    const st = getEstudioMeta(t.motivo);
    const puedeCancelar = t.estado === ESTADOS_TURNO.PENDIENTE || t.estado === ESTADOS_TURNO.CONFIRMADO;
    return `
      <div style="border:1px solid #cbd5e1; border-left:5px solid ${em.border}; background:#fff; border-radius:8px; padding:1rem; margin-bottom:0.75rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
        <div>
          <span style="background:${st.bg}; color:${st.color}; padding:0.2rem 0.6rem; border-radius:999px; font-size:0.78rem; font-weight:700;">${st.nombre}</span>
          <strong style="color:#1e296b; margin-left:0.4rem;">${t.medicoNombre}</strong>
          <div style="font-size:0.9rem; color:#0f172a; margin-top:0.35rem;">📅 <strong>${this.formatearFechaConDia(t.fecha)}</strong> a las <strong>${t.hora} hs</strong> | ${t.obraSocial}</div>
        </div>
        <div style="display:flex; align-items:center; gap:0.5rem;">
          <span style="background:${em.bg}; color:${em.color}; border:1px solid ${em.border}; font-weight:700; font-size:0.76rem; padding:0.25rem 0.65rem; border-radius:999px;">${em.label}</span>
          ${puedeCancelar ? `<button type="button" data-cancelar="${t.id}" class="btn btn-outline" style="color:#dc2626;">Cancelar</button>` : ''}
        </div>
      </div>
    `;
  },
actualizarWidgetInformesPendientes(container, usuario, onVolver) {
    const idWidget = 'widget-alerta-informes';
    const viejo = document.getElementById(idWidget);
    if (viejo) viejo.remove();

    const estudios = this.listarEstudios();
    const pendientes = estudios.filter(e => e.estadoInforme === 'SIN_INFORMAR' || (!e.detalle || !e.detalle.trim()));
    if (pendientes.length === 0) return;

    const ahora = Date.now();
    let maxHoras = 0;
    pendientes.forEach(e => {
      const base = e.realizadoEn ? new Date(e.realizadoEn).getTime() : new Date((e.fecha || this.getHoyLocal()) + 'T09:00:00').getTime();
      const horas = Math.max(0, (ahora - base) / (1000 * 60 * 60));
      if (horas > maxHoras) maxHoras = horas;
    });

    // Semáforo por demora: <24h verde, 24–48h naranja, >48h rojo con animación de pulso/fuego
    let bg = 'linear-gradient(135deg,#16a34a,#15803d)';
    let anim = '';
    let icono = '🟢';
    let texto = 'Informes al día';

    if (maxHoras >= 24 && maxHoras < 48) {
      bg = 'linear-gradient(135deg,#f59e0b,#d97706)';
      icono = '🟠';
      texto = 'Informes por vencer';
    } else if (maxHoras >= 48) {
      bg = 'linear-gradient(135deg,#dc2626,#991b1b)';
      anim = 'animation: pulsoFuego 0.9s infinite alternate;';
      icono = '🔥';
      texto = '¡INFORMES ATRASADOS!';
    }

    if (!document.getElementById('css-alerta-informes')) {
      const style = document.createElement('style');
      style.id = 'css-alerta-informes';
      style.textContent = `
        @keyframes pulsoFuego {
          from { transform: scale(1); box-shadow: 0 0 10px rgba(220,38,38,0.7); }
          to   { transform: scale(1.08); box-shadow: 0 0 26px rgba(239,68,68,1), 0 0 40px rgba(249,115,22,0.85); }
        }
      `;
      document.head.appendChild(style);
    }

    const box = document.createElement('div');
    box.id = idWidget;
    box.style.cssText = `position:fixed; right:20px; bottom:90px; z-index:9999; background:${bg}; color:#fff; padding:0.75rem 1.05rem; border-radius:14px; cursor:pointer; display:flex; align-items:center; gap:0.65rem; font-weight:700; box-shadow:0 8px 20px rgba(15,23,42,0.3); ${anim}`;
    box.innerHTML = `
      <span style="font-size:1.4rem;">${icono}</span>
      <div>
        <div style="font-size:0.82rem; line-height:1.1;">${texto}</div>
        <div style="font-size:0.72rem; opacity:0.9;">Demora máx: ${Math.floor(maxHoras)} hs</div>
      </div>
      <span style="background:#fff; color:#0f172a; min-width:26px; height:26px; border-radius:999px; display:flex; align-items:center; justify-content:center; font-size:0.85rem; font-weight:900;">${pendientes.length}</span>
    `;
   
    box.addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'estudios'));
    document.body.appendChild(box);
  },
  // ==========================================
  // PORTAL INTERNO (MÉDICO, RECEPCIONISTA, ADMIN)
  // ==========================================
  renderAgendaInterna(container, usuario, onVolver, tabActivo = 'inicio', extraPacienteId = null) {
    destruirCharts();
    this.actualizarWidgetInformesPendientes(container, usuario, onVolver);
    const hoy = this.getHoyLocal();
    const medicosDisponibles = this.listarMedicos();

    container.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; gap:0.55rem; margin-bottom:1.5rem; padding:0.85rem; background:rgba(255,255,255,0.92); border-radius:12px; box-shadow:0 4px 15px rgba(15,23,42,0.08); border:1px solid #e2e8f0;">
        ${[
          { id: 'inicio', label: '🏠 Inicio' },
          { id: 'turnos', label: '📅 Agenda de Turnos' },
          { id: 'pacientes', label: '👥 Pacientes' },
          { id: 'historias', label: '📋 Historias Clínicas' },
          { id: 'estudios', label: '🔬 Estudios' },
          { id: 'recetas', label: '💊 Receta Electrónica' },
          { id: 'estadisticas', label: '📊 Estadísticas' },
          { id: 'horarios', label: '🕒 Horarios Médicos' },
          { id: 'feriados', label: '🚫 Feriados' },
          { id: 'perfil_med', label: '👤 Mi Perfil' }
        ].map(t => `
          <button type="button" data-nav-int="${t.id}" style="padding:0.55rem 0.95rem; border-radius:999px; font-weight:700; font-size:0.84rem; cursor:pointer; transition:all 0.2s; border:2px solid ${tabActivo === t.id ? '#1e296b' : '#cbd5e1'}; background:${tabActivo === t.id ? '#1e296b' : '#ffffff'}; color:${tabActivo === t.id ? '#ffffff' : '#1e293b'};">
            ${t.label}
          </button>
        `).join('')}
      </div>
      <div id="contenido-tab-intranet"></div>
    `;

    container.querySelectorAll('[data-nav-int]').forEach(btn => {
      btn.addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, btn.dataset.navInt));
    });

    const tabBox = document.getElementById('contenido-tab-intranet');

    // --- 1. TABLERO INICIO ---
    // --- 0. AJUSTES DE APARIENCIA ---
if (tabActivo === 'ajustes') {
  tabBox.innerHTML = `
    <div class="card" style="max-width:640px;">
      <h3 style="margin-top:0;">⚙️ Ajustes de Apariencia</h3>
      <p style="color:#64748b; font-size:0.9rem;">Elegí el tema de fondo del sistema:</p>
      <div style="display:flex; gap:0.75rem; flex-wrap:wrap; margin-top:1rem;">
        <button type="button" class="btn btn-outline" data-tema="clinico">🏥 Clínico</button>
        <button type="button" class="btn btn-outline" data-tema="rosa">🩹 Rosa Médico</button>
        <button type="button" class="btn btn-outline" data-tema="celeste">🩺 Celeste</button>
        <button type="button" class="btn btn-outline" data-tema="naranja">🧡 Naranja Cálido</button>
        <button type="button" class="btn btn-outline" data-tema="verde">🌿 Verde Plantitas</button>
        <button type="button" class="btn btn-outline" data-tema="ergo">🏃‍♀️ Ergometría</button>
        <button type="button" class="btn btn-outline" data-tema="dra">👩‍⚕️ Dra. Atendiendo</button>
      </div>
    </div>
  `;
  tabBox.querySelectorAll('[data-tema]').forEach(b => {
    b.addEventListener('click', () => {
      const sel = document.getElementById('sel-tema-fondo');
      if (sel) {
        sel.value = b.dataset.tema;
        sel.dispatchEvent(new Event('change'));
      }
    });
  });
  return;
}
    if (tabActivo === 'inicio') {
      const cards = [
        { id: 'turnos', icon: '📅', tit: 'Agenda de Turnos', desc: 'Turnos con colores por estado, estudio y WhatsApp.', bg: 'linear-gradient(135deg,#0284c7,#0369a1)' },
        { id: 'pacientes', icon: '👥', tit: 'Pacientes', desc: 'Buscador para abrir el perfil completo del paciente.', bg: 'linear-gradient(135deg,#0d9488,#0f766e)' },
        { id: 'historias', icon: '📋', tit: 'Historias Clínicas', desc: 'Acceso directo a evoluciones, antecedentes y alergias.', bg: 'linear-gradient(135deg,#7c3aed,#6d28d9)' },
        { id: 'estudios', icon: '🔬', tit: 'Estudios', desc: 'Cargar, ver, descargar, imprimir y enviar por WhatsApp/Mail.', bg: 'linear-gradient(135deg,#db2777,#be185d)' },
        { id: 'recetas', icon: '💊', tit: 'Receta Electrónica', desc: 'Emitir recetas con firma digital en pantalla o imagen.', bg: 'linear-gradient(135deg,#16a34a,#15803d)' },
        { id: 'estadisticas', icon: '📊', tit: 'Estadísticas', desc: 'Gráficos de torta, barras, ingresos y rendimiento.', bg: 'linear-gradient(135deg,#ea580c,#c2410c)' }
      ];
      tabBox.innerHTML = `
        <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:1.25rem;">
          ${cards.map(c => `
            <div data-card-go="${c.id}" style="background:${c.bg}; color:#fff; border-radius:16px; padding:1.5rem; cursor:pointer; box-shadow:0 12px 24px rgba(15,23,42,0.16); transition:transform 0.2s;" onmouseover="this.style.transform='translateY(-5px)'" onmouseout="this.style.transform='translateY(0)'">
              <div style="font-size:2rem; margin-bottom:0.5rem;">${c.icon}</div>
              <h3 style="margin:0 0 0.35rem; font-size:1.2rem;">${c.tit}</h3>
              <p style="margin:0; font-size:0.86rem; opacity:0.92;">${c.desc}</p>
            </div>
          `).join('')}
        </div>
      `;
      tabBox.querySelectorAll('[data-card-go]').forEach(el => {
        el.addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, el.dataset.cardGo));
      });
      return;
    }

    // --- 2. AGENDA DE TURNOS ---
    if (tabActivo === 'turnos') {
      const turnos = this.listarTurnos()
        .filter(t => t.fecha >= hoy)
        .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
      tabBox.innerHTML = `
<div style="display:flex; flex-direction:column; gap:0.75rem; margin-bottom:1rem;">
  <h2 style="color:#0f172a; margin:0; text-align:center;">Agenda de Turnos</h2>
  <div style="text-align:left;">
    <button type="button" id="btn-toggle-alta" class="btn-nav-pill btn-nav-solid">+ Asignar Turno Manual</button>
  </div>
</div>

        <div id="box-alta-recepcion" class="card" style="display:none; margin-bottom:1.5rem; border-top:4px solid #0284c7; background:#f8fafc; font-size:0.95rem;">
          <h3 style="margin-bottom:1rem;">Asignar Nuevo Turno</h3>
          <form id="form-turno-recepcion" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:1rem; font-size:0.95rem; color:#0f172a;">
            <div class="form-group"><label>Nombre *</label><input type="text" id="rec-nombre" required /></div>
            <div class="form-group">
              <label>DNI *</label>
              <input type="text" id="rec-dni" required />
              <div id="aviso-dni-paciente" style="font-size:0.75rem; margin-top:0.25rem; font-weight:600;"></div>
            </div>
            <div class="form-group"><label>WhatsApp *</label><input type="tel" id="rec-telefono" placeholder="3704556677" required /></div>
            <div class="form-group"><label>Mail</label><input type="email" id="rec-email" /></div>
            <div class="form-group"><label>Estudio / Motivo *</label>
              <select id="rec-motivo" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">
                ${(TIPOS_ESTUDIO || []).map(est => `<option value="${est.nombre}">${est.nombre}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Modalidad</label>
              <select id="rec-modalidad" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">
                <option value="Obra Social">Obra Social</option>
                <option value="Particular">Particular</option>
              </select>
            </div>
            <div class="form-group"><label>Obra Social</label>
              <select id="rec-obra" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">
                <option value="Particular">Particular</option>
                ${OBRAS_SOCIALES_CONVENIO.map(g => `<optgroup label="${g.grupo}">${g.items.map(os => `<option value="${os}">${os}</option>`).join('')}</optgroup>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Profesional</label>
              <select id="rec-medico" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">
                ${medicosDisponibles.map(m => `<option value="${m.id}">${m.nombre}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Fecha</label><input type="date" id="rec-fecha" min="${hoy}" value="${hoy}" required /></div>
            <div class="form-group"><label>Hora</label><select id="rec-hora" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;" required></select></div>
            <div style="grid-column:1/-1; text-align:right;"><button type="submit" class="btn-nav-pill btn-nav-solid">Guardar Turno</button></div>
          </form>
        </div>

        <div class="card" style="overflow-x:auto; border:1px solid #cbd5e1;">
          <table style="width:100%; border-collapse:collapse; font-size:0.94rem; text-align:left;">
            <thead>
              <tr style="background:#1e296b; color:#fff;">
                <th style="padding:0.85rem;">Fecha / Hora</th>
                <th style="padding:0.85rem;">Paciente</th>
                <th style="padding:0.85rem;">Estudio</th>
                <th style="padding:0.85rem;">Cobertura</th>
                <th style="padding:0.85rem;">WhatsApp</th>
                <th style="padding:0.85rem;">Estado</th>
              </tr>
            </thead>
            <tbody>
              ${turnos.length === 0 ? `<tr><td colspan="6" style="padding:1.5rem;text-align:center;">Sin turnos cargados.</td></tr>` : turnos.map(t => {
                const em = getEstadoMeta(t.estado);
                const st = getEstudioMeta(t.motivo);
                const wa = this.generarLinkWhatsApp(t);
                return `
                  <tr style="border-bottom:1px solid #e2e8f0; background:#fff;">
                    <td style="padding:0.85rem;"><strong>${this.formatearFechaConDia(t.fecha)}</strong><br/><span style="color:#0284c7; font-weight:800; font-size:1rem;">${t.hora} hs</span></td>
                    <td style="padding:0.85rem;"><strong>${t.pacienteNombre}</strong><br/><span style="font-size:0.82rem; color:#475569;">DNI: ${t.pacienteDni}</span></td>
                    <td style="padding:0.85rem;"><span style="background:${st.bg}; color:${st.color}; border:1px solid ${st.color}40; padding:0.28rem 0.7rem; border-radius:999px; font-weight:700; font-size:0.8rem; display:inline-block;">${st.nombre}</span></td>
                    <td style="padding:0.85rem;"><strong>${t.obraSocial}</strong></td>
                    <td style="padding:0.85rem;">${wa ? `<a href="${wa}" target="_blank" style="background:#dcfce7; color:#15803d; border:1px solid #86efac; padding:0.35rem 0.65rem; border-radius:6px; font-weight:700; font-size:0.78rem; text-decoration:none;">📲 Enviar</a>` : `<span style="color:#94a3b8;">Sin tel.</span>`}</td>
                    <td style="padding:0.85rem;">
                      <select data-estado-id="${t.id}" style="padding:0.4rem 0.6rem; border-radius:8px; font-weight:700; font-size:0.84rem; background:${em.bg}; color:${em.color}; border:2px solid ${em.border}; cursor:pointer;">
                        ${Object.values(ESTADOS_TURNO).map(est => `<option value="${est}" ${t.estado === est ? 'selected' : ''}>${getEstadoMeta(est).label}</option>`).join('')}
                      </select>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      const recMed = document.getElementById('rec-medico');
      const recFecha = document.getElementById('rec-fecha');
      const recHora = document.getElementById('rec-hora');
      const refreshHoras = () => {
        const ev = this.evaluarDisponibilidad(recMed.value, recFecha.value);
        recHora.innerHTML = ev.slots.length ? ev.slots.map(s => s.disponible ? `<option value="${s.hora}">${s.hora} hs</option>` : `<option value="${s.hora}" disabled>${s.hora} hs (${s.estadoTexto})</option>`).join('') : `<option value="">${ev.motivo}</option>`;
      };
      refreshHoras();
      recMed.addEventListener('change', refreshHoras);
      recFecha.addEventListener('change', refreshHoras);
      document.getElementById('btn-toggle-alta').addEventListener('click', () => {
        const b = document.getElementById('box-alta-recepcion');
        b.style.display = b.style.display === 'none' ? 'block' : 'none';
      });
      const inputRecDni = document.getElementById('rec-dni');
const avisoRecDni = document.getElementById('aviso-dni-paciente');

const buscarPacientePorDni = () => {
  const dni = (inputRecDni?.value || '').trim().replace(/\D/g, '');
  if (!dni) {
    if (avisoRecDni) avisoRecDni.innerHTML = '';
    return;
  }

  const pacientes = typeof this.listarPacientes === 'function'
    ? this.listarPacientes()
    : StorageService.getAll(STORAGE_KEYS.PACIENTES || 'ci_pacientes');

  const encontrado = pacientes.find(pac => String(pac.dni || '').replace(/\D/g, '') === dni);

  const inNombre = document.getElementById('rec-nombre');
  const inTel = document.getElementById('rec-telefono');
  const inMail = document.getElementById('rec-email');
  const inOs = document.getElementById('rec-obra');

  if (encontrado) {
    if (inNombre) inNombre.value = encontrado.nombre || '';
    if (inTel) inTel.value = encontrado.telefono || encontrado.whatsapp || '';
    if (inMail) inMail.value = encontrado.mail || encontrado.email || '';
    if (inOs && encontrado.obraSocial) inOs.value = encontrado.obraSocial;
    if (avisoRecDni) {
      avisoRecDni.innerHTML = `<span style="color:#059669;">✅ Paciente encontrado: ${encontrado.nombre}</span>`;
    }
  } else {
    if (avisoRecDni) {
      avisoRecDni.innerHTML = `
        <span style="color:#d97706;">⚠️ Paciente no encontrado.</span>
        <button type="button" id="btn-alta-rapida-dni" style="margin-left:0.4rem; padding:0.15rem 0.5rem; border-radius:6px; border:1px solid #d97706; background:#fffbeb; color:#b45309; font-weight:700; cursor:pointer; font-size:0.72rem;">
          + Dar de alta
        </button>
      `;
      document.getElementById('btn-alta-rapida-dni')?.addEventListener('click', () => {
        this.abrirModalAltaPaciente(dni, (nuevoPac) => {
          if (inNombre) inNombre.value = nuevoPac.nombre;
          if (inTel) inTel.value = nuevoPac.telefono;
          if (inOs) inOs.value = nuevoPac.obraSocial;
          if (avisoRecDni) {
            const edadTxt = this.calcularEdad(nuevoPac.fechaNacimiento);
            avisoRecDni.innerHTML = `
              <div style="background:#dcfce7; color:#166534; border:1px solid #86efac; border-radius:8px; padding:0.55rem 0.75rem; font-size:0.88rem; font-weight:700;">
                ✅ Paciente dado de alta: ${nuevoPac.nombre}${edadTxt ? ` (${edadTxt})` : ''}
              </div>
            `;
          }
        });
      });
    }
  }
};

inputRecDni?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    buscarPacientePorDni();
  }
});
inputRecDni?.addEventListener('blur', buscarPacientePorDni);
      document.getElementById('form-turno-recepcion').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await this.crearTurno({
          pacienteNombre: document.getElementById('rec-nombre').value.trim(),
          pacienteDni: document.getElementById('rec-dni').value.trim(),
          pacienteTelefono: document.getElementById('rec-telefono').value.trim(),
          pacienteEmail: document.getElementById('rec-email').value.trim(),
          motivo: document.getElementById('rec-motivo').value,
          modalidadPago: document.getElementById('rec-modalidad').value,
          obraSocial: document.getElementById('rec-obra').value,
          medicoId: recMed.value,
          fecha: recFecha.value,
          hora: recHora.value,
          creadoPorNombre: usuario.nombre,
          creadoPorRol: usuario.rol
        });
        if (!res.ok) return alert(res.error);
        this.renderAgendaInterna(container, usuario, onVolver, 'turnos');
      });
      tabBox.querySelectorAll('[data-estado-id]').forEach(sel => {
        sel.addEventListener('change', async () => {
          await this.cambiarEstado(sel.dataset.estadoId, sel.value);
          this.renderAgendaInterna(container, usuario, onVolver, 'turnos');
        });
      });
      return;
    }

    // --- 3. PACIENTES (BUSCADOR -> PERFIL COMPLETO) ---
    if (tabActivo === 'pacientes') {
      const pacientes = this.listarPacientes();
      if (extraPacienteId) {
        const p = pacientes.find(x => x.id === extraPacienteId);
        if (p) {
          const ests = this.listarEstudios().filter(e => e.pacienteId === p.id || (p.dni && e.pacienteDni === p.dni));
          tabBox.innerHTML = `
            <button type="button" id="btn-volver-pacs" class="btn btn-outline" style="margin-bottom:1rem;">← Volver al buscador de Pacientes</button>
            <div class="card" style="margin-bottom:1.25rem; border-top:4px solid #0d9488;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
                <div style="display:flex; align-items:center; gap:1rem;">
                  ${p.fotoPerfil ? `<img src="${p.fotoPerfil}" style="width:74px;height:74px;border-radius:50%;object-fit:cover;border:3px solid #0d9488;"/>` : `<div style="width:74px;height:74px;border-radius:50%;background:#0d9488;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.8rem;font-weight:800;">${p.nombre.charAt(0)}</div>`}
                  <div>
                    <h2 style="margin:0;">${p.nombre}</h2>
                    <p style="margin:0; color:#475569;">DNI: <strong>${p.dni}</strong> | Tel: <strong>${p.telefono || 'S/D'}</strong> | Mail: <strong>${p.email || 'S/D'}</strong></p>
                  </div>
                </div>
                <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                  <button type="button" id="btn-pac-ir-hc" class="btn-nav-pill btn-nav-outline">📋 Ver Historia Clínica</button>
                  <button type="button" id="btn-pac-ir-receta" class="btn-nav-pill btn-nav-solid">💊 Hacer Receta Electrónica</button>
                </div>
              </div>
              <form id="form-edit-pac-doc" style="margin-top:1.25rem; display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:0.85rem;">
                <div class="form-group"><label>Nombre</label><input type="text" id="ep-nombre" value="${p.nombre || ''}" required /></div>
                <div class="form-group"><label>DNI</label><input type="text" id="ep-dni" value="${p.dni || ''}" required /></div>
                <div class="form-group"><label>Teléfono WhatsApp</label><input type="tel" id="ep-tel" value="${p.telefono || ''}" /></div>
                <div class="form-group"><label>Obra Social</label><input type="text" id="ep-os" value="${p.obraSocial || 'Particular'}" /></div>
                <button type="submit" form="form-editar-pac" class="btn-nav-pill btn-nav-solid" style="padding:0.45rem 1rem; font-size:0.84rem;">
  💾 Guardar Datos
</button>
              </form>
            </div>
            ${this.renderAvanceEstudios(p, p.estudiosIndicados || [])}
            <div class="card">
              <h3>Estudios del Paciente (${ests.length})</h3>
              ${ests.length === 0 ? `<p style="color:#64748b;">Sin estudios cargados.</p>` : ests.map(e => `
                <div style="padding:0.75rem 0; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
                  <div><strong>${e.titulo}</strong> — ${this.formatearFechaConDia(e.fecha)} (${e.tipo})</div>
                  <div style="display:flex; gap:0.35rem;">
                    <button type="button" data-pver="${e.id}" class="btn btn-outline">👁️ Ver</button>
                    <button type="button" data-pimp="${e.id}" class="btn btn-outline">🖨️ Imprimir</button>
                    <button type="button" data-pdesc="${e.id}" class="btn btn-outline">⬇️ Descargar</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `;
          let sonidoActivo = true;
const btnSonido = document.getElementById('btn-toggle-sonido-seg');
btnSonido?.addEventListener('click', () => {
  sonidoActivo = !sonidoActivo;
  btnSonido.textContent = sonidoActivo ? '🔊 Latido: ON' : '🔇 Latido: OFF';
  if (sonidoActivo) SoundFX.latido();
});

document.querySelectorAll('.btn-avanzar-estudio').forEach(btn => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.idx);
    const next = btn.dataset.next;
    const key = STORAGE_KEYS.PACIENTES || 'ci_pacientes';
    const todos = StorageService.getAll(key);
    const pac = todos.find(item => item.id === p.id);
    if (!pac || !Array.isArray(pac.estudiosIndicados) || !pac.estudiosIndicados[idx]) return;

    pac.estudiosIndicados[idx].estado = next;
    StorageService.saveAll(key, todos);

    if (sonidoActivo) {
      if (next === 'Informado') SoundFX.informado();
      else SoundFX.realizado();
    }
    this.renderAgendaInterna(container, usuario, onVolver, 'pacientes', p.id);
  });
});
          document.getElementById('btn-volver-pacs').addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'pacientes'));
          document.getElementById('btn-pac-ir-hc').addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'historias', p.id));
          document.getElementById('btn-pac-ir-receta').addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'recetas', p.id));
          document.getElementById('form-edit-pac-doc').addEventListener('submit', async (e) => {
            e.preventDefault();
            await StorageService.update(STORAGE_KEYS.USUARIOS, p.id, {
              nombre: document.getElementById('ep-nombre').value.trim(),
              dni: document.getElementById('ep-dni').value.trim(),
              telefono: document.getElementById('ep-tel').value.trim(),
              obraSocial: document.getElementById('ep-os').value.trim()
            });
            alert('Perfil del paciente actualizado.');
            this.renderAgendaInterna(container, usuario, onVolver, 'pacientes', p.id);
          });
          tabBox.querySelectorAll('[data-pver]').forEach(b => b.addEventListener('click', () => this.verEstudio(ests.find(x => x.id === b.dataset.pver))));
          tabBox.querySelectorAll('[data-pimp]').forEach(b => b.addEventListener('click', () => this.imprimirEstudio(ests.find(x => x.id === b.dataset.pimp))));
          tabBox.querySelectorAll('[data-pdesc]').forEach(b => b.addEventListener('click', () => this.descargarEstudio(ests.find(x => x.id === b.dataset.pdesc))));
          return;
        }
      }

      tabBox.innerHTML = `
        <div class="card">
          <h2 style="margin-bottom:0.75rem;">Buscador de Pacientes</h2>
          <input type="text" id="busq-pacientes" placeholder="Buscar por nombre o DNI..." style="width:100%; padding:0.75rem; border:2px solid #cbd5e1; border-radius:8px; margin-bottom:1rem; font-size:0.95rem;" />
          <div id="lista-busq-pacientes"></div>
        </div>
      `;
      const pintar = (q = '') => {
  const ql = q.toLowerCase();
  const filt = pacientes.filter(p => (p.nombre || '').toLowerCase().includes(ql) || (p.dni || '').includes(ql));
  const cont = document.getElementById('lista-busq-pacientes');
  if (!cont) return;

  if (filt.length === 0) {
    const dniSugerido = q.trim().replace(/\D/g, '');
    cont.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; padding:0.75rem 0;">
        <p style="color:#64748b; margin:0;">No se encontraron pacientes.</p>
        <button type="button" id="btn-alta-rapida-busq" class="btn-nav-pill btn-nav-solid">+ Dar de alta</button>
      </div>
    `;
    document.getElementById('btn-alta-rapida-busq')?.addEventListener('click', () => {
      this.abrirModalAltaPaciente(dniSugerido, (nuevoPac) => {
        this.renderAgendaInterna(container, usuario, onVolver, 'pacientes', nuevoPac.id);
      });
    });
    return;
  }

  cont.innerHTML = filt.map(p => `
    <div style="padding:0.85rem; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
      <div><strong>${p.nombre}</strong> - DNI: ${p.dni} | ${p.obraSocial || 'Particular'}</div>
      <button type="button" data-abrir-pac="${p.id}" class="btn-nav-pill btn-nav-solid">Abrir Perfil</button>
    </div>
  `).join('');
  tabBox.querySelectorAll('[data-abrir-pac]').forEach(b => b.addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'pacientes', b.dataset.abrirPac)));
};
      pintar();
      document.getElementById('busq-pacientes').addEventListener('input', (e) => pintar(e.target.value));
      return;
    }

    // --- 4. HISTORIAS CLÍNICAS ---
    if (tabActivo === 'historias') {
      const pacientes = this.listarPacientes();
      if (extraPacienteId) {
        const p = pacientes.find(x => x.id === extraPacienteId);
        if (p) {
          const hc = this.listarHistorias().find(h => h.pacienteId === p.id || h.pacienteDni === p.dni) || { id: 'hc-' + p.id, pacienteId: p.id, pacienteNombre: p.nombre, pacienteDni: p.dni, antecedentes: '', alergias: '', evoluciones: [] };
          tabBox.innerHTML = `
            <button type="button" id="btn-volver-hc" class="btn btn-outline" style="margin-bottom:1rem;">← Volver a Historias Clínicas</button>
            <div class="card" style="border-top:4px solid #7c3aed;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <h2 style="margin:0;">📋 Historia Clínica: ${p.nombre} (DNI ${p.dni})</h2>
                <button type="button" id="btn-hc-receta" class="btn-nav-pill btn-nav-solid">💊 Hacer Receta</button>
              </div>
              ${this.renderAvanceEstudios(p, p.estudiosIndicados || [])}
              <form id="form-hc-base" style="margin-top:1rem;">
                <div class="form-group"><label>Antecedentes Patológicos / Cardiovasculares</label><textarea id="hc-ant" rows="2" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">${hc.antecedentes || ''}</textarea></div>
                <div class="form-group"><label>Alergias</label><input type="text" id="hc-ale" value="${hc.alergias || ''}" /></div>
                <div class="form-group"><label>Nueva Evolución / Nota de Consulta</label><textarea id="hc-evo" rows="3" placeholder="Escribí la evolución del día..." style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;"></textarea></div>
                <button type="submit" class="btn btn-primary">Guardar en Historia Clínica</button>
              </form>
              <hr style="margin:1.5rem 0;" />
              <h4>Evoluciones Anteriores (${(hc.evoluciones || []).length})</h4>
              ${(hc.evoluciones || []).slice().reverse().map(ev => `
                <div style="background:#f8fafc; border-left:4px solid #7c3aed; padding:0.75rem; border-radius:6px; margin-bottom:0.6rem;">
                  <strong>${this.formatearFechaConDia(ev.fecha)}</strong> — ${ev.profesional}
                  <div style="margin-top:0.25rem; white-space:pre-wrap;">${ev.texto}</div>
                </div>
              `).join('')}
            </div>
          `;
          document.getElementById('btn-volver-hc').addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'historias'));
          document.getElementById('btn-hc-receta').addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'recetas', p.id));
          document.getElementById('form-hc-base').addEventListener('submit', async (e) => {
            e.preventDefault();
            const evos = [...(hc.evoluciones || [])];
            const txt = document.getElementById('hc-evo').value.trim();
            if (txt) evos.push({ fecha: hoy, profesional: usuario.nombre, texto: txt });
            await StorageService.insert(STORAGE_KEYS.HISTORIAS || 'clinica_historias', {
              ...hc,
              antecedentes: document.getElementById('hc-ant').value.trim(),
              alergias: document.getElementById('hc-ale').value.trim(),
              evoluciones: evos
            });
            alert('Historia clínica guardada.');
            this.renderAgendaInterna(container, usuario, onVolver, 'historias', p.id);
          });
          return;
        }
      }
      tabBox.innerHTML = `
        <div class="card">
          <h2 style="margin-bottom:0.75rem;">Buscador de Historias Clínicas</h2>
          <input type="text" id="busq-hc" placeholder="Buscar historia por nombre o DNI..." style="width:100%; padding:0.75rem; border:2px solid #cbd5e1; border-radius:8px; margin-bottom:1rem; font-size:0.95rem;" />
          <div id="lista-busq-hc"></div>
        </div>
      `;
      const pintarHC = (q = '') => {
        const ql = q.toLowerCase();
        const filt = pacientes.filter(p => (p.nombre || '').toLowerCase().includes(ql) || (p.dni || '').includes(ql));
        document.getElementById('lista-busq-hc').innerHTML = filt.map(p => `
          <div style="padding:0.85rem; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
            <div><strong>${p.nombre}</strong> — DNI: ${p.dni}</div>
            <button type="button" data-abrir-hc="${p.id}" class="btn-nav-pill btn-nav-solid">📋 Abrir Historia Clínica</button>
          </div>
        `).join('');
        tabBox.querySelectorAll('[data-abrir-hc]').forEach(b => b.addEventListener('click', () => this.renderAgendaInterna(container, usuario, onVolver, 'historias', b.dataset.abrirHc)));
      };
      pintarHC();
      document.getElementById('busq-hc').addEventListener('input', (e) => pintarHC(e.target.value));
      return;
    }

    // --- 5. ESTUDIOS (CARGAR, VER, DESCARGAR, IMPRIMIR, WHATSAPP, MAIL) ---
    if (tabActivo === 'estudios') {
      const pacientes = this.listarPacientes();
      const estudios = this.listarEstudios().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
      tabBox.innerHTML = `
        <div class="card" style="margin-bottom:1.5rem; border-top:4px solid #db2777;">
          <h3 style="margin-bottom:1rem;">Subir Estudio al Portal del Paciente</h3>
          <form id="form-subir-estudio" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:0.85rem;">
            <div class="form-group"><label>Paciente *</label>
              <select id="est-paciente" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;" required>
                <option value="">Seleccionar...</option>
                ${pacientes.map(p => `<option value="${p.id}" data-dni="${p.dni}" data-nombre="${p.nombre}" data-tel="${p.telefono || ''}" data-email="${p.email || ''}">${p.nombre} (${p.dni})</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Tipo de Estudio *</label>
              <select id="est-tipo" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">
                ${(TIPOS_ESTUDIO || []).map(est => `<option value="${est.nombre}">${est.nombre}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Título *</label><input type="text" id="est-titulo" placeholder="Ej: EcoDoppler Carotídeo" required /></div>
            <div class="form-group"><label>Fecha *</label><input type="date" id="est-fecha" value="${hoy}" required /></div>
            <div class="form-group">
  <label style="display:block; margin-bottom:0.35rem;">Archivo PDF o Imagen (opcional)</label>
  <input type="file" id="est-archivo" accept=".pdf,image/*" style="width:auto; display:inline-block;" />
</div>
            <div class="form-group" style="grid-column:1/-1;"><label>Informe / Resultados</label><textarea id="est-detalle" rows="3" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;"></textarea></div>
            <div style="grid-column:1/-1;"><button type="submit" class="btn-nav-pill btn-nav-solid">Publicar Estudio</button></div>
          </form>
        </div>
        <div class="card">
          <h3>Estudios Almacenados (${estudios.length})</h3>
          ${estudios.map(e => {
            const waEst = this.generarLinkWhatsAppEstudio(e, e.pacienteTelefono);
            return `
              <div style="padding:0.85rem 0; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
                <div><strong>${e.titulo}</strong> (${e.tipo}) — ${e.pacienteNombre} <span style="color:#64748b;">| ${this.formatearFechaConDia(e.fecha)}</span></div>
                <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                  <button type="button" data-ev="${e.id}" class="btn btn-outline">👁️ Ver</button>
                  <button type="button" data-ep="${e.id}" class="btn btn-outline">🖨️ Imprimir</button>
                  <button type="button" data-ed="${e.id}" class="btn btn-outline">⬇️ Descargar</button>
                  ${waEst ? `<a href="${waEst}" target="_blank" class="btn btn-outline" style="color:#15803d;text-decoration:none;">📲 WA</a>` : ''}
                  ${e.pacienteEmail ? `<button type="button" data-em="${e.id}" class="btn btn-outline">✉️ Mail</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      let archivoBase64 = '', archivoNombre = '';
      document.getElementById('est-archivo').addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        archivoNombre = f.name;
        const r = new FileReader();
        r.onload = (ev) => archivoBase64 = ev.target.result;
        r.readAsDataURL(f);
      });
      document.getElementById('form-subir-estudio').addEventListener('submit', async (e) => {
        e.preventDefault();
        const sel = document.getElementById('est-paciente');
        const opt = sel.options[sel.selectedIndex];
        await StorageService.insert(STORAGE_KEYS.ESTUDIOS || 'clinica_estudios', {
          id: 'est-' + Date.now(),
          pacienteId: sel.value,
          pacienteNombre: opt.dataset.nombre,
          pacienteDni: opt.dataset.dni,
          pacienteTelefono: opt.dataset.tel,
          pacienteEmail: opt.dataset.email,
          tipo: document.getElementById('est-tipo').value,
          titulo: document.getElementById('est-titulo').value.trim(),
          fecha: document.getElementById('est-fecha').value,
          detalle: document.getElementById('est-detalle').value.trim(),
          archivoBase64,
          archivoNombre,
          profesional: usuario.nombre
        });
        alert('Estudio publicado.');
        this.renderAgendaInterna(container, usuario, onVolver, 'estudios');
      });
      tabBox.querySelectorAll('[data-ev]').forEach(b => b.addEventListener('click', () => this.verEstudio(estudios.find(x => x.id === b.dataset.ev))));
      tabBox.querySelectorAll('[data-ep]').forEach(b => b.addEventListener('click', () => this.imprimirEstudio(estudios.find(x => x.id === b.dataset.ep))));
      tabBox.querySelectorAll('[data-ed]').forEach(b => b.addEventListener('click', () => this.descargarEstudio(estudios.find(x => x.id === b.dataset.ed))));
      tabBox.querySelectorAll('[data-em]').forEach(b => b.addEventListener('click', async () => {
        const est = estudios.find(x => x.id === b.dataset.em);
        const ok = await this.enviarEmailNotificacion(est.pacienteEmail, est.pacienteNombre, `Resultado: ${est.titulo}`, est.detalle || 'Disponible en tu portal.');
        alert(ok ? 'Correo enviado.' : 'EmailJS aún no configurado (lo activamos al final).');
      }));
      return;
    }

// --- 6. RECETA ELECTRÓNICA + DOCUMENTOS CLÍNICOS + FIRMA DIGITAL ---
    if (tabActivo === 'recetas') {
      const pacientes = this.listarPacientes();
      const recetas = this.listarRecetas().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
      const firmaGuardada = usuario.firmaDigital || '';

      const plantillasRapidas = {
        receta: 'Rp/\n1) ',
        certificado: `Certifico que el/la paciente presentó evaluación médica el día ${hoy}, indicándose reposo por ____ horas / apto físico para actividad habitual.`,
        riesgo: `EVALUACIÓN DE RIESGO QUIRÚRGICO:\nPaciente sin antecedentes de eventos cardiovasculares agudos recientes.\nExamen físico cardiovascular: R1 y R2 normofonéticos, silencios libres, sin signos de insuficiencia cardíaca.\nECG: Ritmo sinusal regular.\nConclusión: RIESGO QUIRÚRGICO BAJO (ASA I / Goldman I). Apto para procedimiento programado.`,
        ecg: `INFORME DE ELECTROCARDIOGRAMA (ECG):\nRitmo: Sinusal regular.\nFrecuencia cardíaca: ___ lpm.\nEje QRS: Normal.\nIntervalos: PR normal / QRS angosto / QT corregido conservado.\nST-T: Sin alteraciones agudas de la repolarización.\nConclusión: Electrocardiograma dentro de límites normales.`
      };

      tabBox.innerHTML = `
        <div class="card" style="margin-bottom:1.5rem; border-top:4px solid #16a34a;">
          <h3>💊 Emitir Documento Clínico / Receta</h3>
          <form id="form-receta">
            <div class="form-group">
              <label>Paciente *</label>
              <select id="receta-pac" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;" required>
                <option value="">Seleccionar paciente...</option>
                ${pacientes.map(p => `<option value="${p.id}" data-dni="${p.dni}" data-nombre="${p.nombre}" ${extraPacienteId === p.id ? 'selected' : ''}>${p.nombre} (DNI ${p.dni})</option>`).join('')}
              </select>
            </div>

            <div class="form-group">
              <label>Tipo de Documento *</label>
              <select id="doc-tipo" style="width:100%; padding:0.55rem; border-radius:8px; border:1px solid #cbd5e1; margin-bottom:0.75rem; font-weight:600;">
                <option value="receta">💊 Receta Electrónica</option>
                <option value="certificado">📄 Certificado Médico</option>
                <option value="riesgo">❤️ Informe de Riesgo Quirúrgico</option>
                <option value="ecg">📈 Informe de Electrocardiograma (ECG)</option>
              </select>
              <div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-bottom:0.5rem;">
                <button type="button" class="btn btn-outline" data-tpl="certificado">⚡ Plantilla Certificado</button>
                <button type="button" class="btn btn-outline" data-tpl="riesgo">⚡ Plantilla Riesgo Qx.</button>
                <button type="button" class="btn btn-outline" data-tpl="ecg">⚡ Plantilla ECG Normal</button>
              </div>
            </div>

            <div class="form-group">
              <label>Prescripción / Informe *</label>
              <textarea id="receta-texto" rows="5" style="width:100%;padding:0.65rem;border:1px solid #cbd5e1;border-radius:6px;" required></textarea>
            </div>

            <div class="form-group">
              <label>Firma Digital (dibujá en pantalla o subí una imagen)</label>
              <canvas id="canvas-firma" width="380" height="120" style="border:2px dashed #64748b; border-radius:8px; background:#fff; cursor:crosshair; max-width:100%;"></canvas>
              <div style="margin-top:0.4rem; display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
                <button type="button" id="btn-limpiar-firma" class="btn btn-outline">Limpiar firma</button>
                <input type="file" id="input-firma-img" accept="image/*" />
              </div>
            </div>

            <button type="submit" class="btn-nav-pill btn-nav-solid">Emitir y Guardar Documento</button>
          </form>
        </div>

        <div class="card">
          <h3>Documentos Emitidos (${recetas.length})</h3>
          ${recetas.length === 0 ? `<p style="color:#64748b;">Todavía no hay documentos emitidos.</p>` : recetas.map(r => `
            <div style="padding:0.85rem 0; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
              <div>
                <strong>${(r.tipo || 'Receta').toUpperCase()}</strong> — ${r.pacienteNombre} (DNI ${r.pacienteDni})
                <div style="font-size:0.82rem; color:#64748b;">${this.formatearFechaConDia(r.fecha)} | ${r.medicoNombre}</div>
              </div>
              <button type="button" data-imp-rec="${r.id}" class="btn btn-outline">🖨️ Imprimir</button>
            </div>
          `).join('')}
        </div>
      `;

      // 1) Botones de plantillas rápidas (ahora SÍ existen en el DOM)
      const selTipo = document.getElementById('doc-tipo');
      const txtDoc = document.getElementById('receta-texto');
      tabBox.querySelectorAll('[data-tpl]').forEach(btn => {
        btn.addEventListener('click', () => {
          const t = btn.dataset.tpl;
          selTipo.value = t;
          txtDoc.value = plantillasRapidas[t] || '';
        });
      });

      // 2) Canvas de Firma Digital
      const canvas = document.getElementById('canvas-firma');
      const ctx = canvas.getContext('2d');
      let dibujando = false;
      let firmaBase64 = firmaGuardada;

      if (firmaGuardada) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        img.src = firmaGuardada;
      }

      const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return { x: clientX - rect.left, y: clientY - rect.top };
      };

      canvas.addEventListener('mousedown', (e) => { dibujando = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); });
      canvas.addEventListener('mousemove', (e) => { if (!dibujando) return; const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); });
      window.addEventListener('mouseup', () => { if (dibujando) { dibujando = false; firmaBase64 = canvas.toDataURL('image/png'); } });

      document.getElementById('btn-limpiar-firma').addEventListener('click', () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        firmaBase64 = '';
      });

      document.getElementById('input-firma-img').addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = (ev) => {
          firmaBase64 = ev.target.result;
          const img = new Image();
          img.onload = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          };
          img.src = firmaBase64;
        };
        r.readAsDataURL(f);
      });

      // 3) Guardar Documento + Marcar Estudio INFORMADO + Enviar por WhatsApp
      document.getElementById('form-receta').addEventListener('submit', async (e) => {
        e.preventDefault();
        const sel = document.getElementById('receta-pac');
        const opt = sel.options[sel.selectedIndex];
        const tipoDoc = selTipo ? selTipo.value : 'receta';
        const textoDoc = txtDoc.value.trim();

        await StorageService.insert(STORAGE_KEYS.RECETAS || 'clinica_recetas', {
          id: 'rec-' + Date.now(),
          pacienteId: sel.value,
          pacienteNombre: opt.dataset.nombre || opt.textContent,
          pacienteDni: opt.dataset.dni || 'S/D',
          tipo: tipoDoc,
          fecha: hoy,
          prescripcion: textoDoc,
          medicoNombre: usuario.nombre,
          firmaBase64
        });

        // Si es ECG o Riesgo Quirúrgico, impacta en Estudios como INFORMADO
        if (tipoDoc === 'ecg' || tipoDoc === 'riesgo') {
          await StorageService.insert(STORAGE_KEYS.ESTUDIOS || 'clinica_estudios', {
            id: 'est-' + Date.now(),
            pacienteId: sel.value,
            pacienteNombre: opt.dataset.nombre || opt.textContent,
            pacienteDni: opt.dataset.dni || 'S/D',
            tipo: tipoDoc === 'ecg' ? 'ECG' : 'Riesgo Quirúrgico',
            titulo: tipoDoc === 'ecg' ? 'Informe de ECG' : 'Riesgo Quirúrgico',
            fecha: hoy,
            realizadoEn: new Date().toISOString(),
            estadoInforme: 'INFORMADO',
            detalle: textoDoc,
            profesional: usuario.nombre
          });
          this.actualizarWidgetInformesPendientes(container, usuario, onVolver);
        }

        // Enviar directo por WhatsApp si el paciente tiene teléfono cargado
        const pacObj = this.listarPacientes().find(p => p.id === sel.value || p.dni === opt.dataset.dni);
        const tel = (pacObj?.telefono || '').replace(/\D/g, '');
        if (tel && confirm('Documento guardado. ¿Querés enviarlo ahora por WhatsApp al paciente?')) {
          const msg = `Hola ${opt.dataset.nombre || ''}, te enviamos tu ${tipoDoc.toUpperCase()} emitido por ${usuario.nombre} en Clínica Integral (Jujuy 364, Formosa):\n\n${textoDoc}\n\nYa podés verlo y descargarlo desde tu Portal de Salud.`;
          window.open(`https://wa.me/${tel.startsWith('54') ? tel : '549' + tel}?text=${encodeURIComponent(msg)}`, '_blank');
        } else {
          alert('Documento emitido y guardado.');
        }

        this.renderAgendaInterna(container, usuario, onVolver, 'recetas');
      });

      tabBox.querySelectorAll('[data-imp-rec]').forEach(b => {
        b.addEventListener('click', () => this.imprimirReceta(recetas.find(x => x.id === b.dataset.impRec)));
      });
      return;
    }

// --- 7. ESTADÍSTICAS Y REPORTES EJECUTIVOS ---
    if (tabActivo === 'estadisticas') {
      const todosLosTurnos = this.listarTurnos();
      const todosLosPacientes = this.listarPacientes();
      const todosLosEstudios = this.listarEstudios();
      const mesActual = hoy.slice(0, 7);
      const anioActual = hoy.slice(0, 4);
      const mesesLabels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

      const vistas = {
        general: {
          nombre: 'Resumen Operativo',
          graficos: [
            { tipo: 'bar', titulo: 'Volumen por Categoría' },
            { tipo: 'pie', titulo: 'Participación Relativa' },
            { tipo: 'doughnut', titulo: 'Composición Total' }
          ]
        },
        evolucion: {
          nombre: 'Evolución Anual (Mes a Mes)',
          esComparativaMensual: true,
          graficos: [
            { tipo: 'bar', titulo: 'Turnos por Mes del Año' },
            { tipo: 'line', titulo: 'Curva de Demanda Mensual' },
            { tipo: 'doughnut', titulo: 'Distribución del Año' }
          ]
        },
        alcance: {
          nombre: 'Alcance Geográfico y Perfil',
          graficos: [
            { tipo: 'bar', titulo: 'Ranking por Volumen', horizontal: true },
            { tipo: 'polarArea', titulo: 'Concentración de Demanda' },
            { tipo: 'line', titulo: 'Tendencia por Grupo' }
          ]
        },
        calidad: {
          nombre: 'Informes, Ausentismo y Retención',
          esEspeciales: true,
          graficos: [
            { tipo: 'doughnut', titulo: 'Estudios: Informados vs. Pendientes' },
            { tipo: 'bar', titulo: 'Demanda: Mañana vs. Tarde' },
            { tipo: 'pie', titulo: 'Pacientes Nuevos vs. Recurrentes' }
          ]
        }
      };

      tabBox.innerHTML = `
        <div class="card" style="margin-bottom:1.25rem; display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap; justify-content:space-between; border-top:4px solid #1e296b;">
          <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
            <strong>📅 Período:</strong>
            <button type="button" data-per="todos" class="btn-nav-pill btn-nav-solid">Histórico</button>
            <button type="button" data-per="dia" class="btn-nav-pill btn-nav-outline">Día</button>
            <button type="button" data-per="mes" class="btn-nav-pill btn-nav-outline">Mes</button>
            <button type="button" data-per="anio" class="btn-nav-pill btn-nav-outline">Año</button>
            <input type="date" id="rep-fecha-dia" value="${hoy}" style="display:none; padding:0.42rem 0.6rem; border:1px solid #cbd5e1; border-radius:6px;" />
            <input type="month" id="rep-fecha-mes" value="${mesActual}" style="display:none; padding:0.42rem 0.6rem; border:1px solid #cbd5e1; border-radius:6px;" />
            <input type="number" id="rep-fecha-anio" value="${anioActual}" min="2020" max="2100" style="display:none; width:90px; padding:0.42rem 0.6rem; border:1px solid #cbd5e1; border-radius:6px;" />
          </div>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button type="button" id="btn-seed-demo" class="btn btn-outline" style="border-color:#0284c7; color:#0284c7;">🧪 Cargar Datos Demo</button>
            <button type="button" id="btn-clear-demo" class="btn btn-outline" style="border-color:#dc2626; color:#dc2626;">🧹 Borrar Demo</button>
            <button type="button" id="btn-exportar-csv" class="btn btn-outline">📥 Excel (CSV)</button>
            <button type="button" id="btn-imprimir-reporte" class="btn btn-outline">🖨️ Imprimir</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:1rem; margin-bottom:1.25rem;">
          <div class="card" style="border-left:5px solid #0284c7;"><div>Total de Turnos</div><strong id="kpi-total" style="font-size:1.75rem;">0</strong></div>
          <div class="card" style="border-left:5px solid #16a34a;"><div>Pacientes Atendidos</div><strong id="kpi-atendidos" style="font-size:1.75rem;">0</strong></div>
          <div class="card" style="border-left:5px solid #ea580c;"><div>Ingresos Particulares</div><strong id="kpi-ingresos" style="font-size:1.55rem;">$0</strong></div>
          <div class="card" style="border-left:5px solid #dc2626;"><div>Tasa de Cancelación</div><strong id="kpi-cancelados" style="font-size:1.65rem;">0%</strong></div>
          <div class="card" style="border-left:5px solid #7c3aed;"><div>Informes Pendientes</div><strong id="kpi-sin-informar" style="font-size:1.75rem;">0</strong></div>
        </div>

        <div class="card" style="margin-bottom:1.25rem; display:flex; gap:1rem; align-items:center; flex-wrap:wrap; justify-content:space-between;">
          <div style="display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap;">
            <strong>Vista de análisis:</strong>
            <select id="sel-combo-chart" style="padding:0.5rem 0.75rem; border-radius:8px; border:2px solid #cbd5e1; font-weight:600;">
              ${Object.entries(vistas).map(([id, c]) => `<option value="${id}">${c.nombre}</option>`).join('')}
            </select>
            <strong>Dimensión:</strong>
            <select id="sel-metrica-chart" style="padding:0.5rem 0.75rem; border-radius:8px; border:2px solid #cbd5e1; font-weight:600;">
              <option value="estudio">Tipo de Estudio</option>
              <option value="obra">Obra Social / Particular</option>
              <option value="estado">Estado de Atención</option>
              <option value="secretario">Origen / Gestión</option>
              <option value="barrio">Zona: Barrio</option>
              <option value="ciudad">Zona: Ciudad / Localidad</option>
              <option value="provincia">Zona: Provincia / Región</option>
              <option value="franja">Franja Horaria (Mañana / Tarde)</option>
              <option value="informes">Estudios: Informados vs. Sin Informar</option>
            </select>
          </div>
          <button type="button" id="btn-siguiente-combo" class="btn-nav-pill btn-nav-solid">🔄 Siguiente Vista</button>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(300px,1fr)); gap:1.25rem;">
          <div class="card" style="height:350px; display:flex; flex-direction:column;">
            <h4 id="tit-chart-1" style="margin:0 0 0.75rem; color:#1e296b; text-align:center;"></h4>
            <div style="flex:1; position:relative;"><canvas id="canvas-est-1"></canvas></div>
          </div>
          <div class="card" style="height:350px; display:flex; flex-direction:column;">
            <h4 id="tit-chart-2" style="margin:0 0 0.75rem; color:#1e296b; text-align:center;"></h4>
            <div style="flex:1; position:relative;"><canvas id="canvas-est-2"></canvas></div>
          </div>
          <div class="card" style="height:350px; display:flex; flex-direction:column;">
            <h4 id="tit-chart-3" style="margin:0 0 0.75rem; color:#1e296b; text-align:center;"></h4>
            <div style="flex:1; position:relative;"><canvas id="canvas-est-3"></canvas></div>
          </div>
        </div>
      `;

      const paleta = ['#0284c7', '#db2777', '#16a34a', '#ea580c', '#7c3aed', '#0d9488', '#f59e0b', '#dc2626', '#475569', '#0891b2'];
      let periodoActivo = 'todos';
      const inpDia = document.getElementById('rep-fecha-dia');
      const inpMes = document.getElementById('rep-fecha-mes');
      const inpAnio = document.getElementById('rep-fecha-anio');

      const filtrarTurnosPorPeriodo = () => {
        if (periodoActivo === 'dia') return todosLosTurnos.filter(t => t.fecha === inpDia.value);
        if (periodoActivo === 'mes') return todosLosTurnos.filter(t => (t.fecha || '').startsWith(inpMes.value));
        if (periodoActivo === 'anio') return todosLosTurnos.filter(t => (t.fecha || '').startsWith(String(inpAnio.value)));
        return todosLosTurnos;
      };

      const obtenerZona = (turno, campo) => {
        const pac = todosLosPacientes.find(p => p.id === turno.pacienteId || (turno.pacienteDni && p.dni === turno.pacienteDni));
        return (turno[campo] || pac?.[campo] || 'Sin especificar').trim() || 'Sin especificar';
      };

      const agruparPorMetrica = (lista, met) => {
        const conteo = {};
        if (met === 'informes') {
          const inf = todosLosEstudios.filter(e => e.estadoInforme === 'INFORMADO' || (e.detalle && e.detalle.trim().length > 0)).length;
          const sin = todosLosEstudios.length - inf;
          return { 'Informados': inf, 'Sin informar': sin };
        }
        lista.forEach(t => {
          let k = 'Otros';
          if (met === 'estudio') k = t.motivo || 'Consulta';
          else if (met === 'obra') k = t.obraSocialNombre || t.modalidadPago || 'Particular';
          else if (met === 'secretario') k = t.creadoPorNombre || 'Autogestión Web';
          else if (met === 'estado') k = getEstadoMeta(t.estado).label;
          else if (met === 'barrio') k = obtenerZona(t, 'barrio');
          else if (met === 'ciudad') k = obtenerZona(t, 'ciudad');
          else if (met === 'provincia') k = obtenerZona(t, 'provincia');
          else if (met === 'franja') k = Number((t.hora || '08:00').split(':')[0]) < 13 ? 'Mañana (08–12)' : 'Tarde (14–18)';
          conteo[k] = (conteo[k] || 0) + 1;
        });
        return conteo;
      };

      const dibujar = () => {
        destruirCharts();
        const turnos = filtrarTurnosPorPeriodo();
        const totalAtendidos = turnos.filter(t => t.estado === ESTADOS_TURNO.ATENDIDO).length;
        const totalParticulares = turnos.filter(t => t.modalidadPago === 'Particular' && t.estado !== ESTADOS_TURNO.CANCELADO);
        const recaudacion = totalParticulares.reduce((acc, t) => acc + (Number(t.arancelTotal) || 0), 0);
        const cancelados = turnos.filter(t => t.estado === ESTADOS_TURNO.CANCELADO).length;
        const tasaCancel = turnos.length ? Math.round((cancelados / turnos.length) * 100) : 0;
        const sinInformar = todosLosEstudios.filter(e => e.estadoInforme === 'SIN_INFORMAR' || (!e.detalle || !e.detalle.trim())).length;

        document.getElementById('kpi-total').textContent = turnos.length;
        document.getElementById('kpi-atendidos').textContent = totalAtendidos;
        document.getElementById('kpi-ingresos').textContent = `$${recaudacion.toLocaleString('es-AR')}`;
        document.getElementById('kpi-cancelados').textContent = `${tasaCancel}% (${cancelados})`;
        document.getElementById('kpi-sin-informar').textContent = sinInformar;

        if (!window.Chart) return;
        const vistaKey = document.getElementById('sel-combo-chart').value;
        const met = document.getElementById('sel-metrica-chart').value;
        const vista = vistas[vistaKey] || vistas.general;
        const anioComp = String(inpAnio.value || anioActual);
        const turnosDelAnio = todosLosTurnos.filter(t => (t.fecha || '').startsWith(anioComp));
        const conteoMensual = new Array(12).fill(0);
        turnosDelAnio.forEach(t => {
          const mIdx = Number((t.fecha || '').split('-')[1]) - 1;
          if (mIdx >= 0 && mIdx < 12) conteoMensual[mIdx] += 1;
        });

        const conteoCat = agruparPorMetrica(vista.esComparativaMensual ? turnosDelAnio : turnos, met);

        // Datos especiales para vista Calidad
        const infCount = todosLosEstudios.filter(e => e.estadoInforme === 'INFORMADO' || (e.detalle && e.detalle.trim())).length;
        const sinCount = todosLosEstudios.length - infCount;
        const manana = turnos.filter(t => Number((t.hora || '08:00').split(':')[0]) < 13).length;
        const tarde = turnos.length - manana;
        const freq = {};
        turnos.forEach(t => { const k = t.pacienteDni || t.pacienteId; freq[k] = (freq[k] || 0) + 1; });
        const nuevos = Object.values(freq).filter(v => v === 1).length;
        const recurrentes = Object.values(freq).filter(v => v > 1).length;

        vista.graficos.forEach((g, idx) => {
          const n = idx + 1;
          let labels = Object.keys(conteoCat);
          let valores = Object.values(conteoCat);
          let tituloFinal = g.titulo;

          if (vista.esComparativaMensual && idx < 2) {
            labels = mesesLabels;
            valores = conteoMensual;
            tituloFinal = `${g.titulo} (${anioComp})`;
          } else if (vista.esEspeciales) {
            if (idx === 0) { labels = ['Informados', 'Sin informar']; valores = [infCount, sinCount]; }
            if (idx === 1) { labels = ['Mañana (08–12)', 'Tarde (14–18)']; valores = [manana, tarde]; }
            if (idx === 2) { labels = ['Nuevos', 'Recurrentes']; valores = [nuevos, recurrentes]; }
          }

          document.getElementById(`tit-chart-${n}`).textContent = tituloFinal;
          const ctx = document.getElementById(`canvas-est-${n}`).getContext('2d');
          const esCircular = ['pie', 'doughnut', 'polarArea'].includes(g.tipo);

          const ch = new window.Chart(ctx, {
            type: g.tipo,
            data: {
              labels,
              datasets: [{
                label: 'Cantidad',
                data: valores,
                backgroundColor: g.tipo === 'line' ? 'rgba(2, 132, 199, 0.22)' : paleta,
                borderColor: g.tipo === 'line' ? '#0284c7' : '#ffffff',
                borderWidth: 2,
                fill: g.tipo === 'line',
                tension: 0.35
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              indexAxis: g.horizontal ? 'y' : 'x',
              animation: { duration: 650 },
              plugins: { legend: { display: esCircular, position: 'bottom' } }
            }
          });
          chartsActivos.push(ch);
        });
      };

      // Botones de Período
      tabBox.querySelectorAll('[data-per]').forEach(btn => {
        btn.addEventListener('click', () => {
          periodoActivo = btn.dataset.per;
          tabBox.querySelectorAll('[data-per]').forEach(b => {
            b.className = b.dataset.per === periodoActivo ? 'btn-nav-pill btn-nav-solid' : 'btn-nav-pill btn-nav-outline';
          });
          inpDia.style.display = periodoActivo === 'dia' ? 'inline-block' : 'none';
          inpMes.style.display = periodoActivo === 'mes' ? 'inline-block' : 'none';
          inpAnio.style.display = periodoActivo === 'anio' ? 'inline-block' : 'none';
          dibujar();
        });
      });

      inpDia.addEventListener('change', dibujar);
      inpMes.addEventListener('change', dibujar);
      inpAnio.addEventListener('input', dibujar);

      // Botón Cargar Datos Demo
      document.getElementById('btn-seed-demo').addEventListener('click', async () => {
        const barrios = ['San Martín', 'Don Bosco', 'Centro', 'La Nueva Formosa', 'Villa del Carmen', 'Independencia'];
        const ciudades = ['Formosa Capital', 'Formosa Capital', 'Formosa Capital', 'Clorinda', 'Pirané', 'El Colorado'];
        const obras = ['IASEP', 'OSDE', 'Swiss Medical', 'PAMI', 'Particular'];
        const estudiosTipos = (TIPOS_ESTUDIO || []).map(e => e.nombre);
        const estados = Object.values(ESTADOS_TURNO);
        const med = this.listarMedicos()[0] || { id: 'm-1', nombre: 'Dra. Laura Méndez', especialidad: 'Cardiología' };

        for (let i = 0; i < 36; i++) {
          const mes = String((i % 12) + 1).padStart(2, '0');
          const dia = String(((i * 3) % 25) + 1).padStart(2, '0');
          const hora = i % 2 === 0 ? '09:30' : '16:00';
          const os = obras[i % obras.length];
          await StorageService.insert(STORAGE_KEYS.TURNOS, {
            id: `demo-t-${Date.now()}-${i}`,
            esDemo: true,
            pacienteId: `demo-p-${i % 18}`,
            pacienteNombre: `Paciente Demo ${i + 1}`,
            pacienteDni: `30000${String(i).padStart(3, '0')}`,
            modalidadPago: os === 'Particular' ? 'Particular' : 'Obra Social',
            obraSocial: os,
            obraSocialNombre: os,
            arancelTotal: os === 'Particular' ? 15000 : 0,
            barrio: barrios[i % barrios.length],
            ciudad: ciudades[i % ciudades.length],
            provincia: i % 5 === 0 ? 'Chaco' : 'Formosa',
            medicoId: med.id,
            medicoNombre: med.nombre,
            especialidad: med.especialidad,
            fecha: `${anioActual}-${mes}-${dia}`,
            hora,
            motivo: estudiosTipos[i % (estudiosTipos.length || 1)] || 'Consulta',
            estado: estados[i % estados.length],
            creadoPorNombre: i % 3 === 0 ? 'Recepción' : 'Autogestión Web'
          });
        }

        // Estudios demo con fechas pasadas para activar el semáforo/alerta
        const ahoraMs = Date.now();
        const estKey = STORAGE_KEYS.ESTUDIOS || 'clinica_estudios';
        const demorasHoras = [12, 30, 55, 80, 120];
        for (let j = 0; j < 5; j++) {
          const esSinInformar = j >= 1;
          await StorageService.insert(estKey, {
            id: `demo-est-${Date.now()}-${j}`,
            esDemo: true,
            pacienteId: `demo-p-${j}`,
            pacienteNombre: `Paciente Demo ${j + 1}`,
            pacienteDni: `3000000${j}`,
            tipo: estudiosTipos[j % (estudiosTipos.length || 1)] || 'ECG',
            titulo: `Estudio Demo ${j + 1}`,
            fecha: hoy,
            realizadoEn: new Date(ahoraMs - demorasHoras[j] * 3600 * 1000).toISOString(),
            estadoInforme: esSinInformar ? 'SIN_INFORMAR' : 'INFORMADO',
            detalle: esSinInformar ? '' : 'Informe normal de prueba.',
            profesional: usuario.nombre
          });
        }

        alert('✅ Se cargaron 36 turnos y 5 estudios demo (4 sin informar para probar la alerta).');
        this.actualizarWidgetInformesPendientes(container, usuario, onVolver);
        this.renderAgendaInterna(container, usuario, onVolver, 'estadisticas');
      });

      // Botón Borrar Datos Demo
      document.getElementById('btn-clear-demo').addEventListener('click', async () => {
        if (!confirm('¿Eliminar todos los turnos y estudios de prueba (Demo)?')) return;
        for (const t of this.listarTurnos().filter(x => x.esDemo)) {
          await StorageService.remove(STORAGE_KEYS.TURNOS, t.id);
        }
        const estKey = STORAGE_KEYS.ESTUDIOS || 'clinica_estudios';
        for (const e of this.listarEstudios().filter(x => x.esDemo)) {
          await StorageService.remove(estKey, e.id);
        }
        alert('🧹 Datos demo eliminados.');
        this.actualizarWidgetInformesPendientes(container, usuario, onVolver);
        this.renderAgendaInterna(container, usuario, onVolver, 'estadisticas');
      });

      // Botón Exportar CSV (Excel)
      document.getElementById('btn-exportar-csv').addEventListener('click', () => {
        const filtrados = filtrarTurnosPorPeriodo();
        const filas = [
          ['Fecha', 'Hora', 'Paciente', 'DNI', 'Estudio', 'Cobertura', 'Barrio', 'Ciudad', 'Provincia', 'Estado'].join(';')
        ];
        filtrados.forEach(t => {
          filas.push([
            t.fecha, t.hora, t.pacienteNombre, t.pacienteDni, t.motivo || 'Consulta',
            t.obraSocial, obtenerZona(t, 'barrio'), obtenerZona(t, 'ciudad'), obtenerZona(t, 'provincia'),
            getEstadoMeta(t.estado).label
          ].join(';'));
        });
        const blob = new Blob(['\uFEFF' + filas.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Reporte_Clinica_${hoy}.csv`;
        a.click();
      });

      // Imprimir Reporte
      document.getElementById('btn-imprimir-reporte').addEventListener('click', () => {
        const filtrados = filtrarTurnosPorPeriodo();
        const win = window.open('', '_blank', 'width=850,height=650');
        if (!win) return;
        win.document.write(`
          <html><head><title>Reporte Ejecutivo</title></head>
          <body style="font-family: Arial, sans-serif; padding: 2rem;">
            <h2 style="color:#1e296b; margin:0;">CLÍNICA INTEGRAL — Reporte de Gestión</h2>
            <p>Total de Turnos: <strong>${filtrados.length}</strong></p>
            <table style="width:100%; border-collapse:collapse; font-size:0.88rem;">
              <thead><tr style="background:#1e296b; color:#fff; text-align:left;">
                <th style="padding:0.45rem;">Fecha</th><th style="padding:0.45rem;">Paciente</th>
                <th style="padding:0.45rem;">Estudio</th><th style="padding:0.45rem;">Zona</th><th style="padding:0.45rem;">Estado</th>
              </tr></thead>
              <tbody>${filtrados.map(t => `<tr style="border-bottom:1px solid #cbd5e1;">
                <td style="padding:0.4rem;">${t.fecha} ${t.hora}</td>
                <td style="padding:0.4rem;">${t.pacienteNombre}</td>
                <td style="padding:0.4rem;">${t.motivo || 'Consulta'}</td>
                <td style="padding:0.4rem;">${obtenerZona(t, 'barrio')} - ${obtenerZona(t, 'ciudad')}</td>
                <td style="padding:0.4rem;">${getEstadoMeta(t.estado).label}</td>
              </tr>`).join('')}</tbody>
            </table>
            <script>window.onload = function(){ window.print(); }</script>
          </body></html>
        `);
        win.document.close();
      });

      dibujar();
      const selCombo = document.getElementById('sel-combo-chart');
      selCombo.addEventListener('change', dibujar);
      document.getElementById('sel-metrica-chart').addEventListener('change', dibujar);
      document.getElementById('btn-siguiente-combo').addEventListener('click', () => {
        const keys = Object.keys(vistas);
        const idx = (keys.indexOf(selCombo.value) + 1) % keys.length;
        selCombo.value = keys[idx];
        dibujar();
      });
      return;
    }

    // --- 8. HORARIOS MÉDICOS ESPECÍFICOS ---
    if (tabActivo === 'horarios') {
      const medSel = medicosDisponibles[0];
      const diasNombres = [{num:1,label:'Lunes'},{num:2,label:'Martes'},{num:3,label:'Miércoles'},{num:4,label:'Jueves'},{num:5,label:'Viernes'},{num:6,label:'Sábado'}];
      tabBox.innerHTML = `
        <div class="card" style="max-width:780px;">
          <h3>🕒 Configuración Específica de Horarios</h3>
          <div class="form-group"><label>Profesional</label>
            <select id="ag-med" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:6px;">
              ${medicosDisponibles.map(m => `<option value="${m.id}">${m.nombre} — ${m.especialidad}</option>`).join('')}
            </select>
          </div>
          <div id="ag-form"></div>
        </div>
      `;
      const pintarAg = (medId) => {
        const ag = this.obtenerAgendaMedico(medId);
        document.getElementById('ag-form').innerHTML = `
          <div style="display:flex; gap:0.6rem; flex-wrap:wrap; margin:0.75rem 0;">
            ${diasNombres.map(d => `<label style="background:#f1f5f9;padding:0.4rem 0.7rem;border-radius:6px;cursor:pointer;"><input type="checkbox" class="chk-d" value="${d.num}" ${(ag.diasSemana||[]).includes(d.num)?'checked':''}/> ${d.label}</label>`).join('')}
          </div>
          <div class="form-group"><label>Duración por turno (minutos)</label>
            <select id="ag-dur" style="padding:0.5rem;border:1px solid #cbd5e1;border-radius:6px;">
              ${[15,20,30,45,60].map(n => `<option value="${n}" ${(ag.duracionTurno||30)===n?'selected':''}>${n} minutos</option>`).join('')}
            </select>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
            <div style="background:#e0f2fe; padding:0.9rem; border-radius:8px;">
              <label><input type="checkbox" id="ag-man" ${ag.manana?'checked':''}/> <strong>☀️ Turno Mañana</strong></label>
              <div style="display:flex; gap:0.5rem; margin-top:0.5rem;">
                <input type="time" id="ag-m1" value="${ag.mananaInicio||'08:00'}" /> a <input type="time" id="ag-m2" value="${ag.mananaFin||'12:00'}" />
              </div>
            </div>
            <div style="background:#fef3c7; padding:0.9rem; border-radius:8px;">
              <label><input type="checkbox" id="ag-tar" ${ag.tarde?'checked':''}/> <strong>🌤️ Turno Tarde</strong></label>
              <div style="display:flex; gap:0.5rem; margin-top:0.5rem;">
                <input type="time" id="ag-t1" value="${ag.tardeInicio||'14:00'}" /> a <input type="time" id="ag-t2" value="${ag.tardeFin||'18:00'}" />
              </div>
            </div>
          </div>
          <button type="button" id="btn-save-ag" class="btn-nav-pill btn-nav-solid" style="margin-top:1rem;">Guardar Horarios</button>
        `;
        document.getElementById('btn-save-ag').addEventListener('click', async () => {
          const dias = Array.from(document.querySelectorAll('.chk-d:checked')).map(c => Number(c.value));
          await StorageService.insert(STORAGE_KEYS.AGENDAS, {
            ...ag, id: ag.id || 'ag-' + medId, medicoId: medId, diasSemana: dias,
            duracionTurno: Number(document.getElementById('ag-dur').value),
            manana: document.getElementById('ag-man').checked,
            mananaInicio: document.getElementById('ag-m1').value,
            mananaFin: document.getElementById('ag-m2').value,
            tarde: document.getElementById('ag-tar').checked,
            tardeInicio: document.getElementById('ag-t1').value,
            tardeFin: document.getElementById('ag-t2').value
          });
          alert('Horarios específicos guardados.');
        });
      };
      if (medSel) pintarAg(medSel.id);
      document.getElementById('ag-med').addEventListener('change', (e) => pintarAg(e.target.value));
      return;
    }

    // --- 9. FERIADOS ---
    if (tabActivo === 'feriados') {
      const feriados = this.listarFeriados();
      tabBox.innerHTML = `
        <div class="card" style="max-width:700px;">
          <h3>🚫 Feriados Globales</h3>
          <form id="form-fer" style="display:flex;gap:0.5rem;flex-wrap:wrap;margin:1rem 0;">
            <input type="date" id="fer-f" min="${hoy}" required />
            <input type="text" id="fer-m" placeholder="Motivo..." style="flex:1;" required />
            <button type="submit" class="btn-nav-pill btn-nav-solid">+ Agregar</button>
          </form>
          ${feriados.map(f => `<div style="display:flex;justify-content:space-between;padding:0.6rem;border-bottom:1px solid #e2e8f0;"><span><strong>${this.formatearFechaConDia(f.fecha)}</strong> — ${f.motivo}</span><button type="button" data-df="${f.id}" class="btn btn-outline" style="color:#dc2626;">Quitar</button></div>`).join('')}
        </div>
      `;
      document.getElementById('form-fer').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = document.getElementById('fer-f').value;
        await StorageService.insert(STORAGE_KEYS.FERIADOS, { id: 'fer-' + f, fecha: f, motivo: document.getElementById('fer-m').value.trim() });
        this.renderAgendaInterna(container, usuario, onVolver, 'feriados');
      });
      tabBox.querySelectorAll('[data-df]').forEach(b => b.addEventListener('click', async () => {
        await StorageService.remove(STORAGE_KEYS.FERIADOS, b.dataset.df);
        this.renderAgendaInterna(container, usuario, onVolver, 'feriados');
      }));
      return;
    }

    // --- 10. MI PERFIL (MÉDICO / RECEPCIONISTA / ADMIN) ---
    if (tabActivo === 'perfil_med') {
      tabBox.innerHTML = `
        <div class="card" style="max-width:600px;">
          <h3>👤 Mi Perfil Profesional</h3>
          <form id="form-pm">
            <div class="form-group"><label>Foto de perfil</label><input type="file" id="pm-foto" accept="image/*" /></div>
            <div class="form-group"><label>Nombre</label><input type="text" id="pm-nom" value="${usuario.nombre || ''}" required /></div>
            <div class="form-group"><label>Teléfono</label><input type="tel" id="pm-tel" value="${usuario.telefono || ''}" /></div>
            <button type="submit" class="btn btn-primary">Guardar Perfil</button>
          </form>
        </div>
      `;
      let fotoB64 = usuario.fotoPerfil || '';
      document.getElementById('pm-foto').addEventListener('change', (e) => {
        const f = e.target.files[0]; if (!f) return;
        const r = new FileReader(); r.onload = (ev) => fotoB64 = ev.target.result; r.readAsDataURL(f);
      });
      document.getElementById('form-pm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await AuthService.actualizarPerfilPaciente(usuario.id, {
          nombre: document.getElementById('pm-nom').value.trim(),
          telefono: document.getElementById('pm-tel').value.trim(),
          fotoPerfil: fotoB64
        });
        alert('Perfil actualizado.');
        onVolver();
      });
    }
  }
};

