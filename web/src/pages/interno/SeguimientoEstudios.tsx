import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { avanzarEstudio, crearEstudio, estudiosDePaciente, puedeAnularEstudio } from '../../api/datos';
import { pedirAnulacion } from '../../lib/anular';
import { claves, useMedicos } from '../../api/hooks';
import { CampoMedicoCabecera, textoMedicoCabecera } from '../../components/CampoMedicoCabecera';
import { useUsuario } from '../../auth/AuthContext';
import { AccionesEstudio } from '../../components/AccionesEstudio';
import { IlustracionEstudio } from '../../components/IlustracionEstudio';
import { Aviso, Cargando, Campo, Modal } from '../../components/ui';
import { ESTADO_ESTUDIO_ESTILO, TIPOS_ESTUDIO, type EstadoEstudio } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { ACEPTA_ARCHIVO, MAX_MB_ARCHIVO, subirArchivoEstudio, validarArchivo } from '../../lib/archivoEstudio';
import { guardarSonido, sonidoActivo, Sonidos } from '../../lib/sonidos';
import type { Estudio, Paciente } from '../../types';
import { EntregaEstudio } from '../../components/Entrega';
import { DibujoAparato, tieneDibujo } from '../../components/DibujoAparato';
import { ImcPaciente, TIPOS_CON_IMC } from '../../components/ImcPaciente';
import { BotonesEstudio } from '../../components/VerEstudio';

