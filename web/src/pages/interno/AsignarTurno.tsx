import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { obtenerPaciente } from '../../api/datos';
import { Funciones } from '../../api/funciones';
import { useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Campo, Modal, OpcionesObraSocial } from '../../components/ui';
import { SelectorHorario } from '../../components/SelectorHorario';
import { TIPOS_ESTUDIO } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { soloDigitos } from '../../lib/texto';
import type { Estudio, Paciente } from '../../types';
import { AvisoAparatos } from '../../components/Aparatos';
import { UBICACION_INICIAL } from '../../config/ubicacion';

const INICIAL = {
  dni: '', nombre: '', telefono: '', email: '', ...UBICACION_INICIAL,
  motivo: TIPOS_ESTUDIO[0].nombre as string,
  modalidad: 'Obra Social' as 'Obra Social' | 'Particular',
  obraSocial: '', medicoId: '', fecha: '', hora: '',
};

/**
 * Botón + formulario para que recepción (o el médico, en su agenda) asigne un turno.
 * Con `pedido` no muestra botón: se abre para darle turno a un estudio que pidió el médico.
 */
export function AsignarTurno({ dniInicial = '', pedido, alTerminarPedido }: {
  dniInicial?: string;
  pedido?: Estudio | null;
  alTerminarPedido?: () => void;
}) {
  const { rol, medicoId: miMedicoId } = useUsuario();
  const esMedico = rol === 'MEDICO';
  const { data: medicos = [] } = useMedicos();
  const qc = useQueryClient();
  const [abierto, setAbierto] = useState(false);
  const [f, setF] = useState({ ...INICIAL, fecha: hoyLocal() });
  const [paciente, setPaciente] = useState<Paciente | null | undefined>(undefined); // undefined = sin buscar
  const [buscando, setBuscando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const modoPedido = pedido !== undefined;
  const [estudioId, setEstudioId] = useState('');

  function abrir(dni = dniInicial, motivo: string = INICIAL.motivo) {
    // Si hay un solo profesional, ya queda elegido.
    const unico = medicos.length === 1 ? medicos[0].id : '';
    setF({ ...INICIAL, fecha: hoyLocal(), dni, motivo, medicoId: esMedico ? (miMedicoId ?? '') : unico });
    setPaciente(undefined);
    setMensaje(null);
    setAbierto(true);
    if (dni) void buscar(dni);
  }

  useEffect(() => {
    if (!pedido) return;
    setEstudioId(pedido.id);
    abrir(pedido.pacienteId, pedido.tipo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  function cerrar() {
    setAbierto(false);
    setEstudioId('');
    if (modoPedido) alTerminarPedido?.();
  }

  async function buscar(valor = f.dni) {
    const dni = soloDigitos(valor);
    if (dni.length < 6) { setPaciente(undefined); return; }
    setBuscando(true);
    try {
      const p = await obtenerPaciente(dni);
      setPaciente(p);
      if (p) {
        setF((x) => ({
          ...x, dni, nombre: p.nombre, telefono: p.telefono ?? '', email: p.email ?? '',
          modalidad: p.obraSocial && p.obraSocial !== 'Particular' ? 'Obra Social' : 'Particular',
          obraSocial: p.obraSocial && p.obraSocial !== 'Particular' ? p.obraSocial : '',
        }));
      }
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setBuscando(false);
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje(null);
    if (paciente === undefined) return setMensaje({ tipo: 'error', texto: 'Primero buscá al paciente por DNI.' });
    if (!f.hora) return setMensaje({ tipo: 'error', texto: 'Elegí un horario disponible.' });
    setEnviando(true);
    try {
      await Funciones.reservarTurno({
        medicoId: f.medicoId,
        fecha: f.fecha,
        hora: f.hora,
        motivo: f.motivo,
        modalidadPago: f.modalidad,
        obraSocial: f.obraSocial,
        pacienteDni: soloDigitos(f.dni),
        pacienteNuevo: paciente ? undefined : { nombre: f.nombre, telefono: f.telefono, email: f.email, direccion: f.direccion },
        estudioId: estudioId || undefined,
      });
      void qc.invalidateQueries({ queryKey: ['horarios'] });
      void qc.invalidateQueries({ queryKey: ['aparatos'] });
      if (estudioId) {
        void qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
        setEstudioId('');
      }
      setMensaje({ tipo: 'ok', texto: `✅ Turno asignado a ${f.nombre}: ${fechaConDia(f.fecha)} a las ${f.hora} hs.` });
      setF((x) => ({ ...x, hora: '' }));
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
      await qc.invalidateQueries({ queryKey: ['horarios', f.medicoId, f.fecha] });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      {!modoPedido && <button type="button" className="btn-nav-pill btn-nav-solid" onClick={() => abrir()}>+ Asignar turno</button>}
      <Modal titulo={modoPedido ? 'Dar turno al estudio pedido' : 'Asignar nuevo turno'} abierto={abierto} alCerrar={cerrar} ancho={720}>
        {modoPedido && pedido && estudioId && (
          <Aviso tipo="info" sonido={false}>
            🔬 <strong>{pedido.tipo}</strong> pedido{pedido.solicitante ? ` por ${pedido.solicitante}` : ''} el {fechaConDia(pedido.fecha)}
            {pedido.motivo ? ` · ${pedido.motivo}` : ''}. Al guardar, sale de la lista de estudios para dar turno.
          </Aviso>
        )}
        <form onSubmit={enviar}>
          <fieldset className="grupo">
            <legend>Paciente</legend>
            <div className="grilla-2">
              <Campo etiqueta="DNI" obligatorio ayuda={buscando ? 'Buscando...' : undefined}>
                <input
                  value={f.dni}
                  inputMode="numeric"
                  onChange={(e) => { set('dni', e.target.value); setPaciente(undefined); }}
                  onBlur={() => void buscar()}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void buscar(); } }}
                  placeholder="Sin puntos"
                  required
                />
              </Campo>
              <div className="estado-busqueda">
                {paciente && <Aviso tipo="ok">✅ Paciente encontrado: <strong>{paciente.nombre}</strong></Aviso>}
                {paciente === null && <Aviso tipo="alerta">No está registrado: completá sus datos y se da de alta junto con el turno.</Aviso>}
              </div>
            </div>
            {paciente === null && (
              <div className="grilla-3">
                <Campo etiqueta="Nombre y apellido" obligatorio><input value={f.nombre} onChange={(e) => set('nombre', e.target.value)} required /></Campo>
                <Campo etiqueta="WhatsApp" obligatorio><input type="tel" value={f.telefono} onChange={(e) => set('telefono', e.target.value)} placeholder="3704556677" required /></Campo>
                <Campo etiqueta="Correo"><input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Campo>
              </div>
            )}
            {paciente === null && (
              <Campo etiqueta="Dirección" ayuda="Calle y número. La localidad y el barrio se completan al atenderlo o en sus datos personales.">
                <input value={f.direccion ?? ''} onChange={(e) => set('direccion', e.target.value)} placeholder="Ej: Jujuy 364" maxLength={120} autoComplete="street-address" />
              </Campo>
            )}
          </fieldset>

          <fieldset className="grupo">
            <legend>Turno</legend>
            <div className="grilla-3">
              <Campo etiqueta="Profesional" obligatorio>
                <select value={f.medicoId} onChange={(e) => { set('medicoId', e.target.value); set('hora', ''); }} disabled={esMedico} required>
                  <option value="">Elegí...</option>
                  {medicos.map((m) => <option key={m.id} value={m.id}>{m.nombre} — {m.especialidad}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Estudio / motivo" obligatorio>
                <select value={f.motivo} onChange={(e) => set('motivo', e.target.value)}>
                  {TIPOS_ESTUDIO.map((t) => <option key={t.nombre} value={t.nombre}>{t.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Modalidad">
                <select value={f.modalidad} onChange={(e) => set('modalidad', e.target.value as 'Obra Social' | 'Particular')}>
                  <option value="Obra Social">Obra social</option>
                  <option value="Particular">Particular</option>
                </select>
              </Campo>
            </div>
            <div className="grilla-3">
              {f.modalidad === 'Obra Social' && (
                <Campo etiqueta="Obra social" obligatorio>
                  <select value={f.obraSocial} onChange={(e) => set('obraSocial', e.target.value)} required>
                    <option value="">Elegí...</option>
                    <OpcionesObraSocial incluirParticular={false} />
                  </select>
                </Campo>
              )}
              <Campo etiqueta="Fecha" obligatorio>
                <input type="date" value={f.fecha} min={hoyLocal()} onChange={(e) => { set('fecha', e.target.value); set('hora', ''); }} required />
              </Campo>
              <Campo etiqueta="Hora" obligatorio>
                <SelectorHorario medicoId={f.medicoId} fecha={f.fecha} valor={f.hora} alCambiar={(h) => set('hora', h)} motivo={f.motivo} />
              </Campo>
            </div>
            <AvisoAparatos motivo={f.motivo} fecha={f.fecha} />
          </fieldset>

          {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
          <div className="fila-botones fila-botones--fin">
            <button type="button" className="btn btn-outline" onClick={cerrar}>Cerrar</button>
            <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Guardando...' : 'Guardar turno'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
