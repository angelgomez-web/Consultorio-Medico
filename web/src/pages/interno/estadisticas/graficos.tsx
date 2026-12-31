import type { CSSProperties, ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Desglose, ResultadoEstadisticas } from '../../../api/funciones';
import { ESTADO_TURNO_ESTILO } from '../../../config/constants';

/** Gráficos y tarjetas que comparten las vistas de Estadísticas. */
export interface FilaEstudio extends Desglose { nombre: string }

// Paleta validada (skill dataviz). El mismo estado tiene siempre el mismo color en todos los gráficos.
export const C = {
  // Los mismos colores que los estados de los turnos en Inicio y Turnos (config/constants).
  atendidos: ESTADO_TURNO_ESTILO.ATENDIDO.border,
  pendientes: ESTADO_TURNO_ESTILO.PENDIENTE.border,
  ausentes: ESTADO_TURNO_ESTILO.AUSENTE.border,
  cancelados: ESTADO_TURNO_ESTILO.CANCELADO.border,
  unaSerie: '#257de0',
  texto: '#191919',
  textoSuave: '#666666',
  grilla: '#e5e7eb',
};
// Escala secuencial azul para la tabla estudio × mes (de "pocos" a "muchos").
export const RAMPA = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ======================= Componentes de gráficos =======================

