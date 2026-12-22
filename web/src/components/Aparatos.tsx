import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { guardarEquipo, obtenerEquipos } from '../api/datos';
import { Funciones } from '../api/funciones';
import { useUsuario } from '../auth/AuthContext';
import { aparatoDelMotivo, NOMBRE_APARATO, TIPOS_APARATO, type TipoAparato } from '../logic/dominio';
import { mensajeError } from '../lib/errores';
import { Sonidos } from '../lib/sonidos';
import { Aviso } from './ui';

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
      <h3>🔌 Aparatos de Holter y MAPA</h3>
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
      {error && <Aviso tipo="error">{error}</Aviso>}
    </section>
  );
}
