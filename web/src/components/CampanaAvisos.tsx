import { useEffect, useRef, useState } from 'react';
import { EstudiosParaDarTurno, useEstudiosParaDarTurno } from './EstudiosParaDarTurno';

/**
 * Campanita de la cabecera (recepción y administración): el número rojo cuenta los estudios
 * pedidos que esperan turno; al tocarla se abre el panel con la lista. Se cierra con ✕, Esc o tocando afuera.
 */
export function CampanaAvisos() {
  const { data = [] } = useEstudiosParaDarTurno(true);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: MouseEvent) => {
      // Con un formulario abierto (dar turno, confirmar) no se cierra el panel.
      if (document.querySelector('dialog[open]')) return;
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setAbierto(false); };
    document.addEventListener('mousedown', afuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', afuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);

  const n = data.length;
  return (
    <div className="campana" ref={caja}>
      <button type="button" className="btn btn-outline campana__boton" aria-expanded={abierto} aria-haspopup="dialog"
        title={n ? `${n} estudio${n === 1 ? '' : 's'} pedido${n === 1 ? '' : 's'} para dar turno` : 'Sin avisos'}
        onClick={() => setAbierto(!abierto)}>
        🔔{n > 0 && <span className="campana__numero">{n}</span>}
        <span className="sr-only"> Avisos</span>
      </button>
      {abierto && (
        <div className="campana__panel" role="dialog" aria-label="Avisos">
          <div className="campana__titulo">
            <strong>📋 Estudios pedidos para dar turno</strong>
            <button type="button" className="campana__cerrar" onClick={() => setAbierto(false)} aria-label="Cerrar">✕</button>
          </div>
          {n === 0
            ? <p className="texto-suave campana__vacio">No hay avisos. Cuando el médico pida un estudio al atender, aparece acá.</p>
            : <p className="texto-suave campana__ayuda">Los pidió el médico al atender: llamá al paciente y dale el turno.</p>}
          <EstudiosParaDarTurno />
        </div>
      )}
    </div>
  );
}
