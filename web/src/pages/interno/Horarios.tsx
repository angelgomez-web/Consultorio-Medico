import { avisar } from '../../lib/dialogos';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { guardarAgenda, obtenerAgenda } from '../../api/datos';
import { claves, useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, Campo } from '../../components/ui';
import { TarjetaAparatos } from '../../components/Aparatos';
import { mensajeError } from '../../lib/errores';
import { aMinutos, fechaConDia, generarRangoHoras, hoyLocal } from '../../lib/fechas';
import type { Agenda, Franjas } from '../../types';

const DIAS = [
  { num: 1, label: 'Lunes' }, { num: 2, label: 'Martes' }, { num: 3, label: 'Miércoles' }, { num: 4, label: 'Jueves' },
  { num: 5, label: 'Viernes' }, { num: 6, label: 'Sábado' }, { num: 0, label: 'Domingo' },
];
const DURACIONES = [10, 15, 20, 30, 45, 60];

const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function validarFranjas(a: Franjas): string | null {
  if (!a.manana && !a.tarde) return 'activá al menos una franja (mañana o tarde).';
  if (a.manana && aMinutos(a.mananaInicio) >= aMinutos(a.mananaFin)) return 'en la mañana, la hora de inicio debe ser anterior a la de fin.';
  if (a.tarde && aMinutos(a.tardeInicio) >= aMinutos(a.tardeFin)) return 'en la tarde, la hora de inicio debe ser anterior a la de fin.';
  if (a.manana && a.tarde && aMinutos(a.mananaFin) > aMinutos(a.tardeInicio)) return 'la mañana no puede terminar después de que empieza la tarde.';
  return null;
}

function validar(a: Agenda): string | null {
  if (a.diasSemana.length === 0) return 'Elegí al menos un día de atención.';
  const general = validarFranjas(a);
  if (general) return general.charAt(0).toUpperCase() + general.slice(1);
  for (const d of a.diasSemana) {
    const fr = a.franjasPorDia?.[String(d)];
    const error = fr && validarFranjas(fr);
    if (error) return `El ${NOMBRE_DIA[d]}: ${error}`;
  }
  return null;
}

const soloFranjas = (a: Franjas): Franjas => ({
  manana: a.manana, mananaInicio: a.mananaInicio, mananaFin: a.mananaFin,
  tarde: a.tarde, tardeInicio: a.tardeInicio, tardeFin: a.tardeFin,
});

/** Entradas de mañana y tarde, con el conteo de turnos que generan. */
function EditorFranjas({ fr, duracion, alCambiar, sufijo = '' }: {
  fr: Franjas; duracion: number; alCambiar: (fr: Franjas) => void; sufijo?: string;
}) {
  const set = <K extends keyof Franjas>(k: K, v: Franjas[K]) => alCambiar({ ...fr, [k]: v });
  const turnosManana = fr.manana ? generarRangoHoras(fr.mananaInicio, fr.mananaFin, duracion) : [];
  const turnosTarde = fr.tarde ? generarRangoHoras(fr.tardeInicio, fr.tardeFin, duracion) : [];
  return (
    <div className="grilla-2">
      <div className="franja franja--manana">
        <label className="franja__titulo"><input type="checkbox" checked={fr.manana} onChange={(e) => set('manana', e.target.checked)} /> ☀️ Mañana</label>
        <div className="fila-botones">
          <input type="time" value={fr.mananaInicio} onChange={(e) => set('mananaInicio', e.target.value)} disabled={!fr.manana} aria-label={`Inicio mañana${sufijo}`} />
          a
          <input type="time" value={fr.mananaFin} onChange={(e) => set('mananaFin', e.target.value)} disabled={!fr.manana} aria-label={`Fin mañana${sufijo}`} />
        </div>
        <small>{fr.manana ? `${turnosManana.length} turnos: ${turnosManana[0] ?? '—'} a ${turnosManana.at(-1) ?? '—'}` : 'No atiende'}</small>
      </div>
      <div className="franja franja--tarde">
        <label className="franja__titulo"><input type="checkbox" checked={fr.tarde} onChange={(e) => set('tarde', e.target.checked)} /> 🌤️ Tarde</label>
        <div className="fila-botones">
          <input type="time" value={fr.tardeInicio} onChange={(e) => set('tardeInicio', e.target.value)} disabled={!fr.tarde} aria-label={`Inicio tarde${sufijo}`} />
          a
          <input type="time" value={fr.tardeFin} onChange={(e) => set('tardeFin', e.target.value)} disabled={!fr.tarde} aria-label={`Fin tarde${sufijo}`} />
        </div>
        <small>{fr.tarde ? `${turnosTarde.length} turnos: ${turnosTarde[0] ?? '—'} a ${turnosTarde.at(-1) ?? '—'}` : 'No atiende'}</small>
      </div>
    </div>
  );
}

