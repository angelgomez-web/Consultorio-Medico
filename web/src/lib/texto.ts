/** Minúsculas y sin acentos, para buscar sin importar cómo se escribió. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Igual que en el backend (functions/src/logic/dominio.ts): prefijos de cada palabra + DNI. */
export function tokensBusqueda(nombre: string, dni: string): string[] {
  const tokens = new Set<string>();
  for (const palabra of normalizar(nombre).split(' ')) {
    for (let i = 2; i <= Math.min(palabra.length, 15); i++) tokens.add(palabra.slice(0, i));
  }
  if (dni) tokens.add(dni);
  return [...tokens];
}

export function soloDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function pesos(monto: number): string {
  return monto.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
}
