import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { estudiosDelPeriodo, estudiosPendientes, informadosSinEntregar } from '../../../api/datos';
import type { ResultadoEstadisticas } from '../../../api/funciones';
import { claves, useMedicos } from '../../../api/hooks';
import { Aviso, Cargando } from '../../../components/ui';
import { fechaConDia } from '../../../lib/fechas';
import { mensajeError } from '../../../lib/errores';
import {
  calcularEstudios, DIAS_SIN_ENTREGAR, ETAPAS, HORAS_SIN_INFORME, informesAtrasados, NOMBRE_ETAPA, type Etapa,
} from '../../../logic/estadisticasEstudios';
import type { Estudio } from '../../../types';
import { BarrasApiladas, C, Indicador, MESES, SinDatos, TablaEstudiosPorMes, TarjetaGrafico } from './graficos';

/** Un color por etapa, el mismo en todos los gráficos de estudios. */
export const COLOR_ETAPA: Record<Etapa, string> = {
  indicado: C.pendientes,
  sinInforme: C.ausentes,
  porEntregar: C.atendidos,
  entregado: '#16a34a',
};
const SERIES = ETAPAS.map((e) => ({ clave: e, nombre: NOMBRE_ETAPA[e], color: COLOR_ETAPA[e] }));

/** Estudios del profesional elegido (o todos). Las reglas de Firebase ya limitan lo que ve cada médico. */
const delMedico = (lista: Estudio[], medicoId: string) => (medicoId ? lista.filter((e) => e.medicosIds?.includes(medicoId)) : lista);

/** Informes atrasados al día de hoy. Comparte la caché con la campanita y la vista Resumen. */
export function useInformesAtrasados(medicoId: string) {
  const { data: pendientes = [] } = useQuery({ queryKey: claves.estudiosPendientes, queryFn: estudiosPendientes, staleTime: 60_000 });
  const { data: sinEntregar = [], isLoading } = useQuery({ queryKey: ['estudios', 'sin-entregar'], queryFn: informadosSinEntregar, staleTime: 5 * 60_000 });
  const atrasados = useMemo(
    () => informesAtrasados(delMedico([...pendientes, ...sinEntregar], medicoId), Date.now()),
    [pendientes, sinEntregar, medicoId],
  );
  return { atrasados, cargando: isLoading };
}

