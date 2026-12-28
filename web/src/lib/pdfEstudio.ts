import { CLINICA } from '../config/constants';
import type { Estudio } from '../types';
import { descargarArchivoEstudio, tieneArchivo } from './archivoEstudio';
import { fechaConDia } from './fechas';
import { linkWhatsApp } from './whatsapp';

function blobADataURL(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    r.readAsDataURL(b);
  });
}

export function nombrePdf(e: Estudio): string {
  const limpio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
  return `Informe_${limpio(e.tipo)}_${e.fecha}_${limpio(e.pacienteNombre)}.pdf`;
}

/**
 * El informe en PDF. Si el archivo subido ya es un PDF, es ese mismo.
 * Si no, se arma uno con los datos, el texto del informe y la imagen (si hay).
 */
export async function pdfDeEstudio(e: Estudio): Promise<Blob> {
  if (tieneArchivo(e) && e.archivoTipo === 'application/pdf') return descargarArchivoEstudio(e);

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const margen = 18;
  let y = 20;

  pdf.setTextColor(185, 28, 28);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(CLINICA.nombre, margen, y);
  pdf.setFontSize(10);
  pdf.setTextColor(30, 41, 107);
  pdf.text(CLINICA.nombreCompleto.toUpperCase(), margen, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(71, 85, 105);
  pdf.text(`${CLINICA.direccion} · WhatsApp ${CLINICA.whatsappTexto}`, margen, y + 11);
  pdf.setDrawColor(30, 41, 107);
  pdf.setLineWidth(0.6);
  pdf.line(margen, y + 15, ancho - margen, y + 15);
  y += 26;

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(`Informe: ${e.tipo}`, margen, y);
  y += 9;

  pdf.setFontSize(10.5);
  const fila = (etiqueta: string, valor: string) => {
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${etiqueta}:`, margen, y);
    pdf.setFont('helvetica', 'normal');
    const lineas = pdf.splitTextToSize(valor, ancho - margen * 2 - 38) as string[];
    pdf.text(lineas, margen + 38, y);
    y += 5.5 * lineas.length;
  };
  fila('Paciente', `${e.pacienteNombre} (DNI ${e.pacienteId})`);
  fila('Fecha', fechaConDia(e.fecha));
  if (e.motivo) fila('Motivo', e.motivo);
  if (e.diagnostico) fila('Diagnóstico', e.diagnostico);
  if (e.marcapasos) fila('Marcapasos', e.marcapasos);
  if (e.solicitante) fila('Solicitado por', e.solicitante);
  fila('Informó', e.profesional);
  y += 4;

  if (e.informe) {
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.3);
    pdf.line(margen, y, ancho - margen, y);
    y += 8;
    pdf.setFontSize(11);
    for (const linea of pdf.splitTextToSize(e.informe, ancho - margen * 2) as string[]) {
      if (y > alto - 20) { pdf.addPage(); y = 20; }
      pdf.text(linea, margen, y);
      y += 5.8;
    }
    y += 4;
  }

  if (tieneArchivo(e) && e.archivoTipo?.startsWith('image/')) {
    const url = await blobADataURL(await descargarArchivoEstudio(e));
    const props = pdf.getImageProperties(url);
    let w = ancho - margen * 2;
    let h = (props.height * w) / props.width;
    const maxH = alto - 30;
    if (h > maxH) { h = maxH; w = (props.width * h) / props.height; }
    if (y + h > alto - 12) { pdf.addPage(); y = 15; }
    pdf.addImage(url, props.fileType, margen, y, w, h);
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

export async function descargarPdfEstudio(e: Estudio): Promise<void> {
  bajar(await pdfDeEstudio(e), nombrePdf(e));
}

export function mensajeAvisoEstudio(e: Estudio): string {
  return (
    `Hola ${e.pacienteNombre}, te escribimos de ${CLINICA.nombre}.\n` +
    `Tu informe de *${e.tipo}* del ${fechaConDia(e.fecha)} ya está listo. Te lo enviamos en PDF.\n` +
    `También podés verlo y descargarlo en tu portal: ${window.location.origin}/portal/estudios\n` +
    `${CLINICA.nombre} — ${CLINICA.nombreCompleto} · ${CLINICA.direccion}`
  );
}

/**
 * Avisar al paciente: en el celular (y en compus que lo permiten) abre "Compartir" con el PDF
 * y el mensaje, para elegir WhatsApp. Si no se puede, descarga el PDF y abre WhatsApp con el
 * mensaje escrito, para adjuntarlo con un clic.
 */
export async function avisarEstudio(e: Estudio): Promise<'compartido' | 'whatsapp' | 'descargado'> {
  const blob = await pdfDeEstudio(e);
  const archivo = new File([blob], nombrePdf(e), { type: 'application/pdf' });
  const texto = mensajeAvisoEstudio(e);
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto, title: `Informe de ${e.tipo}` });
      return 'compartido';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'compartido';
    }
  }
  bajar(blob, archivo.name);
  const wa = linkWhatsApp(e.pacienteTelefono ?? '', texto);
  if (wa) {
    window.open(wa, '_blank', 'noopener');
    return 'whatsapp';
  }
  return 'descargado';
}
