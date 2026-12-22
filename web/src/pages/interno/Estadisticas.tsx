import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { resumenEntregas, suscribirTurnos } from '../../api/datos';
import { Funciones, type Desglose, type Geografia, type ResultadoEstadisticas } from '../../api/funciones';
import { useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando } from '../../components/ui';
import { TIPOS_ESTUDIO } from '../../config/constants';
import { CIUDAD_CAPITAL, PROVINCIA_LOCAL } from '../../config/ubicacion';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, fechaCorta, hoyLocal, primerDiaDelMes, sumarDias, ultimoDiaDelMes } from '../../lib/fechas';
import { pesos } from '../../lib/texto';
import { imprimirCierreCaja } from '../../lib/imprimir';
import { desglosarPor, nombreCobertura } from '../../logic/estadisticas';
import type { Turno } from '../../types';

// Paleta validada (skill dataviz). El mismo estado tiene siempre el mismo color en todos los gráficos.
const C = {
  atendidos: '#257de0',
  pendientes: '#f47230',
  ausentes: '#6a4ce2',
  cancelados: '#b8bec8',
  unaSerie: '#257de0',
  texto: '#191919',
  textoSuave: '#666666',
  grilla: '#e5e7eb',
};
// Escala secuencial azul para la tabla estudio × mes (de "pocos" a "muchos").
const RAMPA = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

type Vista = 'resumen' | 'hoy' | 'turnos' | 'caja' | 'obras' | 'pacientes' | 'mas';
const VISTAS: { id: Vista; texto: string }[] = [
  { id: 'resumen', texto: '🏠 Resumen' },
  { id: 'hoy', texto: '📅 Hoy' },
  { id: 'turnos', texto: '🩺 Turnos' },
  { id: 'caja', texto: '💵 Caja' },
  { id: 'obras', texto: '🏥 Obras sociales' },
  { id: 'pacientes', texto: '👥 Pacientes' },
  { id: 'mas', texto: '📊 Más' },
];

type Periodo = 'mes' | 'mesAnterior' | 'ultimos7' | 'ultimos30' | 'anio' | 'personalizado';

function rango(p: Periodo, hoy: string, desde: string, hasta: string): [string, string] {
  if (p === 'mes') return [primerDiaDelMes(hoy), ultimoDiaDelMes(hoy)];
  if (p === 'mesAnterior') {
    const fin = sumarDias(primerDiaDelMes(hoy), -1);
    return [primerDiaDelMes(fin), fin];
  }
  if (p === 'ultimos7') return [sumarDias(hoy, -6), hoy];
  if (p === 'ultimos30') return [sumarDias(hoy, -29), hoy];
  if (p === 'anio') return [`${hoy.slice(0, 4)}-01-01`, `${hoy.slice(0, 4)}-12-31`];
  return [desde, hasta];
}

const PERIODOS: { id: Periodo; texto: string }[] = [
  { id: 'mes', texto: 'Este mes' },
  { id: 'mesAnterior', texto: 'Mes anterior' },
  { id: 'ultimos7', texto: 'Últimos 7 días' },
  { id: 'ultimos30', texto: 'Últimos 30 días' },
  { id: 'anio', texto: 'Este año (mes a mes)' },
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

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>📊 Estadísticas</h2>
          <p className="texto-suave">Tocá un cuadro o una pestaña para ver el detalle.</p>
        </div>
        {!esMedico && (
          <label className="campo">
            <span className="campo__etiqueta">Ver datos de</span>
            <select value={medicoElegido} onChange={(e) => setMedicoElegido(e.target.value)}>
              <option value="">Todo el centro</option>
              {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </label>
        )}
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
          {vista === 'resumen' && <Resumen medicoId={medicoId} irA={irA} />}
          {vista === 'hoy' && <PanelDelDia medicoId={medicoId} quien={esMedico ? 'tu agenda' : nombreMedico ?? 'todo el centro'} />}
          {vista !== 'resumen' && vista !== 'hoy' && <PanelDelPeriodo medicoId={medicoId} esMedico={esMedico} vista={vista} />}
        </>
      )}
    </div>
  );
}

// ======================= Resumen =======================

