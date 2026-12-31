import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { actualizarPaciente, agregarEvolucion, cambiarCoberturaTurno, crearEstudio, devolucionSugerida, estudiosDePaciente, guardarAtencionTurno, obtenerPaciente, solicitarCambioCobertura, TIPOS_COBRO, type TipoCobro } from '../api/datos';
import { linkAvisoDevolucion } from '../lib/whatsapp';
import { aparatoDelMotivo, NOMBRE_APARATO } from '../logic/dominio';
import { sumarDias } from '../logic/fechas';
import { Funciones } from '../api/funciones';
import { AvisoAparatos } from './Aparatos';
import { SelectorHorario } from './SelectorHorario';
import { ESTADOS_ABIERTOS } from '../logic/dominio';
import { UBICACION_INICIAL, type Ubicacion } from '../config/ubicacion';
import { CamposUbicacion } from './CamposUbicacion';
import { useUsuario } from '../auth/AuthContext';
import { ESTADOS_TURNO, ESTADO_TURNO_ESTILO, MEDIOS_PAGO, TIPOS_ESTUDIO, type EstadoTurno, type MedioPago } from '../config/constants';
import { mensajeError } from '../lib/errores';
import { fechaConDia, hoyLocal } from '../lib/fechas';
import { Sonidos } from '../lib/sonidos';
import { pesos } from '../lib/texto';
import type { Turno } from '../types';
import { Aviso, Campo, EstudioBadge, Modal } from './ui';
import { SelectorObraSocial } from './SelectorObraSocial';
import { confirmar } from '../lib/dialogos';

/**
 * Botón para abrir el turno. Una vez atendido o cobrado ya no invita a "Atender":
 * queda como "Atendido · ver" para consultar lo registrado.
 */
export function BotonAtender({ turno, esHoy, alAbrir }: { turno: Turno; esHoy: boolean; alAbrir: () => void }) {
  if (turno.estado === 'CANCELADO') return null;
  const cerrado = turno.estado === 'ATENDIDO' || !!turno.cobrado;
  if (cerrado) {
    return <button type="button" className="btn-atender btn-atender--hecho" onClick={alAbrir}>✅ Atendido · ver</button>;
  }
  return (
    <button type="button" className={`btn-atender${esHoy ? ' btn-atender--hoy' : ''}`} onClick={alAbrir}>
      {esHoy ? '🩺 Atender' : '✏️ Abrir'}
    </button>
  );
}

/** Etiqueta corta del cobro para tablas e historial. Particular sin cobrar: "Debe abonar". */
export function EtiquetaCobro({ turno }: { turno: Turno }) {
  if (!turno.cobrado) {
    if (turno.modalidadPago !== 'Particular' || turno.estado === 'CANCELADO' || turno.estado === 'AUSENTE') return null;
    return (
      <span className="etiqueta-debe" title="Consulta particular: abona en el consultorio el día del turno">
        💲 Debe abonar{turno.arancel ? ` ${pesos(turno.arancel)}` : ''}
      </span>
    );
  }
  return (
    <span className="etiqueta-cobro" title={turno.medioPago ? `Cobrado en ${turno.medioPago}` : 'Cobrado'}>
      💵 {pesos(turno.montoCobrado ?? 0)}{turno.medioPago ? ` · ${turno.medioPago}` : ''}
    </span>
  );
}

/** Monto predefinido del cobro al atender. */
const MONTO_COBRO_PREDEFINIDO = 60000;

const estadoAbierto = (e: EstadoTurno) => (ESTADOS_ABIERTOS as readonly string[]).includes(e);

/**
 * La pantalla del turno que se está atendiendo: cambiar el estado, dejar indicaciones,
 * registrar el cobro y, si es médico, pasar las indicaciones a la historia clínica.
 */
