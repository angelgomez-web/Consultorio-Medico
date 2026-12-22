import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { guardarAgendaAparatos, guardarEquipo, obtenerAgendaAparatos, obtenerEquipos } from '../api/datos';
import { Funciones } from '../api/funciones';
import { useUsuario } from '../auth/AuthContext';
import { aparatoDelMotivo, INTERVALOS_APARATOS, NOMBRE_APARATO, TIPOS_APARATO, type AgendaAparatos, type TipoAparato } from '../logic/dominio';
import { aMinutos } from '../lib/fechas';
import { Campo } from './ui';
import { mensajeError } from '../lib/errores';
import { Sonidos } from '../lib/sonidos';
import { Aviso } from './ui';
import { useEffect } from 'react';

/** "Holter: 1 de 2 aparatos libres ese día". No muestra nada si el estudio no usa aparato. */
export function AvisoAparatos({ motivo, fecha }: { motivo: string; fecha: string }) {
  const tipo = aparatoDelMotivo(motivo);
  const { data } = useQuery({
    queryKey: ['aparatos', motivo, fecha],
    queryFn: () => Funciones.aparatosLibres({ motivo, fecha }),
    enabled: !!tipo && !!fecha,
    staleTime: 15_000,
  });
  if (!tipo || !fecha || !data) return null;
  if (data.libres === 0) {
    return (
      <Aviso tipo="error" sonido={false}>
        Ese día ya no quedan aparatos de {data.nombre} ({data.cantidad} en total, se retiran a las 24 hs). Elegí otro día.
      </Aviso>
    );
  }
  return (
    <Aviso tipo="info" sonido={false}>
      🔌 {data.nombre}: quedan <strong>{data.libres} de {data.cantidad}</strong> aparatos libres ese día.
      {data.desde && <> Vuelven del paciente anterior: el primer turno posible es a las <strong>{data.desde} hs</strong>.</>}
      {data.aparatos.length > 1 && data.aparatos.some((a) => a.desde) && (
        <span className="texto-suave"> ({data.aparatos.map((a) => `n.º ${a.numero + 1}: ${a.desde ? `desde ${a.desde}` : 'libre todo el día'}`).join(' · ')})</span>
      )}
    </Aviso>
  );
}

/** Configuración: cuántos aparatos de Holter y de MAPA hay (sumar uno nuevo o restar uno roto). */
export function TarjetaAparatos() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['equipos'], queryFn: obtenerEquipos });
  const [guardando, setGuardando] = useState<TipoAparato | ''>('');
  const [error, setError] = useState('');

  async function cambiar(tipo: TipoAparato, cantidad: number) {
    if (cantidad < 0 || cantidad > 20) return;
    setGuardando(tipo);
    setError('');
    try {
      await guardarEquipo(tipo, cantidad, usuario.uid);
      Sonidos.estado();
      await qc.invalidateQueries({ queryKey: ['equipos'] });
      void qc.invalidateQueries({ queryKey: ['aparatos'] });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando('');
    }
  }

  return (
    <section className="card aparatos">
      <h3>🔌 Horarios y aparatos disponibles</h3>
      <p className="texto-suave">
        Cada aparato se coloca a un paciente por día y se retira a las 24 hs. Si se compra uno nuevo o se rompe, sumalo o restalo:
        los turnos de esos estudios se dan según esta cantidad.
      </p>
      <div className="aparatos__lista">
        {TIPOS_APARATO.map((t) => {
          const n = data?.[t] ?? 0;
          return (
            <div key={t} className="aparatos__item">
              <strong>{NOMBRE_APARATO[t]}</strong>
              <div className="aparatos__control">
                <button type="button" className="btn btn-outline" aria-label={`Restar un aparato de ${NOMBRE_APARATO[t]}`}
                  disabled={!data || guardando === t || n <= 0} onClick={() => void cambiar(t, n - 1)}>−</button>
                <span className="aparatos__numero" aria-live="polite">{data ? n : '…'}</span>
                <button type="button" className="btn btn-outline" aria-label={`Sumar un aparato de ${NOMBRE_APARATO[t]}`}
                  disabled={!data || guardando === t || n >= 20} onClick={() => void cambiar(t, n + 1)}>+</button>
              </div>
              <small className="texto-suave">{n === 0 ? 'Sin aparatos: no se dan turnos' : `Hasta ${n} por día`}</small>
            </div>
          );
        })}
      </div>
      <HorarioColocacion />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </section>
  );
}

/** Horario en que recepción coloca Holter y MAPA (de lunes a viernes). No usa la agenda de la doctora. */
function HorarioColocacion() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['agenda-aparatos'], queryFn: obtenerAgendaAparatos });
  const [f, setF] = useState<AgendaAparatos | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  useEffect(() => { if (data) setF(data); }, [data]);
  if (!f) return null;
  const turnos = Math.max(0, Math.ceil((aMinutos(f.fin) - aMinutos(f.inicio)) / f.intervalo));

  async function guardar() {
    if (!f) return;
    if (aMinutos(f.inicio) >= aMinutos(f.fin)) { setMensaje({ tipo: 'error', texto: 'La hora de inicio tiene que ser anterior a la de fin.' }); return; }
    try {
      await guardarAgendaAparatos(f, usuario.uid);
      setMensaje({ tipo: 'ok', texto: 'Horario de colocación guardado.' });
      await qc.invalidateQueries({ queryKey: ['agenda-aparatos'] });
      void qc.invalidateQueries({ queryKey: ['horarios'] });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  return (
    <div className="aparatos__horario">
      <strong>🕗 Horario de colocación</strong>
      <p className="texto-suave" style={{ margin: 0 }}>
        Los coloca recepción, de lunes a viernes, sin ocupar turnos de la doctora. Holter y MAPA comparten estos horarios: uno por vez.
      </p>
      <div className="grilla-3">
        <Campo etiqueta="Primer turno"><input type="time" value={f.inicio} onChange={(e) => { setF({ ...f, inicio: e.target.value }); setMensaje(null); }} /></Campo>
        <Campo etiqueta="Último turno antes de"><input type="time" value={f.fin} onChange={(e) => { setF({ ...f, fin: e.target.value }); setMensaje(null); }} /></Campo>
        <Campo etiqueta="Cada">
          <select value={f.intervalo} onChange={(e) => { setF({ ...f, intervalo: Number(e.target.value) }); setMensaje(null); }}>
            {INTERVALOS_APARATOS.map((n) => <option key={n} value={n}>{n} minutos</option>)}
          </select>
        </Campo>
      </div>
      <small className="texto-suave">{turnos} horarios por día ({f.inicio} a {f.fin}).</small>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <div><button type="button" className="btn btn-primary" onClick={() => void guardar()}>Guardar horario</button></div>
    </div>
  );
}
