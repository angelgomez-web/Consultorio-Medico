import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUsuario } from '../auth/AuthContext';
import { hoyLocal } from '../lib/fechas';
import { diasSinRespaldo, hayQueRespaldar } from '../lib/respaldo';
import { diasEntre } from '../logic/fechas';
import { ModalTurnosAConfirmar, useInformesPendientes, useTurnosAConfirmar, useTurnosDeManana } from './avisos';
import { EstudiosParaDarTurno, useEstudiosParaDarTurno } from './EstudiosParaDarTurno';

type Prioridad = 'alta' | 'media' | 'normal' | 'info';

const PRIORIDADES: { id: Prioridad; texto: string }[] = [
  { id: 'alta', texto: 'Prioridad alta' },
  { id: 'media', texto: 'Prioridad media' },
  { id: 'normal', texto: 'Prioridad normal' },
  { id: 'info', texto: 'Informativos' },
];

interface Aviso {
  id: string;
  prioridad: Prioridad;
  icono: string;
  titulo: string;
  detalle: string;
  cantidad?: number;
  accion: { texto: string; alTocar: () => void };
  /** Contenido que se despliega dentro del aviso (ej.: la lista de estudios para dar turno). */
  lista?: ReactNode;
}

/** Los pedidos que esperan turno hace 3 días o más pasan a prioridad alta. */
const DIAS_PEDIDO_URGENTE = 3;

/**
 * Centro de notificaciones de la cabecera. Junta los avisos de la intranet ordenados por prioridad
 * y solo aparece cuando se toca la campanita, así no tapa botones ni datos de la pantalla.
 * Cada rol ve lo suyo: el médico, sus informes; recepción y administración, además, las tareas de secretaría.
 */
