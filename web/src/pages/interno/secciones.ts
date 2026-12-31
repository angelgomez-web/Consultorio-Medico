import type { Rol } from '../../config/constants';

export interface Seccion {
  ruta: string;
  icono: string;
  titulo: string;
  descripcion: string;
  /** Descripción corta, para las tarjetas del Inicio. */
  corta: string;
  /** Color de acento de la tarjeta (ícono y borde). */
  acento: string;
  roles: Rol[];
  color: string;
}

const TODOS: Rol[] = ['MEDICO', 'RECEPCIONISTA', 'ADMIN'];

/** Secciones de la intranet y quién puede verlas. */
export const SECCIONES: Seccion[] = [
  { ruta: 'turnos', corta: 'Agenda del día, asignar y avisar.', acento: '#0284c7', icono: '📅', titulo: 'Turnos', descripcion: 'Buscar, filtrar y gestionar turnos. Asignar turnos y avisar por WhatsApp.', roles: TODOS, color: 'linear-gradient(135deg,#0284c7,#0369a1)' },
  { ruta: 'pacientes', corta: 'Fichas, historia, estudios y turnos.', acento: '#0d9488', icono: '👥', titulo: 'Pacientes', descripcion: 'Buscar pacientes, ver y editar sus datos personales, historia, estudios y turnos.', roles: TODOS, color: 'linear-gradient(135deg,#0d9488,#0f766e)' },
  { ruta: 'estudios', corta: 'Indicar, cargar e informar.', acento: '#db2777', icono: '🔬', titulo: 'Estudios', descripcion: 'Indicar, cargar e informar estudios. Avisar al paciente.', roles: TODOS, color: 'linear-gradient(135deg,#db2777,#be185d)' },
  { ruta: 'documentos', corta: 'Recetas, certificados e informes.', acento: '#16a34a', icono: '💊', titulo: 'Receta electrónica', descripcion: 'Recetas, certificados e informes con firma digital.', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'], color: 'linear-gradient(135deg,#16a34a,#15803d)' },
  { ruta: 'estadisticas', corta: 'Indicadores del centro.', acento: '#ea580c', icono: '📊', titulo: 'Estadísticas', descripcion: 'Demanda, asistencia, ocupación de agendas y coberturas.', roles: TODOS, color: 'linear-gradient(135deg,#ea580c,#c2410c)' },
  { ruta: 'horarios', corta: 'Agendas y aparatos Holter/MAPA.', acento: '#475569', icono: '🕒', titulo: 'Horarios de atención y equipos', descripcion: 'Días, franjas y duración de turnos de cada profesional; aparatos de Holter y MAPA.', roles: TODOS, color: 'linear-gradient(135deg,#475569,#334155)' },
  { ruta: 'feriados', corta: 'Días sin atención.', acento: '#b91c1c', icono: '🚫', titulo: 'Feriados', descripcion: 'Días en que la clínica no da turnos.', roles: TODOS, color: 'linear-gradient(135deg,#b91c1c,#991b1b)' },
  { ruta: 'galeria', corta: 'Fotos de Formación continua.', acento: '#0e7490', icono: '🖼️', titulo: 'Fotos de la página', descripcion: 'Subir, quitar y ordenar las fotos de "Formación continua".', roles: ['ADMIN'], color: 'linear-gradient(135deg,#0e7490,#155e75)' },
  { ruta: 'telemedicina', corta: 'Precio, link de pago y quién atiende.', acento: '#4f46e5', icono: '💻', titulo: 'Telemedicina', descripcion: 'Consulta online: precio, link de pago, alias y quién atiende.', roles: ['ADMIN'], color: 'linear-gradient(135deg,#4f46e5,#3730a3)' },
  { ruta: 'equipo', corta: 'Personal y profesionales.', acento: '#2e3192', icono: '🧑‍⚕️', titulo: 'Profesionales', descripcion: 'Usuarios del personal y profesionales de la clínica.', roles: ['ADMIN'], color: 'linear-gradient(135deg,#1e296b,#2e3192)' },
];

export function seccionesPara(rol: Rol): Seccion[] {
  return SECCIONES.filter((s) => s.roles.includes(rol));
}
