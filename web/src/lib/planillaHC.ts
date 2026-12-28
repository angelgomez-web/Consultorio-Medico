import { CLINICA } from '../config/constants';
import { fechaConDia } from './fechas';
import { urlImagenSegura } from './html';
import { linkWhatsApp } from './whatsapp';

/** Las dos planillas: la historia clínica de PAMI y la interconsulta con ECG (resto de las obras sociales). */
export type ModeloPlanilla = 'pami' | 'interconsulta';

export interface CampoPlanilla {
  k: string;
  etiqueta: string;
  /** Renglones: 1 = una línea; más = texto largo. */
  lineas?: number;
  /** Opciones fijas (SI / NO). */
  opciones?: string[];
  /** Ocupa media fila (para ponerlo al lado de otro). */
  medio?: boolean;
}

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
    titulo: 'INTERCONSULTA Y ECG',
    campos: [
      { k: 'nombre', etiqueta: 'APELLIDO Y NOMBRE', medio: true },
      { k: 'edad', etiqueta: 'EDAD', medio: true },
      { k: 'dni', etiqueta: 'DNI', medio: true },
      { k: 'nacimiento', etiqueta: 'FECHA DE NACIMIENTO', medio: true },
      { k: 'direccion', etiqueta: 'DIRECCION' },
      { k: 'obraSocial', etiqueta: 'OBRA SOCIAL' },
      { k: 'cabecera', etiqueta: 'MEDICO DE CABECERA' },
      { k: 'telefono', etiqueta: 'TELEFONO' },
      { k: 'fecha', etiqueta: 'FECHA' },
      { k: 'antecedentes', etiqueta: 'ANTECEDENTES', lineas: 3 },
      { k: 'ta', etiqueta: 'EX FISICO: TA' },
      { k: 'r1r2', etiqueta: 'R1 - R2' },
      { k: 'apResp', etiqueta: 'AP RESP' },
      { k: 'ritmo', etiqueta: 'ELECTROCARDIOGRAMA: RITMO', medio: true },
      { k: 'p', etiqueta: 'P', medio: true },
      { k: 'pr', etiqueta: 'PR', medio: true },
      { k: 'aqrs', etiqueta: 'a QRS', medio: true },
      { k: 'qrs', etiqueta: 'QRS', medio: true },
      { k: 'st', etiqueta: 'ST', medio: true },
      { k: 'conclusion', etiqueta: 'CONCLUSION', lineas: 4 },
    ],
  },
};

/** Campos del modelo PAMI que se escriben en la historia (los datos personales salen de la ficha). */
export const CAMPOS_PAMI_HISTORIA = ['enfermedad', 'protocolo', 'rx', 'ecg', 'otros', 'diagnosticos', 'practica', 'internacion', 'objetivos', 'medico', 'acompanante', 'razones', 'observaciones'];

export const modeloPorObraSocial = (os?: string): ModeloPlanilla => (/pami/i.test(os ?? '') ? 'pami' : 'interconsulta');

const fechaDMA = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso ?? '');

export function nombrePlanilla(modelo: ModeloPlanilla, v: Record<string, string>): string {
  const limpio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
  return `${modelo === 'pami' ? 'Historia_Clinica_PAMI' : 'Interconsulta_ECG'}_${limpio(v.nombre || 'paciente')}_${v.fecha || ''}.pdf`;
}

/** Texto plano de la planilla (para guardarla como evolución). */
export function textoPlanilla(modelo: ModeloPlanilla, v: Record<string, string>): string {
  const m = MODELOS[modelo];
  return [`${m.titulo}`, ...m.campos.filter((c) => (v[c.k] ?? '').trim() && !['nombre', 'dni', 'edad', 'afiliado', 'nacimiento', 'direccion', 'telefono', 'obraSocial'].includes(c.k))
    .map((c) => `${c.etiqueta}: ${c.k === 'fecha' ? fechaDMA(v[c.k]) : v[c.k].trim()}`)].join('\n');
}

/** El PDF A4 con el formato de la planilla en papel. */
export async function pdfPlanilla(modelo: ModeloPlanilla, v: Record<string, string>, firma?: string): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const mg = 20;
  const util = ancho - mg * 2;
  const m = MODELOS[modelo];
  let y = 16;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`${CLINICA.nombre} — ${CLINICA.nombreCompleto} · ${CLINICA.direccion}`, mg, y);
  y += 12;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(m.titulo, ancho / 2, y, { align: 'center' });
  if (modelo === 'interconsulta') pdf.line(ancho / 2 - pdf.getTextWidth(m.titulo) / 2, y + 1, ancho / 2 + pdf.getTextWidth(m.titulo) / 2, y + 1);
  y += 12;

  const alto1 = modelo === 'pami' ? 6.2 : 7;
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
    pdf.setFont('helvetica', 'bold');
    const et = `${c.etiqueta}: `;
    const anchoEt = Math.min(pdf.getTextWidth(et) + 1, w - 15);
    pdf.text(pdf.splitTextToSize(et, w)[0], x, yy);
    pdf.setFont('helvetica', 'normal');
    const valor = c.k === 'fecha' || c.k === 'nacimiento' ? fechaDMA(v[c.k]) : (v[c.k] ?? '').trim();
    const primera = pdf.splitTextToSize(valor, w - anchoEt) as string[];
    const resto = primera.length > 1 ? (pdf.splitTextToSize(valor.slice(primera[0].length).trim(), w) as string[]) : [];
    pdf.text(primera[0] ?? '', x + anchoEt, yy);
    punteada(x + anchoEt, x + w, yy);
    const renglones = Math.max((c.lineas ?? 1) - 1, resto.length);
    for (let i = 0; i < renglones; i++) {
      yy += alto1;
      if (resto[i]) pdf.text(resto[i], x, yy);
      punteada(x, x + w, yy);
    }
    return yy + alto1 + (c.lineas && c.lineas > 1 ? 2 : 0);
  };

  const campos = m.campos.filter((c) => !(modelo === 'pami' && c.k === 'fecha'));
  for (let i = 0; i < campos.length; i++) {
    const c = campos[i];
    nuevaPagina(alto1 * ((c.lineas ?? 1) + 1));
    if (c.medio && campos[i + 1]?.medio) {
      const w = util / 2 - 3;
      y = Math.max(campo(c, mg, w, y), campo(campos[i + 1], mg + util / 2 + 3, w, y));
      i++;
    } else {
      y = campo(c, mg, util, y);
    }
    if (modelo === 'interconsulta' && (c.k === 'fecha' || c.k === 'apResp')) y += 3;
  }

  nuevaPagina(48);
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
  pdf.setFont('helvetica', 'bold');
  pdf.text('FIRMA Y SELLO', ancho - mg, y, { align: 'right' });
  if (modelo === 'pami') {
    y += 10;
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Fecha: ${fechaDMA(v.fecha)}`, mg, y);
  }
  return pdf.output('blob');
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
