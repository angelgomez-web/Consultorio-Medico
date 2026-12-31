import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { suscribirTurnos } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { useInformesPendientes, useTurnosAConfirmar } from '../../components/avisos';
import { useEstudiosParaDarTurno } from '../../components/EstudiosParaDarTurno';
import { IconoSeccion } from '../../components/IconoSeccion';
import { ESTADO_TURNO_ESTILO, type EstadoTurno } from '../../config/constants';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import type { Turno } from '../../types';
import { seccionesPara } from './secciones';

/** Orden de los tramos de la barra del día: lo resuelto primero, lo que falta después. */
const TRAMOS_DEL_DIA: EstadoTurno[] = ['ATENDIDO', 'AUSENTE', 'EN_ESPERA', 'CONFIRMADO', 'PENDIENTE'];

/** Inicio de la intranet: resumen del día + accesos a cada sección. */
export function Tablero() {
  const { usuario, rol, medicoId } = useUsuario();
  const hoy = hoyLocal();
  const [turnosHoy, setTurnosHoy] = useState<Turno[] | null>(null);
  const secretaria = rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  // Mismos datos (y misma caché) que la campanita: no suma lecturas.
  const informes = useInformesPendientes();
  const { data: pedidos = [] } = useEstudiosParaDarTurno(secretaria);
  const { data: aConfirmar = [] } = useTurnosAConfirmar(secretaria);

  useEffect(() => {
    if (rol === 'MEDICO' && !medicoId) return;
    return suscribirTurnos({ desde: hoy, hasta: hoy, medicoId: rol === 'MEDICO' ? medicoId : null }, (t) => setTurnosHoy(t), () => setTurnosHoy([]));
  }, [hoy, rol, medicoId]);

  const contar = (e: EstadoTurno) => turnosHoy?.filter((t) => t.estado === e).length ?? 0;
  const pendientes = (turnosHoy ?? []).filter((t) => ['PENDIENTE', 'CONFIRMADO', 'EN_ESPERA'].includes(t.estado));

  const pendientesDe: Record<string, { n: number; texto: string }> = {
    turnos: { n: pedidos.length + aConfirmar.length, texto: 'turnos para dar o confirmar' },
    estudios: { n: informes.sinInforme, texto: 'estudios sin informe' },
  };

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
            <AvanceDelDia contar={contar} />
            {pendientes.length > 0 && (
              <p>Próximo: <strong>{pendientes[0].hora} hs</strong> — {pendientes[0].pacienteNombre} ({pendientes[0].motivo}{rol !== 'MEDICO' ? `, ${pendientes[0].medicoNombre}` : ''})</p>
            )}
            <Link to="/intranet/turnos?periodo=hoy">Ver la agenda de hoy →</Link>
          </>
        )}
      </section>

      <div className="accesos">
        {seccionesPara(rol).map((s) => {
          const p = pendientesDe[s.ruta];
          return (
            <Link key={s.ruta} to={`/intranet/${s.ruta}`} className="acceso" style={{ '--acento': s.acento } as CSSProperties}
              aria-label={p?.n ? `${s.titulo}: ${p.n} ${p.texto}` : undefined}>
              {p?.n ? <span className="acceso__pendiente" title={`${p.n} ${p.texto}`}>{p.n}</span> : null}
              <span className="acceso__icono"><IconoSeccion ruta={s.ruta} /></span>
              <h3>{s.titulo}</h3>
              <p>{s.corta}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Barra del avance de la jornada: un tramo por estado, con los mismos colores que los cuadros de arriba.
 * El porcentaje es atendidos sobre los turnos del día; los cancelados no cuentan.
 */
function AvanceDelDia({ contar }: { contar: (e: EstadoTurno) => number }) {
  const total = TRAMOS_DEL_DIA.reduce((s, e) => s + contar(e), 0);
  if (total === 0) return <p className="texto-suave avance-dia__vacio">Hoy no hay turnos.</p>;
  const atendidos = contar('ATENDIDO');
  const resueltos = atendidos + contar('AUSENTE');
  const porcentaje = Math.round((atendidos / total) * 1000) / 10;
  const resumen = `${atendidos} ${atendidos === 1 ? 'atendido' : 'atendidos'} de ${total} ${total === 1 ? 'turno' : 'turnos'}`;
  return (
    <div className="avance-dia">
      <div className="avance-dia__barra" role="img" aria-label={`Avance del día: ${resumen} (${porcentaje.toLocaleString('es-AR')} %). Faltan ${total - resueltos}.`}>
        {TRAMOS_DEL_DIA.map((e) => {
          const n = contar(e);
          return n > 0 ? <span key={e} style={{ flexGrow: n, background: ESTADO_TURNO_ESTILO[e].border }} title={`${ESTADO_TURNO_ESTILO[e].label}: ${n}`} /> : null;
        })}
      </div>
      <div className="avance-dia__pie">
        <span>{resumen}{total - resueltos > 0 ? ` · faltan ${total - resueltos}` : ' · jornada completa'}</span>
        <strong>{porcentaje.toLocaleString('es-AR')} %</strong>
      </div>
    </div>
  );
}
