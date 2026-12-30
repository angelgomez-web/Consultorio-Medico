import { CLINICA } from '../config/constants';
import { fechaConDia } from './fechas';
import { urlImagenSegura } from './html';
import { linkWhatsApp } from './whatsapp';

/** Planillas: historia clínica de PAMI, interconsulta (con ECG) y riesgo quirúrgico (con ECG). */
export type ModeloPlanilla = 'pami' | 'interconsulta' | 'riesgo';

export interface CampoPlanilla {
  k: string;
  etiqueta: string;
  /** Renglones: 1 = una línea; más = texto largo. */
  lineas?: number;
  /** Opciones fijas (SI / NO). */
  opciones?: string[];
  /** Ocupa media fila (para ponerlo al lado de otro). */
  medio?: boolean;
  /** Subtítulo que va antes del campo (ELECTROCARDIOGRAMA, INFORME). */
  antes?: string;
  /** Dato del electrocardiograma: en pantalla, la etiqueta a la izquierda y el campo a la derecha. */
  ecg?: boolean;
}

/** ECG: los mismos datos en la interconsulta y en el riesgo quirúrgico. */
const CAMPOS_ECG = (titulo: string): CampoPlanilla[] => [
  { k: 'ritmo', etiqueta: 'RITMO', medio: true, antes: titulo, ecg: true },
  { k: 'fc', etiqueta: 'FC', medio: true, ecg: true },
  { k: 'aqrs', etiqueta: 'aQRS', medio: true, ecg: true },
  { k: 'p', etiqueta: 'P', medio: true, ecg: true },
  { k: 'pr', etiqueta: 'PR', medio: true, ecg: true },
  { k: 'qrs', etiqueta: 'QRS', medio: true, ecg: true },
  { k: 'st', etiqueta: 'ST', medio: true, ecg: true },
  { k: 'qt', etiqueta: 'QT', medio: true, ecg: true },
  { k: 'conclusion', etiqueta: 'CONCLUSION', lineas: 2 },
];

