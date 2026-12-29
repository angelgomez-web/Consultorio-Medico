import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { cambiarEstadoTurno, suscribirTurnos, turnosDelDia, vincularPacientesWeb } from '../../api/datos';
import { useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Avatar, Aviso, Cargando, EstudioBadge, Paginacion, Vacio } from '../../components/ui';
import { ESTADOS_TURNO, ESTADO_TURNO_ESTILO, TIPOS_ESTUDIO, type EstadoTurno } from '../../config/constants';
import { descargarCSV } from '../../lib/csv';
import { mensajeError } from '../../lib/errores';
import { diaSemana, fechaConDia, hoyLocal, sumarDias } from '../../lib/fechas';
import { imprimirCierreCaja, imprimirTabla } from '../../lib/imprimir';
import { normalizar } from '../../lib/texto';
import { linkConfirmacionTurno } from '../../lib/whatsapp';
import type { Turno } from '../../types';
import { AsignarTurno } from './AsignarTurno';
import { EstudiosParaDarTurno } from '../../components/EstudiosParaDarTurno';
import { SolicitudesPendientes } from '../../components/Solicitudes';
import { aparatoDelMotivo, ESTADOS_ABIERTOS } from '../../logic/dominio';
import { Sonidos } from '../../lib/sonidos';
import { AtenderTurno, BotonAtender, EtiquetaCobro } from '../../components/AtenderTurno';
import { confirmar } from '../../lib/dialogos';
import { linkEnviarVideollamada, linkSalaVideo } from '../../lib/telemedicina';

type Periodo = 'todos' | 'hoy' | 'manana' | 'semana' | 'proximos30' | 'personalizado';

const PERIODOS: { id: Periodo; texto: string }[] = [
  { id: 'todos', texto: 'Todos' },
  { id: 'hoy', texto: 'Hoy' },
  { id: 'manana', texto: 'Mañana' },
  { id: 'semana', texto: 'Esta semana' },
  { id: 'proximos30', texto: 'Próximos 30 días' },
  { id: 'personalizado', texto: 'Elegir fechas' },
];

function rangoDe(periodo: Periodo, hoy: string, desde: string, hasta: string): [string, string] {
  switch (periodo) {
    case 'hoy': return [hoy, hoy];
    case 'manana': return [sumarDias(hoy, 1), sumarDias(hoy, 1)];
    case 'semana': {
      const lunes = sumarDias(hoy, -((diaSemana(hoy) + 6) % 7));
      return [lunes, sumarDias(lunes, 6)];
    }
    case 'proximos30': return [hoy, sumarDias(hoy, 30)];
    // Todos: los últimos 2 meses y todo lo que viene (hasta un año). Para más atrás, "Elegir fechas".
    case 'todos': return [sumarDias(hoy, -60), sumarDias(hoy, 365)];
    default: return [desde || hoy, hasta || desde || hoy];
  }
}

const ESTADOS_VALIDOS = new Set<string>(ESTADOS_TURNO);

const ICONO_ESTADO: Record<EstadoTurno, string> = {
  PENDIENTE: '🕒', CONFIRMADO: '👍', EN_ESPERA: '🪑', ATENDIDO: '✅', AUSENTE: '🚷', CANCELADO: '✖️',
};

