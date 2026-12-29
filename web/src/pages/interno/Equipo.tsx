import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { borrarMedico, crearMedico, guardarMedico, listarEquipo, migrarPesoAltura, quedanPesosEnDatosPersonales } from '../../api/datos';
import { Funciones, type DatosUsuarioPersonal } from '../../api/funciones';
import { claves, useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Avatar, Aviso, Cargando, Campo, Modal, Vacio } from '../../components/ui';
import { reducirFoto } from '../../lib/imagen';
import { TarjetaRespaldo } from '../../components/Respaldo';
import { TarjetaEspacioArchivos } from '../../components/EspacioArchivos';
import { DRA_SOSA, ESPECIALIDADES, NOMBRE_ROL } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { pesos } from '../../lib/texto';
import type { Medico, Usuario } from '../../types';
import { avisar, confirmar } from '../../lib/dialogos';

export function Equipo() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data: equipo, isLoading } = useQuery({ queryKey: ['equipo'], queryFn: listarEquipo });
  const { data: medicos = [] } = useMedicos(true);
  const [altaUsuario, setAltaUsuario] = useState(false);
  const [cambiandoRol, setCambiandoRol] = useState<Usuario | null>(null);
  const [editandoMedico, setEditandoMedico] = useState<Medico | 'nuevo' | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  async function sembrar() {
    try {
      const r = await Funciones.sembrarDatosIniciales();
      setMensaje({ tipo: 'ok', texto: `Listo: ${r.medicosCreados} profesionales y ${r.feriadosCreados} feriados cargados.` });
      await qc.invalidateQueries({ queryKey: claves.medicos });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  async function recalcular() {
    if (!await confirmar('¿Recalcular qué médico atiende a cada paciente a partir de los turnos? Solo agrega asignaciones, no quita ninguna.')) return;
    try {
      const r = await Funciones.recalcularAsignaciones();
      setMensaje({ tipo: 'ok', texto: `Listo: ${r.pacientes} pacientes y ${r.estudios} estudios actualizados.` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  async function asignarSinMedico() {
    const activos = medicos.filter((m) => m.activo !== false);
    const m = activos.find((x) => x.id === DRA_SOSA.medicoId) ?? activos[0];
    if (!m) return;
    if (!await confirmar(`¿Asignar a ${m.nombre} todos los pacientes que hoy no tienen ningún médico? No le quita pacientes a nadie.`)) return;
    try {
      const r = await Funciones.asignarPacientesSinMedico(m.id);
      setMensaje({ tipo: 'ok', texto: r.pacientes ? `Listo: ${r.pacientes} pacientes ahora los ve ${m.nombre}.` : 'No había pacientes sin médico.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  async function borrar(m: Medico) {
    if (!await confirmar(`¿Borrar a ${m.nombre}${m.matricula ? ` (matrícula ${m.matricula})` : ''}? Se borra también su agenda de horarios. No se puede deshacer.`)) return;
    try {
      await borrarMedico(m.id);
      setMensaje({ tipo: 'ok', texto: `${m.nombre} se borró.` });
      await qc.invalidateQueries({ queryKey: claves.medicos });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  async function cambiarAcceso(uid: string, activo: boolean) {
    try {
      await Funciones.cambiarAccesoUsuario({ uid, activo });
      await qc.invalidateQueries({ queryKey: ['equipo'] });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>🧑‍⚕️ Profesionales</h2>
          <p className="texto-suave">Solo la administración ve esta sección. Cada persona del equipo entra con su propio usuario.</p>
        </div>
      </div>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}

      <div className="card">
        <div className="fila-botones fila-botones--entre">
          <h3>Usuarios del equipo</h3>
          <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => setAltaUsuario(true)}>+ Nuevo usuario</button>
        </div>
        {isLoading ? <Cargando /> : !equipo?.length ? <Vacio>Todavía no hay usuarios.</Vacio> : (
          <div className="tabla-scroll">
            <table className="tabla tabla--compacta">
              <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Profesional</th><th>Acceso</th></tr></thead>
              <tbody>
                {equipo.map((u) => (
                  <tr key={u.uid} className={u.activo === false ? 'fila-cancelada' : undefined}>
                    <td><span className="celda-persona"><Avatar nombre={u.nombre} foto={u.fotoPerfil || medicos.find((m) => m.id === u.medicoId)?.foto} tam={34} />{u.nombre}</span></td>
                    <td>{u.email}</td>
                    <td>{NOMBRE_ROL[u.rol]}</td>
                    <td>{u.medicoId ? medicos.find((m) => m.id === u.medicoId)?.nombre ?? u.medicoId : '—'}</td>
                    <td>
                      {u.uid === usuario.uid ? <span className="texto-suave">Vos</span> : (
                        <div className="fila-botones" style={{ flexWrap: 'nowrap' }}>
                          <button type="button" className="btn btn-outline" onClick={() => setCambiandoRol(u)}>Cambiar rol</button>
                          {u.activo === false
                            ? <button type="button" className="btn btn-outline" onClick={() => void cambiarAcceso(u.uid, true)}>Reactivar</button>
                            : <button type="button" className="btn btn-outline texto-peligro" onClick={async () => { if (await confirmar(`¿Quitar el acceso de ${u.nombre}?`)) void cambiarAcceso(u.uid, false); }}>Desactivar</button>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="fila-botones fila-botones--entre">
          <h3>Profesionales</h3>
          <div className="fila-botones">
            {medicos.length === 0 && <button type="button" className="btn btn-outline" onClick={() => void sembrar()}>Cargar profesionales y feriados iniciales</button>}
            {medicos.length > 0 && <button type="button" className="btn btn-outline" onClick={() => void asignarSinMedico()} title="Los pacientes que no tienen ningún médico pasan a la Dra. Sosa">Asignar pacientes sin médico</button>}
            {medicos.length > 0 && <button type="button" className="btn btn-outline" onClick={() => void recalcular()} title="Asigna a cada médico los pacientes con los que tiene turnos">Recalcular pacientes de cada médico</button>}
            <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => setEditandoMedico('nuevo')}>+ Nuevo profesional</button>
          </div>
        </div>
        {medicos.length === 0 ? <Vacio>No hay profesionales cargados.</Vacio> : (
          <div className="tabla-scroll">
            <table className="tabla tabla--compacta">
              <thead><tr><th>Nombre</th><th>Especialidad</th><th>Matrícula</th><th>Consultorio</th><th>Consulta particular</th><th>Usuario</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {medicos.map((m) => (
                  <tr key={m.id} className={m.activo === false ? 'fila-cancelada' : undefined}>
                    <td><span className="celda-persona"><Avatar nombre={m.nombre} foto={m.foto || equipo?.find((u) => u.uid === m.uid)?.fotoPerfil} tam={34} />{m.nombre}</span></td><td>{m.especialidad}</td><td>{m.matricula || '—'}</td><td>{m.consultorio || '—'}</td>
                    <td>{pesos(m.valorConsulta || 0)}</td>
                    <td>{m.uid ? '✅ Vinculado' : <span className="texto-suave">Sin usuario</span>}</td>
                    <td>
                      {m.activo === false ? 'Inactivo' : 'Activo'}
                      {m.mostrarEnWeb && <><br /><small className="texto-suave">🌐 En la página</small></>}
                    </td>
                    <td>
                      <div className="fila-botones" style={{ flexWrap: 'nowrap' }}>
                        <button type="button" className="btn btn-outline" onClick={() => setEditandoMedico(m)}>Editar</button>
                        <button type="button" className="btn btn-outline texto-peligro" onClick={() => void borrar(m)} aria-label={`Borrar a ${m.nombre}`}>🗑️ Borrar</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <BuscarCuenta alElegir={setCambiandoRol} />
      <CambiarRol cuenta={cambiandoRol} medicos={medicos} alCerrar={() => setCambiandoRol(null)}
        alGuardar={(texto) => { setMensaje({ tipo: 'ok', texto }); void qc.invalidateQueries({ queryKey: ['equipo'] }); void qc.invalidateQueries({ queryKey: claves.medicos }); }} />

      <MigrarPesoAltura />
      <TarjetaRespaldo />
      <TarjetaEspacioArchivos />

      <AltaUsuario abierto={altaUsuario} alCerrar={() => setAltaUsuario(false)} medicos={medicos}
        alGuardar={async (texto) => { setAltaUsuario(false); setMensaje({ tipo: 'ok', texto }); await qc.invalidateQueries({ queryKey: ['equipo'] }); await qc.invalidateQueries({ queryKey: claves.medicos }); }} />
      <EditarMedico medico={editandoMedico} alCerrar={() => setEditandoMedico(null)}
        alGuardar={async () => { setEditandoMedico(null); await qc.invalidateQueries({ queryKey: claves.medicos }); }} />
    </div>
  );
}

function AltaUsuario({ abierto, alCerrar, alGuardar, medicos }: { abierto: boolean; alCerrar: () => void; alGuardar: (msg: string) => void; medicos: Medico[] }) {
  const vacio = { nombre: '', email: '', telefono: '', password: '', rol: 'RECEPCIONISTA' as DatosUsuarioPersonal['rol'], medicoId: '', especialidad: ESPECIALIDADES[0], matricula: '', consultorio: '', valorConsulta: '15000' };
  const [f, setF] = useState(vacio);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const sinUsuario = medicos.filter((m) => !m.uid && m.activo !== false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (f.password.length < 8) return setError('La contraseña inicial debe tener al menos 8 caracteres.');
    setEnviando(true);
    try {
      await Funciones.crearUsuarioPersonal({
        nombre: f.nombre.trim(), email: f.email.trim(), telefono: f.telefono, password: f.password, rol: f.rol,
        medico: f.rol === 'MEDICO'
          ? (f.medicoId ? { medicoId: f.medicoId } : { especialidad: f.especialidad, matricula: f.matricula, consultorio: f.consultorio, valorConsulta: Number(f.valorConsulta) })
          : undefined,
      });
      setF(vacio);
      alGuardar(`Usuario creado. Pasale a ${f.nombre} su correo y la contraseña inicial por un medio privado; puede cambiarla con “Olvidé mi contraseña”.`);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nuevo usuario del equipo" abierto={abierto} alCerrar={alCerrar} ancho={620}>
      <form onSubmit={enviar}>
        <div className="grilla-2">
          <Campo etiqueta="Nombre completo" obligatorio><input value={f.nombre} onChange={set('nombre')} required /></Campo>
          <Campo etiqueta="Rol" obligatorio>
            <select value={f.rol} onChange={set('rol')}>
              <option value="RECEPCIONISTA">Recepción</option>
              <option value="MEDICO">Médico</option>
              <option value="ADMIN">Administración</option>
            </select>
          </Campo>
          <Campo etiqueta="Correo" obligatorio><input type="email" value={f.email} onChange={set('email')} required autoComplete="off" /></Campo>
          <Campo etiqueta="Teléfono"><input type="tel" value={f.telefono} onChange={set('telefono')} /></Campo>
          <Campo etiqueta="Contraseña inicial" obligatorio ayuda="Mínimo 8 caracteres.">
            <input type="text" value={f.password} onChange={set('password')} required minLength={8} autoComplete="new-password" />
          </Campo>
        </div>
        {f.rol === 'MEDICO' && (
          <fieldset className="grupo">
            <legend>Profesional</legend>
            <Campo etiqueta="Vincular a un profesional ya cargado">
              <select value={f.medicoId} onChange={set('medicoId')}>
                <option value="">— Crear un profesional nuevo —</option>
                {sinUsuario.map((m) => <option key={m.id} value={m.id}>{m.nombre} ({m.especialidad})</option>)}
              </select>
            </Campo>
            {!f.medicoId && (
              <div className="grilla-2">
                <Campo etiqueta="Especialidad"><select value={f.especialidad} onChange={set('especialidad')}>{ESPECIALIDADES.map((e) => <option key={e}>{e}</option>)}</select></Campo>
                <Campo etiqueta="Matrícula"><input value={f.matricula} onChange={set('matricula')} placeholder="MN 114520" /></Campo>
                <Campo etiqueta="Consultorio"><input value={f.consultorio} onChange={set('consultorio')} /></Campo>
                <Campo etiqueta="Valor consulta particular"><input type="number" min="0" value={f.valorConsulta} onChange={set('valorConsulta')} /></Campo>
              </div>
            )}
          </fieldset>
        )}
        <Aviso tipo="error">{error}</Aviso>
        <div className="fila-botones fila-botones--fin">
          <button type="button" className="btn btn-outline" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Creando...' : 'Crear usuario'}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditarMedico({ medico, alCerrar, alGuardar }: { medico: Medico | 'nuevo' | null; alCerrar: () => void; alGuardar: () => void }) {
  const inicial = medico && medico !== 'nuevo' ? medico : { id: '', nombre: '', especialidad: ESPECIALIDADES[0], matricula: '', consultorio: '', valorConsulta: 15000, activo: true };
  const [f, setF] = useState<Medico>(inicial as Medico);
  const [error, setError] = useState('');
  const [clave, setClave] = useState<unknown>(null);
  const [acceso, setAcceso] = useState({ email: '', password: '' });
  const [guardando, setGuardando] = useState(false);
  if (clave !== medico) { setClave(medico); setF(inicial as Medico); setError(''); setAcceso({ email: '', password: '' }); }
  const sinUsuario = medico && medico !== 'nuevo' && !medico.uid;

  async function elegirFoto(archivo: File | undefined) {
    if (!archivo) return;
    try {
      setError('');
      setF((x) => ({ ...x, foto: '' }));
      const foto = await reducirFoto(archivo, 240);
      setF((x) => ({ ...x, foto }));
    } catch {
      setError('No se pudo leer la imagen. Probá con una foto JPG o PNG.');
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const conAcceso = sinUsuario && (acceso.email.trim() || acceso.password);
    if (conAcceso && !acceso.email.trim()) return setError('Escribí el correo con el que va a entrar.');
    if (conAcceso && acceso.password.length < 8) return setError('La contraseña inicial debe tener al menos 8 caracteres.');
    setGuardando(true);
    try {
      const datos = { ...f, nombre: f.nombre.trim(), valorConsulta: Number(f.valorConsulta) || 0 };
      if (medico === 'nuevo') {
        const { id: _id, ...resto } = datos;
        void _id;
        await crearMedico(resto);
      } else await guardarMedico(datos);
      // Primero los datos y después la cuenta: crear la cuenta vincula el usuario al profesional.
      if (conAcceso && medico && typeof medico !== 'string') {
        await Funciones.crearUsuarioPersonal({
          nombre: datos.nombre, email: acceso.email.trim(), telefono: '', password: acceso.password, rol: 'MEDICO',
          medico: { medicoId: medico.id },
        });
        void avisar(`Listo: ${datos.nombre} ya puede entrar con ${acceso.email.trim()} y la contraseña inicial. Desde "Mi perfil" puede cambiarla.`);
      }
      alGuardar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={medico === 'nuevo' ? 'Nuevo profesional' : 'Editar profesional'} abierto={!!medico} alCerrar={alCerrar}>
      <form onSubmit={guardar}>
        <div className="foto-profesional">
          <Avatar nombre={f.nombre || '?'} foto={f.foto} tam={72} />
          <div className="fila-botones">
            <label className="btn btn-outline">
              📷 {f.foto ? 'Cambiar foto' : 'Subir foto'}
              <input type="file" accept="image/*" hidden onChange={(e) => void elegirFoto(e.target.files?.[0])} />
            </label>
            {f.foto && <button type="button" className="btn btn-outline texto-peligro" onClick={() => setF({ ...f, foto: '' })}>Quitar</button>}
          </div>
        </div>
        <Campo etiqueta="Nombre" obligatorio><input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required /></Campo>
        <div className="grilla-2">
          <Campo etiqueta="Especialidad"><select value={f.especialidad} onChange={(e) => setF({ ...f, especialidad: e.target.value })}>{ESPECIALIDADES.map((x) => <option key={x}>{x}</option>)}</select></Campo>
          <Campo etiqueta="Matrícula"><input value={f.matricula ?? ''} onChange={(e) => setF({ ...f, matricula: e.target.value })} /></Campo>
          <Campo etiqueta="Consultorio"><input value={f.consultorio ?? ''} onChange={(e) => setF({ ...f, consultorio: e.target.value })} /></Campo>
          <Campo etiqueta="Valor consulta particular"><input type="number" min="0" value={f.valorConsulta} onChange={(e) => setF({ ...f, valorConsulta: Number(e.target.value) })} /></Campo>
        </div>
        {sinUsuario && (
          <fieldset className="grupo">
            <legend>Acceso al sistema</legend>
            <p className="texto-suave" style={{ marginTop: 0 }}>Todavía no tiene usuario. Completá esto para que pueda entrar; si lo dejás vacío, solo se guardan los datos.</p>
            <div className="grilla-2">
              <Campo etiqueta="Correo con el que va a entrar"><input type="email" value={acceso.email} onChange={(e) => setAcceso({ ...acceso, email: e.target.value })} autoComplete="off" /></Campo>
              <Campo etiqueta="Contraseña inicial" ayuda="Mínimo 8 caracteres. Después la cambia ella."><input type="text" value={acceso.password} onChange={(e) => setAcceso({ ...acceso, password: e.target.value })} autoComplete="new-password" /></Campo>
            </div>
          </fieldset>
        )}
        <label className="casilla-linea"><input type="checkbox" checked={f.activo !== false} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo (aparece para sacar turnos)</label>
        <label className="casilla-linea"><input type="checkbox" checked={!!f.mostrarEnWeb} onChange={(e) => setF({ ...f, mostrarEnWeb: e.target.checked })} /> Mostrar en la página pública (sección “Nuestros profesionales”)</label>
        <Aviso tipo="error">{error}</Aviso>
        <div className="fila-botones fila-botones--fin">
          <button type="button" className="btn btn-outline" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Buscar una cuenta que no está en el equipo (p. ej. alguien que se registró como paciente) para cambiarle el rol. */
function BuscarCuenta({ alElegir }: { alElegir: (u: Usuario) => void }) {
  const [texto, setTexto] = useState('');
  const [resultado, setResultado] = useState<Usuario[] | null>(null);
  const [error, setError] = useState('');
  const [buscando, setBuscando] = useState(false);

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!texto.trim()) return setError('Escribí el DNI o el correo de la cuenta.');
    setBuscando(true);
    try {
      setResultado(await Funciones.buscarCuentas(texto));
    } catch (err) {
      setError(mensajeError(err));
      setResultado(null);
    } finally {
      setBuscando(false);
    }
  }

  return (
    <div className="card">
      <h3>Cambiar el rol de una cuenta</h3>
      <p className="texto-suave">
        Si alguien del equipo se registró desde la página, quedó como <strong>paciente</strong>. Buscalo por su DNI o su correo y pasalo a Recepción, Médico o Administración.
      </p>
      <form className="fila-botones" onSubmit={buscar}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="DNI (sin puntos) o correo" aria-label="DNI o correo" style={{ flex: '1 1 220px' }} />
        <button type="submit" className="btn btn-primary" disabled={buscando}>{buscando ? 'Buscando…' : '🔎 Buscar'}</button>
      </form>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {resultado && !resultado.length && <Aviso tipo="alerta">No hay ninguna cuenta con ese DNI o correo. Puede que se haya registrado con otro correo, o que todavía no haya terminado el registro.</Aviso>}
      {resultado && resultado.length > 0 && (
        <ul className="lista-simple" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '0.5rem' }}>
          {resultado.map((u) => (
            <li key={u.uid} className="fila-botones fila-botones--entre" style={{ border: '1px solid var(--borde, #e2e8f0)', borderRadius: 10, padding: '0.5rem 0.75rem' }}>
              <span><strong>{u.nombre}</strong> · {u.email} · <em>{NOMBRE_ROL[u.rol] ?? u.rol}</em>{u.pacienteId ? ` · DNI ${u.pacienteId}` : ''}</span>
              <button type="button" className="btn btn-outline" onClick={() => alElegir(u)}>Cambiar rol</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ROLES_ELEGIBLES: Usuario['rol'][] = ['RECEPCIONISTA', 'MEDICO', 'ADMIN', 'PACIENTE'];

function CambiarRol({ cuenta, medicos, alCerrar, alGuardar }: {
  cuenta: Usuario | null;
  medicos: Medico[];
  alCerrar: () => void;
  alGuardar: (mensaje: string) => void;
}) {
  const [rol, setRol] = useState<Usuario['rol']>('RECEPCIONISTA');
  const [medicoId, setMedicoId] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [ultima, setUltima] = useState<string | null>(null);
  if (cuenta && cuenta.uid !== ultima) {
    setUltima(cuenta.uid);
    setRol(cuenta.rol === 'PACIENTE' ? 'RECEPCIONISTA' : cuenta.rol);
    setMedicoId(cuenta.medicoId ?? '');
    setError('');
  }
  if (!cuenta) return null;
  const libres = medicos.filter((m) => !m.uid || m.uid === cuenta.uid);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!cuenta) return;
    if (rol === cuenta.rol && (rol !== 'MEDICO' || medicoId === cuenta.medicoId)) return setError('No cambiaste nada: elegí otro rol (o otro profesional) y tocá Guardar.');
    if (rol === 'ADMIN' && !await confirmar(`¿Darle a ${cuenta.nombre} acceso total de administración (equipo, historias clínicas, respaldo)?`)) return;
    setGuardando(true);
    setError('');
    try {
      await Funciones.cambiarRolUsuario({ uid: cuenta.uid, rol, medicoId: rol === 'MEDICO' ? medicoId : undefined });
      alGuardar(`${cuenta.nombre} ahora es ${NOMBRE_ROL[rol]}. Tiene que cerrar sesión y volver a entrar para ver el cambio.`);
      setUltima(null);
      alCerrar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`Cambiar rol de ${cuenta.nombre}`} abierto={!!cuenta} alCerrar={() => { setUltima(null); alCerrar(); }} ancho={520}>
      <form onSubmit={guardar}>
        <p className="texto-suave">{cuenta.email} · hoy es <strong>{NOMBRE_ROL[cuenta.rol] ?? cuenta.rol}</strong></p>
        <Campo etiqueta="Nuevo rol" obligatorio>
          <select value={rol} onChange={(e) => setRol(e.target.value as Usuario['rol'])}>
            {ROLES_ELEGIBLES.filter((r) => r !== 'PACIENTE' || cuenta.pacienteId).map((r) => <option key={r} value={r}>{NOMBRE_ROL[r]}</option>)}
          </select>
        </Campo>
        {rol === 'MEDICO' && (
          <Campo etiqueta="Profesional al que corresponde" obligatorio ayuda={libres.length ? undefined : 'No hay profesionales sin usuario: crealo primero en "+ Nuevo profesional".'}>
            <select value={medicoId} onChange={(e) => setMedicoId(e.target.value)} required>
              <option value="">Elegí...</option>
              {libres.map((m) => <option key={m.id} value={m.id}>{m.nombre} — {m.especialidad}</option>)}
            </select>
          </Campo>
        )}
        {rol === 'RECEPCIONISTA' && <p className="texto-suave">Recepción da turnos, atiende y cobra, ve fichas y estudios. No ve historias clínicas.</p>}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div className="fila-botones fila-botones--fin">
          <button type="button" className="btn btn-outline" onClick={() => { setUltima(null); alCerrar(); }}>Cerrar</button>
          <button type="submit" className="btn btn-primary" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Una sola vez: el peso y la altura estaban en los datos personales (que ve recepción).
 * Los pasa a la historia clínica como primera medición, "fecha no registrada".
 */
function MigrarPesoAltura() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data: quedan = 0 } = useQuery({ queryKey: ['pesos-viejos'], queryFn: quedanPesosEnDatosPersonales });
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');
  if (!quedan && !estado) return null;

  async function migrar() {
    setError('');
    try {
      const n = await migrarPesoAltura(usuario, setEstado);
      setEstado(`Listo: se pasaron ${n} paciente${n === 1 ? '' : 's'} a la historia clínica.`);
      await qc.invalidateQueries({ queryKey: ['pesos-viejos'] });
    } catch (e) {
      setEstado('');
      setError(mensajeError(e));
    }
  }

  return (
    <div className="card">
      <h3>Pasar peso y altura a la historia clínica</h3>
      <p className="texto-suave">
        {quedan} paciente{quedan === 1 ? ' tiene' : 's tienen'} peso o altura en la ficha, sin fecha.
        Se pasan a la historia clínica como primera medición con “fecha no registrada” y se quitan de la ficha. Se hace una sola vez.
      </p>
      {estado && <Aviso tipo="ok">{estado}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {quedan > 0 && <button type="button" className="btn btn-primary" onClick={() => void migrar()} disabled={!!estado && !estado.startsWith('Listo')}>Pasar ahora</button>}
    </div>
  );
}
