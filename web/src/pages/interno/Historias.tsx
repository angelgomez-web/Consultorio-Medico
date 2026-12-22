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
import { BuscadorPacientes } from './Pacientes';

export function Historias() {
  return <BuscadorPacientes titulo="📋 Historias clínicas" destino={(dni) => `/intranet/pacientes/${dni}/ficha`} permitirAlta={false} />;
}

/** Pestaña "Historia clínica": antecedentes, alergias, medicación, mediciones, evoluciones y documentos. */
export function PestanaHistoria({ paciente, alCambiarPendiente }: { paciente: Paciente; alCambiarPendiente: (v: boolean) => void }) {
  const dni = paciente.dni;
  const { usuario, rol } = useUsuario();
  const puedeEscribir = rol === 'MEDICO' || rol === 'ADMIN';
  const qc = useQueryClient();
  const historia = useQuery({ queryKey: ['historia', dni], queryFn: () => obtenerHistoria(dni) });
  const evoluciones = useQuery({ queryKey: ['evoluciones', dni], queryFn: () => listarEvoluciones(dni) });

  const [base, setBase] = useState<HC | null>(null);
  const [nuevaEvolucion, setNuevaEvolucion] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (historia.data) setBase(historia.data); }, [historia.data]);

  const pendiente = !!base && (JSON.stringify(base) !== JSON.stringify(historia.data) || nuevaEvolucion.trim() !== '');
  useEffect(() => { alCambiarPendiente(pendiente); }, [pendiente, alCambiarPendiente]);
  useEffect(() => () => alCambiarPendiente(false), [alCambiarPendiente]);

  if (historia.isLoading || !base) return historia.error ? <Aviso tipo="error">{mensajeError(historia.error)}</Aviso> : <Cargando />;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    try {
      if (JSON.stringify(base) !== JSON.stringify(historia.data)) await guardarHistoria(base!);
      if (nuevaEvolucion.trim()) await agregarEvolucion(dni, nuevaEvolucion.trim(), usuario.nombre, usuario.uid);
      setNuevaEvolucion('');
      await qc.invalidateQueries({ queryKey: ['historia', dni] });
      await qc.invalidateQueries({ queryKey: ['evoluciones', dni] });
      setMensaje({ tipo: 'ok', texto: 'Historia clínica guardada.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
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
          {puedeEscribir && (
            <Campo etiqueta="Nueva evolución / nota de consulta" ayuda="Las evoluciones quedan registradas con tu nombre y la fecha, y no se pueden editar ni borrar.">
              <textarea rows={4} value={nuevaEvolucion} onChange={(e) => setNuevaEvolucion(e.target.value)} placeholder="Escribí la evolución del día..." />
            </Campo>
          )}
        </fieldset>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        {!puedeEscribir && <p className="texto-suave">Solo lectura: escriben en la historia clínica el médico y administración.</p>}
        {puedeEscribir && <button type="submit" className="btn btn-primary" disabled={guardando || !pendiente}>{guardando ? 'Guardando...' : pendiente ? 'Guardar en la historia clínica' : 'Sin cambios'}</button>}
      </form>

      <Mediciones paciente={paciente} puedeEscribir={puedeEscribir} />

      <div className="card">
        <h3>Evoluciones ({evoluciones.data?.length ?? 0})</h3>
        {evoluciones.isLoading ? <Cargando /> : !evoluciones.data?.length ? <Vacio>Todavía no hay evoluciones.</Vacio> : evoluciones.data.map((ev) => (
          <article key={ev.id} className="evolucion">
            <header><strong>{fechaConDia(ev.fecha)}</strong> — {ev.profesional}</header>
            <p className="texto-pre">{ev.texto}</p>
          </article>
        ))}
      </div>

      <DocumentosDelPaciente dni={dni} />
    </>
  );
}

function imc(peso?: number, alturaCm?: number): string {
  if (!peso || !alturaCm) return '';
  const m = alturaCm / 100;
  return (peso / (m * m)).toFixed(1);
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
  const ultimaAltura = lista.find((m) => m.altura)?.altura;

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
                  <td>{imc(m.peso, m.altura ?? ultimaAltura) || '—'}</td>
                  <td className="texto-suave">{m.autorNombre}{m.origen === 'ficha' ? ' (de los datos viejos)' : ''}</td>
                </tr>
              ))}
              {lista.length === 0 && (paciente.peso || paciente.altura) && (
                <tr>
                  <td><span className="texto-suave">Fecha no registrada</span></td>
                  <td>{paciente.peso ? `${paciente.peso} kg` : '—'}</td>
                  <td>{paciente.altura ? `${paciente.altura} cm` : '—'}</td>
                  <td>{imc(Number(paciente.peso), Number(paciente.altura)) || '—'}</td>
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
        </form>
      )}
      {msj && <Aviso tipo={msj.tipo}>{msj.texto}</Aviso>}
    </div>
  );
}
