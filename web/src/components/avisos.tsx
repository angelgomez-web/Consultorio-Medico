import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { cambiarEstadoTurno, estudiosPendientes, informadosSinEntregar, turnosDelDia, turnosWebAConfirmar } from '../api/datos';
import { informesAtrasados } from '../logic/estadisticasEstudios';
import { claves } from '../api/hooks';
import { useUsuario } from '../auth/AuthContext';
import { CLINICA } from '../config/constants';
import { confirmar } from '../lib/dialogos';
import { mensajeError } from '../lib/errores';
import { fechaConDia, hoyLocal, sumarDias } from '../lib/fechas';
import { linkWhatsApp } from '../lib/whatsapp';
import { aparatoDelMotivo, ESTADOS_ABIERTOS, NOMBRE_APARATO } from '../logic/dominio';
import type { Turno } from '../types';
import { Modal } from './ui';

/**
 * Datos de los avisos de la intranet (campanita e Inicio). Cada hook usa la misma clave de caché
 * que el resto de la app, así la campanita y las tarjetas del Inicio no repiten lecturas a Firebase.
 */

/** Hora en que se realizó el estudio (o la fecha a las 9, si es un estudio viejo sin la marca). */
function realizadoEnMs(e: { realizadoEn?: { toMillis?: () => number } | null; fecha: string }): number {
  return e.realizadoEn?.toMillis?.() ?? Date.parse(`${e.fecha}T09:00:00-03:00`);
}

/** Pasadas 48 horas sin informe, el estudio está atrasado. */
export const HORAS_INFORME_ATRASADO = 48;

/** Estudios realizados sin informe: cuántos están atrasados y la demora más larga, en horas. */
export function useInformesPendientes(habilitado = true) {
  const { data = [] } = useQuery({
    queryKey: claves.estudiosPendientes,
    queryFn: estudiosPendientes,
    enabled: habilitado,
    refetchInterval: 5 * 60_000,
  });
  // Reloj por minuto: la demora avanza aunque no cambien los datos.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const horas = data.filter((e) => e.estado === 'REALIZADO').map((e) => Math.max(0, (ahora - realizadoEnMs(e)) / 3_600_000));
  const atrasados = horas.filter((h) => h >= HORAS_INFORME_ATRASADO).length;
  return { sinInforme: horas.length, atrasados, enTermino: horas.length - atrasados, horasMax: horas.length ? Math.floor(Math.max(...horas)) : 0 };
}

/**
 * Informes atrasados al día de hoy: realizados sin informe (+48 hs) e informados sin entregar (+7 días).
 * Con medicoId, solo los estudios de los pacientes de ese médico.
 */
export function useInformesAtrasados(medicoId: string) {
  const { data: pendientes = [] } = useQuery({ queryKey: claves.estudiosPendientes, queryFn: estudiosPendientes, staleTime: 60_000 });
  const { data: sinEntregar = [], isLoading } = useQuery({ queryKey: ['estudios', 'sin-entregar'], queryFn: informadosSinEntregar, staleTime: 5 * 60_000 });
  const atrasados = useMemo(() => {
    const todos = [...pendientes, ...sinEntregar];
    return informesAtrasados(medicoId ? todos.filter((e) => e.medicosIds?.includes(medicoId)) : todos, Date.now());
  }, [pendientes, sinEntregar, medicoId]);
  return { atrasados, cargando: isLoading };
}

/** Holter / MAPA pedidos desde la página que esperan que recepción los confirme. */
export function useTurnosAConfirmar(habilitado: boolean) {
  return useQuery({ queryKey: ['turnos-web-a-confirmar'], queryFn: turnosWebAConfirmar, enabled: habilitado, refetchInterval: 60_000 });
}