function contarTurnos(fr: Franjas, duracion: number): number {
  return (fr.manana ? generarRangoHoras(fr.mananaInicio, fr.mananaFin, duracion).length : 0)
    + (fr.tarde ? generarRangoHoras(fr.tardeInicio, fr.tardeFin, duracion).length : 0);
}

export function Horarios() {
  const { rol, medicoId: miMedicoId } = useUsuario();
  const puedeEditar = rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  const { data: medicos = [], isLoading } = useMedicos();
  const [seleccionado, setSeleccionado] = useState('');

  // Un médico solo ve su propio horario
  const medicoId = puedeEditar ? (seleccionado || medicos[0]?.id || '') : (miMedicoId ?? '');
  const medico = medicos.find((m) => m.id === medicoId);

  if (isLoading) return <Cargando />;
  if (!puedeEditar && !miMedicoId) {
    return <Aviso tipo="alerta">Tu usuario todavía no está vinculado a un profesional. Pedile a la administración que lo vincule.</Aviso>;
  }

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>🕒 Horarios de atención y equipos</h2>
          <p className="texto-suave">
            {puedeEditar
              ? 'Configurá los días, las franjas y la duración de los turnos de cada profesional. Los cambios valen para los turnos nuevos.'
              : 'Este es tu horario de atención. Si necesitás cambiarlo, pedíselo a recepción.'}
          </p>
        </div>
      </div>
      {puedeEditar && (
        <div className="card">
          <Campo etiqueta="Profesional">
            <select value={medicoId} onChange={(e) => setSeleccionado(e.target.value)}>
              {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre} — {m.especialidad}</option>)}
            </select>
          </Campo>
        </div>
      )}
      {medicoId && <EditorAgenda key={medicoId} medicoId={medicoId} nombre={medico?.nombre ?? ''} soloLectura={!puedeEditar} />}
      {puedeEditar && <TarjetaAparatos />}
    </div>
  );
}

