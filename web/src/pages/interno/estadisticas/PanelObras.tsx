import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ResultadoEstadisticas } from '../../../api/funciones';
import { ESTADO_TURNO_ESTILO } from '../../../config/constants';
import { BarrasPorEstado, BarrasSimples, C, ResaltarPendientes, SinDatos, TarjetaGrafico } from './graficos';

type Cobertura = ResultadoEstadisticas['porCobertura'][number];

const esPami = (nombre: string) => /\bpami\b/i.test(nombre);
const GRUPOS = ['PAMI', 'Otras obras sociales', 'Particular'] as const;
type Grupo = (typeof GRUPOS)[number];
const grupoDe = (nombre: string): Grupo => (nombre === 'Particular' ? 'Particular' : esPami(nombre) ? 'PAMI' : 'Otras obras sociales');

/** Colores fijos para los íconos: cada obra social conserva el suyo (se elige por su nombre, no por su puesto). */
const TONOS = ['#1d4ed8', '#0f766e', '#7c3aed', '#c2410c', '#be185d', '#0e7490', '#4d7c0f', '#9333ea', '#b45309', '#334155'];
function tonoDe(nombre: string): string {
  if (esPami(nombre)) return '#0369a1';
  if (nombre === 'Particular') return '#15803d';
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONOS[h % TONOS.length];
}
function inicialesDe(nombre: string): string {
  if (nombre === 'Particular') return '$';
  const palabras = nombre.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  if (palabras.length === 1) return palabras[0].slice(0, 2).toUpperCase();
  return (palabras[0][0] + palabras[1][0]).toUpperCase();
}

/** Ícono de la cobertura: sus iniciales en un círculo de color fijo. */
export function IconoCobertura({ nombre, grande = false }: { nombre: string; grande?: boolean }) {
  return (
    <span className={`icono-cobertura${grande ? ' icono-cobertura--grande' : ''}`} style={{ background: tonoDe(nombre) }} aria-hidden="true">
      {inicialesDe(nombre)}
    </span>
  );
}

interface Resumen { nombre: string; pacientes: number; agendados: number; atendidos: number; pendientes: number; ausentes: number; estudios: number }

function sumar(nombre: string, filas: Cobertura[]): Resumen {
  return filas.reduce<Resumen>((s, c) => ({
    nombre,
    pacientes: s.pacientes + c.pacientes,
    agendados: s.agendados + c.agendados,
    atendidos: s.atendidos + c.atendidos,
    pendientes: s.pendientes + c.pendientes,
    ausentes: s.ausentes + c.ausentes,
    estudios: s.estudios + c.estudios,
  }), { nombre, pacientes: 0, agendados: 0, atendidos: 0, pendientes: 0, ausentes: 0, estudios: 0 });
}

const ausentismo = (r: { atendidos: number; ausentes: number }) =>
  r.atendidos + r.ausentes > 0 ? `${Math.round((r.ausentes / (r.atendidos + r.ausentes)) * 100)} %` : '—';

function TarjetaCobertura({ r, totalPacientes }: { r: Resumen; totalPacientes: number }) {
  const parte = totalPacientes ? Math.round((r.pacientes / totalPacientes) * 100) : 0;
  return (
    <div className="tarjeta-cobertura" style={{ borderTopColor: tonoDe(r.nombre) }}>
      <div className="tarjeta-cobertura__cabeza">
        <IconoCobertura nombre={r.nombre} grande />
        <div>
          <strong>{r.nombre}</strong>
          <span className="texto-suave">{r.pacientes} {r.pacientes === 1 ? 'paciente' : 'pacientes'} · {parte} % del total</span>
        </div>
      </div>
      <div className="tarjeta-cobertura__barra" aria-hidden="true"><span style={{ width: `${parte}%`, background: tonoDe(r.nombre) }} /></div>
      <dl className="tarjeta-cobertura__datos">
        <div><dt>Turnos</dt><dd>{r.agendados}</dd></div>
        <div><dt>Atendidos</dt><dd style={{ color: ESTADO_TURNO_ESTILO.ATENDIDO.color }}>{r.atendidos}</dd></div>
        <div><dt>Pendientes</dt><dd style={{ color: r.pendientes ? '#c2410c' : undefined }}>{r.pendientes}</dd></div>
        <div><dt>Estudios</dt><dd>{r.estudios}</dd></div>
        <div><dt>Ausentismo</dt><dd>{ausentismo(r)}</dd></div>
      </dl>
    </div>
  );
}

