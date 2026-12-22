import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { actualizarPaciente, borrarPaciente, documentosDePaciente, obtenerPaciente, turnosDePaciente } from '../../api/datos';
import { claves, useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { SiRol } from '../../auth/RutaProtegida';
import { Aviso, Cargando, Campo, EstadoTurnoBadge, EstudioBadge, OpcionesObraSocial, Vacio } from '../../components/ui';
import { CamposUbicacion } from '../../components/CamposUbicacion';
import { CampoMedicoCabecera, idMedicoPorNombre, textoMedicoCabecera } from '../../components/CampoMedicoCabecera';
import { CLINICA, TIPOS_DOCUMENTO } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { calcularEdad, fechaConDia, hoyLocal } from '../../lib/fechas';
import { imprimirDocumento } from '../../lib/imprimir';
import { linkWhatsApp } from '../../lib/whatsapp';
import { Sonidos } from '../../lib/sonidos';
import type { Paciente, Turno } from '../../types';
import { AsignarTurno } from './AsignarTurno';
import { AtenderTurno, BotonAtender, EtiquetaCobro } from '../../components/AtenderTurno';
import { SeguimientoEstudios } from './SeguimientoEstudios';
import { confirmar } from '../../lib/dialogos';

export function PacienteDetalle() {
  const { dni = '' } = useParams();
  const { data: paciente, isLoading, error } = useQuery({ queryKey: claves.paciente(dni), queryFn: () => obtenerPaciente(dni) });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tipo="error">{mensajeError(error)}</Aviso>;
  if (!paciente) return <Aviso tipo="alerta">No existe un paciente con DNI {dni}. <Link to="/intranet/pacientes">Volver al buscador</Link></Aviso>;

  const wa = linkWhatsApp(paciente.telefono, `Hola ${paciente.nombre.split(' ')[0]}, te escribimos de ${CLINICA.nombre}.`);
  return (
    <div className="pagina">
      <Link to="/intranet/pacientes" className="link-boton">← Volver a pacientes</Link>
      <div className="card ficha-cabecera">
        <div className="ficha-cabecera__identidad">
          <span className="avatar avatar--inicial avatar--grande" aria-hidden="true">{paciente.nombre.charAt(0)}</span>
          <div>
            <h2>{paciente.nombre}</h2>
            <p className="texto-suave">
              DNI <strong>{paciente.dni}</strong>
              {paciente.fechaNacimiento && <> · {calcularEdad(paciente.fechaNacimiento)}</>}
              {' · '}{paciente.obraSocial || 'Particular'}{paciente.nroAfiliado && ` (${paciente.nroAfiliado})`}
              {' · '}{paciente.uid ? 'Usa el portal web' : 'Sin cuenta en el portal'}
            </p>
          </div>
        </div>
        <div className="fila-botones">
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="boton-wa">📲 WhatsApp</a>}
          <AsignarTurno dniInicial={paciente.dni} />
          <SiRol roles={['MEDICO', 'ADMIN']}>
            <Link to={`/intranet/historias/${paciente.dni}`} className="btn-nav-pill btn-nav-outline">📋 Historia clínica</Link>
          </SiRol>
          <SiRol roles={['MEDICO']}>
            <Link to={`/intranet/documentos?paciente=${paciente.dni}`} className="btn-nav-pill btn-nav-outline">💊 Hacer receta</Link>
          </SiRol>
          <SiRol roles={['ADMIN']}><BotonBorrarPaciente paciente={paciente} /></SiRol>
        </div>
      </div>

      <FichaEditable paciente={paciente} />
      <SiRol roles={['RECEPCIONISTA', 'ADMIN']}><MedicosAsignados paciente={paciente} /></SiRol>
      <SeguimientoEstudios paciente={paciente} />
      <HistorialTurnos dni={paciente.dni} />
      <SiRol roles={['MEDICO', 'ADMIN']}><DocumentosDelPaciente dni={paciente.dni} /></SiRol>
    </div>
  );
}

