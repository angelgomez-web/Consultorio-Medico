import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { pacientesAtendidosAntes, turnosEntre } from '../../api/datos';
import { useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Modal } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { fechaCorta, hoyLocal } from '../../lib/fechas';
import { ahoraLocal } from '../../logic/fechas';
import {
  atendidosEnElTiempo, estudiosMasHechos, estudiosRealizados, nombreCobertura, numeros, PERIODOS, pacientesAtendidos, periodoAnterior,
  rangoNumeros, rankingCoberturas, recortarAnterior, TEXTO_PERIODO, textoComparacion, textoRango,
  type Periodo, type Rango, type TurnoEstadistica,
} from '../../logic/estadisticasSimples';

/** Un color principal (la marca) y grises. */
const AZUL = '#2e3092';
const GRIS = '#64748b';
const GRIS_LINEA = '#e5e7eb';
const SIN_DATOS = 'Todavía no hay datos en este período.';
/** Cuántas barras se muestran antes de agrupar el resto en "y N más". */
const MAX_BARRAS = 8;

type Paciente = { id: string; nombre: string; fecha: string };
interface Lista { titulo: string; contenido: ReactNode }

/** Turnos de un período (de todo el centro o de un profesional). Lo que piden varias partes de la pantalla se consulta una vez. */
function useTurnos(r: Rango, medicoId: string) {
  return useQuery({
    queryKey: ['estadisticas-turnos', r.desde, r.hasta, medicoId],
    queryFn: () => turnosEntre(r.desde, r.hasta, medicoId || undefined) as Promise<TurnoEstadistica[]>,
    staleTime: 2 * 60_000,
  });
}

/** Pacientes nuevos: atendidos en el período y nunca antes (con ese profesional, si se filtra por uno). */
function useNuevos(atendidos: Paciente[], desde: string, medicoId: string, listo: boolean) {
  const ids = atendidos.map((p) => p.id);
  const { data: yaVinieron, isLoading } = useQuery({
    queryKey: ['estadisticas-ya-vinieron', desde, medicoId, ids.join(',')],
    queryFn: () => pacientesAtendidosAntes(ids, desde, medicoId || undefined),
    enabled: listo && ids.length > 0,
    staleTime: 5 * 60_000,
  });
  if (!listo || (ids.length > 0 && (isLoading || !yaVinieron))) return null;
  return yaVinieron ? atendidos.filter((p) => !yaVinieron.has(p.id)) : [];
}

