export const ROLES = {
  PACIENTE: 'PACIENTE',
  MEDICO: 'MEDICO',
  RECEPCIONISTA: 'RECEPCIONISTA',
  ADMIN: 'ADMIN'
};

export const ESPECIALIDADES = [
  'Clínica Médica',
  'Cardiología',
  'Pediatría',
  'Ginecología',
  'Traumatología',
  'Dermatología',
  'Diagnóstico por Imágenes'
];



export const ESTADOS_TURNO = {
  PENDIENTE: 'PENDIENTE',
  CONFIRMADO: 'CONFIRMADO',
  EN_ESPERA: 'EN_ESPERA',
  ATENDIDO: 'ATENDIDO',
  CANCELADO: 'CANCELADO'
};

export const TURNO_MANANA = [
  '08:00', '08:30', '09:00', '09:30',
  '10:00', '10:30', '11:00', '11:30'
];

export const TURNO_TARDE = [
  '14:00', '14:30', '15:00', '15:30',
  '16:00', '16:30', '17:00', '17:30'
];

export const HORARIOS_DISPONIBLES = [...TURNO_MANANA, ...TURNO_TARDE];
export const OBRAS_SOCIALES_CONVENIO = [
  { grupo: 'Convenio ACLISA Formosa', items: [
    'IASEP',
    'OSDE',
    'Swiss Medical',
    'Jerárquicos Salud (AMPJBON)',
    'Asociación Mutual Policial (AMP)',
    'AMUR (Asoc. Mutual Ruralista)',
    'A.A.M.M (Mutual Motociclistas)',
    'Asociación Mutual 23 de Diciembre',
    'OSJERA',
    'Sancor Salud',
    'OSPACP',
    'OSPRERA'
  ]},
  { grupo: 'Convenio APS Formosa', items: [
    'Galeno Argentina',
    'Medifé',
    'Avalian (ex ACA Salud)',
    'Nobis Medical',
    'Bramed',
    'Global Empresaria',
    'Obra Social Personal de Farmacias',
    'PAMI',
    'OSECAC',
    'OSPE',
    'UOCRA Salud',
    'OSPAT',
    'Otra Obra Social / Prepaga'
  ]}
];
export const STORAGE_KEYS = {
  USUARIOS: 'clinica_usuarios',
  MEDICOS: 'clinica_medicos',
  TURNOS: 'clinica_turnos',
  FERIADOS: 'clinica_feriados',
  AGENDAS: 'clinica_agendas',
  ESTUDIOS: 'clinica_estudios',
  HISTORIAS: 'clinica_historias',
  RECETAS: 'clinica_recetas',
  SESION: 'clinica_sesion_activa'
};

export const TIPOS_ESTUDIO = [
  { nombre: 'Consulta', color: '#0284c7', bg: '#e0f2fe' },
  { nombre: 'Riesgo Quirúrgico', color: '#dc2626', bg: '#fee2e2' },
  { nombre: 'ECG', color: '#7c3aed', bg: '#ede9fe' },
  { nombre: 'EcoDoppler', color: '#0d9488', bg: '#ccfbf1' },
  { nombre: 'Vasos del Cuello', color: '#2563eb', bg: '#dbeafe' },
  { nombre: 'Eco de Miembros Inferiores', color: '#0891b2', bg: '#cffafe' },
  { nombre: 'Holter', color: '#ea580c', bg: '#ffedd5' },
  { nombre: 'Presurometría', color: '#db2777', bg: '#fce7f3' },
  { nombre: 'Ergometría', color: '#16a34a', bg: '#dcfce7' }
];

export const ESTADOS_STYLE = {
  PENDIENTE: { label: 'PENDIENTE', color: '#b45309', bg: '#fef3c7', border: '#f59e0b' },
  CONFIRMADO: { label: 'CONFIRMADO', color: '#0369a1', bg: '#e0f2fe', border: '#0ea5e9' },
  EN_ESPERA: { label: 'EN ESPERA', color: '#6d28d9', bg: '#ede9fe', border: '#8b5cf6' },
  ATENDIDO: { label: 'ATENDIDO', color: '#15803d', bg: '#dcfce7', border: '#22c55e' },
  CANCELADO: { label: 'CANCELADO', color: '#b91c1c', bg: '#fee2e2', border: '#ef4444' }
};