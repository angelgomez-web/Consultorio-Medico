import { useState } from 'react';
import { descargarArchivoEstudio, tieneArchivo } from '../lib/archivoEstudio';
import { mensajeError } from '../lib/errores';
import { imprimirEstudio } from '../lib/imprimir';
import { avisarEstudio, descargarPdfEstudio } from '../lib/pdfEstudio';
import { Sonidos } from '../lib/sonidos';
import type { Estudio } from '../types';
import { avisar as mostrarAviso } from '../lib/dialogos';

/**
 * Imprimir, descargar en PDF y (para el equipo) avisar al paciente con el PDF por WhatsApp.
 */
export function AccionesEstudio({ estudio, conAviso = false }: { estudio: Estudio; conAviso?: boolean }) {
  const [ocupado, setOcupado] = useState<'' | 'imprimir' | 'pdf' | 'avisar'>('');
  const [aviso, setAviso] = useState('');

  async function hacer(que: 'imprimir' | 'pdf' | 'avisar', accion: () => Promise<void>) {
    setOcupado(que);
    setAviso('');
    try {
      await accion();
    } catch (e) {
      void mostrarAviso(mensajeError(e));
    } finally {
      setOcupado('');
    }
  }

  const imprimir = () => hacer('imprimir', async () => {
    if (tieneArchivo(estudio) && estudio.archivoTipo === 'application/pdf') {
      // El PDF se abre en otra pestaña y se imprime desde ahí
      window.open(URL.createObjectURL(await descargarArchivoEstudio(estudio)), '_blank', 'noopener');
    } else if (tieneArchivo(estudio)) {
      imprimirEstudio(estudio, URL.createObjectURL(await descargarArchivoEstudio(estudio)));
    } else {
      imprimirEstudio(estudio);
    }
  });

  const avisar = () => hacer('avisar', async () => {
    Sonidos.avisar();
    const r = await avisarEstudio(estudio);
    if (r === 'whatsapp') setAviso('Se descargó el PDF y se abrió WhatsApp con el mensaje: adjuntá el PDF (📎) y enviá.');
    if (r === 'descargado') setAviso('Se descargó el PDF. El paciente no tiene teléfono cargado para abrir WhatsApp.');
  });

  return (
    <div className="acciones-estudio">
      <div className="fila-botones">
        <button type="button" className="btn btn-outline" disabled={!!ocupado} onClick={() => void imprimir()}>
          {ocupado === 'imprimir' ? 'Abriendo...' : '🖨️ Imprimir'}
        </button>
        <button type="button" className="btn-nav-pill btn-nav-solid" disabled={!!ocupado} onClick={() => void hacer('pdf', () => descargarPdfEstudio(estudio))}>
          {ocupado === 'pdf' ? 'Generando...' : '⬇️ Descargar PDF'}
        </button>
        {conAviso && (
          <button type="button" className="boton-wa" data-sonido disabled={!!ocupado} onClick={() => void avisar()}>
            {ocupado === 'avisar' ? 'Preparando...' : '📲 Avisar'}
          </button>
        )}
      </div>
      {aviso && <p className="texto-suave acciones-estudio__aviso">{aviso}</p>}
    </div>
  );
}
