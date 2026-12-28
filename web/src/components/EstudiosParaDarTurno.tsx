import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { borrarEstudio, descartarPedidoDeTurno, estudiosParaDarTurno, puedeAnularEstudio, puedeBorrarEstudio } from '../api/datos';
import { pedirAnulacion } from '../lib/anular';
import { useUsuario } from '../auth/AuthContext';
import { CLINICA } from '../config/constants';
import { AsignarTurno } from '../pages/interno/AsignarTurno';
import { mensajeError } from '../lib/errores';
import { diasEntre } from '../logic/fechas';
import { fechaConDia, hoyLocal } from '../lib/fechas';
import { Sonidos } from '../lib/sonidos';
import { linkWhatsApp } from '../lib/whatsapp';
import type { Estudio } from '../types';
import { Aviso, EstudioBadge } from './ui';
import { confirmar } from '../lib/dialogos';

/** Cuántos estudios pedidos esperan turno (para el número rojo del menú). */
export function useEstudiosParaDarTurno(habilitado: boolean) {
  return useQuery({
    queryKey: ['estudios-para-turno'],
    queryFn: estudiosParaDarTurno,
    enabled: habilitado,
    refetchInterval: 60_000,
  });
}

/**
 * Tarea de secretaría: los estudios que pidió el médico al atender y todavía no tienen turno.
 * "Dar turno" abre el formulario con el paciente y el estudio ya cargados.
 */
export function EstudiosParaDarTurno() {
  const qc = useQueryClient();
  const { rol, usuario } = useUsuario();
  const { data = [], error } = useEstudiosParaDarTurno(true);
  const [pedido, setPedido] = useState<Estudio | null>(null);
  const [errorAccion, setErrorAccion] = useState('');
  const hoy = hoyLocal();

  async function anular(e: Estudio) {
    setErrorAccion('');
    try {
      if (!await pedirAnulacion(e, usuario)) return;
      await qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
      void qc.invalidateQueries({ queryKey: ['estudios'] });
    } catch (err) {
      setErrorAccion(mensajeError(err));
    }
  }

  async function borrar(e: Estudio) {
    if (!await confirmar(`¿Borrar el ${e.tipo} de ${e.pacienteNombre}? Úsalo si se pidió por error: deja de aparecer en las listas y en el portal del paciente (queda registrado quién lo borró).`)) return;
    setErrorAccion('');
    try {
      await borrarEstudio(e, { uid: usuario.uid, nombre: usuario.nombre });
      Sonidos.borrado();
      await qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
      void qc.invalidateQueries({ queryKey: ['estudios'] });
    } catch (err) {
      setErrorAccion(mensajeError(err));
    }
  }

  async function quitar(e: Estudio) {
    if (!await confirmar(`¿Sacar el ${e.tipo} de ${e.pacienteNombre} de esta lista sin darle turno? (El estudio sigue en sus estudios como pedido.)`)) return;
    setErrorAccion('');
    try {
      await descartarPedidoDeTurno(e.id);
      Sonidos.borrado();
      await qc.invalidateQueries({ queryKey: ['estudios-para-turno'] });
    } catch (err) {
      setErrorAccion(mensajeError(err));
    }
  }

  // El formulario queda montado aunque la lista se vacíe al dar el último turno (así se ve el "listo").
  const formulario = <AsignarTurno pedido={pedido} alTerminarPedido={() => setPedido(null)} />;
  if (error) return <Aviso tipo="error" sonido={false}>No se pudieron leer los estudios pedidos: {mensajeError(error)}</Aviso>;
  if (!data.length) return formulario;

  return (
    <section className="card tareas-estudios" aria-label="Estudios para dar turno">
      <details open>
        <summary>
          <strong>📋 Estudios pedidos para dar turno</strong> <span className="contador-rojo">{data.length}</span>
          <span className="texto-suave"> · los pidió el médico al atender; hay que llamar al paciente y darle el turno</span>
        </summary>
        {errorAccion && <Aviso tipo="error">{errorAccion}</Aviso>}
        <ul className="tareas-estudios__lista">
          {data.map((e) => {
            const dias = diasEntre(e.fecha, hoy);
            const wa = e.pacienteTelefono
              ? linkWhatsApp(e.pacienteTelefono, `Hola ${e.pacienteNombre}, te escribimos de ${CLINICA.nombre} para darte el turno del estudio ${e.tipo} que te indicaron. ¿Qué día te queda bien?`)
              : '';
            return (
              <li key={e.id} className="tareas-estudios__item">
                <div className="tareas-estudios__datos">
                  <EstudioBadge nombre={e.tipo} />
                  <Link to={`/intranet/pacientes/${e.pacienteId}`}><strong>{e.pacienteNombre}</strong></Link>
                  <span className="texto-suave">
                    DNI {e.pacienteId}{e.solicitante ? ` · pidió ${e.solicitante}` : ''} · {fechaConDia(e.fecha)}
                    {dias > 0 ? ` (hace ${dias} día${dias === 1 ? '' : 's'})` : ' (hoy)'}
                  </span>
                  {e.motivo && <span className="texto-suave">Motivo: {e.motivo}</span>}
                  {e.diagnostico && <span className="texto-suave">Diagnóstico: {e.diagnostico}</span>}
                  {e.marcapasos && <span className="texto-suave">🫀 Marcapasos: {e.marcapasos}</span>}
                  {e.medicacion && <span className="texto-suave">Medicación: {e.medicacion}</span>}
                </div>
                <div className="fila-botones">
                  {wa && <a className="btn btn-outline" href={wa} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>}
                  <button type="button" className="btn btn-primary" onClick={() => setPedido(e)}>📅 Dar turno</button>
                  <button type="button" className="btn btn-outline" onClick={() => void quitar(e)} title="Sacar de la lista sin turno">✖</button>
                  {puedeBorrarEstudio(rol, e) && <button type="button" className="btn btn-outline btn-chico btn-borrar" onClick={() => void borrar(e)} title="Se pidió por error" aria-label={`Borrar el estudio ${e.tipo}`}>🗑 Borrar</button>}
                  {puedeAnularEstudio(rol, e) && <button type="button" className="btn btn-outline btn-chico" data-sonido onClick={() => void anular(e)} title="Anular (no se borra)" aria-label={`Anular el estudio ${e.tipo}`}>Anular</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </details>
      {formulario}
    </section>
  );
}
