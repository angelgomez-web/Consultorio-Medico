import { CLINICA } from '../config/constants';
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

export function linkConfirmacionTurno(t: Turno): string {
  const mensaje =
    `✅ *CONFIRMACIÓN DE TURNO MÉDICO*\n` +
    `Paciente: *${t.pacienteNombre}*\n` +
    `Estudio / Motivo: *${t.motivo}*\n` +
    `Profesional: *${t.medicoNombre}*\n` +
    `Fecha y hora: *${fechaConDia(t.fecha)} a las ${t.hora} hs*\n` +
    `Cobertura: ${t.obraSocialNombre}\n` +
    `Dirección: ${CLINICA.direccion}.`;
  return linkWhatsApp(t.pacienteTelefono, mensaje);
}
