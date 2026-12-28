import { Fragment, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { agregarEvolucion, crearEstudio, estudiosDePaciente, listarMediciones } from '../api/datos';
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
    ? { firmante: medico, firmanteTitulo: '' }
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
function leerBorrador(clave: string): { v: Record<string, string>; cuando: string } | null {
  try {
    const b = JSON.parse(localStorage.getItem(clave) ?? 'null') as { v: Record<string, string>; cuando: string } | null;
    if (!b?.v || !b.cuando) return null;
    if (Date.now() - new Date(b.cuando).getTime() > 7 * 86_400_000) { localStorage.removeItem(clave); return null; }
    return b;
  } catch {
    return null;
  }
}

/** Planilla para completar en pantalla (interconsulta y ECG), y descargarla, mandarla o imprimirla. */
export function PlanillaEditable({ paciente, historia, modelo, alGuardarEvolucion }: {
  paciente: Paciente; historia?: HistoriaClinica; modelo: ModeloPlanilla; alGuardarEvolucion: () => void | Promise<void>;
}) {
  const { usuario, rol } = useUsuario();
  const [v, setV] = useState<Record<string, string> | null>(null);
  const [ocupado, setOcupado] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardarEvol, setGuardarEvol] = useState(true);
  const [guardarEstudio, setGuardarEstudio] = useState(modelo === 'riesgo');
  const puedeGuardar = rol === 'MEDICO' || rol === 'ADMIN';
  const qc = useQueryClient();

  // Borrador: lo que se escribe se guarda solo en esta compu hasta imprimir, descargar o mandar la planilla.
  const claveBorrador = `borrador-planilla:${usuario.uid}:${modelo}:${paciente.dni}`;
  const [tocado, setTocado] = useState(false);
  const [recuperado, setRecuperado] = useState<string | null>(null);
  const cambiar = (nv: Record<string, string>) => { setV(nv); setTocado(true); };

  useEffect(() => {
    let vivo = true;
    setV(null);
    setTocado(false);
    setRecuperado(null);
    void precargar(modelo, paciente, historia, rol === 'MEDICO' ? usuario.nombre : '').then((d) => {
      if (!vivo) return;
      const b = leerBorrador(claveBorrador);
      if (b) { setV({ ...d, ...b.v }); setTocado(true); setRecuperado(b.cuando); }
      else setV(d);
    });
    return () => { vivo = false; };
  }, [modelo, paciente, historia, rol, usuario.nombre, claveBorrador]);

  useEffect(() => {
    if (!tocado || !v) return;
    try { localStorage.setItem(claveBorrador, JSON.stringify({ v, cuando: new Date().toISOString() })); } catch { /* sin espacio: sigue sin borrador */ }
  }, [v, tocado, claveBorrador]);

  // Si cierra o recarga la página con una planilla escrita sin imprimir, el navegador pregunta antes
  useEffect(() => {
    if (!tocado) return;
    const antes = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    addEventListener('beforeunload', antes);
    return () => removeEventListener('beforeunload', antes);
  }, [tocado]);

  async function empezarDeNuevo() {
    if (!await confirmar('¿Borrar lo escrito en esta planilla y empezar de nuevo?')) return;
    localStorage.removeItem(claveBorrador);
    setRecuperado(null);
    setTocado(false);
    setV(await precargar(modelo, paciente, historia, rol === 'MEDICO' ? usuario.nombre : ''));
  }

  async function hacer(accion: 'descargar' | 'whatsapp' | 'imprimir') {
    if (!v) return;
    setOcupado(accion);
    setMensaje(null);
    try {
      const blob = await pdfPlanilla(modelo, v, rol === 'MEDICO' ? usuario.firmaDigital : undefined);
      const nombre = nombrePlanilla(modelo, v);
      if (accion === 'descargar') descargarPlanilla(blob, nombre);
      else if (accion === 'imprimir') imprimirPlanilla(blob);
      else {
        const r = await enviarPlanilla(blob, nombre, paciente.telefono, paciente.nombre, v.fecha || hoyLocal());
        if (r === 'whatsapp') setMensaje({ tipo: 'ok', texto: 'Se descargó el PDF y se abrió WhatsApp: adjuntalo con el clip 📎.' });
        if (r === 'descargado') setMensaje({ tipo: 'ok', texto: 'El paciente no tiene teléfono cargado: se descargó el PDF.' });
      }
      if (puedeGuardar && guardarEvol) {
        await agregarEvolucion(paciente.dni, textoPlanilla(modelo, v), usuario.nombre, usuario.uid);
        setGuardarEvol(false); // una sola vez por planilla
        await alGuardarEvolucion();
        setMensaje((m) => m ?? { tipo: 'ok', texto: 'Listo. Quedó guardada en Evoluciones.' });
      }
      if (modelo === 'riesgo' && guardarEstudio) {
        // Queda en Estudios como Riesgo Quirúrgico informado (con el texto de la planilla)
        await crearEstudio({
          paciente, tipo: 'Riesgo Quirúrgico', titulo: 'Riesgo Quirúrgico', fecha: v.fecha || hoyLocal(), estado: 'INFORMADO',
          informe: textoPlanilla(modelo, v), profesional: v.firmante || usuario.nombre, creadoPorUid: usuario.uid, solicitante: v.solicitado,
        });
        setGuardarEstudio(false);
        await qc.invalidateQueries({ queryKey: ['estudios'] });
        setMensaje((m) => m ?? { tipo: 'ok', texto: 'Listo. Quedó en Estudios como Riesgo Quirúrgico informado.' });
      }
      localStorage.removeItem(claveBorrador);
      setTocado(false);
      setRecuperado(null);
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado('');
    }
  }

  const def = MODELOS[modelo];
  return (
    <div className="card">
      {recuperado && (
        <Aviso tipo="info">
          📝 Se recuperó lo que habías escrito ({new Date(recuperado).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}).{' '}
          <button type="button" className="btn btn-outline btn-chico" onClick={() => void empezarDeNuevo()}>Empezar de nuevo</button>
        </Aviso>
      )}
      {tocado && !recuperado && <p className="texto-suave planilla__borrador">💾 Se guarda solo en esta compu mientras escribís, hasta que la imprimas, descargues o mandes.</p>}
      <p className="texto-suave" style={{ marginTop: 0 }}>Viene completada con lo que ya está en el sistema; corregí o agregá lo que falte y después imprimila, descargala o mandala.</p>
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
      {puedeGuardar && (
        <label className="casilla-linea">
          <input type="checkbox" checked={guardarEvol} onChange={(e) => setGuardarEvol(e.target.checked)} /> Guardarla también en Evoluciones
        </label>
      )}
      {modelo === 'riesgo' && (
        <label className="casilla-linea">
          <input type="checkbox" checked={guardarEstudio} onChange={(e) => setGuardarEstudio(e.target.checked)} /> Guardarlo en Estudios como Riesgo Quirúrgico informado
        </label>
      )}
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <div className="fila-botones">
        <button type="button" className="btn-nav-pill btn-nav-solid" disabled={!v || !!ocupado} onClick={() => void hacer('imprimir')}>{ocupado === 'imprimir' ? 'Preparando…' : '🖨️ Imprimir'}</button>
        <button type="button" className="btn btn-outline" disabled={!v || !!ocupado} onClick={() => void hacer('descargar')}>{ocupado === 'descargar' ? 'Preparando…' : '⬇️ Descargar PDF'}</button>
        <button type="button" className="btn btn-outline" disabled={!v || !!ocupado} onClick={() => void hacer('whatsapp')}>{ocupado === 'whatsapp' ? 'Preparando…' : '💬 Enviar por WhatsApp'}</button>
      </div>
      <p className="texto-suave">Sale lista para firma y sello{rol === 'MEDICO' && usuario.firmaDigital ? ' (con tu firma digital)' : ''}.</p>
    </div>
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
          <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void hacer('imprimir')}>{ocupado === 'imprimir' ? 'Preparando…' : '🖨️ Imprimir'}</button>
          <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void hacer('descargar')}>{ocupado === 'descargar' ? 'Preparando…' : '⬇️ PDF'}</button>
          <button type="button" className="btn btn-outline btn-chico" disabled={!!ocupado} onClick={() => void hacer('whatsapp')}>{ocupado === 'whatsapp' ? 'Preparando…' : '💬 WhatsApp'}</button>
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
          <div key={c.k} className={c.k === 'internacion' || c.k === 'acompanante' || c.k === 'razones' || c.k === 'medico' ? '' : 'planilla__ancho'}>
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
    </div>
  );
}
