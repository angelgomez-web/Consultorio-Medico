import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FORMAS_ENTREGA, marcarEntregado } from '../api/datos';
import { useUsuario } from '../auth/AuthContext';
import { avisar, elegir } from '../lib/dialogos';
import { mensajeError } from '../lib/errores';
import { Sonidos } from '../lib/sonidos';
import type { Estudio } from '../types';

/** Último paso: el informe ya está en manos del paciente. Botón si falta; etiqueta verde si ya se entregó. */
export function EntregaEstudio({ estudio }: { estudio: Estudio }) {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const [guardando, setGuardando] = useState(false);
  const [recien, setRecien] = useState(false);

  if (estudio.estado !== 'INFORMADO') return null;
  if (estudio.entregado) {
    const dia = estudio.entregadoEn?.toDate?.().toLocaleDateString('es-AR') ?? '';
    return (
      <span className={`etiqueta-entregado${recien ? ' etiqueta-entregado--recien' : ''}`} title={`Entregó ${estudio.entregadoPorNombre ?? ''}`}>
        ✓ Entregado{estudio.entregadoComo ? ` · ${estudio.entregadoComo.toLowerCase()}` : ''}{dia ? ` · ${dia}` : ''}
      </span>
    );
  }

  async function entregar() {
    const como = await elegir(`¿Cómo se le entregó el informe de ${estudio.tipo} a ${estudio.pacienteNombre}?`, [...FORMAS_ENTREGA], { titulo: 'Informe entregado' });
    if (!como) return;
    setGuardando(true);
    try {
      await marcarEntregado(estudio.id, como, usuario);
      Sonidos.exito();
      setRecien(true);
      await qc.invalidateQueries({ queryKey: ['estudios'] });
      void qc.invalidateQueries({ queryKey: ['entregas'] });
    } catch (e) {
      await avisar(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <button type="button" className="btn btn-entregar" data-sonido disabled={guardando} onClick={() => void entregar()}>
      {guardando ? 'Guardando…' : '📦 Entregado'}
    </button>
  );
}
