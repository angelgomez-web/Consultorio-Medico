import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Funciones } from '../../api/funciones';
import { useMedicos } from '../../api/hooks';
import { SelectorObraSocial } from '../../components/SelectorObraSocial';
import { CLINICA, DRA_SOSA } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { diaSemana, fechaConDia, hoyLocal, sumarDias } from '../../lib/fechas';
import { pesos } from '../../lib/texto';
import { aparatoDelMotivo, TIPOS_ESTUDIO } from '../../logic/dominio';
import { leerTelemedicina, telemedicinaDisponible } from '../../lib/telemedicina';

/** Lo que se puede pedir desde la página. Holter y MAPA quedan pendientes hasta que recepción los confirma. */
const ETIQUETA_WEB: Record<string, string> = { Presurometría: 'MAPA (Presurometría)' };
/** En orden alfabético por como se ven en la página (la consulta online va primero, aparte). */
const MOTIVOS_WEB = [...TIPOS_ESTUDIO].sort((a, b) => (ETIQUETA_WEB[a] ?? a).localeCompare(ETIQUETA_WEB[b] ?? b, 'es', { sensitivity: 'base' }));
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/**
 * Sacar turno desde la página: sin cuenta, sin contraseña y sin confirmación.
 * Qué necesita → obra social → día → horario → nombre, DNI y WhatsApp → listo.
 */
