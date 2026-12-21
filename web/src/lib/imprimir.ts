import { CLINICA, TIPOS_DOCUMENTO } from '../config/constants';
import type { DocumentoClinico, Estudio } from '../types';
import { fechaConDia } from './fechas';
import { escaparHTML as e, urlImagenSegura } from './html';

function abrirParaImprimir(titulo: string, cuerpo: string): void {
  const win = window.open('', '_blank', 'width=850,height=700');
  if (!win) {
    alert('El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio.');
    return;
  }
  win.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${e(titulo)}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 2rem; color: #0f172a; }
      .marco { border: 2px solid #1e296b; border-radius: 10px; padding: 1.5rem; }
      h2 { color: #1e296b; margin: 0; }
      .sub { margin: 0; color: #475569; }
      .texto { margin: 1.25rem 0; min-height: 120px; white-space: pre-wrap; font-size: 1.02rem; line-height: 1.5; }
      .firma { margin-top: 2rem; text-align: right; }
      .firma img { max-height: 85px; display: block; margin-left: auto; }
      table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
      th { background: #1e296b; color: #fff; text-align: left; padding: 0.45rem; }
      td { padding: 0.4rem; border-bottom: 1px solid #cbd5e1; }
    </style></head><body>${cuerpo}</body></html>`);
  win.document.close();
  win.focus();
  // Pequeña espera para que carguen las imágenes (firma, estudio) antes de imprimir
  setTimeout(() => win.print(), 400);
}

const encabezado = `<h2>${e(CLINICA.nombre)} — ${e(CLINICA.nombreCompleto)}</h2>
  <p class="sub">${e(CLINICA.direccion)} | WhatsApp: ${e(CLINICA.whatsappTexto)}</p><hr/>`;

export function imprimirDocumento(d: DocumentoClinico): void {
  const firma = urlImagenSegura(d.firmaDigital);
  abrirParaImprimir(TIPOS_DOCUMENTO[d.tipo], `<div class="marco">
    ${encabezado}
    <h3>${e(TIPOS_DOCUMENTO[d.tipo].replace(/^\S+\s/, ''))}</h3>
    <p><strong>Paciente:</strong> ${e(d.pacienteNombre)} &nbsp;|&nbsp; <strong>DNI:</strong> ${e(d.pacienteDni)}</p>
    <p><strong>Fecha:</strong> ${e(fechaConDia(d.fecha))}</p>
    <div class="texto">${d.tipo === 'receta' ? '<strong>Rp/</strong>\n' : ''}${e(d.texto)}</div>
    <div class="firma">
      ${firma ? `<img src="${firma}" alt="Firma"/>` : ''}
      <strong>${e(d.medicoNombre)}</strong><br/>
      ${d.medicoMatricula ? `<span>${e(d.medicoMatricula)}</span><br/>` : ''}
      <span style="font-size:0.85rem;color:#475569;">Firma digital</span>
    </div>
  </div>`);
}

export function imprimirEstudio(est: Estudio, urlArchivo?: string): void {
  const img = urlArchivo && est.archivoTipo?.startsWith('image/') ? urlArchivo : '';
  abrirParaImprimir(`Informe ${est.tipo}`, `<div class="marco">
    ${encabezado}
    <h3>Informe: ${e(est.tipo)}</h3>
    ${est.motivo ? `<p><strong>Motivo:</strong> ${e(est.motivo)}</p>` : ''}
    ${est.solicitante ? `<p><strong>Solicitado por:</strong> ${e(est.solicitante)}</p>` : ''}
    <p><strong>Paciente:</strong> ${e(est.pacienteNombre)} | <strong>DNI:</strong> ${e(est.pacienteId)}</p>
    <p><strong>Fecha:</strong> ${e(fechaConDia(est.fecha))} | <strong>Profesional:</strong> ${e(est.profesional)}</p>
    ${est.informe || !img ? `<div class="texto">${e(est.informe || 'Informe pendiente.')}</div>` : ''}
    ${img ? `<img src="${e(img)}" style="max-width:100%;margin-top:1rem;" alt="Estudio"/>` : ''}
  </div>`);
}

export function imprimirTabla(titulo: string, encabezados: string[], filas: (string | number)[][]): void {
  abrirParaImprimir(titulo, `${encabezado}
    <h3>${e(titulo)}</h3>
    <table><thead><tr>${encabezados.map((h) => `<th>${e(h)}</th>`).join('')}</tr></thead>
    <tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${e(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
}
