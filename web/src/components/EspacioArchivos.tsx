import { useQuery } from '@tanstack/react-query';
import { collection, count, getAggregateFromServer, query, sum, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

/** Espacio gratis de la base de datos (plan Spark). */
const GRATIS_BYTES = 1024 ** 3;
/** Los archivos se guardan en base64: ocupan un tercio más que el original (más un poco por documento). */
const FACTOR_BASE64 = 1.37;

async function espacioArchivos() {
  const r = await getAggregateFromServer(
    query(collection(db, 'estudios'), where('archivoTamano', '>', 0)),
    { cantidad: count(), total: sum('archivoTamano') },
  );
  const cantidad = r.data().cantidad;
  const original = Number(r.data().total) || 0;
  return { cantidad, original, ocupado: original * FACTOR_BASE64 };
}

const mb = (b: number) => (b / 1024 ** 2).toLocaleString('es-AR', { maximumFractionDigits: b < 100 * 1024 ** 2 ? 1 : 0 });

/** Cuánto ocupan los informes subidos (PDF e imágenes) del 1 GB gratis, para pasar a Blaze a tiempo. */
export function TarjetaEspacioArchivos() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['espacio-archivos'],
    queryFn: espacioArchivos,
    staleTime: 10 * 60_000,
  });
  const pct = data ? Math.min(100, (data.ocupado / GRATIS_BYTES) * 100) : 0;
  const nivel = pct >= 85 ? 'rojo' : pct >= 60 ? 'naranja' : 'verde';
  const promedio = data && data.cantidad ? data.ocupado / data.cantidad : 0;
  const entran = promedio ? Math.max(0, Math.floor((GRATIS_BYTES - (data?.ocupado ?? 0)) / promedio)) : 0;

  return (
    <div className="card espacio-archivos">
      <h3>📦 Espacio de los informes</h3>
      {isLoading ? <p className="texto-suave">Calculando…</p> : isError || !data ? (
        <p className="texto-suave">No se pudo calcular. <button type="button" className="btn-chico" onClick={() => void refetch()}>Reintentar</button></p>
      ) : (
        <>
          <div className="espacio-archivos__medidor">
            <div className="espacio-archivos__leyenda">
              <span><strong>Usado:</strong> {mb(data.ocupado)} MB</span>
              <span><strong>Libre:</strong> {mb(Math.max(0, GRATIS_BYTES - data.ocupado))} MB</span>
            </div>
            <div className={`espacio-archivos__barra espacio-archivos__barra--${nivel}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Espacio gratis usado por los informes">
              <span className="espacio-archivos__relleno" style={{ width: `${Math.max(pct, 0.8)}%` }} />
              <span className="espacio-archivos__pct">{pct.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%</span>
              {/* Marcas: desde el 60% conviene planificar; desde el 85% hay que mudarse */}
              <span className="espacio-archivos__marca espacio-archivos__marca--naranja" style={{ left: '60%' }} title="60%: planificar la mudanza" />
              <span className="espacio-archivos__marca espacio-archivos__marca--rojo" style={{ left: '85%' }} title="85%: mudar los archivos" />
            </div>
            <div className="espacio-archivos__escala" aria-hidden="true">
              <span>0</span><span>250 MB</span><span>500 MB</span><span>750 MB</span><span>1 GB</span>
            </div>
          </div>
          <p className="espacio-archivos__numeros">
            <strong>{mb(data.ocupado)} MB</strong> de 1.024 MB gratis ({pct.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%)
            · {data.cantidad} archivo{data.cantidad === 1 ? '' : 's'}
            {promedio ? <> · promedio {mb(promedio)} MB · entran unos <strong>{entran.toLocaleString('es-AR')}</strong> más</> : null}
          </p>
          <p className="texto-suave" style={{ margin: 0 }}>
            {nivel === 'rojo' ? '🔴 Queda poco: hay que pasar al plan Blaze (o mover los archivos) antes de llenarlo.'
              : nivel === 'naranja' ? '🟠 Ya se usó más de la mitad: conviene ir planificando el cambio de plan.'
              : '🟢 Hay espacio de sobra.'}
            {' '}Es aproximado: cuenta los PDF e imágenes subidos; los datos de texto ocupan muy poco.
          </p>
          <button type="button" className="btn btn-outline btn-chico" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? 'Calculando…' : 'Actualizar'}</button>
        </>
      )}
    </div>
  );
}
