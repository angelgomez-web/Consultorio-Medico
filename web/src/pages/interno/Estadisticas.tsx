import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Anillo, BarrasPorEstado, BarrasSimples, C, Indicador, Leyenda, LineaTurnos, MESES, MESES_LARGOS, Numero, pesosCorto, ResaltarPendientes, TarjetaGrafico, TooltipEstados, variacion, type FilaEstudio } from './estadisticas/graficos';
import { PanelEstudios, useInformesAtrasados } from './estadisticas/PanelEstudios';
import { PanelObras } from './estadisticas/PanelObras';
import { PanelProfesionales } from './estadisticas/PanelProfesionales';
import { suscribirTurnos } from '../../api/datos';
import { Funciones, type Desglose, type Geografia, type ResultadoEstadisticas } from '../../api/funciones';
import { useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, Modal } from '../../components/ui';
import { TIPOS_ESTUDIO } from '../../config/constants';
import { CIUDAD_CAPITAL, PROVINCIA_LOCAL } from '../../config/ubicacion';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, fechaCorta, hoyLocal, primerDiaDelMes, sumarDias, ultimoDiaDelMes } from '../../lib/fechas';
import { pesos } from '../../lib/texto';
import { imprimirCierreCaja } from '../../lib/imprimir';
import { desglosarPor, nombreCobertura } from '../../logic/estadisticas';
import type { Turno } from '../../types';

type Vista = 'resumen' | 'hoy' | 'turnos' | 'estudios' | 'profesionales' | 'caja' | 'obras' | 'pacientes' | 'agenda';
const VISTAS: { id: Vista; texto: string }[] = [
  { id: 'resumen', texto: '🏠 Resumen' },
  { id: 'hoy', texto: '📅 Hoy' },
  { id: 'turnos', texto: '🩺 Turnos' },
  { id: 'estudios', texto: '🔬 Estudios' },
  { id: 'profesionales', texto: '👩‍⚕️ Profesionales' },
  { id: 'caja', texto: '💵 Caja' },
  { id: 'obras', texto: '🏥 Obras sociales' },
  { id: 'pacientes', texto: '👥 Pacientes' },
  { id: 'agenda', texto: '🗓️ Agenda' },
];

type Periodo = 'hoy' | 'ultimos7' | 'ultimos30' | 'mes' | 'mesAnterior' | 'ultimos90' | 'anio' | 'personalizado';

function rango(p: Periodo, hoy: string, desde: string, hasta: string): [string, string] {
  if (p === 'hoy') return [hoy, hoy];
  if (p === 'mes') return [primerDiaDelMes(hoy), ultimoDiaDelMes(hoy)];
  if (p === 'mesAnterior') {
    const fin = sumarDias(primerDiaDelMes(hoy), -1);
    return [primerDiaDelMes(fin), fin];
  }
  if (p === 'ultimos7') return [sumarDias(hoy, -6), hoy];
  if (p === 'ultimos30') return [sumarDias(hoy, -29), hoy];
  if (p === 'ultimos90') return [sumarDias(hoy, -89), hoy];
  if (p === 'anio') return [`${hoy.slice(0, 4)}-01-01`, `${hoy.slice(0, 4)}-12-31`];
  return [desde, hasta];
}

const PERIODOS: { id: Periodo; texto: string }[] = [
  { id: 'hoy', texto: 'Hoy' },
  { id: 'ultimos7', texto: 'Últimos 7 días' },
  { id: 'ultimos30', texto: 'Últimos 30 días' },
  { id: 'mes', texto: 'Este mes' },
  { id: 'mesAnterior', texto: 'Mes anterior' },
  { id: 'ultimos90', texto: 'Últimos 3 meses' },
  { id: 'anio', texto: 'Este año' },
  { id: 'personalizado', texto: 'Elegir fechas' },
];

