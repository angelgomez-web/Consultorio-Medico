import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { actualizarPaciente, agregarEvolucion, guardarAtencionTurno, obtenerPaciente } from '../api/datos';
import { UBICACION_INICIAL, type Ubicacion } from '../config/ubicacion';
import { CamposUbicacion } from './CamposUbicacion';
import { useUsuario } from '../auth/AuthContext';
import { ESTADOS_TURNO, ESTADO_TURNO_ESTILO, MEDIOS_PAGO, type EstadoTurno, type MedioPago } from '../config/constants';
import { mensajeError } from '../lib/errores';
import { fechaConDia } from '../lib/fechas';
import { Sonidos } from '../lib/sonidos';
import { pesos } from '../lib/texto';
import type { Turno } from '../types';
import { Aviso, Campo, EstudioBadge, Modal } from './ui';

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

/** Etiqueta corta del cobro para tablas e historial. */
export function EtiquetaCobro({ turno }: { turno: Turno }) {
  if (!turno.cobrado) return null;
  return (
    <span className="etiqueta-cobro" title={turno.medioPago ? `Cobrado en ${turno.medioPago}` : 'Cobrado'}>
      💵 {pesos(turno.montoCobrado ?? 0)}{turno.medioPago ? ` · ${turno.medioPago}` : ''}
    </span>
  );
}

/**
 * La pantalla del turno que se está atendiendo: cambiar el estado, dejar indicaciones,
 * registrar el cobro y, si es médico, pasar las indicaciones a la historia clínica.
 */
export function AtenderTurno({ turno, alCerrar, alGuardar }: {
  turno: Turno | null;
  alCerrar: () => void;
  alGuardar?: () => void;
}) {
  const { usuario, rol } = useUsuario();
  const [estado, setEstado] = useState<EstadoTurno>('PENDIENTE');
  const [notas, setNotas] = useState('');
  const [aHistoria, setAHistoria] = useState(false);
  const [cobrado, setCobrado] = useState(false);
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState<MedioPago>('Efectivo');
  const [ubicacion, setUbicacion] = useState<Ubicacion>(UBICACION_INICIAL);
  const [ubicacionTocada, setUbicacionTocada] = useState(false);
  // La ficha, para completar el domicilio si falta (un médico solo ve la de sus pacientes).
  const { data: ficha } = useQuery({
    queryKey: ['paciente-atender', turno?.pacienteDni],
    queryFn: () => obtenerPaciente(turno!.pacienteDni).catch(() => null),
    enabled: !!turno,
  });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!turno) return;
    setEstado(turno.estado);
    setNotas(turno.notas ?? '');
    setAHistoria(false);
    setCobrado(!!turno.cobrado);
    setMonto(String(turno.cobrado ? turno.montoCobrado ?? 0 : turno.arancel || ''));
    setMedio(turno.medioPago ?? 'Efectivo');
    setError('');
    setUbicacionTocada(false);
  }, [turno]);

  useEffect(() => {
    if (ficha) setUbicacion({ provincia: ficha.provincia || UBICACION_INICIAL.provincia, ciudad: ficha.ciudad ?? '', barrio: ficha.barrio ?? '' });
  }, [ficha]);

  if (!turno) return null;
  const cancelado = turno.estado === 'CANCELADO';
  const esMedico = rol === 'MEDICO';
  const particular = turno.modalidadPago === 'Particular';

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!turno) return;
    const montoNum = Number(monto.replace(/\./g, '').replace(',', '.'));
    if (cobrado && (!Number.isFinite(montoNum) || montoNum < 0 || montoNum > 100_000_000)) {
      setError('Revisá el monto cobrado.');
      return;
    }
    if (estado === 'CANCELADO' && !confirm(`¿Cancelar el turno de ${turno.pacienteNombre}? El horario queda libre y no se puede deshacer.`)) return;
    setGuardando(true);
    setError('');
    try {
      await guardarAtencionTurno(turno.id, {
        estado,
        notas: notas.trim(),
        cobro: cobrado ? { monto: Math.round(montoNum), medioPago: medio } : null,
      }, usuario.uid);
      if (ficha && ubicacionTocada) {
        await actualizarPaciente(turno.pacienteDni, { provincia: ubicacion.provincia, ciudad: ubicacion.ciudad.trim(), barrio: ubicacion.barrio.trim() });
      }
      if (esMedico && aHistoria && notas.trim()) {
        await agregarEvolucion(turno.pacienteDni, `${turno.motivo || 'Consulta'} — ${notas.trim()}`, usuario.nombre, usuario.uid);
      }
      if (cobrado && !turno.cobrado) Sonidos.cobrado();
      else Sonidos.realizado();
      alGuardar?.();
      alCerrar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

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
          <span className="texto-suave">{particular ? `Particular · ${pesos(turno.arancel || 0)}` : turno.obraSocialNombre}</span>
        </div>
      </div>
      <div className="fila-botones" style={{ marginBottom: '0.75rem' }}>
        <Link to={`/intranet/pacientes/${turno.pacienteDni}`} className="btn btn-outline" onClick={alCerrar}>📋 Ver ficha</Link>
        {(esMedico || rol === 'ADMIN') && (
          <Link to={`/intranet/historias/${turno.pacienteDni}`} className="btn btn-outline" onClick={alCerrar}>🩺 Historia clínica</Link>
        )}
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
                  style={activo ? { background: est.bg, color: est.color, borderColor: est.border } : undefined}
                >
                  {est.label}
                </button>
              );
            })}
          </fieldset>

          <Campo etiqueta="Indicaciones / notas de la consulta">
            <textarea rows={4} maxLength={4000} value={notas} onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej.: control en 3 meses, continuar medicación, pedir ecocardiograma…" />
          </Campo>
          {esMedico && (
            <label className="atender__check">
              <input type="checkbox" checked={aHistoria} onChange={(e) => setAHistoria(e.target.checked)} />
              Guardar también como evolución en la historia clínica
            </label>
          )}

          {ficha && (
            <details className="atender__domicilio" open={!ficha.ciudad}>
              <summary>
                🏠 Domicilio del paciente{' '}
                {ficha.ciudad ? <span className="texto-suave">({ficha.ciudad}{ficha.barrio ? `, ${ficha.barrio}` : ''})</span> : <span className="atender__falta">falta completar</span>}
              </summary>
              <CamposUbicacion obligatorio={false} valor={ubicacion} alCambiar={(u) => { setUbicacion((x) => ({ ...x, ...u })); setUbicacionTocada(true); }} />
            </details>
          )}

          <fieldset className={`atender__cobro${cobrado ? ' atender__cobro--activo' : ''}`}>
            <legend>Cobro</legend>
            <label className="atender__check">
              <input type="checkbox" checked={cobrado} onChange={(e) => setCobrado(e.target.checked)} />
              <strong>Cobrado</strong>
              {!particular && <span className="texto-suave"> (obra social: marcalo solo si se cobró un plus o copago)</span>}
            </label>
            {cobrado && (
              <div className="grilla-2">
                <Campo etiqueta="Monto cobrado ($)" obligatorio>
                  <input inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value.replace(/[^\d.,]/g, ''))} required />
                </Campo>
                <Campo etiqueta="Medio de pago">
                  <select value={medio} onChange={(e) => setMedio(e.target.value as MedioPago)}>
                    {MEDIOS_PAGO.map((m) => <option key={m}>{m}</option>)}
                  </select>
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
          <div className="fila-botones fila-botones--fin">
            <button type="button" className="btn btn-outline" onClick={alCerrar}>Cerrar</button>
            <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
