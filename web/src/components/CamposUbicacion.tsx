import { useId } from 'react';
import { LOCALIDADES_FORMOSA, PROVINCIAS, PROVINCIA_LOCAL, esCapital, type Ubicacion } from '../config/ubicacion';
import { Campo } from './ui';

/**
 * Dirección + provincia + localidad (+ barrio si vive en la capital).
 * Se usa en todas las altas y ediciones de pacientes para que las estadísticas
 * de "¿De dónde son mis pacientes?" agrupen bien.
 */
export function CamposUbicacion({ valor, alCambiar, obligatorio = true }: {
  valor: Ubicacion;
  alCambiar: (u: Ubicacion) => void;
  obligatorio?: boolean;
}) {
  const idLista = useId();
  const esLocal = valor.provincia === PROVINCIA_LOCAL;
  return (
    <>
    <Campo etiqueta="Dirección" ayuda="Calle y número (y piso o depto. si hace falta).">
      <input value={valor.direccion ?? ''} onChange={(e) => alCambiar({ ...valor, direccion: e.target.value })}
        placeholder="Ej: Jujuy 364" maxLength={120} autoComplete="street-address" />
    </Campo>
    <div className="grilla-3">
      <Campo etiqueta="Provincia" obligatorio={obligatorio}>
        <select value={valor.provincia} onChange={(e) => alCambiar({ ...valor, provincia: e.target.value, ciudad: '', barrio: '' })} required={obligatorio}>
          {!valor.provincia && <option value="">Elegí...</option>}
          {PROVINCIAS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </Campo>
      <Campo etiqueta={valor.provincia === 'Paraguay' || valor.provincia === 'Otro país' ? 'Ciudad' : 'Localidad'} obligatorio={obligatorio}
        ayuda={esLocal ? 'Escribí y elegí de la lista.' : undefined}>
        <input
          value={valor.ciudad}
          onChange={(e) => alCambiar({ ...valor, ciudad: e.target.value, barrio: esCapital(e.target.value) ? valor.barrio : '' })}
          list={esLocal ? idLista : undefined}
          placeholder={esLocal ? 'Ej: Formosa (Capital), Clorinda...' : 'Ej: Resistencia'}
          required={obligatorio}
          maxLength={80}
          autoComplete="address-level2"
        />
        {esLocal && <datalist id={idLista}>{LOCALIDADES_FORMOSA.map((l) => <option key={l} value={l} />)}</datalist>}
      </Campo>
      {esLocal && esCapital(valor.ciudad) ? (
        <Campo etiqueta="Barrio">
          <input value={valor.barrio} onChange={(e) => alCambiar({ ...valor, barrio: e.target.value })} placeholder="Ej: San Miguel" maxLength={80} />
        </Campo>
      ) : <div />}
    </div>
    </>
  );
}
