import { useEffect, useState, type FormEvent } from 'react';
import { borrarEstudio, modificarEstudio, puedeBorrarEstudio } from '../api/datos';
import { useUsuario } from '../auth/AuthContext';
import { ESTADO_ESTUDIO_ESTILO, TIPOS_ESTUDIO } from '../config/constants';
import { ACEPTA_ARCHIVO, descargarArchivoEstudio, MAX_MB_ARCHIVO, subirArchivoEstudio, tieneArchivo, validarArchivo } from '../lib/archivoEstudio';
import { avisar, confirmar } from '../lib/dialogos';
import { mensajeError } from '../lib/errores';
import { fechaConDia } from '../lib/fechas';
import type { Estudio } from '../types';
import { DibujoAparato } from './DibujoAparato';
import { ImcPaciente, TIPOS_CON_IMC } from './ImcPaciente';
import { SelectorEstudio } from './SelectorEstudio';
import { Aviso, Campo, EstadoEstudioBadge, Modal } from './ui';

/** Botones de cada estudio en las listas: ver/modificar y borrar. */
export function BotonesEstudio({ estudio, alCambiar }: { estudio: Estudio; alCambiar: () => void | Promise<void> }) {
  const { usuario, rol } = useUsuario();
  const [abierto, setAbierto] = useState(false);
  const editable = estudio.estado !== 'ANULADO' && rol !== 'PACIENTE';

  async function borrar() {
    if (!await confirmar(`¿Borrar el estudio ${estudio.tipo} del ${fechaConDia(estudio.fecha)}? Deja de aparecer en las listas y en el portal del paciente.`)) return;
    try {
      await borrarEstudio(estudio, { uid: usuario.uid, nombre: usuario.nombre });
      await alCambiar();
    } catch (e) {
      void avisar(mensajeError(e));
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline btn-chico" onClick={() => setAbierto(true)} aria-label={`${editable ? 'Ver o modificar' : 'Ver'} el estudio ${estudio.tipo}`}>
        {editable ? '✏️ Ver / Modificar' : '👁 Ver'}
      </button>
      {puedeBorrarEstudio(rol, estudio) && (
        <button type="button" className="btn btn-outline btn-chico btn-borrar" onClick={() => void borrar()} aria-label={`Borrar el estudio ${estudio.tipo}`}>🗑 Borrar</button>
      )}
      <VerEstudio estudio={abierto ? estudio : null} alCerrar={() => setAbierto(false)} alGuardar={async () => { setAbierto(false); await alCambiar(); }} />
    </>
  );
}

/** Todos los datos del estudio; si no está anulado, se pueden corregir y cambiar el archivo. */
export function VerEstudio({ estudio, alCerrar, alGuardar }: { estudio: Estudio | null; alCerrar: () => void; alGuardar: () => void | Promise<void> }) {
  const { rol } = useUsuario();
  const [f, setF] = useState({ tipo: '', fecha: '', solicitante: '', motivo: '', medicoCabecera: '', medicacion: '', informe: '', diagnostico: '', marcapasos: '' });
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [abriendo, setAbriendo] = useState(false);

  useEffect(() => {
    if (!estudio) return;
    setF({
      tipo: estudio.tipo, fecha: estudio.fecha, solicitante: estudio.solicitante ?? '', motivo: estudio.motivo ?? '',
      medicoCabecera: estudio.medicoCabecera ?? '', medicacion: estudio.medicacion ?? '', informe: estudio.informe ?? '',
      diagnostico: estudio.diagnostico ?? '', marcapasos: estudio.marcapasos ?? '',
    });
    setArchivo(null);
    setError('');
  }, [estudio]);

  if (!estudio) return null;
  const editable = estudio.estado !== 'ANULADO' && rol !== 'PACIENTE';
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const tipos: string[] = TIPOS_ESTUDIO.map((t) => t.nombre as string).filter((t) => t !== 'Consulta');
  if (!tipos.includes(estudio.tipo)) tipos.unshift(estudio.tipo);

  async function verArchivo() {
    if (!estudio) return;
    setAbriendo(true);
    try {
      window.open(URL.createObjectURL(await descargarArchivoEstudio(estudio)), '_blank', 'noopener');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setAbriendo(false);
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!estudio) return;
    setGuardando(true);
    setError('');
    try {
      const datosArchivo = archivo ? await subirArchivoEstudio(estudio.id, archivo) : null;
      await modificarEstudio(estudio.id, f, datosArchivo);
      await alGuardar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  const est = ESTADO_ESTUDIO_ESTILO[estudio.estado];
  return (
    <Modal titulo={`${estudio.tipo} · ${estudio.pacienteNombre}`} abierto={!!estudio} alCerrar={alCerrar} ancho={640}>
      <div className="ver-estudio__cabecera">
      <DibujoAparato tipo={estudio.tipo} />
      <div>
      <div className="ver-estudio__estado">
        <EstadoEstudioBadge estado={estudio.estado} /> <span className="texto-suave">{est.sub}</span>
        {estudio.borrado && <span className="texto-suave"> · 🗑 Borrado por {estudio.borradoPorNombre}</span>}
      </div>
      <p className="texto-suave" style={{ marginTop: 0 }}>
        DNI {estudio.pacienteId} · Cargado por {estudio.profesional || '—'}
        {estudio.turnoFecha ? ` · Turno el ${fechaConDia(estudio.turnoFecha)}` : ''}
        {estudio.estado === 'ANULADO' ? ` · Anulado por ${estudio.anuladoPorNombre}: ${estudio.anuladoMotivo}` : ''}
      </p>
      {TIPOS_CON_IMC.includes(estudio.tipo) && <ImcPaciente dni={estudio.pacienteId} />}
      </div>
      </div>

      <form onSubmit={guardar}>
        <fieldset disabled={!editable || guardando} className="ver-estudio__campos">
          <div className="grilla-2">
            <Campo etiqueta="Estudio">
              <SelectorEstudio valor={f.tipo} opciones={tipos} alCambiar={(v) => setF({ ...f, tipo: v })} obligatorio />
            </Campo>
            <Campo etiqueta="Fecha">
              <input type="date" value={f.fecha} onChange={set('fecha')} required />
            </Campo>
            <Campo etiqueta="Solicitó">
              <input value={f.solicitante} maxLength={120} onChange={set('solicitante')} />
            </Campo>
            <Campo etiqueta="Médico de cabecera">
              <input value={f.medicoCabecera} maxLength={120} onChange={set('medicoCabecera')} />
            </Campo>
          </div>
          <Campo etiqueta="Motivo">
            <input value={f.motivo} maxLength={300} onChange={set('motivo')} />
          </Campo>
          <div className="grilla-2">
            <Campo etiqueta="Diagnóstico">
              <input value={f.diagnostico} maxLength={300} onChange={set('diagnostico')} />
            </Campo>
            {(f.tipo === 'Holter' || f.marcapasos) && (
              <Campo etiqueta="Modelo de marcapasos (si tiene)">
                <input value={f.marcapasos} maxLength={120} onChange={set('marcapasos')} />
              </Campo>
            )}
          </div>
          <Campo etiqueta="Medicación">
            <input value={f.medicacion} maxLength={1000} onChange={set('medicacion')} />
          </Campo>
          <Campo etiqueta="Informe escrito">
            <textarea rows={5} value={f.informe} maxLength={20000} onChange={set('informe')} placeholder={editable ? 'Opcional' : ''} />
          </Campo>
        </fieldset>

        <div className="ver-estudio__archivo">
          <strong>📎 Archivo del informe:</strong>{' '}
          {tieneArchivo(estudio) ? (
            <>
              <span>{estudio.archivoNombre}</span>{' '}
              <button type="button" className="btn btn-outline btn-chico" disabled={abriendo} onClick={() => void verArchivo()}>{abriendo ? 'Abriendo…' : 'Ver archivo'}</button>
            </>
          ) : <span className="texto-suave">sin archivo</span>}
          {editable && (
            <Campo etiqueta={tieneArchivo(estudio) ? `Reemplazar por otro (PDF o imagen, hasta ${MAX_MB_ARCHIVO} MB)` : `Subir archivo (PDF o imagen, hasta ${MAX_MB_ARCHIVO} MB)`}>
              <input type="file" accept={ACEPTA_ARCHIVO} disabled={guardando} onChange={(e) => {
                const elegido = e.target.files?.[0] ?? null;
                const problema = elegido ? validarArchivo(elegido) : null;
                if (problema) { setError(problema); e.target.value = ''; setArchivo(null); return; }
                setError('');
                setArchivo(elegido);
              }} />
            </Campo>
          )}
        </div>

        <Aviso tipo="error">{error}</Aviso>
        <div className="fila-botones">
          {editable && <button type="submit" className="btn-nav-pill btn-nav-solid" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>}
          <button type="button" className="btn btn-outline" onClick={alCerrar}>Cerrar</button>
        </div>
        {editable && estudio.estado === 'REALIZADO' && <p className="texto-suave">Para pasarlo a <strong>Informado</strong>, usá <strong>Cargar informe</strong>.</p>}
      </form>
    </Modal>
  );
}