export const MODELOS: Record<ModeloPlanilla, { titulo: string; campos: CampoPlanilla[] }> = {
  pami: {
    titulo: 'HISTORIA CLINICA',
    campos: [
      { k: 'nombre', etiqueta: 'Apellido y Nombre' },
      { k: 'afiliado', etiqueta: 'N° de Afiliado' },
      { k: 'edad', etiqueta: 'Edad', medio: true },
      { k: 'dni', etiqueta: 'Documento de Identidad (DNI N°)', medio: true },
      { k: 'enfermedad', etiqueta: 'Enfermedad Actual', lineas: 4 },
      { k: 'protocolo', etiqueta: 'Protocolo de estudios realizados', lineas: 3 },
      { k: 'rx', etiqueta: 'RX' },
      { k: 'ecg', etiqueta: 'ECG' },
      { k: 'otros', etiqueta: 'Otros' },
      { k: 'diagnosticos', etiqueta: 'Diagnósticos diferenciales – Presuntivos o de certeza', lineas: 3 },
      { k: 'practica', etiqueta: 'Práctica solicitada – Terapéutica solicitada – Prótesis u Ortesis solicitadas', lineas: 3 },
      { k: 'internacion', etiqueta: 'Requiere Internación SI - NO', opciones: ['NO', 'SI'] },
      { k: 'objetivos', etiqueta: 'Objetivos del estado y/o terapéutica solicitada' },
      { k: 'medico', etiqueta: 'Médico que lo asiste' },
      { k: 'acompanante', etiqueta: 'Necesidades de acompañantes: SI - NO', opciones: ['NO', 'SI'] },
      { k: 'razones', etiqueta: 'Razones' },
      { k: 'observaciones', etiqueta: 'OBSERVACIONES', lineas: 4 },
      { k: 'fecha', etiqueta: 'Fecha' },
    ],
  },
  interconsulta: {
    titulo: 'INTERCONSULTA',
    campos: [
      { k: 'nombre', etiqueta: 'PACIENTE', medio: true },
      { k: 'edad', etiqueta: 'EDAD', medio: true },
      { k: 'obraSocial', etiqueta: 'OBRA SOCIAL', medio: true },
      { k: 'direccion', etiqueta: 'DIRECCION', medio: true },
      { k: 'fecha', etiqueta: 'FECHA', medio: true },
      { k: 'solicitado', etiqueta: 'SOLICITADO POR', medio: true },
      { k: 'antecedentes', etiqueta: 'ANTECEDENTES', lineas: 4 },
      ...CAMPOS_ECG('ELECTROCARDIOGRAMA'),
      { k: 'diagnostico', etiqueta: 'DIAGNOSTICO PRESUNTIVO', lineas: 2 },
      { k: 'sugiero', etiqueta: 'SUGIERO', lineas: 2 },
      { k: 'estudios', etiqueta: 'ESTUDIOS Y EVOLUCION', lineas: 5 },
      { k: 'firmante', etiqueta: 'Firma del médico' },
    ],
  },
  riesgo: {
    titulo: 'RIESGO QUIRURGICO Y ELECTROCARDIOGRAMA',
    campos: [
      { k: 'nombre', etiqueta: 'PACIENTE', medio: true },
      { k: 'fecha', etiqueta: 'FECHA', medio: true },
      { k: 'dni', etiqueta: 'DNI', medio: true },
      { k: 'obraSocial', etiqueta: 'OBRA SOCIAL', medio: true },
      { k: 'solicitado', etiqueta: 'SOLICITADO POR' },
      { k: 'antecedentes', etiqueta: 'ANTECEDENTES', lineas: 3 },
      { k: 'exFisico', etiqueta: 'EX FISICO', lineas: 2 },
      ...CAMPOS_ECG('INFORME'),
      { k: 'riesgo', etiqueta: 'RIESGO QUIRURGICO', lineas: 2 },
      { k: 'firmante', etiqueta: 'Firma del médico' },
    ],
  },
};

/** Campos del modelo PAMI que se escriben en la historia (los datos personales salen de la ficha). */
export const CAMPOS_PAMI_HISTORIA = ['enfermedad', 'protocolo', 'rx', 'ecg', 'otros', 'diagnosticos', 'practica', 'internacion', 'objetivos', 'medico', 'acompanante', 'razones', 'observaciones'];

export const modeloPorObraSocial = (os?: string): ModeloPlanilla => (/pami/i.test(os ?? '') ? 'pami' : 'interconsulta');

const fechaDMA = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso ?? '');

export function nombrePlanilla(modelo: ModeloPlanilla, v: Record<string, string>): string {
  const limpio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
  return `${{ pami: 'Historia_Clinica_PAMI', interconsulta: 'Interconsulta', riesgo: 'Riesgo_Quirurgico' }[modelo]}_${limpio(v.nombre || 'paciente')}_${v.fecha || ''}.pdf`;
}

/** Texto plano de la planilla (para guardarla como evolución). */
export function textoPlanilla(modelo: ModeloPlanilla, v: Record<string, string>): string {
  const m = MODELOS[modelo];
  return [`${m.titulo}`, ...m.campos.filter((c) => (v[c.k] ?? '').trim() && !['nombre', 'dni', 'edad', 'afiliado', 'nacimiento', 'direccion', 'telefono', 'obraSocial', 'firmante'].includes(c.k))
    .map((c) => `${c.etiqueta}: ${c.k === 'fecha' ? fechaDMA(v[c.k]) : v[c.k].trim()}`)].join('\n');
}

/** El PDF A4 con el formato de la planilla en papel. */
/** El logo oficial pasado a imagen (solo en el navegador). Si no se puede, el PDF usa el logo dibujado. */
async function logoPng(): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  try {
    const img = new Image();
    img.src = '/logo-cemecard.svg';
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 308;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}

