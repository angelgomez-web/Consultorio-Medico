import { useEffect, useState } from 'react';
import { agregarEvolucion, estudiosDePaciente, listarMediciones } from '../api/datos';
import { useUsuario } from '../auth/AuthContext';
import { mensajeError } from '../lib/errores';
import { calcularEdad, fechaConDia, hoyLocal } from '../lib/fechas';
import {
  CAMPOS_PAMI_HISTORIA, descargarPlanilla, enviarPlanilla, imprimirPlanilla, MODELOS, modeloPorObraSocial, nombrePlanilla, pdfPlanilla, textoPlanilla, type ModeloPlanilla,
} from '../lib/planillaHC';
import type { HistoriaClinica, Paciente } from '../types';
import { Aviso, Campo, Modal } from './ui';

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
  return {
    ...comunes, nacimiento: p.fechaNacimiento ?? '',
    direccion: [p.direccion, p.barrio, p.ciudad].filter(Boolean).join(', '),
    obraSocial: [p.obraSocial, p.nroAfiliado && `N° ${p.nroAfiliado}`].filter(Boolean).join(' · '),
    cabecera: p.medicoCabecera ?? '', telefono: p.telefono ?? '',
    antecedentes: [h?.antecedentes?.trim(), h?.medicacionActual?.trim() && `Medicación: ${h.medicacionActual.trim()}`].filter(Boolean).join('. '),
    ta: '', r1r2: '', apResp: 'S/P', ritmo: '', p: '', pr: '', aqrs: '', qrs: '', st: '', conclusion: '',
  };
}

/** Botón y ventana para completar la planilla (PAMI o interconsulta), y descargarla, mandarla o imprimirla. */
export function BotonPlanillaHC({ paciente, historia, alGuardarEvolucion }: { paciente: Paciente; historia?: HistoriaClinica; alGuardarEvolucion: () => void | Promise<void> }) {
  const { usuario, rol } = useUsuario();
  const esPami = modeloPorObraSocial(paciente.obraSocial) === 'pami';
  const [abierto, setAbierto] = useState(false);
  const [modelo, setModelo] = useState<ModeloPlanilla>(modeloPorObraSocial(paciente.obraSocial));
  const [v, setV] = useState<Record<string, string> | null>(null);
  const [ocupado, setOcupado] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardarEvol, setGuardarEvol] = useState(true);
  const puedeGuardar = rol === 'MEDICO' || rol === 'ADMIN';

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    setV(null);
    void precargar(modelo, paciente, historia, rol === 'MEDICO' ? usuario.nombre : '').then((d) => {
      // En PAMI, lo que ya está escrito en la historia manda sobre lo sugerido
      const escrito = modelo === 'pami' ? Object.fromEntries(Object.entries(historia?.pami ?? {}).filter(([, x]) => x.trim())) : {};
      if (vivo) setV({ ...d, ...escrito });
    });
    return () => { vivo = false; };
  }, [abierto, modelo, paciente, historia, rol, usuario.nombre]);

  async function hacer(accion: 'descargar' | 'whatsapp' | 'imprimir') {
    if (!v) return;
    setOcupado(accion);
    setMensaje(null);
    try {
      const firma = rol === 'MEDICO' ? usuario.firmaDigital : undefined;
      const blob = await pdfPlanilla(modelo, v, firma);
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
        setMensaje((m) => m ?? { tipo: 'ok', texto: 'Listo. Quedó guardada en las evoluciones de la historia clínica.' });
      }
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado('');
    }
  }

  const def = MODELOS[modelo];
  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => { setModelo('interconsulta'); setGuardarEvol(true); setMensaje(null); setAbierto(true); }}>
        🖨️ {esPami ? 'Historia común (Interconsulta y ECG)' : 'Interconsulta y ECG'}
      </button>
      <Modal titulo={`${def.titulo} · ${paciente.nombre}`} abierto={abierto} alCerrar={() => setAbierto(false)} ancho={720}>
        <div className="pestanas planilla__modelos" role="tablist">
          {(['pami', 'interconsulta'] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={modelo === m} className={modelo === m ? 'activa' : ''} onClick={() => setModelo(m)}>
              {m === 'pami' ? '🏛️ Historia clínica PAMI' : '🫀 Interconsulta y ECG'}
            </button>
          ))}
        </div>
        <p className="texto-suave">
          {esPami === (modelo === 'pami') ? 'Es el modelo que corresponde por su obra social. ' : `Ojo: su obra social es ${paciente.obraSocial || 'sin cargar'}. `}
          Viene completada con lo que ya está en el sistema; corregí o agregá lo que falte.
        </p>
        {!v ? <p>Cargando datos del paciente…</p> : (
          <div className="planilla__campos">
            {def.campos.map((c) => (
              <div key={c.k} className={c.medio ? '' : 'planilla__ancho'}>
                <Campo etiqueta={c.etiqueta}>
                  {c.opciones ? (
                    <select value={v[c.k] ?? ''} onChange={(e) => setV({ ...v, [c.k]: e.target.value })}>{c.opciones.map((o) => <option key={o}>{o}</option>)}</select>
                  ) : c.k === 'fecha' || c.k === 'nacimiento' ? (
                    <input type="date" value={v[c.k] ?? ''} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
                  ) : (c.lineas ?? 1) > 1 ? (
                    <textarea rows={c.lineas} maxLength={2000} value={v[c.k] ?? ''} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
                  ) : (
                    <input maxLength={300} value={v[c.k] ?? ''} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />
                  )}
                </Campo>
              </div>
            ))}
          </div>
        )}
        {puedeGuardar && (
          <label className="casilla-linea">
            <input type="checkbox" checked={guardarEvol} onChange={(e) => setGuardarEvol(e.target.checked)} /> Guardarla también como evolución en la historia clínica
          </label>
        )}
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        <div className="fila-botones">
          <button type="button" className="btn-nav-pill btn-nav-solid" disabled={!v || !!ocupado} onClick={() => void hacer('imprimir')}>{ocupado === 'imprimir' ? 'Preparando…' : '🖨️ Imprimir'}</button>
          <button type="button" className="btn btn-outline" disabled={!v || !!ocupado} onClick={() => void hacer('descargar')}>{ocupado === 'descargar' ? 'Preparando…' : '⬇️ Descargar PDF'}</button>
          <button type="button" className="btn btn-outline" disabled={!v || !!ocupado} onClick={() => void hacer('whatsapp')}>{ocupado === 'whatsapp' ? 'Preparando…' : '💬 Enviar por WhatsApp'}</button>
          <button type="button" className="btn btn-outline" onClick={() => setAbierto(false)}>Cerrar</button>
        </div>
        <p className="texto-suave">Fecha de la planilla: {v?.fecha ? fechaConDia(v.fecha) : '—'}. Sale lista para firma y sello{rol === 'MEDICO' && usuario.firmaDigital ? ' (con tu firma digital)' : ''}.</p>
      </Modal>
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
