import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ResultadoEstadisticas } from '../../../api/funciones';
import { pesos } from '../../../lib/texto';
import { BarrasPorEstado, BarrasSimples, C, SinDatos, TarjetaGrafico } from './graficos';

/** Colores fijos por orden de profesional (nunca se reciclan: del 7.º en adelante, gris). */
const COLORES_PROFESIONAL = [C.atendidos, C.pendientes, C.ausentes, '#16a34a', '#0e7490', '#be185d'];
const colorDe = (i: number) => COLORES_PROFESIONAL[i] ?? '#94a3b8';

export function PanelProfesionales({ datos, etiqueta }: { datos: ResultadoEstadisticas; etiqueta: (periodo: string) => string }) {
  const profesionales = datos.porProfesional.filter((p) => p.agendados > 0);
  if (!profesionales.length) return <SinDatos texto="No hay turnos de profesionales en este período." />;
  const ocupacion = new Map(datos.ocupacion.map((o) => [o.medicoId, o.porcentaje]));
  const evolucion = datos.evolucion.map((e, i) => {
    const fila: Record<string, string | number> = { etiqueta: etiqueta(e.periodo) };
    for (const p of datos.evolucionPorProfesional) fila[p.medicoId] = p.valores[i] ?? 0;
    return fila;
  });
  const conAusentismo = profesionales.filter((p) => p.tasaAusentismo !== null);

  return (
    <div className="graficos">
      <figure className="card grafico grafico--ancho">
        <figcaption><h3>Comparativo por profesional</h3></figcaption>
        <div className="tabla-scroll">
          <table className="tabla tabla--compacta">
            <thead>
              <tr>
                <th scope="col">Profesional</th><th scope="col">Turnos</th><th scope="col">Atendidos</th><th scope="col">Pendientes</th>
                <th scope="col" title="Ausentes sobre los turnos cerrados (atendidos + ausentes)">Ausentismo</th>
                <th scope="col" title="Turnos atendidos que no son consulta">Estudios</th>
                <th scope="col" title="Turnos reservados sobre los horarios que ofrece su agenda">Ocupación</th>
                <th scope="col">Recaudado</th>
              </tr>
            </thead>
            <tbody>
              {profesionales.map((p) => {
                const oc = ocupacion.get(p.medicoId);
                return (
                  <tr key={p.medicoId}>
                    <th scope="row">{p.nombre}</th>
                    <td>{p.agendados}</td><td>{p.atendidos}</td><td>{p.pendientes}</td>
                    <td>{p.tasaAusentismo === null ? '—' : `${p.tasaAusentismo.toLocaleString('es-AR')} %`}</td>
                    <td>{p.estudios}</td>
                    <td>{oc === null || oc === undefined ? '—' : `${oc.toLocaleString('es-AR')} %`}</td>
                    <td>{pesos(p.recaudado)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </figure>

      <TarjetaGrafico
        pregunta="¿Cuántos pacientes atendió cada profesional?"
        muestra="Una barra por profesional con sus turnos del período (sin cancelados): atendidos, pendientes y ausentes."
        sirve="Ver quién tiene más demanda y repartir mejor los turnos."
        tabla={{ columnas: ['Profesional', 'Turnos', 'Atendidos', 'Pendientes', 'Ausentes'], filas: profesionales.map((p) => [p.nombre, p.agendados, p.atendidos, p.pendientes, p.ausentes]) }}
      >
        <BarrasPorEstado datos={profesionales} nombrePendientes="Pendientes" />
      </TarjetaGrafico>

      <BarrasSimples
        pregunta="¿Cuántos estudios hizo cada profesional?"
        muestra="Turnos atendidos que no son consulta (ECG, Holter, MAPA, ecografías, ergometrías...)."
        sirve="Medir la carga de estudios de cada profesional."
        datos={profesionales.map((p) => ({ nombre: p.nombre, valor: p.estudios })).sort((a, b) => b.valor - a.valor)}
        horizontal
      />

      {conAusentismo.length > 0 && (
        <BarrasSimples
          pregunta="¿Qué ausentismo tiene cada profesional?"
          muestra="Porcentaje de pacientes que no vinieron ni avisaron, sobre los turnos ya cerrados de cada profesional."
          sirve="Si un profesional tiene mucho ausentismo, conviene reforzar los recordatorios de sus turnos."
          datos={conAusentismo.map((p) => ({ nombre: p.nombre, valor: p.tasaAusentismo ?? 0 })).sort((a, b) => b.valor - a.valor)}
          formato={(v) => `${v.toLocaleString('es-AR')} %`}
          horizontal
        />
      )}

      <TarjetaGrafico
        ancho
        pregunta="¿Cómo evoluciona la actividad de cada profesional?"
        muestra={`Pacientes atendidos por cada profesional en cada ${datos.granularidad === 'mes' ? 'mes' : 'día'}. Una línea por profesional.`}
        sirve="Ver tendencias: quién crece, quién baja y en qué épocas."
        tabla={{
          columnas: [datos.granularidad === 'mes' ? 'Mes' : 'Día', ...datos.evolucionPorProfesional.map((p) => p.nombre)],
          filas: evolucion.map((f) => [String(f.etiqueta), ...datos.evolucionPorProfesional.map((p) => Number(f[p.medicoId]))]),
        }}
      >
        <ul className="leyenda" aria-label="Referencias de colores">
          {datos.evolucionPorProfesional.map((p, i) => <li key={p.medicoId}><span className="cuadro" style={{ background: colorDe(i) }} />{p.nombre}</li>)}
        </ul>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={evolucion} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={C.grilla} vertical={false} />
            <XAxis dataKey="etiqueta" tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={{ stroke: C.grilla }} minTickGap={16} />
            <YAxis allowDecimals={false} tick={{ fill: C.textoSuave, fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
            <Tooltip cursor={{ stroke: '#94a3b8', strokeDasharray: '4 4' }} />
            {datos.evolucionPorProfesional.map((p, i) => (
              <Line key={p.medicoId} type="monotone" dataKey={p.medicoId} name={p.nombre} stroke={colorDe(i)} strokeWidth={2}
                dot={evolucion.length <= 31 ? { r: 3, strokeWidth: 2, fill: '#fff' } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </TarjetaGrafico>
    </div>
  );
}
