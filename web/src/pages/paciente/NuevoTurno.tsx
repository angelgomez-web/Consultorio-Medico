import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Funciones } from '../../api/funciones';
import { useMedicos } from '../../api/hooks';
import { Aviso, Campo, OpcionesObraSocial } from '../../components/ui';
import { SelectorHorario } from '../../components/SelectorHorario';
import { AvisoAparatos } from '../../components/Aparatos';
import { ESPECIALIDADES, TIPOS_ESTUDIO } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { hoyLocal, sumarDias } from '../../lib/fechas';
import { pesos } from '../../lib/texto';
import { useMiFicha } from './Portal';

export function NuevoTurno() {
  const { data: ficha } = useMiFicha();
  const { data: medicos = [] } = useMedicos();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const medicoPedido = params.get('medico');
  const qc = useQueryClient();
  const hoy = hoyLocal();

  const [especialidad, setEspecialidad] = useState('');
  const [medicoId, setMedicoId] = useState('');
  const [motivo, setMotivo] = useState<string>(TIPOS_ESTUDIO[0].nombre);
  const [modalidad, setModalidad] = useState<'Obra Social' | 'Particular'>('Particular');
  const [obraSocial, setObraSocial] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [hora, setHora] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  // Precarga: obra social de la ficha. El profesional lo elige siempre la persona (obligatorio);
  // solo viene elegido si tocó "Sacar turno con…" en la página (?medico=id).
  useEffect(() => {
    if (!ficha) return;
    if (ficha.obraSocial && ficha.obraSocial !== 'Particular') {
      setModalidad('Obra Social');
      setObraSocial(ficha.obraSocial);
    }
    const elegido = medicos.find((m) => m.id === medicoPedido);
    if (elegido) {
      setEspecialidad(elegido.especialidad);
      setMedicoId(elegido.id);
    }
  }, [ficha, medicos, medicoPedido]);

  const medicosDeEspecialidad = medicos.filter((m) => m.especialidad === especialidad);
  const medico = medicos.find((m) => m.id === medicoId);

  async function reservar(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!hora) return setError('Elegí un horario disponible.');
    if (modalidad === 'Obra Social' && !obraSocial) return setError('Elegí tu obra social.');
    setEnviando(true);
    try {
      await Funciones.reservarTurno({ medicoId, fecha, hora, motivo, modalidadPago: modalidad, obraSocial });
      await qc.invalidateQueries({ queryKey: ['mis-turnos'] });
      navigate('/portal/turnos', { state: { reservado: true } });
    } catch (err) {
      setError(mensajeError(err));
      await qc.invalidateQueries({ queryKey: ['horarios', medicoId, fecha] });
      setHora('');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="card tarjeta-formulario">
      <h3>Solicitar nuevo turno</h3>
      <form onSubmit={reservar}>
        <Campo etiqueta="Especialidad" obligatorio>
          <select value={especialidad} onChange={(e) => { setEspecialidad(e.target.value); setMedicoId(''); setHora(''); }} required>
            <option value="">Elegí una especialidad...</option>
            {ESPECIALIDADES.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Profesional" obligatorio>
          <select value={medicoId} onChange={(e) => { setMedicoId(e.target.value); setHora(''); }} disabled={!especialidad} required>
            <option value="">{especialidad ? (medicosDeEspecialidad.length ? 'Elegí un profesional...' : 'No hay profesionales en esta especialidad') : 'Primero elegí la especialidad'}</option>
            {medicosDeEspecialidad.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Estudio / motivo de consulta" obligatorio>
          <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            {TIPOS_ESTUDIO.map((t) => <option key={t.nombre} value={t.nombre}>{t.nombre}</option>)}
          </select>
        </Campo>
        <div className="grilla-2">
          <Campo etiqueta="Modalidad">
            <select value={modalidad} onChange={(e) => setModalidad(e.target.value as 'Obra Social' | 'Particular')}>
              <option value="Obra Social">Obra social / prepaga</option>
              <option value="Particular">Particular</option>
            </select>
          </Campo>
          {modalidad === 'Obra Social' ? (
            <Campo etiqueta="Obra social" obligatorio>
              <select value={obraSocial} onChange={(e) => setObraSocial(e.target.value)} required>
                <option value="">Elegí...</option>
                <OpcionesObraSocial incluirParticular={false} />
              </select>
            </Campo>
          ) : (
            <Campo etiqueta="Valor de la consulta">
              <input value={medico ? pesos(medico.valorConsulta) : '—'} disabled />
            </Campo>
          )}
        </div>
        <div className="grilla-2">
          <Campo etiqueta="Fecha" obligatorio>
            <input type="date" value={fecha} min={hoy} max={sumarDias(hoy, 120)} onChange={(e) => { setFecha(e.target.value); setHora(''); }} required />
          </Campo>
          <Campo etiqueta="Horario disponible" obligatorio>
            <SelectorHorario medicoId={medicoId} fecha={fecha} valor={hora} alCambiar={setHora} motivo={motivo} />
          </Campo>
        </div>
        <AvisoAparatos motivo={motivo} fecha={fecha} />
        <Aviso tipo="error">{error}</Aviso>
        <button type="submit" className="btn btn-primary" disabled={enviando || !hora}>{enviando ? 'Reservando...' : 'Confirmar reserva'}</button>
      </form>
    </div>
  );
}
