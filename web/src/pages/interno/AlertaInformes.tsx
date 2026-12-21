import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { estudiosPendientes } from '../../api/datos';
import { claves } from '../../api/hooks';

const CLAVE_OCULTA = 'alertaInformesOcultaHasta';
const MINUTOS_OCULTA = 45;

function ocultaHasta(): number {
  const v = Number(localStorage.getItem(CLAVE_OCULTA));
  return Number.isFinite(v) ? v : 0;
}

/**
 * Semáforo de estudios realizados que todavía no tienen informe:
 * verde < 24 hs, naranja 24–48 hs, rojo > 48 hs desde que se realizó.
 * Se puede cerrar: vuelve a aparecer a los 45 minutos (también en otras pestañas).
 */
export function AlertaInformes() {
  const navigate = useNavigate();
  const [ahora, setAhora] = useState(() => Date.now());
  const [hasta, setHasta] = useState(ocultaHasta);
  const { data: pendientes = [] } = useQuery({
    queryKey: claves.estudiosPendientes,
    queryFn: estudiosPendientes,
    refetchInterval: 5 * 60_000,
  });

  // Reloj por minuto: actualiza las horas de demora y hace reaparecer la alerta cuando vence la pausa.
  useEffect(() => {
    const id = setInterval(() => { setAhora(Date.now()); setHasta(ocultaHasta()); }, 60_000);
    const alCambiarOtraPestana = (e: StorageEvent) => { if (e.key === CLAVE_OCULTA) setHasta(ocultaHasta()); };
    window.addEventListener('storage', alCambiarOtraPestana);
    return () => { clearInterval(id); window.removeEventListener('storage', alCambiarOtraPestana); };
  }, []);

  const realizados = pendientes.filter((e) => e.estado === 'REALIZADO');
  if (realizados.length === 0 || ahora < hasta) return null;

  function cerrar() {
    const t = Date.now() + MINUTOS_OCULTA * 60_000;
    localStorage.setItem(CLAVE_OCULTA, String(t));
    setHasta(t);
  }

  const horas = Math.max(...realizados.map((e) => {
    const base = e.realizadoEn?.toMillis?.() ?? Date.parse(e.fecha + 'T09:00:00-03:00');
    return Math.max(0, (ahora - base) / 3_600_000);
  }));
  const nivel = horas >= 48 ? 'rojo' : horas >= 24 ? 'naranja' : 'verde';
  const texto = nivel === 'rojo' ? '¡Informes atrasados!' : nivel === 'naranja' ? 'Informes por vencer' : 'Informes pendientes';
  const icono = nivel === 'rojo' ? '🔥' : nivel === 'naranja' ? '🟠' : '🟢';

  return (
    <div className={`alerta-informes alerta-informes--${nivel}`} role="status">
      <button type="button" className="alerta-informes__abrir" onClick={() => navigate('/intranet/estudios?estado=REALIZADO')}>
        <span className="alerta-informes__icono" aria-hidden="true">{icono}</span>
        <span>
          <span className="alerta-informes__titulo">{texto}</span>
          <span className="alerta-informes__sub">Demora máxima: {Math.floor(horas)} hs</span>
        </span>
        <span className="alerta-informes__contador" aria-label={`${realizados.length} estudios sin informe`}>{realizados.length}</span>
      </button>
      <button type="button" className="alerta-informes__cerrar" onClick={cerrar} title={`Ocultar por ${MINUTOS_OCULTA} minutos`} aria-label={`Ocultar el aviso por ${MINUTOS_OCULTA} minutos`}>×</button>
    </div>
  );
}
