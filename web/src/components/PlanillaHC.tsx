import { Fragment, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { agregarEvolucion, anularPlanilla, crearEstudio, estudiosDePaciente, guardarPlanilla, listarMediciones, listarPlanillas, type PlanillaGuardada } from '../api/datos';
import { useUsuario } from '../auth/AuthContext';
import { confirmar } from '../lib/dialogos';
import { mensajeError } from '../lib/errores';
import { calcularEdad, hoyLocal } from '../lib/fechas';
import {
  CAMPOS_PAMI_HISTORIA, descargarPlanilla, enviarPlanilla, imprimirPlanilla, MODELOS, nombrePlanilla, pdfPlanilla, textoPlanilla, type ModeloPlanilla,
} from '../lib/planillaHC';
import { DRA_SOSA } from '../config/constants';
import type { HistoriaClinica, Paciente } from '../types';
import { Aviso, Campo } from './ui';
import { IconoImpresora, IconoPdf, IconoWhatsApp } from './IconosBotones';

/** Datos que ya tenemos del paciente, para que la planilla salga casi completa. */
export async function precargar(modelo: ModeloPlanilla, p: Paciente, h: HistoriaClinica | undefined, medico: string): Promise<Record<string, string>> {
  const [estudios, medidas] = await Promise.all([
    estudiosDePaciente(p.dni).catch(() => []),
    listarMediciones(p.dni).catch(() => []),
  ]);
  const hechos = estudios.filter((e) => !e.borrado && (e.estado === 'REALIZADO' || e.estado === 'INFORMADO'));
  const linea = (e: (typeof hechos)[number]) => `${e.tipo} (${e.fecha.split('-').reverse().join('/')})${e.diagnostico ? `: ${e.diagnostico}` : ''}`;
  const ecg = hechos.find((e) => e.tipo === 'ECG');
  const rx = hechos.find((e) => /rx|radio/i.test(e.tipo));
  const peso = medidas.find((m) => m.peso)?.peso;
  const altura = medidas.find((m) => m.altura)?.altura;
  const otrosDatos = [
    h?.antecedentes?.trim() && `Antecedentes: ${h.antecedentes.trim()}`,
    h?.medicacionActual?.trim() && `Medicación: ${h.medicacionActual.trim()}`,
    h?.alergias?.trim() && `Alergias: ${h.alergias.trim()}`,
    peso && altura && `Peso ${peso} kg, altura ${altura} cm`,
  ].filter(Boolean).join('. ');
  const comunes = { nombre: p.nombre, dni: p.dni, edad: calcularEdad(p.fechaNacimiento), fecha: hoyLocal() };
  if (modelo === 'pami') {
    return {
      ...comunes, afiliado: p.nroAfiliado ?? '', enfermedad: '',
      protocolo: hechos.filter((e) => e !== ecg && e !== rx).slice(0, 8).map(linea).join('; '),
      rx: rx ? linea(rx) : '', ecg: ecg ? linea(ecg) : '', otros: '',
      diagnosticos: '', practica: '', internacion: 'NO', objetivos: '', medico,
      acompanante: 'NO', razones: '', observaciones: otrosDatos,
    };
  }
  // Interconsulta y riesgo quirúrgico (con ECG)
  const edad = calcularEdad(p.fechaNacimiento);
  const antecedentes = [
    edad && `Paciente de ${edad}`,
    h?.antecedentes?.trim() && `antecedentes de ${h.antecedentes.trim()}`,
    h?.medicacionActual?.trim() && `Medicación: ${h.medicacionActual.trim()}`,
    h?.alergias?.trim() && `Alergias: ${h.alergias.trim()}`,
  ].filter(Boolean).join(', ').replace(/, Medicación/, '. Medicación').replace(/, Alergias/, '. Alergias');
  const ecgVacio = { ritmo: '', fc: '', aqrs: '', p: '', pr: '', qrs: '', st: '', qt: '', conclusion: '' };
  const firma = medico
    ? (/sosa|gladys/i.test(medico) ? { firmante: DRA_SOSA.nombreCompleto, firmanteTitulo: DRA_SOSA.titulo } : { firmante: medico, firmanteTitulo: '' })
    : { firmante: DRA_SOSA.nombreCompleto, firmanteTitulo: DRA_SOSA.titulo };
  const base = {
    ...comunes, ...ecgVacio, ...firma,
    obraSocial: [p.obraSocial, p.nroAfiliado && `N° ${p.nroAfiliado}`].filter(Boolean).join(' · '),
    solicitado: p.medicoCabecera ?? '', antecedentes,
  };
  if (modelo === 'riesgo') return { ...base, exFisico: 'TA: ...  R1 R2: ...  AP RESP: S/P', riesgo: '' };
  const fmt = (f: string) => f.split('-').reverse().join('/');
  const resumen = (t: string) => (t.length > 220 ? `${t.slice(0, 220).trim()}…` : t);
  return {
    ...base,
    direccion: [p.direccion, p.barrio, p.ciudad].filter(Boolean).join(', '),
    diagnostico: '', sugiero: '',
    estudios: hechos.filter((e) => e.tipo !== 'ECG').slice(0, 6)
      .map((e) => `${fmt(e.fecha)} ${e.tipo.toUpperCase()}: ${resumen((e.informe || e.diagnostico || (e.estado === 'REALIZADO' ? 'realizado, falta el informe' : '')).replace(/\s+/g, ' ').trim())}`).join('\n'),
  };
}

/** Borrador guardado en esta compu (se descarta a los 7 días). */
function leerBorrador(clave: string): { v: Record<string, string>; cuando: string; id?: string | null } | null {
  try {
    const b = JSON.parse(localStorage.getItem(clave) ?? 'null') as { v: Record<string, string>; cuando: string; id?: string | null } | null;
    if (!b?.v || !b.cuando) return null;
    if (Date.now() - new Date(b.cuando).getTime() > 7 * 86_400_000) { localStorage.removeItem(clave); return null; }
    return b;
  } catch {
    return null;
  }
}

/** Dos planillas con el mismo contenido (ignora espacios de más y campos vacíos). */
function mismoContenido(a: Record<string, string>, b: Record<string, string>): boolean {
  const limpio = (x: Record<string, string>) => Object.fromEntries(Object.entries(x).map(([k, t]) => [k, String(t ?? '').trim().replace(/\s+/g, ' ')]).filter(([, t]) => t));
  const la = limpio(a), lb = limpio(b);
  const ka = Object.keys(la);
  return ka.length === Object.keys(lb).length && ka.every((k) => la[k] === lb[k]);
}

const fechaDMA = (f?: string) => (f && /^\d{4}-\d{2}-\d{2}$/.test(f) ? f.split('-').reverse().join('/') : f ?? '');

/**
 * Interconsulta y ECG / Riesgo quirúrgico: se completa, se GUARDA en la historia del paciente
 * y queda en la lista de abajo para abrirla, corregirla, imprimirla, descargarla o mandarla cuando haga falta.
 */
export function PlanillaEditable({ paciente, historia, modelo, alGuardarEvolucion }: {
  paciente: Paciente; historia?: HistoriaClinica; modelo: ModeloPlanilla; alGuardarEvolucion: () => void | Promise<void>;
}) {
  const { usuario, rol } = useUsuario();
  const qc = useQueryClient();
  const [v, setV] = useState<Record<string, string> | null>(null);
  const [planillaId, setPlanillaIdEstado] = useState<string | null>(null);
  // Copia inmediata del id (no espera al próximo render): así Imprimir después de Guardar nunca crea otra.
  const idRef = useRef<string | null>(null);
  const setPlanillaId = (id: string | null) => { idRef.current = id; setPlanillaIdEstado(id); };
  const [ocupado, setOcupado] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const puedeEvolucion = rol === 'MEDICO' || rol === 'ADMIN';
  const [guardarEvol, setGuardarEvol] = useState(puedeEvolucion);
  const [guardarEstudio, setGuardarEstudio] = useState(modelo === 'riesgo');
  const guardadas = useQuery({ queryKey: ['planillas', paciente.dni, modelo], queryFn: () => listarPlanillas(paciente.dni, modelo) });

  // Borrador: lo escrito se guarda solo en esta compu hasta tocar Guardar (por si se cierra o recarga).
  const claveBorrador = `borrador-planilla:${usuario.uid}:${modelo}:${paciente.dni}`;
  const [tocado, setTocado] = useState(false);
  const [recuperado, setRecuperado] = useState<string | null>(null);
  const cambiar = (nv: Record<string, string>) => { setV(nv); setTocado(true); };

  async function nueva(usarBorrador: boolean) {
    setV(null);
    setPlanillaId(null);
    setTocado(false);
    setRecuperado(null);
    setGuardarEvol(puedeEvolucion);
    setGuardarEstudio(modelo === 'riesgo');
    const d = await precargar(modelo, paciente, historia, rol === 'MEDICO' ? usuario.nombre : '');
    const b = usarBorrador ? leerBorrador(claveBorrador) : null;
    if (b) { setV({ ...d, ...b.v }); setPlanillaId(b.id ?? null); setTocado(true); setRecuperado(b.cuando); }
    else setV(d);
  }

  useEffect(() => { void nueva(true); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modelo, paciente.dni]);

  useEffect(() => {
    if (!tocado || !v) return;
    try { localStorage.setItem(claveBorrador, JSON.stringify({ v, id: planillaId, cuando: new Date().toISOString() })); } catch { /* sin espacio */ }
  }, [v, tocado, claveBorrador, planillaId]);

  useEffect(() => {
    if (!tocado) return;
    const antes = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    addEventListener('beforeunload', antes);
    return () => removeEventListener('beforeunload', antes);
  }, [tocado]);

  /** Guarda (crea o actualiza). La primera vez, si se eligió, también va a Evoluciones / Estudios. */
  async function guardar(): Promise<boolean> {
    if (!v) return false;
    const quien = { uid: usuario.uid, nombre: usuario.nombre };
    // Ya guardada y sin cambios: no se vuelve a guardar.
    const idActual = planillaId ?? idRef.current;
    if (idActual && !tocado) return true;
    // Si ya hay una guardada con el mismo contenido, se usa esa (no se duplica).
    if (!idActual) {
      const igual = (await listarPlanillas(paciente.dni, modelo)).find((p) => mismoContenido(p.valores, v));
      if (igual) {
        setPlanillaId(igual.id);
        localStorage.removeItem(claveBorrador);
        setTocado(false);
        setRecuperado(null);
        await qc.invalidateQueries({ queryKey: ['planillas', paciente.dni, modelo] });
        return true;
      }
    }
    const id = await guardarPlanilla(paciente.dni, modelo, v, quien, idActual);
    const primera = !idActual;
    setPlanillaId(id);
    if (primera && puedeEvolucion && guardarEvol) {
      await agregarEvolucion(paciente.dni, textoPlanilla(modelo, v), usuario.nombre, usuario.uid);
      setGuardarEvol(false);
      await alGuardarEvolucion();
    }
    if (primera && modelo === 'riesgo' && guardarEstudio) {
      await crearEstudio({
        paciente, tipo: 'Riesgo Quirúrgico', titulo: 'Riesgo Quirúrgico', fecha: v.fecha || hoyLocal(), estado: 'INFORMADO',
        informe: textoPlanilla(modelo, v), profesional: v.firmante || usuario.nombre, creadoPorUid: usuario.uid, solicitante: (v.solicitado ?? '').slice(0, 120),
      });
      setGuardarEstudio(false);
      void qc.invalidateQueries({ queryKey: ['estudios'] });
    }
    localStorage.removeItem(claveBorrador);
    setTocado(false);
    setRecuperado(null);
    await qc.invalidateQueries({ queryKey: ['planillas', paciente.dni, modelo] });
    return true;
  }

  async function salida(valores: Record<string, string>, accion: 'descargar' | 'whatsapp' | 'imprimir') {
    const blob = await pdfPlanilla(modelo, valores, rol === 'MEDICO' ? usuario.firmaDigital : undefined);
    const nombre = nombrePlanilla(modelo, valores);
    if (accion === 'descargar') descargarPlanilla(blob, nombre);
    else if (accion === 'imprimir') imprimirPlanilla(blob);
    else {
      const r = await enviarPlanilla(blob, nombre, paciente.telefono, paciente.nombre, valores.fecha || hoyLocal());
      if (r === 'whatsapp') setMensaje({ tipo: 'ok', texto: 'Se descargó el PDF y se abrió WhatsApp: adjuntalo con el clip 📎.' });
      if (r === 'descargado') setMensaje({ tipo: 'ok', texto: 'El paciente no tiene teléfono cargado: se descargó el PDF.' });
    }
  }

  async function hacer(accion: 'guardar' | 'descargar' | 'whatsapp' | 'imprimir') {
    if (!v) return setMensaje({ tipo: 'error', texto: 'Esperá un segundo: todavía se están cargando los datos del paciente.' });
    setOcupado(accion);
    setMensaje(null);
    try {
      await guardar(); // siempre queda guardada antes de imprimir o mandar
      if (accion === 'guardar') setMensaje({ tipo: 'ok', texto: '💾 Guardada. Está en la lista de abajo para imprimirla o descargarla cuando quieras.' });
      else await salida(v, accion);
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado('');
    }
  }

  async function borrar(p: PlanillaGuardada) {
    if (!await confirmar(`¿Borrar la ${modelo === 'riesgo' ? 'planilla de riesgo quirúrgico' : 'interconsulta'} del ${fechaDMA(p.fecha)}? Por ejemplo, si fue una prueba. Deja de aparecer en la lista.`)) return;
    setOcupado(`${p.id}-borrar`);
    setMensaje(null);
    try {
      await anularPlanilla(paciente.dni, p.id, { uid: usuario.uid, nombre: usuario.nombre });
      if (p.id === planillaId) { localStorage.removeItem(claveBorrador); await nueva(false); }
      await qc.invalidateQueries({ queryKey: ['planillas', paciente.dni, modelo] });
      setMensaje({ tipo: 'ok', texto: '🗑 Borrada. Si se había copiado a Evoluciones, eso queda (las evoluciones no se borran).' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado('');
    }
  }

  async function deLaLista(p: PlanillaGuardada, accion: 'descargar' | 'whatsapp' | 'imprimir') {
    setOcupado(`${p.id}-${accion}`);
    setMensaje(null);
    try {
      await salida(p.valores, accion);
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado('');
    }
  }

  async function abrir(p: PlanillaGuardada) {
    if (tocado && !await confirmar('Hay cambios sin guardar en la planilla de arriba. ¿Abrir la otra igual? (Se pierden.)')) return;
    setV({ ...p.valores });
    setPlanillaId(p.id);
    setTocado(false);
    setRecuperado(null);
    setMensaje({ tipo: 'ok', texto: `Abriste la del ${fechaDMA(p.fecha)}: corregí lo que haga falta y tocá Guardar.` });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const def = MODELOS[modelo];
  const nombreModelo = modelo === 'riesgo' ? 'riesgo quirúrgico' : 'interconsulta';
  return (
    <>
    <div className="card">
      <div className="planilla__estado">
        <strong>{planillaId ? `✏️ Editando la del ${fechaDMA(v?.fecha)}` : `🆕 ${modelo === 'riesgo' ? 'Nuevo riesgo quirúrgico' : 'Nueva interconsulta'}`}</strong>
        {planillaId && <button type="button" className="btn btn-outline btn-chico" onClick={() => void (async () => { if (!tocado || await confirmar('¿Dejar esta y empezar una nueva? Lo que no guardaste se pierde.')) { localStorage.removeItem(claveBorrador); await nueva(false); } })()}>+ Nueva</button>}
      </div>
      {recuperado && (
        <Aviso tipo="info">
          📝 Se recuperó lo que habías escrito sin guardar ({new Date(recuperado).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}).{' '}
          <button type="button" className="btn btn-outline btn-chico" onClick={() => void (async () => { if (await confirmar('¿Borrar lo escrito y empezar de nuevo?')) { localStorage.removeItem(claveBorrador); await nueva(false); } })()}>Empezar de nuevo</button>
        </Aviso>
      )}
      <p className="texto-suave" style={{ marginTop: 0 }}>Viene completada con lo que ya está en el sistema. Corregí o agregá lo que falte y tocá <strong>Guardar</strong>: queda en la historia del paciente.</p>
      {!v ? <p>Cargando datos del paciente…</p> : (
        <div className="planilla__campos">
          {def.campos.map((c) => (
            <Fragment key={c.k}>
            {c.antes && <h4 className="planilla__ancho planilla__subtitulo">{c.antes === 'INFORME' ? 'INFORME · ELECTROCARDIOGRAMA' : c.antes}</h4>}
            {c.ecg ? (
              <label className="planilla__ecg">
                <span>{c.etiqueta}</span>
                <input maxLength={300} value={v[c.k] ?? ''} onChange={(e) => cambiar({ ...v, [c.k]: e.target.value })} />
              </label>
            ) : (
            <div className={c.medio ? '' : 'planilla__ancho'}>
              <Campo etiqueta={c.etiqueta}>
                {c.opciones ? (
                  <select value={v[c.k] ?? ''} onChange={(e) => cambiar({ ...v, [c.k]: e.target.value })}>{c.opciones.map((o) => <option key={o}>{o}</option>)}</select>
                ) : c.k === 'fecha' || c.k === 'nacimiento' ? (
                  <input type="date" value={v[c.k] ?? ''} onChange={(e) => cambiar({ ...v, [c.k]: e.target.value })} />
                ) : (c.lineas ?? 1) > 1 ? (
                  <textarea rows={c.lineas} maxLength={2000} value={v[c.k] ?? ''} onChange={(e) => cambiar({ ...v, [c.k]: e.target.value })} />
                ) : (
                  <input maxLength={300} value={v[c.k] ?? ''} onChange={(e) => cambiar({ ...v, [c.k]: e.target.value })} />
                )}
              </Campo>
            </div>
            )}
            </Fragment>
          ))}
        </div>
      )}
      {!planillaId && puedeEvolucion && (
        <label className="casilla-linea">
          <input type="checkbox" checked={guardarEvol} onChange={(e) => setGuardarEvol(e.target.checked)} /> Copiarla también en Evoluciones
        </label>
      )}
      {!planillaId && modelo === 'riesgo' && (
        <label className="casilla-linea">
          <input type="checkbox" checked={guardarEstudio} onChange={(e) => setGuardarEstudio(e.target.checked)} /> Agregarlo en Estudios como Riesgo Quirúrgico informado
        </label>
      )}
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <div className="fila-botones">
        <button type="button" className="btn-nav-pill btn-nav-solid" disabled={!!ocupado} onClick={() => void hacer('guardar')}>{ocupado === 'guardar' ? 'Guardando…' : '💾 Guardar'}</button>
        <button type="button" className="btn btn-outline" disabled={!!ocupado} onClick={() => void hacer('imprimir')}>{ocupado === 'imprimir' ? 'Preparando…' : <><IconoImpresora />Imprimir</>}</button>
        <button type="button" className="btn btn-outline" disabled={!!ocupado} onClick={() => void hacer('descargar')}>{ocupado === 'descargar' ? 'Preparando…' : <><IconoPdf />Descargar PDF</>}</button>
        <button type="button" className="btn btn-outline" disabled={!!ocupado} onClick={() => void hacer('whatsapp')}>{ocupado === 'whatsapp' ? 'Preparando…' : <><IconoWhatsApp />WhatsApp</>}</button>
      </div>
      {tocado && <p className="texto-suave">Hay cambios sin guardar (igual quedan de respaldo en esta compu).</p>}
    </div>

    <div className="card">
      <h3>📁 {modelo === 'riesgo' ? 'Riesgos quirúrgicos guardados' : 'Interconsultas guardadas'} ({guardadas.data?.length ?? 0})</h3>
      {guardadas.isLoading ? <p>Cargando…</p> : guardadas.error ? <Aviso tipo="error">{mensajeError(guardadas.error)}</Aviso> : !guardadas.data?.length ? (
        <p className="texto-suave">Todavía no hay {nombreModelo === 'riesgo quirúrgico' ? 'riesgos quirúrgicos guardados' : 'interconsultas guardadas'} de este paciente.</p>
      ) : guardadas.data.map((p) => (
        <div key={p.id} className={`tarjeta-item${p.id === planillaId ? ' planilla__abierta' : ''}`} style={{ borderLeftColor: '#2e3192' }}>
          <div>
            <strong>{fechaDMA(p.fecha)}</strong> · {p.valores.conclusion?.trim() || p.valores.riesgo?.trim() || p.valores.diagnostico?.trim() || 'sin conclusión'}
            <div className="texto-suave">Cargó {p.autorNombre}{p.actualizadoPorNombre ? ` · corrigió ${p.actualizadoPorNombre}` : ''}</div>
          </div>
          <div className="fila-botones">
            <button type="button" className="btn btn-outline btn-chico" onClick={() => void abrir(p)}>✏️ Abrir</button>
            <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void deLaLista(p, 'imprimir')}><IconoImpresora />Imprimir</button>
            <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void deLaLista(p, 'descargar')}><IconoPdf />PDF</button>
            <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void deLaLista(p, 'whatsapp')}><IconoWhatsApp />WhatsApp</button>
            <button type="button" className="btn btn-outline btn-chico" style={{ color: '#b91c1c', borderColor: '#fca5a5' }} disabled={!!ocupado} onClick={() => void borrar(p)}>🗑 Borrar</button>
          </div>
        </div>
      ))}
    </div>
    </>
  );
}

/**
 * Pacientes de PAMI: el modelo de historia clínica de PAMI dentro de la historia, para completarlo.
 * Lo vacío muestra lo que sugiere el sistema (estudios, médico); se guarda con "Guardar en la historia clínica".
 */
export function HistoriaPami({ paciente, historia, valores, alCambiar, editable }: {
  paciente: Paciente; historia?: HistoriaClinica; valores: Record<string, string>; alCambiar: (v: Record<string, string>) => void; editable: boolean;
}) {
  const { usuario, rol } = useUsuario();
  const [sugeridos, setSugeridos] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    void precargar('pami', paciente, historia, rol === 'MEDICO' ? usuario.nombre : '').then((d) => { if (vivo) setSugeridos(d); });
    return () => { vivo = false; };
  }, [paciente, historia, rol, usuario.nombre]);

  const valor = (k: string) => valores[k] ?? sugeridos[k] ?? '';
  const set = (k: string, x: string) => {
    // Al escribir el primero, se fijan también los sugeridos (así quedan guardados)
    const base = Object.fromEntries(CAMPOS_PAMI_HISTORIA.map((c) => [c, valor(c)]));
    alCambiar({ ...base, ...valores, [k]: x });
  };

  async function hacer(accion: 'descargar' | 'whatsapp' | 'imprimir') {
    setOcupado(accion);
    setMensaje(null);
    try {
      const v = { ...sugeridos, ...Object.fromEntries(CAMPOS_PAMI_HISTORIA.map((c) => [c, valor(c)])), fecha: hoyLocal() };
      const blob = await pdfPlanilla('pami', v, rol === 'MEDICO' ? usuario.firmaDigital : undefined);
      const nombre = nombrePlanilla('pami', v);
      if (accion === 'descargar') descargarPlanilla(blob, nombre);
      else if (accion === 'imprimir') imprimirPlanilla(blob);
      else {
        const r = await enviarPlanilla(blob, nombre, paciente.telefono, paciente.nombre, v.fecha);
        if (r === 'whatsapp') setMensaje({ tipo: 'ok', texto: 'Se descargó el PDF y se abrió WhatsApp: adjuntalo con el clip 📎.' });
        if (r === 'descargado') setMensaje({ tipo: 'ok', texto: 'El paciente no tiene teléfono cargado: se descargó el PDF.' });
      }
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado('');
    }
  }

  const campos = MODELOS.pami.campos.filter((c) => CAMPOS_PAMI_HISTORIA.includes(c.k));
  return (
    <div className="historia-pami">
      <div className="historia-pami__cabecera">
        <h3>🏛️ Historia clínica PAMI</h3>
        <div className="fila-botones">
          <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void hacer('imprimir')}>{ocupado === 'imprimir' ? 'Preparando…' : <><IconoImpresora />Imprimir</>}</button>
          <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void hacer('descargar')}>{ocupado === 'descargar' ? 'Preparando…' : <><IconoPdf />PDF</>}</button>
          <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void hacer('whatsapp')}>{ocupado === 'whatsapp' ? 'Preparando…' : <><IconoWhatsApp />WhatsApp</>}</button>
        </div>
      </div>
      <p className="historia-pami__datos">
        <span><strong>Apellido y Nombre:</strong> {paciente.nombre}</span>
        <span><strong>N° de Afiliado:</strong> {paciente.nroAfiliado || <em className="texto-suave">falta en la ficha</em>}</span>
        <span><strong>Edad:</strong> {calcularEdad(paciente.fechaNacimiento) || <em className="texto-suave">falta fecha de nacimiento</em>}</span>
        <span><strong>DNI N°:</strong> {paciente.dni}</span>
      </p>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <fieldset disabled={!editable} className="grupo grupo--sin-borde planilla__campos">
        {campos.map((c) => (
          <div key={c.k} className="planilla__ancho">
            <Campo etiqueta={c.etiqueta}>
              {c.opciones ? (
                <select value={valor(c.k)} onChange={(e) => set(c.k, e.target.value)}>{c.opciones.map((o) => <option key={o}>{o}</option>)}</select>
              ) : (c.lineas ?? 1) > 1 ? (
                <textarea rows={c.lineas! - 1} maxLength={2000} value={valor(c.k)} onChange={(e) => set(c.k, e.target.value)} />
              ) : (
                <input maxLength={2000} value={valor(c.k)} onChange={(e) => set(c.k, e.target.value)} />
              )}
            </Campo>
          </div>
        ))}
      </fieldset>
      <div className="historia-pami__pie">
        <p>Se ruega confirmar los datos solicitados a fin de evitar el rechazo de la presente.</p>
        <p className="historia-pami__firma">FIRMA Y SELLO</p>
        <p>Fecha: {fechaDMA(hoyLocal())}</p>
      </div>
    </div>
  );
}