export function PanelEstudios({ desde, hasta, medicoId, datos }: { desde: string; hasta: string; medicoId: string; datos: ResultadoEstadisticas }) {
  const navigate = useNavigate();
  const { data: medicos = [] } = useMedicos();
  const { data: lista, error, isFetching } = useQuery({
    queryKey: ['estudios', 'periodo', desde, hasta],
    queryFn: () => estudiosDelPeriodo(desde, hasta),
    staleTime: 60_000,
  });
  const { atrasados } = useInformesAtrasados(medicoId);
  const r = useMemo(
    () => (lista ? calcularEstudios(delMedico(lista, medicoId), desde, hasta, new Map(medicos.map((m) => [m.id, m.nombre]))) : null),
    [lista, medicoId, desde, hasta, medicos],
  );

  if (error) return <Aviso tipo="error">{mensajeError(error)}</Aviso>;
  if (!r) return <Cargando texto="Calculando estudios..." />;

  const t = r.total;
  const realizados = t.sinInforme + t.porEntregar + t.entregado;
  const informados = t.porEntregar + t.entregado;
  const total = realizados + t.indicado;
  const porMes = r.porMes.map((m) => ({ ...m, etiqueta: `${MESES[Number(m.mes.slice(5, 7)) - 1]} ${m.mes.slice(2, 4)}` }));
  const sinInformeAtrasados = atrasados.filter((a) => a.motivo === 'sinInforme').length;
  const sinEntregarAtrasados = atrasados.length - sinInformeAtrasados;
  const etiquetasTurnos = datos.evolucion.map((e) => `${MESES[Number(e.periodo.slice(5, 7)) - 1]}${datos.desde.slice(0, 4) !== datos.hasta.slice(0, 4) ? ` ${e.periodo.slice(2, 4)}` : ''}`);

  return (
    <div className={isFetching ? 'panel-estadisticas actualizando' : 'panel-estadisticas'}>
      {atrasados.length > 0 && (
        <section className="atrasados-destacado" role="alert" aria-label="Informes atrasados">
          <div className="atrasados-destacado__titulo">
            <span className="atrasados-destacado__punto" aria-hidden="true" />
            <strong>Informes atrasados</strong>
            <span>al día de hoy, de cualquier fecha</span>
          </div>
          <div className="atrasados-destacado__numeros">
            {sinInformeAtrasados > 0 && (
              <Link to="/intranet/estudios?estado=REALIZADO" className="atrasados-destacado__item">
                <b>{sinInformeAtrasados}</b>
                <span>{sinInformeAtrasados === 1 ? 'estudio realizado' : 'estudios realizados'} hace más de {HORAS_SIN_INFORME} hs <strong>sin informe</strong></span>
                <em>Informar ahora →</em>
              </Link>
            )}
            {sinEntregarAtrasados > 0 && (
              <Link to="/intranet/estudios?estado=INFORMADO" className="atrasados-destacado__item">
                <b>{sinEntregarAtrasados}</b>
                <span>{sinEntregarAtrasados === 1 ? 'informe hecho' : 'informes hechos'} hace más de {DIAS_SIN_ENTREGAR} días <strong>sin entregar</strong></span>
                <em>Ver para entregar →</em>
              </Link>
            )}
          </div>
        </section>
      )}

      <h3 className="estadisticas__seccion">Estudios del período</h3>
      <div className="indicadores">
        <Indicador titulo="Realizados" valor={realizados} icono="🔬" color={C.atendidos} comparable={false}
          nota={`${informados} ya informados`}
          ayuda="Estudios con fecha en el período que ya se hicieron (tengan o no informe). Cada estudio se cuenta una sola vez." />
        <Indicador titulo="Pendientes de realizar" valor={t.indicado} icono="⏳" color={C.pendientes} comparable={false}
          ayuda="Estudios indicados que todavía no se hicieron." alTocar={() => navigate('/intranet/estudios?estado=INDICADO')} />
        <Indicador titulo="Sin informe" valor={t.sinInforme} icono="📝" color={C.ausentes} comparable={false}
          ayuda="Realizados que todavía esperan el informe del médico." alTocar={() => navigate('/intranet/estudios?estado=REALIZADO')} />
        <Indicador titulo="Informes por entregar" valor={t.porEntregar} icono="📬" color="#c2410c" comparable={false}
          ayuda="Ya informados, falta entregárselos al paciente." alTocar={() => navigate('/intranet/estudios?estado=INFORMADO')} />
        <Indicador titulo="Informes entregados" valor={t.entregado} icono="✅" color="#16a34a" comparable={false}
          nota={r.anulados ? `${r.anulados} ${r.anulados === 1 ? 'anulado' : 'anulados'} (no se cuentan)` : undefined}
          ayuda="Informes que el paciente ya recibió (en mano, WhatsApp, correo o portal)." />
      </div>

      <div className="graficos">
        <TarjetaGrafico
          ancho
          pregunta="¿En qué etapa están los estudios del período?"
          muestra="Cada estudio está en una sola etapa: pendiente de realizar, realizado sin informe, informado sin entregar o entregado. La barra suma todos los estudios del período; los anulados no se cuentan."
          sirve="Ver de un vistazo dónde se traban los estudios: en hacerlos, en informarlos o en entregarlos."
          tabla={{ columnas: ['Etapa', 'Estudios', '%'], filas: total === 0 ? [] : ETAPAS.map((e) => [NOMBRE_ETAPA[e], t[e], `${Math.round((t[e] / total) * 100)}%`]) }}
        >
          <div className="etapas" role="img" aria-label={ETAPAS.map((e) => `${NOMBRE_ETAPA[e]}: ${t[e]}`).join(', ')}>
            {ETAPAS.map((e) => t[e] > 0 && (
              <span key={e} className="etapas__tramo" style={{ flexGrow: t[e], background: COLOR_ETAPA[e] }} title={`${NOMBRE_ETAPA[e]}: ${t[e]}`}>
                {t[e] / total >= 0.08 ? t[e] : ''}
              </span>
            ))}
          </div>
          <ul className="leyenda" aria-hidden="true">
            {ETAPAS.map((e) => <li key={e}><span className="cuadro" style={{ background: COLOR_ETAPA[e] }} />{NOMBRE_ETAPA[e]}: <strong>&nbsp;{t[e]}</strong></li>)}
          </ul>
        </TarjetaGrafico>

        <TarjetaGrafico
          pregunta="¿Qué estudios se hicieron y en qué etapa están?"
          muestra="Una barra por tipo de estudio (ECG, Holter, MAPA, Ecodoppler, Ergometría, Dopplers y los demás). Los colores son las etapas; el número es el total."
          sirve="Saber qué estudios se hacen más y cuáles acumulan informes pendientes."
          tabla={{ columnas: ['Estudio', 'Total', ...ETAPAS.map((e) => NOMBRE_ETAPA[e])], filas: r.porTipo.map((x) => [x.nombre, x.total, ...ETAPAS.map((e) => x[e])]) }}
        >
          <BarrasApiladas datos={r.porTipo} series={SERIES} />
        </TarjetaGrafico>

        <TarjetaGrafico
          pregunta="¿Cuántos estudios tiene cada profesional?"
          muestra="Estudios del período según el profesional que los pidió o informó. Si el estudio no lo tiene cargado y el paciente tiene un solo médico, se asigna a ese médico."
          sirve="Repartir el trabajo de informes y ver quién tiene más pendientes."
          tabla={{ columnas: ['Profesional', 'Total', ...ETAPAS.map((e) => NOMBRE_ETAPA[e])], filas: r.porProfesional.map((x) => [x.nombre, x.total, ...ETAPAS.map((e) => x[e])]) }}
        >
          <BarrasApiladas datos={r.porProfesional} series={SERIES} />
        </TarjetaGrafico>

        <TarjetaGrafico
          ancho
          pregunta="¿Cómo evolucionan los estudios mes a mes?"
          muestra="Estudios de cada mes según su fecha, apilados por etapa. Los meses recientes suelen tener más pendientes porque todavía se están informando."
          sirve="Ver si crece la demanda de estudios y si los informes se ponen al día."
          tabla={{ columnas: ['Mes', ...ETAPAS.map((e) => NOMBRE_ETAPA[e])], filas: total === 0 ? [] : porMes.map((m) => [m.etiqueta, ...ETAPAS.map((e) => m[e])]) }}
        >
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={porMes} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
              <CartesianGrid stroke={C.grilla} vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={{ stroke: C.grilla }} interval={0} />
              <YAxis allowDecimals={false} tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
              <Tooltip cursor={{ fill: '#f1f5f9' }} />
              {SERIES.map((s, i) => (
                <Bar key={s.clave} dataKey={s.clave} name={s.nombre} stackId="m" fill={s.color} stroke="#fff" strokeWidth={1} maxBarSize={48} radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : undefined} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </TarjetaGrafico>

        {datos.granularidad === 'mes' && datos.estudiosPorPeriodo.length > 0 && (
          <TarjetaGrafico
            ancho
            pregunta="¿Qué turnos de estudios se dieron cada mes?"
            muestra="Turnos reservados (sin cancelados) de cada estudio en cada mes; cuanto más oscuro el casillero, más turnos. Son turnos, no estudios cargados: sirve para ver la demanda."
            sirve="Detectar qué estudios crecen o bajan en cada época del año, para planificar equipos, técnicos y vacaciones."
          >
            <TablaEstudiosPorMes datos={datos} etiquetas={etiquetasTurnos} />
          </TarjetaGrafico>
        )}

        <figure className="card grafico grafico--ancho">
          <figcaption><h3>Informes atrasados</h3></figcaption>
          <p className="texto-suave">Al día de hoy, de cualquier fecha: realizados hace más de {HORAS_SIN_INFORME} hs sin informe, e informados hace más de {DIAS_SIN_ENTREGAR} días sin entregar.</p>
          {!atrasados.length ? <SinDatos texto="✅ No hay informes atrasados." /> : (
            <div className="tabla-scroll">
              <table className="tabla tabla--compacta tabla-atrasados">
                <thead><tr><th scope="col">Paciente</th><th scope="col">Estudio</th><th scope="col">Fecha</th><th scope="col">Situación</th><th scope="col">Demora</th></tr></thead>
                <tbody>
                  {atrasados.slice(0, 30).map((a) => (
                    <tr key={a.id} className={a.motivo === 'sinInforme' ? 'tabla-atrasados--rojo' : ''}>
                      <td>{a.pacienteNombre}</td>
                      <td>{a.tipo}</td>
                      <td>{fechaConDia(a.fecha)}</td>
                      <td><Link to={`/intranet/estudios?estado=${a.motivo === 'sinInforme' ? 'REALIZADO' : 'INFORMADO'}`}>{a.motivo === 'sinInforme' ? 'Sin informe' : 'Sin entregar'}</Link></td>
                      <td><strong>{a.motivo === 'sinInforme' ? `${a.demora} hs` : `${a.demora} días`}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {atrasados.length > 30 && <p className="texto-suave">y {atrasados.length - 30} más.</p>}
            </div>
          )}
        </figure>
      </div>
    </div>
  );
}