/** La portada: los números principales en cuadros. Cada cuadro lleva a su vista. */
function Resumen({ medicoId, irA }: { medicoId: string; irA: (v: Vista) => void }) {
  const hoy = hoyLocal();
  const [turnos, setTurnos] = useState<Turno[] | null>(null);
  useEffect(() => {
    setTurnos(null);
    return suscribirTurnos({ desde: hoy, hasta: hoy, medicoId: medicoId || null }, setTurnos, () => setTurnos([]));
  }, [hoy, medicoId]);
  const [desde, hasta] = rango('mes', hoy, hoy, hoy);
  const { data: mes } = useQuery({
    queryKey: ['estadisticas', desde, hasta, medicoId],
    queryFn: () => Funciones.estadisticas({ desde, hasta, medicoId: medicoId || undefined }),
    staleTime: 60_000,
  });
  const { data: entregas } = useQuery({ queryKey: ['entregas', desde, hasta], queryFn: () => resumenEntregas(desde, hasta), staleTime: 60_000, enabled: !medicoId });
  const dia = turnos ? desglosar(turnos).total : null;
  const osPendientes = turnos ? coberturasDelDia(turnos).filter((c) => c.pendientes > 0) : [];
  const nombreMes = MESES_LARGOS[Number(hoy.slice(5, 7)) - 1];
  const r = mes?.resumen;
  const cargando = '…';

  return (
    <div className="resumen">
      <h3 className="resumen__titulo">Hoy</h3>
      <div className="cuadros">
        <Cuadro titulo="Turnos de hoy" valor={dia ? dia.agendados : cargando} color="#0f172a" alTocar={() => irA('hoy')} />
        <Cuadro titulo="Atendidos" valor={dia ? dia.atendidos : cargando} color={C.atendidos} alTocar={() => irA('hoy')} />
        <Cuadro titulo="Por atender" valor={dia ? dia.pendientes : cargando} color={C.pendientes}
          nota={dia?.enEspera ? `${dia.enEspera} en sala de espera` : undefined} alTocar={() => irA('hoy')} />
        <Cuadro titulo="Cobrado hoy" valor={turnos ? pesos(recaudadoDelDia(turnos)) : cargando} color="#16a34a" alTocar={() => irA('caja')} />
        <Cuadro titulo="Obras sociales por atender" color="#c2410c" alTocar={() => irA('hoy')}
          valor={turnos ? osPendientes.reduce((x, c) => x + c.pendientes, 0) : cargando}
          nota={osPendientes.length ? osPendientes.slice(0, 3).map((c) => `${c.nombre} (${c.pendientes})`).join(' · ') : 'Ninguna pendiente'} />
      </div>

      <h3 className="resumen__titulo">En {nombreMes}</h3>
      <div className="cuadros">
        <Cuadro titulo="Atendidos" valor={r ? r.atendidos : cargando} color={C.atendidos} alTocar={() => irA('turnos')}
          nota={r ? `de ${r.agendados} turnos` : undefined} />
        <Cuadro titulo="Cobrado" valor={r ? pesos(r.cobradoParticular) : cargando} color="#16a34a" alTocar={() => irA('caja')}
          nota={r ? `${r.cobros} ${r.cobros === 1 ? 'cobro' : 'cobros'}` : undefined} />
        <Cuadro titulo="Falta cobrar" valor={r ? pesos(r.aCobrar) : cargando} color={r && r.aCobrar > 0 ? '#b91c1c' : '#64748b'} alTocar={() => irA('caja')}
          nota={r ? (r.sinCobrar ? `${r.sinCobrar} ${r.sinCobrar === 1 ? 'particular' : 'particulares'}` : 'Todo cobrado') : undefined} />
        <Cuadro titulo="Obras sociales" valor={mes ? mes.porCobertura.filter((c) => c.nombre !== 'Particular').reduce((x, c) => x + c.atendidos, 0) : cargando}
          color="#7c3aed" alTocar={() => irA('obras')} nota="pacientes atendidos con obra social" />
        <Cuadro titulo="No vinieron" valor={r ? (r.tasaAusentismo === null ? '—' : `${r.tasaAusentismo}%`) : cargando} color="#6a4ce2" alTocar={() => irA('turnos')}
          nota={r ? `${r.ausentes} ${r.ausentes === 1 ? 'paciente' : 'pacientes'}` : undefined} />
        <Cuadro titulo="Pacientes nuevos" valor={mes ? mes.pacientes.nuevos : cargando} color="#0f766e" alTocar={() => irA('pacientes')}
          nota={mes ? `y ${mes.pacientes.vuelven} que volvieron` : undefined} />
        <Cuadro titulo="Espera para un turno" valor={mes ? (mes.demora.promedio === null ? '—' : `${mes.demora.promedio} d`) : cargando} color="#1d4ed8"
          nota="días en promedio" alTocar={() => irA('turnos')} />
        <Cuadro titulo="Estudios sin informe" valor={mes ? mes.estudiosPendientes : cargando} color={mes && mes.estudiosPendientes > 0 ? '#b45309' : '#64748b'}
          nota="al día de hoy" enlace="/intranet/estudios" />
        <Cuadro titulo="Informes por entregar" valor={entregas ? entregas.porEntregar : medicoId ? '—' : cargando} color={entregas && entregas.porEntregar > 0 ? '#c2410c' : '#64748b'}
          nota="ya informados, sin entregar" enlace="/intranet/estudios" />
        <Cuadro titulo="Informes entregados" valor={entregas ? entregas.entregadosMes : medicoId ? '—' : cargando} color="#15803d" enlace="/intranet/estudios"
          nota={entregas ? (entregas.diasPromedio === null ? 'este mes' : `a los ${entregas.diasPromedio} días del informe, en promedio`) + (entregas.porForma.length ? ` · ${entregas.porForma.slice(0, 2).map((x) => `${x.forma.toLowerCase()} ${x.cantidad}`).join(', ')}` : '') : undefined} />
      </div>
    </div>
  );
}

