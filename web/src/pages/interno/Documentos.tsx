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

export function Documentos() {
  const { usuario, rol, medicoId, recargar } = useUsuario();
  const puedeEmitir = rol === 'MEDICO';
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const { data: medicos = [] } = useMedicos(true);
  const matricula = medicos.find((m) => m.id === medicoId)?.matricula ?? '';

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [tipo, setTipo] = useState<TipoDocumento>('receta');
  const [texto, setTexto] = useState(plantilla('receta'));
  const [firma, setFirma] = useState(usuario.firmaDigital ?? '');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string; wa?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const dniInicial = params.get('paciente');
  useEffect(() => {
    if (dniInicial) void obtenerPaciente(dniInicial).then((p) => p && setPaciente(p));
  }, [dniInicial]);

  const { data: emitidos, isLoading } = useQuery({ queryKey: ['documentos', 'recientes'], queryFn: () => documentosRecientes(30) });

  async function emitir() {
    setMensaje(null);
    if (!paciente) return setMensaje({ tipo: 'error', texto: 'Elegí el paciente.' });
    if (!texto.trim()) return setMensaje({ tipo: 'error', texto: 'Escribí el contenido del documento.' });
    if (!firma) return setMensaje({ tipo: 'error', texto: 'Firmá el documento (dibujá tu firma o subí una imagen).' });
    setEnviando(true);
    try {
      // La firma queda guardada en tu perfil para la próxima vez
      if (firma !== usuario.firmaDigital) {
        await actualizarMiPerfil(usuario.uid, { firmaDigital: firma });
        await recargar();
      }
      const doc = await emitirDocumento({ paciente, tipo, texto: texto.trim(), medico: { ...usuario, firmaDigital: firma }, matricula });
      // ECG y riesgo quirúrgico también quedan como estudio informado
      if (tipo === 'ecg' || tipo === 'riesgo') {
        await crearEstudio({
          paciente, tipo: tipo === 'ecg' ? 'ECG' : 'Riesgo Quirúrgico', titulo: tipo === 'ecg' ? 'Informe de ECG' : 'Riesgo Quirúrgico',
          fecha: hoyLocal(), estado: 'INFORMADO', informe: texto.trim(), profesional: usuario.nombre, creadoPorUid: usuario.uid,
        });
        await qc.invalidateQueries({ queryKey: ['estudios'] });
      }
      await qc.invalidateQueries({ queryKey: ['documentos'] });
      const wa = linkWhatsApp(paciente.telefono, `Hola ${paciente.nombre.split(' ')[0]}, ${usuario.nombre} te emitió un documento (${TIPOS_DOCUMENTO[tipo].replace(/^\S+\s/, '')}). Podés verlo e imprimirlo desde tu Portal de Paciente de ${CLINICA.nombre}.`);
      setMensaje({ tipo: 'ok', texto: 'Documento emitido y guardado.', wa });
      imprimirDocumento(doc);
      setTexto(plantilla(tipo));
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>💊 Receta electrónica y documentos</h2>
          <p className="texto-suave">Los documentos quedan firmados a nombre del médico que los emite y no se pueden modificar.</p>
        </div>
      </div>

      {puedeEmitir ? (
        <div className="card" style={{ borderTop: '4px solid #16a34a' }}>
          <h3>Emitir documento</h3>
          <Campo etiqueta="Paciente" obligatorio><SelectorPaciente valor={paciente} alElegir={setPaciente} /></Campo>
          <Campo etiqueta="Tipo de documento" obligatorio>
            <select value={tipo} onChange={(e) => { const t = e.target.value as TipoDocumento; setTipo(t); setTexto(plantilla(t)); }}>
              {(Object.keys(TIPOS_DOCUMENTO) as TipoDocumento[]).map((t) => <option key={t} value={t}>{TIPOS_DOCUMENTO[t]}</option>)}
            </select>
          </Campo>
          <Campo etiqueta={tipo === 'receta' ? 'Prescripción (Rp/)' : 'Contenido'} obligatorio ayuda="Se cargó una plantilla: editala antes de emitir.">
            <textarea rows={7} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </Campo>
          <Campo etiqueta="Firma digital" ayuda={matricula ? `Se imprime con tu matrícula: ${matricula}` : 'Tu matrícula no está cargada: pedile a la administración que la agregue en Equipo.'}>
            <FirmaCanvas valor={firma} alCambiar={setFirma} />
          </Campo>
          {mensaje && (
            <Aviso tipo={mensaje.tipo}>
              {mensaje.texto}{' '}
              {mensaje.wa && <a href={mensaje.wa} target="_blank" rel="noopener noreferrer" className="boton-wa">📲 Avisar por WhatsApp</a>}
            </Aviso>
          )}
          <button type="button" className="btn btn-primary" onClick={() => void emitir()} disabled={enviando}>{enviando ? 'Emitiendo...' : 'Emitir, guardar e imprimir'}</button>
        </div>
      ) : (
        <Aviso tipo="info">Solo los médicos pueden emitir recetas y documentos. Desde acá podés consultar e imprimir los emitidos.</Aviso>
      )}

      <div className="card">
        <h3>Últimos documentos emitidos</h3>
        {isLoading ? <Cargando /> : !emitidos?.length ? <Vacio>Todavía no hay documentos emitidos.</Vacio> : emitidos.map((d) => (
          <div key={d.id} className="tarjeta-item" style={{ borderLeftColor: '#16a34a' }}>
            <div>
              <strong>{TIPOS_DOCUMENTO[d.tipo]}</strong> — {d.pacienteNombre} (DNI {d.pacienteDni})
              <div className="texto-suave">{fechaConDia(d.fecha)} · {d.medicoNombre}</div>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => imprimirDocumento(d)}>🖨️ Imprimir</button>
          </div>
        ))}
      </div>
    </div>
  );
}
