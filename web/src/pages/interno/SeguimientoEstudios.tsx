import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { avanzarEstudio, crearEstudio, estudiosDePaciente } from '../../api/datos';
import { claves } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { AccionesEstudio } from '../../components/AccionesEstudio';
import { Aviso, Cargando, Campo, Modal } from '../../components/ui';
import { ESTADO_ESTUDIO_ESTILO, TIPOS_ESTUDIO, type EstadoEstudio } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { ACEPTA_ARCHIVO, MAX_MB_ARCHIVO, subirArchivoEstudio, validarArchivo } from '../../lib/archivoEstudio';
import { guardarSonido, sonidoActivo, Sonidos } from '../../lib/sonidos';
import type { Estudio, Paciente } from '../../types';

/** Seguimiento Indicado → Realizado → Informado de los estudios de un paciente. */
export function SeguimientoEstudios({ paciente }: { paciente: Paciente }) {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data: estudios, isLoading } = useQuery({ queryKey: ['estudios', paciente.dni], queryFn: () => estudiosDePaciente(paciente.dni) });
  const [sonido, setSonido] = useState(sonidoActivo);
  const [indicarAbierto, setIndicarAbierto] = useState(false);
  const [informando, setInformando] = useState<Estudio | null>(null);
  const [error, setError] = useState('');

  const lista = estudios ?? [];
  const cuenta = (e: EstadoEstudio) => lista.filter((x) => x.estado === e).length;
  const informados = cuenta('INFORMADO');
  const porcentaje = lista.length ? Math.round((informados / lista.length) * 100) : 0;

  async function refrescar() {
    await qc.invalidateQueries({ queryKey: ['estudios'] });
    await qc.invalidateQueries({ queryKey: claves.estudiosPendientes });
  }

  async function marcarRealizado(e: Estudio) {
    try {
      await avanzarEstudio(e.id, 'REALIZADO');
      if (sonido) Sonidos.realizado();
      await refrescar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div className="card seguimiento">
      <div className="seguimiento__cabecera">
        <div>
          <h3>Seguimiento de estudios</h3>
          <span className="texto-suave">Indicado → Realizado → Informado</span>
        </div>
        <div className="fila-botones">
          <svg width="140" height="28" viewBox="0 0 220 40" aria-hidden="true" className="seguimiento__ecg">
            <path d="M0 22 L40 22 L52 10 L62 34 L74 4 L86 38 L98 22 L140 22 L152 12 L162 30 L174 8 L186 34 L196 22 L220 22" fill="none" stroke="#0d9488" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <button type="button" className="btn btn-outline" aria-pressed={sonido}
            onClick={() => { const v = !sonido; setSonido(v); guardarSonido(v); }}>
            {sonido ? '🔊 Sonido: sí' : '🔇 Sonido: no'}
          </button>
          <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => setIndicarAbierto(true)}>+ Indicar estudio</button>
        </div>
      </div>
      <Aviso tipo="error">{error}</Aviso>

      {isLoading ? <Cargando /> : (
        <div className="seguimiento__cuerpo">
          <div className="seguimiento__lista">
            {lista.length === 0 ? <p className="vacio">Sin estudios todavía. Tocá “+ Indicar estudio” para empezar el seguimiento.</p> : lista.map((e) => {
              const est = ESTADO_ESTUDIO_ESTILO[e.estado];
              return (
                <div key={e.id} className="seg-fila" style={{ borderRightColor: est.color }}>
                  <div>
                    <div className="seg-fila__titulo">{e.tipo}{e.archivoNombre ? ' 📎' : ''}</div>
                    <div className="texto-suave">{fechaConDia(e.fecha)} · {e.profesional}{e.solicitante ? ` · Solicitó: ${e.solicitante}` : ''}</div>
                    {e.motivo && <div className="texto-suave">Motivo: {e.motivo}</div>}
                  </div>
                  <div className="seg-fila__acciones">
                    <span className="insignia" style={{ background: est.color, color: '#fff', borderColor: est.color }}>{est.label}</span>
                    <span className="texto-suave">{est.sub}</span>
                    {e.estado === 'INDICADO' && <button type="button" className="btn btn-outline" onClick={() => void marcarRealizado(e)}>Marcar realizado</button>}
                    {e.estado === 'REALIZADO' && <button type="button" className="btn btn-outline" data-sonido onClick={() => { Sonidos.abrirInforme(); setInformando(e); }}>Cargar informe</button>}
                    {e.estado === 'INFORMADO' && <AccionesEstudio estudio={e} conAviso />}
                  </div>
                </div>
              );
            })}
          </div>
          <aside className="seguimiento__resumen" aria-label="Resumen">
            <div className="seguimiento__numero">{informados} de {lista.length}</div>
            <div className="texto-suave">informados ({porcentaje}%)</div>
            <div className="barra-progreso" role="progressbar" aria-valuenow={porcentaje} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${porcentaje}%` }} />
            </div>
            <dl>
              {(['INDICADO', 'REALIZADO', 'INFORMADO'] as const).map((k) => (
                <div key={k}><dt style={{ color: ESTADO_ESTUDIO_ESTILO[k].color }}>{ESTADO_ESTUDIO_ESTILO[k].label}</dt><dd>{cuenta(k)}</dd></div>
              ))}
            </dl>
          </aside>
        </div>
      )}

      <NuevoEstudio
        abierto={indicarAbierto}
        paciente={paciente}
        alCerrar={() => setIndicarAbierto(false)}
        alGuardar={async () => { setIndicarAbierto(false); await refrescar(); }}
        profesional={usuario.nombre}
        uid={usuario.uid}
      />
      <CargarInforme
        estudio={informando}
        alCerrar={() => setInformando(null)}
        alGuardar={async () => { setInformando(null); if (sonido) Sonidos.informado(); await refrescar(); }}
      />
    </div>
  );
}

/** Elegir el archivo del informe (PDF o imagen). Suena al elegirlo. */
function CampoArchivo({ archivo, alCambiar, alError }: { archivo: File | null; alCambiar: (f: File | null) => void; alError: (m: string) => void }) {
  return (
    <Campo etiqueta={`Archivo del informe: PDF o imagen (opcional, hasta ${MAX_MB_ARCHIVO} MB)`}
      ayuda="El que genera el equipo (ecógrafo, Holter, ergómetro) o una foto/escaneo del informe.">
      <input
        type="file"
        accept={ACEPTA_ARCHIVO}
        onChange={(e) => {
          const elegido = e.target.files?.[0] ?? null;
          const problema = elegido && validarArchivo(elegido);
          if (problema) { alError(problema); e.target.value = ''; alCambiar(null); return; }
          if (elegido) Sonidos.archivoCargado();
          alCambiar(elegido);
        }}
      />
      {archivo && <span className="texto-suave">📎 {archivo.name} ({(archivo.size / 1024 / 1024).toFixed(1)} MB)</span>}
    </Campo>
  );
}

const ESTUDIO_VACIO = { tipo: TIPOS_ESTUDIO[2].nombre as string, motivo: '', solicitante: '', fecha: hoyLocal(), estado: 'INDICADO' as EstadoEstudio, informe: '' };

export function NuevoEstudio({ abierto, paciente, alCerrar, alGuardar, profesional, uid }: {
  abierto: boolean;
  paciente: Paciente | null;
  alCerrar: () => void;
  alGuardar: () => void | Promise<void>;
  profesional: string;
  uid: string;
}) {
  const [f, setF] = useState(ESTUDIO_VACIO);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState('');

  async function guardar() {
    if (!paciente) return setError('Elegí el paciente.');
    if (f.estado === 'INFORMADO' && !f.informe.trim() && !archivo) return setError('Para marcarlo como informado, escribí el informe o subí el archivo.');
    setGuardando('Guardando...');
    setError('');
    try {
      const id = await crearEstudio({
        paciente, tipo: f.tipo, titulo: f.tipo, motivo: f.motivo, solicitante: f.solicitante,
        fecha: f.fecha, estado: f.estado, informe: f.estado === 'INDICADO' ? '' : f.informe.trim(), profesional, creadoPorUid: uid,
      });
      if (archivo && f.estado !== 'INDICADO') {
        setGuardando('Subiendo archivo...');
        await avanzarEstudio(id, f.estado, undefined, await subirArchivoEstudio(id, archivo));
      }
      setF({ ...ESTUDIO_VACIO, tipo: f.tipo });
      setArchivo(null);
      await alGuardar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando('');
    }
  }

  return (
    <Modal titulo={`Nuevo estudio${paciente ? ` — ${paciente.nombre}` : ''}`} abierto={abierto} alCerrar={alCerrar} ancho={620}>
      <div className="grilla-2">
        <Campo etiqueta="Tipo de estudio" obligatorio>
          <select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            {TIPOS_ESTUDIO.map((t) => <option key={t.nombre} value={t.nombre}>{t.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Fecha" obligatorio><input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
        <Campo etiqueta="Motivo (opcional)" ayuda="¿Por qué se hace el estudio?">
          <input value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} maxLength={300} placeholder="Ej: control de hipertensión, dolor de pecho" />
        </Campo>
        <Campo etiqueta="Médico que lo solicitó (opcional)">
          <input value={f.solicitante} onChange={(e) => setF({ ...f, solicitante: e.target.value })} maxLength={120} placeholder="Ej: Dr. Pérez (clínico)" />
        </Campo>
        <Campo etiqueta="Estado">
          <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value as EstadoEstudio })}>
            <option value="INDICADO">Indicado (todavía no se hizo)</option>
            <option value="REALIZADO">Realizado (falta el informe)</option>
            <option value="INFORMADO">Informado (ya tiene informe)</option>
          </select>
        </Campo>
      </div>
      {f.estado !== 'INDICADO' && (
        <>
          <Campo etiqueta="Informe / resultados (escrito)">
            <textarea rows={4} value={f.informe} onChange={(e) => setF({ ...f, informe: e.target.value })} />
          </Campo>
          <CampoArchivo archivo={archivo} alCambiar={setArchivo} alError={setError} />
        </>
      )}
      <Aviso tipo="error">{error}</Aviso>
      <div className="fila-botones fila-botones--fin">
        <button type="button" className="btn btn-outline" onClick={alCerrar}>Cancelar</button>
        <button type="button" className="btn btn-primary" onClick={() => void guardar()} disabled={!!guardando}>{guardando || 'Guardar estudio'}</button>
      </div>
    </Modal>
  );
}

/** Cargar el informe: escrito, archivo (PDF o imagen), o las dos cosas. */
export function CargarInforme({ estudio, alCerrar, alGuardar }: { estudio: Estudio | null; alCerrar: () => void; alGuardar: () => void | Promise<void> }) {
  const [informe, setInforme] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState('');

  async function guardar() {
    if (!estudio) return;
    if (!informe.trim() && !archivo) return setError('Escribí el informe o subí el archivo (o las dos cosas).');
    setError('');
    try {
      let datosArchivo = null;
      if (archivo) {
        setGuardando('Subiendo archivo...');
        datosArchivo = await subirArchivoEstudio(estudio.id, archivo);
      }
      setGuardando('Guardando...');
      await avanzarEstudio(estudio.id, 'INFORMADO', informe.trim(), datosArchivo);
      setInforme('');
      setArchivo(null);
      await alGuardar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando('');
    }
  }

  return (
    <Modal titulo={`Informe — ${estudio?.tipo ?? ''}`} abierto={!!estudio} alCerrar={alCerrar} ancho={620}>
      <p className="texto-suave">
        {estudio?.pacienteNombre} · {estudio && fechaConDia(estudio.fecha)}
        {estudio?.motivo && <> · Motivo: {estudio.motivo}</>}
        {estudio?.solicitante && <> · Solicitó: {estudio.solicitante}</>}
      </p>
      <Campo etiqueta="Informe / resultados (escrito)">
        <textarea rows={7} value={informe} onChange={(e) => setInforme(e.target.value)} autoFocus />
      </Campo>
      <CampoArchivo archivo={archivo} alCambiar={setArchivo} alError={setError} />
      <Aviso tipo="error">{error}</Aviso>
      <div className="fila-botones fila-botones--fin">
        <button type="button" className="btn btn-outline" onClick={alCerrar}>Cancelar</button>
        <button type="button" className="btn btn-primary" onClick={() => void guardar()} disabled={!!guardando}>{guardando || 'Guardar y marcar informado'}</button>
      </div>
    </Modal>
  );
}
