/**
 * Escapa texto para insertarlo en HTML. React ya escapa todo lo que muestra;
 * esto se usa solo en las ventanas de impresión, que se arman con HTML a mano.
 */
export function escaparHTML(texto: unknown): string {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Solo permite imágenes en base64 o URLs https (evita "javascript:" y similares). */
export function urlImagenSegura(url?: string): string {
  if (!url) return '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(url)) return url;
  if (/^https:\/\//i.test(url)) return url;
  return '';
}
