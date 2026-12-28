export const ROLES = {
  PACIENTE: 'PACIENTE',
  MEDICO: 'MEDICO',
  RECEPCIONISTA: 'RECEPCIONISTA',
  ADMIN: 'ADMIN',
} as const;
export type Rol = (typeof ROLES)[keyof typeof ROLES];
export const ROLES_PERSONAL: Rol[] = ['MEDICO', 'RECEPCIONISTA', 'ADMIN'];

export const NOMBRE_ROL: Record<Rol, string> = {
  PACIENTE: 'Paciente',
  MEDICO: 'Médico',
  RECEPCIONISTA: 'Recepción',
  ADMIN: 'Administración',
};

export const ESPECIALIDADES = [
  'Cardiología',
  'Cardiología Infantil',
  'Ecocardiografía y Doppler',
  'Ergometría y Rehabilitación Cardiovascular',
  'Arritmias y Electrofisiología',
  'Doppler Vascular y Flebología',
];

export const ESTADOS_TURNO = ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA', 'ATENDIDO', 'AUSENTE', 'CANCELADO'] as const;
export type EstadoTurno = (typeof ESTADOS_TURNO)[number];
export const ESTADOS_ABIERTOS: EstadoTurno[] = ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA'];

export const ESTADO_TURNO_ESTILO: Record<EstadoTurno, { label: string; color: string; bg: string; border: string }> = {
  PENDIENTE: { label: 'Pendiente', color: '#b45309', bg: '#fef3c7', border: '#f59e0b' },
  CONFIRMADO: { label: 'Confirmado', color: '#0369a1', bg: '#e0f2fe', border: '#0ea5e9' },
  EN_ESPERA: { label: 'En sala de espera', color: '#6d28d9', bg: '#ede9fe', border: '#8b5cf6' },
  ATENDIDO: { label: 'Atendido', color: '#15803d', bg: '#dcfce7', border: '#22c55e' },
  AUSENTE: { label: 'Ausente', color: '#475569', bg: '#f1f5f9', border: '#94a3b8' },
  CANCELADO: { label: 'Cancelado', color: '#b91c1c', bg: '#fee2e2', border: '#ef4444' },
};

/** Medios de pago aceptados al cobrar un turno (los mismos que validan las reglas). */
export const MEDIOS_PAGO = ['Efectivo', 'Transferencia', 'Débito', 'Crédito', 'Mercado Pago', 'Otro'] as const;
export type MedioPago = (typeof MEDIOS_PAGO)[number];

export const TIPOS_ESTUDIO = [
  { nombre: 'Consulta', color: '#0284c7', bg: '#e0f2fe' },
  { nombre: 'Riesgo Quirúrgico', color: '#dc2626', bg: '#fee2e2' },
  { nombre: 'ECG', color: '#7c3aed', bg: '#ede9fe' },
  { nombre: 'EcoDoppler', color: '#0d9488', bg: '#ccfbf1' },
  { nombre: 'Vasos del Cuello', color: '#2563eb', bg: '#dbeafe' },
  { nombre: 'Eco de Miembros Inferiores', color: '#0891b2', bg: '#cffafe' },
  { nombre: 'Ecodoppler de Arteria Subclavia', color: '#4f46e5', bg: '#e0e7ff' },
  { nombre: 'Doppler de Miembros Inferiores', color: '#0e7490', bg: '#cffafe' },
  { nombre: 'Doppler de Miembros Superiores', color: '#9333ea', bg: '#f3e8ff' },
  { nombre: 'Holter', color: '#ea580c', bg: '#ffedd5' },
  { nombre: 'Presurometría', color: '#db2777', bg: '#fce7f3' },
  { nombre: 'Ergometría', color: '#16a34a', bg: '#dcfce7' },
] as const;

export function estiloEstudio(nombre: string) {
  return TIPOS_ESTUDIO.find((e) => e.nombre === nombre) ?? { nombre: nombre || 'Consulta', color: '#0284c7', bg: '#e0f2fe' };
}

export const ESTADOS_ESTUDIO = ['INDICADO', 'REALIZADO', 'INFORMADO', 'ANULADO'] as const;
export type EstadoEstudio = (typeof ESTADOS_ESTUDIO)[number];
export const ESTADO_ESTUDIO_ESTILO: Record<EstadoEstudio, { label: string; color: string; bg: string; sub: string }> = {
  INDICADO: { label: 'Indicado', color: '#b45309', bg: '#fffbeb', sub: 'Pendiente de realización' },
  REALIZADO: { label: 'Realizado', color: '#0369a1', bg: '#e0f2fe', sub: 'Esperando el informe' },
  INFORMADO: { label: 'Informado', color: '#059669', bg: '#ecfdf5', sub: 'Informe disponible' },
  ANULADO: { label: 'Anulado', color: '#64748b', bg: '#f1f5f9', sub: 'Pedido anulado' },
};

