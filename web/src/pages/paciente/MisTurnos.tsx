import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { cambiarEstadoTurno, turnosDelPacienteLogueado } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, EstadoTurnoBadge, EstudioBadge, Vacio } from '../../components/ui';
import { ESTADOS_ABIERTOS, ESTADO_TURNO_ESTILO } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import type { Turno } from '../../types';
import { Sonidos } from '../../lib/sonidos';
import { confirmar } from '../../lib/dialogos';

export function MisTurnos() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const location = useLocation();
  const [error, setError] = useState('');
  const { data: turnos, isLoading } = useQuery({
    queryKey: ['mis-turnos', usuario.uid],
    queryFn: () => turnosDelPacienteLogueado(usuario.uid),
  });

  const hoy = hoyLocal();
  const proximos = (turnos ?? []).filter((t) => t.fecha >= hoy && t.estado !== 'CANCELADO')
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const anteriores = (turnos ?? []).filter((t) => !proximos.includes(t));

  async function cancelar(t: Turno) {
    if (!await confirmar(`¿Cancelar el turno del ${fechaConDia(t.fecha)} a las ${t.hora} hs?`)) return;
    try {
      await cambiarEstadoTurno(t.id, 'CANCELADO', usuario.uid);
      Sonidos.cancelado();
      await qc.invalidateQueries({ queryKey: ['mis-turnos'] });
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  if (isLoading) return <Cargando />;
  return (
    <div className="card">
      {(location.state as { reservado?: boolean } | null)?.reservado && <Aviso tipo="ok">✅ Turno reservado. Te esperamos.</Aviso>}
      <Aviso tipo="error">{error}</Aviso>
      <h3>Próximos turnos ({proximos.length})</h3>
      {proximos.length === 0 ? <Vacio>No tenés turnos próximos.</Vacio> : proximos.map((t) => <TarjetaTurno key={t.id} t={t} alCancelar={cancelar} />)}
      {anteriores.length > 0 && (
        <details className="historial">
          <summary>Turnos anteriores y cancelados ({anteriores.length})</summary>
          {anteriores.map((t) => <TarjetaTurno key={t.id} t={t} />)}
        </details>
      )}
    </div>
  );
}

function TarjetaTurno({ t, alCancelar }: { t: Turno; alCancelar?: (t: Turno) => void }) {
  const puedeCancelar = alCancelar && (t.estado === 'PENDIENTE' || t.estado === 'CONFIRMADO') && ESTADOS_ABIERTOS.includes(t.estado);
  return (
    <div className="tarjeta-item" style={{ borderLeftColor: ESTADO_TURNO_ESTILO[t.estado]?.border }}>
      <div>
        <EstudioBadge nombre={t.motivo} /> <strong className="texto-marino">{t.medicoNombre}</strong>
        <div>📅 <strong>{fechaConDia(t.fecha)}</strong> a las <strong>{t.hora} hs</strong> · {t.obraSocialNombre}</div>
      </div>
      <div className="fila-botones">
        <EstadoTurnoBadge estado={t.estado} />
        {puedeCancelar && <button type="button" className="btn btn-outline texto-peligro" onClick={() => alCancelar(t)}>Cancelar</button>}
      </div>
    </div>
  );
}
