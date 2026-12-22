import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { resolverSolicitud, solicitudesPendientes } from '../api/datos';
import { useUsuario } from '../auth/AuthContext';
import { mensajeError } from '../lib/errores';
import { fechaConDia } from '../lib/fechas';
import { Sonidos } from '../lib/sonidos';
import type { Solicitud } from '../types';
import { Aviso } from './ui';
import { confirmar, preguntar } from '../lib/dialogos';

export function useSolicitudesPendientes(habilitado: boolean) {
  return useQuery({ queryKey: ['solicitudes'], queryFn: solicitudesPendientes, enabled: habilitado, refetchInterval: 60_000 });
}

/**
 * Pedidos de recepción que necesitan el visto bueno de administración (p. ej. pasar un turno
 * de particular a obra social). Administración aprueba (y se aplica) o rechaza; recepción ve que está esperando.
 */
export function SolicitudesPendientes() {
  const { usuario, rol } = useUsuario();
  const esAdmin = rol === 'ADMIN';
  const qc = useQueryClient();
  const { data = [] } = useSolicitudesPendientes(true);
  const [trabajando, setTrabajando] = useState('');
  const [error, setError] = useState('');

  async function resolver(s: Solicitud, aprobar: boolean) {
    let respuesta = '';
    if (!aprobar) {
      const r = await preguntar('¿Por qué se rechaza? (opcional, lo ve recepción)');
      if (r === null) return;
      respuesta = r;
    } else if (!await confirmar(`¿Aprobar y pasar el turno de ${s.pacienteNombre} de "${s.de}" a "${s.a}"?`)) return;
    setTrabajando(s.id);
    setError('');
    try {
      await resolverSolicitud(s, aprobar, { uid: usuario.uid, nombre: usuario.nombre }, respuesta);
      if (aprobar) Sonidos.exito(); else Sonidos.cancelado();
      await qc.invalidateQueries({ queryKey: ['solicitudes'] });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setTrabajando('');
    }
  }

  if (!data.length) return null;
  return (
    <section className="card tareas-estudios solicitudes" aria-label="Solicitudes a administración">
      <details open>
        <summary>
          <strong>🎫 Solicitudes {esAdmin ? 'para aprobar' : 'esperando a administración'}</strong> <span className="contador-rojo">{data.length}</span>
        </summary>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <ul className="tareas-estudios__lista">
          {data.map((s) => (
            <li key={s.id} className="tareas-estudios__item">
              <div className="tareas-estudios__datos">
                <strong>Cambio de cobertura</strong>
                <span>{s.pacienteNombre} <span className="texto-suave">· DNI {s.pacienteDni}</span></span>
                <span className="texto-suave">Turno {fechaConDia(s.fecha)} {s.hora} hs · {s.medicoNombre}</span>
                <span><s className="texto-suave">{s.de}</s> → <strong>{s.a}</strong></span>
                {s.motivo && <span className="texto-suave">Motivo: {s.motivo}</span>}
                <span className="texto-suave">Pidió: {s.pedidoPorNombre}</span>
              </div>
              {esAdmin ? (
                <div className="fila-botones">
                  <button type="button" className="btn btn-primary" data-sonido disabled={trabajando === s.id} onClick={() => void resolver(s, true)}>✔ Aprobar</button>
                  <button type="button" className="btn btn-outline texto-peligro" data-sonido disabled={trabajando === s.id} onClick={() => void resolver(s, false)}>✖ Rechazar</button>
                </div>
              ) : <span className="insignia insignia--suave">Esperando</span>}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
