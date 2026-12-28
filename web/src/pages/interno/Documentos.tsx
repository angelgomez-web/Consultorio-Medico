import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { actualizarMiPerfil, crearEstudio, documentosRecientes, emitirDocumento, obtenerPaciente } from '../../api/datos';
import { useMedicos } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { FirmaCanvas } from '../../components/FirmaCanvas';
import { SelectorPaciente } from '../../components/SelectorPaciente';
import { Aviso, Cargando, Campo, Vacio } from '../../components/ui';
import { CLINICA, TIPOS_DOCUMENTO, type TipoDocumento } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { imprimirDocumento } from '../../lib/imprimir';
import { linkWhatsApp } from '../../lib/whatsapp';
import type { Paciente } from '../../types';

function plantilla(tipo: TipoDocumento): string {
  switch (tipo) {
    case 'receta': return '1) ';
    case 'certificado': return `Certifico que el/la paciente fue evaluado/a el día ${fechaConDia(hoyLocal())}, indicándose reposo por ____ horas / apto físico para actividad habitual.`;
    case 'riesgo': return 'EVALUACIÓN DE RIESGO QUIRÚRGICO:\nPaciente sin antecedentes de eventos cardiovasculares agudos recientes.\nExamen físico cardiovascular: R1 y R2 normofonéticos, silencios libres, sin signos de insuficiencia cardíaca.\nECG: ritmo sinusal regular.\nConclusión: RIESGO QUIRÚRGICO BAJO (ASA I / Goldman I). Apto para procedimiento programado.';
    case 'ecg': return 'INFORME DE ELECTROCARDIOGRAMA (ECG):\nRitmo: sinusal regular.\nFrecuencia cardíaca: ___ lpm.\nEje QRS: normal.\nIntervalos: PR normal / QRS angosto / QT corregido conservado.\nST-T: sin alteraciones agudas de la repolarización.\nConclusión: electrocardiograma dentro de límites normales.';
  }
}

/**
 * Emitir receta o documento. El médico firma con su firma digital; recepción y administración
 * eligen el médico a nombre de quien sale y queda el lugar para que firme y selle a mano.
 */