function EditorAgenda({ medicoId, nombre, soloLectura }: { medicoId: string; nombre: string; soloLectura: boolean }) {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: claves.agenda(medicoId), queryFn: () => obtenerAgenda(medicoId) });
  const [ag, setAg] = useState<Agenda | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (data) setAg(data); }, [data]);

  if (isLoading || !ag) return error ? <Aviso tipo="error">{mensajeError(error)}</Aviso> : <Cargando />;
  const a = ag;
  const set = <K extends keyof Agenda>(k: K, v: Agenda[K]) => { setAg({ ...a, [k]: v }); setMensaje(null); };
  const hoy = hoyLocal();

  const especiales = a.franjasPorDia ?? {};
  const fijarEspecial = (dia: number, fr: Franjas | null) => {
    const nuevo = { ...especiales };
    if (fr) nuevo[String(dia)] = fr; else delete nuevo[String(dia)];
    set('franjasPorDia', nuevo);
  };
  const diasActivos = DIAS.filter((d) => a.diasSemana.includes(d.num));
  const bloqueadasFuturas = a.fechasBloqueadas.filter((f) => f >= hoy).sort();
  const errorValidacion = validar(a);

  async function guardar() {
    if (errorValidacion) return setMensaje({ tipo: 'error', texto: errorValidacion });
    setGuardando(true);
    try {
      // Se descartan bloqueos de fechas que ya pasaron
      // y los horarios especiales de días en los que ya no atiende
      const franjasPorDia = Object.fromEntries(Object.entries(especiales).filter(([d]) => a.diasSemana.includes(Number(d))));
      await guardarAgenda({ ...a, franjasPorDia, fechasBloqueadas: bloqueadasFuturas });
      await qc.invalidateQueries({ queryKey: claves.agenda(medicoId) });
      await qc.invalidateQueries({ queryKey: ['horarios', medicoId] });
      setMensaje({ tipo: 'ok', texto: `Horario de ${nombre} guardado.` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="card">
      <h3>{nombre}</h3>
      <fieldset className="grupo" disabled={soloLectura}>
        <legend>Días de atención</legend>
        <div className="chips">
          {DIAS.map((d) => {
            const activo = a.diasSemana.includes(d.num);
            return (
              <label key={d.num} className={`chip${activo ? ' chip--activo' : ''}`}>
                <input type="checkbox" className="sr-only" checked={activo}
                  onChange={() => set('diasSemana', activo ? a.diasSemana.filter((x) => x !== d.num) : [...a.diasSemana, d.num].sort())} />
                {d.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="grupo" disabled={soloLectura}>
        <legend>Franjas horarias</legend>
        <Campo etiqueta="Duración de cada turno">
          <select value={a.duracionTurno} onChange={(e) => set('duracionTurno', Number(e.target.value))}>
            {DURACIONES.map((n) => <option key={n} value={n}>{n} minutos</option>)}
          </select>
        </Campo>
        <EditorFranjas fr={a} duracion={a.duracionTurno} alCambiar={(fr) => { setAg({ ...a, ...fr }); setMensaje(null); }} />
        <p className="texto-suave">
          Por día de atención: <strong>{contarTurnos(a, a.duracionTurno)} turnos</strong>. El último turno de cada franja termina a la hora de cierre.
        </p>
      </fieldset>

      <fieldset className="grupo" disabled={soloLectura}>
        <legend>Horario distinto algún día</legend>
        <p className="texto-suave">Si un día atiende en otro horario (por ejemplo, el viernes termina más temprano), marcalo y cargá sus franjas. Los demás días usan el horario de arriba.</p>
        {diasActivos.length === 0 && <p className="texto-suave">Primero elegí los días de atención.</p>}
        <div className="dias-especiales">
          {diasActivos.map((d) => {
            const fr = especiales[String(d.num)];
            return (
              <div key={d.num} className={`dia-especial${fr ? ' dia-especial--activo' : ''}`}>
                <label className="franja__titulo">
                  <input type="checkbox" checked={!!fr} onChange={(e) => fijarEspecial(d.num, e.target.checked ? soloFranjas(a) : null)} />
                  {d.label}: {fr ? <>horario propio · <strong>{contarTurnos(fr, a.duracionTurno)} turnos</strong></> : 'igual al general'}
                </label>
                {fr && <EditorFranjas fr={fr} duracion={a.duracionTurno} sufijo={` (${d.label})`} alCambiar={(nuevo) => fijarEspecial(d.num, nuevo)} />}
              </div>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="grupo" disabled={soloLectura}>
        <legend>Días sin atención (licencias, congresos)</legend>
        {!soloLectura && (
          <div className="fila-botones">
            <input type="date" value={nuevaFecha} min={hoy} onChange={(e) => setNuevaFecha(e.target.value)} aria-label="Fecha a bloquear" />
            <button type="button" className="btn btn-outline"
              onClick={() => {
                if (!nuevaFecha) return void avisar('Primero elegí la fecha en el calendario de al lado.');
                if (a.fechasBloqueadas.includes(nuevaFecha)) return void avisar('Esa fecha ya está bloqueada.');
                set('fechasBloqueadas', [...a.fechasBloqueadas, nuevaFecha].sort()); setNuevaFecha(''); }}>
              + Bloquear fecha
            </button>
          </div>
        )}
        {bloqueadasFuturas.length === 0 ? <p className="texto-suave">No hay fechas bloqueadas.</p> : (
          <ul className="lista-simple">
            {bloqueadasFuturas.map((f) => (
              <li key={f}>
                {fechaConDia(f)}
                {!soloLectura && <button type="button" className="link-boton texto-peligro" onClick={() => set('fechasBloqueadas', a.fechasBloqueadas.filter((x) => x !== f))}>Quitar</button>}
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      {!soloLectura && (
        <>
          {errorValidacion && <Aviso tipo="alerta">{errorValidacion}</Aviso>}
          {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
          <button type="button" className="btn btn-primary" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar horario'}
          </button>
          <p className="texto-suave">Los turnos ya reservados no cambian. Si dejás de atender en un horario con turnos, reprogramalos desde el turnero.</p>
        </>
      )}
    </div>
  );
}
