import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { estudiosPendientes } from '../../api/datos';
import { claves } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { useEstudiosParaDarTurno } from '../../components/EstudiosParaDarTurno';
import { diasEntre } from '../../logic/fechas';
import { hoyLocal } from '../../lib/fechas';

const MINUTOS_OCULTA = 45;

function ocultaHasta(clave: string): number {
  const v = Number(localStorage.getItem(clave));
  return Number.isFinite(v) ? v : 0;
}

/** Reloj por minuto + pausa de 45 min guardada (vale también en otras pestañas). */
function usePausa(clave: string) {
  const [ahora, setAhora] = useState(() => Date.now());
  const [hasta, setHasta] = useState(() => ocultaHasta(clave));
  useEffect(() => {
    const id = setInterval(() => { setAhora(Date.now()); setHasta(ocultaHasta(clave)); }, 60_000);
    const alCambiarOtraPestana = (e: StorageEvent) => { if (e.key === clave) setHasta(ocultaHasta(clave)); };
    window.addEventListener('storage', alCambiarOtraPestana);
    return () => { clearInterval(id); window.removeEventListener('storage', alCambiarOtraPestana); };
  }, [clave]);
  const cerrar = () => {
    const t = Date.now() + MINUTOS_OCULTA * 60_000;
    localStorage.setItem(clave, String(t));
    setHasta(t);
  };
  return { ahora, oculta: ahora < hasta, cerrar };
}

function Burbuja({ clase, icono, titulo, sub, contador, etiquetaContador, alAbrir, alCerrar }: {
  clase: string; icono: string; titulo: string; sub: ReactNode; contador: number; etiquetaContador: string;
  alAbrir: () => void; alCerrar: () => void;
}) {
  return (
    <div className={`alerta-informes ${clase}`} role="status">
      <button type="button" className="alerta-informes__abrir" onClick={alAbrir}>
        <span className="alerta-informes__icono" aria-hidden="true">{icono}</span>
        <span>
          <span className="alerta-informes__titulo">{titulo}</span>
          <span className="alerta-informes__sub">{sub}</span>
        </span>
        <span className="alerta-informes__contador" aria-label={etiquetaContador}>{contador}</span>
      </button>
      <button type="button" className="alerta-informes__cerrar" onClick={alCerrar} title={`Ocultar por ${MINUTOS_OCULTA} minutos`} aria-label={`Ocultar el aviso por ${MINUTOS_OCULTA} minutos`}>×</button>
    </div>
  );
}

/**
 * Semáforo de estudios realizados que todavía no tienen informe:
 * verde < 24 hs, naranja 24–48 hs, rojo > 48 hs desde que se realizó.
 * A recepción le sirve para recordarle a la doctora. Se cierra por 45 minutos.
 */
function AlertaInformesPendientes({ paraRecepcion }: { paraRecepcion: boolean }) {
  const navigate = useNavigate();
  const { ahora, oculta, cerrar } = usePausa('alertaInformesOcultaHasta');
  const { data: pendientes = [] } = useQuery({
    queryKey: claves.estudiosPendientes,
    queryFn: estudiosPendientes,
    refetchInterval: 5 * 60_000,
  });
  const realizados = pendientes.filter((e) => e.estado === 'REALIZADO');
  if (realizados.length === 0 || oculta) return null;

  const horas = Math.max(...realizados.map((e) => {
    const base = e.realizadoEn?.toMillis?.() ?? Date.parse(e.fecha + 'T09:00:00-03:00');
    return Math.max(0, (ahora - base) / 3_600_000);
  }));
  const nivel = horas >= 48 ? 'rojo' : horas >= 24 ? 'naranja' : 'verde';
  const texto = nivel === 'rojo' ? '¡Informes atrasados!' : nivel === 'naranja' ? 'Informes por vencer' : 'Informes pendientes';
  return (
    <Burbuja
      clase={`alerta-informes--${nivel}`}
      icono={nivel === 'rojo' ? '🔥' : nivel === 'naranja' ? '🟠' : '🟢'}
      titulo={texto}
      sub={paraRecepcion ? `Recordale a la doctora · demora máx. ${Math.floor(horas)} hs` : `Demora máxima: ${Math.floor(horas)} hs`}
      contador={realizados.length}
      etiquetaContador={`${realizados.length} estudios sin informe`}
      alAbrir={() => navigate('/intranet/estudios?estado=REALIZADO')}
      alCerrar={cerrar}
    />
  );
}

/** Estudios que pidió el médico y todavía no tienen turno: la tarea de recepción. */
function AlertaPedidosParaTurno() {
  const navigate = useNavigate();
  const { oculta, cerrar } = usePausa('alertaPedidosOcultaHasta');
  const { data: pedidos = [] } = useEstudiosParaDarTurno(true);
  if (!pedidos.length || oculta) return null;
  const dias = Math.max(...pedidos.map((e) => diasEntre(e.fecha, hoyLocal())));
  return (
    <Burbuja
      clase={dias >= 3 ? 'alerta-informes--rojo' : 'alerta-informes--azul'}
      icono="📋"
      titulo="Estudios para dar turno"
      sub={dias > 0 ? `El más viejo espera hace ${dias} día${dias === 1 ? '' : 's'}` : 'Pedidos hoy'}
      contador={pedidos.length}
      etiquetaContador={`${pedidos.length} estudios esperan turno`}
      alAbrir={() => navigate('/intranet/turnos')}
      alCerrar={cerrar}
    />
  );
}

/** Avisos flotantes abajo a la derecha, según el rol. Cada uno se cierra por 45 minutos. */
export function AlertasFlotantes() {
  const { rol } = useUsuario();
  const recepcion = rol === 'RECEPCIONISTA';
  return (
    <div className="alertas-flotantes">
      {(recepcion || rol === 'ADMIN') && <AlertaPedidosParaTurno />}
      {(recepcion || rol === 'MEDICO' || rol === 'ADMIN') && <AlertaInformesPendientes paraRecepcion={recepcion} />}
    </div>
  );
}