/** Seguimiento Indicado → Realizado → Informado → Entregado de los estudios de un paciente. */
export function SeguimientoEstudios({ paciente }: { paciente: Paciente }) {
  const { usuario, rol } = useUsuario();
  const qc = useQueryClient();
  const { data: estudios, isLoading } = useQuery({ queryKey: ['estudios', paciente.dni], queryFn: () => estudiosDePaciente(paciente.dni) });
  const [sonido, setSonido] = useState(sonidoActivo);
  const [indicarAbierto, setIndicarAbierto] = useState(false);
  const [tipoElegido, setTipoElegido] = useState<string | undefined>(undefined);
  const [informando, setInformando] = useState<Estudio | null>(null);
  const [error, setError] = useState('');

  const [verBorrados, setVerBorrados] = useState(false);
  const borrados = (estudios ?? []).filter((e) => e.borrado);
  // Los borrados no se ven (administración puede mostrarlos).
  const lista = (estudios ?? []).filter((e) => !e.borrado || (verBorrados && rol === 'ADMIN'));
  const cuenta = (e: EstadoEstudio) => lista.filter((x) => x.estado === e).length;
  const informados = cuenta('INFORMADO');
  const porcentaje = lista.length ? Math.round((informados / lista.length) * 100) : 0;

  async function refrescar() {
    await qc.invalidateQueries({ queryKey: ['estudios'] });
    await qc.invalidateQueries({ queryKey: claves.estudiosPendientes });
    void qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
  }

  async function anular(e: Estudio) {
    try {
      if (!await pedirAnulacion(e, usuario)) return;
      await refrescar();
    } catch (err) {
      setError(mensajeError(err));
    }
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
          <span className="texto-suave">Indicado → Realizado → Informado → Entregado</span>
        </div>
        <div className="fila-botones">
          <button type="button" className="btn btn-outline" aria-pressed={sonido}
            onClick={() => { const v = !sonido; setSonido(v); guardarSonido(v); }}>
            {sonido ? '🔊 Sonido: sí' : '🔇 Sonido: no'}
          </button>
          <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => { setTipoElegido(undefined); setIndicarAbierto(true); }}>+ Indicar estudio</button>
        </div>
      </div>
      <Aviso tipo="error">{error}</Aviso>

      {!isLoading && <MapaEstudios estudios={lista} alElegir={(tipo) => { setTipoElegido(tipo); setIndicarAbierto(true); }} />}

      {isLoading ? <Cargando /> : (
        <div className="seguimiento__cuerpo">
          <div className="seguimiento__lista">
            {lista.length === 0 ? <p className="vacio">Sin estudios todavía. Tocá “+ Indicar estudio” para empezar el seguimiento.</p> : lista.map((e) => {
              const est = ESTADO_ESTUDIO_ESTILO[e.estado];
              return (
                <div key={e.id} className="seg-fila" style={{ borderRightColor: est.color }}>
                  <div>
                    <div className="seg-fila__titulo">{e.tipo}{e.archivoNombre ? ' 📎' : ''}{e.borrado ? <span className="texto-suave"> · 🗑 borrado por {e.borradoPorNombre}</span> : null}</div>
                    <div className="texto-suave">{fechaConDia(e.fecha)} · {e.profesional}{e.solicitante ? ` · Solicitó: ${e.solicitante}` : ''}</div>
                    {e.motivo && <div className="texto-suave">Motivo: {e.motivo}</div>}
                    {e.diagnostico && <div className="texto-suave">Diagnóstico: <strong>{e.diagnostico}</strong></div>}
                    {e.marcapasos && <div className="texto-suave">🫀 Marcapasos: {e.marcapasos}</div>}
                    {e.estado === 'ANULADO' && <div className="texto-suave">Anulado por {e.anuladoPorNombre}: {e.anuladoMotivo}</div>}
                    {e.medicoCabecera && <div className="texto-suave">Médico de cabecera: {e.medicoCabecera}</div>}
                    {e.medicacion && <div className="texto-suave">Medicación: {e.medicacion}</div>}
                    {e.estado !== 'INDICADO' && <div className="texto-suave">Realizado el {fechaConDia(fechaRealizado(e))}</div>}
                  </div>
                  <div className="seg-fila__acciones">
                    <span className="insignia" style={{ background: est.color, color: '#fff', borderColor: est.color }}>{est.label}</span>
                    <span className="texto-suave">{est.sub}</span>
                    {e.estado === 'INDICADO' && <button type="button" className="btn btn-outline" onClick={() => void marcarRealizado(e)}>Marcar realizado</button>}
                    {e.estado === 'REALIZADO' && <button type="button" className="btn btn-outline" data-sonido onClick={() => { Sonidos.abrirInforme(); setInformando(e); }}>Cargar informe</button>}
                    {e.estado === 'INFORMADO' && <AccionesEstudio estudio={e} conAviso />}
                    <EntregaEstudio estudio={e} />
                    {puedeAnularEstudio(rol, e) && <button type="button" className="btn btn-outline btn-chico" data-sonido onClick={() => void anular(e)} title="Anular (no se borra)" aria-label={`Anular el estudio ${e.tipo}`}>Anular</button>}
                    <BotonesEstudio estudio={e} alCambiar={refrescar} />
                  </div>
                </div>
              );
            })}
            {rol === 'ADMIN' && borrados.length > 0 && (
              <button type="button" className="btn btn-outline btn-chico" onClick={() => setVerBorrados((v) => !v)}>
                {verBorrados ? 'Ocultar borrados' : `🗑 Mostrar borrados (${borrados.length})`}
              </button>
            )}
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
              <div><dt style={{ color: '#15803d' }}>Entregado</dt><dd>{lista.filter((x) => x.entregado).length}</dd></div>
            </dl>
          </aside>
        </div>
      )}

      <NuevoEstudio
        abierto={indicarAbierto}
        tipoInicial={tipoElegido}
        paciente={paciente}
        anteriores={lista}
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

/** Día en que se hizo: el que se cargó, o el día en que se marcó realizado. */
export function fechaRealizado(e: Estudio): string {
  if (e.estado === 'INDICADO') return '';
  // Si se le dio turno, se hizo ese día; si no, vale la fecha cargada.
  return e.turnoFecha || e.fecha;
}

/** El último realizado de un tipo (para ver cuándo se hizo el anterior). */
function ultimoRealizado(estudios: Estudio[], tipo: string): string {
  return estudios.filter((e) => e.tipo === tipo && e.estado !== 'INDICADO' && e.estado !== 'ANULADO' && !e.borrado).map(fechaRealizado).sort().pop() ?? '';
}

/** Orden de avance: el estado "más adelantado" de cada tipo de estudio del paciente. */
const AVANCE: Record<EstadoEstudio, number> = { ANULADO: 0, INDICADO: 1, REALIZADO: 2, INFORMADO: 3 };
const TEXTO_ESTADO: Record<EstadoEstudio, string> = { ANULADO: 'Anulado', INDICADO: 'Solicitado', REALIZADO: 'Hecho', INFORMADO: 'Informado ✓' };

/**
 * Todos los estudios de un vistazo: en gris los que el paciente no tiene,
 * en color los solicitados, hechos o informados. Tocando uno gris se indica.
 */
function MapaEstudios({ estudios, alElegir }: { estudios: Estudio[]; alElegir: (tipo: string) => void }) {
  const tipos = TIPOS_ESTUDIO.filter((t) => t.nombre !== 'Consulta');
  return (
    <section className="mapa-estudios__marco" aria-labelledby="titulo-pedir-estudio">
    <div className="mapa-estudios__cabecera">
      <h4 id="titulo-pedir-estudio">➕ Pedir un estudio</h4>
      <span className="texto-suave">Tocá el que querés indicar. El color muestra lo que ya tiene; el detalle está en la lista de abajo.</span>
    </div>
    <ul className="mapa-estudios" aria-label="Pedir un estudio">
      {tipos.map((t) => {
        // Los anulados y borrados no cuentan.
        const deEste = estudios.filter((e) => e.tipo === t.nombre && e.estado !== 'ANULADO' && !e.borrado);
        const mejor = deEste.reduce<EstadoEstudio | null>((m, e) => (!m || AVANCE[e.estado] > AVANCE[m] ? e.estado : m), null);
        const ultimo = ultimoRealizado(estudios, t.nombre);
        const clase = mejor ? `mapa-estudio mapa-estudio--${mejor.toLowerCase()}` : 'mapa-estudio mapa-estudio--apagado';
        return (
          <li key={t.nombre}>
            <button type="button" className={clase} style={{ ['--color-estudio' as string]: t.color, ['--fondo-estudio' as string]: t.bg }}
              onClick={() => alElegir(t.nombre)}
              title={mejor ? `${t.nombre}: ${TEXTO_ESTADO[mejor]}. Tocá para pedir otro.` : `${t.nombre}: sin pedir. Tocá para pedirlo.`}
              aria-label={`Pedir ${t.nombre}${mejor ? ` (ya tiene: ${TEXTO_ESTADO[mejor]})` : ''}`}>
              <span className="mapa-estudio__dibujo"><IlustracionEstudio tipo={t.nombre} tam={64} /></span>
              <span className="mapa-estudio__nombre">{t.nombre}</span>
              <span className="mapa-estudio__estado">
                {mejor ? TEXTO_ESTADO[mejor] : 'Sin pedir'}{deEste.length > 1 ? ` · ${deEste.length}` : ''}
              </span>
              {ultimo && <span className="mapa-estudio__ultimo">Último: {fechaCorta(ultimo)}</span>}
              <span className="mapa-estudio__pedir" aria-hidden="true">+ Pedir</span>
            </button>
          </li>
        );
      })}
    </ul>
    </section>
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

function fechaCorta(f: string) { const [a, m, d] = f.split('-'); return `${d}/${m}/${a}`; }

const ESTUDIO_VACIO = { tipo: TIPOS_ESTUDIO[2].nombre as string, motivo: '', solicitante: '', medicacion: '', medicoCabecera: '', diagnostico: '', marcapasos: '', fecha: hoyLocal(), estado: 'INDICADO' as EstadoEstudio, informe: '' };

export function NuevoEstudio({ abierto, paciente, alCerrar, alGuardar, profesional, uid, tipoInicial, anteriores }: {
  abierto: boolean;
  /** Estudios que ya tiene el paciente (para mostrar cuándo se hizo el último del mismo tipo). */
  anteriores?: Estudio[];
  tipoInicial?: string;
  paciente: Paciente | null;
  alCerrar: () => void;
  alGuardar: () => void | Promise<void>;
  profesional: string;
  uid: string;
}) {
  const [f, setF] = useState(ESTUDIO_VACIO);
  const { data: medicos = [] } = useMedicos();
  // Si se abrió tocando un estudio del mapa, ya viene elegido. El médico de cabecera sale de la ficha.
  useEffect(() => {
    if (!abierto) return;
    setF((x) => ({
      ...x,
      ...(tipoInicial ? { tipo: tipoInicial } : {}),
      medicoCabecera: x.medicoCabecera || (paciente ? textoMedicoCabecera(paciente, medicos) : ''),
    }));
  }, [abierto, tipoInicial, paciente, medicos]);
  const previos = (anteriores ?? []).filter((e) => e.tipo === f.tipo).sort((a, b) => (fechaRealizado(b) || b.fecha).localeCompare(fechaRealizado(a) || a.fecha));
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
        medicacion: f.medicacion, medicoCabecera: f.medicoCabecera,
        diagnostico: f.diagnostico, marcapasos: f.tipo === 'Holter' ? f.marcapasos : '',
        fecha: f.fecha, estado: f.estado, informe: f.estado === 'INDICADO' ? '' : f.informe.trim(), profesional, creadoPorUid: uid,
        // Indicado = todavía no se hizo: le aparece a secretaría para darle turno.
        pendienteDeTurno: f.estado === 'INDICADO',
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
      {(tieneDibujo(f.tipo) || (paciente && TIPOS_CON_IMC.includes(f.tipo))) && (
        <div className="ver-estudio__cabecera">
          <DibujoAparato tipo={f.tipo} />
          <div>{paciente && TIPOS_CON_IMC.includes(f.tipo) && <ImcPaciente dni={paciente.dni} />}</div>
        </div>
      )}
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
        <CampoMedicoCabecera etiqueta="Médico solicitante" valor={f.solicitante} medicos={medicos}
          alCambiar={(solicitante) => setF({ ...f, solicitante })} />
        <CampoMedicoCabecera valor={f.medicoCabecera} medicos={medicos}
          alCambiar={(medicoCabecera) => setF({ ...f, medicoCabecera })} />
        <Campo etiqueta="Estado">
          <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value as EstadoEstudio })}>
            <option value="INDICADO">Indicado (todavía no se hizo)</option>
            <option value="REALIZADO">Realizado (falta el informe)</option>
            <option value="INFORMADO">Informado (ya tiene informe)</option>
          </select>
        </Campo>
      </div>
      <div className="grilla-2">
        <Campo etiqueta="Diagnóstico (opcional)" ayuda="Ej.: hipertensión, arritmia, control post-infarto.">
          <input value={f.diagnostico} onChange={(e) => setF({ ...f, diagnostico: e.target.value })} maxLength={300} placeholder="Ej: Hipertensión" />
        </Campo>
        {f.tipo === 'Holter' && (
          <Campo etiqueta="Modelo de marcapasos (si tiene)" ayuda="Dejalo vacío si no tiene marcapasos.">
            <input value={f.marcapasos} onChange={(e) => setF({ ...f, marcapasos: e.target.value })} maxLength={120} placeholder="Ej: Medtronic Azure XT DR" />
          </Campo>
        )}
      </div>
      <Campo etiqueta="Medicación que toma" ayuda="Nombre y dosis. Importante en Holter y MAPA (antihipertensivos, antiarrítmicos).">
        <textarea rows={3} value={f.medicacion} onChange={(e) => setF({ ...f, medicacion: e.target.value })} maxLength={1000}
          placeholder="Ej: Enalapril 10 mg cada 12 h, Atenolol 50 mg a la mañana" />
      </Campo>
      {previos.length > 0 && (
        <div className="estudios-previos">
          <strong>{f.tipo}: ya tiene {previos.length === 1 ? 'uno' : previos.length}</strong>
          <ul>{previos.map((e) => (
            <li key={e.id}>{e.estado === 'INDICADO' ? `Pedido el ${fechaCorta(e.fecha)} (todavía no se hizo)` : `Realizado el ${fechaCorta(fechaRealizado(e))}${e.estado === 'INFORMADO' ? ' · informado' : ' · falta informe'}`}</li>
          ))}</ul>
        </div>
      )}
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
        {estudio?.medicoCabecera && <> · Cabecera: {estudio.medicoCabecera}</>}
      </p>
      {estudio?.diagnostico && <p className="texto-suave">Diagnóstico: <strong>{estudio.diagnostico}</strong></p>}
      {estudio?.marcapasos && <p className="texto-suave">🫀 Marcapasos: {estudio.marcapasos}</p>}
      {estudio?.medicacion && <p className="texto-suave">Medicación: {estudio.medicacion}</p>}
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
