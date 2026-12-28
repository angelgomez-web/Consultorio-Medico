import { useEffect, useId, useRef, useState } from 'react';
import { TIPOS_ESTUDIO } from '../config/constants';
import { normalizar } from '../lib/texto';

const compacto = (t: string) => normalizar(t).replace(/[^a-z0-9]/g, '');
/** Abreviaturas que se usan en el consultorio: "MI" = miembros inferiores, "art" = arteria, etc. */
const expandir = (t: string) => normalizar(t)
  .replace(/\bm\.?\s?i\.?\b/g, 'miembros inferiores').replace(/\bm\.?\s?s\.?\b/g, 'miembros superiores')
  .replace(/\bart\.?\b/g, 'arteria').replace(/\bmapa\b/g, 'presurometria').replace(/\becg\b/g, 'ecg');

function coincide(opcion: string, busqueda: string): boolean {
  const q = expandir(busqueda).trim();
  if (!q) return true;
  const o = normalizar(opcion);
  if (q.split(/\s+/).every((p) => o.includes(p))) return true;
  const qc = compacto(busqueda);
  return qc.length >= 2 && compacto(opcion).includes(qc);
}

/**
 * Estudio o motivo para escribir: a medida que se tipea muestra los que coinciden
 * (sin importar tildes; entiende "MI", "MS", "art.", "MAPA") y se elige con un clic o con flechas + Enter.
 */
export function SelectorEstudio({ valor, alCambiar, opciones, obligatorio, placeholder = 'Escribí el estudio…', disabled }: {
  valor: string;
  alCambiar: (v: string) => void;
  /** Por defecto, todos los estudios. */
  opciones?: readonly string[];
  obligatorio?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  const todas = opciones ?? TIPOS_ESTUDIO.map((t) => t.nombre as string);
  const [texto, setTexto] = useState(valor);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const idLista = useId();
  const listaRef = useRef<HTMLUListElement>(null);

  useEffect(() => { if (!abierto) setTexto(valor); }, [valor, abierto]);

  const buscando = texto !== valor;
  const filtradas = buscando ? todas.filter((o) => coincide(o, texto)) : todas;

  useEffect(() => {
    listaRef.current?.querySelector<HTMLElement>(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activo, abierto]);

  const elegir = (o: string) => {
    setTexto(o);
    setAbierto(false);
    if (o !== valor) alCambiar(o);
  };

  const alSalir = () => {
    setAbierto(false);
    const exacta = todas.find((o) => normalizar(o) === normalizar(texto)) ?? (buscando && filtradas.length === 1 ? filtradas[0] : undefined);
    if (exacta) elegir(exacta);
    else setTexto(valor);
  };

  return (
    <div className="selector-os">
      <input
        type="text"
        value={texto}
        placeholder={placeholder}
        required={obligatorio}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && filtradas[activo] ? `${idLista}-${activo}` : undefined}
        onFocus={(e) => { e.target.select(); setAbierto(true); setActivo(Math.max(0, todas.indexOf(valor))); }}
        onClick={() => setAbierto(true)}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); setActivo(0); }}
        onBlur={alSalir}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(a + 1, filtradas.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && abierto && filtradas[activo]) { e.preventDefault(); elegir(filtradas[activo]); }
          else if (e.key === 'Escape' && abierto) { e.preventDefault(); e.stopPropagation(); setAbierto(false); setTexto(valor); }
        }}
      />
      {abierto && (
        <ul className="selector-os__lista" id={idLista} role="listbox" ref={listaRef}>
          {!filtradas.length && <li className="selector-os__nada" aria-hidden="true">No está en la lista. Borrá y elegí uno de la lista.</li>}
          {filtradas.map((o, i) => (
            <li key={o} role="presentation">
              <div
                id={`${idLista}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === activo}
                className={`selector-os__opcion${i === activo ? ' selector-os__opcion--activa' : ''}${o === valor ? ' selector-os__opcion--elegida' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); elegir(o); }}
                onMouseEnter={() => setActivo(i)}
              >
                {o}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