export function Leyenda({ nombrePendientes = 'Pendientes', conCancelados = false }: { nombrePendientes?: string; conCancelados?: boolean }) {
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

export function TooltipEstados({ active, payload, label, claveTitulo, nombrePendientes }: TooltipProps) {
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
export function BarrasPorEstado({ datos, nombrePendientes }: { datos: FilaEstudio[]; nombrePendientes: string }) {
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
export function TablaEstudiosPorMes({ datos, etiquetas }: { datos: ResultadoEstadisticas; etiquetas: string[] }) {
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
export function pesosCorto(v: number): string {
  if (v >= 1_000_000) return `$ ${(Math.round(v / 100_000) / 10).toLocaleString('es-AR')} M`;
  if (v >= 1000) return `$ ${Math.round(v / 1000).toLocaleString('es-AR')} mil`;
  return `$ ${v}`;
}

/** Nombra las coberturas que todavía tienen turnos por atender. */
export function ResaltarPendientes({ filas, cuando = '' }: { filas: FilaEstudio[]; cuando?: string }) {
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

export function Numero({ titulo, valor, color = '#0f172a', nota }: { titulo: string; valor: number | string; color?: string; nota?: string }) {
  return (
    <div className="numero" style={{ borderTopColor: color }}>
      <span className="numero__titulo">{titulo}</span>
      <span className="numero__valor" style={{ color }}>{valor}</span>
      {nota && <span className="numero__nota">{nota}</span>}
    </div>
  );
}

export function Kpi({ titulo, valor, anterior, formato, explicacion, menorEsMejor = false }: {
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

export function TarjetaGrafico({ pregunta, muestra, sirve, children, tabla, pie, ancho = false, plano = false }: {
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
export function BarrasSimples({ pregunta, muestra, sirve, datos, horizontal = false, formato = String }: {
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


// ======================= Indicadores con comparación =======================

export type Tendencia = { texto: string; bueno: boolean | null } | null;

/**
 * Variación contra el período anterior. Cantidades: en % (si antes había algo).
 * Porcentajes: en puntos. Días: en días. null = no hay datos para comparar.
 */
export function variacion(actual: number | null, anterior: number | null | undefined, tipo: 'cantidad' | 'porcentaje' | 'dias', menorEsMejor = false): Tendencia {
  if (actual === null || anterior === null || anterior === undefined) return null;
  if (actual === anterior) return { texto: '= igual que el período anterior', bueno: null };
  const sube = actual > anterior;
  const bueno = menorEsMejor ? !sube : sube;
  const flecha = sube ? '▲' : '▼';
  const num = (v: number) => (Math.round(v * 10) / 10).toLocaleString('es-AR');
  if (tipo === 'cantidad') {
    if (anterior === 0) return { texto: `${flecha} antes no había (${num(actual)} ahora)`, bueno };
    return { texto: `${flecha} ${num(Math.abs(((actual - anterior) / anterior) * 100))} % vs. período anterior (${num(anterior)})`, bueno };
  }
  if (tipo === 'porcentaje') return { texto: `${flecha} ${num(Math.abs(actual - anterior))} pts vs. período anterior (${num(anterior)} %)`, bueno };
  return { texto: `${flecha} ${num(Math.abs(actual - anterior))} días vs. período anterior (${num(anterior)})`, bueno };
}

/**
 * Tarjeta de indicador: ícono, número grande, variación y ayuda (ⓘ al pasar el mouse).
 * Si tiene destino, toda la tarjeta lleva al detalle.
 */
export function Indicador({ titulo, valor, icono, color, tendencia, comparable = true, nota, ayuda, alTocar }: {
  titulo: string;
  valor: string | number;
  icono: string;
  color: string;
  tendencia?: Tendencia;
  /** false: el indicador no tiene comparación posible (no muestra "sin datos"). */
  comparable?: boolean;
  nota?: string;
  ayuda: string;
  alTocar?: () => void;
}) {
  const contenido = (
    <>
      <span className="indicador__cabeza">
        <span className="indicador__icono" aria-hidden="true">{icono}</span>
        <span className="indicador__titulo">{titulo}</span>
        <span className="indicador__ayuda" aria-hidden="true" title={ayuda}>ⓘ</span>
      </span>
      <span className="indicador__valor">{valor}</span>
      {tendencia ? (
        <span className={`indicador__tendencia${tendencia.bueno === true ? ' indicador__tendencia--bien' : tendencia.bueno === false ? ' indicador__tendencia--mal' : ''}`}>{tendencia.texto}</span>
      ) : comparable ? <span className="indicador__tendencia">Sin datos para comparar</span> : null}
      {nota && <span className="indicador__nota">{nota}</span>}
      <span className="sr-only">. {ayuda}</span>
    </>
  );
  const estilo = { '--color': color } as CSSProperties;
  return alTocar
    ? <button type="button" className="indicador" style={estilo} title={ayuda} onClick={alTocar}>{contenido}<span className="indicador__ver" aria-hidden="true">Ver detalle →</span></button>
    : <div className="indicador" style={estilo} title={ayuda}>{contenido}</div>;
}

// ======================= Línea de tiempo y anillo =======================

/** Evolución de turnos: una línea por resultado (atendidos, pendientes, ausentes). */
export function LineaTurnos({ datos }: { datos: (Desglose & { etiqueta: string; etiquetaLarga: string })[] }) {
  const series = [
    { clave: 'atendidos', nombre: 'Atendidos', color: C.atendidos },
    { clave: 'pendientes', nombre: 'Pendientes', color: C.pendientes },
    { clave: 'ausentes', nombre: 'Ausentes', color: C.ausentes },
  ] as const;
  return (
    <>
      <ul className="leyenda" aria-label="Referencias de colores">
        {series.map((s) => <li key={s.clave}><span className="cuadro" style={{ background: s.color }} />{s.nombre}</li>)}
      </ul>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={datos} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="relleno-atendidos" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.atendidos} stopOpacity={0.22} />
              <stop offset="100%" stopColor={C.atendidos} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={C.grilla} vertical={false} />
          <XAxis dataKey="etiqueta" tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={{ stroke: C.grilla }} minTickGap={16} />
          <YAxis allowDecimals={false} tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
          <Tooltip labelFormatter={(_l, p) => p?.[0]?.payload?.etiquetaLarga ?? ''} cursor={{ stroke: '#94a3b8', strokeDasharray: '4 4' }} />
          {series.map((s) => (
            <Area key={s.clave} type="monotone" dataKey={s.clave} name={s.nombre} stroke={s.color} strokeWidth={2}
              fill={s.clave === 'atendidos' ? 'url(#relleno-atendidos)' : 'transparent'}
              dot={datos.length <= 31 ? { r: 3, strokeWidth: 2, fill: '#fff' } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </>
  );
}

/** Anillo de partes de un total, con el total al centro y cantidades y % en la leyenda. */
export function Anillo({ partes, etiquetaTotal = 'Total' }: { partes: { nombre: string; valor: number; color: string }[]; etiquetaTotal?: string }) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (total === 0) return <p className="vacio">Sin datos en este período.</p>;
  const visibles = partes.filter((p) => p.valor > 0);
  return (
    <div className="anillo">
      <div className="anillo__grafico">
        <ResponsiveContainer width="100%" height={200}>
          <PieChart>
            <Pie data={visibles} dataKey="valor" nameKey="nombre" innerRadius="62%" outerRadius="92%" paddingAngle={visibles.length > 1 ? 2 : 0} stroke="#fff" strokeWidth={2} startAngle={90} endAngle={-270}>
              {visibles.map((p) => <Cell key={p.nombre} fill={p.color} />)}
            </Pie>
            <Tooltip formatter={(v, n) => [`${v} (${Math.round((Number(v) / total) * 100)} %)`, n]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="anillo__centro" aria-hidden="true"><strong>{total}</strong><span>{etiquetaTotal}</span></div>
      </div>
      <ul className="anillo__leyenda">
        {partes.map((p) => (
          <li key={p.nombre}><span className="cuadro" style={{ background: p.color }} />{p.nombre}<strong>{p.valor}</strong><span className="texto-suave">{Math.round((p.valor / total) * 100)} %</span></li>
        ))}
      </ul>
    </div>
  );
}

/** Barras apiladas horizontales con cualquier conjunto de series (ej.: etapas de los estudios). */
export function BarrasApiladas({ datos, series, ancho = 180 }: {
  datos: ({ nombre: string; total: number } & Record<string, number | string>)[];
  series: { clave: string; nombre: string; color: string }[];
  ancho?: number;
}) {
  return (
    <>
      <ul className="leyenda" aria-label="Referencias de colores">
        {series.map((s) => <li key={s.clave}><span className="cuadro" style={{ background: s.color }} />{s.nombre}</li>)}
      </ul>
      <ResponsiveContainer width="100%" height={Math.max(140, datos.length * 38 + 10)}>
        <BarChart data={datos} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide allowDecimals={false} domain={[0, (max: number) => Math.max(1, max)]} />
          <YAxis type="category" dataKey="nombre" width={ancho} tick={{ fill: C.texto, fontSize: 13 }} tickLine={false} axisLine={false} interval={0} />
          <Tooltip cursor={{ fill: '#f1f5f9' }} />
          {series.map((s, i) => (
            <Bar key={s.clave} dataKey={s.clave} name={s.nombre} stackId="a" fill={s.color} stroke="#fff" strokeWidth={1} maxBarSize={24} radius={i === series.length - 1 ? [0, 4, 4, 0] : undefined}>
              {i === series.length - 1 && <LabelList dataKey="total" position="right" style={{ fill: C.texto, fontSize: 13, fontWeight: 700 }} />}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

/** Un mensaje claro cuando no hay nada que mostrar (en vez de un gráfico vacío). */
export function SinDatos({ texto = 'Sin datos en este período.' }: { texto?: string }) {
  return <p className="vacio">{texto}</p>;
}
