import { useQuery } from '@tanstack/react-query';
import { Funciones } from '../api/funciones';
import { useHorariosDisponibles } from '../api/hooks';
import { aparatoDelMotivo } from '../logic/dominio';
import { aMinutos } from '../lib/fechas';
import { mensajeError } from '../lib/errores';

/** Lista de horarios del día con los ocupados y pasados deshabilitados. */
export function SelectorHorario({ medicoId, fecha, valor, alCambiar, id, motivo = '' }: {
  medicoId: string;
  fecha: string;
  valor: string;
  alCambiar: (hora: string) => void;
  id?: string;
  /** Holter / MAPA: los horarios antes de que vuelva un aparato quedan deshabilitados. */
  motivo?: string;
}) {
  const { data, isFetching, error } = useHorariosDisponibles(medicoId, fecha, motivo);
  const usaAparato = !!aparatoDelMotivo(motivo);
  const { data: aparatos } = useQuery({
    queryKey: ['aparatos', motivo, fecha],
    queryFn: () => Funciones.aparatosLibres({ motivo, fecha }),
    enabled: usaAparato && !!fecha,
    staleTime: 15_000,
  });
  // Antes de esta hora no volvió ningún aparato del paciente anterior.
  const desde = usaAparato && aparatos ? aparatos.desde : null;
  const antesDeAparato = (hora: string) => desde === undefined || (!!desde && aMinutos(hora) < aMinutos(desde));
  const sinDatos = !medicoId || !fecha;
  const libres = data?.slots.filter((s) => s.disponible && !antesDeAparato(s.hora)).length ?? 0;
  return (
    <>
      <select
        id={id}
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        disabled={sinDatos || isFetching || !data?.slots.length}
        required
      >
        <option value="">
          {sinDatos ? 'Elegí profesional y fecha' : isFetching ? 'Buscando horarios...' : libres ? 'Elegí un horario' : 'Sin horarios libres'}
        </option>
        {data?.slots.map((s) => (
          <option key={s.hora} value={s.hora} disabled={!s.disponible || antesDeAparato(s.hora)}>
            {s.hora} hs{!s.disponible ? ` (${s.estadoTexto})` : antesDeAparato(s.hora) ? ' (sin aparato todavía)' : ''}
          </option>
        ))}
      </select>
      {!isFetching && data && !data.ok && <small className="campo__error">{data.motivo}</small>}
      {!isFetching && data?.ok && <small className="campo__ayuda">{libres} horarios libres</small>}
      {error && <small className="campo__error">{mensajeError(error)}</small>}
    </>
  );
}
