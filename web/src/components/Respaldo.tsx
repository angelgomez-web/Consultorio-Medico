import { useState } from 'react';
import { mensajeError } from '../lib/errores';
import { descargarRespaldo, diasSinRespaldo, DIAS_ENTRE_RESPALDOS, hayQueRespaldar, ultimoRespaldo } from '../lib/respaldo';
import { Sonidos } from '../lib/sonidos';
import { Aviso } from './ui';

function useDescarga(alTerminar?: () => void) {
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');
  async function bajar() {
    setError('');
    try {
      const n = await descargarRespaldo(setEstado);
      setEstado(`✅ Respaldo descargado (${n} registros). Guardalo en una carpeta segura o en un pendrive.`);
      Sonidos.exito();
      alTerminar?.();
    } catch (e) {
      setEstado('');
      setError(mensajeError(e));
    }
  }
  return { estado, error, bajar, ocupado: !!estado && !estado.startsWith('✅') };
}

/** Tarjeta de Equipo: bajar el respaldo cuando se quiera. */
export function TarjetaRespaldo() {
  const [, refrescar] = useState(0);
  const { estado, error, bajar, ocupado } = useDescarga(() => refrescar((x) => x + 1));
  const ultimo = ultimoRespaldo();
  return (
    <div className="card">
      <h3>💾 Respaldo de datos</h3>
      <p className="texto-suave">
        Un Excel con pacientes, turnos y cobros, estudios, historias clínicas, recetas y horarios.
        El plan gratuito no guarda copias automáticas: bajalo una vez por semana y guardalo en un lugar seguro (contiene datos de salud).
      </p>
      <p>Último respaldo en esta computadora: <strong>{ultimo ? new Date(ultimo).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }) : 'nunca'}</strong></p>
      <button type="button" className="btn-nav-pill btn-nav-solid" data-sonido disabled={ocupado} onClick={() => void bajar()}>
        {ocupado ? estado : '⬇️ Descargar respaldo (Excel)'}
      </button>
      {estado.startsWith('✅') && <Aviso tipo="ok" sonido={false}>{estado}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}

/** Aviso arriba de la intranet (solo administración) si pasó una semana sin respaldo. */
export function AvisoRespaldo() {
  const [oculto, setOculto] = useState(() => sessionStorage.getItem('cemecard_respaldo_mas_tarde') === '1' || !hayQueRespaldar());
  const [cerrado, setCerrado] = useState(false);
  const { estado, error, bajar, ocupado } = useDescarga();
  if (cerrado || (oculto && !estado && !error)) return null;
  const dias = diasSinRespaldo();
  return (
    <div className="aviso-respaldo" role="status">
      {estado.startsWith('✅') ? (
        <span>{estado}</span>
      ) : (
        <>
          <span>💾 {dias === null ? 'Todavía no descargaste ningún respaldo de los datos.' : `Hace ${dias} días que no descargás un respaldo (se recomienda cada ${DIAS_ENTRE_RESPALDOS}).`}</span>
          <span className="fila-botones">
            <button type="button" className="btn btn-primary" data-sonido disabled={ocupado} onClick={() => void bajar()}>{ocupado ? estado : 'Descargar ahora'}</button>
            <button type="button" className="btn btn-outline" onClick={() => { sessionStorage.setItem('cemecard_respaldo_mas_tarde', '1'); setOculto(true); }}>Más tarde</button>
          </span>
        </>
      )}
      {error && <span className="texto-peligro">{error}</span>}
      {estado.startsWith('✅') && <button type="button" className="btn btn-outline" onClick={() => setCerrado(true)}>Cerrar</button>}
    </div>
  );
}
