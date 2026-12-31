import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cambiarEstadoTurno, obtenerAgenda, suscribirTurnos } from '../../api/datos';
import { useFeriados, useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { ModalTurnosAConfirmar, useInformesPendientes, useTurnosAConfirmar } from '../../components/avisos';
import { EstudiosParaDarTurno, useEstudiosParaDarTurno } from '../../components/EstudiosParaDarTurno';
import { IconoSeccion } from '../../components/IconoSeccion';
import { EstudioBadge } from '../../components/ui';
import { ESTADO_TURNO_ESTILO, ESTADOS_TURNO, type EstadoTurno } from '../../config/constants';
import { confirmar } from '../../lib/dialogos';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { Sonidos } from '../../lib/sonidos';
import type { Agenda } from '../../logic/agenda';
import { ahoraLocal, sumarDias } from '../../logic/fechas';
import {
  aparatosPrestados, lunesDe, minutosDe, ocupacionDeLaSemana, proximoTurno, turnosDeLaSemana, turnosSinCerrar,
} from '../../logic/inicio';
import { NOMBRE_APARATO, aparatoDelMotivo } from '../../logic/dominio';
import type { Turno } from '../../types';
import { AsignarTurno } from './AsignarTurno';
import { useInformesAtrasados } from './estadisticas/PanelEstudios';
import { seccionesPara } from './secciones';

/** Los accesos más usados; el resto queda en el menú lateral. */
const ACCESOS = ['turnos', 'pacientes', 'estudios', 'documentos'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** Minuto actual (hora de Argentina), actualizado cada 30 segundos. */
function useAhora() {
  const [ahora, setAhora] = useState(() => ahoraLocal());
  useEffect(() => {
    const id = setInterval(() => setAhora(ahoraLocal()), 30_000);
    return () => clearInterval(id);
  }, []);
  return ahora;
}

const horaDe = (minutos: number) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/** Inicio de la intranet: qué hay que hacer ahora. */
export function Tablero() {
  const { usuario, rol, medicoId } = useUsuario();
  const esMedico = rol === 'MEDICO';
  const secretaria = rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  const ahora = useAhora();
  const hoy = ahora.fecha || hoyLocal();
  const manana = sumarDias(hoy, 1);
  const lunes = lunesDe(hoy);
  const domingo = sumarDias(lunes, 6);
  // Una sola suscripción: desde hace una semana (aparatos prestados) hasta el domingo (o mañana, si hoy es domingo).
  const desde = sumarDias(hoy, -7);
  const hasta = domingo > manana ? domingo : manana;
  const [turnos, setTurnos] = useState<Turno[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (esMedico && !medicoId) return;
    setTurnos(null);
    return suscribirTurnos({ desde, hasta, medicoId: esMedico ? medicoId : null }, (t) => setTurnos(t), (e) => { setError(mensajeError(e)); setTurnos([]); });
  }, [desde, hasta, esMedico, medicoId]);

  const delDia = (f: string) => (turnos ?? []).filter((t) => t.fecha === f).sort((a, b) => a.hora.localeCompare(b.hora));
  const hoyTodos = delDia(hoy);
  const hoyActivos = hoyTodos.filter((t) => t.estado !== 'CANCELADO');
  const mostrarManana = turnos !== null && hoyActivos.length === 0;
  const agenda = mostrarManana ? delDia(manana).filter((t) => t.estado !== 'CANCELADO') : hoyActivos;
  const proximo = proximoTurno(hoyActivos, ahora.minutos);
  const sinCerrar = turnosSinCerrar(hoyActivos, ahora.minutos);
  const atendidos = hoyActivos.filter((t) => t.estado === 'ATENDIDO').length;
  const enEspera = hoyActivos.filter((t) => t.estado === 'EN_ESPERA').length;
  const avance = hoyActivos.length ? Math.round((atendidos / hoyActivos.length) * 100) : 0;

  async function cambiarEstado(t: Turno, estado: EstadoTurno) {
    if (estado === t.estado) return;
    if (estado === 'CANCELADO' && !await confirmar(`¿Cancelar el turno de ${t.pacienteNombre} (${fechaConDia(t.fecha)} ${t.hora} hs)? El horario queda libre y no se puede deshacer.`)) return;
    setError('');
    try {
      await cambiarEstadoTurno(t.id, estado, usuario.uid);
      if (estado === 'CANCELADO') Sonidos.cancelado(); else Sonidos.estado();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <div className="inicio">
      <section className="inicio__franja" aria-label="Resumen del día">
        <div className="inicio__saludo">
          <h2>Hola, {usuario.nombre.split(' ')[0]} 👋</h2>
          <p>{fechaConDia(hoy)}</p>
          <p className="inicio__proximo">
            {turnos === null ? 'Cargando turnos…'
              : proximo ? <>Próximo: <strong>{proximo.hora} hs</strong> · {proximo.pacienteNombre} · {proximo.motivo}{!esMedico ? ` · ${proximo.medicoNombre}` : ''}</>
              : hoyActivos.length ? 'No quedan turnos por empezar hoy.' : 'Hoy no hay turnos.'}
          </p>
        </div>
        <div className="inicio__acciones">
          <AsignarTurno />
          <Link to="/intranet/estudios" className="btn inicio__btn-claro">🔬 Cargar estudio</Link>
        </div>
        {hoyActivos.length > 0 && (
          <div className="inicio__avance">
            <div className="inicio__barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avance} aria-label={`Atendidos: ${atendidos} de ${hoyActivos.length}`}>
              <span style={{ width: `${avance}%` }} />
            </div>
            <div className="inicio__avance-texto">
              <span><strong>{atendidos}</strong> de {hoyActivos.length} atendidos · {avance} %</span>
              <span>{hoyActivos.length} {hoyActivos.length === 1 ? 'turno' : 'turnos'}{enEspera ? ` · ${enEspera} en espera` : ''}</span>
            </div>
          </div>
        )}
      </section>

      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <div className="inicio__columnas">
        <section className="inicio__tarjeta inicio__agenda" aria-labelledby="titulo-agenda">
          <div className="inicio__tarjeta-cabeza">
            <h3 id="titulo-agenda">{mostrarManana ? `Agenda de mañana · ${fechaConDia(manana)}` : 'Agenda de hoy'}</h3>
            <Link to={`/intranet/turnos?periodo=${mostrarManana ? 'manana' : 'hoy'}`}>Ver completa →</Link>
          </div>
          {mostrarManana && <p className="texto-suave inicio__nota">Hoy no hay turnos: te mostramos los de mañana.</p>}

          {!mostrarManana && sinCerrar.length > 0 && (
            <div className="inicio__cerrar" role="alert">
              {sinCerrar.slice(0, 3).map((t) => (
                <div key={t.id} className="inicio__cerrar-fila">
                  <span>⚠️ <strong>Falta cerrar este turno:</strong> {t.hora} · {t.pacienteNombre} <span className="texto-suave">({ESTADO_TURNO_ESTILO[t.estado].label})</span></span>
                  <span className="inicio__cerrar-botones">
                    <button type="button" className="btn btn-chico inicio__btn-atendido" onClick={() => void cambiarEstado(t, 'ATENDIDO')}>Atendido</button>
                    <button type="button" className="btn btn-chico inicio__btn-ausente" onClick={() => void cambiarEstado(t, 'AUSENTE')}>Ausente</button>
                  </span>
                </div>
              ))}
              {sinCerrar.length > 3 && <Link to="/intranet/turnos?periodo=hoy&estados=PENDIENTE,CONFIRMADO">y {sinCerrar.length - 3} más →</Link>}
            </div>
          )}

          {turnos === null ? <p className="texto-suave">Cargando…</p> : !agenda.length ? (
            <p className="inicio__vacio">No hay turnos hoy ni mañana. <Link to="/intranet/turnos">Ver próximos turnos →</Link></p>
          ) : (
            <ol className="agenda-hoy">
              {agenda.map((t, i) => {
                const est = ESTADO_TURNO_ESTILO[t.estado];
                const lineaAhora = !mostrarManana && minutosDe(t.hora) > ahora.minutos && (i === 0 || minutosDe(agenda[i - 1].hora) <= ahora.minutos);
                return (
                  <li key={t.id} className="agenda-hoy__item">
                    {lineaAhora && <div className="agenda-hoy__ahora" aria-label={`Ahora, ${horaDe(ahora.minutos)}`}><span>{horaDe(ahora.minutos)} ahora</span></div>}
                    <div className="agenda-hoy__fila" style={{ '--tono': est.border } as CSSProperties}>
                      <span className="agenda-hoy__hora">{t.hora}</span>
                      <span className="agenda-hoy__paciente">
                        <Link to={`/intranet/pacientes/${t.pacienteDni}/ficha`}>{t.pacienteNombre}</Link>
                        <span className="agenda-hoy__detalle"><EstudioBadge nombre={t.motivo} />{!esMedico && <span className="texto-suave">{t.medicoNombre}</span>}</span>
                      </span>
                      <select className="agenda-hoy__estado" value={t.estado} aria-label={`Estado del turno de ${t.pacienteNombre}`}
                        style={{ color: est.color, background: est.bg, borderColor: est.border }}
                        onChange={(e) => void cambiarEstado(t, e.target.value as EstadoTurno)}>
                        {ESTADOS_TURNO.map((e) => <option key={e} value={e}>{ESTADO_TURNO_ESTILO[e].label}</option>)}
                      </select>
                    </div>
                  </li>
                );
              })}
              {!mostrarManana && agenda.length > 0 && minutosDe(agenda[agenda.length - 1].hora) <= ahora.minutos && (
                <li className="agenda-hoy__item"><div className="agenda-hoy__ahora"><span>{horaDe(ahora.minutos)} ahora</span></div></li>
              )}
            </ol>
          )}
        </section>

        <ParaResolver secretaria={secretaria} medicoId={esMedico ? medicoId ?? '' : ''} />
      </div>

      <div className="inicio__tres">
        <TarjetaSemana turnos={turnos ?? []} lunes={lunes} hoy={hoy} />
        <TarjetaOcupacion turnos={turnos ?? []} lunes={lunes} medicoId={esMedico ? medicoId ?? '' : ''} />
        {secretaria && <TarjetaAparatos turnos={turnos ?? []} hoy={hoy} />}
      </div>

      <nav className="inicio__accesos" aria-label="Accesos directos">
        {seccionesPara(rol).filter((s) => ACCESOS.includes(s.ruta)).map((s) => (
          <Link key={s.ruta} to={`/intranet/${s.ruta}`} className="inicio__acceso" style={{ '--acento': s.acento } as CSSProperties}>
            <span className="inicio__acceso-icono"><IconoSeccion ruta={s.ruta} /></span>
            {s.titulo}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Lo pendiente de resolver, del más urgente al menos urgente. Usa los mismos datos (y caché) que la campanita. */
function ParaResolver({ secretaria, medicoId }: { secretaria: boolean; medicoId: string }) {
  const informes = useInformesPendientes();
  const { atrasados } = useInformesAtrasados(medicoId);
  const { data: pedidos = [] } = useEstudiosParaDarTurno(secretaria);
  const { data: aConfirmar = [] } = useTurnosAConfirmar(secretaria);
  const [verPedidos, setVerPedidos] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const sinEntregar = atrasados.filter((a) => a.motivo === 'porEntregar');
  const diasPedido = pedidos.length ? Math.max(...pedidos.map((e) => Math.max(0, Math.round((Date.parse(`${hoyLocal()}T12:00:00`) - Date.parse(`${e.fecha}T12:00:00`)) / 86_400_000)))) : 0;

  const items = [
    informes.atrasados > 0 && { id: 'atrasados', nivel: 'alta', icono: '🔥', titulo: 'Informes atrasados', n: informes.atrasados, demora: `demora máx. ${informes.horasMax} hs`, accion: <Link className="btn btn-chico" to="/intranet/estudios?estado=REALIZADO">Ver</Link> },
    secretaria && aConfirmar.length > 0 && { id: 'confirmar', nivel: 'alta', icono: '🔌', titulo: 'Holter / MAPA para confirmar', n: aConfirmar.length, demora: 'pedidos en la página', accion: <button type="button" className="btn btn-chico" onClick={() => setConfirmando(true)}>Revisar</button> },
    secretaria && pedidos.length > 0 && { id: 'pedidos', nivel: diasPedido >= 3 ? 'alta' : 'media', icono: '📋', titulo: 'Estudios para dar turno', n: pedidos.length, demora: diasPedido ? `el más viejo: ${diasPedido} ${diasPedido === 1 ? 'día' : 'días'}` : 'pedidos hoy', accion: <button type="button" className="btn btn-chico" aria-expanded={verPedidos} onClick={() => setVerPedidos(!verPedidos)}>{verPedidos ? 'Ocultar' : 'Ver'}</button> },
    sinEntregar.length > 0 && { id: 'entregar', nivel: 'media', icono: '📬', titulo: 'Informes sin entregar', n: sinEntregar.length, demora: `más de 7 días · máx. ${Math.max(...sinEntregar.map((a) => a.demora))} días`, accion: <Link className="btn btn-chico" to="/intranet/estudios?estado=INFORMADO">Ver</Link> },
    informes.enTermino > 0 && { id: 'informar', nivel: 'normal', icono: '🩺', titulo: 'Informes por hacer', n: informes.enTermino, demora: 'dentro de las 48 hs', accion: <Link className="btn btn-chico" to="/intranet/estudios?estado=REALIZADO">Ver</Link> },
  ].filter(Boolean) as { id: string; nivel: string; icono: string; titulo: string; n: number; demora: string; accion: ReactNode }[];

  return (
    <section className="inicio__tarjeta inicio__resolver" aria-labelledby="titulo-resolver">
      <div className="inicio__tarjeta-cabeza"><h3 id="titulo-resolver">Para resolver</h3></div>
      {!items.length ? <p className="inicio__al-dia">✅ Todo al día.</p> : (
        <ul className="resolver">
          {items.map((x) => (
            <li key={x.id} className={`resolver__item resolver__item--${x.nivel}`}>
              <span className="resolver__icono" aria-hidden="true">{x.icono}</span>
              <span className="resolver__texto"><strong>{x.titulo}</strong><span>{x.demora}</span></span>
              <span className="resolver__numero">{x.n}</span>
              {x.accion}
              {x.id === 'pedidos' && verPedidos && <div className="resolver__lista"><EstudiosParaDarTurno /></div>}
            </li>
          ))}
        </ul>
      )}
      {secretaria && <ModalTurnosAConfirmar abierto={confirmando} alCerrar={() => setConfirmando(false)} />}
    </section>
  );
}

function TarjetaSemana({ turnos, lunes, hoy }: { turnos: Turno[]; lunes: string; hoy: string }) {
  const dias = turnosDeLaSemana(turnos, lunes).filter((d, i) => i < 6 || d.cantidad > 0); // el domingo solo si hay turnos
  const max = Math.max(1, ...dias.map((d) => d.cantidad));
  const total = dias.reduce((s, d) => s + d.cantidad, 0);
  return (
    <section className="inicio__tarjeta" aria-labelledby="titulo-semana">
      <div className="inicio__tarjeta-cabeza"><h3 id="titulo-semana">Turnos de la semana</h3><strong className="inicio__grande">{total}</strong></div>
      <div className="semana" role="img" aria-label={dias.map((d) => `${DIAS[new Date(`${d.fecha}T12:00:00`).getDay()]} ${d.cantidad}`).join(', ')}>
        {dias.map((d) => (
          <div key={d.fecha} className={`semana__dia${d.fecha === hoy ? ' semana__dia--hoy' : ''}`}>
            <span className="semana__valor">{d.cantidad || ''}</span>
            <span className="semana__barra" style={{ height: `${Math.max(4, (d.cantidad / max) * 100)}%` }} />
            <span className="semana__nombre">{d.fecha === hoy ? 'Hoy' : DIAS[new Date(`${d.fecha}T12:00:00`).getDay()]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function TarjetaOcupacion({ turnos, lunes, medicoId }: { turnos: Turno[]; lunes: string; medicoId: string }) {
  const { data: medicos = [] } = useMedicos();
  const { data: feriados = [] } = useFeriados();
  const ids = medicos.filter((m) => !medicoId || m.id === medicoId).map((m) => m.id);
  const { data: agendas } = useQuery({
    queryKey: ['agendas-inicio', ids.join(',')],
    queryFn: async () => new Map<string, Agenda>((await Promise.all(ids.map((id) => obtenerAgenda(id)))).map((a, i) => [ids[i], a])),
    enabled: ids.length > 0,
    staleTime: 10 * 60_000,
  });
  const oc = useMemo(
    () => (agendas ? ocupacionDeLaSemana(turnos, agendas, new Set(feriados.map((f) => f.fecha)), lunes) : null),
    [agendas, turnos, feriados, lunes],
  );
  return (
    <section className="inicio__tarjeta" aria-labelledby="titulo-ocupacion">
      <div className="inicio__tarjeta-cabeza"><h3 id="titulo-ocupacion">Ocupación de la agenda</h3></div>
      {!oc ? <p className="texto-suave">Calculando…</p> : oc.porcentaje === null ? <p className="texto-suave">Sin horarios de atención cargados esta semana.</p> : (
        <>
          <strong className="inicio__grande inicio__grande--xl">{oc.porcentaje} %</strong>
          <div className="inicio__barra inicio__barra--clara" aria-hidden="true"><span style={{ width: `${Math.min(100, oc.porcentaje)}%` }} /></div>
          <p className="texto-suave inicio__nota">{oc.agendados} de {oc.ofrecidos} horarios de esta semana</p>
        </>
      )}
    </section>
  );
}

function TarjetaAparatos({ turnos, hoy }: { turnos: Turno[]; hoy: string }) {
  const prestados = aparatosPrestados(turnos, hoy);
  return (
    <section className="inicio__tarjeta" aria-labelledby="titulo-aparatos">
      <div className="inicio__tarjeta-cabeza"><h3 id="titulo-aparatos">Holter / MAPA prestados</h3><strong className="inicio__grande">{prestados.length}</strong></div>
      {!prestados.length ? <p className="texto-suave">No hay aparatos afuera.</p> : (
        <ul className="prestados">
          {prestados.slice(0, 5).map((t) => {
            const tipo = aparatoDelMotivo(t.motivo);
            const vence = t.devuelveFecha === hoy;
            return (
              <li key={t.id} className={vence ? 'prestados__item prestados__item--hoy' : 'prestados__item'}>
                <span><strong>{tipo ? NOMBRE_APARATO[tipo] : t.motivo} n.º {(t.aparato ?? 0) + 1}</strong> · {t.pacienteNombre}</span>
                <span className="texto-suave">{vence ? '⚠️ devuelve hoy' : 'devuelve'} {vence ? '' : fechaConDia(t.devuelveFecha!)} {t.devuelveHora ? `${t.devuelveHora} hs` : ''}</span>
              </li>
            );
          })}
          {prestados.length > 5 && <li className="texto-suave">y {prestados.length - 5} más</li>}
        </ul>
      )}
    </section>
  );
}
