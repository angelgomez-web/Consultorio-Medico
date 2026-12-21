import { useHorariosDisponibles } from '../api/hooks';
import { mensajeError } from '../lib/errores';

/** Lista de horarios del día con los ocupados y pasados deshabilitados. */
export function SelectorHorario({ medicoId, fecha, valor, alCambiar, id }: {
  medicoId: string;
  fecha: string;
  valor: string;
  alCambiar: (hora: string) => void;
  id?: string;
}) {
  const { data, isFetching, error } = useHorariosDisponibles(medicoId, fecha);
  const sinDatos = !medicoId || !fecha;
  const libres = data?.slots.filter((s) => s.disponible).length ?? 0;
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
          <option key={s.hora} value={s.hora} disabled={!s.disponible}>
            {s.hora} hs{s.disponible ? '' : ` (${s.estadoTexto})`}
          </option>
        ))}
      </select>
      {!isFetching && data && !data.ok && <small className="campo__error">{data.motivo}</small>}
      {!isFetching && data?.ok && <small className="campo__ayuda">{libres} horarios libres</small>}
      {error && <small className="campo__error">{mensajeError(error)}</small>}
    </>
  );
}