export function EmitirDocumento({ pacienteFijo }: { pacienteFijo?: Paciente }) {
  const { usuario, rol, medicoId, recargar } = useUsuario();
  const esMedico = rol === 'MEDICO';
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const { data: medicos = [] } = useMedicos(true);
  const activos = medicos.filter((m) => m.activo !== false);

  const [paciente, setPaciente] = useState<Paciente | null>(pacienteFijo ?? null);
  const [medicoElegido, setMedicoElegido] = useState('');
  const [tipo, setTipo] = useState<TipoDocumento>('receta');
  const [texto, setTexto] = useState(plantilla('receta'));
  const [firma, setFirma] = useState(usuario.firmaDigital ?? '');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string; wa?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Recepción / administración: por defecto el médico de cabecera del paciente en la clínica, o el primero
  useEffect(() => {
    if (esMedico || medicoElegido || !activos.length) return;
    const delPaciente = activos.find((m) => paciente?.medicosIds?.includes(m.id));
    setMedicoElegido((delPaciente ?? activos[0]).id);
  }, [esMedico, medicoElegido, activos, paciente]);

  const dniInicial = pacienteFijo ? null : params.get('paciente');
  useEffect(() => {
    if (dniInicial) void obtenerPaciente(dniInicial).then((p) => p && setPaciente(p));
  }, [dniInicial]);

  const medicoFirma = esMedico ? medicos.find((m) => m.id === medicoId) : medicos.find((m) => m.id === medicoElegido);
  const matricula = medicoFirma?.matricula ?? '';

  async function emitir() {
    setMensaje(null);
    if (!paciente) return setMensaje({ tipo: 'error', texto: 'Elegí el paciente.' });
    if (!texto.trim()) return setMensaje({ tipo: 'error', texto: 'Escribí el contenido del documento.' });
    if (esMedico && !firma) return setMensaje({ tipo: 'error', texto: 'Firmá el documento (dibujá tu firma o subí una imagen).' });
    if (!esMedico && !medicoFirma) return setMensaje({ tipo: 'error', texto: 'Elegí el médico a nombre de quien sale.' });
    setEnviando(true);
    try {
      if (esMedico && firma !== usuario.firmaDigital) {
        // La firma queda guardada en tu perfil para la próxima vez
        await actualizarMiPerfil(usuario.uid, { firmaDigital: firma });
        await recargar();
      }
      const doc = await emitirDocumento({
        paciente, tipo, texto: texto.trim(), medico: { ...usuario, firmaDigital: esMedico ? firma : '' }, matricula,
        aNombreDe: esMedico ? undefined : { id: medicoFirma!.id, nombre: medicoFirma!.nombre },
      });
      // ECG y riesgo quirúrgico también quedan como estudio informado
      if (tipo === 'ecg' || tipo === 'riesgo') {
        await crearEstudio({
          paciente, tipo: tipo === 'ecg' ? 'ECG' : 'Riesgo Quirúrgico', titulo: tipo === 'ecg' ? 'Informe de ECG' : 'Riesgo Quirúrgico',
          fecha: hoyLocal(), estado: 'INFORMADO', informe: texto.trim(), profesional: doc.medicoNombre, creadoPorUid: usuario.uid,
        });
        await qc.invalidateQueries({ queryKey: ['estudios'] });
      }
      await qc.invalidateQueries({ queryKey: ['documentos'] });
      const wa = linkWhatsApp(paciente.telefono, `Hola ${paciente.nombre.split(' ')[0]}, ${doc.medicoNombre} te emitió un documento (${TIPOS_DOCUMENTO[tipo].replace(/^\S+\s/, '')}). Podés verlo e imprimirlo desde tu Portal de Paciente de ${CLINICA.nombre}.`);
      setMensaje({ tipo: 'ok', texto: esMedico ? 'Documento emitido y guardado.' : `Documento emitido a nombre de ${doc.medicoNombre}. Se imprime con lugar para su firma y sello.`, wa });
      imprimirDocumento(doc);
      setTexto(plantilla(tipo));
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="card" style={{ borderTop: '4px solid #16a34a' }}>
      <h3>Emitir receta o documento</h3>
      {!pacienteFijo && <Campo etiqueta="Paciente" obligatorio><SelectorPaciente valor={paciente} alElegir={setPaciente} /></Campo>}
      <div className="grilla-2">
        <Campo etiqueta="Tipo de documento" obligatorio>
          <select value={tipo} onChange={(e) => { const t = e.target.value as TipoDocumento; setTipo(t); setTexto(plantilla(t)); }}>
            {(Object.keys(TIPOS_DOCUMENTO) as TipoDocumento[]).map((t) => <option key={t} value={t}>{TIPOS_DOCUMENTO[t]}</option>)}
          </select>
        </Campo>
        {!esMedico && (
          <Campo etiqueta="A nombre del médico" obligatorio ayuda={medicoFirma ? (matricula ? `Sale con su matrícula: ${matricula}` : 'Ese médico no tiene la matrícula cargada en Equipo.') : undefined}>
            <select value={medicoElegido} onChange={(e) => setMedicoElegido(e.target.value)}>
              {activos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </Campo>
        )}
      </div>
      <Campo etiqueta={tipo === 'receta' ? 'Prescripción (Rp/)' : 'Contenido'} obligatorio ayuda="Se cargó una plantilla: editala antes de emitir.">
        <textarea rows={7} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
      {esMedico ? (
        <Campo etiqueta="Firma digital" ayuda={matricula ? `Se imprime con tu matrícula: ${matricula}` : 'Tu matrícula no está cargada: pedile a la administración que la agregue en Equipo.'}>
          <FirmaCanvas valor={firma} alCambiar={setFirma} />
        </Campo>
      ) : (
        <p className="texto-suave">Sale impresa sin firma digital, con el lugar para que el médico firme y selle. Queda registrado que la emitiste vos.</p>
      )}
      {mensaje && (
        <Aviso tipo={mensaje.tipo}>
          {mensaje.texto}{' '}
          {mensaje.wa && <a href={mensaje.wa} target="_blank" rel="noopener noreferrer" className="boton-wa">📲 Avisar por WhatsApp</a>}
        </Aviso>
      )}
      <button type="button" className="btn btn-primary" onClick={() => void emitir()} disabled={enviando}>{enviando ? 'Emitiendo...' : 'Emitir, guardar e imprimir'}</button>
    </div>
  );
}

export function Documentos() {
  const { data: emitidos, isLoading } = useQuery({ queryKey: ['documentos', 'recientes'], queryFn: () => documentosRecientes(30) });
  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>💊 Receta electrónica y documentos</h2>
          <p className="texto-suave">Los documentos quedan a nombre del médico y no se pueden modificar.</p>
        </div>
      </div>

      <EmitirDocumento />

      <div className="card">
        <h3>Últimos documentos emitidos</h3>
        {isLoading ? <Cargando /> : !emitidos?.length ? <Vacio>Todavía no hay documentos emitidos.</Vacio> : emitidos.map((d) => (
          <div key={d.id} className="tarjeta-item" style={{ borderLeftColor: '#16a34a' }}>
            <div>
              <strong>{TIPOS_DOCUMENTO[d.tipo]}</strong> — {d.pacienteNombre} (DNI {d.pacienteDni})
              <div className="texto-suave">{fechaConDia(d.fecha)} · {d.medicoNombre}{d.emitidoPorNombre ? ` · cargó ${d.emitidoPorNombre}` : ''}</div>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => imprimirDocumento(d)}>🖨️ Imprimir</button>
          </div>
        ))}
      </div>
    </div>
  );
}
