import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { cambiarEstadoTurno, estudiosPendientes, turnosWebAConfirmar } from '../../api/datos';
import { Modal } from '../../components/ui';
import { CLINICA } from '../../config/constants';
import { confirmar } from '../../lib/dialogos';
import { mensajeError } from '../../lib/errores';
import { fechaConDia } from '../../lib/fechas';
import { linkWhatsApp } from '../../lib/whatsapp';
import { aparatoDelMotivo, NOMBRE_APARATO } from '../../logic/dominio';
import type { Turno } from '../../types';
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

/** Reloj por minuto + pausa guardada (45 min por defecto; vale también en otras pestañas). */
function usePausa(clave: string, minutos = MINUTOS_OCULTA) {
  const [ahora, setAhora] = useState(() => Date.now());
  const [hasta, setHasta] = useState(() => ocultaHasta(clave));
  useEffect(() => {
    const id = setInterval(() => { setAhora(Date.now()); setHasta(ocultaHasta(clave)); }, 60_000);
    const alCambiarOtraPestana = (e: StorageEvent) => { if (e.key === clave) setHasta(ocultaHasta(clave)); };
    window.addEventListener('storage', alCambiarOtraPestana);
    return () => { clearInterval(id); window.removeEventListener('storage', alCambiarOtraPestana); };
  }, [clave]);
  const cerrar = () => {
    const t = Date.now() + minutos * 60_000;
    localStorage.setItem(clave, String(t));
    setHasta(t);
  };
  return { ahora, oculta: ahora < hasta, cerrar };
}

function Burbuja({ clase, icono, titulo, sub, contador, etiquetaContador, alAbrir, alCerrar, minutos = MINUTOS_OCULTA }: {
  clase: string; icono: string; titulo: string; sub: ReactNode; contador: number; etiquetaContador: string;
  alAbrir: () => void; alCerrar: () => void; minutos?: number;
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
      <button type="button" className="alerta-informes__cerrar" onClick={alCerrar} title={`Ocultar por ${minutos} minutos`} aria-label={`Ocultar el aviso por ${minutos} minutos`}>×</button>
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

const MINUTOS_OCULTA_CONFIRMAR = 10;

function mensajeConfirmacion(t: Turno): string {
  const tipo = aparatoDelMotivo(t.motivo);
  const estudio = tipo ? NOMBRE_APARATO[tipo] : t.motivo;
  return `Hola ${t.pacienteNombre}, te escribimos de ${CLINICA.nombre} por el turno que pediste en la página: ` +
    `*${estudio}* el *${fechaConDia(t.fecha)} a las ${t.hora} hs* (${t.obraSocialNombre}). ¿Nos confirmás que venís? ` +
    `Vení bañado/a y con ropa cómoda; el aparato se devuelve al día siguiente a la misma hora (si es viernes, el lunes a las 8:15). ${CLINICA.direccion}.`;
}

/**
 * Holter / MAPA pedidos desde la página: quedan pendientes hasta que recepción habla con el paciente
 * y los confirma (así nadie ocupa los aparatos con un pedido falso). Se oculta por 10 minutos y vuelve.
 */
function AlertaTurnosAConfirmar() {
  const { usuario } = useUsuario();
  const qc = useQueryClient();
  const { oculta, cerrar } = usePausa('alertaConfirmarOcultaHasta', MINUTOS_OCULTA_CONFIRMAR);
  const [abierto, setAbierto] = useState(false);
  const [trabajando, setTrabajando] = useState('');
  const [error, setError] = useState('');
  const { data: turnos = [] } = useQuery({
    queryKey: ['turnos-web-a-confirmar'],
    queryFn: turnosWebAConfirmar,
    refetchInterval: 60_000,
  });

  async function cambiar(t: Turno, estado: 'CONFIRMADO' | 'CANCELADO') {
    if (estado === 'CANCELADO' && !await confirmar(`¿Cancelar el pedido de ${t.pacienteNombre}? El horario y el aparato quedan libres.`)) return;
    setTrabajando(t.id);
    setError('');
    try {
      await cambiarEstadoTurno(t.id, estado, usuario.uid);
      void qc.invalidateQueries({ queryKey: ['turnos-web-a-confirmar'] });
      void qc.invalidateQueries({ queryKey: ['turnos'] });
      void qc.invalidateQueries({ queryKey: ['aparatos'] });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setTrabajando('');
    }
  }

  return (
    <>
      {turnos.length > 0 && !oculta && (
        <Burbuja
          clase="alerta-informes--rojo"
          icono="🔌"
          titulo="Turnos para confirmar"
          sub="Holter / MAPA pedidos en la página"
          contador={turnos.length}
          etiquetaContador={`${turnos.length} turnos esperan confirmación`}
          alAbrir={() => setAbierto(true)}
          alCerrar={cerrar}
          minutos={MINUTOS_OCULTA_CONFIRMAR}
        />
      )}
      <Modal titulo="🔌 Turnos para confirmar" abierto={abierto} alCerrar={() => setAbierto(false)} ancho={640}>
        <p className="texto-suave" style={{ marginTop: 0 }}>Escribile al paciente, y cuando te confirme marcá <strong>Confirmar</strong>. Si es un pedido falso o no responde, <strong>Cancelar</strong> libera el horario y el aparato.</p>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        {!turnos.length ? <p>No hay turnos para confirmar. 🎉</p> : (
          <ul className="confirmar-web">
            {turnos.map((t) => {
              const tipo = aparatoDelMotivo(t.motivo);
              const wa = linkWhatsApp(t.pacienteTelefono, mensajeConfirmacion(t));
              return (
                <li key={t.id} className="confirmar-web__item">
                  <div>
                    <strong>{t.pacienteNombre}</strong> <span className="texto-suave">· DNI {t.pacienteDni}</span>
                    <div>{tipo ? NOMBRE_APARATO[tipo] : t.motivo} · <strong>{fechaConDia(t.fecha)} {t.hora} hs</strong> · {t.obraSocialNombre}</div>
                    <div className="texto-suave">📱 {t.pacienteTelefono}{t.creadoEn?.toDate ? ` · pedido el ${t.creadoEn.toDate().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}</div>
                  </div>
                  <div className="confirmar-web__acciones">
                    {wa && <a className="btn btn-outline btn-chico" href={wa} target="_blank" rel="noopener noreferrer">📲 Escribirle</a>}
                    <button type="button" className="btn btn-chico btn-confirmar" disabled={trabajando === t.id} onClick={() => void cambiar(t, 'CONFIRMADO')}>✅ Confirmar</button>
                    <button type="button" className="btn btn-outline btn-chico" disabled={trabajando === t.id} onClick={() => void cambiar(t, 'CANCELADO')}>✖ Cancelar</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    </>
  );
}

/** Avisos flotantes abajo a la derecha, según el rol. Cada uno se cierra por un rato y vuelve. */
export function AlertasFlotantes() {
  const { rol } = useUsuario();
  const recepcion = rol === 'RECEPCIONISTA';
  return (
    <div className="alertas-flotantes">
      {(recepcion || rol === 'ADMIN') && <AlertaTurnosAConfirmar />}
      {(recepcion || rol === 'ADMIN') && <AlertaPedidosParaTurno />}
      {(recepcion || rol === 'MEDICO' || rol === 'ADMIN') && <AlertaInformesPendientes paraRecepcion={recepcion} />}
    </div>
  );
}
