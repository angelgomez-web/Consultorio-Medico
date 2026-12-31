import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { pacientesAtendidosAntes, turnosEntre } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Modal } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { fechaCorta, hoyLocal } from '../../lib/fechas';
import { pesos } from '../../lib/texto';
import {
  atendidosPorTramo, estudiosMasHechos, nombreCobertura, numeros, OPCIONES_BARRAS, OPCIONES_NUMEROS, OPCIONES_RANKING,
  pacientesAtendidos, rangoNumeros, rangoRanking, rankingCoberturas, TEXTO_BARRAS, TEXTO_NUMEROS, TEXTO_RANKING,
  textoRango, tramosBarras, type Rango, type TurnoEstadistica,
} from '../../logic/estadisticasSimples';

/** Un solo azul para todo (la marca). */
const AZUL = '#2e3092';
const AZUL_CLARO = '#c7d2fe';
const GRIS = '#64748b';

/** Recuerda la última opción que eligió cada usuario en cada bloque. */
function useOpcion<T extends string>(uid: string, bloque: string, opciones: readonly T[], porDefecto: T): [T, (v: T) => void] {
  const clave = `cemecard_estadisticas_${uid}_${bloque}`;
  const [valor, setValor] = useState<T>(() => {
    const guardado = localStorage.getItem(clave) as T | null;
    return guardado && opciones.includes(guardado) ? guardado : porDefecto;
  });
  return [valor, (v: T) => { localStorage.setItem(clave, v); setValor(v); }];
}

/** Turnos de un período. Los bloques que piden el mismo período comparten la consulta (caché). */
function useTurnos(r: Rango) {
  return useQuery({
    queryKey: ['estadisticas-turnos', r.desde, r.hasta],
    queryFn: () => turnosEntre(r.desde, r.hasta) as Promise<TurnoEstadistica[]>,
    staleTime: 2 * 60_000,
  });
}

interface Lista { titulo: string; contenido: ReactNode }

export function Estadisticas() {
  const { usuario, rol } = useUsuario();
  // Cobrado: administración ve todo y cada médico lo suyo (sus consultas ya vienen filtradas). Recepción no.
  const veCobrado = rol === 'ADMIN' || rol === 'MEDICO';
  const [lista, setLista] = useState<Lista | null>(null);

  return (
    <div className="pagina estad">
      <div className="pagina__cabecera">
        <div>
          <h2>Estadísticas</h2>
          <p className="texto-suave">{rol === 'MEDICO' ? 'Tus pacientes.' : 'Todo el centro.'} Tocá un número o una barra para ver la lista.</p>
        </div>
      </div>
      <BloqueNumeros uid={usuario.uid} veCobrado={veCobrado} abrir={setLista} />
      <div className="estad__grilla">
        <BloqueAtendidos uid={usuario.uid} abrir={setLista} />
        <BloqueRanking uid={usuario.uid} abrir={setLista} />
        <BloqueEstudios uid={usuario.uid} abrir={setLista} />
      </div>
      <Modal titulo={lista?.titulo ?? ''} abierto={!!lista} alCerrar={() => setLista(null)} ancho={620}>
        {lista?.contenido}
      </Modal>
    </div>
  );
}

function Bloque({ titulo, rango, filtro, children, ancho = false }: { titulo: string; rango: Rango; filtro: ReactNode; children: ReactNode; ancho?: boolean }) {
  return (
    <section className={`estad__bloque${ancho ? ' estad__bloque--ancho' : ''}`}>
      <div className="estad__cabeza">
        <div>
          <h3>{titulo}</h3>
          <p className="estad__fechas">{textoRango(rango)}</p>
        </div>
        {filtro}
      </div>
      {children}
    </section>
  );
}

function Filtro<T extends string>({ valor, opciones, textos, alCambiar, etiqueta }: { valor: T; opciones: readonly T[]; textos: Record<T, string>; alCambiar: (v: T) => void; etiqueta: string }) {
  return (
    <select className="estad__filtro" value={valor} aria-label={etiqueta} onChange={(e) => alCambiar(e.target.value as T)}>
      {opciones.map((o) => <option key={o} value={o}>{textos[o]}</option>)}
    </select>
  );
}

function Estado({ cargando, error, vacio, children }: { cargando: boolean; error: unknown; vacio: boolean; children: ReactNode }) {
  if (error) return <Aviso tipo="error">{mensajeError(error)}</Aviso>;
  if (cargando) return <p className="estad__vacio">Cargando…</p>;
  if (vacio) return <p className="estad__vacio">Todavía no hay datos.</p>;
  return <>{children}</>;
}

// ---------- Listas (al tocar un número o una barra) ----------