export function SacarTurno() {
  const [params] = useSearchParams();
  const { data: medicos = [], isLoading: cargandoMedicos } = useMedicos();
  const idSosa = medicos.find((m) => m.id === DRA_SOSA.medicoId)?.id ?? medicos.find((m) => /sosa|gladys/i.test(m.nombre))?.id;
  const profesionales = medicos.filter((m) => m.activo !== false && (m.id === idSosa || m.mostrarEnWeb));

  const [medicoId, setMedicoId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [obraSocial, setObraSocial] = useState('');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [nombre, setNombre] = useState('');
  const [dni, setDni] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const [online, setOnline] = useState(false);
  const [aliasCopiado, setAliasCopiado] = useState(false);
  const { data: tele } = useQuery({ queryKey: ['telemedicina'], queryFn: leerTelemedicina, staleTime: 60_000 });
  const hayOnline = telemedicinaDisponible(tele);
  const refDias = useRef<HTMLDivElement>(null);

  // Profesional: el pedido desde la página (?medico=), o el único que hay.
  useEffect(() => {
    if (medicoId || !profesionales.length) return;
    const pedido = profesionales.find((m) => m.id === params.get('medico'));
    setMedicoId(pedido?.id ?? (profesionales.length === 1 ? profesionales[0].id : idSosa ?? ''));
  }, [profesionales, medicoId, params, idSosa]);
  const medico = medicos.find((m) => m.id === medicoId);

  // Desde una publicidad (?estudio=riesgo, ?estudio=holter...): entra con ese estudio ya elegido.
  useEffect(() => {
    const pedido = (params.get('estudio') ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    if (!pedido) return;
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const est = MOTIVOS_WEB.find((m) => norm(m).startsWith(pedido));
    if (est) setMotivo((actual) => actual || est);
  }, [params]);

  // Desde el carrusel "Consulta online" (?online=1): entra con la consulta online ya elegida.
  const pidioOnline = params.get('online') === '1';
  const [onlineAplicado, setOnlineAplicado] = useState(false);
  useEffect(() => {
    if (!pidioOnline || onlineAplicado || !hayOnline || !tele) return;
    setOnlineAplicado(true);
    elegirOnline();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pidioOnline, onlineAplicado, hayOnline, tele]);

  function elegirMotivo(m: string) {
    if (online) setObraSocial('');
    // Holter/MAPA tienen otros días y horarios (los de colocación): se vuelve a elegir.
    if (!!aparatoDelMotivo(m) !== conAparato || aparatoDelMotivo(m) !== aparatoDelMotivo(motivo)) { setFecha(''); setHora(''); }
    setOnline(false);
    setMotivo(m);
  }
  const conAparato = !online && !!aparatoDelMotivo(motivo);
  // Consulta online: siempre particular y con quien la atiende (ajustes de telemedicina).
  function elegirOnline() {
    if (!tele) return;
    setOnline(true);
    setMotivo('Consulta');
    setObraSocial('Particular');
    if (medicoId !== tele.medicoId) { setMedicoId(tele.medicoId); setFecha(''); }
    setHora('');
  }
  const precioOnline = tele ? pesos(tele.precio) : '';

  const { data: dias = [], isLoading: cargandoDias } = useQuery({
    queryKey: ['dias-web', medicoId, conAparato],
    queryFn: () => (conAparato ? Funciones.proximosDiasDeAparatos() : Funciones.proximosDiasDeAtencion(medicoId)),
    enabled: !!medicoId,
    staleTime: 60_000,
  });

  // Hoy solo se ofrece si todavía quedan horarios libres (los de la mañana ya pasados no cuentan).
  const hoy = hoyLocal();
  const { data: dispHoy, isLoading: cargandoHoy } = useQuery({
    queryKey: ['horarios-web', medicoId, hoy, obraSocial, conAparato ? motivo : ''],
    queryFn: () => Funciones.disponibilidadWeb({ medicoId, fecha: hoy, obraSocial, motivo: conAparato ? motivo : '' }),
    enabled: !!medicoId && !!obraSocial && dias.includes(hoy),
    staleTime: 15_000,
  });
  const hoyConLugar = !!dispHoy?.slots.some((s) => s.disponible);
  const diasVisibles = dias.filter((d) => d !== hoy || hoyConLugar);
  useEffect(() => {
    if (fecha === hoy && dispHoy && !hoyConLugar) { setFecha(''); setHora(''); }
  }, [fecha, hoy, dispHoy, hoyConLugar]);

  const { data: disp, isFetching: buscando, refetch } = useQuery({
    queryKey: ['horarios-web', medicoId, fecha, obraSocial, conAparato ? motivo : ''],
    queryFn: () => Funciones.disponibilidadWeb({ medicoId, fecha, obraSocial, motivo: conAparato ? motivo : '' }),
    enabled: !!medicoId && !!fecha && !!obraSocial,
    staleTime: 15_000,
  });
  const libres = disp?.slots.filter((s) => s.disponible) ?? [];
  const particular = obraSocial === 'Particular';

  function elegirFecha(f: string) {
    setFecha(f);
    setHora('');
  }

  function verOtroDia() {
    setFecha('');
    setHora('');
    refDias.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function atenderseParticular() {
    setObraSocial('Particular');
    setHora('');
  }

  async function reservar(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!hora) return setError('Elegí un horario.');
    setEnviando(true);
    try {
      await Funciones.reservarTurnoWeb({ medicoId, fecha, hora, motivo, obraSocial, nombre, dni, telefono, online });
      setListo(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(mensajeError(err));
      setHora('');
      void refetch();
    } finally {
      setEnviando(false);
    }
  }

  const whatsappClinica = `https://wa.me/${CLINICA.whatsapp}`;

  if (listo && medico && online && tele) {
    const comprobante = `Hola, saqué una consulta online para el ${fechaConDia(fecha)} a las ${hora} hs a nombre de ${nombre.trim()} (DNI ${dni}). Les mando el comprobante de pago.`;
    return (
      <main className="turno-web">
        <div className="turno-web__tarjeta turno-web__listo">
          <div className="turno-web__check turno-web__check--pago" aria-hidden="true">💳</div>
          <h1>Pagá para confirmar tu consulta</h1>
          <p className="turno-web__grande">Consulta online el <strong>{fechaConDia(fecha)}</strong> a las <strong>{hora} hs</strong></p>
          <p>Por videollamada con {medico.nombre} · <strong>{precioOnline}</strong></p>
          <div className="turno-web__botones">
            <a className="turno-web__btn turno-web__btn--enviar" href={tele.linkPago} target="_blank" rel="noopener noreferrer">💳 Pagar con tarjeta o Mercado Pago</a>
          </div>
          {tele.alias && (
            <p className="turno-web__alias">
              O transferí al alias <strong>{tele.alias}</strong>{' '}
              <button type="button" className="btn-chico" onClick={() => { void navigator.clipboard?.writeText(tele.alias); setAliasCopiado(true); }}>{aliasCopiado ? '✓ Copiado' : 'Copiar'}</button>
            </p>
          )}
          <p>Después de pagar, <strong>mandanos el comprobante por WhatsApp</strong>. Cuando lo confirmemos te enviamos el link de la videollamada: lo tocás a la hora del turno y entrás, sin instalar nada.</p>
          <div className="turno-web__botones">
            <a className="turno-web__btn turno-web__btn--claro" href={`${whatsappClinica}?text=${encodeURIComponent(comprobante)}`} target="_blank" rel="noopener noreferrer">📲 Mandar el comprobante</a>
            <Link className="turno-web__btn turno-web__btn--claro" to="/">Volver a la página</Link>
          </div>
          <p className="texto-suave">Si el pago no se recibe antes del turno, el horario puede liberarse para otra persona.</p>
        </div>
      </main>
    );
  }

  if (listo && medico && conAparato) {
    const nombreEstudio = ETIQUETA_WEB[motivo] ?? motivo;
    return (
      <main className="turno-web">
        <div className="turno-web__tarjeta turno-web__listo">
          <div className="turno-web__check turno-web__check--pago" aria-hidden="true">🕐</div>
          <h1>¡Recibimos tu pedido, {nombre.trim().split(/\s+/)[0]}!</h1>
          <p className="turno-web__grande">{nombreEstudio} el <strong>{fechaConDia(fecha)}</strong> a las <strong>{hora} hs</strong></p>
          <p><strong>Falta que lo confirmemos:</strong> te vamos a escribir al WhatsApp que dejaste. Hasta entonces el horario queda reservado para vos.</p>
          {particular && <p className="turno-web__abona">💲 Particular: abonás {medico.valorConsulta ? pesos(medico.valorConsulta) : 'el estudio'} en el consultorio el día del turno.</p>}
          <p className="texto-suave">El aparato lo devolvés al día siguiente a la misma hora. Si te lo colocamos un viernes, lo devolvés el lunes a las 8:15.</p>
          <div className="turno-web__botones">
            <Link className="turno-web__btn turno-web__btn--claro" to="/">Volver a la página</Link>
          </div>
        </div>
      </main>
    );
  }

  if (listo && medico) {
    const resumen = `Turno en ${CLINICA.nombre}: ${fechaConDia(fecha)} a las ${hora} hs, ${motivo} con ${medico.nombre}. ${CLINICA.direccion}.`;
    return (
      <main className="turno-web">
        <div className="turno-web__tarjeta turno-web__listo">
          <div className="turno-web__check" aria-hidden="true">✓</div>
          <h1>¡Listo, {nombre.trim().split(/\s+/)[0]}!</h1>
          <p className="turno-web__grande">Tu turno es el <strong>{fechaConDia(fecha)}</strong> a las <strong>{hora} hs</strong></p>
          <p>{motivo} con {medico.nombre}<br />{CLINICA.direccion}</p>
          {particular && (
            <p className="turno-web__abona">💲 Consulta particular: abonás {medico.valorConsulta ? pesos(medico.valorConsulta) : 'la consulta'} en el consultorio el día del turno.</p>
          )}
          <p className="texto-suave">Traé tu DNI{particular ? '' : ` y el carnet de ${obraSocial}`}. Si no podés venir, avisanos por WhatsApp así le damos el horario a otra persona.</p>
          <div className="turno-web__botones">
            <a className="turno-web__btn" href={`https://wa.me/?text=${encodeURIComponent(resumen)}`} target="_blank" rel="noopener noreferrer">📲 Guardarlo en mi WhatsApp</a>
            <Link className="turno-web__btn turno-web__btn--claro" to="/">Volver a la página</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="turno-web">
      <Link to="/" className="link-boton">← Volver a la página</Link>
      <div className="turno-web__tarjeta">
        <h1>Sacar turno</h1>
        <p className="texto-suave">Sin registrarte: elegí, completá tus datos y listo.</p>

        <form onSubmit={reservar}>
          {profesionales.length > 1 && !online && (
            <section className="turno-web__paso">
              <h2>Profesional</h2>
              <select className="turno-web__select" value={medicoId} onChange={(e) => { setMedicoId(e.target.value); elegirFecha(''); }}>
                {profesionales.map((m) => <option key={m.id} value={m.id}>{m.nombre} · {m.especialidad}</option>)}
              </select>
            </section>
          )}

          <section className="turno-web__paso">
            <h2><span>1</span> ¿Qué necesitás?</h2>
            <div className="turno-web__opciones">
              {hayOnline && (
                <button type="button" className={`turno-web__opcion turno-web__opcion--online${online ? ' is-activa' : ''}`} aria-pressed={online} onClick={elegirOnline}>💻 Consulta online</button>
              )}
              {MOTIVOS_WEB.map((m) => (
                <button type="button" key={m} className={`turno-web__opcion${!online && motivo === m ? ' is-activa' : ''}`} aria-pressed={!online && motivo === m} onClick={() => elegirMotivo(m)}>{ETIQUETA_WEB[m] ?? m}</button>
              ))}
            </div>
            {conAparato && <p className="texto-suave">Holter y MAPA: elegís el horario y te confirmamos el turno por WhatsApp.</p>}
          </section>

          {online && (
            <section className="turno-web__paso">
              <h2><span>2</span> Cómo es la consulta online</h2>
              <p className="turno-web__abona">💻 Por videollamada con {medico?.nombre ?? 'la doctora'} · {precioOnline}. Se paga antes, con tarjeta, Mercado Pago o transferencia.</p>
              <p className="texto-suave">Es particular (no se atiende por obra social). Te mandamos el link por WhatsApp cuando se confirme el pago.</p>
            </section>
          )}

          {motivo && !online && (
            <section className="turno-web__paso">
              <h2><span>2</span> ¿Tenés obra social?</h2>
              <SelectorObraSocial className="turno-web__select" valor={obraSocial} alCambiar={(v) => { setObraSocial(v); setHora(''); }} />
              {particular && medico?.valorConsulta ? <p className="turno-web__abona">Consulta particular: {pesos(medico.valorConsulta)}, se abona en el consultorio.</p> : null}
            </section>
          )}

          {motivo && obraSocial && (
            <section className="turno-web__paso" ref={refDias}>
              <h2><span>3</span> Elegí el día</h2>
              {cargandoMedicos || cargandoDias || (dias.includes(hoy) && cargandoHoy) ? <p className="texto-suave">Buscando días...</p> : !diasVisibles.length ? (
                <p>Por ahora no hay días para sacar turno por la página. <a href={whatsappClinica} target="_blank" rel="noopener noreferrer">Escribinos por WhatsApp</a>.</p>
              ) : (
                <div className="turno-web__dias">
                  {diasVisibles.map((d) => (
                    <button type="button" key={d} className={`turno-web__dia${fecha === d ? ' is-activa' : ''}`} aria-pressed={fecha === d} onClick={() => elegirFecha(d)}>
                      <span>{d === hoyLocal() ? 'Hoy' : d === sumarDias(hoyLocal(), 1) ? 'Mañana' : DIAS_CORTOS[diaSemana(d)]}</span>
                      <strong>{d.slice(8, 10)}/{d.slice(5, 7)}</strong>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {motivo && obraSocial && fecha && (
            <section className="turno-web__paso">
              <h2><span>4</span> Elegí el horario</h2>
              {buscando ? <p className="texto-suave">Buscando horarios...</p> : disp?.sinCupoPami ? (
                <div className="turno-web__sin-lugar">
                  <p><strong>No hay disponibilidad ese día.</strong></p>
                  <div className="turno-web__botones">
                    <button type="button" className="turno-web__btn turno-web__btn--claro" onClick={verOtroDia}>Ver otro día</button>
                    <button type="button" className="turno-web__btn" onClick={atenderseParticular}>
                      Atenderme como particular{medico?.valorConsulta ? `: ${pesos(medico.valorConsulta)}` : ''}
                    </button>
                  </div>
                </div>
              ) : !libres.length ? (
                <div className="turno-web__sin-lugar">
                  <p><strong>{disp?.motivo || 'No quedan horarios ese día.'}</strong></p>
                  <button type="button" className="turno-web__btn turno-web__btn--claro" onClick={verOtroDia}>Ver otro día</button>
                </div>
              ) : (
                <div className="turno-web__horas">
                  {libres.map((s) => (
                    <button type="button" key={s.hora} className={`turno-web__hora${hora === s.hora ? ' is-activa' : ''}`} aria-pressed={hora === s.hora} onClick={() => setHora(s.hora)}>{s.hora}</button>
                  ))}
                </div>
              )}
            </section>
          )}

          {hora && (
            <section className="turno-web__paso">
              <h2><span>5</span> Tus datos</h2>
              <label className="turno-web__campo">Nombre y apellido
                <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" required minLength={3} maxLength={120} />
              </label>
              <label className="turno-web__campo">DNI (sin puntos)
                <input value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))} inputMode="numeric" required minLength={6} maxLength={9} />
              </label>
              <label className="turno-web__campo">WhatsApp
                <input value={telefono} onChange={(e) => setTelefono(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="3704 123456" required />
              </label>
              <p className="turno-web__resumen">
                {fechaConDia(fecha)} · {hora} hs · {online ? `Consulta online · ${precioOnline} (se paga antes)` : ETIQUETA_WEB[motivo] ?? motivo} · {online ? 'Particular' : particular ? `Particular${medico?.valorConsulta ? ` (${pesos(medico.valorConsulta)}, se abona en el consultorio)` : ''}` : obraSocial}
              </p>
              {error && <p className="turno-web__error" role="alert">{error}</p>}
              <button type="submit" className="turno-web__btn turno-web__btn--enviar" disabled={enviando}>{enviando ? 'Reservando...' : conAparato ? 'Pedir turno' : 'Reservar turno'}</button>
              <p className="texto-suave turno-web__legal">Usamos tus datos solo para tu turno y tu atención. <Link to="/privacidad">Política de privacidad</Link>.</p>
            </section>
          )}
        </form>
      </div>
    </main>
  );
}