export async function pdfPlanilla(modelo: ModeloPlanilla, v: Record<string, string>, firma?: string): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const logo = modelo === 'pami' ? null : await logoPng();
  // Autoajuste: si no entra en una hoja (con la firma), se quitan renglones vacíos y se achica el interlineado.
  const ajustes = [
    { vacios: 1, interlineado: 1 },
    { vacios: 0.5, interlineado: 1 },
    { vacios: 0, interlineado: 1 },
    { vacios: 0, interlineado: 0.9 },
    { vacios: 0, interlineado: 0.8 },
  ];
  let pdf = armarPdf(jsPDF, modelo, v, firma, logo, ajustes[0]);
  for (let i = 1; i < ajustes.length && pdf.getNumberOfPages() > 1; i++) pdf = armarPdf(jsPDF, modelo, v, firma, logo, ajustes[i]);
  return pdf.output('blob');
}

function armarPdf(
  JsPDF: typeof import('jspdf').jsPDF, modelo: ModeloPlanilla, v: Record<string, string>, firma: string | undefined,
  logo: string | null, ajuste: { vacios: number; interlineado: number },
) {
  const pdf = new JsPDF({ unit: 'mm', format: 'a4' });
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const mg = 20;
  const util = ancho - mg * 2;
  const m = MODELOS[modelo];
  let y = 16;

  if (modelo === 'pami') {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`${CLINICA.nombre} — ${CLINICA.nombreCompleto} · ${CLINICA.direccion}`, mg, y);
    y += 12;
    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.text(m.titulo, ancho / 2, y, { align: 'center' });
    y += 12;
  } else {
    if (logo) {
      // Logo oficial de CEMECARD (public/logo-cemecard.svg) a la izquierda, título a la derecha.
      const lw = 52, lh = lw * 230 / 896;
      pdf.addImage(logo, 'JPEG', mg - 2, y - 5, lw, lh);
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(modelo === 'riesgo' ? 12 : 14);
      const tx = (mg + lw + ancho - mg) / 2, ty = y + 4;
      pdf.text(m.titulo, tx, ty, { align: 'center' });
      const tw = pdf.getTextWidth(m.titulo);
      if (modelo === 'riesgo') pdf.rect(tx - tw / 2 - 2, ty - 5, tw + 4, 7);
      else pdf.line(tx - tw / 2, ty + 1, tx + tw / 2, ty + 1);
      y += 22;
    } else {
      // Logo: CEMECARD, corazón rojo con el trazo del ECG
      pdf.setFont('times', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text('CEMECARD', mg + 13, y, { align: 'center' });
      pdf.setFontSize(4.6);
      pdf.text('CENTRO MEDICO CARDIOLOGICO', mg + 13, y + 3, { align: 'center' });
      const cx = mg + 13, cy = y + 12;
      pdf.setFillColor(200, 16, 46);
      pdf.circle(cx - 3.6, cy, 4.2, 'F');
      pdf.circle(cx + 3.6, cy, 4.2, 'F');
      pdf.triangle(cx - 7.6, cy + 1.2, cx + 7.6, cy + 1.2, cx, cy + 10, 'F');
      pdf.setDrawColor(255, 255, 255);
      pdf.setLineWidth(0.6);
      pdf.lines([[3, 0], [1.2, -3], [1.8, 5], [1.4, -2.5], [3, 0]], cx - 5.2, cy + 1.6);
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.2);
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(modelo === 'riesgo' ? 12.5 : 14);
      const tx = ancho / 2 + 14, ty = y + 10;
      pdf.text(m.titulo, tx, ty, { align: 'center' });
      const tw = pdf.getTextWidth(m.titulo);
      if (modelo === 'riesgo') pdf.rect(tx - tw / 2 - 2, ty - 5, tw + 4, 7);
      else pdf.line(tx - tw / 2, ty + 1, tx + tw / 2, ty + 1);
      y += 32;
    }
  }

  const alto1 = (modelo === 'riesgo' ? 7 : modelo === 'pami' ? 6.2 : 6.4) * ajuste.interlineado;
  const punteada = (x1: number, x2: number, yy: number) => {
    pdf.setLineDashPattern([0.4, 0.9], 0);
    pdf.setDrawColor(120, 120, 120);
    pdf.line(x1, yy + 1, x2, yy + 1);
    pdf.setLineDashPattern([], 0);
    pdf.setDrawColor(0, 0, 0);
  };
  const nuevaPagina = (falta: number) => { if (y + falta > alto - 20) { pdf.addPage(); y = 20; } };

  /** Un campo en [x, x+w]: etiqueta en negrita y el valor; si es largo, sigue en renglones punteados. */
  const campo = (c: CampoPlanilla, x: number, w: number, yy: number): number => {
    pdf.setFontSize(10.5);
    pdf.setFont('helvetica', modelo === 'pami' ? 'normal' : 'bold');
    const et = `${c.etiqueta}: `;
    const anchoEt = Math.min(pdf.getTextWidth(et) + 1, w - 15);
    pdf.text(pdf.splitTextToSize(et, w)[0], x, yy);
    pdf.setFont('helvetica', 'normal');
    const valor = c.k === 'fecha' || c.k === 'nacimiento' ? fechaDMA(v[c.k]) : (v[c.k] ?? '').trim();
    const primera = pdf.splitTextToSize(valor, w - anchoEt) as string[];
    const resto = primera.length > 1 ? (pdf.splitTextToSize(valor.slice(primera[0].length).trim(), w) as string[]) : [];
    pdf.text(primera[0] ?? '', x + anchoEt, yy);
    punteada(x + anchoEt, x + w, yy);
    // Los renglones punteados vacíos se recortan si hace falta para que entre todo en una hoja.
    const renglones = Math.max(Math.ceil(((c.lineas ?? 1) - 1) * ajuste.vacios), resto.length);
    for (let i = 0; i < renglones; i++) {
      yy += alto1;
      if (resto[i]) pdf.text(resto[i], x, yy);
      punteada(x, x + w, yy);
    }
    return yy + alto1 + (c.lineas && c.lineas > 1 ? 2 : 0);
  };

  const campos = m.campos.filter((c) => !(modelo === 'pami' && c.k === 'fecha') && c.k !== 'firmante');
  for (let i = 0; i < campos.length; i++) {
    const c = campos[i];
    nuevaPagina(alto1 * ((c.lineas ?? 1) + 2));
    if (c.antes) {
      y += 3;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      const ax = modelo === 'riesgo' ? ancho / 2 : mg;
      pdf.text(c.antes, ax, y, { align: modelo === 'riesgo' ? 'center' : 'left' });
      const aw = pdf.getTextWidth(c.antes);
      pdf.line(modelo === 'riesgo' ? ax - aw / 2 : ax, y + 1, modelo === 'riesgo' ? ax + aw / 2 : ax + aw, y + 1);
      y += alto1 + 1;
    }
    if (c.medio && campos[i + 1]?.medio) {
      const w = util / 2 - 3;
      y = Math.max(campo(c, mg, w, y), campo(campos[i + 1], mg + util / 2 + 3, w, y));
      i++;
    } else {
      y = campo(c, mg, util, y);
    }
    if (modelo !== 'pami' && (c.k === 'solicitado' || c.k === 'conclusion')) y += 3;
    // Interconsulta: un renglón de separación entre los datos del paciente y los antecedentes.
    if (modelo === 'interconsulta' && c.k === 'solicitado') y += alto1;
  }

  nuevaPagina(modelo === 'pami' ? 48 : modelo === 'riesgo' ? 66 : 54);
  y += 4;
  pdf.setFontSize(10.5);
  if (modelo === 'pami') {
    pdf.text('Se ruega confirmar los datos solicitados a fin de evitar el rechazo de la presente.', mg, y);
    y += 6;
  }
  const firmaUrl = urlImagenSegura(firma);
  if (firmaUrl) {
    try { pdf.addImage(firmaUrl, ancho - mg - 55, y, 50, 22); } catch { /* firma ilegible: se firma a mano */ }
  }
  y += 26;
  pdf.setFont('helvetica', 'normal');
  if (modelo !== 'pami') {
    pdf.text('..........................................', ancho - mg, y - 4, { align: 'right' });
    if (modelo !== 'riesgo') pdf.setFont('helvetica', 'bold');
  }
  pdf.text('FIRMA Y SELLO', ancho - mg, y, { align: 'right' });
  if (modelo !== 'pami' && v.firmante?.trim()) {
    y += 8;
    pdf.setFont('times', 'bold');
    pdf.text(v.firmante.trim().toUpperCase(), ancho - mg, y, { align: 'right' });
    const titulo = modelo === 'riesgo' ? v.firmanteTitulo?.toUpperCase() : v.firmanteTitulo;
    if (titulo) { y += 5; pdf.setFont('times', 'normal'); pdf.text(titulo, ancho - mg, y, { align: 'right' }); }
  }
  if (modelo === 'riesgo') {
    // Como el modelo en papel: dirección y teléfono del consultorio debajo de la firma.
    pdf.setFont('times', 'bold');
    y += 5;
    pdf.text(CLINICA.direccion.split(',')[0].toUpperCase(), ancho - mg, y, { align: 'right' });
    y += 5;
    pdf.text(`TEL: ${CLINICA.whatsappTexto.replace(/^\+54 9 /, '')}`, ancho - mg, y, { align: 'right' });
  }
  if (modelo === 'interconsulta') {
    y += 8;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(`${CLINICA.nombre} · ${CLINICA.direccion} · Tel: ${CLINICA.whatsappTexto}`, ancho / 2, y, { align: 'center' });
  }
  if (modelo === 'pami') {
    y += 10;
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Fecha: ${fechaDMA(v.fecha)}`, mg, y);
  }
  return pdf;
}

function bajar(blob: Blob, nombre: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export const descargarPlanilla = (blob: Blob, nombre: string) => bajar(blob, nombre);

/** Imprime el PDF desde un marco oculto; si el navegador no deja, lo abre en otra pestaña. */
export function imprimirPlanilla(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const marco = document.createElement('iframe');
  marco.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  marco.src = url;
  marco.onload = () => {
    try {
      marco.contentWindow?.focus();
      marco.contentWindow?.print();
    } catch {
      window.open(url, '_blank', 'noopener');
    }
    setTimeout(() => { marco.remove(); URL.revokeObjectURL(url); }, 60_000);
  };
  document.body.appendChild(marco);
}

/** Enviar por WhatsApp: en el celular abre "Compartir" con el PDF; si no, lo descarga y abre el chat. */
export async function enviarPlanilla(blob: Blob, nombre: string, telefono: string, paciente: string, fecha: string): Promise<'compartido' | 'whatsapp' | 'descargado'> {
  const archivo = new File([blob], nombre, { type: 'application/pdf' });
  const texto = `Hola ${paciente}, te escribimos de ${CLINICA.nombre}. Te enviamos tu historia clínica del ${fechaConDia(fecha)} en PDF.\n${CLINICA.nombre} — ${CLINICA.nombreCompleto} · ${CLINICA.direccion}`;
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto, title: 'Historia clínica' });
      return 'compartido';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'compartido';
    }
  }
  bajar(blob, nombre);
  const wa = linkWhatsApp(telefono, texto);
  if (wa) { window.open(wa, '_blank', 'noopener'); return 'whatsapp'; }
  return 'descargado';
}