export const TIPOS_DOCUMENTO = {
  receta: '💊 Receta electrónica',
  certificado: '📄 Certificado médico',
  riesgo: '❤️ Informe de riesgo quirúrgico',
  ecg: '📈 Informe de electrocardiograma (ECG)',
} as const;
export type TipoDocumento = keyof typeof TIPOS_DOCUMENTO;

export const OBRAS_SOCIALES_CONVENIO = [
  {
    grupo: 'Convenio ACLISA Formosa',
    items: [
      'IASEP', 'OSDE', 'Swiss Medical', 'Jerárquicos Salud (AMPJBON)', 'Asociación Mutual Policial (AMP)',
      'AMUR (Asoc. Mutual Ruralista)', 'A.A.M.M (Mutual Motociclistas)', 'Asociación Mutual 23 de Diciembre',
      'OSJERA', 'Sancor Salud', 'OSPACP', 'OSPRERA',
    ],
  },
  {
    grupo: 'Convenio APS Formosa',
    items: [
      'Galeno Argentina', 'Medifé', 'Avalian (ex ACA Salud)', 'Nobis Medical', 'Bramed', 'Global Empresaria',
      'Obra Social Personal de Farmacias', 'PAMI', 'OSECAC', 'OSPE', 'UOCRA Salud', 'OSPAT', 'Otra Obra Social / Prepaga',
    ],
  },
];

/**
 * PDF con indicaciones para quien se lleva el Holter/MAPA el fin de semana (o antes de un feriado).
 * Va como link en el aviso de devolución. Vacío = todavía no está (el aviso sale sin link).
 * Ej.: '/indicaciones/aparato-fin-de-semana.pdf' (archivo en web/public/indicaciones/).
 */
export const PDF_APARATO_FIN_DE_SEMANA: string = '/indicaciones/como-retirar-holter-y-mapa.pdf';

export const CLINICA = {
  nombre: 'CEMECARD',
  nombreCompleto: 'Centro Médico Cardiológico',
  direccion: 'Jujuy 364, Formosa Capital',
  whatsapp: '5493704967116',
  whatsappTexto: '+54 9 3704-967116',
  /** Teléfono fijo. Vacío = no se muestra (el que estaba no era el correcto). */
  conmutador: '',
  instagram: 'https://www.instagram.com/cemecardfsa/',
  /** Abre un mensaje directo a la cuenta (app de Instagram o web). */
  instagramMensaje: 'https://ig.me/m/cemecardfsa',
  instagramUsuario: '@cemecardfsa',
};

/**
 * Médica a cargo del centro (por ahora, la única cardióloga). Datos confirmados por la clínica
 * y su Instagram (@cemecardfsa). Si `nombreCompleto`, `matricula` o `foto` quedan vacíos,
 * la sección de la página no los muestra.
 */
export const DRA_SOSA = {
  /** Debe coincidir con el id del profesional en Firestore (ver sembrarDatosIniciales). */
  medicoId: 'sosa',
  nombre: 'Dra. Sosa',
  nombreCompleto: 'Dra. Gladys Haydee Sosa',
  titulo: 'Médica cardióloga',
  matricula: 'M.N. 67843 · M.P. 527',
  foto: '/dra-sosa.jpg', // archivo en web/public/
  especialidades: ['Cardiología', 'Ecocardiografía', 'Doppler clínico'],
  trayectoria: ['Ex médica del Hospital de Agudos Cosme Argerich (Buenos Aires)'],
  /** Texto informativo. Los turnos que se ofrecen salen de su agenda (Horarios), no de acá. */
  horarios: [
    { dias: 'Lunes a jueves', horas: '08:00 a 12:00 y 17:00 a 21:00 hs' },
    { dias: 'Viernes', horas: '08:00 a 12:00 y 17:00 a 18:00 hs' },
  ],
};

/**
 * Enlace para dejar una reseña en Google Maps (lo abre el QR y el botón "Dejar mi reseña").
 * PROVISORIO: búsqueda en Maps que lleva a la ficha; desde ahí la persona toca "Escribir una reseña".
 * Lo ideal es reemplazarlo por el enlace directo de reseñas del Perfil de Empresa de Google
 * (empieza con https://g.page/r/... y termina en /review), que abre el formulario de una.
 */
export const RESENA_GOOGLE =
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Dra. Gladys Haydee Sosa, Jujuy 364, Formosa');

/**
 * Fotos de la galería "Formación continua". Se agregan dejando la imagen en web/public/galeria/
 * y sumando una línea acá. `posicion` ajusta el encuadre (CSS object-position).
 */
export const GALERIA_DRA: { src: string; alt: string; pie: string; posicion?: string }[] = [
  {
    src: '/galeria/congreso-sac.jpg',
    alt: 'La Dra. Sosa en el stand de la Sociedad Argentina de Cardiología',
    pie: 'En el stand de la Sociedad Argentina de Cardiología.',
    posicion: '70% center',
  },
  {
    src: '/galeria/congreso-corazon.jpg',
    alt: 'La Dra. Sosa junto a un modelo gigante del corazón en un congreso de cardiología',
    pie: 'Junto a un modelo gigante del corazón, en un congreso de cardiología.',
    posicion: '65% center',
  },
];
