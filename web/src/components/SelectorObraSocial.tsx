import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { OBRAS_SOCIALES_CONVENIO } from '../config/constants';
import { normalizar } from '../lib/texto';

const PARTICULAR = { valor: 'Particular', texto: 'Particular / Sin obra social' };
const OTRA = 'Otra Obra Social / Prepaga';

interface Opcion { valor: string; texto: string; grupo: string; claves: string[] }

/** "A.A.M.M (Mutual Motociclistas)" también se encuentra escribiendo "aamm" o "motociclistas". */
const compacto = (t: string) => normalizar(t).replace(/[^a-z0-9]/g, '');

function opciones(incluirParticular: boolean): Opcion[] {
  const lista: Opcion[] = [];
  if (incluirParticular) lista.push({ ...PARTICULAR, grupo: '', claves: [normalizar(PARTICULAR.texto), 'sin obra social', 'ninguna'] });
  for (const g of OBRAS_SOCIALES_CONVENIO) for (const os of g.items) lista.push({ valor: os, texto: os, grupo: g.grupo, claves: [normalizar(os)] });
  return lista;
}

function coincide(o: Opcion, busqueda: string): boolean {
  const q = normalizar(busqueda);
  if (!q) return true;
  const qc = compacto(busqueda);
  return o.claves.some((c) => c.includes(q) || (qc.length >= 2 && compacto(c).includes(qc)));
}

/**
 * Obra social para escribir: a medida que se tipea muestra las que coinciden (sin importar tildes ni puntos)
 * y se elige con un clic o con las flechas + Enter. Solo deja elegir una de la lista: si no está, "Otra".
 */
export function SelectorObraSocial({ valor, alCambiar, incluirParticular = true, obligatorio, className, placeholder = 'Escribí tu obra social…' }: {
  valor: string;
  alCambiar: (v: string) => void;
  incluirParticular?: boolean;
  obligatorio?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const todas = useMemo(() => opciones(incluirParticular), [incluirParticular]);
  const textoDe = (v: string) => todas.find((o) => o.valor === v)?.texto ?? v;
  const [texto, setTexto] = useState(() => textoDe(valor));
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const idLista = useId();
  const listaRef = useRef<HTMLUListElement>(null);

  // Si el valor cambia desde afuera (por ejemplo, al cargar la ficha), se muestra.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!abierto) setTexto(textoDe(valor)); }, [valor, todas]);

  const buscando = texto !== textoDe(valor);
  const filtradas = buscando ? todas.filter((o) => coincide(o, texto)) : todas;
  const visibles = filtradas.length ? filtradas : todas.filter((o) => o.valor === OTRA);

  useEffect(() => {
    listaRef.current?.querySelector<HTMLElement>(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activo, abierto]);

  const elegir = (o: Opcion) => {
    setTexto(o.texto);
    setAbierto(false);
    if (o.valor !== valor) alCambiar(o.valor);
  };

  /** Al salir: si lo escrito es exactamente una de la lista, se toma; si quedó vacío, se borra; si no, vuelve a la elegida. */
  const alSalir = () => {
    setAbierto(false);
    const q = normalizar(texto);
    if (!q) { setTexto(''); if (valor) alCambiar(''); return; }
    const exacta = todas.find((o) => normalizar(o.texto) === q || normalizar(o.valor) === q)
      ?? (filtradas.length === 1 && buscando ? filtradas[0] : undefined);
    if (exacta) elegir(exacta);
    else setTexto(textoDe(valor));
  };

  return (
    <div className="selector-os">
      <input
        type="text"
        className={className}
        value={texto}
        placeholder={placeholder}
        required={obligatorio}
        autoComplete="off"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && visibles[activo] ? `${idLista}-${activo}` : undefined}
        onFocus={(e) => { e.target.select(); setAbierto(true); setActivo(Math.max(0, visibles.findIndex((o) => o.valor === valor))); }}
        onClick={() => setAbierto(true)}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); setActivo(0); }}
        onBlur={alSalir}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(a + 1, visibles.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && abierto && visibles[activo]) { e.preventDefault(); elegir(visibles[activo]); }
          else if (e.key === 'Escape' && abierto) { e.preventDefault(); e.stopPropagation(); setAbierto(false); setTexto(textoDe(valor)); }
        }}
      />
      {abierto && (
        <ul className="selector-os__lista" id={idLista} role="listbox" ref={listaRef}>
          {!filtradas.length && <li className="selector-os__nada" aria-hidden="true">No la encontramos. Si no está en la lista, elegí:</li>}
          {visibles.map((o, i) => (
            <li key={o.valor} role="presentation">
              {o.grupo && (i === 0 || visibles[i - 1].grupo !== o.grupo) && <span className="selector-os__grupo">{o.grupo}</span>}
              <div
                id={`${idLista}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === activo}
                className={`selector-os__opcion${i === activo ? ' selector-os__opcion--activa' : ''}${o.valor === valor ? ' selector-os__opcion--elegida' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); elegir(o); }}
                onMouseEnter={() => setActivo(i)}
              >
                {o.texto}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