export function AtenderTurno({ turno, alCerrar, alGuardar, modificar = false }: {
  turno: Turno | null;
  alCerrar: () => void;
  alGuardar?: () => void;
  /** Abrir directamente en "Modificar turno" (día, horario, cobertura). */
  modificar?: boolean;
}) {
  const { usuario, rol } = useUsuario();
  const [estado, setEstado] = useState<EstadoTurno>('PENDIENTE');
  const [notas, setNotas] = useState('');
  const [aHistoria, setAHistoria] = useState(false);
  const [cobrado, setCobrado] = useState(false);
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState<MedioPago>('Efectivo');
  const [tipoCobro, setTipoCobro] = useState<TipoCobro>('Consulta');
  const [notaCobro, setNotaCobro] = useState('');
  const [ubicacion, setUbicacion] = useState<Ubicacion>(UBICACION_INICIAL);
  const [ubicacionTocada, setUbicacionTocada] = useState(false);
  // La ficha, para completar el domicilio si falta (un médico solo ve la de sus pacientes).
  const { data: ficha } = useQuery({
    queryKey: ['paciente-atender', turno?.pacienteDni],
    queryFn: () => obtenerPaciente(turno!.pacienteDni).catch(() => null),
    enabled: !!turno,
  });
  // Estudios que ya tiene pedidos (para no pedirlos dos veces).
  const { data: estudiosPac = [] } = useQuery({
    queryKey: ['estudios', turno?.pacienteDni],
    queryFn: () => estudiosDePaciente(turno!.pacienteDni).catch(() => []),
    enabled: !!turno,
  });
  const qc = useQueryClient();
  const [pedidos, setPedidos] = useState<string[]>([]);
  const [motivoPedido, setMotivoPedido] = useState('');
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [nuevaHora, setNuevaHora] = useState('');
  const [reprogramando, setReprogramando] = useState(false);
  const [nuevaCobertura, setNuevaCobertura] = useState('');
  const [motivoCambio, setMotivoCambio] = useState('');
  const [cambiandoCobertura, setCambiandoCobertura] = useState(false);
  const [avisoCobertura, setAvisoCobertura] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  // Holter / MAPA: al colocarlo, cuándo lo devuelve (viene calculado; se puede cambiar) y el aviso por WhatsApp.
  const tipoAparato = turno ? aparatoDelMotivo(turno.motivo) : null;
  const conAparato = !!tipoAparato && typeof turno?.aparato === 'number';
  const { data: devSugerida } = useQuery({
    queryKey: ['devolucion', turno?.id, turno?.devuelveFecha, turno?.devuelveHora],
    queryFn: () => devolucionSugerida(turno!),
    enabled: conAparato,
  });
  const [devFecha, setDevFecha] = useState('');
  const [devHora, setDevHora] = useState('');
  const [enviarAviso, setEnviarAviso] = useState(true);
  useEffect(() => {
    if (devSugerida) { setDevFecha(devSugerida.fecha); setDevHora(devSugerida.hora); }
  }, [devSugerida]);

  useEffect(() => {
    if (!turno) return;
    setEstado(turno.estado);
    setNotas(turno.notas ?? '');
    setAHistoria(false);
    setCobrado(!!turno.cobrado);
    // Monto que viene puesto al cobrar: $60.000 (la consulta online usa su propio precio, que ya se pagó antes).
    setMonto(String(turno.cobrado ? turno.montoCobrado ?? 0 : turno.online ? turno.arancel || '' : MONTO_COBRO_PREDEFINIDO));
    setMedio(turno.medioPago ?? 'Efectivo');
    setTipoCobro(turno.cobroTipo ?? (turno.modalidadPago === 'Particular' ? 'Consulta' : 'Plus'));
    setNotaCobro(turno.cobroNota ?? '');
    setError('');
    setUbicacionTocada(false);
    setPedidos([]);
    setMotivoPedido('');
    setNuevaFecha('');
    setNuevaHora('');
    setNuevaCobertura('');
    setMotivoCambio('');
    setAvisoCobertura('');
    setEnviarAviso(!turno.devuelveFecha && !!turno.pacienteTelefono);
  }, [turno]);

  useEffect(() => {
    if (ficha) setUbicacion({ provincia: ficha.provincia || UBICACION_INICIAL.provincia, ciudad: ficha.ciudad ?? '', barrio: ficha.barrio ?? '', direccion: ficha.direccion ?? '' });
  }, [ficha]);

  if (!turno) return null;
  const cancelado = turno.estado === 'CANCELADO';
  const esMedico = rol === 'MEDICO';
  const particular = turno.modalidadPago === 'Particular';
  const abierto = ESTADOS_ABIERTOS.includes(turno.estado);
  const yaPedidos = new Set(estudiosPac.filter((e) => e.estado === 'INDICADO').map((e) => e.tipo));
  const tiposPedibles = TIPOS_ESTUDIO.filter((t) => t.nombre !== 'Consulta');

  const gestiona = rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  const coberturaActual = turno.modalidadPago === 'Particular' ? 'Particular' : turno.obraSocialNombre;

  async function pedirCambioCobertura() {
    if (!turno) return;
    if (!nuevaCobertura || nuevaCobertura === coberturaActual) return setError('Elegí la cobertura nueva (distinta de la actual).');
    setCambiandoCobertura(true);
    setError('');
    try {
      if (rol === 'ADMIN') {
        if (!await confirmar(`¿Pasar el turno de ${turno.pacienteNombre} de "${coberturaActual}" a "${nuevaCobertura}"?`)) return;
        await cambiarCoberturaTurno(turno.id, nuevaCobertura, usuario.uid);
        Sonidos.estado();
        alGuardar?.();
        alCerrar();
      } else {
        await solicitarCambioCobertura(turno, nuevaCobertura, motivoCambio, { uid: usuario.uid, nombre: usuario.nombre });
        Sonidos.exito();
        void qc.invalidateQueries({ queryKey: ['solicitudes'] });
        setAvisoCobertura(`🎫 Pedido enviado a administración: pasar a "${nuevaCobertura}". Cuando lo apruebe, el turno cambia solo.`);
        setNuevaCobertura('');
        setMotivoCambio('');
      }
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCambiandoCobertura(false);
    }
  }

  async function reprogramar() {
    if (!turno) return;
    if (!nuevaFecha || !nuevaHora) return setError('Para reprogramar, elegí el día y el horario nuevos.');
    if (!await confirmar(`¿Pasar el turno de ${turno.pacienteNombre} al ${fechaConDia(nuevaFecha)} a las ${nuevaHora} hs? El horario actual queda libre.`)) return;
    setReprogramando(true);
    setError('');
    try {
      await Funciones.reprogramarTurno({ turnoId: turno.id, fecha: nuevaFecha, hora: nuevaHora });
      Sonidos.estado();
      void qc.invalidateQueries({ queryKey: ['horarios'] });
      void qc.invalidateQueries({ queryKey: ['aparatos'] });
      alGuardar?.();
      alCerrar();
    } catch (err) {
      setError(mensajeError(err));
      void qc.invalidateQueries({ queryKey: ['horarios', turno.medicoId, nuevaFecha] });
    } finally {
      setReprogramando(false);
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!turno) return;
    const montoNum = Number(monto.replace(/\./g, '').replace(',', '.'));
    if (cobrado && (!Number.isFinite(montoNum) || montoNum < 0 || montoNum > 100_000_000)) {
      setError('Revisá el monto cobrado.');
      return;
    }
    // Si se cobra, el turno queda atendido (salvo que lo hayan marcado cancelado o ausente).
    const estadoFinal: EstadoTurno = cobrado && estadoAbierto(estado) ? 'ATENDIDO' : estado;
    const colocado = conAparato && estadoFinal === 'ATENDIDO';
    const devolucion = colocado && devFecha && devHora ? { fecha: devFecha, hora: devHora } : null;
    if (colocado && !devolucion) { setError('Completá cuándo devuelve el aparato.'); return; }
    // La pestaña de WhatsApp se abre ya (si se abre después de guardar, el navegador la bloquea).
    const ventanaAviso = colocado && enviarAviso && turno.pacienteTelefono ? window.open('', '_blank') : null;
    if (estado === 'CANCELADO' && !await confirmar(`¿Cancelar el turno de ${turno.pacienteNombre}? El horario queda libre y no se puede deshacer.`)) return;
    setGuardando(true);
    setError('');
    try {
      await guardarAtencionTurno(turno.id, {
        estado: estadoFinal,
        notas: notas.trim(),
        cobro: cobrado ? { monto: Math.round(montoNum), medioPago: medio, tipo: tipoCobro, nota: notaCobro } : null,
        devolucion,
      }, usuario.uid);
      if (ventanaAviso && devolucion) ventanaAviso.location.href = linkAvisoDevolucion(turno, devolucion);
      void qc.invalidateQueries({ queryKey: ['aparatos'] });
      if (ficha && ubicacionTocada) {
        await actualizarPaciente(turno.pacienteDni, { provincia: ubicacion.provincia, ciudad: ubicacion.ciudad.trim(), barrio: ubicacion.barrio.trim(), direccion: (ubicacion.direccion ?? '').trim() });
      }
      if (pedidos.length) {
        if (!ficha) throw new Error('No se pudieron leer los datos personales del paciente para pedir los estudios. Probá de nuevo.');
        const solicitante = esMedico ? usuario.nombre : turno.medicoNombre;
        for (const tipo of pedidos) {
          await crearEstudio({
            paciente: ficha, tipo, titulo: tipo, motivo: motivoPedido.trim(), solicitante,
            fecha: hoyLocal(), estado: 'INDICADO', informe: '', profesional: '', creadoPorUid: usuario.uid,
            pendienteDeTurno: true,
          });
        }
        void qc.invalidateQueries({ queryKey: ['estudios'] });
        void qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
      }
      if (esMedico && aHistoria && notas.trim()) {
        await agregarEvolucion(turno.pacienteDni, `${turno.motivo || 'Consulta'} — ${notas.trim()}`, usuario.nombre, usuario.uid);
      }
      if (cobrado && !turno.cobrado) Sonidos.cobrado();
      else Sonidos.realizado();
      alGuardar?.();
      alCerrar();
    } catch (err) {
      ventanaAviso?.close();
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  const devolucionLarga = !!devFecha && devFecha !== sumarDias(turno.fecha, 1);
  // El botón dice lo que va a pasar: registrar la atención, actualizar el estado o guardar otros cambios.
  const estadoQueda: EstadoTurno = cobrado && estadoAbierto(estado) ? 'ATENDIDO' : estado;
  const textoGuardar = estadoQueda === 'ATENDIDO' && (turno.estado !== 'ATENDIDO' || (cobrado && !turno.cobrado))
    ? 'Registrar atención'
    : estadoQueda !== turno.estado ? 'Actualizar turno' : 'Guardar cambios';

  return (
    <Modal titulo={turno.estado === 'ATENDIDO' || turno.cobrado ? 'Turno atendido' : 'Atender turno'} abierto={!!turno} alCerrar={alCerrar} ancho={640}>
      <div className="atender__cabecera">
        <div>
          <strong className="atender__paciente">{turno.pacienteNombre}</strong>
          <div className="texto-suave">DNI {turno.pacienteDni}{turno.pacienteTelefono ? ` · ${turno.pacienteTelefono}` : ''}</div>
          <div className="texto-suave">
            {fechaConDia(turno.fecha)} · {turno.hora} hs · {turno.medicoNombre}
          </div>
        </div>
        <div className="atender__etiquetas">
          <EstudioBadge nombre={turno.motivo} />
          {typeof turno.aparato === 'number' && <span className="texto-suave">🔌 Aparato n.º {turno.aparato + 1}</span>}
          {turno.reprogramadoDe && <span className="texto-suave">↪ Reprogramado</span>}
          <span className="texto-suave">{particular ? `Particular · ${pesos(turno.arancel || 0)}` : turno.obraSocialNombre}</span>
        </div>
      </div>
      <div className="fila-botones" style={{ marginBottom: '0.75rem' }}>
        <Link to={`/intranet/pacientes/${turno.pacienteDni}/ficha`} className="btn btn-outline" onClick={alCerrar}>📋 Ficha e historia clínica</Link>
      </div>

      {cancelado ? <Aviso tipo="alerta">Este turno está cancelado.</Aviso> : (
        <form onSubmit={guardar}>
          <fieldset className="atender__estados">
            <legend>Estado</legend>
            {ESTADOS_TURNO.map((e) => {
              const est = ESTADO_TURNO_ESTILO[e];
              const activo = estado === e;
              return (
                <button
                  key={e}
                  type="button"
                  className="atender__estado"
                  aria-pressed={activo}
                  onClick={() => setEstado(e)}
                  style={{ '--tono': est.border, '--tono-texto': est.color, '--tono-fondo': est.bg } as CSSProperties}
                >
                  <span className="atender__estado-punto" aria-hidden="true" />
                  {est.label}
                  {activo && <span className="atender__estado-check" aria-hidden="true">✓</span>}
                </button>
              );
            })}
          </fieldset>

          {conAparato && estado === 'ATENDIDO' && tipoAparato && (
            <fieldset className="atender__colocacion">
              <legend>🔌 {NOMBRE_APARATO[tipoAparato]} colocado · aparato n.º {(turno.aparato ?? 0) + 1}</legend>
              <div className="grilla-2">
                <Campo etiqueta="Lo devuelve el día" obligatorio>
                  <input type="date" value={devFecha} min={sumarDias(turno.fecha, 1)} onChange={(e) => setDevFecha(e.target.value)} required />
                </Campo>
                <Campo etiqueta="A las" obligatorio>
                  <input type="time" value={devHora} onChange={(e) => setDevHora(e.target.value)} required />
                </Campo>
              </div>
              {devFecha && <p className="texto-suave" style={{ margin: 0 }}>Devuelve el <strong>{fechaConDia(devFecha)} a las {devHora} hs</strong>.{devolucionLarga ? ' Los sábados, domingos y feriados no se retiran aparatos.' : ''} Hasta entonces el aparato no se puede dar a otro paciente.</p>}
              {turno.pacienteTelefono ? (
                <label className="atender__check">
                  <input type="checkbox" checked={enviarAviso} onChange={(e) => setEnviarAviso(e.target.checked)} />
                  📲 Al guardar, mandarle el aviso de devolución por WhatsApp{devolucionLarga ? ' (con las indicaciones para el fin de semana)' : ''}
                </label>
              ) : <p className="texto-suave" style={{ margin: 0 }}>El paciente no tiene WhatsApp cargado: avisale cuándo devolverlo.</p>}
              {turno.devuelveFecha && turno.devuelveHora && turno.pacienteTelefono && (
                <a className="btn btn-outline btn-chico" href={linkAvisoDevolucion(turno, { fecha: turno.devuelveFecha, hora: turno.devuelveHora })} target="_blank" rel="noopener noreferrer">📲 Volver a mandar el aviso</a>
              )}
            </fieldset>
          )}

          <Campo etiqueta="Indicaciones / notas de la consulta">
            <textarea rows={2} maxLength={4000} value={notas} onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej.: control en 3 meses, continuar medicación, pedir ecocardiograma…" />
          </Campo>
          {esMedico && (
            <label className="atender__check">
              <input type="checkbox" checked={aHistoria} onChange={(e) => setAHistoria(e.target.checked)} />
              Guardar también como evolución en la historia clínica
            </label>
          )}

          {ficha && (
            <details className="atender__domicilio" open={!ficha.ciudad || !ficha.direccion}>
              <summary>
                🏠 Domicilio del paciente{' '}
                {ficha.ciudad ? <span className="texto-suave">({ficha.direccion ? `${ficha.direccion}, ` : ''}{ficha.ciudad}{ficha.barrio ? `, ${ficha.barrio}` : ''})</span> : <span className="atender__falta">falta completar</span>}
              </summary>
              <CamposUbicacion obligatorio={false} valor={ubicacion} alCambiar={(u) => { setUbicacion((x) => ({ ...x, ...u })); setUbicacionTocada(true); }} />
            </details>
          )}

          {ficha && (
            <details className="atender__pedir" open={pedidos.length > 0}>
              <summary>
                🔬 Pedir estudios{pedidos.length ? <span className="contador-rojo">{pedidos.length}</span> : null}
                <span className="texto-suave"> · secretaría le da el turno</span>
              </summary>
              <div className="atender__pedidos">
                {tiposPedibles.map((t) => {
                  const ya = yaPedidos.has(t.nombre);
                  const marcado = pedidos.includes(t.nombre);
                  return (
                    <label key={t.nombre} className={`atender__pedido${marcado ? ' atender__pedido--activo' : ''}`}
                      style={marcado ? { borderColor: t.color, background: t.bg } : undefined}>
                      <input type="checkbox" checked={marcado} disabled={ya}
                        onChange={(e) => setPedidos((p) => (e.target.checked ? [...p, t.nombre] : p.filter((x) => x !== t.nombre)))} />
                      {t.nombre}{ya && <small className="texto-suave"> (ya pedido)</small>}
                    </label>
                  );
                })}
              </div>
              {pedidos.length > 0 && (
                <Campo etiqueta="Motivo / diagnóstico presuntivo (opcional)">
                  <input maxLength={300} value={motivoPedido} onChange={(e) => setMotivoPedido(e.target.value)} placeholder="Ej.: palpitaciones, control de HTA" />
                </Campo>
              )}
              {pedidos.length > 0 && <p className="texto-suave" style={{ margin: 0 }}>Al guardar, quedan en Estudios del paciente como pedidos y le aparecen a secretaría en el Turnero para darle turno.</p>}
            </details>
          )}

          {(abierto || gestiona) && (
            <details className="atender__reprogramar" open={modificar || undefined}>
              <summary>✏️ Modificar turno <span className="texto-suave">· día, horario{gestiona ? ', cobertura' : ''}</span></summary>
              {abierto && (
                <div className="atender__bloque">
                  <strong>📅 Día y horario</strong>
                  <div className="grilla-2">
                    <Campo etiqueta="Nuevo día">
                      <input type="date" value={nuevaFecha} min={hoyLocal()} onChange={(e) => { setNuevaFecha(e.target.value); setNuevaHora(''); }} />
                    </Campo>
                    <Campo etiqueta="Nuevo horario">
                      <SelectorHorario medicoId={turno.medicoId} fecha={nuevaFecha} valor={nuevaHora} alCambiar={setNuevaHora} motivo={turno.motivo} />
                    </Campo>
                  </div>
                  <AvisoAparatos motivo={turno.motivo} fecha={nuevaFecha} />
                  <button type="button" className="btn btn-outline" disabled={reprogramando} onClick={() => void reprogramar()}>
                    {reprogramando ? 'Cambiando…' : 'Cambiar día y horario'}
                  </button>
                  <p className="texto-suave" style={{ margin: 0 }}>Se da el turno nuevo con los mismos datos y el actual queda cancelado (su horario se libera).</p>
                </div>
              )}
              {gestiona && (
                <div className="atender__bloque">
                  <strong>💳 Cobertura</strong> <span className="texto-suave">(hoy: {coberturaActual})</span>
                  <div className="grilla-2">
                    <Campo etiqueta="Pasar a">
                      <SelectorObraSocial valor={nuevaCobertura} placeholder="Escribí la obra social…" alCambiar={(v) => { setNuevaCobertura(v); setAvisoCobertura(''); }} />
                    </Campo>
                    {rol !== 'ADMIN' && (
                      <Campo etiqueta="Motivo (para administración)">
                        <input value={motivoCambio} maxLength={500} onChange={(e) => setMotivoCambio(e.target.value)} placeholder="Ej.: trajo el carnet de PAMI" />
                      </Campo>
                    )}
                  </div>
                  <button type="button" className="btn btn-outline" disabled={cambiandoCobertura}
                    onClick={() => void pedirCambioCobertura()}>
                    {cambiandoCobertura ? 'Enviando…' : rol === 'ADMIN' ? 'Cambiar cobertura' : '🎫 Pedir el cambio a administración'}
                  </button>
                  {rol !== 'ADMIN' && <p className="texto-suave" style={{ margin: 0 }}>Como afecta lo que se cobra, el cambio lo aprueba administración.</p>}
                  {avisoCobertura && <Aviso tipo="ok">{avisoCobertura}</Aviso>}
                </div>
              )}
            </details>
          )}

          <fieldset className={`atender__cobro${cobrado ? ' atender__cobro--activo' : ''}`}>
            <legend>Cobro</legend>
            <label className="atender__check">
              <input type="checkbox" checked={cobrado} onChange={(e) => { setCobrado(e.target.checked); if (e.target.checked && estadoAbierto(estado)) setEstado('ATENDIDO'); }} />
              <strong>Cobrado</strong>
              {!particular && <span className="texto-suave"> (obra social: marcalo solo si se cobró un plus o copago)</span>}
            </label>
            {cobrado && (
              <div className="atender__cobro-campos">
                <Campo etiqueta="Importe cobrado ($)" obligatorio>
                  <input inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value.replace(/[^\d.,]/g, ''))} required />
                </Campo>
                <Campo etiqueta="Medio de pago">
                  <select value={medio} onChange={(e) => setMedio(e.target.value as MedioPago)}>
                    {MEDIOS_PAGO.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Campo>
                <Campo etiqueta="Concepto">
                  <select value={tipoCobro} onChange={(e) => setTipoCobro(e.target.value as TipoCobro)}>
                    {TIPOS_COBRO.map((t) => <option key={t} value={t}>{t === 'Consulta' ? 'Consulta particular' : t}</option>)}
                  </select>
                </Campo>
                <Campo etiqueta="Observaciones (opcional)">
                  <input value={notaCobro} maxLength={300} placeholder="Ej.: pagó la mitad, debe el resto" onChange={(e) => setNotaCobro(e.target.value)} />
                </Campo>
              </div>
            )}
            {turno.cobrado && turno.cobradoEn && (
              <p className="texto-suave" style={{ margin: 0 }}>
                Registrado el {turno.cobradoEn.toDate().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}.
              </p>
            )}
          </fieldset>

          {error && <Aviso tipo="error">{error}</Aviso>}
          <div className="fila-botones fila-botones--fin atender__acciones">
            <button type="button" className="btn btn-outline" onClick={alCerrar}>Cerrar</button>
            <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : textoGuardar}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