function Cuadro({ titulo, valor, color, nota, alTocar, enlace }: {
  titulo: string; valor: number | string; color: string; nota?: string; alTocar?: () => void; enlace?: string;
}) {
  const contenido = (
    <>
      <span className="cuadro-dato__titulo">{titulo}</span>
      <span className="cuadro-dato__valor" style={{ color }}>{valor}</span>
      {nota && <span className="cuadro-dato__nota">{nota}</span>}
      <span className="cuadro-dato__ver" aria-hidden="true">Ver →</span>
    </>
  );
  if (enlace) return <Link to={enlace} className="cuadro-dato" style={{ borderTopColor: color }}>{contenido}</Link>;
  return <button type="button" className="cuadro-dato" style={{ borderTopColor: color }} onClick={alTocar}>{contenido}</button>;
}

// ======================= El día =======================

interface FilaEstudio extends Desglose { nombre: string }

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
            pie={<Link to={enlaceTurnero}>Ver la lista de pacientes en el turnero →</Link>}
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

// ======================= El período =======================

function PanelDelPeriodo({ medicoId, esMedico, vista }: { medicoId: string; esMedico: boolean; vista: Vista }) {
  const hoy = hoyLocal();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [personal, setPersonal] = useState({ desde: sumarDias(hoy, -29), hasta: hoy });
  const [desde, hasta] = rango(periodo, hoy, personal.desde, personal.hasta);

  const { data, isFetching, error } = useQuery({
    queryKey: ['estadisticas', desde, hasta, medicoId],
    queryFn: () => Funciones.estadisticas({ desde, hasta, medicoId: medicoId || undefined }),
    enabled: desde <= hasta,
    staleTime: 60_000,
  });

  return (
    <section aria-labelledby="titulo-periodo">
      <div className="card filtros">
        <h3 id="titulo-periodo">{VISTAS.find((v) => v.id === vista)?.texto} · elegí el período</h3>
        <p className="texto-suave">
          {esMedico ? 'Tu actividad' : 'La actividad del centro'}, comparada con el período anterior de la misma duración.
        </p>
        <div className="filtros__fila">
          <div className="chips" role="group" aria-label="Período">
            {PERIODOS.map((p) => (
              <button key={p.id} type="button" className={`chip${periodo === p.id ? ' chip--activo' : ''}`} aria-pressed={periodo === p.id} onClick={() => setPeriodo(p.id)}>
                {p.texto}
              </button>
            ))}
          </div>
          {periodo === 'personalizado' && (
            <div className="fila-botones">
              <input type="date" value={personal.desde} onChange={(e) => setPersonal({ ...personal, desde: e.target.value })} aria-label="Desde" />
              <span>a</span>
              <input type="date" value={personal.hasta} min={personal.desde} max={sumarDias(personal.desde, 366)} onChange={(e) => setPersonal({ ...personal, hasta: e.target.value })} aria-label="Hasta" />
            </div>
          )}
        </div>
        <p className="texto-suave">Período: <strong>{fechaConDia(desde)}</strong> al <strong>{fechaConDia(hasta)}</strong>{data && <> · se compara con {fechaConDia(data.anterior.desde)} al {fechaConDia(data.anterior.hasta)}</>}</p>
      </div>

      {error && <Aviso tipo="error">{mensajeError(error)}</Aviso>}
      {!data ? <Cargando texto="Calculando estadísticas..." /> : <Panel datos={data} actualizando={isFetching} vista={vista} />}
    </section>
  );
}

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
          <Link to="/intranet/turnos?periodo=pasados30&estados=PENDIENTE,CONFIRMADO,EN_ESPERA">Revisarlos en el turnero →</Link>
        </Aviso>
      )}

      {ver('turnos') && <div className="kpis">
        <Kpi titulo="Turnos" valor={r.agendados} anterior={a.agendados} formato={String}
          explicacion="Turnos sacados para el período, sin contar los cancelados." />
        <Kpi titulo="Atendidos" valor={r.atendidos} anterior={a.atendidos} formato={String}
          explicacion={`Turnos marcados como Atendido (${r.pacientesUnicos} ${r.pacientesUnicos === 1 ? 'persona' : 'personas distintas'}).`} />
        <Kpi titulo="No vinieron" valor={r.tasaAusentismo} anterior={a.tasaAusentismo} formato={(v) => `${v}%`} menorEsMejor
          explicacion={`${r.ausentes} de ${r.atendidos + r.ausentes} pacientes no vinieron ni avisaron. ${r.cancelados} turnos se cancelaron con aviso.`} />
        <Kpi titulo="Espera para un turno" valor={datos.demora.promedio} formato={(v) => `${v} ${v === 1 ? 'día' : 'días'}`}
          explicacion="Días en promedio entre que el paciente pide el turno y la fecha del turno." />
      </div>}
      {ver('caja') && (
        <div className="kpis">
          <Kpi titulo="Recaudado" valor={r.cobradoParticular} anterior={a.cobradoParticular} formato={pesos}
            explicacion={`Cobros registrados al atender (${r.cobros}). No incluye lo que se factura a obras sociales.`} />
          <Kpi titulo="Falta cobrar" valor={r.aCobrar} formato={pesos} menorEsMejor
            explicacion={r.sinCobrar ? `${r.sinCobrar} ${r.sinCobrar === 1 ? 'particular atendido' : 'particulares atendidos'} sin cobro registrado.` : 'Todos los particulares atendidos tienen el cobro registrado.'} />
          <Kpi titulo="Cobros" valor={r.cobros} anterior={a.cobros} formato={String} explicacion="Cantidad de turnos marcados como cobrados." />
        </div>
      )}
      {ver('pacientes') && (
        <div className="numeros">
          <Numero titulo="Pacientes nuevos" valor={datos.pacientes.nuevos} color="#0f766e" nota="primera vez en el centro" />
          <Numero titulo="Pacientes que volvieron" valor={datos.pacientes.vuelven} color="#1d4ed8" nota="ya estaban registrados" />
          <Numero titulo="Personas atendidas" valor={r.pacientesUnicos} color="#0f172a" nota="pacientes distintos" />
        </div>
      )}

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

        {ver('obras') && <TarjetaGrafico
          ancho
          pregunta="¿Qué obras sociales tienen pacientes por atender?"
          muestra="Una barra por cobertura, primero las que tienen más turnos pendientes (en naranja). En azul, los ya atendidos."
          sirve="Ver qué falta atender de cada obra social y qué prestaciones facturar a cada una."
          tabla={{
            columnas: ['Cobertura', 'Turnos', 'Atendidos', 'Pendientes', 'Ausentes'],
            filas: datos.porCobertura.map((c) => [c.nombre, c.agendados, c.atendidos, c.pendientes, c.ausentes]),
          }}
          pie={<ResaltarPendientes filas={datos.porCobertura} />}
        >
          <BarrasPorEstado datos={datos.porCobertura.slice(0, 12)} nombrePendientes="Pendientes" />
        </TarjetaGrafico>}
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

        {ver('mas') && porMes && datos.estudiosPorPeriodo.length > 0 && (
          <TarjetaGrafico
            ancho
            pregunta="¿Qué estudios se hicieron cada mes?"
            muestra="Cada fila es un estudio y cada columna un mes. El número es la cantidad de turnos reservados (sin cancelados); cuanto más oscuro el casillero, más turnos. La última fila suma cada mes y coincide con el número arriba de cada barra del gráfico anterior."
            sirve="Detectar qué estudios crecen o bajan en cada época del año, para planificar equipos, turnos de técnicos y vacaciones."
          >
            <TablaEstudiosPorMes datos={datos} etiquetas={evolucion.map((e) => e.etiqueta)} />
          </TarjetaGrafico>
        )}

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

        {ver('mas') && <TarjetaGrafico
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

        {ver('mas') && <>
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

// ======================= Componentes de gráficos =======================

function Leyenda({ nombrePendientes = 'Pendientes', conCancelados = false }: { nombrePendientes?: string; conCancelados?: boolean }) {
  const items = [
    { color: C.atendidos, texto: 'Atendidos' },
    { color: C.pendientes, texto: nombrePendientes },
    { color: C.ausentes, texto: 'Ausentes (no vinieron)' },
    ...(conCancelados ? [{ color: C.cancelados, texto: 'Cancelados (barra aparte, no suman)' }] : []),
  ];
  return (
    <ul className="leyenda" aria-label="Referencias de colores">
      {items.map((i) => <li key={i.texto}><span className="cuadro" style={{ background: i.color }} />{i.texto}</li>)}
    </ul>
  );
}

interface TooltipProps {
  active?: boolean;
  payload?: { payload: Desglose & Record<string, unknown> }[];
  label?: string | number;
  claveTitulo?: string;
  nombrePendientes: string;
}

function TooltipEstados({ active, payload, label, claveTitulo, nombrePendientes }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const titulo = claveTitulo ? String(d[claveTitulo]) : String(label ?? '');
  const filas: [string, string, number][] = [
    [C.atendidos, 'Atendidos', d.atendidos],
    [C.pendientes, nombrePendientes, d.pendientes],
    [C.ausentes, 'Ausentes', d.ausentes],
  ];
  return (
    <div className="tooltip-grafico">
      <strong>{titulo}</strong>
      <div className="tooltip-grafico__total">{d.agendados} {d.agendados === 1 ? 'turno' : 'turnos'}</div>
      {filas.map(([color, texto, v]) => <div key={texto}><span className="cuadro" style={{ background: color }} />{texto}: <strong>{v}</strong></div>)}
      <div className="texto-suave"><span className="cuadro" style={{ background: C.cancelados }} />Cancelados: {d.cancelados}</div>
    </div>
  );
}

/** Barras horizontales apiladas por estado, con el total escrito al final de cada barra. */
function BarrasPorEstado({ datos, nombrePendientes }: { datos: FilaEstudio[]; nombrePendientes: string }) {
  return (
    <>
      <Leyenda nombrePendientes={nombrePendientes} />
      <ResponsiveContainer width="100%" height={Math.max(140, datos.length * 38 + 10)}>
        <BarChart data={datos} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide allowDecimals={false} domain={[0, (max: number) => Math.max(1, max)]} />
          <YAxis type="category" dataKey="nombre" width={180} tick={{ fill: C.texto, fontSize: 13 }} tickLine={false} axisLine={false} interval={0} />
          <Tooltip content={<TooltipEstados nombrePendientes={nombrePendientes} />} cursor={{ fill: '#f1f5f9' }} />
          <Bar dataKey="atendidos" stackId="e" fill={C.atendidos} stroke="#fff" strokeWidth={1} maxBarSize={24} />
          <Bar dataKey="pendientes" stackId="e" fill={C.pendientes} stroke="#fff" strokeWidth={1} maxBarSize={24} />
          <Bar dataKey="ausentes" stackId="e" fill={C.ausentes} stroke="#fff" strokeWidth={1} radius={[0, 4, 4, 0]} maxBarSize={24}>
            <LabelList dataKey="agendados" position="right" style={{ fill: C.texto, fontSize: 13, fontWeight: 700 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

/** Tabla estudio × mes con fondo de intensidad (mapa de calor). */
function TablaEstudiosPorMes({ datos, etiquetas }: { datos: ResultadoEstadisticas; etiquetas: string[] }) {
  const max = Math.max(1, ...datos.estudiosPorPeriodo.flatMap((e) => e.valores));
  const totalesMes = datos.evolucion.map((e) => e.agendados);
  const fondo = (v: number) => (v === 0 ? undefined : RAMPA[Math.min(RAMPA.length - 1, Math.floor((v / max) * (RAMPA.length - 1)))]);
  const textoBlanco = (v: number) => v > 0 && v / max > 0.5;
  return (
    <div className="tabla-scroll">
      <table className="tabla tabla--compacta tabla-calor">
        <thead>
          <tr>
            <th scope="col">Estudio</th>
            {etiquetas.map((e) => <th key={e} scope="col">{e}</th>)}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {datos.estudiosPorPeriodo.map((e) => (
            <tr key={e.nombre}>
              <th scope="row">{e.nombre}</th>
              {e.valores.map((v, i) => (
                <td key={i} style={{ background: fondo(v), color: textoBlanco(v) ? '#fff' : undefined }}>{v || '·'}</td>
              ))}
              <td className="tabla-calor__total">{e.total}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total del mes</th>
            {totalesMes.map((t, i) => <td key={i}>{t}</td>)}
            <td>{totalesMes.reduce((s, t) => s + t, 0)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** "$ 1,2 M", "$ 350 mil": para ejes y etiquetas cortas. */
function pesosCorto(v: number): string {
  if (v >= 1_000_000) return `$ ${(Math.round(v / 100_000) / 10).toLocaleString('es-AR')} M`;
  if (v >= 1000) return `$ ${Math.round(v / 1000).toLocaleString('es-AR')} mil`;
  return `$ ${v}`;
}

/** Nombra las coberturas que todavía tienen turnos por atender. */
function ResaltarPendientes({ filas, cuando = '' }: { filas: FilaEstudio[]; cuando?: string }) {
  const con = filas.filter((f) => f.pendientes > 0).sort((a, b) => b.pendientes - a.pendientes);
  if (!con.length) return <p className="texto-suave" style={{ margin: 0 }}>✅ No quedan pacientes por atender{cuando ? ` ${cuando}` : ''}.</p>;
  return (
    <p className="resaltar-pendientes">
      ⏳ Faltan atender{cuando ? ` ${cuando}` : ''}:{' '}
      {con.slice(0, 6).map((f, i) => (
        <span key={f.nombre}>{i > 0 && ', '}<strong>{f.nombre}</strong> ({f.pendientes})</span>
      ))}
      {con.length > 6 && ` y ${con.length - 6} más`}.
    </p>
  );
}

function Numero({ titulo, valor, color = '#0f172a', nota }: { titulo: string; valor: number | string; color?: string; nota?: string }) {
  return (
    <div className="numero" style={{ borderTopColor: color }}>
      <span className="numero__titulo">{titulo}</span>
      <span className="numero__valor" style={{ color }}>{valor}</span>
      {nota && <span className="numero__nota">{nota}</span>}
    </div>
  );
}

function Kpi({ titulo, valor, anterior, formato, explicacion, menorEsMejor = false }: {
  titulo: string;
  valor: number | null;
  anterior?: number | null;
  formato: (v: number) => string;
  explicacion: string;
  menorEsMejor?: boolean;
}) {
  let comparacion: ReactNode = null;
  if (anterior !== undefined) {
    if (valor === null || anterior === null) comparacion = <span className="kpi__comparacion">Sin datos para comparar</span>;
    else if (valor === anterior) comparacion = <span className="kpi__comparacion">= Igual que el período anterior</span>;
    else {
      const sube = valor > anterior;
      const bueno = menorEsMejor ? !sube : sube;
      const diferencia = formato(Math.round(Math.abs(valor - anterior) * 10) / 10);
      comparacion = (
        <span className={`kpi__comparacion ${bueno ? 'kpi__comparacion--bien' : 'kpi__comparacion--mal'}`}>
          {sube ? '▲' : '▼'} {sube ? '+' : '−'}{diferencia} vs. período anterior ({formato(anterior)})
        </span>
      );
    }
  }
  return (
    <div className="card kpi">
      <div className="kpi__titulo">{titulo}</div>
      <div className="kpi__valor">{valor === null ? '—' : formato(valor)}</div>
      {comparacion}
      <p className="kpi__explicacion" title={explicacion}>{explicacion}</p>
    </div>
  );
}

function TarjetaGrafico({ pregunta, muestra, sirve, children, tabla, pie, ancho = false, plano = false }: {
  pregunta: string;
  muestra: string;
  sirve: string;
  children: ReactNode;
  /** Los mismos datos como tabla accesible. Sin tabla, el gráfico ya es una tabla. */
  tabla?: { columnas: string[]; filas: (string | number)[][] };
  pie?: ReactNode;
  ancho?: boolean;
  plano?: boolean;
}) {
  const vacio = tabla ? tabla.filas.length === 0 : false;
  return (
    <figure className={`${plano ? '' : 'card '}grafico${ancho ? ' grafico--ancho' : ''}`}>
      <figcaption>
        <h3>{pregunta}</h3>
        <details className="grafico__ayuda">
          <summary>¿Cómo se lee?</summary>
          <p className="grafico__texto"><strong>Qué muestra:</strong> {muestra}</p>
          <p className="grafico__texto"><strong>Para qué sirve:</strong> {sirve}</p>
        </details>
      </figcaption>
      {vacio ? <p className="vacio">Sin datos en este período.</p> : children}
      {tabla && !vacio && (
        <details className="grafico__tabla">
          <summary>Ver como tabla</summary>
          <div className="tabla-scroll">
            <table className="tabla tabla--compacta">
              <thead><tr>{tabla.columnas.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
              <tbody>{tabla.filas.map((f, i) => <tr key={i}>{f.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      {pie && <div className="grafico__pie">{pie}</div>}
    </figure>
  );
}

/** Barras de una sola serie: un solo color, con el valor escrito en cada barra. */
function BarrasSimples({ pregunta, muestra, sirve, datos, horizontal = false, formato = String }: {
  pregunta: string;
  muestra: string;
  sirve: string;
  datos: { nombre: string; valor: number }[];
  horizontal?: boolean;
  formato?: (v: number) => string;
}) {
  // Más de 8 categorías: las menores se agrupan en "Otros"
  const visibles = horizontal && datos.length > 8
    ? [...datos.slice(0, 7), { nombre: 'Otros', valor: datos.slice(7).reduce((s, d) => s + d.valor, 0) }]
    : datos;
  const total = datos.reduce((s, d) => s + d.valor, 0);
  const tabla = { columnas: ['', 'Cantidad', '% del total'], filas: total === 0 ? [] : datos.map((d) => [d.nombre, formato(d.valor), `${Math.round((d.valor / total) * 100)}%`]) };
  return (
    <TarjetaGrafico pregunta={pregunta} muestra={muestra} sirve={sirve} tabla={tabla}>
      <ResponsiveContainer width="100%" height={horizontal ? Math.max(160, visibles.length * 36) : 240}>
        {horizontal ? (
          <BarChart data={visibles} layout="vertical" margin={{ top: 0, right: formato === String ? 40 : 90, left: 8, bottom: 0 }} barCategoryGap={8}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="nombre" width={170} tick={{ fill: C.texto, fontSize: 12 }} tickLine={false} axisLine={false} interval={0} />
            <Tooltip formatter={(v) => [formato(Number(v)), 'Total']} cursor={{ fill: '#f1f5f9' }} />
            <Bar dataKey="valor" fill={C.unaSerie} radius={[0, 4, 4, 0]} maxBarSize={22}>
              <LabelList dataKey="valor" position="right" formatter={(v) => formato(Number(v))} style={{ fill: C.texto, fontSize: 12, fontWeight: 700 }} />
            </Bar>
          </BarChart>
        ) : (
          <BarChart data={visibles} margin={{ top: 22, right: 8, left: 0, bottom: 0 }} barCategoryGap="25%">
            <CartesianGrid stroke={C.grilla} vertical={false} />
            <XAxis dataKey="nombre" tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={{ stroke: C.grilla }} interval={0} />
            <YAxis allowDecimals={false} tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
            <Tooltip formatter={(v) => [v, 'Turnos']} cursor={{ fill: '#f1f5f9' }} />
            <Bar dataKey="valor" fill={C.unaSerie} radius={[4, 4, 0, 0]} maxBarSize={40}>
              <LabelList dataKey="valor" position="top" formatter={(v) => (Number(v) > 0 ? v : '')} style={{ fill: C.texto, fontSize: 12, fontWeight: 700 }} />
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
    </TarjetaGrafico>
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