function ListaTurnos({ turnos, conMonto = false }: { turnos: TurnoEstadistica[]; conMonto?: boolean }) {
  if (!turnos.length) return <p>Todavía no hay datos.</p>;
  const orden = [...turnos].sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`));
  return (
    <ul className="estad__lista">
      {orden.map((t) => (
        <li key={t.id}>
          <span><Link to={`/intranet/pacientes/${t.pacienteId}/ficha`}>{t.pacienteNombre}</Link><small>{t.motivo || 'Consulta'} · {nombreCobertura(t)}</small></span>
          <span className="estad__lista-dato">{conMonto ? pesos(t.montoCobrado ?? 0) : `${fechaCorta(t.fecha)} ${t.hora}`}</span>
        </li>
      ))}
    </ul>
  );
}

function ListaPacientes({ pacientes }: { pacientes: { id: string; nombre: string; fecha: string }[] }) {
  if (!pacientes.length) return <p>Todavía no hay datos.</p>;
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

// ---------- 1. Números ----------

function BloqueNumeros({ uid, veCobrado, abrir }: { uid: string; veCobrado: boolean; abrir: (l: Lista) => void }) {
  const [op, setOp] = useOpcion(uid, 'numeros', OPCIONES_NUMEROS, 'hoy');
  const rango = rangoNumeros(op, hoyLocal());
  const { data: turnos = [], isLoading, error } = useTurnos(rango);
  const n = numeros(turnos);
  const atendidos = pacientesAtendidos(turnos);
  // Paciente nuevo: se atendió en el período y nunca antes.
  const { data: yaVinieron, isLoading: buscandoNuevos } = useQuery({
    queryKey: ['estadisticas-ya-vinieron', rango.desde, atendidos.map((p) => p.id).join(',')],
    queryFn: () => pacientesAtendidosAntes(atendidos.map((p) => p.id), rango.desde),
    enabled: !isLoading && atendidos.length > 0,
    staleTime: 5 * 60_000,
  });
  const nuevos = yaVinieron ? atendidos.filter((p) => !yaVinieron.has(p.id)) : [];
  const cobrado = n.cobros.reduce((s, t) => s + (Number(t.montoCobrado) || 0), 0);
  const cuando = TEXTO_NUMEROS[op].toLowerCase();

  const cifras: { titulo: string; valor: string | number; lista: ReactNode }[] = [
    { titulo: 'Atendidos', valor: n.atendidos.length, lista: <ListaTurnos turnos={n.atendidos} /> },
    { titulo: 'Cancelados', valor: n.cancelados.length, lista: <ListaTurnos turnos={n.cancelados} /> },
    { titulo: 'Ausentes', valor: n.ausentes.length, lista: <ListaTurnos turnos={n.ausentes} /> },
    { titulo: 'Pacientes nuevos', valor: atendidos.length && (buscandoNuevos || !yaVinieron) ? '…' : nuevos.length, lista: <ListaPacientes pacientes={nuevos} /> },
    ...(veCobrado ? [{ titulo: 'Cobrado a particulares', valor: pesos(cobrado), lista: <ListaTurnos turnos={n.cobros} conMonto /> }] : []),
  ];

  return (
    <Bloque titulo="Números" rango={rango} ancho filtro={<Filtro etiqueta="Período de los números" valor={op} opciones={OPCIONES_NUMEROS} textos={TEXTO_NUMEROS} alCambiar={setOp} />}>
      {error ? <Aviso tipo="error">{mensajeError(error)}</Aviso> : (
        <div className="estad__numeros">
          {cifras.map((c) => (
            <button key={c.titulo} type="button" className="estad__numero" disabled={isLoading}
              onClick={() => abrir({ titulo: `${c.titulo} · ${cuando}`, contenido: c.lista })}>
              <span className="estad__numero-valor">{isLoading ? '…' : c.valor}</span>
              <span className="estad__numero-titulo">{c.titulo}</span>
            </button>
          ))}
        </div>
      )}
    </Bloque>
  );
}

// ---------- Barras ----------

function Barras({ datos, horizontal = false, alTocar }: { datos: { nombre: string; valor: number }[]; horizontal?: boolean; alTocar: (i: number) => void }) {
  const [activa, setActiva] = useState<number | null>(null);
  if (horizontal) {
    return (
      <ResponsiveContainer width="100%" height={Math.max(120, datos.length * 40)}>
        <BarChart data={datos} layout="vertical" margin={{ top: 0, right: 44, left: 0, bottom: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="nombre" width={150} tick={{ fill: '#0f172a', fontSize: 13 }} tickLine={false} axisLine={false} interval={0} />
          <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [v, 'Cantidad']} />
          <Bar dataKey="valor" isAnimationActive={false} radius={[0, 4, 4, 0]} maxBarSize={24} cursor="pointer" onClick={(_d, i) => alTocar(i)}
            onMouseEnter={(_d, i) => setActiva(i)} onMouseLeave={() => setActiva(null)}>
            {datos.map((d, i) => <Cell key={d.nombre} fill={activa === i ? '#1e2a6b' : AZUL} />)}
            <LabelList dataKey="valor" position="right" style={{ fill: '#0f172a', fontSize: 13, fontWeight: 700 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={datos} margin={{ top: 22, right: 4, left: 0, bottom: 0 }} barCategoryGap="20%">
        <CartesianGrid stroke="#e5e7eb" vertical={false} />
        <XAxis dataKey="nombre" tick={{ fill: GRIS, fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#e5e7eb' }} interval="preserveStartEnd" minTickGap={4} />
        <YAxis allowDecimals={false} tick={{ fill: GRIS, fontSize: 12 }} tickLine={false} axisLine={false} width={28} />
        <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [v, 'Pacientes']} />
        <Bar dataKey="valor" isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={44} cursor="pointer" onClick={(_d, i) => alTocar(i)}
          onMouseEnter={(_d, i) => setActiva(i)} onMouseLeave={() => setActiva(null)}>
          {datos.map((d, i) => <Cell key={d.nombre + i} fill={activa === i ? '#1e2a6b' : i === datos.length - 1 ? AZUL : AZUL_CLARO} />)}
          <LabelList dataKey="valor" position="top" formatter={(v) => (Number(v) > 0 ? v : '')} style={{ fill: '#0f172a', fontSize: 12, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ---------- 2. Pacientes atendidos ----------

function BloqueAtendidos({ uid, abrir }: { uid: string; abrir: (l: Lista) => void }) {
  const [op, setOp] = useOpcion(uid, 'atendidos', OPCIONES_BARRAS, 'mes');
  const tramos = tramosBarras(op, hoyLocal());
  const rango = { desde: tramos[0].desde, hasta: tramos[tramos.length - 1].hasta };
  const { data: turnos = [], isLoading, error } = useTurnos(rango);
  const filas = atendidosPorTramo(turnos, tramos);
  const total = filas.reduce((s, f) => s + f.pacientes.length, 0);
  return (
    <Bloque titulo="Pacientes atendidos" rango={rango} ancho filtro={<Filtro etiqueta="Agrupar pacientes atendidos" valor={op} opciones={OPCIONES_BARRAS} textos={TEXTO_BARRAS} alCambiar={setOp} />}>
      <Estado cargando={isLoading} error={error} vacio={total === 0}>
        <Barras datos={filas.map((f) => ({ nombre: f.etiqueta, valor: f.pacientes.length }))}
          alTocar={(i) => abrir({ titulo: `Pacientes atendidos · ${textoRango(filas[i])}`, contenido: <ListaPacientes pacientes={filas[i].pacientes} /> })} />
      </Estado>
    </Bloque>
  );
}

// ---------- 3. Ranking de obras sociales ----------

function BloqueRanking({ uid, abrir }: { uid: string; abrir: (l: Lista) => void }) {
  const [op, setOp] = useOpcion(uid, 'ranking', OPCIONES_RANKING, 'tres');
  const rango = rangoRanking(op, hoyLocal());
  const { data: turnos = [], isLoading, error } = useTurnos(rango);
  const ranking = rankingCoberturas(turnos);
  const visibles = ranking.slice(0, 10);
  return (
    <Bloque titulo="Ranking de obras sociales" rango={rango} filtro={<Filtro etiqueta="Período del ranking" valor={op} opciones={OPCIONES_RANKING} textos={TEXTO_RANKING} alCambiar={setOp} />}>
      <p className="estad__ayuda">Pacientes atendidos por cobertura, con Particular incluido.</p>
      <Estado cargando={isLoading} error={error} vacio={!ranking.length}>
        <Barras horizontal datos={visibles.map((c) => ({ nombre: c.nombre, valor: c.cantidad }))}
          alTocar={(i) => abrir({ titulo: `${visibles[i].nombre} · ${textoRango(rango)}`, contenido: <ListaPacientes pacientes={visibles[i].pacientes} /> })} />
        {ranking.length > 10 && <p className="estad__ayuda">Y {ranking.length - 10} coberturas más con menos pacientes.</p>}
      </Estado>
    </Bloque>
  );
}

// ---------- 4. Estudios más hechos ----------

function BloqueEstudios({ uid, abrir }: { uid: string; abrir: (l: Lista) => void }) {
  const [op, setOp] = useOpcion(uid, 'estudios', OPCIONES_RANKING, 'tres');
  const rango = rangoRanking(op, hoyLocal());
  const { data: turnos = [], isLoading, error } = useTurnos(rango);
  const top = estudiosMasHechos(turnos, 5);
  return (
    <Bloque titulo="Estudios más hechos" rango={rango} filtro={<Filtro etiqueta="Período de los estudios" valor={op} opciones={OPCIONES_RANKING} textos={TEXTO_RANKING} alCambiar={setOp} />}>
      <p className="estad__ayuda">Los 5 estudios con más turnos atendidos (sin contar consultas).</p>
      <Estado cargando={isLoading} error={error} vacio={!top.length}>
        <Barras horizontal datos={top.map((e) => ({ nombre: e.nombre, valor: e.cantidad }))}
          alTocar={(i) => abrir({ titulo: `${top[i].nombre} · ${textoRango(rango)}`, contenido: <ListaTurnos turnos={top[i].turnos} /> })} />
      </Estado>
    </Bloque>
  );
}
