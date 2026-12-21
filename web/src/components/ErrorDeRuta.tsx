import { Link, useRouteError } from 'react-router-dom';

const CLAVE = 'cemecard-recarga-por-version';

/** ¿Falló la descarga de una parte de la app? Pasa si se publicó una versión nueva con la página abierta. */
function esVersionVieja(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch/i.test(msg);
}

/** Pantalla de error de la app. Si falta un archivo de una versión anterior, recarga sola (una vez). */
export function ErrorDeRuta() {
  const error = useRouteError();

  if (esVersionVieja(error)) {
    const ultima = Number(sessionStorage.getItem(CLAVE) || 0);
    // Evita recargar en bucle si el problema es otro (por ejemplo, sin internet)
    if (Date.now() - ultima > 30_000) {
      sessionStorage.setItem(CLAVE, String(Date.now()));
      window.location.reload();
      return null;
    }
  }

  return (
    <div className="pantalla-centrada">
      <div className="card tarjeta-registro">
        <h2>Algo salió mal</h2>
        <p className="texto-suave">
          {esVersionVieja(error)
            ? 'No se pudo cargar esta sección. Revisá tu conexión a internet y volvé a intentar.'
            : 'Ocurrió un error inesperado. Probá de nuevo; si sigue pasando, avisá a la administración.'}
        </p>
        <div className="fila-botones">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Volver a intentar</button>
          <Link to="/" className="btn btn-outline">Ir al inicio</Link>
        </div>
      </div>
    </div>
  );
}
