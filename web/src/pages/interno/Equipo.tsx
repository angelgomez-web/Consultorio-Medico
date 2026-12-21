import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { borrarMedico, crearMedico, guardarMedico, listarEquipo } from '../../api/datos';
import { Funciones, type DatosUsuarioPersonal } from '../../api/funciones';
import { claves, useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, Campo, Modal, Vacio } from '../../components/ui';
import { TarjetaRespaldo } from '../../components/Respaldo';
import { ESPECIALIDADES, NOMBRE_ROL } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { pesos } from '../../lib/texto';
import type { Medico } from '../../types';

export function Equipo() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data: equipo, isLoading } = useQuery({ queryKey: ['equipo'], queryFn: listarEquipo });
  const { data: medicos = [] } = useMedicos(true);
  const [altaUsuario, setAltaUsuario] = useState(false);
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
    if (!confirm('¿Recalcular qué médico atiende a cada paciente a partir de los turnos? Solo agrega asignaciones, no quita ninguna.')) return;
    try {
      const r = await Funciones.recalcularAsignaciones();
      setMensaje({ tipo: 'ok', texto: `Listo: ${r.pacientes} pacientes y ${r.estudios} estudios actualizados.` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  async function borrar(m: Medico) {
    if (!confirm(`¿Borrar a ${m.nombre}${m.matricula ? ` (matrícula ${m.matricula})` : ''}? Se borra también su agenda de horarios. No se puede deshacer.`)) return;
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
          <h2>🧑‍⚕️ Equipo y profesionales</h2>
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
                    <td>{u.nombre}</td>
                    <td>{u.email}</td>
                    <td>{NOMBRE_ROL[u.rol]}</td>
                    <td>{u.medicoId ? medicos.find((m) => m.id === u.medicoId)?.nombre ?? u.medicoId : '—'}</td>
                    <td>
                      {u.uid === usuario.uid ? <span className="texto-suave">Vos</span> : u.activo === false
                        ? <button type="button" className="btn btn-outline" onClick={() => void cambiarAcceso(u.uid, true)}>Reactivar</button>
                        : <button type="button" className="btn btn-outline texto-peligro" onClick={() => { if (confirm(`¿Quitar el acceso de ${u.nombre}?`)) void cambiarAcceso(u.uid, false); }}>Desactivar</button>}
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
            {medicos.length > 1 && <button type="button" className="btn btn-outline" onClick={() => void recalcular()} title="Asigna a cada médico los pacientes con los que tiene turnos">Recalcular pacientes de cada médico</button>}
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
                    <td>{m.nombre}</td><td>{m.especialidad}</td><td>{m.matricula || '—'}</td><td>{m.consultorio || '—'}</td>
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

      <TarjetaRespaldo />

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
  if (clave !== medico) { setClave(medico); setF(inicial as Medico); setError(''); }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    try {
      const datos = { ...f, nombre: f.nombre.trim(), valorConsulta: Number(f.valorConsulta) || 0 };
      if (medico === 'nuevo') {
        const { id: _id, ...resto } = datos;
        void _id;
        await crearMedico(resto);
      } else await guardarMedico(datos);
      alGuardar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <Modal titulo={medico === 'nuevo' ? 'Nuevo profesional' : 'Editar profesional'} abierto={!!medico} alCerrar={alCerrar}>
      <form onSubmit={guardar}>
        <Campo etiqueta="Nombre" obligatorio><input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required /></Campo>
        <div className="grilla-2">
          <Campo etiqueta="Especialidad"><select value={f.especialidad} onChange={(e) => setF({ ...f, especialidad: e.target.value })}>{ESPECIALIDADES.map((x) => <option key={x}>{x}</option>)}</select></Campo>
          <Campo etiqueta="Matrícula"><input value={f.matricula ?? ''} onChange={(e) => setF({ ...f, matricula: e.target.value })} /></Campo>
          <Campo etiqueta="Consultorio"><input value={f.consultorio ?? ''} onChange={(e) => setF({ ...f, consultorio: e.target.value })} /></Campo>
          <Campo etiqueta="Valor consulta particular"><input type="number" min="0" value={f.valorConsulta} onChange={(e) => setF({ ...f, valorConsulta: Number(e.target.value) })} /></Campo>
        </div>
        <label><input type="checkbox" checked={f.activo !== false} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo (aparece para sacar turnos)</label>
        <label><input type="checkbox" checked={!!f.mostrarEnWeb} onChange={(e) => setF({ ...f, mostrarEnWeb: e.target.checked })} /> Mostrar en la página pública (sección “Nuestros profesionales”)</label>
        <Aviso tipo="error">{error}</Aviso>
        <div className="fila-botones fila-botones--fin">
          <button type="button" className="btn btn-outline" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="btn btn-primary">Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
