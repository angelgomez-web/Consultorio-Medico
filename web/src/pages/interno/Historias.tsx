import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { agregarEvolucion, guardarHistoria, listarEvoluciones, obtenerHistoria, obtenerPaciente } from '../../api/datos';
import { claves } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, Campo, Vacio } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { calcularEdad, fechaConDia } from '../../lib/fechas';
import type { HistoriaClinica as HC } from '../../types';
import { BuscadorPacientes } from './Pacientes';
import { SeguimientoEstudios } from './SeguimientoEstudios';

export function Historias() {
  return <BuscadorPacientes titulo="📋 Historias clínicas" destino={(dni) => `/intranet/historias/${dni}`} permitirAlta={false} />;
}

export function HistoriaClinica() {
  const { dni = '' } = useParams();
  const { usuario, rol } = useUsuario();
  const puedeEscribir = rol === 'MEDICO';
  const qc = useQueryClient();
  const paciente = useQuery({ queryKey: claves.paciente(dni), queryFn: () => obtenerPaciente(dni) });
  const historia = useQuery({ queryKey: ['historia', dni], queryFn: () => obtenerHistoria(dni) });
  const evoluciones = useQuery({ queryKey: ['evoluciones', dni], queryFn: () => listarEvoluciones(dni) });

  const [base, setBase] = useState<HC | null>(null);
  const [nuevaEvolucion, setNuevaEvolucion] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (historia.data) setBase(historia.data); }, [historia.data]);

  if (paciente.isLoading || historia.isLoading) return <Cargando />;
  if (paciente.error || historia.error) return <Aviso tipo="error">{mensajeError(paciente.error ?? historia.error)}</Aviso>;
  const p = paciente.data;
  if (!p || !base) return <Aviso tipo="alerta">No existe un paciente con DNI {dni}.</Aviso>;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    try {
      const cambioBase = JSON.stringify(base) !== JSON.stringify(historia.data);
      if (cambioBase) await guardarHistoria(base!);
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
    <div className="pagina">
      <Link to={`/intranet/pacientes/${p.dni}`} className="link-boton">← Volver a la ficha de {p.nombre}</Link>
      <div className="card ficha-cabecera" style={{ borderTop: '4px solid #7c3aed' }}>
        <div>
          <h2>📋 {p.nombre}</h2>
          <p className="texto-suave">DNI {p.dni}{p.fechaNacimiento && ` · ${calcularEdad(p.fechaNacimiento)}`} · {p.obraSocial}{p.peso && ` · ${p.peso} kg`}{p.altura && ` · ${p.altura} cm`}</p>
        </div>
        <div className="fila-botones">
          <Link to={`/intranet/pacientes/${p.dni}`} className="btn-nav-pill btn-nav-outline">👤 Ficha</Link>
          {puedeEscribir && <Link to={`/intranet/documentos?paciente=${p.dni}`} className="btn-nav-pill btn-nav-solid">💊 Hacer receta</Link>}
        </div>
      </div>

      <form className="card" onSubmit={guardar}>
        <fieldset disabled={!puedeEscribir} className="grupo grupo--sin-borde">
          <Campo etiqueta="Antecedentes patológicos / cardiovasculares">
            <textarea rows={3} value={base.antecedentes} onChange={(e) => setBase({ ...base, antecedentes: e.target.value })} />
          </Campo>
          <div className="grilla-2">
            <Campo etiqueta="Alergias"><input value={base.alergias} onChange={(e) => setBase({ ...base, alergias: e.target.value })} /></Campo>
            <Campo etiqueta="Medicación actual"><input value={base.medicacionActual} onChange={(e) => setBase({ ...base, medicacionActual: e.target.value })} /></Campo>
          </div>
          {puedeEscribir && (
            <Campo etiqueta="Nueva evolución / nota de consulta" ayuda="Las evoluciones quedan registradas con tu nombre y la fecha, y no se pueden editar ni borrar.">
              <textarea rows={4} value={nuevaEvolucion} onChange={(e) => setNuevaEvolucion(e.target.value)} placeholder="Escribí la evolución del día..." />
            </Campo>
          )}
        </fieldset>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        {puedeEscribir ? <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar en la historia clínica'}</button>
          : <p className="texto-suave">Solo los médicos pueden escribir en la historia clínica.</p>}
      </form>

      <SeguimientoEstudios paciente={p} />

      <div className="card">
        <h3>Evoluciones ({evoluciones.data?.length ?? 0})</h3>
        {evoluciones.isLoading ? <Cargando /> : !evoluciones.data?.length ? <Vacio>Todavía no hay evoluciones.</Vacio> : evoluciones.data.map((ev) => (
          <article key={ev.id} className="evolucion">
            <header><strong>{fechaConDia(ev.fecha)}</strong> — {ev.profesional}</header>
            <p className="texto-pre">{ev.texto}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