export function Estadisticas() {
  const { rol, medicoId: miMedicoId } = useUsuario();
  const esMedico = rol === 'MEDICO';
  const { data: medicos = [] } = useMedicos();
  const [medicoElegido, setMedicoElegido] = useState('');
  const medicoId = esMedico ? (miMedicoId ?? '') : medicoElegido;
  const nombreMedico = medicos.find((m) => m.id === medicoId)?.nombre;
  const [vista, setVista] = useState<Vista>('resumen');
  const irA = (v: Vista) => { setVista(v); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const hoy = hoyLocal();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [personal, setPersonal] = useState({ desde: sumarDias(hoy, -29), hasta: hoy });
  const [desde, hasta] = rango(periodo, hoy, personal.desde, personal.hasta);
  const valido = desde <= hasta;
  const { data, isFetching, error } = useQuery({
    queryKey: ['estadisticas', desde, hasta, medicoId],
    queryFn: () => Funciones.estadisticas({ desde, hasta, medicoId: medicoId || undefined }),
    enabled: valido && !(esMedico && !miMedicoId),
    staleTime: 60_000,
  });

  return (
    <div className="pagina estadisticas">
      <div className="pagina__cabecera">
        <div>
          <h2>📊 Estadísticas</h2>
          <p className="texto-suave">Cómo está funcionando {esMedico ? 'tu consultorio' : nombreMedico ? `la agenda de ${nombreMedico}` : 'el centro'}. Tocá una tarjeta para ver el detalle.</p>
        </div>
      </div>

      {esMedico && !miMedicoId ? (
        <Aviso tipo="alerta">Tu usuario no está vinculado a un profesional. Pedile al administrador que lo vincule desde <em>Equipo</em>.</Aviso>
      ) : (
        <>
          <nav className="vistas" role="tablist" aria-label="Vistas de estadísticas">
            {VISTAS.map((v) => (
              <button key={v.id} type="button" role="tab" aria-selected={vista === v.id}
                className={`vistas__tab${vista === v.id ? ' vistas__tab--activa' : ''}`} onClick={() => irA(v.id)}>
                {v.texto}
              </button>
            ))}
          </nav>

          {vista !== 'hoy' && (
            <div className="card filtros filtros--general">
              <div className="filtros__fila">
                <div className="chips" role="group" aria-label="Período">
                  {PERIODOS.map((p) => (
                    <button key={p.id} type="button" className={`chip${periodo === p.id ? ' chip--activo' : ''}`} aria-pressed={periodo === p.id} onClick={() => setPeriodo(p.id)}>
                      {p.texto}
                    </button>
                  ))}
                </div>
                {!esMedico && (
                  <label className="campo filtros__medico">
                    <span className="campo__etiqueta">Profesional</span>
                    <select value={medicoElegido} onChange={(e) => setMedicoElegido(e.target.value)}>
                      <option value="">Todo el centro</option>
                      {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {periodo === 'personalizado' && (
                <div className="fila-botones">
                  <input type="date" value={personal.desde} onChange={(e) => setPersonal({ ...personal, desde: e.target.value })} aria-label="Desde" />
                  <span>a</span>
                  <input type="date" value={personal.hasta} min={personal.desde} max={sumarDias(personal.desde, 366)} onChange={(e) => setPersonal({ ...personal, hasta: e.target.value })} aria-label="Hasta" />
                </div>
              )}
              <p className="texto-suave filtros__texto">
                {valido ? <>Del <strong>{fechaConDia(desde)}</strong> al <strong>{fechaConDia(hasta)}</strong>{data && <> · se compara con {fechaConDia(data.anterior.desde)} al {fechaConDia(data.anterior.hasta)}</>}</> : 'La fecha "desde" tiene que ser anterior a "hasta".'}
              </p>
            </div>
          )}

          {vista === 'hoy' ? (
            <>
              {!esMedico && (
                <label className="campo filtros__medico">
                  <span className="campo__etiqueta">Profesional</span>
                  <select value={medicoElegido} onChange={(e) => setMedicoElegido(e.target.value)}>
                    <option value="">Todo el centro</option>
                    {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                  </select>
                </label>
              )}
              <PanelDelDia medicoId={medicoId} quien={esMedico ? 'tu agenda' : nombreMedico ?? 'todo el centro'} />
            </>
          ) : error ? <Aviso tipo="error">{mensajeError(error)}</Aviso>
            : !data ? (valido ? <Cargando texto="Calculando estadísticas..." /> : null)
            : vista === 'resumen' ? <Resumen datos={data} medicoId={medicoId} irA={irA} actualizando={isFetching} />
            : vista === 'estudios' ? <PanelEstudios desde={desde} hasta={hasta} medicoId={medicoId} datos={data} />
            : <Panel datos={data} actualizando={isFetching} vista={vista} />}
        </>
      )}
    </div>
  );
}

// ======================= Resumen =======================

const enlaceTurnos = (desde: string, hasta: string, medicoId: string, extra = '') =>
  `/intranet/turnos?periodo=personalizado&desde=${desde}&hasta=${hasta}${medicoId ? `&medico=${medicoId}` : ''}${extra}`;

/** La portada: alertas, el rendimiento del período comparado con el anterior y los gráficos principales. */
function Resumen({ datos, medicoId, irA, actualizando }: { datos: ResultadoEstadisticas; medicoId: string; irA: (v: Vista) => void; actualizando: boolean }) {
  const navigate = useNavigate();
  const [verNuevos, setVerNuevos] = useState(false);
  const { atrasados } = useInformesAtrasados(medicoId);
  const r = datos.resumen;
  const a = datos.anterior;
  const porMes = datos.granularidad === 'mes';
  const evolucion = datos.evolucion.map((e) => ({
    ...e,
    etiqueta: porMes ? MESES[Number(e.periodo.slice(5, 7)) - 1] : fechaCorta(e.periodo),
    etiquetaLarga: porMes ? `${MESES_LARGOS[Number(e.periodo.slice(5, 7)) - 1]} ${e.periodo.slice(0, 4)}` : fechaConDia(e.periodo),
  }));
  const pendientes = datos.evolucion.reduce((s, e) => s + e.pendientes, 0);
  const sinInforme = atrasados.filter((x) => x.motivo === 'sinInforme').length;
  const sinEntregar = atrasados.length - sinInforme;
  const osPendientes = datos.porCobertura.filter((c) => c.pendientes > 0);
  const pct = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('es-AR')} %`);

  const alertas: { texto: string; ir: () => void }[] = [];
  if (r.sinCerrar > 0) alertas.push({ texto: `${r.sinCerrar} ${r.sinCerrar === 1 ? 'turno de un día pasado sigue' : 'turnos de días pasados siguen'} sin cerrar (nadie marcó si vino el paciente)`, ir: () => navigate(`/intranet/turnos?periodo=pasados30&estados=PENDIENTE,CONFIRMADO,EN_ESPERA${medicoId ? `&medico=${medicoId}` : ''}`) });
  if (sinInforme > 0) alertas.push({ texto: `${sinInforme} ${sinInforme === 1 ? 'estudio realizado' : 'estudios realizados'} hace más de 48 hs sin informe`, ir: () => navigate('/intranet/estudios?estado=REALIZADO') });
  if (sinEntregar > 0) alertas.push({ texto: `${sinEntregar} ${sinEntregar === 1 ? 'informe' : 'informes'} hace más de 7 días sin entregar`, ir: () => navigate('/intranet/estudios?estado=INFORMADO') });
  if (r.aCobrar > 0) alertas.push({ texto: `${pesos(r.aCobrar)} sin cobrar a ${r.sinCobrar} ${r.sinCobrar === 1 ? 'particular atendido' : 'particulares atendidos'}`, ir: () => irA('caja') });

  return (
    <div className={actualizando ? 'resumen actualizando' : 'resumen'}>
      {alertas.length > 0 ? (
        <div className="alertas-estadisticas" role="alert">
          <strong>⚠️ Requiere atención</strong>
          <ul>{alertas.map((x) => <li key={x.texto}><button type="button" className="enlace" onClick={x.ir}>{x.texto} →</button></li>)}</ul>
        </div>
      ) : <p className="sin-alertas">✅ Nada urgente: no hay turnos sin cerrar, informes atrasados ni cobros pendientes.</p>}

      <h3 className="estadisticas__seccion">Rendimiento del centro médico</h3>
      <div className="indicadores">
        <Indicador titulo="Turnos" valor={r.agendados} icono="📅" color="#0f172a" tendencia={variacion(r.agendados, a.agendados, 'cantidad')}
          nota={`${r.atendidos} atendidos · ${pendientes} pendientes`}
          ayuda="Turnos reservados en el período, sin contar los cancelados." alTocar={() => navigate(enlaceTurnos(datos.desde, datos.hasta, medicoId))} />
        <Indicador titulo="Asistencia" valor={pct(r.tasaAsistencia)} icono="✅" color={C.atendidos} tendencia={variacion(r.tasaAsistencia, a.tasaAsistencia, 'porcentaje')}
          nota={`${r.atendidos} de ${r.atendidos + r.ausentes} vinieron`}
          ayuda="De los turnos ya cerrados (atendidos + ausentes), qué porcentaje vino." alTocar={() => irA('turnos')} />
        <Indicador titulo="Ausentismo" valor={pct(r.tasaAusentismo)} icono="🚫" color={C.ausentes} tendencia={variacion(r.tasaAusentismo, a.tasaAusentismo, 'porcentaje', true)}
          nota={`${r.ausentes} no vinieron ni avisaron`}
          ayuda="De los turnos ya cerrados, qué porcentaje no vino ni avisó. Los cancelados con aviso no cuentan." alTocar={() => navigate(enlaceTurnos(datos.desde, datos.hasta, medicoId, '&estados=AUSENTE'))} />
        <Indicador titulo="Ocupación de la agenda" valor={pct(datos.ocupacionTotal.porcentaje)} icono="🗓️" color="#0e7490"
          tendencia={variacion(datos.ocupacionTotal.porcentaje, datos.ocupacionTotal.anterior, 'porcentaje')}
          nota={`${datos.ocupacionTotal.agendados} de ${datos.ocupacionTotal.ofrecidos} horarios`}
          ayuda="Turnos reservados sobre los horarios que ofrecen las agendas (según el horario de atención actual)." alTocar={() => irA('agenda')} />
        <Indicador titulo="Pacientes nuevos" valor={datos.pacientes.nuevos} icono="🆕" color="#0f766e" comparable={false}
          nota="primera vez en el centro"
          ayuda="Pacientes con turno en el período cuya ficha se creó en el período." alTocar={() => setVerNuevos(true)} />
        <Indicador titulo="Pacientes recurrentes" valor={datos.pacientes.vuelven} icono="🔁" color="#1d4ed8" comparable={false}
          nota="ya estaban registrados"
          ayuda="Pacientes con turno en el período que ya tenían ficha de antes." alTocar={() => irA('pacientes')} />
        <Indicador titulo="Espera para un turno" valor={datos.demora.promedio === null ? '—' : `${datos.demora.promedio.toLocaleString('es-AR')} días`} icono="⏱️" color="#b45309"
          tendencia={variacion(datos.demora.promedio, datos.demora.anterior, 'dias', true)}
          ayuda="Días en promedio entre que el paciente pide el turno y la fecha del turno." alTocar={() => irA('turnos')} />
        <Indicador titulo="Obras sociales por atender" valor={osPendientes.reduce((s, c) => s + c.pendientes, 0)} icono="🏥" color={C.pendientes} comparable={false}
          nota={osPendientes.length ? osPendientes.slice(0, 3).map((c) => `${c.nombre} (${c.pendientes})`).join(' · ') : 'Ninguna pendiente'}
          ayuda="Turnos pendientes del período, agrupados por cobertura." alTocar={() => irA('obras')} />
      </div>

      <div className="graficos graficos--resumen">
        <TarjetaGrafico
          ancho
          pregunta="Turnos en el tiempo"
          muestra={`Cada punto es un ${porMes ? 'mes' : 'día'}: cuántos turnos se atendieron, cuántos siguen pendientes y cuántos pacientes no vinieron.`}
          sirve="Ver si la demanda crece o baja y en qué momentos se concentran las ausencias."
          tabla={{ columnas: [porMes ? 'Mes' : 'Día', 'Atendidos', 'Pendientes', 'Ausentes'], filas: r.agendados === 0 ? [] : evolucion.map((e) => [e.etiquetaLarga, e.atendidos, e.pendientes, e.ausentes]) }}
        >
          <LineaTurnos datos={evolucion} />
        </TarjetaGrafico>
        <TarjetaGrafico
          pregunta="¿Cómo terminaron los turnos?"
          muestra="Todos los turnos del período, incluidos los cancelados, según cómo terminaron."
          sirve="Ver qué parte de la agenda se aprovecha y cuánto se pierde por ausencias o cancelaciones."
        >
          <Anillo etiquetaTotal="turnos" partes={[
            { nombre: 'Atendidos', valor: r.atendidos, color: C.atendidos },
            { nombre: 'Pendientes', valor: pendientes, color: C.pendientes },
            { nombre: 'Ausentes', valor: r.ausentes, color: C.ausentes },
            { nombre: 'Cancelados', valor: r.cancelados, color: C.cancelados },
          ]} />
        </TarjetaGrafico>
        <TarjetaGrafico
          pregunta="Ingresos del período"
          muestra="Lo cobrado al atender (particulares y copagos), según los cobros registrados. No incluye lo que se factura a obras sociales."
          sirve="Tener a mano la caja del período. El detalle por día, medio de pago y estudio está en Caja."
          pie={<button type="button" className="enlace" onClick={() => irA('caja')}>Ver la caja completa →</button>}
        >
          <div className="ingresos-resumen">
            <div><span>Cobrado</span><strong style={{ color: '#15803d' }}>{pesos(r.cobradoParticular)}</strong>{(() => { const t = variacion(r.cobradoParticular, a.cobradoParticular, 'cantidad'); return t && <small className={t.bueno ? 'indicador__tendencia--bien' : t.bueno === false ? 'indicador__tendencia--mal' : ''}>{t.texto}</small>; })()}</div>
            <div><span>Falta cobrar</span><strong style={{ color: r.aCobrar ? '#b91c1c' : undefined }}>{pesos(r.aCobrar)}</strong><small>{r.sinCobrar ? `${r.sinCobrar} ${r.sinCobrar === 1 ? 'particular' : 'particulares'}` : 'Todo cobrado'}</small></div>
            <div><span>Cobros</span><strong>{r.cobros}</strong></div>
          </div>
        </TarjetaGrafico>
      </div>

      <Modal titulo={`🆕 Pacientes nuevos (${datos.pacientes.nuevos})`} abierto={verNuevos} alCerrar={() => setVerNuevos(false)} ancho={560}>
        {!datos.pacientes.listaNuevos.length ? <p>No hay pacientes nuevos en este período.</p> : (
          <ul className="lista-simple">
            {datos.pacientes.listaNuevos.map((p) => (
              <li key={p.dni}><Link to={`/intranet/pacientes/${p.dni}`}>{p.nombre || `DNI ${p.dni}`}</Link> <span className="texto-suave">· alta {fechaCorta(p.alta)}</span></li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}

// ======================= El día =======================


function desglosar(turnos: Turno[]): { total: Desglose & { enEspera: number }; porEstudio: FilaEstudio[] } {
  const total = { agendados: 0, atendidos: 0, ausentes: 0, pendientes: 0, cancelados: 0, enEspera: 0 };
  const mapa = new Map<string, FilaEstudio>();
  for (const e of TIPOS_ESTUDIO) mapa.set(e.nombre, { nombre: e.nombre, agendados: 0, atendidos: 0, ausentes: 0, pendientes: 0, cancelados: 0 });
  for (const t of turnos) {
    const nombre = t.motivo || 'Consulta';
    if (!mapa.has(nombre)) mapa.set(nombre, { nombre, agendados: 0, atendidos: 0, ausentes: 0, pendientes: 0, cancelados: 0 });
    for (const d of [total, mapa.get(nombre)!]) {
      if (t.estado === 'CANCELADO') { d.cancelados++; continue; }
      d.agendados++;
      if (t.estado === 'ATENDIDO') d.atendidos++;
      else if (t.estado === 'AUSENTE') d.ausentes++;
      else d.pendientes++;
    }
    if (t.estado === 'EN_ESPERA') total.enEspera++;
  }
  const porEstudio = [...mapa.values()].sort((a, b) => b.agendados - a.agendados || b.cancelados - a.cancelados);
  return { total, porEstudio };
}

function PanelDelDia({ medicoId, quien }: { medicoId: string; quien: string }) {
  const hoy = hoyLocal();
  const { usuario } = useUsuario();
  const [dia, setDia] = useState(hoy);
  const [turnos, setTurnos] = useState<Turno[] | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setTurnos(null);
    setError(null);
    return suscribirTurnos({ desde: dia, hasta: dia, medicoId: medicoId || null }, (t) => setTurnos(t), setError);
  }, [dia, medicoId]);

  const datos = useMemo(() => (turnos ? desglosar(turnos) : null), [turnos]);
  const esHoy = dia === hoy;
  const cuando = esHoy ? 'hoy' : dia === sumarDias(hoy, 1) ? 'mañana' : `el ${fechaConDia(dia)}`;
  const enlaceTurnero = `/intranet/turnos?periodo=personalizado&desde=${dia}&hasta=${dia}${medicoId ? `&medico=${medicoId}` : ''}`;

  return (
    <section className="card dia" aria-labelledby="titulo-dia">
      <div className="dia__cabecera">
        <div>
          <h3 id="titulo-dia">📅 {esHoy ? 'Hoy' : 'Día'}, {fechaConDia(dia)}</h3>
          <p className="texto-suave">Datos de {quien}, en tiempo real: se actualizan solos cuando recepción cambia un turno.</p>
        </div>
        <div className="chips" role="group" aria-label="Día">
          <button type="button" className={`chip${dia === hoy ? ' chip--activo' : ''}`} aria-pressed={dia === hoy} onClick={() => setDia(hoy)}>Hoy</button>
          <button type="button" className={`chip${dia === sumarDias(hoy, 1) ? ' chip--activo' : ''}`} aria-pressed={dia === sumarDias(hoy, 1)} onClick={() => setDia(sumarDias(hoy, 1))}>Mañana</button>
          <input type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} aria-label="Elegir otro día" />
        </div>
      </div>

      {error && <Aviso tipo="error">{mensajeError(error)}</Aviso>}
      {!datos ? <Cargando texto="Cargando el día..." /> : (
        <>
          <div className="numeros">
            <Numero titulo={`Turnos ${cuando}`} valor={datos.total.agendados}
              nota={datos.total.cancelados ? `+ ${datos.total.cancelados} ${datos.total.cancelados === 1 ? 'cancelado' : 'cancelados'}` : undefined} />
            <Numero titulo="Atendidos" valor={datos.total.atendidos} color={C.atendidos} />
            <Numero titulo="Por atender" valor={datos.total.pendientes} color={C.pendientes}
              nota={datos.total.enEspera ? `${datos.total.enEspera} en sala de espera` : undefined} />
            <Numero titulo={`Recaudado ${cuando}`} valor={pesos(recaudadoDelDia(turnos ?? []))} color="#16a34a" />
          </div>

          {turnos && <CajaDelDia turnos={turnos} />}
          {turnos && (
            <div className="fila-botones" style={{ marginBottom: '0.75rem' }}>
              <button type="button" className="btn btn-outline" onClick={() => imprimirCierreCaja(dia, turnos, usuario.nombre)}>🧾 Imprimir cierre de caja del día</button>
            </div>
          )}
          {turnos && datos.total.agendados > 0 && <ResaltarPendientes filas={coberturasDelDia(turnos)} cuando={cuando} />}

          <div className="graficos-dia">
          <TarjetaGrafico
            plano
            pregunta={`¿Cuántos turnos de cada estudio hay ${cuando}?`}
            muestra="Una barra por estudio. El número al final es la cantidad de turnos de ese estudio; los colores dicen cuántos ya se atendieron, cuántos faltan y cuántos pacientes no vinieron."
            sirve="Preparar el día: tener listos los equipos (ergómetro, Holter, ecógrafo), el personal técnico y calcular cuántos informes van a quedar para hacer."
            tabla={{
              columnas: ['Estudio', 'Turnos', 'Atendidos', 'Por atender', 'Ausentes', 'Cancelados'],
              filas: datos.porEstudio.filter((e) => e.agendados + e.cancelados > 0).map((e) => [e.nombre, e.agendados, e.atendidos, e.pendientes, e.ausentes, e.cancelados]),
            }}
            pie={<Link to={enlaceTurnero}>Ver la lista de pacientes en Turnos →</Link>}
          >
            {datos.total.agendados === 0 ? <p className="vacio">No hay turnos agendados {cuando}.</p> : (
              <BarrasPorEstado datos={datos.porEstudio} nombrePendientes="Por atender" />
            )}
          </TarjetaGrafico>


          {turnos && datos.total.agendados > 0 && (
            <div className="dia__dos">
              {!medicoId && (
                <TarjetaGrafico
                  plano
                  pregunta={`¿Cuántos pacientes tiene cada profesional ${cuando}?`}
                  muestra="Una barra por profesional: atendidos, por atender y ausentes."
                  sirve="Ver cómo viene cada consultorio y si hay que reacomodar pacientes."
                  tabla={{
                    columnas: ['Profesional', 'Turnos', 'Atendidos', 'Por atender', 'Ausentes'],
                    filas: desglosarPor(turnos, (t) => t.medicoNombre).filter((p) => p.agendados > 0).map((p) => [p.nombre, p.agendados, p.atendidos, p.pendientes, p.ausentes]),
                  }}
                >
                  <BarrasPorEstado datos={desglosarPor(turnos, (t) => t.medicoNombre).filter((p) => p.agendados > 0).sort((a, b) => b.agendados - a.agendados)} nombrePendientes="Por atender" />
                </TarjetaGrafico>
              )}
              <TarjetaGrafico
                plano
                pregunta={`¿Qué obras sociales faltan atender ${cuando}?`}
                muestra="Una barra por cobertura, primero las que tienen más pacientes por atender (en naranja)."
                sirve="Tener a mano las órdenes y autorizaciones de cada obra social antes de que llegue el paciente."
                tabla={{
                  columnas: ['Cobertura', 'Turnos', 'Atendidos', 'Por atender', 'Ausentes'],
                  filas: coberturasDelDia(turnos).map((c) => [c.nombre, c.agendados, c.atendidos, c.pendientes, c.ausentes]),
                }}
              >
                <BarrasPorEstado datos={coberturasDelDia(turnos).slice(0, 10)} nombrePendientes="Por atender" />
              </TarjetaGrafico>
            </div>
          )}
          </div>
        </>
      )}
    </section>
  );
}

function coberturasDelDia(turnos: Turno[]): FilaEstudio[] {
  return desglosarPor(turnos, nombreCobertura).filter((c) => c.agendados > 0).sort((a, b) => b.pendientes - a.pendientes || b.agendados - a.agendados);
}

function recaudadoDelDia(turnos: Turno[]): number {
  return turnos.filter((t) => t.cobrado && t.estado !== 'CANCELADO').reduce((s, t) => s + (t.montoCobrado ?? 0), 0);
}

/** Debajo de los números: cómo se cobró y a quién falta cobrarle. */
function CajaDelDia({ turnos }: { turnos: Turno[] }) {
  const cobrados = turnos.filter((t) => t.cobrado && t.estado !== 'CANCELADO');
  const medios = new Map<string, number>();
  for (const t of cobrados) medios.set(t.medioPago ?? 'Otro', (medios.get(t.medioPago ?? 'Otro') ?? 0) + (t.montoCobrado ?? 0));
  const sinCobrar = turnos.filter((t) => t.estado === 'ATENDIDO' && t.modalidadPago === 'Particular' && !t.cobrado);
  if (!medios.size && !sinCobrar.length) return null;
  return (
    <div className="caja">
      {medios.size > 0 && (
        <p className="caja__medios">💵 {[...medios].sort((x, y) => y[1] - x[1]).map(([m, v]) => `${m} ${pesos(v)}`).join(' · ')}</p>
      )}
      {sinCobrar.length > 0 && (
        <p className="caja__falta">
          ⚠️ Falta cobrar a <strong>{sinCobrar.length}</strong> {sinCobrar.length === 1 ? 'particular' : 'particulares'} ({pesos(sinCobrar.reduce((x, t) => x + (t.arancel || 0), 0))}): {sinCobrar.slice(0, 5).map((t) => t.pacienteNombre).join(', ')}{sinCobrar.length > 5 ? '…' : ''}
        </p>
      )}
    </div>
  );
}

// ======================= Vistas del período =======================

function Panel({ datos, actualizando, vista }: { datos: ResultadoEstadisticas; actualizando: boolean; vista: Vista }) {
  const ver = (...v: Vista[]) => v.includes(vista);
  const r = datos.resumen;
  const a = datos.anterior;
  const porMes = datos.granularidad === 'mes';
  const unidad = porMes ? 'mes' : 'día';
  const etiqueta = (p: string) => (porMes ? `${MESES[Number(p.slice(5, 7)) - 1]}${datos.desde.slice(0, 4) !== datos.hasta.slice(0, 4) ? ` ${p.slice(2, 4)}` : ''}` : fechaCorta(p));
  const etiquetaLarga = (p: string) => (porMes ? `${MESES_LARGOS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : fechaConDia(p));
  const evolucion = datos.evolucion.map((e) => ({ ...e, etiqueta: etiqueta(e.periodo), etiquetaLarga: etiquetaLarga(e.periodo) }));
  const ocupacion = datos.ocupacion.filter((o) => o.ofrecidos > 0).map((o) => ({ ...o, valor: o.porcentaje ?? 0 }));
  const conMasTurnos = evolucion.reduce<(typeof evolucion)[number] | null>((m, e) => (!m || e.agendados > m.agendados ? e : m), null);

  return (
    <div className={actualizando ? 'panel-estadisticas actualizando' : 'panel-estadisticas'}>
      {r.sinCerrar > 0 && (
        <Aviso tipo="alerta">
          ⚠️ <strong>{r.sinCerrar} turnos de días pasados</strong> siguen como pendientes: nadie registró si el paciente vino.
          Mientras no se marquen como <em>Atendido</em> o <em>Ausente</em>, el ausentismo y lo cobrado no son exactos.{' '}
          <Link to={`/intranet/turnos?periodo=personalizado&desde=${datos.desde}&hasta=${sumarDias(hoyLocal(), -1)}&estados=PENDIENTE,CONFIRMADO,EN_ESPERA`}>Revisarlos en Turnos →</Link>
        </Aviso>
      )}

      {ver('turnos') && (
        <div className="indicadores">
          <Indicador titulo="Turnos" valor={r.agendados} icono="📅" color="#0f172a" tendencia={variacion(r.agendados, a.agendados, 'cantidad')}
            ayuda="Turnos sacados para el período, sin contar los cancelados." />
          <Indicador titulo="Atendidos" valor={r.atendidos} icono="✅" color={C.atendidos} tendencia={variacion(r.atendidos, a.atendidos, 'cantidad')}
            nota={`${r.pacientesUnicos} ${r.pacientesUnicos === 1 ? 'persona' : 'personas distintas'}`} ayuda="Turnos marcados como Atendido." />
          <Indicador titulo="Ausentismo" valor={r.tasaAusentismo === null ? '—' : `${r.tasaAusentismo.toLocaleString('es-AR')} %`} icono="🚫" color={C.ausentes}
            tendencia={variacion(r.tasaAusentismo, a.tasaAusentismo, 'porcentaje', true)}
            nota={`${r.ausentes} no vinieron · ${r.cancelados} cancelados con aviso`} ayuda="Pacientes que no vinieron ni avisaron, sobre los turnos ya cerrados." />
          <Indicador titulo="Espera para un turno" valor={datos.demora.promedio === null ? '—' : `${datos.demora.promedio.toLocaleString('es-AR')} días`} icono="⏱️" color="#b45309"
            tendencia={variacion(datos.demora.promedio, datos.demora.anterior, 'dias', true)} ayuda="Días en promedio entre que el paciente pide el turno y la fecha del turno." />
        </div>
      )}
      {ver('caja') && (
        <div className="indicadores">
          <Indicador titulo="Recaudado" valor={pesos(r.cobradoParticular)} icono="💵" color="#15803d" tendencia={variacion(r.cobradoParticular, a.cobradoParticular, 'cantidad')}
            ayuda="Cobros registrados al atender. No incluye lo que se factura a obras sociales." />
          <Indicador titulo="Pagos pendientes" valor={pesos(r.aCobrar)} icono="⚠️" color={r.aCobrar ? '#b91c1c' : '#64748b'} comparable={false}
            nota={r.sinCobrar ? `${r.sinCobrar} ${r.sinCobrar === 1 ? 'particular atendido' : 'particulares atendidos'} sin cobro` : 'Todo cobrado'}
            ayuda="Particulares atendidos que todavía no tienen el cobro registrado (valor del arancel)." />
          <Indicador titulo="Cobros" valor={r.cobros} icono="🧾" color="#0f172a" tendencia={variacion(r.cobros, a.cobros, 'cantidad')} ayuda="Cantidad de turnos marcados como cobrados." />
          <Indicador titulo="Cobro promedio" valor={r.cobros ? pesos(Math.round(r.cobradoParticular / r.cobros)) : '—'} icono="📈" color="#15803d"
            tendencia={variacion(r.cobros ? r.cobradoParticular / r.cobros : null, a.cobros ? a.cobradoParticular / a.cobros : null, 'cantidad')}
            ayuda="Lo cobrado dividido la cantidad de cobros." />
        </div>
      )}
      {ver('pacientes') && (
        <div className="indicadores">
          <Indicador titulo="Pacientes nuevos" valor={datos.pacientes.nuevos} icono="🆕" color="#0f766e" comparable={false} nota="primera vez en el centro" ayuda="Pacientes con turno en el período cuya ficha se creó en el período." />
          <Indicador titulo="Pacientes recurrentes" valor={datos.pacientes.vuelven} icono="🔁" color="#1d4ed8" comparable={false} nota="ya estaban registrados" ayuda="Pacientes con turno en el período que ya tenían ficha." />
          <Indicador titulo="Personas atendidas" valor={r.pacientesUnicos} icono="👥" color="#0f172a" tendencia={variacion(r.pacientesUnicos, a.pacientesUnicos, 'cantidad')} nota="pacientes distintos" ayuda="Personas distintas atendidas en el período." />
        </div>
      )}
      {ver('profesionales') && <PanelProfesionales datos={datos} etiqueta={etiqueta} />}
      {ver('obras') && <PanelObras datos={datos} />}

      <div className="graficos">
        {ver('turnos') && <TarjetaGrafico
          ancho
          pregunta={`¿Cuántos turnos hubo cada ${unidad} y cómo terminaron?`}
          muestra={`Cada barra es un ${unidad}. El número arriba es el total de turnos. Los colores dicen cómo terminaron: atendidos, pendientes o ausentes. Los cancelados no se cuentan (están en la tabla).`}
          sirve={`Ver si la demanda crece o baja, y en qué ${porMes ? 'meses' : 'días'} se concentran las ausencias.${conMasTurnos && conMasTurnos.agendados > 0 ? ` El ${unidad} con más turnos fue ${conMasTurnos.etiquetaLarga} (${conMasTurnos.agendados}).` : ''}`}
          tabla={{
            columnas: [porMes ? 'Mes' : 'Día', 'Reservados', 'Atendidos', 'Pendientes', 'Ausentes', 'Cancelados'],
            filas: evolucion.map((e) => [e.etiquetaLarga, e.agendados, e.atendidos, e.pendientes, e.ausentes, e.cancelados]),
          }}
        >
          <Leyenda />
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={evolucion} margin={{ top: 24, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap={porMes ? '18%' : '12%'}>
              <CartesianGrid stroke={C.grilla} vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={{ stroke: C.grilla }} interval={porMes ? 0 : 'preserveStartEnd'} minTickGap={8} />
              <YAxis allowDecimals={false} tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={36} />
              <Tooltip content={<TooltipEstados claveTitulo="etiquetaLarga" nombrePendientes="Pendientes" />} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="atendidos" stackId="r" fill={C.atendidos} stroke="#fff" strokeWidth={1} maxBarSize={44} />
              <Bar dataKey="pendientes" stackId="r" fill={C.pendientes} stroke="#fff" strokeWidth={1} maxBarSize={44} />
              <Bar dataKey="ausentes" stackId="r" fill={C.ausentes} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={44}>
                {evolucion.length <= 31 && (
                  <LabelList dataKey="agendados" position="top" formatter={(v) => (Number(v) > 0 ? v : '')} style={{ fill: C.texto, fontSize: 12, fontWeight: 700 }} />
                )}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </TarjetaGrafico>}

        {ver('caja') && <TarjetaGrafico
          ancho
          pregunta={`¿Cuánto se recaudó cada ${unidad}?`}
          muestra={`Lo cobrado en cada ${unidad}, según los cobros registrados al atender. Abajo, cuánto entró por cada medio de pago.`}
          sirve="Hacer la caja: comparar con el efectivo y las transferencias recibidas, y ver qué días entra más."
          tabla={{
            columnas: [porMes ? 'Mes' : 'Día', 'Recaudado'],
            filas: r.cobros === 0 ? [] : evolucion.map((e, i) => [e.etiquetaLarga, pesos(datos.caja.porPeriodo[i] ?? 0)]),
          }}
          pie={datos.caja.porMedio.length > 0 && (
            <ul className="caja__medios">
              {datos.caja.porMedio.map((m) => <li key={m.medio}><strong>{m.medio}:</strong> {pesos(m.monto)} <span className="texto-suave">({m.cantidad})</span></li>)}
            </ul>
          )}
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={evolucion.map((e, i) => ({ ...e, monto: datos.caja.porPeriodo[i] ?? 0 }))} margin={{ top: 24, right: 8, left: 0, bottom: 0 }} barCategoryGap={porMes ? '18%' : '12%'}>
              <CartesianGrid stroke={C.grilla} vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={{ stroke: C.grilla }} interval={porMes ? 0 : 'preserveStartEnd'} minTickGap={8} />
              <YAxis tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => pesosCorto(Number(v))} />
              <Tooltip formatter={(v) => [pesos(Number(v)), 'Recaudado']} labelFormatter={(_l, p) => p?.[0]?.payload?.etiquetaLarga ?? ''} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="monto" fill={C.unaSerie} radius={[4, 4, 0, 0]} maxBarSize={44}>
                {evolucion.length <= 14 && (
                  <LabelList dataKey="monto" position="top" formatter={(v) => (Number(v) > 0 ? pesosCorto(Number(v)) : '')} style={{ fill: C.texto, fontSize: 12, fontWeight: 700 }} />
                )}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </TarjetaGrafico>}

        {ver('caja') && datos.caja.porMes.length > 1 && <BarrasSimples
          pregunta="¿Cuánto se recaudó cada mes?"
          muestra="Lo cobrado en cada mes del período."
          sirve="Comparar meses y ver la tendencia de los ingresos."
          datos={datos.caja.porMes.map((m) => ({ nombre: `${MESES[Number(m.mes.slice(5, 7)) - 1]} ${m.mes.slice(2, 4)}`, valor: m.monto }))}
          formato={pesos}
        />}
        {ver('caja') && <BarrasSimples
          pregunta="¿Con qué medios de pago se cobró?"
          muestra="Lo cobrado en el período según el medio de pago."
          sirve="Controlar la caja: efectivo contra transferencias, tarjetas y Mercado Pago."
          datos={datos.caja.porMedio.map((m) => ({ nombre: `${m.medio} (${m.cantidad})`, valor: m.monto }))}
          formato={pesos}
          horizontal
        />}
        {ver('caja') && datos.porProfesional.length > 1 && <BarrasSimples
          pregunta="¿Cuánto se cobró por profesional?"
          muestra="Lo cobrado en los turnos de cada profesional."
          sirve="Liquidar honorarios o alquileres de consultorio y ver el aporte de cada uno."
          datos={datos.porProfesional.map((p) => ({ nombre: p.nombre, valor: p.recaudado })).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor)}
          formato={pesos}
          horizontal
        />}
        {ver('caja') && <BarrasSimples
          pregunta="¿Qué estudio deja más plata?"
          muestra="Lo cobrado en el período por cada tipo de estudio."
          sirve="Saber qué prácticas sostienen el consultorio y cuáles conviene ofrecer más."
          datos={datos.recaudadoPorEstudio.map((x) => ({ nombre: x.nombre, valor: x.monto }))}
          formato={pesos}
          horizontal
        />}
        {ver('turnos') && <BarrasSimples
          pregunta="¿Cuánto esperan para conseguir turno?"
          muestra="Turnos según cuántos días pasaron entre que el paciente lo pidió y la fecha del turno."
          sirve="Si muchos esperan más de una semana, falta agenda: conviene abrir horarios."
          datos={datos.demora.tramos.map((x) => ({ nombre: x.nombre, valor: x.cantidad }))}
        />}

        {ver('turnos') && <TarjetaGrafico
          pregunta="¿Cuántos turnos tuvo cada profesional?"
          muestra="Una barra por profesional con el total de turnos del período (sin cancelados). Los colores dicen cuántos se atendieron, cuántos faltan y cuántos pacientes no vinieron."
          sirve="Repartir la demanda entre los médicos y saber cuánto trabajó y recaudó cada uno."
          tabla={{
            columnas: ['Profesional', 'Turnos', 'Atendidos', 'Pendientes', 'Ausentes', 'Cancelados', 'Recaudado'],
            filas: datos.porProfesional.map((p) => [p.nombre, p.agendados, p.atendidos, p.pendientes, p.ausentes, p.cancelados, pesos(p.recaudado)]),
          }}
        >
          <BarrasPorEstado datos={datos.porProfesional.filter((p) => p.agendados > 0)} nombrePendientes="Pendientes" />
        </TarjetaGrafico>}

        {ver('turnos') && <TarjetaGrafico
          ancho
          pregunta="¿Qué estudios se piden más?"
          muestra="Una barra por estudio con el total de turnos del período. Los colores dicen cuántos se atendieron, cuántos pacientes faltaron y cuántos siguen pendientes."
          sirve="Saber qué estudios mueven el centro y dónde hay más ausencias, para reforzar recordatorios o sumar horarios."
          tabla={{
            columnas: ['Estudio', 'Reservados', 'Atendidos', 'Pendientes', 'Ausentes', 'Cancelados'],
            filas: datos.porEstudio.map((e) => [e.nombre, e.agendados, e.atendidos, e.pendientes, e.ausentes, e.cancelados]),
          }}
        >
          <BarrasPorEstado datos={datos.porEstudio.filter((e) => e.agendados > 0)} nombrePendientes="Pendientes" />
        </TarjetaGrafico>}

        {ver('pacientes') && <AlcanceGeografico g={datos.geografia} />}

        {ver('agenda') && <TarjetaGrafico
          pregunta="¿Qué tan llena está la agenda de cada profesional?"
          muestra="Turnos reservados sobre los horarios que ofrece cada agenda, según su horario actual."
          sirve="Cerca de 100% falta lugar y conviene abrir horarios; muy bajo, sobran horarios o hay que difundir más."
          tabla={{ columnas: ['Profesional', 'Reservados', 'Horarios ofrecidos', 'Ocupación'], filas: ocupacion.map((o) => [o.nombre, o.agendados, o.ofrecidos, `${o.valor}%`]) }}
        >
          <ResponsiveContainer width="100%" height={Math.max(160, ocupacion.length * 40)}>
            <BarChart data={ocupacion} layout="vertical" margin={{ top: 0, right: 48, left: 8, bottom: 0 }} barCategoryGap={8}>
              <XAxis type="number" domain={[0, (max: number) => Math.max(100, Math.ceil(max))]} hide />
              <YAxis type="category" dataKey="nombre" width={150} tick={{ fill: C.texto, fontSize: 12 }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v, _n, item) => [`${v}% (${item.payload.agendados} de ${item.payload.ofrecidos})`, 'Ocupación']} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="valor" name="Ocupación" fill={C.unaSerie} radius={[0, 4, 4, 0]} maxBarSize={22}>
                <LabelList dataKey="valor" position="right" formatter={(v) => `${v}%`} style={{ fill: C.texto, fontSize: 12 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </TarjetaGrafico>}

        {ver('agenda') && <>
        <BarrasSimples
          pregunta="¿Qué días se piden más turnos?"
          muestra="Turnos reservados según el día de la semana."
          sirve="Reforzar la recepción los días de más demanda o sumar horarios ese día."
          datos={datos.porDiaSemana.map((x) => ({ nombre: x.dia, valor: x.cantidad }))}
        />
        <BarrasSimples
          pregunta="¿En qué horarios hay más demanda?"
          muestra="Turnos reservados según la hora en que empiezan."
          sirve="Ver qué franjas se llenan primero, para abrir más turnos en ese horario."
          datos={datos.porHora.map((x) => ({ nombre: x.hora, valor: x.cantidad }))}
        />
        <BarrasSimples
          pregunta="¿Por dónde llegan los turnos?"
          muestra="Quién cargó cada turno: el paciente desde la web, recepción o el médico."
          sirve="Si crece el portal web, la recepción atiende menos llamadas y tiene más tiempo para los pacientes."
          datos={datos.porOrigen.map((x) => ({ nombre: x.origen, valor: x.cantidad }))}
          horizontal
        />
        </>}
      </div>
    </div>
  );
}

// ======================= Alcance geográfico =======================

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

/** Deja los primeros `max - 1` y agrupa el resto en una barra "Otras". */
function topConOtros(lista: { nombre: string; pacientes: number }[], max: number, otros: string) {
  if (lista.length <= max) return lista.map((x) => ({ nombre: x.nombre, pacientes: x.pacientes }));
  const resto = lista.slice(max - 1).reduce((s, x) => s + x.pacientes, 0);
  return [...lista.slice(0, max - 1).map((x) => ({ nombre: x.nombre, pacientes: x.pacientes })), { nombre: otros, pacientes: resto }];
}

function AlcanceGeografico({ g }: { g: Geografia }) {
  const conDato = g.pacientes - g.sinDato;
  const localidades = g.porLocalidad.map((l) => ({
    nombre: l.provincia === PROVINCIA_LOCAL ? l.nombre : `${l.nombre} (${l.provincia})`,
    pacientes: l.pacientes,
  }));
  const primera = localidades[0];
  const siguientes = localidades.slice(1, 3);
  const deAfuera = g.porProvincia.filter((p) => p.nombre !== PROVINCIA_LOCAL).reduce((s, p) => s + p.pacientes, 0);
  const conBarrio = g.barriosCapital.reduce((s, b) => s + b.pacientes, 0);

  return (
    <>
      <TarjetaGrafico
        ancho
        pregunta="¿De dónde son mis pacientes?"
        muestra="Cuántos pacientes distintos de cada localidad tuvieron turno en el período. Cada persona cuenta una sola vez, aunque haya venido varias veces. El porcentaje es sobre los pacientes que tienen la localidad cargada."
        sirve="Saber dónde conviene hacer publicidad, si vale la pena atender algunos días en otra localidad, y cuántos pacientes viajan, para darles todos sus estudios el mismo día."
        tabla={{ columnas: ['Localidad', 'Provincia', 'Pacientes', '%'], filas: g.porLocalidad.map((l) => [l.nombre, l.provincia, l.pacientes, `${pct(l.pacientes, conDato)}%`]) }}
      >
        {primera && (
          <p className="titular-dato">
            La mayoría es de <strong>{primera.nombre}</strong>: {primera.pacientes} de {conDato} pacientes (<strong>{pct(primera.pacientes, conDato)}%</strong>).
            {siguientes.length > 0 && (
              <> Le {siguientes.length === 1 ? 'sigue' : 'siguen'} {siguientes.map((x) => `${x.nombre} (${pct(x.pacientes, conDato)}%)`).join(' y ')}.</>
            )}
            {deAfuera > 0 && <> <strong>{deAfuera}</strong> {deAfuera === 1 ? 'viene' : 'vienen'} de fuera de {PROVINCIA_LOCAL}.</>}
          </p>
        )}
        <BarrasPacientes datos={topConOtros(localidades, 10, 'Otras localidades')} total={conDato} />
        {g.sinDato > 0 && (
          <Aviso tipo="info">
            {g.sinDato} de {g.pacientes} pacientes no tienen la localidad cargada y no se cuentan en el gráfico.
            Se completa desde los datos personales del paciente; a los pacientes nuevos ya se les pide al registrarse.
          </Aviso>
        )}
      </TarjetaGrafico>

      {g.barriosCapital.length > 0 && (
        <TarjetaGrafico
          pregunta={`¿De qué barrios de ${CIUDAD_CAPITAL}?`}
          muestra={`Pacientes de la capital según su barrio, sobre ${conBarrio} que tienen el barrio cargado${g.capitalSinBarrio ? ` (${g.capitalSinBarrio} sin barrio)` : ''}.`}
          sirve="Elegir dónde poner cartelería o hacer jornadas de prevención, y ver si llegamos a toda la ciudad."
          tabla={{ columnas: ['Barrio', 'Pacientes', '%'], filas: g.barriosCapital.map((b) => [b.nombre, b.pacientes, `${pct(b.pacientes, conBarrio)}%`]) }}
        >
          <BarrasPacientes datos={topConOtros(g.barriosCapital, 10, 'Otros barrios')} total={conBarrio} />
        </TarjetaGrafico>
      )}

      {g.porProvincia.length > 1 && (
        <TarjetaGrafico
          pregunta="¿Cuántos vienen de otras provincias o países?"
          muestra="Pacientes según la provincia (o el país) donde viven."
          sirve="Medir cuánto nos eligen desde lejos, por ejemplo desde Chaco o Paraguay, y pensar turnos concentrados en un solo día para ellos."
          tabla={{ columnas: ['Provincia / país', 'Pacientes', '%'], filas: g.porProvincia.map((p) => [p.nombre, p.pacientes, `${pct(p.pacientes, conDato)}%`]) }}
        >
          <BarrasPacientes datos={topConOtros(g.porProvincia, 8, 'Otras')} total={conDato} />
        </TarjetaGrafico>
      )}
    </>
  );
}

/** Barras horizontales con "cantidad · %" escrito al final. */
function BarrasPacientes({ datos, total }: { datos: { nombre: string; pacientes: number }[]; total: number }) {
  const filas = datos.map((d) => ({ ...d, etiqueta: `${d.pacientes} · ${pct(d.pacientes, total)}%` }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, filas.length * 36 + 10)}>
      <BarChart data={filas} layout="vertical" margin={{ top: 0, right: 80, left: 8, bottom: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="nombre" width={200} tick={{ fill: C.texto, fontSize: 13 }} tickLine={false} axisLine={false} interval={0} />
        <Tooltip formatter={(v) => [v, 'Pacientes']} cursor={{ fill: '#f1f5f9' }} />
        <Bar dataKey="pacientes" fill={C.unaSerie} radius={[0, 4, 4, 0]} maxBarSize={24}>
          <LabelList dataKey="etiqueta" position="right" style={{ fill: C.texto, fontSize: 13, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