export function Estadisticas() {
  const { rol } = useUsuario();
  const esAdmin = rol === 'ADMIN';
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  // Filtro por profesional: solo administración. Al médico la base le devuelve únicamente lo suyo.
  const [medicoId, setMedicoId] = useState('');
  const { data: medicos = [] } = useMedicos();
  const [lista, setLista] = useState<Lista | null>(null);

  const hoy = hoyLocal();
  const rango = rangoNumeros(periodo, hoy);
  const anterior = periodoAnterior(periodo, hoy);
  const filtro = esAdmin ? medicoId : '';
  const actual = useTurnos(rango, filtro);
  const previo = useTurnos(anterior, filtro);
  const turnos = actual.data ?? [];
  const turnosPrevios = recortarAnterior(previo.data ?? [], periodo, ahoraLocal().minutos);
  const nombreMedico = medicos.find((m) => m.id === filtro)?.nombre;

  return (
    <div className="pagina estad">
      <div className="pagina__cabecera estad__cabecera">
        <div>
          <h2>Estadísticas</h2>
          <p className="texto-suave">{rol === 'MEDICO' ? 'Tus pacientes.' : nombreMedico ? `Pacientes de ${nombreMedico}.` : 'Todo el centro.'} Tocá un número o una barra para ver la lista.</p>
        </div>
        {esAdmin && (
          <label className="estad__medico">
            <span className="sr-only">Profesional</span>
            <select value={medicoId} onChange={(e) => setMedicoId(e.target.value)}>
              <option value="">Todos los profesionales</option>
              {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="estad__periodo">
        <div className="chips" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p} type="button" className={`chip${p === periodo ? ' chip--activo' : ''}`} aria-pressed={p === periodo} onClick={() => setPeriodo(p)}>
              {TEXTO_PERIODO[p]}
            </button>
          ))}
        </div>
        <p className="estad__fechas">{textoRango(rango)} · comparado con {textoRango(anterior)}{periodo === 'hoy' ? ' hasta esta hora' : ''}</p>
      </div>

      {actual.error || previo.error ? <Aviso tipo="error">{mensajeError(actual.error || previo.error)}</Aviso> : (
        <>
          <Numeros turnos={turnos} previos={turnosPrevios} periodo={periodo} rango={rango} anterior={anterior} medicoId={filtro}
            cargando={actual.isLoading || previo.isLoading} abrir={setLista} />
          <section className="estad__bloque">
            <h3>Turnos atendidos en el tiempo</h3>
            <Contenido cargando={actual.isLoading} vacio={!numeros(turnos).atendidos.length}>
              <Linea datos={atendidosEnElTiempo(turnos, periodo, rango)} periodo={periodo} hoy={hoy} />
            </Contenido>
          </section>
          <div className="estad__grilla">
            <EstudiosPorTipo turnos={turnos} cargando={actual.isLoading} rango={rango} abrir={setLista} />
            <Coberturas turnos={turnos} cargando={actual.isLoading} rango={rango} abrir={setLista} />
          </div>
        </>
      )}

      <Modal titulo={lista?.titulo ?? ''} abierto={!!lista} alCerrar={() => setLista(null)} ancho={620}>
        {lista?.contenido}
      </Modal>
    </div>
  );
}

function Contenido({ cargando, vacio, children }: { cargando: boolean; vacio: boolean; children: ReactNode }) {
  if (cargando) return <p className="estad__vacio">Cargando…</p>;
  if (vacio) return <p className="estad__vacio">{SIN_DATOS}</p>;
  return <>{children}</>;
}

// ---------- Números ----------

