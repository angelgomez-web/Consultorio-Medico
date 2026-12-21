import { useEffect, useRef, useState } from 'react';
import { GALERIA_DRA } from '../../config/constants';

/**
 * Carrusel de fotos de la doctora. Se desliza con el dedo (scroll-snap) y con las flechas.
 * Con una sola foto no muestra flechas ni puntos.
 */
export function GaleriaDoctora() {
  const pista = useRef<HTMLUListElement>(null);
  const [actual, setActual] = useState(0);
  const varias = GALERIA_DRA.length > 1;

  // Marca el punto de la foto que está más a la vista
  useEffect(() => {
    const el = pista.current;
    if (!el) return;
    const alMover = () => {
      const ancho = el.firstElementChild?.getBoundingClientRect().width ?? el.clientWidth;
      setActual(Math.round(el.scrollLeft / Math.max(1, ancho)));
    };
    el.addEventListener('scroll', alMover, { passive: true });
    return () => el.removeEventListener('scroll', alMover);
  }, []);

  function irA(i: number) {
    const el = pista.current;
    const item = el?.children[(i + GALERIA_DRA.length) % GALERIA_DRA.length] as HTMLElement | undefined;
    if (el && item) el.scrollTo({ left: item.offsetLeft - el.offsetLeft, behavior: 'smooth' });
  }

  if (GALERIA_DRA.length === 0) return null;

  return (
    <section className="seccion-publica seccion-publica--suave galeria" id="formacion" aria-labelledby="titulo-galeria">
      <div className="section-heading"><h2 id="titulo-galeria">Formación continua</h2><div className="underline underline--rojo" /></div>
      <p className="seccion-publica__intro">
        La cardiología avanza todo el tiempo. Por eso la Dra. Sosa participa en congresos y jornadas de la especialidad, para traer a Formosa lo último en diagnóstico y tratamiento.
      </p>
      <div className="galeria__marco">
        {varias && <button type="button" className="galeria__flecha galeria__flecha--izq" onClick={() => irA(actual - 1)} aria-label="Foto anterior">‹</button>}
        <ul className="galeria__pista" ref={pista} aria-label="Fotos de la Dra. Sosa">
          {GALERIA_DRA.map((f, i) => (
            <li key={f.src} className="galeria__item" aria-label={`Foto ${i + 1} de ${GALERIA_DRA.length}`}>
              <figure>
                <img src={f.src} alt={f.alt} loading="lazy" style={f.posicion ? { objectPosition: f.posicion } : undefined} />
                <figcaption>{f.pie}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
        {varias && <button type="button" className="galeria__flecha galeria__flecha--der" onClick={() => irA(actual + 1)} aria-label="Foto siguiente">›</button>}
      </div>
      {varias && (
        <div className="galeria__puntos">
          {GALERIA_DRA.map((f, i) => (
            <button key={f.src} type="button" className={`galeria__punto${i === actual ? ' galeria__punto--activo' : ''}`}
              onClick={() => irA(i)} aria-label={`Ver foto ${i + 1}`} aria-current={i === actual} />
          ))}
        </div>
      )}
    </section>
  );
}