export function CampanaAvisos() {
  const { rol } = useUsuario();
  const navigate = useNavigate();
  const secretaria = rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  const [abierto, setAbierto] = useState(false);
  const [desplegado, setDesplegado] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  const informes = useInformesPendientes();
  const { data: pedidos = [] } = useEstudiosParaDarTurno(secretaria);
  const { data: aConfirmar = [] } = useTurnosAConfirmar(secretaria);
  const { data: manana = [] } = useTurnosDeManana(secretaria);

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

  const ir = (ruta: string) => { setAbierto(false); navigate(ruta); };
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  const avisos: Aviso[] = [];

  if (informes.atrasados > 0) {
    avisos.push({
      id: 'informes-atrasados', prioridad: 'alta', icono: '🔥', titulo: 'Informes atrasados', cantidad: informes.atrasados,
      detalle: `${plural(informes.atrasados, 'estudio realizado', 'estudios realizados')} hace más de 48 hs sin informe · demora máxima ${informes.horasMax} hs${rol === 'RECEPCIONISTA' ? ' · recordale a la doctora' : ''}`,
      accion: { texto: 'Ver estudios', alTocar: () => ir('/intranet/estudios?estado=REALIZADO') },
    });
  }
  if (secretaria && aConfirmar.length > 0) {
    avisos.push({
      id: 'turnos-a-confirmar', prioridad: 'alta', icono: '🔌', titulo: 'Turnos para confirmar', cantidad: aConfirmar.length,
      detalle: 'Holter / MAPA pedidos en la página: escribile al paciente y confirmalo.',
      accion: { texto: 'Revisar', alTocar: () => setConfirmando(true) },
    });
  }
  if (secretaria && pedidos.length > 0) {
    const dias = Math.max(...pedidos.map((e) => diasEntre(e.fecha, hoyLocal())));
    avisos.push({
      id: 'pedidos', prioridad: dias >= DIAS_PEDIDO_URGENTE ? 'alta' : 'media', icono: '📋', titulo: 'Estudios pedidos para dar turno', cantidad: pedidos.length,
      detalle: `Los pidió el médico al atender: llamá al paciente y dale el turno. ${dias > 0 ? `El más viejo espera hace ${plural(dias, 'día', 'días')}.` : 'Pedidos hoy.'}`,
      accion: { texto: desplegado === 'pedidos' ? 'Ocultar lista' : 'Ver lista', alTocar: () => setDesplegado(desplegado === 'pedidos' ? '' : 'pedidos') },
      lista: <EstudiosParaDarTurno />,
    });
  }
  if (informes.enTermino > 0) {
    avisos.push({
      id: 'informes-pendientes', prioridad: 'media', icono: '🩺', titulo: 'Informes pendientes', cantidad: informes.enTermino,
      detalle: `${plural(informes.enTermino, 'estudio realizado espera', 'estudios realizados esperan')} el informe (todavía dentro de las 48 hs).`,
      accion: { texto: 'Ver estudios', alTocar: () => ir('/intranet/estudios?estado=REALIZADO') },
    });
  }
  if (secretaria && manana.length > 0) {
    avisos.push({
      id: 'recordatorios', prioridad: 'normal', icono: '⏰', titulo: 'Recordatorios de turnos', cantidad: manana.length,
      detalle: `Mañana hay ${plural(manana.length, 'turno', 'turnos')}: mandales el recordatorio por WhatsApp.`,
      accion: { texto: 'Ver turnos de mañana', alTocar: () => ir('/intranet/turnos?periodo=manana') },
    });
  }
  if (rol === 'ADMIN' && hayQueRespaldar()) {
    const dias = diasSinRespaldo();
    avisos.push({
      id: 'respaldo', prioridad: 'info', icono: '💾', titulo: 'Respaldo de los datos',
      detalle: dias === null ? 'Todavía no descargaste ningún respaldo.' : `Hace ${plural(dias, 'día', 'días')} que no descargás un respaldo.`,
      accion: { texto: 'Ir a Pacientes', alTocar: () => ir('/intranet/pacientes') },
    });
  }

  const urgentes = avisos.filter((a) => a.prioridad === 'alta').length;
  // El número cuenta lo que hay que resolver (prioridad alta y media); lo normal e informativo no suma.
  const numero = avisos.filter((a) => a.prioridad === 'alta' || a.prioridad === 'media').reduce((s, a) => s + (a.cantidad ?? 1), 0);
  const titulo = !avisos.length ? 'Sin avisos' : urgentes ? `${plural(urgentes, 'aviso urgente', 'avisos urgentes')}` : `${plural(avisos.length, 'aviso', 'avisos')}`;

  return (
    <div className="campana" ref={caja}>
      <button type="button" className={`btn btn-outline campana__boton${urgentes ? ' campana__boton--urgente' : ''}`} aria-expanded={abierto} aria-haspopup="dialog"
        title={titulo} onClick={() => setAbierto(!abierto)}>
        🔔{numero > 0 && <span className={`campana__numero${urgentes ? '' : ' campana__numero--media'}`}>{numero}</span>}
        <span className="sr-only"> Avisos: {titulo}</span>
      </button>
      {abierto && (
        <div className="campana__panel" role="dialog" aria-label="Centro de avisos">
          <div className="campana__titulo">
            <strong>🔔 Avisos</strong>
            <button type="button" className="campana__cerrar" onClick={() => setAbierto(false)} aria-label="Cerrar">✕</button>
          </div>
          {!avisos.length && <p className="texto-suave campana__vacio">Todo al día: no hay nada pendiente. ✅</p>}
          {PRIORIDADES.map((p) => {
            const grupo = avisos.filter((a) => a.prioridad === p.id);
            if (!grupo.length) return null;
            return (
              <section key={p.id} className="campana__grupo" aria-label={p.texto}>
                <h4 className={`campana__prioridad campana__prioridad--${p.id}`}>{p.texto}</h4>
                <ul className="campana__lista">
                  {grupo.map((a) => (
                    <li key={a.id} className={`aviso-item aviso-item--${a.prioridad}`}>
                      <div className="aviso-item__fila">
                        <span className="aviso-item__icono" aria-hidden="true">{a.icono}</span>
                        <div className="aviso-item__texto">
                          <strong>{a.titulo}</strong>
                          <span>{a.detalle}</span>
                        </div>
                        {a.cantidad !== undefined && <span className="aviso-item__cantidad">{a.cantidad}</span>}
                      </div>
                      <button type="button" className="btn btn-outline btn-chico aviso-item__accion" onClick={a.accion.alTocar} aria-expanded={a.lista ? desplegado === a.id : undefined}>
                        {a.accion.texto}
                      </button>
                      {a.lista && desplegado === a.id && <div className="aviso-item__lista">{a.lista}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {secretaria && <ModalTurnosAConfirmar abierto={confirmando} alCerrar={() => setConfirmando(false)} />}
    </div>
  );
}