function FichaEditable({ paciente }: { paciente: Paciente }) {
  const qc = useQueryClient();
  const { data: medicos = [] } = useMedicos();
  const desde = (p: Paciente) => ({
    nombre: p.nombre, telefono: p.telefono ?? '', email: p.email ?? '', fechaNacimiento: p.fechaNacimiento ?? '',
    obraSocial: p.obraSocial ?? 'Particular', nroAfiliado: p.nroAfiliado ?? '', peso: p.peso ?? '', altura: p.altura ?? '',
    medicoCabecera: textoMedicoCabecera(p, medicos), direccion: p.direccion ?? '', barrio: p.barrio ?? '', ciudad: p.ciudad ?? '', provincia: p.provincia || 'Formosa',
  });
  const [f, setF] = useState(desde(paciente));
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setF(desde(paciente)), [paciente, medicos.length]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setMensaje(null); };

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    try {
      await actualizarPaciente(paciente.dni, {
        ...f, nombre: f.nombre.trim(), email: f.email.trim().toLowerCase(),
        medicoCabecera: f.medicoCabecera.trim(), medicoCabeceraId: idMedicoPorNombre(f.medicoCabecera, medicos), direccion: (f.direccion ?? '').trim(),
      });
      await qc.invalidateQueries({ queryKey: claves.paciente(paciente.dni) });
      setMensaje({ tipo: 'ok', texto: 'Ficha actualizada.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <details className="card plegable">
      <summary><h3>Datos del paciente</h3></summary>
      <form onSubmit={guardar}>
        <div className="grilla-3">
          <Campo etiqueta="Nombre y apellido" obligatorio><input value={f.nombre} onChange={set('nombre')} required /></Campo>
          <Campo etiqueta="WhatsApp"><input type="tel" value={f.telefono} onChange={set('telefono')} /></Campo>
          <Campo etiqueta="Correo" ayuda={paciente.uid ? undefined : 'Si el paciente crea su cuenta con este correo, se vincula solo.'}>
            <input type="email" value={f.email} onChange={set('email')} />
          </Campo>
          <Campo etiqueta="Fecha de nacimiento"><input type="date" value={f.fechaNacimiento} onChange={set('fechaNacimiento')} /></Campo>
          <Campo etiqueta="Obra social"><select value={f.obraSocial} onChange={set('obraSocial')}><OpcionesObraSocial /></select></Campo>
          <Campo etiqueta="N° de afiliado"><input value={f.nroAfiliado} onChange={set('nroAfiliado')} /></Campo>
          <Campo etiqueta="Peso (kg)"><input type="number" step="0.1" value={f.peso} onChange={set('peso')} /></Campo>
          <Campo etiqueta="Altura (cm)"><input type="number" value={f.altura} onChange={set('altura')} /></Campo>
          <CampoMedicoCabecera valor={f.medicoCabecera} alCambiar={(t) => setF({ ...f, medicoCabecera: t })} medicos={medicos} />
        </div>
        <CamposUbicacion valor={f} alCambiar={(u) => setF({ ...f, ...u })} obligatorio={false} />
        <p className="texto-suave">El DNI no se puede modificar porque identifica al paciente en todos sus registros.</p>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        <button type="submit" className="btn btn-primary" disabled={guardando}>💾 Guardar datos</button>
      </form>
    </details>
  );
}

/**
 * Recepción y administración eligen qué profesionales atienden al paciente. Solo ellos ven su ficha,
 * historia clínica, estudios y documentos. Al sacarle un turno con un médico, se le agrega solo.
 */
function MedicosAsignados({ paciente }: { paciente: Paciente }) {
  const qc = useQueryClient();
  const { data: medicos = [] } = useMedicos(true);
  const [ids, setIds] = useState<string[]>(paciente.medicosIds ?? []);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setIds(paciente.medicosIds ?? []), [paciente]);
  const cambio = [...ids].sort().join() !== [...(paciente.medicosIds ?? [])].sort().join();

  async function guardar() {
    setGuardando(true);
    try {
      await actualizarPaciente(paciente.dni, { medicosIds: ids });
      await qc.invalidateQueries({ queryKey: claves.paciente(paciente.dni) });
      setMensaje({ tipo: 'ok', texto: 'Profesionales actualizados.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="card">
      <h3>🔒 Profesionales que lo atienden</h3>
      <p className="texto-suave">
        Solo estos médicos pueden ver la ficha, la historia clínica, los estudios y las recetas de {paciente.nombre.split(' ')[0]}.
        Cuando le das un turno con otro profesional, se agrega solo. Quitá a alguien si ya no lo atiende.
      </p>
      {medicos.length === 0 ? <Vacio>No hay profesionales cargados.</Vacio> : (
        <div className="chips">
          {medicos.map((m) => {
            const activo = ids.includes(m.id);
            return (
              <label key={m.id} className={`chip${activo ? ' chip--activo' : ''}`}>
                <input type="checkbox" className="sr-only" checked={activo}
                  onChange={() => { setIds(activo ? ids.filter((x) => x !== m.id) : [...ids, m.id]); setMensaje(null); }} />
                {activo ? '✓ ' : ''}{m.nombre}
              </label>
            );
          })}
        </div>
      )}
      {ids.length === 0 && <Aviso tipo="alerta">Ningún médico puede ver a este paciente.</Aviso>}
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <button type="button" className="btn btn-primary" onClick={() => void guardar()} disabled={!cambio || guardando}>
        {guardando ? 'Guardando...' : 'Guardar profesionales'}
      </button>
    </div>
  );
}

function HistorialTurnos({ dni }: { dni: string }) {
  const { rol, medicoId } = useUsuario();
  const qc = useQueryClient();
  const [abierto, setAbierto] = useState<Turno | null>(null);
  const hoy = hoyLocal();
  const { data: turnos, isLoading } = useQuery({
    queryKey: ['turnos-paciente', dni, rol === 'MEDICO' ? medicoId : null],
    queryFn: () => turnosDePaciente(dni, rol === 'MEDICO' ? medicoId : null),
  });
  return (
    <div className="card">
      <h3>Turnos {rol === 'MEDICO' ? 'conmigo' : ''} ({turnos?.length ?? 0})</h3>
      {isLoading ? <Cargando /> : !turnos?.length ? <Vacio>Sin turnos registrados.</Vacio> : (
        <div className="tabla-scroll">
          <table className="tabla tabla--compacta">
            <thead><tr><th>Fecha</th><th>Profesional</th><th>Estudio</th><th>Cobertura</th><th>Estado</th><th>Atención</th></tr></thead>
            <tbody>
              {turnos.map((t) => (
                <tr key={t.id} className={t.fecha === hoy && t.estado !== 'CANCELADO' ? 'fila-hoy' : undefined}>
                  <td>{fechaConDia(t.fecha)} {t.hora} hs{t.fecha === hoy && <span className="etiqueta-hoy">HOY</span>}</td>
                  <td>{t.medicoNombre}</td>
                  <td><EstudioBadge nombre={t.motivo} /></td>
                  <td>{t.modalidadPago === 'Particular' ? 'Particular' : t.obraSocialNombre}</td>
                  <td><EstadoTurnoBadge estado={t.estado} /></td>
                  <td>
                    <BotonAtender turno={t} esHoy={t.fecha === hoy} alAbrir={() => setAbierto(t)} />
                    <EtiquetaCobro turno={t} />
                    {t.notas && <div className="texto-suave notas-turno" title={t.notas}>📝 {t.notas}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AtenderTurno
        turno={abierto}
        alCerrar={() => setAbierto(null)}
        alGuardar={() => void qc.invalidateQueries({ queryKey: ['turnos-paciente', dni] })}
      />
    </div>
  );
}

function DocumentosDelPaciente({ dni }: { dni: string }) {
  const { data: docs, isLoading } = useQuery({ queryKey: ['documentos', dni], queryFn: () => documentosDePaciente(dni) });
  return (
    <div className="card">
      <h3>Recetas y documentos ({docs?.length ?? 0})</h3>
      {isLoading ? <Cargando /> : !docs?.length ? <Vacio>Sin documentos emitidos.</Vacio> : docs.map((d) => (
        <div key={d.id} className="tarjeta-item" style={{ borderLeftColor: '#16a34a' }}>
          <div><strong>{TIPOS_DOCUMENTO[d.tipo]}</strong> · {fechaConDia(d.fecha)} · {d.medicoNombre}</div>
          <button type="button" className="btn btn-outline" onClick={() => imprimirDocumento(d)}>🖨️ Imprimir</button>
        </div>
      ))}
    </div>
  );
}

/** Solo administración: borra un paciente cargado por error (con sus turnos y estudios). */
function BotonBorrarPaciente({ paciente }: { paciente: Paciente }) {
  const qc = useQueryClient();
  const navegar = useNavigate();
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');

  async function borrar() {
    const seguro = await confirmar(
      `Vas a borrar a ${paciente.nombre} (DNI ${paciente.dni}).

Se borran también todos sus turnos, sus estudios y su cuenta del portal. No se puede deshacer.

Si tiene evoluciones o documentos en la historia clínica, el sistema no lo deja borrar.`,
      { titulo: "⚠️ Borrar paciente", aceptar: "Sí, borrar paciente", cancelar: "No, volver", peligro: true },
    );
    if (!seguro) return;
    setError('');
    try {
      await borrarPaciente(paciente.dni, setEstado);
      Sonidos.borrado();
      await qc.invalidateQueries();
      navegar('/intranet/pacientes');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEstado('');
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline texto-peligro" data-sonido onClick={() => void borrar()} disabled={!!estado}>
        {estado || '🗑️ Borrar paciente'}
      </button>
      {error && <div style={{ flexBasis: '100%' }}><Aviso tipo="error">{error}</Aviso></div>}
    </>
  );
}
