import { CLINICA, PDF_APARATO_FIN_DE_SEMANA } from '../config/constants';
import { aparatoDelMotivo, NOMBRE_APARATO } from '../logic/dominio';
import { diaSemana, sumarDias } from '../logic/fechas';
import type { Turno } from '../types';
import { fechaConDia } from './fechas';

function numeroArgentino(telefono: string): string {
  let tel = telefono.replace(/\D/g, '');
  if (!tel) return '';
  if (!tel.startsWith('54')) tel = '549' + tel;
  return tel;
}

export function linkWhatsApp(telefono: string, mensaje: string): string {
  const tel = numeroArgentino(telefono);
  return tel ? `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}` : '';
}

/** Link completo al PDF "Cómo sacarte el Holter / MAPA" (para quien se lo lleva el fin de semana). */
export function urlPdfAparatos(): string {
  if (!PDF_APARATO_FIN_DE_SEMANA) return '';
  return PDF_APARATO_FIN_DE_SEMANA.startsWith('http') ? PDF_APARATO_FIN_DE_SEMANA : `${window.location.origin}${PDF_APARATO_FIN_DE_SEMANA}`;
}

export function linkConfirmacionTurno(t: Turno): string {
  // Holter/MAPA un viernes: se lo saca el paciente a las 24 hs y lo trae el lunes a las 08:15.
  const viernesConAparato = !!aparatoDelMotivo(t.motivo) && diaSemana(t.fecha) === 5;
  const pdf = viernesConAparato ? urlPdfAparatos() : '';
  const mensaje =
    `✅ *CONFIRMACIÓN DE TURNO MÉDICO*\n` +
    `Paciente: *${t.pacienteNombre}*\n` +
    `Estudio / Motivo: *${t.motivo}*\n` +
    `Profesional: *${t.medicoNombre}*\n` +
    `Fecha y hora: *${fechaConDia(t.fecha)} a las ${t.hora} hs*\n` +
    `Cobertura: ${t.obraSocialNombre}\n` +
    `Dirección: ${CLINICA.direccion}.` +
    (viernesConAparato ? `\n🔌 Como es viernes: a las 24 hs te sacás el aparato vos, y lo traés el *lunes a las 08:15 hs*.` : '') +
    (pdf ? `\n📄 Cómo sacártelo: ${pdf}` : '');
  return linkWhatsApp(t.pacienteTelefono, mensaje);
}

/** Aviso al colocar un Holter/MAPA: cuándo devolverlo (y, si se lo lleva el fin de semana, las indicaciones). */
export function textoAvisoDevolucion(t: Turno, dev: { fecha: string; hora: string }): string {
  const tipo = aparatoDelMotivo(t.motivo);
  const nombre = tipo ? NOMBRE_APARATO[tipo] : t.motivo;
  const largo = dev.fecha !== sumarDias(t.fecha, 1);
  const pdf = urlPdfAparatos();
  const cuidados = tipo === 'presurometria'
    ? 'No lo mojes y anotá tus actividades y los horarios de tus remedios.'
    : 'No lo mojes y anotá tus actividades y si sentís algo (con la hora).';
  return (
    `🔌 *${CLINICA.nombre} – Devolución de ${nombre}*\n` +
    `Hola ${t.pacienteNombre}, te colocamos el ${nombre} el ${fechaConDia(t.fecha)} a las ${t.hora} hs.\n` +
    `*Devolvelo el ${fechaConDia(dev.fecha)} a las ${dev.hora} hs* en ${CLINICA.direccion}.\n` +
    `${cuidados}` +
    (largo ? `\nLos sábados, domingos y feriados no se retiran aparatos: a las 24 hs te lo sacás vos y lo traés ese día.` : '') +
    (largo && pdf ? `\n📄 Cómo sacártelo, paso a paso: ${pdf}` : '')
  );
}

export function linkAvisoDevolucion(t: Turno, dev: { fecha: string; hora: string }): string {
  return linkWhatsApp(t.pacienteTelefono, textoAvisoDevolucion(t, dev));
}
