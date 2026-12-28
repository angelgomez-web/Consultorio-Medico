import type { Rol } from '../../config/constants';

export interface Seccion {
  ruta: string;
  icono: string;
  titulo: string;
  descripcion: string;
  roles: Rol[];
  color: string;
}

const TODOS: Rol[] = ['MEDICO', 'RECEPCIONISTA', 'ADMIN'];

/** Secciones de la intranet y quién puede verlas. */
export const SECCIONES: Seccion[] = [
  { ruta: 'turnos', icono: '📅', titulo: 'Turnero', descripcion: 'Buscar, filtrar y gestionar turnos. Asignar turnos y avisar por WhatsApp.', roles: TODOS, color: 'linear-gradient(135deg,#0284c7,#0369a1)' },
  { ruta: 'pacientes', icono: '👥', titulo: 'Pacientes', descripcion: 'Buscar pacientes, ver y editar sus datos personales, historia, estudios y turnos.', roles: TODOS, color: 'linear-gradient(135deg,#0d9488,#0f766e)' },
  { ruta: 'historias', icono: '📋', titulo: 'Historias clínicas', descripcion: 'Antecedentes, alergias, medicación y evoluciones.', roles: ['MEDICO', 'ADMIN'], color: 'linear-gradient(135deg,#7c3aed,#6d28d9)' },
  { ruta: 'estudios', icono: '🔬', titulo: 'Estudios', descripcion: 'Indicar, cargar e informar estudios. Avisar al paciente.', roles: TODOS, color: 'linear-gradient(135deg,#db2777,#be185d)' },
  { ruta: 'documentos', icono: '💊', titulo: 'Receta electrónica', descripcion: 'Recetas, certificados e informes con firma digital.', roles: ['MEDICO', 'ADMIN'], color: 'linear-gradient(135deg,#16a34a,#15803d)' },
  { ruta: 'estadisticas', icono: '📊', titulo: 'Estadísticas', descripcion: 'Demanda, asistencia, ocupación de agendas y coberturas.', roles: TODOS, color: 'linear-gradient(135deg,#ea580c,#c2410c)' },
  { ruta: 'horarios', icono: '🕒', titulo: 'Horarios de atención y equipos', descripcion: 'Días, franjas y duración de turnos de cada profesional; aparatos de Holter y MAPA.', roles: TODOS, color: 'linear-gradient(135deg,#475569,#334155)' },
  { ruta: 'feriados', icono: '🚫', titulo: 'Feriados', descripcion: 'Días en que la clínica no da turnos.', roles: TODOS, color: 'linear-gradient(135deg,#b91c1c,#991b1b)' },
  { ruta: 'galeria', icono: '🖼️', titulo: 'Fotos de la página', descripcion: 'Subir, quitar y ordenar las fotos de "Formación continua".', roles: ['ADMIN'], color: 'linear-gradient(135deg,#0e7490,#155e75)' },
  { ruta: 'telemedicina', icono: '💻', titulo: 'Telemedicina', descripcion: 'Consulta online: precio, link de pago, alias y quién atiende.', roles: ['ADMIN'], color: 'linear-gradient(135deg,#4f46e5,#3730a3)' },
  { ruta: 'equipo', icono: '🧑‍⚕️', titulo: 'Profesionales', descripcion: 'Usuarios del personal y profesionales de la clínica.', roles: ['ADMIN'], color: 'linear-gradient(135deg,#1e296b,#2e3192)' },
];

export function seccionesPara(rol: Rol): Seccion[] {
  return SECCIONES.filter((s) => s.roles.includes(rol));
}
