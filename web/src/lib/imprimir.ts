import { CLINICA, TIPOS_DOCUMENTO } from '../config/constants';
import type { DocumentoClinico, Estudio, Turno } from '../types';
import { pesos } from './texto';
import { fechaConDia } from './fechas';
import { escaparHTML as e, urlImagenSegura } from './html';
import { avisar } from './dialogos';

function abrirParaImprimir(titulo: string, cuerpo: string): void {
  const win = window.open('', '_blank', 'width=850,height=700');
  if (!win) {
    void avisar('El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio.');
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
      ${firma ? `<img src="${firma}" alt="Firma"/>` : '<div style="height:70px"></div>'}
      <strong>${e(d.medicoNombre)}</strong><br/>
      ${d.medicoMatricula ? `<span>${e(d.medicoMatricula)}</span><br/>` : ''}
      <span style="font-size:0.85rem;color:#475569;">${firma ? 'Firma digital' : 'Firma y sello'}</span>
    </div>
  </div>`);
}

export function imprimirEstudio(est: Estudio, urlArchivo?: string): void {
  const img = urlArchivo && est.archivoTipo?.startsWith('image/') ? urlArchivo : '';
  abrirParaImprimir(`Informe ${est.tipo}`, `<div class="marco">
    ${encabezado}
    <h3>Informe: ${e(est.tipo)}</h3>
    ${est.motivo ? `<p><strong>Motivo:</strong> ${e(est.motivo)}</p>` : ''}
    ${est.diagnostico ? `<p><strong>Diagnóstico:</strong> ${e(est.diagnostico)}</p>` : ''}
    ${est.marcapasos ? `<p><strong>Marcapasos:</strong> ${e(est.marcapasos)}</p>` : ''}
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

/**
 * Cierre de caja de un día: lo cobrado por medio de pago, el detalle de cada cobro,
 * los particulares atendidos que quedaron sin cobrar y lugar para la firma.
 */
export function imprimirCierreCaja(fecha: string, turnos: Turno[], quien: string): void {
  const cobrados = turnos.filter((t) => t.cobrado && t.estado !== 'CANCELADO').sort((a, b) => a.hora.localeCompare(b.hora));
  const total = cobrados.reduce((s, t) => s + (t.montoCobrado ?? 0), 0);
  const medios = new Map<string, { monto: number; cantidad: number }>();
  for (const t of cobrados) {
    const m = medios.get(t.medioPago ?? 'Otro') ?? { monto: 0, cantidad: 0 };
    m.monto += t.montoCobrado ?? 0;
    m.cantidad++;
    medios.set(t.medioPago ?? 'Otro', m);
  }
  const sinCobrar = turnos.filter((t) => t.estado === 'ATENDIDO' && t.modalidadPago === 'Particular' && !t.cobrado);
  const ahora = new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
  abrirParaImprimir(`Cierre de caja ${fecha}`, `${encabezado}
    <h3 style="margin-bottom:0.2rem">Cierre de caja — ${e(fechaConDia(fecha))}</h3>
    <p class="sub">Generado el ${e(ahora)} por ${e(quien)}</p>
    <table style="margin:1rem 0;max-width:420px">
      <thead><tr><th>Medio de pago</th><th>Cobros</th><th style="text-align:right">Monto</th></tr></thead>
      <tbody>
        ${[...medios].sort((a, b) => b[1].monto - a[1].monto).map(([m, v]) => `<tr><td>${e(m)}</td><td>${v.cantidad}</td><td style="text-align:right">${e(pesos(v.monto))}</td></tr>`).join('') || '<tr><td colspan="3">Sin cobros registrados.</td></tr>'}
        <tr><td><strong>TOTAL</strong></td><td><strong>${cobrados.length}</strong></td><td style="text-align:right"><strong>${e(pesos(total))}</strong></td></tr>
      </tbody>
    </table>
    <h4>Detalle de cobros</h4>
    <table>
      <thead><tr><th>Hora</th><th>Paciente</th><th>Estudio</th><th>Profesional</th><th>Medio</th><th style="text-align:right">Monto</th></tr></thead>
      <tbody>${cobrados.map((t) => `<tr><td>${e(t.hora)}</td><td>${e(t.pacienteNombre)}</td><td>${e(t.motivo)}</td><td>${e(t.medicoNombre)}</td><td>${e(t.medioPago ?? '')}</td><td style="text-align:right">${e(pesos(t.montoCobrado ?? 0))}</td></tr>`).join('') || '<tr><td colspan="6">—</td></tr>'}</tbody>
    </table>
    ${sinCobrar.length ? `<h4 style="color:#9a3412">Particulares atendidos sin cobro registrado (${sinCobrar.length})</h4>
    <table><thead><tr><th>Hora</th><th>Paciente</th><th>Estudio</th><th style="text-align:right">Valor de la consulta</th></tr></thead>
    <tbody>${sinCobrar.map((t) => `<tr><td>${e(t.hora)}</td><td>${e(t.pacienteNombre)}</td><td>${e(t.motivo)}</td><td style="text-align:right">${e(pesos(t.arancel || 0))}</td></tr>`).join('')}</tbody></table>` : ''}
    <div style="display:flex;gap:3rem;margin-top:3rem">
      <div style="flex:1;border-top:1px solid #0f172a;padding-top:0.3rem">Efectivo contado en caja: $ ____________</div>
      <div style="flex:1;border-top:1px solid #0f172a;padding-top:0.3rem">Firma y aclaración</div>
    </div>`);
}
