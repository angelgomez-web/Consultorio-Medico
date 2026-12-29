import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, useBlocker, useParams } from 'react-router-dom';
import { actualizarPaciente, archivarPaciente, documentosDePaciente, obtenerHistoria, obtenerPaciente, restaurarPaciente, turnosDePaciente, turnosFuturosDePaciente } from '../../api/datos';
import { claves, useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { SiRol } from '../../auth/RutaProtegida';
import { Aviso, Cargando, Campo, EstadoTurnoBadge, EstudioBadge, Vacio } from '../../components/ui';
import { SelectorObraSocial } from '../../components/SelectorObraSocial';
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
import { avisar, confirmar, preguntar } from '../../lib/dialogos';
import { ListaEvoluciones, PestanaHistoria, PestanaInterconsulta, PestanaPami, PestanaRecetas } from './Historias';

const PESTANAS = [
  { id: 'ficha', icono: '📋', nombre: 'Historia clínica y evoluciones', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
  { id: 'interconsulta', icono: '🫀', nombre: 'Interconsulta y ECG', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
  { id: 'estudios', icono: '🔬', nombre: 'Estudios', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
  { id: 'riesgo', icono: '🩺', nombre: 'Riesgo quirúrgico', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
  { id: 'recetas', icono: '💊', nombre: 'Recetas', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
  { id: 'pami', icono: '🏛️', nombre: 'Historia PAMI', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
  { id: 'turnos', icono: '📅', nombre: 'Turnos', roles: ['MEDICO', 'RECEPCIONISTA', 'ADMIN'] },
] as const;

const AVISO_SIN_GUARDAR = 'Hay cambios sin guardar en esta pestaña. Si seguís, se pierden.';

/** Una sola pantalla por paciente: encabezado fijo y pestañas, cada una con su dirección. */
export function PacienteDetalle() {
  const { dni = '', pestana = 'ficha' } = useParams();
  const { rol } = useUsuario();
  const { data: paciente, isLoading, error } = useQuery({ queryKey: claves.paciente(dni), queryFn: () => obtenerPaciente(dni) });
  const [pendDatos, setPendDatos] = useState(false);
  const [pendHistoria, setPendHistoria] = useState(false);
  const sinGuardar = pendDatos || pendHistoria;
  const visibles = PESTANAS.filter((p) => rol && (p.roles as readonly string[]).includes(rol));
  const actual = visibles.find((p) => p.id === pestana);

  // Botón Atrás, links del menú o cambio de pestaña con cambios sin guardar: preguntar antes.
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => sinGuardar && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (bloqueo.state !== 'blocked') return;
    void confirmar(AVISO_SIN_GUARDAR, { titulo: 'Cambios sin guardar', aceptar: 'Salir sin guardar', cancelar: 'Quedarme', peligro: true })
      .then((salir) => { if (salir) { setPendDatos(false); setPendHistoria(false); bloqueo.proceed(); } else bloqueo.reset(); });
  }, [bloqueo]);
  useEffect(() => {
    if (!sinGuardar) return;
    const antes = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    addEventListener('beforeunload', antes);
    return () => removeEventListener('beforeunload', antes);
  }, [sinGuardar]);

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tipo="error">{mensajeError(error)}</Aviso>;
  if (!paciente) return <Aviso tipo="alerta">No existe un paciente con DNI {dni}. <Link to="/intranet/pacientes">Volver al buscador</Link></Aviso>;
  if (!actual) return <Navigate to={`/intranet/pacientes/${dni}/ficha`} replace />;

  return (
    <div className="pagina pantalla-paciente">
      <Link to="/intranet/pacientes" className="link-boton">← Volver a pacientes</Link>
      <div className="paciente-fijo">
      <EncabezadoPaciente paciente={paciente} />
      <nav className="pestanas pestanas--ficha" aria-label="Secciones del paciente">
        {visibles.map((p) => (
          <NavLink key={p.id} to={`/intranet/pacientes/${dni}/${p.id}`} className="pestana">
            <span className="pestana__icono" aria-hidden="true">{p.icono}</span>{p.nombre}
          </NavLink>
        ))}
      </nav>
      </div>
      <div role="tabpanel" aria-label={actual.nombre} className="panel-ficha">
        {actual.id === 'ficha' && (
          <>
            <PestanaDatos paciente={paciente} alCambiarPendiente={setPendDatos} />
            <PestanaHistoria paciente={paciente} alCambiarPendiente={setPendHistoria} />
            <ListaEvoluciones paciente={paciente} />
          </>
        )}
        {actual.id === 'pami' && <PestanaPami paciente={paciente} alCambiarPendiente={setPendHistoria} />}
        {actual.id === 'interconsulta' && <PestanaInterconsulta paciente={paciente} />}
        {actual.id === 'riesgo' && <PestanaInterconsulta paciente={paciente} modelo="riesgo" />}
        {actual.id === 'recetas' && <PestanaRecetas paciente={paciente} />}
        {actual.id === 'estudios' && <SeguimientoEstudios paciente={paciente} />}
        {actual.id === 'turnos' && <HistorialTurnos dni={paciente.dni} />}
      </div>
    </div>
  );
}

/** Siempre a la vista: quién es, cobertura y, para quien atiende, las alergias. */
function EncabezadoPaciente({ paciente }: { paciente: Paciente }) {
  const { rol } = useUsuario();
  const clinico = rol === 'MEDICO' || rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  const { data: historia } = useQuery({ queryKey: ['historia', paciente.dni], queryFn: () => obtenerHistoria(paciente.dni), enabled: clinico });
  const alergias = historia?.alergias?.trim();
  const wa = linkWhatsApp(paciente.telefono, `Hola ${paciente.nombre.split(' ')[0]}, te escribimos de ${CLINICA.nombre}.`);
  return (
    <div className="card ficha-cabecera encabezado-paciente">
      <div className="ficha-cabecera__identidad">
        <span className="avatar avatar--inicial avatar--grande" aria-hidden="true">{paciente.nombre.charAt(0)}</span>
        <div>
          <h2>{paciente.nombre}{paciente.archivado && <span className="insignia insignia--suave"> Archivado</span>}</h2>
          <p className="texto-suave">
            DNI <strong>{paciente.dni}</strong>
            {paciente.fechaNacimiento && <> · {calcularEdad(paciente.fechaNacimiento)}</>}
            {' · '}{paciente.obraSocial || 'Particular'}{paciente.nroAfiliado && ` (${paciente.nroAfiliado})`}
          </p>
          {clinico && historia && (
            <p className={alergias ? 'alergias alergias--si' : 'alergias'}>
              {alergias ? <>⚠️ Alergias: <strong>{alergias}</strong></> : 'Alergias: sin registrar'}
            </p>
          )}
        </div>
      </div>
      <div className="fila-botones">
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="boton-wa">📲 WhatsApp</a>}
        {!paciente.archivado && <AsignarTurno dniInicial={paciente.dni} />}
        <Link to={`/intranet/pacientes/${paciente.dni}/recetas`} className="btn-nav-pill btn-nav-outline">💊 Hacer receta</Link>
        <SiRol roles={['ADMIN']}><MasAcciones paciente={paciente} /></SiRol>
      </div>
      {paciente.archivado && (
        <Aviso tipo="alerta">
          Archivado{paciente.archivadoPorNombre ? ` por ${paciente.archivadoPorNombre}` : ''}{paciente.archivadoEn ? ` el ${paciente.archivadoEn.toDate().toLocaleDateString('es-AR')}` : ''}: {paciente.archivadoMotivo}
        </Aviso>
      )}
    </div>
  );
}

function PestanaDatos({ paciente, alCambiarPendiente }: { paciente: Paciente; alCambiarPendiente: (v: boolean) => void }) {
  return (
    <>
      <FichaEditable paciente={paciente} alCambiarPendiente={alCambiarPendiente} />
      <SiRol roles={['RECEPCIONISTA', 'ADMIN']}><MedicosAsignados paciente={paciente} /></SiRol>
    </>
  );
}

/** Solo administración: archivar (no borra nada) o restaurar. */
function MasAcciones({ paciente }: { paciente: Paciente }) {
  const qc = useQueryClient();
  const { usuario } = useUsuario();
  const [abierto, setAbierto] = useState(false);
  const [trabajando, setTrabajando] = useState(false);

  async function archivar() {
    setAbierto(false);
    setTrabajando(true);
    try {
      const futuros = await turnosFuturosDePaciente(paciente.dni);
      if (futuros.length > 0) {
        const lista = futuros.slice(0, 5).map((t) => `• ${fechaConDia(t.fecha)} ${t.hora} hs — ${t.motivo}`).join('\n');
        const seguir = await confirmar(
          `${paciente.nombre} tiene ${futuros.length} turno${futuros.length === 1 ? '' : 's'} de hoy en adelante:\n${lista}${futuros.length > 5 ? '\n…' : ''}\n\nConviene cancelarlos y avisarle antes de archivar. Archivar no los cancela.`,
          { titulo: 'Tiene turnos próximos', aceptar: 'Archivar igual', cancelar: 'Volver', peligro: true },
        );
        if (!seguir) return;
      }
      const motivo = await preguntar(
        `Vas a archivar a ${paciente.nombre} (DNI ${paciente.dni}). No se borra nada: deja de aparecer en la lista y se puede restaurar.\n\n¿Por qué se archiva?`,
        { titulo: 'Archivar paciente', aceptar: 'Archivar', cancelar: 'Volver' },
      );
      if (motivo === null) return;
      if (!motivo.trim()) { await avisar('Para archivar hay que escribir el motivo.'); return; }
      await archivarPaciente(paciente.dni, motivo, usuario);
      Sonidos.estado();
      await qc.invalidateQueries({ queryKey: ['pacientes'] });
      await qc.invalidateQueries({ queryKey: claves.paciente(paciente.dni) });
    } catch (e) {
      await avisar(mensajeError(e));
    } finally {
      setTrabajando(false);
    }
  }

  async function restaurar() {
    setAbierto(false);
    if (!await confirmar(`¿Restaurar a ${paciente.nombre}? Vuelve a aparecer en la lista de pacientes.`, { titulo: 'Restaurar paciente', aceptar: 'Restaurar' })) return;
    try {
      await restaurarPaciente(paciente.dni);
      Sonidos.exito();
      await qc.invalidateQueries({ queryKey: ['pacientes'] });
      await qc.invalidateQueries({ queryKey: claves.paciente(paciente.dni) });
    } catch (e) {
      await avisar(mensajeError(e));
    }
  }

  return (
    <div className="mas-acciones">
      <button type="button" className="btn btn-outline" aria-expanded={abierto} aria-haspopup="menu" disabled={trabajando}
        onClick={() => setAbierto(!abierto)}>
        {trabajando ? 'Un momento…' : 'Más acciones ▾'}
      </button>
      {abierto && (
        <div className="mas-acciones__menu" role="menu">
          {paciente.archivado
            ? <button type="button" role="menuitem" onClick={() => void restaurar()}>↩️ Restaurar paciente</button>
            : <button type="button" role="menuitem" onClick={() => void archivar()}>🗄️ Archivar paciente</button>}
        </div>
      )}
    </div>
  );
}

function FichaEditable({ paciente, alCambiarPendiente }: { paciente: Paciente; alCambiarPendiente: (v: boolean) => void }) {
  const qc = useQueryClient();
  const { data: medicos = [] } = useMedicos();
  const desde = (p: Paciente) => ({
    nombre: p.nombre, telefono: p.telefono ?? '', email: p.email ?? '', fechaNacimiento: p.fechaNacimiento ?? '',
    obraSocial: p.obraSocial ?? 'Particular', nroAfiliado: p.nroAfiliado ?? '',
    medicoCabecera: textoMedicoCabecera(p, medicos), direccion: p.direccion ?? '', barrio: p.barrio ?? '', ciudad: p.ciudad ?? '', provincia: p.provincia || 'Formosa',
  });
  const [f, setF] = useState(desde(paciente));
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setF(desde(paciente)), [paciente, medicos.length]);
  const pendiente = JSON.stringify(f) !== JSON.stringify(desde(paciente));
  useEffect(() => { alCambiarPendiente(pendiente); }, [pendiente, alCambiarPendiente]);
  useEffect(() => () => alCambiarPendiente(false), [alCambiarPendiente]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setMensaje(null); };

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!pendiente) return setMensaje({ tipo: 'ok', texto: 'No hay cambios nuevos para guardar: ya está todo guardado.' });
    setGuardando(true);
    try {
      await actualizarPaciente(paciente.dni, {
        ...f, nombre: f.nombre.trim(), email: f.email.trim().toLowerCase(),
        medicoCabecera: f.medicoCabecera.trim(), medicoCabeceraId: idMedicoPorNombre(f.medicoCabecera, medicos), direccion: (f.direccion ?? '').trim(),
      });
      await qc.invalidateQueries({ queryKey: claves.paciente(paciente.dni) });
      setMensaje({ tipo: 'ok', texto: 'Ficha guardada.' });
      setEditando(false);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setGuardando(false);
    }
  }

  const domicilio = [f.direccion, f.barrio, f.ciudad, f.provincia].filter(Boolean).join(', ');
  const nacimiento = f.fechaNacimiento ? f.fechaNacimiento.split('-').reverse().join('/') : '';

  // Resumen compacto: el formulario aparece solo al editar.
  if (!editando) {
    return (
      <div className="card ficha-resumen">
        <div className="ficha-resumen__cabecera">
          <h3>Ficha del paciente</h3>
          <button type="button" className="btn btn-outline btn-chico" onClick={() => { setEditando(true); setMensaje(null); }}>✏️ Editar ficha</button>
        </div>
        <dl className="ficha-resumen__datos">
          <div><dt>WhatsApp</dt><dd>{f.telefono || '—'}</dd></div>
          <div><dt>Correo</dt><dd>{f.email || '—'}</dd></div>
          <div><dt>Nacimiento</dt><dd>{nacimiento || '—'}</dd></div>
          <div><dt>Cobertura</dt><dd>{f.obraSocial}{f.nroAfiliado ? ` · ${f.nroAfiliado}` : ''}</dd></div>
          <div><dt>Médico de cabecera</dt><dd>{f.medicoCabecera || '—'}</dd></div>
          <div className="ficha-resumen__ancho"><dt>Domicilio</dt><dd>{domicilio || '—'}</dd></div>
        </dl>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      </div>
    );
  }

  return (
    <div className="card">
      <div className="ficha-resumen__cabecera">
        <h3>Editar ficha</h3>
        <button type="button" className="btn btn-outline btn-chico" onClick={() => { setF(desde(paciente)); setEditando(false); }}>Cancelar</button>
      </div>
      <form onSubmit={guardar}>
        <div className="grilla-3">
          <Campo etiqueta="Nombre y apellido" obligatorio><input value={f.nombre} onChange={set('nombre')} required /></Campo>
          <Campo etiqueta="WhatsApp"><input type="tel" value={f.telefono} onChange={set('telefono')} /></Campo>
          <Campo etiqueta="Correo" ayuda={paciente.uid ? undefined : 'Si el paciente crea su cuenta con este correo, se vincula solo.'}>
            <input type="email" value={f.email} onChange={set('email')} />
          </Campo>
          <Campo etiqueta="Fecha de nacimiento"><input type="date" value={f.fechaNacimiento} onChange={set('fechaNacimiento')} /></Campo>
          <Campo etiqueta="Obra social"><SelectorObraSocial valor={f.obraSocial} alCambiar={(v) => set('obraSocial')({ target: { value: v } })} placeholder="Escribí la obra social…" /></Campo>
          <Campo etiqueta="N° de afiliado"><input value={f.nroAfiliado} onChange={set('nroAfiliado')} /></Campo>
          <CampoMedicoCabecera valor={f.medicoCabecera} alCambiar={(t) => setF({ ...f, medicoCabecera: t })} medicos={medicos} />
        </div>
        <CamposUbicacion valor={f} alCambiar={(u) => setF({ ...f, ...u })} obligatorio={false} />
        <p className="texto-suave">El DNI no se puede modificar porque identifica al paciente en todos sus registros.</p>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando...' : '💾 Guardar ficha'}</button>
      </form>
    </div>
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
    if (!cambio) return setMensaje({ tipo: 'ok', texto: 'No cambiaste ningún médico: tocá un nombre para agregarlo o quitarlo, y después Guardar.' });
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

  const nombres = medicos.filter((m) => (paciente.medicosIds ?? []).includes(m.id)).map((m) => m.nombre).join(', ');
  return (
    <div className={`card profesionales-plegable${(paciente.medicosIds ?? []).length === 0 ? ' profesionales--sin' : ''}`}>
      <h3>👩‍⚕️ Médico que lo atiende: <span className="texto-suave">{nombres || 'ninguno'}</span></h3>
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
      {ids.length === 0 && <Aviso tipo="alerta">Ningún médico puede ver a este paciente: elegí quién lo atiende y tocá Guardar.</Aviso>}
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.5rem' }}>
        <button type="button" className="btn btn-primary" onClick={() => void guardar()} disabled={guardando}>
          {guardando ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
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

export function DocumentosDelPaciente({ dni }: { dni: string }) {
  const { data: docs, isLoading } = useQuery({ queryKey: ['documentos', dni], queryFn: () => documentosDePaciente(dni) });
  return (
    <div className="card">
      <h3>Recetas y documentos ({docs?.length ?? 0})</h3>
      {isLoading ? <Cargando /> : !docs?.length ? <Vacio>Sin documentos emitidos.</Vacio> : docs.map((d) => (
        <div key={d.id} className="tarjeta-item" style={{ borderLeftColor: '#16a34a' }}>
          <div><strong>{TIPOS_DOCUMENTO[d.tipo]}</strong> · {fechaConDia(d.fecha)} · {d.medicoNombre}{d.emitidoPorNombre ? ` · cargó ${d.emitidoPorNombre}` : ''}</div>
          <button type="button" className="btn btn-outline" onClick={() => imprimirDocumento(d)}>🖨️ Imprimir</button>
        </div>
      ))}
    </div>
  );
}