export function Turnero() {
  const { usuario, rol, medicoId: miMedicoId } = useUsuario();
  const esMedico = rol === 'MEDICO';
  const { data: medicos = [] } = useMedicos(true);
  const [params, setParams] = useSearchParams();
  const hoy = hoyLocal();

  // ---- Filtros (guardados en la URL) ----
  const periodo = PERIODOS.some((p) => p.id === params.get('periodo')) ? params.get('periodo') as Periodo : 'todos';
  const [desde, hasta] = rangoDe(periodo, hoy, params.get('desde') ?? '', params.get('hasta') ?? '');
  const busqueda = params.get('q') ?? '';
  const medicoFiltro = esMedico ? (miMedicoId ?? '') : (params.get('medico') ?? '');
  const estadosFiltro = (params.get('estados') ?? '').split(',').filter((e) => ESTADOS_VALIDOS.has(e)) as EstadoTurno[];
  const motivoFiltro = params.get('motivo') ?? '';
  const coberturaFiltro = params.get('cobertura') ?? '';
  const orden = params.get('orden') === 'desc' ? 'desc' : 'asc';
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);
  const porPagina = [10, 25, 50, 100].includes(Number(params.get('pp'))) ? Number(params.get('pp')) : 25;

  function actualizar(cambios: Record<string, string | null>, reiniciarPagina = true) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(cambios)) {
      if (v === null || v === '') p.delete(k);
      else p.set(k, v);
    }
    if (reiniciarPagina) p.delete('pagina');
    setParams(p, { replace: true });
  }

  // Búsqueda con pequeña demora para no recalcular en cada tecla
  const [textoBusqueda, setTextoBusqueda] = useState(busqueda);
  useEffect(() => {
    const id = setTimeout(() => { if (textoBusqueda !== busqueda) actualizar({ q: textoBusqueda }); }, 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textoBusqueda]);

  // ---- Datos en tiempo real del rango de fechas ----
  const [turnos, setTurnos] = useState<Turno[] | null>(null);
  const [truncado, setTruncado] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setTurnos(null);
    setError('');
    return suscribirTurnos(
      { desde, hasta, medicoId: medicoFiltro || null },
      (t, trunc) => { setTurnos(t); setTruncado(trunc); },
      (e) => setError(mensajeError(e)),
    );
  }, [desde, hasta, medicoFiltro]);

  // Turnos pedidos desde la página: crear la ficha del paciente o sumarle el profesional.
  useEffect(() => {
    if (turnos?.some((t) => t.origen === 'WEB')) void vincularPacientesWeb(turnos, rol ?? '');
  }, [turnos, rol]);

  // ---- Filtros en memoria (búsqueda, estado, estudio, cobertura) ----
  const filtradosSinEstado = useMemo(() => {
    const q = normalizar(busqueda);
    return (turnos ?? []).filter((t) =>
      (!q || t.busqueda?.includes(q) || normalizar(t.pacienteNombre).includes(q) || t.pacienteDni.includes(q) || t.pacienteTelefono.includes(q)) &&
      (!motivoFiltro || t.motivo === motivoFiltro) &&
      (!coberturaFiltro || (coberturaFiltro === 'Particular' ? t.modalidadPago === 'Particular' : t.modalidadPago !== 'Particular')),
    );
  }, [turnos, busqueda, motivoFiltro, coberturaFiltro]);

  const conteoPorEstado = useMemo(() => {
    const c = Object.fromEntries(ESTADOS_TURNO.map((e) => [e, 0])) as Record<EstadoTurno, number>;
    filtradosSinEstado.forEach((t) => { c[t.estado] = (c[t.estado] ?? 0) + 1; });
    return c;
  }, [filtradosSinEstado]);

  const filtrados = useMemo(() => {
    const lista = estadosFiltro.length ? filtradosSinEstado.filter((t) => estadosFiltro.includes(t.estado)) : filtradosSinEstado;
    return orden === 'desc' ? [...lista].reverse() : lista;
  }, [filtradosSinEstado, estadosFiltro, orden]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = filtrados.slice((paginaActual - 1) * porPagina, paginaActual * porPagina);

  const hayFiltros = !!(busqueda || estadosFiltro.length || motivoFiltro || coberturaFiltro || (!esMedico && medicoFiltro));

  function alternarEstado(e: EstadoTurno) {
    const nuevos = estadosFiltro.includes(e) ? estadosFiltro.filter((x) => x !== e) : [...estadosFiltro, e];
    actualizar({ estados: nuevos.join(',') });
  }

  const [atendiendo, setAtendiendo] = useState<Turno | null>(null);
  const [modificando, setModificando] = useState(false);

  async function cierreDeCaja() {
    try {
      const lista = await turnosDelDia(hoy, esMedico ? miMedicoId : null);
      imprimirCierreCaja(hoy, lista, usuario.nombre);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function cambiarEstado(t: Turno, estado: EstadoTurno) {
    if (estado === 'CANCELADO' && !await confirmar(`¿Cancelar el turno de ${t.pacienteNombre} (${fechaConDia(t.fecha)} ${t.hora} hs)? El horario queda libre y no se puede deshacer.`)) return;
    try {
      await cambiarEstadoTurno(t.id, estado, usuario.uid);
      if (estado === 'CANCELADO') Sonidos.cancelado(); else Sonidos.estado();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  function filasExportables(): (string | number)[][] {
    return filtrados.map((t) => [
      t.fecha, t.hora, t.pacienteNombre, t.pacienteDni, t.pacienteTelefono, t.medicoNombre, t.motivo,
      t.modalidadPago === 'Particular' ? 'Particular' : t.obraSocialNombre, ESTADO_TURNO_ESTILO[t.estado].label, t.creadoPorNombre,
    ]);
  }
  const ENCABEZADOS = ['Fecha', 'Hora', 'Paciente', 'DNI', 'Teléfono', 'Profesional', 'Estudio', 'Cobertura', 'Estado', 'Cargado por'];

  return (
    <div className="pagina pagina--con-lateral">
      <div className="pagina__cabecera">
        <div>
          <h2>📅 Turnero</h2>
          <p className="texto-suave">{esMedico ? 'Tus turnos.' : 'Turnos de toda la clínica.'} Se actualiza solo cuando alguien reserva o cambia un turno.</p>
        </div>
      </div>

      {!esMedico && <SolicitudesPendientes />}
      {!esMedico && <EstudiosParaDarTurno />}

      {/* ----- Barra de filtros ----- */}
      <section className="card filtros" aria-label="Filtros">
        <div className="filtros__fila">
          <label className="filtros__busqueda">
            <span className="sr-only">Buscar</span>
            <input
              type="search"
              value={textoBusqueda}
              onChange={(e) => setTextoBusqueda(e.target.value)}
              placeholder="🔎 Buscar por paciente, DNI o teléfono..."
            />
          </label>
          {!esMedico && (
            <select value={medicoFiltro} onChange={(e) => actualizar({ medico: e.target.value })} aria-label="Profesional">
              <option value="">Todos los profesionales</option>
              {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          )}
          <select value={motivoFiltro} onChange={(e) => actualizar({ motivo: e.target.value })} aria-label="Estudio">
            <option value="">Todos los estudios</option>
            {TIPOS_ESTUDIO.map((t) => <option key={t.nombre} value={t.nombre}>{t.nombre}</option>)}
          </select>
          <select value={coberturaFiltro} onChange={(e) => actualizar({ cobertura: e.target.value })} aria-label="Cobertura">
            <option value="">Toda cobertura</option>
            <option value="Obra Social">Obra social / prepaga</option>
            <option value="Particular">Particular</option>
          </select>
        </div>

        <div className="filtros__fila">
          <div className="chips" role="group" aria-label="Período">
            {PERIODOS.map((p) => (
              <button key={p.id} type="button" className={`chip${periodo === p.id ? ' chip--activo' : ''}`} aria-pressed={periodo === p.id}
                onClick={() => actualizar(p.id === 'personalizado' ? { periodo: p.id, desde, hasta } : { periodo: p.id, desde: null, hasta: null })}>
                {p.texto}
              </button>
            ))}
          </div>
          {periodo === 'personalizado' && (
            <div className="fila-botones">
              <input type="date" value={desde} onChange={(e) => actualizar({ desde: e.target.value })} aria-label="Desde" />
              <span>a</span>
              <input type="date" value={hasta} min={desde} max={sumarDias(desde, 366)} onChange={(e) => actualizar({ hasta: e.target.value })} aria-label="Hasta" />
            </div>
          )}
          {/* Acciones principales, a mano debajo del buscador */}
          <div className="fila-botones filtros__acciones">
            <button type="button" className="btn btn-outline" onClick={() => void cierreDeCaja()} title="Imprimir lo cobrado hoy, por medio de pago">🧾 Cierre de caja</button>
            <AsignarTurno />
          </div>
        </div>

        <div className="filtros__fila">
          <div className="cuadros-estado" role="group" aria-label="Filtrar por estado">
            {ESTADOS_TURNO.map((e) => {
              const est = ESTADO_TURNO_ESTILO[e];
              const activo = estadosFiltro.includes(e);
              const apagado = estadosFiltro.length > 0 && !activo;
              return (
                <button key={e} type="button" aria-pressed={activo}
                  className={`cuadro-estado${activo ? ' cuadro-estado--activo' : ''}${apagado ? ' cuadro-estado--apagado' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${est.border}, ${est.color})` }}
                  onClick={() => alternarEstado(e)} title={activo ? 'Quitar filtro' : `Ver solo: ${est.label}`}>
                  <span className="cuadro-estado__icono" aria-hidden="true">{ICONO_ESTADO[e]}</span>
                  <span className="cuadro-estado__num">{conteoPorEstado[e]}</span>
                  <span className="cuadro-estado__nombre">{est.label}</span>
                </button>
              );
            })}
          </div>
          {hayFiltros && (
            <button type="button" className="link-boton" onClick={() => { setTextoBusqueda(''); actualizar({ q: null, medico: null, estados: null, motivo: null, cobertura: null }); }}>
              ✕ Limpiar filtros
            </button>
          )}
        </div>
      </section>

      <Aviso tipo="error">{error}</Aviso>
      {truncado && <Aviso tipo="alerta">Hay más de 2000 turnos en este período: achicá el rango de fechas para ver todos.</Aviso>}

      {/* ----- Resultados ----- */}
      <section className="card tabla-contenedor">
        <div className="tabla-barra">
          <strong>{turnos ? `${filtrados.length} turnos` : 'Cargando...'}</strong>
          <span className="texto-suave">{fechaConDia(desde)}{hasta !== desde ? ` → ${fechaConDia(hasta)}` : ''}</span>
          <div className="fila-botones">
            <button type="button" className="btn btn-outline" onClick={() => actualizar({ orden: orden === 'asc' ? 'desc' : null }, false)}>
              Orden: {orden === 'asc' ? 'más próximos primero ↑' : 'más lejanos primero ↓'}
            </button>
            <button type="button" className="btn btn-outline" disabled={!filtrados.length} onClick={() => descargarCSV(`Turnos_${desde}_a_${hasta}.csv`, ENCABEZADOS, filasExportables())}>📥 Excel (CSV)</button>
            <button type="button" className="btn btn-outline" disabled={!filtrados.length} onClick={() => imprimirTabla(`Turnos del ${fechaConDia(desde)} al ${fechaConDia(hasta)}`, ENCABEZADOS, filasExportables())}>🖨️ Imprimir</button>
          </div>
        </div>

        {!turnos ? <Cargando /> : filtrados.length === 0 ? (
          <Vacio>{hayFiltros ? 'Ningún turno coincide con los filtros.' : 'No hay turnos en este período.'}</Vacio>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Fecha / hora</th>
                  <th scope="col">Paciente</th>
                  {!esMedico && <th scope="col">Profesional</th>}
                  <th scope="col">Estudio</th>
                  <th scope="col">Cobertura</th>
                  <th scope="col">Aviso</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((t) => {
                  const est = ESTADO_TURNO_ESTILO[t.estado];
                  const wa = linkConfirmacionTurno(t);
                  const esHoy = t.fecha === hoy;
                  return (
                    <tr key={t.id} className={t.estado === 'CANCELADO' ? 'fila-cancelada' : undefined}>
                      <td>
                        <strong>{fechaConDia(t.fecha)}</strong>{esHoy && <span className="etiqueta-hoy">HOY</span>}<br />
                        <span className="hora-turno">{t.hora} hs</span>
                      </td>
                      <td>
                        <Link to={`/intranet/pacientes/${t.pacienteDni}`} className="link-paciente">{t.pacienteNombre}</Link><br />
                        <span className="texto-suave">DNI {t.pacienteDni}</span>
                        {t.origen === 'WEB' && <span className="etiqueta-web" title="Lo pidió el paciente desde la página">🌐 Web</span>}
                      </td>
                      {!esMedico && (
                        <td>
                          <span className="celda-persona">
                            <Avatar nombre={t.medicoNombre} foto={medicos.find((m) => m.id === t.medicoId)?.foto} tam={30} />
                            <span>{t.medicoNombre}<br /><span className="texto-suave">{t.especialidad}</span></span>
                          </span>
                        </td>
                      )}
                      <td>
                        <EstudioBadge nombre={t.motivo} />
                        {t.online && <span className="etiqueta-online" title="Consulta online por videollamada">💻 Online</span>}
                        {t.origen === 'WEB' && t.estado === 'PENDIENTE' && aparatoDelMotivo(t.motivo) && <span className="etiqueta-confirmar" title="Pedido en la página: escribile al paciente y confirmalo">⏳ A confirmar</span>}
                        {t.devuelveFecha && t.estado !== 'CANCELADO' && <span className="etiqueta-devuelve" title="Cuándo devuelve el aparato">🔌 Devuelve {fechaConDia(t.devuelveFecha).split(' ')[0].slice(0, 3)} {t.devuelveFecha.slice(8, 10)}/{t.devuelveFecha.slice(5, 7)} {t.devuelveHora}</span>}
                        {t.online && t.salaVideo && t.estado !== 'CANCELADO' && (
                          <span className="acciones-online">
                            {t.cobrado && linkEnviarVideollamada(t) && (
                              <a href={linkEnviarVideollamada(t)} target="_blank" rel="noopener noreferrer" title="Mandarle al paciente el link de la videollamada">📲 Mandar link</a>
                            )}
                            <a href={linkSalaVideo(t.salaVideo)} target="_blank" rel="noopener noreferrer" title="Abrir la videollamada (Jitsi)">🎥 Videollamada</a>
                          </span>
                        )}
                      </td>
                      <td>{t.modalidadPago === 'Particular' ? 'Particular' : t.obraSocialNombre}</td>
                      <td>
                        {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="boton-wa">📲 WhatsApp</a> : <span className="texto-suave">Sin teléfono</span>}
                      </td>
                      <td>
                        <select
                          className="select-estado"
                          value={t.estado}
                          disabled={t.estado === 'CANCELADO'}
                          onChange={(e) => void cambiarEstado(t, e.target.value as EstadoTurno)}
                          style={{ background: est.bg, color: est.color, borderColor: est.border }}
                          aria-label={`Estado del turno de ${t.pacienteNombre}`}
                        >
                          {ESTADOS_TURNO.map((e) => <option key={e} value={e}>{ESTADO_TURNO_ESTILO[e].label}</option>)}
                        </select>
                        <BotonAtender turno={t} esHoy={esHoy} alAbrir={() => { setModificando(false); setAtendiendo(t); }} />
                        {ESTADOS_ABIERTOS.includes(t.estado) && (
                          <button type="button" className="btn-icono-borrar btn-icono-editar" onClick={() => { setModificando(true); setAtendiendo(t); }}
                            title="Modificar día, horario o cobertura" aria-label={`Modificar el turno de ${t.pacienteNombre}`}>✏️</button>
                        )}
                        <EtiquetaCobro turno={t} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Paginacion
          pagina={paginaActual}
          totalPaginas={totalPaginas}
          totalItems={filtrados.length}
          porPagina={porPagina}
          alCambiar={(p) => actualizar({ pagina: String(p) }, false)}
          alCambiarPorPagina={(n) => actualizar({ pp: String(n) })}
        />
      </section>
      <AtenderTurno turno={atendiendo} modificar={modificando} alCerrar={() => setAtendiendo(null)} />
    </div>
  );
}