/** Turnos de mañana todavía abiertos: a esos pacientes hay que mandarles el recordatorio. */
export function useTurnosDeManana(habilitado: boolean) {
  const manana = sumarDias(hoyLocal(), 1);
  return useQuery({
    queryKey: ['turnos-dia', manana],
    queryFn: async () => (await turnosDelDia(manana)).filter((t) => ESTADOS_ABIERTOS.includes(t.estado)),
    enabled: habilitado,
    staleTime: 5 * 60_000,
    refetchInterval: 15 * 60_000,
  });
}

function mensajeConfirmacion(t: Turno): string {
  const tipo = aparatoDelMotivo(t.motivo);
  const estudio = tipo ? NOMBRE_APARATO[tipo] : t.motivo;
  return `Hola ${t.pacienteNombre}, te escribimos de ${CLINICA.nombre} por el turno que pediste en la página: ` +
    `*${estudio}* el *${fechaConDia(t.fecha)} a las ${t.hora} hs* (${t.obraSocialNombre}). ¿Nos confirmás que venís? ` +
    `Vení bañado/a y con ropa cómoda; el aparato se devuelve al día siguiente a la misma hora (si es viernes, el lunes a las 8:15). ${CLINICA.direccion}.`;
}

/**
 * Holter / MAPA pedidos desde la página: quedan pendientes hasta que recepción habla con el paciente
 * y los confirma (así nadie ocupa los aparatos con un pedido falso).
 */
export function ModalTurnosAConfirmar({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const [trabajando, setTrabajando] = useState('');
  const [error, setError] = useState('');
  const { data: turnos = [] } = useTurnosAConfirmar(true);

  async function cambiar(t: Turno, estado: 'CONFIRMADO' | 'CANCELADO') {
    if (estado === 'CANCELADO' && !await confirmar(`¿Cancelar el pedido de ${t.pacienteNombre}? El horario y el aparato quedan libres.`)) return;
    setTrabajando(t.id);
    setError('');
    try {
      await cambiarEstadoTurno(t.id, estado, usuario.uid);
      void qc.invalidateQueries({ queryKey: ['turnos-web-a-confirmar'] });
      void qc.invalidateQueries({ queryKey: ['turnos'] });
      void qc.invalidateQueries({ queryKey: ['aparatos'] });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setTrabajando('');
    }
  }

  return (
    <Modal titulo="🔌 Turnos para confirmar" abierto={abierto} alCerrar={alCerrar} ancho={640}>
      <p className="texto-suave" style={{ marginTop: 0 }}>Escribile al paciente, y cuando te confirme marcá <strong>Confirmar</strong>. Si es un pedido falso o no responde, <strong>Cancelar</strong> libera el horario y el aparato.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      {!turnos.length ? <p>No hay turnos para confirmar. 🎉</p> : (
        <ul className="confirmar-web">
          {turnos.map((t) => {
            const tipo = aparatoDelMotivo(t.motivo);
            const wa = linkWhatsApp(t.pacienteTelefono, mensajeConfirmacion(t));
            return (
              <li key={t.id} className="confirmar-web__item">
                <div>
                  <strong>{t.pacienteNombre}</strong> <span className="texto-suave">· DNI {t.pacienteDni}</span>
                  <div>{tipo ? NOMBRE_APARATO[tipo] : t.motivo} · <strong>{fechaConDia(t.fecha)} {t.hora} hs</strong> · {t.obraSocialNombre}</div>
                  <div className="texto-suave">📱 {t.pacienteTelefono}{t.creadoEn?.toDate ? ` · pedido el ${t.creadoEn.toDate().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}</div>
                </div>
                <div className="confirmar-web__acciones">
                  {wa && <a className="btn btn-outline btn-chico" href={wa} target="_blank" rel="noopener noreferrer">📲 Escribirle</a>}
                  <button type="button" className="btn btn-chico btn-confirmar" disabled={trabajando === t.id} onClick={() => void cambiar(t, 'CONFIRMADO')}>✅ Confirmar</button>
                  <button type="button" className="btn btn-outline btn-chico" disabled={trabajando === t.id} onClick={() => void cambiar(t, 'CANCELADO')}>✖ Cancelar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
