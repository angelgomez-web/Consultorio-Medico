import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { suscribirTurnos } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { ESTADO_TURNO_ESTILO, type EstadoTurno } from '../../config/constants';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import type { Turno } from '../../types';
import { seccionesPara } from './secciones';

/** Inicio de la intranet: resumen del día + accesos a cada sección. */
export function Tablero() {
  const { usuario, rol, medicoId } = useUsuario();
  const hoy = hoyLocal();
  const [turnosHoy, setTurnosHoy] = useState<Turno[] | null>(null);

  useEffect(() => {
    if (rol === 'MEDICO' && !medicoId) return;
    return suscribirTurnos({ desde: hoy, hasta: hoy, medicoId: rol === 'MEDICO' ? medicoId : null }, (t) => setTurnosHoy(t), () => setTurnosHoy([]));
  }, [hoy, rol, medicoId]);

  const contar = (e: EstadoTurno) => turnosHoy?.filter((t) => t.estado === e).length ?? 0;
  const pendientes = (turnosHoy ?? []).filter((t) => ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA'].includes(t.estado));

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>Hola, {usuario.nombre.split(' ')[0]} 👋</h2>
          <p className="texto-suave">{fechaConDia(hoy)}</p>
        </div>
      </div>

      <section className="card resumen-dia" aria-label="Resumen del día">
        <h3>{rol === 'MEDICO' ? 'Tus turnos de hoy' : 'Turnos de hoy en la clínica'}</h3>
        {turnosHoy === null ? <p className="texto-suave">Cargando...</p> : (
          <>
            <div className="resumen-dia__numeros">
              {(['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA', 'ATENDIDO', 'AUSENTE', 'CANCELADO'] as EstadoTurno[]).map((e) => (
                <Link key={e} to={`/intranet/turnos?periodo=hoy&estados=${e}`} className="resumen-dia__item" style={{ borderColor: ESTADO_TURNO_ESTILO[e].border }}>
                  <strong>{contar(e)}</strong>
                  <span>{ESTADO_TURNO_ESTILO[e].label}</span>
                </Link>
              ))}
            </div>
            {pendientes.length > 0 && (
              <p>Próximo: <strong>{pendientes[0].hora} hs</strong> — {pendientes[0].pacienteNombre} ({pendientes[0].motivo}{rol !== 'MEDICO' ? `, ${pendientes[0].medicoNombre}` : ''})</p>
            )}
            <Link to="/intranet/turnos?periodo=hoy">Ver la agenda de hoy →</Link>
          </>
        )}
      </section>

      <div className="accesos">
        {seccionesPara(rol).map((s) => (
          <Link key={s.ruta} to={`/intranet/${s.ruta}`} className="acceso" style={{ background: s.color }}>
            <span className="acceso__icono" aria-hidden="true">{s.icono}</span>
            <h3>{s.titulo}</h3>
            <p>{s.descripcion}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
