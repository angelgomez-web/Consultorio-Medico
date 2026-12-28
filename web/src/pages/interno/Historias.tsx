import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { agregarEvolucion, agregarMedicion, guardarHistoria, listarEvoluciones, listarMediciones, obtenerHistoria } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, Campo, Vacio } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { Sonidos } from '../../lib/sonidos';
import type { HistoriaClinica as HC, Paciente } from '../../types';
import { DocumentosDelPaciente } from './PacienteDetalle';
import { calcularImc, clasificarImc, formatoImc } from '../../logic/imc';
import { BuscadorPacientes } from './Pacientes';
import { EmitirDocumento } from './Documentos';
import { HistoriaPami, PlanillaEditable } from '../../components/PlanillaHC';
import { modeloPorObraSocial } from '../../lib/planillaHC';

export function Historias() {
  return <BuscadorPacientes titulo="📋 Historias clínicas" destino={(dni) => `/intranet/pacientes/${dni}/ficha`} permitirAlta={false} />;
}

/** Pestaña "Historia clínica": antecedentes, alergias, medicación, mediciones, evoluciones y documentos. */
export function PestanaHistoria({ paciente, alCambiarPendiente }: { paciente: Paciente; alCambiarPendiente: (v: boolean) => void }) {
  const dni = paciente.dni;
  const { rol } = useUsuario();
  const puedeEscribir = rol === 'MEDICO' || rol === 'ADMIN';
  const qc = useQueryClient();
  const historia = useQuery({ queryKey: ['historia', dni], queryFn: () => obtenerHistoria(dni) });

  const [base, setBase] = useState<HC | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (historia.data) setBase(historia.data); }, [historia.data]);

  const pendiente = !!base && (JSON.stringify(base) !== JSON.stringify(historia.data));
  useEffect(() => { alCambiarPendiente(pendiente); }, [pendiente, alCambiarPendiente]);
  useEffect(() => () => alCambiarPendiente(false), [alCambiarPendiente]);

  if (historia.isLoading || !base) return historia.error ? <Aviso tipo="error">{mensajeError(historia.error)}</Aviso> : <Cargando />;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    try {
      await guardarHistoria(base!);
      await qc.invalidateQueries({ queryKey: ['historia', dni] });
      setMensaje({ tipo: 'ok', texto: 'Historia clínica guardada.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <Mediciones paciente={paciente} puedeEscribir={puedeEscribir} />

      <h2 className="titulo-historia">📋 Historia clínica</h2>
      <form className="card" onSubmit={guardar}>
        <h3>Antecedentes</h3>
        <fieldset disabled={!puedeEscribir} className="grupo grupo--sin-borde">
          <Campo etiqueta="Antecedentes patológicos / cardiovasculares">
            <textarea rows={3} value={base.antecedentes} onChange={(e) => setBase({ ...base, antecedentes: e.target.value })} />
          </Campo>
          <div className="grilla-2">
            <Campo etiqueta="Alergias" ayuda="Si no tiene, escribí “Niega alergias”. Vacío se muestra como “sin registrar”.">
              <input value={base.alergias} onChange={(e) => setBase({ ...base, alergias: e.target.value })} />
            </Campo>
            <Campo etiqueta="Medicación actual"><input value={base.medicacionActual} onChange={(e) => setBase({ ...base, medicacionActual: e.target.value })} /></Campo>
          </div>
        </fieldset>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        {!puedeEscribir && <p className="texto-suave">Solo lectura: escriben en la historia clínica el médico y administración.</p>}
        {puedeEscribir && <button type="submit" className="btn btn-primary" disabled={guardando || !pendiente}>{guardando ? 'Guardando...' : pendiente ? 'Guardar en la historia clínica' : 'Sin cambios'}</button>}
      </form>

    </>
  );
}

/** Pestaña "Historia PAMI": el modelo de historia clínica de PAMI, se completa y se guarda. */
export function PestanaPami({ paciente, alCambiarPendiente }: { paciente: Paciente; alCambiarPendiente: (v: boolean) => void }) {
  const dni = paciente.dni;
  const { rol } = useUsuario();
  const puedeEscribir = rol === 'MEDICO' || rol === 'ADMIN';
  const qc = useQueryClient();
  const historia = useQuery({ queryKey: ['historia', dni], queryFn: () => obtenerHistoria(dni) });
  const [pami, setPami] = useState<Record<string, string> | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  useEffect(() => { if (historia.data) setPami(historia.data.pami ?? {}); }, [historia.data]);
  const pendiente = !!pami && JSON.stringify(pami) !== JSON.stringify(historia.data?.pami ?? {});
  useEffect(() => { alCambiarPendiente(pendiente); }, [pendiente, alCambiarPendiente]);
  useEffect(() => () => alCambiarPendiente(false), [alCambiarPendiente]);

  if (historia.isLoading || !pami) return historia.error ? <Aviso tipo="error">{mensajeError(historia.error)}</Aviso> : <Cargando />;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    try {
      await guardarHistoria({ ...historia.data!, pami: pami! });
      await qc.invalidateQueries({ queryKey: ['historia', dni] });
      setMensaje({ tipo: 'ok', texto: 'Historia clínica PAMI guardada.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      {modeloPorObraSocial(paciente.obraSocial) !== 'pami' && (
        <Aviso tipo="alerta">La obra social de {paciente.nombre.split(' ')[0]} es {paciente.obraSocial || 'sin cargar'}: este modelo es para PAMI. Para otras obras sociales está la pestaña Interconsulta y ECG.</Aviso>
      )}
      <form className="card" onSubmit={guardar}>
        <HistoriaPami paciente={paciente} historia={historia.data} valores={pami} editable={puedeEscribir} alCambiar={setPami} />
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        {!puedeEscribir && <p className="texto-suave">Solo lectura: la completan el médico y administración. Podés imprimirla igual.</p>}
        {puedeEscribir && <button type="submit" className="btn btn-primary" disabled={guardando || !pendiente}>{guardando ? 'Guardando...' : pendiente ? 'Guardar historia clínica PAMI' : 'Sin cambios'}</button>}
      </form>
    </>
  );
}

/** Pestaña "Interconsulta" o "Riesgo quirúrgico": planilla con ECG para completar e imprimir. */
export function PestanaInterconsulta({ paciente, modelo = 'interconsulta' }: { paciente: Paciente; modelo?: 'interconsulta' | 'riesgo' }) {
  const dni = paciente.dni;
  const qc = useQueryClient();
  const historia = useQuery({ queryKey: ['historia', dni], queryFn: () => obtenerHistoria(dni) });
  if (historia.isLoading) return <Cargando />;
  return (
    <>
      <h2 className="titulo-historia">{modelo === 'riesgo' ? '🩺 Riesgo quirúrgico y ECG' : '🫀 Interconsulta'}</h2>
      <PlanillaEditable key={modelo} paciente={paciente} historia={historia.data} modelo={modelo} alGuardarEvolucion={() => qc.invalidateQueries({ queryKey: ['evoluciones', dni] })} />
    </>
  );
}

/** Pestaña "Evoluciones": la nota de cada consulta. Se agregan, no se editan ni se borran. */
export function PestanaEvoluciones({ paciente, alCambiarPendiente }: { paciente: Paciente; alCambiarPendiente: (v: boolean) => void }) {
  const dni = paciente.dni;
  const { usuario, rol } = useUsuario();
  const puedeEscribir = rol === 'MEDICO' || rol === 'ADMIN';
  const qc = useQueryClient();
  const evoluciones = useQuery({ queryKey: ['evoluciones', dni], queryFn: () => listarEvoluciones(dni) });
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  useEffect(() => { alCambiarPendiente(texto.trim() !== ''); }, [texto, alCambiarPendiente]);
  useEffect(() => () => alCambiarPendiente(false), [alCambiarPendiente]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setGuardando(true);
    setMensaje(null);
    try {
      await agregarEvolucion(dni, texto.trim(), usuario.nombre, usuario.uid);
      setTexto('');
      await qc.invalidateQueries({ queryKey: ['evoluciones', dni] });
      setMensaje({ tipo: 'ok', texto: 'Evolución guardada.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <h2 className="titulo-historia">📝 Evoluciones</h2>
      {puedeEscribir && (
        <form className="card" onSubmit={guardar}>
          <Campo etiqueta="Nueva evolución / nota de consulta" ayuda="Las evoluciones quedan registradas con tu nombre y la fecha, y no se pueden editar ni borrar.">
            <textarea rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribí la evolución del día..." />
          </Campo>
          {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
          <button type="submit" className="btn btn-primary" disabled={guardando || !texto.trim()}>{guardando ? 'Guardando...' : 'Guardar evolución'}</button>
        </form>
      )}
      <div className="card">
        <h3>Anteriores ({evoluciones.data?.length ?? 0})</h3>
        {evoluciones.isLoading ? <Cargando /> : !evoluciones.data?.length ? <Vacio>Todavía no hay evoluciones.</Vacio> : evoluciones.data.map((ev) => (
          <article key={ev.id} className="evolucion">
            <header><strong>{fechaConDia(ev.fecha)}</strong> — {ev.profesional}</header>
            <p className="texto-pre">{ev.texto}</p>
          </article>
        ))}
      </div>
    </>
  );
}

/** Pestaña "Recetas": recetas y documentos emitidos; el médico hace una nueva desde acá. */
export function PestanaRecetas({ paciente }: { paciente: Paciente }) {
  return (
    <>
      <h2 className="titulo-historia">💊 Recetas y documentos</h2>
      {!paciente.archivado && <EmitirDocumento pacienteFijo={paciente} />}
      <DocumentosDelPaciente dni={paciente.dni} />
    </>
  );
}

/** IMC con su clasificación, para la tabla. */
function CeldaImc({ peso, altura }: { peso?: number; altura?: number }) {
  const v = calcularImc(peso, altura);
  if (v === null) return <>—</>;
  const c = clasificarImc(v);
  return <span className={`imc imc--${c.nivel}`} title={c.detalle}>{formatoImc(v)} · {c.texto}</span>;
}

/** Resumen del IMC actual (último peso con la última altura). */
function ResumenImc({ peso, altura }: { peso?: number; altura?: number }) {
  const v = calcularImc(peso, altura);
  if (v === null) return null;
  const c = clasificarImc(v);
  return (
    <div className={`imc-resumen imc-resumen--${c.nivel}`}>
      <div className="imc-resumen__valor"><span>IMC</span><strong>{formatoImc(v)}</strong></div>
      <div>
        <strong>{c.texto}</strong> <span className="texto-suave">· {peso} kg, {altura} cm</span>
        <div className="texto-suave">{c.detalle} Normal: 18,5 a 24,9. Es orientativo: no distingue músculo de grasa (sumar perímetro de cintura).</div>
      </div>
    </div>
  );
}

/** Peso y altura: cada medición con fecha y autor. Nunca se pisa la anterior. */
function Mediciones({ paciente, puedeEscribir }: { paciente: Paciente; puedeEscribir: boolean }) {
  const dni = paciente.dni;
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data: lista = [], isLoading, error } = useQuery({ queryKey: ['mediciones', dni], queryFn: () => listarMediciones(dni) });
  const [f, setF] = useState({ peso: '', altura: '', fecha: hoyLocal() });
  const [msj, setMsj] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const ultimaAltura = lista.find((m) => m.altura)?.altura ?? (Number(paciente.altura) || undefined);
  const ultimoPeso = lista.find((m) => m.peso)?.peso ?? (Number(paciente.peso) || undefined);
  // Mientras se escribe una medición nueva, el IMC que daría
  const imcNuevo = calcularImc(Number(f.peso) || undefined, Number(f.altura) || ultimaAltura);

  async function agregar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMsj(null);
    try {
      await agregarMedicion(dni, f, usuario);
      Sonidos.exito();
      setF({ peso: '', altura: '', fecha: hoyLocal() });
      await qc.invalidateQueries({ queryKey: ['mediciones', dni] });
      setMsj({ tipo: 'ok', texto: 'Medición agregada.' });
    } catch (err) {
      setMsj({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="card">
      <h3>Peso y altura</h3>
      {error && <Aviso tipo="error">{mensajeError(error)}</Aviso>}
      <ResumenImc peso={ultimoPeso} altura={ultimaAltura} />
      {isLoading ? <Cargando /> : lista.length === 0 && !paciente.peso && !paciente.altura ? <Vacio>Todavía no hay mediciones.</Vacio> : (
        <div className="tabla-scroll">
          <table className="tabla tabla--compacta">
            <thead><tr><th>Fecha</th><th>Peso</th><th>Altura</th><th>IMC</th><th>Cargó</th></tr></thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.id}>
                  <td>{m.fecha ? fechaConDia(m.fecha) : <span className="texto-suave">Fecha no registrada</span>}</td>
                  <td>{m.peso ? `${m.peso} kg` : '—'}</td>
                  <td>{m.altura ? `${m.altura} cm` : '—'}</td>
                  <td><CeldaImc peso={m.peso} altura={m.altura ?? ultimaAltura} /></td>
                  <td className="texto-suave">{m.autorNombre}{m.origen === 'ficha' ? ' (de los datos viejos)' : ''}</td>
                </tr>
              ))}
              {lista.length === 0 && (paciente.peso || paciente.altura) && (
                <tr>
                  <td><span className="texto-suave">Fecha no registrada</span></td>
                  <td>{paciente.peso ? `${paciente.peso} kg` : '—'}</td>
                  <td>{paciente.altura ? `${paciente.altura} cm` : '—'}</td>
                  <td><CeldaImc peso={Number(paciente.peso)} altura={Number(paciente.altura)} /></td>
                  <td className="texto-suave">Datos viejos (falta pasarlos)</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {puedeEscribir && (
        <form className="mediciones__nueva" onSubmit={agregar}>
          <Campo etiqueta="Fecha"><input type="date" value={f.fecha} max={hoyLocal()} onChange={(e) => setF({ ...f, fecha: e.target.value })} required /></Campo>
          <Campo etiqueta="Peso (kg)"><input type="number" step="0.1" min="1" max="400" value={f.peso} onChange={(e) => setF({ ...f, peso: e.target.value })} /></Campo>
          <Campo etiqueta="Altura (cm)"><input type="number" min="30" max="250" value={f.altura} onChange={(e) => setF({ ...f, altura: e.target.value })} /></Campo>
          <button type="submit" className="btn btn-primary" disabled={guardando || (!f.peso && !f.altura)}>+ Agregar medición</button>
          {imcNuevo !== null && <span className="texto-suave mediciones__imc">IMC: <strong>{formatoImc(imcNuevo)}</strong> · {clasificarImc(imcNuevo).texto}</span>}
        </form>
      )}
      {msj && <Aviso tipo={msj.tipo}>{msj.texto}</Aviso>}
    </div>
  );
}