function Numeros({ turnos, previos, periodo, rango, anterior, medicoId, cargando, abrir }: {
  turnos: TurnoEstadistica[]; previos: TurnoEstadistica[]; periodo: Periodo; rango: Rango; anterior: Rango; medicoId: string; cargando: boolean; abrir: (l: Lista) => void;
}) {
  const n = numeros(turnos), np = numeros(previos);
  const nuevos = useNuevos(pacientesAtendidos(turnos), rango.desde, medicoId, !cargando);
  const nuevosPrevios = useNuevos(pacientesAtendidos(previos), anterior.desde, medicoId, !cargando);
  const estudios = estudiosRealizados(turnos);
  const cuando = textoRango(rango);

  const cifras: { titulo: string; valor: number | null; antes: number | null; lista: ReactNode }[] = [
    { titulo: 'Turnos atendidos', valor: n.atendidos.length, antes: np.atendidos.length, lista: <ListaTurnos turnos={n.atendidos} /> },
    { titulo: 'Pacientes nuevos', valor: nuevos?.length ?? null, antes: nuevosPrevios?.length ?? null, lista: <ListaPacientes pacientes={nuevos ?? []} /> },
    { titulo: 'Ausencias', valor: n.ausentes.length, antes: np.ausentes.length, lista: <ListaTurnos turnos={n.ausentes} /> },
    { titulo: 'Estudios realizados', valor: estudios.length, antes: estudiosRealizados(previos).length, lista: <ListaTurnos turnos={estudios} /> },
  ];

  return (
    <div className="estad__numeros">
      {cifras.map((c) => {
        const listo = !cargando && c.valor !== null;
        return (
          <button key={c.titulo} type="button" className="estad__numero" disabled={!listo}
            onClick={() => abrir({ titulo: `${c.titulo} · ${cuando}`, contenido: c.lista })}>
            <span className="estad__numero-titulo">{c.titulo}</span>
            <span className="estad__numero-valor">{listo ? c.valor : '…'}</span>
            <span className="estad__numero-comparacion">{listo && c.antes !== null ? textoComparacion(c.valor!, c.antes, periodo) : ' '}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Gráficos ----------

function Linea({ datos: serie, periodo, hoy }: { datos: { clave: string; etiqueta: string; valor: number }[]; periodo: Periodo; hoy: string }) {
  // Lo que todavía no pasó queda sin valor (la línea se corta en hoy), para que no parezca una caída a cero.
  const ahora = periodo === 'hoy' ? ahoraLocal().minutos : 0;
  const futuro = (clave: string) => periodo === 'hoy' ? Number(clave) * 60 > ahora : periodo === 'anio' ? clave > hoy.slice(0, 7) : clave > hoy;
  const datos = serie.map((d) => ({ ...d, valor: futuro(d.clave) ? null : d.valor }));
  const total = serie.reduce((s, d) => s + d.valor, 0);
  const max = serie.reduce((m, d, i) => (d.valor > serie[m].valor ? i : m), 0);
  // Con pocos puntos se ven todos los valores; con muchos (los días del mes), solo el máximo, para que no se encimen.
  const todos = datos.length <= 16;
  const nombreTramo = periodo === 'hoy' ? 'la hora' : periodo === 'anio' ? 'el mes' : 'el día';
  const c = serie[max].clave;
  const cuandoMax = periodo === 'hoy' ? `${c} h` : periodo === 'anio' ? textoRango({ desde: `${c}-01`, hasta: `${c}-28` }).replace(/^1 al 28 de /, '') : textoRango({ desde: c, hasta: c });
  return (
    <>
      <p className="estad__resumen">
        <strong>{total}</strong> en total · {nombreTramo} con más: <strong>{serie[max].valor}</strong> ({cuandoMax})
      </p>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={datos} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRIS_LINEA} vertical={false} />
          <XAxis dataKey="etiqueta" tick={{ fill: GRIS, fontSize: 12 }} tickLine={false} axisLine={{ stroke: GRIS_LINEA }} interval="preserveStartEnd" minTickGap={8} />
          <YAxis allowDecimals={false} tick={{ fill: GRIS, fontSize: 12 }} tickLine={false} axisLine={false} width={30} />
          <Tooltip formatter={(v) => [v, 'Atendidos']} cursor={{ stroke: '#cbd5e1' }} />
          <Line type="linear" dataKey="valor" stroke={AZUL} strokeWidth={2} isAnimationActive={false}
            dot={{ r: 4, fill: AZUL, stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6, fill: AZUL, stroke: '#fff', strokeWidth: 2 }}>
            <LabelList dataKey="valor" content={(p) => {
              const { x, y, value, index } = p as { x?: number | string; y?: number | string; value?: number | string; index?: number };
              if (x == null || y == null || (!todos && index !== max) || (todos && !Number(value))) return null;
              return <text x={Number(x)} y={Number(y) - 10} textAnchor="middle" fill="#0f172a" fontSize={12} fontWeight={700}>{value}</text>;
            }} />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </>
  );
}

function Barras({ datos, alTocar, etiqueta }: { datos: { nombre: string; valor: number }[]; alTocar: (i: number) => void; etiqueta: string }) {
  // Ancho del eje según el nombre más largo, para no desperdiciar lugar en el celular.
  const anchoEje = Math.min(170, Math.max(56, Math.max(...datos.map((d) => d.nombre.length)) * 8 + 16));
  return (
    <ResponsiveContainer width="100%" height={Math.max(100, datos.length * 38)}>
      <BarChart data={datos} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="nombre" width={anchoEje} tick={{ fill: '#0f172a', fontSize: 13 }} tickLine={false} axisLine={false} interval={0} />
        <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [v, etiqueta]} />
        <Bar dataKey="valor" fill={AZUL} radius={[0, 4, 4, 0]} maxBarSize={22} cursor="pointer" isAnimationActive={false} onClick={(_d, i) => alTocar(i)}>
          <LabelList dataKey="valor" position="right" style={{ fill: '#0f172a', fontSize: 13, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function EstudiosPorTipo({ turnos, cargando, rango, abrir }: { turnos: TurnoEstadistica[]; cargando: boolean; rango: Rango; abrir: (l: Lista) => void }) {
  const todos = estudiosMasHechos(turnos, Infinity);
  const visibles = todos.slice(0, MAX_BARRAS);
  return (
    <section className="estad__bloque">
      <h3>Estudios por tipo</h3>
      <p className="estad__ayuda">Turnos atendidos, sin contar consultas.</p>
      <Contenido cargando={cargando} vacio={!todos.length}>
        <Barras etiqueta="Estudios" datos={visibles.map((e) => ({ nombre: e.nombre, valor: e.cantidad }))}
          alTocar={(i) => abrir({ titulo: `${visibles[i].nombre} · ${textoRango(rango)}`, contenido: <ListaTurnos turnos={visibles[i].turnos} /> })} />
        {todos.length > MAX_BARRAS && <p className="estad__ayuda">Y {todos.length - MAX_BARRAS} tipos más, con menos turnos.</p>}
      </Contenido>
    </section>
  );
}

function Coberturas({ turnos, cargando, rango, abrir }: { turnos: TurnoEstadistica[]; cargando: boolean; rango: Rango; abrir: (l: Lista) => void }) {
  const ranking = rankingCoberturas(turnos);
  const visibles = ranking.slice(0, MAX_BARRAS);
  const particulares = ranking.find((c) => c.nombre === 'Particular')?.cantidad ?? 0;
  const conObra = pacientesAtendidos(turnos.filter((t) => t.modalidadPago !== 'Particular')).length;
  return (
    <section className="estad__bloque">
      <h3>Particulares y obras sociales</h3>
      <p className="estad__ayuda">Pacientes atendidos por cobertura.</p>
      <Contenido cargando={cargando} vacio={!ranking.length}>
        <p className="estad__resumen">Particulares: <strong>{particulares}</strong> · Con obra social: <strong>{conObra}</strong></p>
        <Barras etiqueta="Pacientes" datos={visibles.map((c) => ({ nombre: c.nombre, valor: c.cantidad }))}
          alTocar={(i) => abrir({ titulo: `${visibles[i].nombre} · ${textoRango(rango)}`, contenido: <ListaPacientes pacientes={visibles[i].pacientes} /> })} />
        {ranking.length > MAX_BARRAS && <p className="estad__ayuda">Y {ranking.length - MAX_BARRAS} coberturas más, con menos pacientes.</p>}
      </Contenido>
    </section>
  );
}

// ---------- Listas (al tocar un número o una barra) ----------

function ListaTurnos({ turnos }: { turnos: TurnoEstadistica[] }) {
  if (!turnos.length) return <p>{SIN_DATOS}</p>;
  const orden = [...turnos].sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`));
  return (
    <ul className="estad__lista">
      {orden.map((t) => (
        <li key={t.id}>
          <span><Link to={`/intranet/pacientes/${t.pacienteId}/ficha`}>{t.pacienteNombre}</Link><small>{t.motivo || 'Consulta'} · {nombreCobertura(t)}</small></span>
          <span className="estad__lista-dato">{fechaCorta(t.fecha)} {t.hora}</span>
        </li>
      ))}
    </ul>
  );
}

function ListaPacientes({ pacientes }: { pacientes: Paciente[] }) {
  if (!pacientes.length) return <p>{SIN_DATOS}</p>;
  return (
    <ul className="estad__lista">
      {pacientes.map((p) => (
        <li key={p.id}>
          <span><Link to={`/intranet/pacientes/${p.id}/ficha`}>{p.nombre || `DNI ${p.id}`}</Link><small>DNI {p.id}</small></span>
          <span className="estad__lista-dato">{fechaCorta(p.fecha)}</span>
        </li>
      ))}
    </ul>
  );
}