export function PanelObras({ datos }: { datos: ResultadoEstadisticas }) {
  const filas = datos.porCobertura;
  if (!filas.length) return <SinDatos texto="No hay turnos en este período." />;
  const totalPacientes = filas.reduce((s, c) => s + c.pacientes, 0);
  const grupos = GRUPOS.map((g) => sumar(g, filas.filter((c) => grupoDe(c.nombre) === g))).filter((g) => g.agendados > 0);
  const obras = filas.filter((c) => c.nombre !== 'Particular').sort((a, b) => b.pacientes - a.pacientes || b.agendados - a.agendados);
  const comparativa = grupos.map((g) => ({ nombre: g.nombre, Pacientes: g.pacientes, Atendidos: g.atendidos, Estudios: g.estudios }));
  const SERIES = [
    { clave: 'Pacientes', color: '#0f766e' },
    { clave: 'Atendidos', color: C.atendidos },
    { clave: 'Estudios', color: C.ausentes },
  ];

  return (
    <div className="graficos">
      <TarjetaGrafico
        ancho
        pregunta="PAMI frente a las demás obras sociales"
        muestra="Los pacientes del período en tres grupos: PAMI, el resto de las obras sociales juntas y particulares. Pacientes = personas distintas; Estudios = turnos atendidos que no son consulta."
        sirve="Saber cuánto depende el centro de PAMI y cuánto aportan las demás coberturas y los particulares."
        tabla={{ columnas: ['Grupo', 'Pacientes', 'Turnos', 'Atendidos', 'Pendientes', 'Estudios', 'Ausentismo'], filas: grupos.map((g) => [g.nombre, g.pacientes, g.agendados, g.atendidos, g.pendientes, g.estudios, ausentismo(g)]) }}
      >
        <div className="tarjetas-cobertura tarjetas-cobertura--grupos">
          {grupos.map((g) => <TarjetaCobertura key={g.nombre} r={g} totalPacientes={totalPacientes} />)}
        </div>
        <ul className="leyenda" aria-label="Referencias de colores">
          {SERIES.map((s) => <li key={s.clave}><span className="cuadro" style={{ background: s.color }} />{s.clave}</li>)}
        </ul>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={comparativa} margin={{ top: 20, right: 8, left: 0, bottom: 0 }} barGap={4} barCategoryGap="28%">
            <CartesianGrid stroke={C.grilla} vertical={false} />
            <XAxis dataKey="nombre" tick={{ fill: C.texto, fontSize: 13 }} tickLine={false} axisLine={{ stroke: C.grilla }} />
            <YAxis allowDecimals={false} tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
            <Tooltip cursor={{ fill: '#f1f5f9' }} />
            {SERIES.map((s) => (
              <Bar key={s.clave} dataKey={s.clave} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36}>
                <LabelList dataKey={s.clave} position="top" style={{ fill: C.texto, fontSize: 12, fontWeight: 700 }} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </TarjetaGrafico>

      {obras.length > 0 && (
        <figure className="card grafico grafico--ancho">
          <figcaption><h3>Obras sociales, una por una</h3></figcaption>
          <p className="texto-suave">Ordenadas por cantidad de pacientes. La barrita muestra qué parte de todos los pacientes del período tiene cada una.</p>
          <div className="tarjetas-cobertura">
            {obras.map((c) => <TarjetaCobertura key={c.nombre} r={c} totalPacientes={totalPacientes} />)}
          </div>
        </figure>
      )}

      <BarrasSimples
        pregunta="¿Qué obras sociales tienen más pacientes?"
        muestra="Pacientes distintos de cada cobertura con turno en el período (cada persona cuenta una vez)."
        sirve="Saber con qué obras sociales conviene mantener convenios y difundir."
        datos={filas.map((c) => ({ nombre: c.nombre, valor: c.pacientes })).sort((a, b) => b.valor - a.valor)}
        horizontal
      />
      <BarrasSimples
        pregunta="¿Cuántos estudios se hicieron por obra social?"
        muestra="Turnos atendidos que no son consulta, según la cobertura del paciente."
        sirve="Ver qué coberturas usan más estudios, para revisar autorizaciones y aranceles."
        datos={filas.map((c) => ({ nombre: c.nombre, valor: c.estudios })).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor)}
        horizontal
      />
      <TarjetaGrafico
        ancho
        pregunta="¿Qué obras sociales tienen pacientes por atender?"
        muestra="Una barra por cobertura, primero las que tienen más turnos pendientes (en naranja). En azul, los ya atendidos."
        sirve="Ver qué falta atender de cada obra social y tener a mano órdenes y autorizaciones."
        tabla={{ columnas: ['Cobertura', 'Turnos', 'Atendidos', 'Pendientes', 'Ausentes'], filas: filas.map((c) => [c.nombre, c.agendados, c.atendidos, c.pendientes, c.ausentes]) }}
        pie={<ResaltarPendientes filas={filas} />}
      >
        <BarrasPorEstado datos={filas.slice(0, 12)} nombrePendientes="Pendientes" />
      </TarjetaGrafico>
    </div>
  );
}
