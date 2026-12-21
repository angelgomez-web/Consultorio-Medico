import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Sonidos } from '../lib/sonidos';
import {
  ESTADO_ESTUDIO_ESTILO, ESTADO_TURNO_ESTILO, OBRAS_SOCIALES_CONVENIO, estiloEstudio,
  type EstadoEstudio, type EstadoTurno,
} from '../config/constants';

export function Cargando({ texto = 'Cargando...', pantallaCompleta = false }: { texto?: string; pantallaCompleta?: boolean }) {
  return (
    <div className={pantallaCompleta ? 'cargando cargando--pantalla' : 'cargando'} role="status" aria-live="polite">
      <span className="cargando__spinner" aria-hidden="true" />
      {texto}
    </div>
  );
}

export function Aviso({ tipo = 'info', children, sonido = true }: { tipo?: 'info' | 'ok' | 'error' | 'alerta'; children: ReactNode; sonido?: boolean }) {
  // Un mensaje de "listo" o de error que aparece es un cambio real: suena.
  const hay = !!children;
  useEffect(() => {
    if (!hay || !sonido) return;
    if (tipo === 'ok') Sonidos.exito();
    else if (tipo === 'error') Sonidos.error();
  }, [hay, tipo, sonido]);
  if (!children) return null;
  return <div className={`aviso aviso--${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="vacio">{children}</p>;
}

export function Modal({ titulo, abierto, alCerrar, children, ancho = 520 }: {
  titulo: string;
  abierto: boolean;
  alCerrar: () => void;
  children: ReactNode;
  ancho?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog
      ref={ref}
      className="modal"
      style={{ maxWidth: ancho }}
      aria-labelledby={idTitulo}
      onClose={alCerrar}
    >
      {abierto && (
        <div className="modal__contenido">
          <div className="modal__cabecera">
            <h3 id={idTitulo}>{titulo}</h3>
            <button type="button" className="modal__cerrar" onClick={alCerrar} aria-label="Cerrar">×</button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Insignia({ color, bg, borde, children }: { color: string; bg: string; borde?: string; children: ReactNode }) {
  return <span className="insignia" style={{ color, background: bg, borderColor: borde ?? `${color}40` }}>{children}</span>;
}

export function EstadoTurnoBadge({ estado }: { estado: EstadoTurno }) {
  const e = ESTADO_TURNO_ESTILO[estado] ?? ESTADO_TURNO_ESTILO.PENDIENTE;
  return <Insignia color={e.color} bg={e.bg} borde={e.border}>{e.label}</Insignia>;
}

export function EstudioBadge({ nombre }: { nombre: string }) {
  const e = estiloEstudio(nombre);
  return <Insignia color={e.color} bg={e.bg}>{e.nombre}</Insignia>;
}

export function EstadoEstudioBadge({ estado }: { estado: EstadoEstudio }) {
  const e = ESTADO_ESTUDIO_ESTILO[estado] ?? ESTADO_ESTUDIO_ESTILO.INDICADO;
  return <Insignia color="#fff" bg={e.color} borde={e.color}>{e.label}</Insignia>;
}

export function Campo({ etiqueta, children, ayuda, obligatorio, className }: {
  etiqueta: string;
  children: ReactNode;
  ayuda?: ReactNode;
  obligatorio?: boolean;
  className?: string;
}) {
  return (
    <label className={`form-group campo ${className ?? ''}`}>
      <span className="campo__etiqueta">{etiqueta}{obligatorio && <span className="obligatorio" aria-hidden="true"> *</span>}</span>
      {children}
      {ayuda && <small className="campo__ayuda">{ayuda}</small>}
    </label>
  );
}

export function OpcionesObraSocial({ incluirParticular = true }: { incluirParticular?: boolean }) {
  return (
    <>
      {incluirParticular && <option value="Particular">Particular / Sin obra social</option>}
      {OBRAS_SOCIALES_CONVENIO.map((g) => (
        <optgroup key={g.grupo} label={g.grupo}>
          {g.items.map((os) => <option key={os} value={os}>{os}</option>)}
        </optgroup>
      ))}
    </>
  );
}

export function Paginacion({ pagina, totalPaginas, alCambiar, totalItems, porPagina, alCambiarPorPagina }: {
  pagina: number;
  totalPaginas: number;
  alCambiar: (p: number) => void;
  totalItems: number;
  porPagina: number;
  alCambiarPorPagina?: (n: number) => void;
}) {
  if (totalItems === 0) return null;
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, totalItems);
  return (
    <nav className="paginacion" aria-label="Paginación">
      <span>Mostrando <strong>{desde}–{hasta}</strong> de <strong>{totalItems}</strong></span>
      <div className="paginacion__botones">
        <button type="button" className="btn btn-outline" disabled={pagina <= 1} onClick={() => alCambiar(1)} aria-label="Primera página">«</button>
        <button type="button" className="btn btn-outline" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>‹ Anterior</button>
        <span>Página {pagina} de {totalPaginas}</span>
        <button type="button" className="btn btn-outline" disabled={pagina >= totalPaginas} onClick={() => alCambiar(pagina + 1)}>Siguiente ›</button>
        <button type="button" className="btn btn-outline" disabled={pagina >= totalPaginas} onClick={() => alCambiar(totalPaginas)} aria-label="Última página">»</button>
      </div>
      {alCambiarPorPagina && (
        <label className="paginacion__tam">
          Por página{' '}
          <select value={porPagina} onChange={(e) => alCambiarPorPagina(Number(e.target.value))}>
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
    </nav>
  );
}

export function Avatar({ nombre, foto, tam = 44 }: { nombre: string; foto?: string; tam?: number }) {
  return foto
    ? <img src={foto} alt="" className="avatar" style={{ width: tam, height: tam }} />
    : <span className="avatar avatar--inicial" style={{ width: tam, height: tam, fontSize: tam * 0.4 }} aria-hidden="true">{nombre.charAt(0).toUpperCase()}</span>;
}
