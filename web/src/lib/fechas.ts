const ZONA = 'America/Argentina/Buenos_Aires';
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Fecha de hoy en Argentina (YYYY-MM-DD), sin importar la zona horaria de la compu. */
export function hoyLocal(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

export function diaSemana(fecha: string): number {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "2026-12-21" → "Lunes 21/12/2026" */
export function fechaConDia(fecha: string): string {
  if (!fecha) return '';
  const [y, m, d] = fecha.split('-');
  return `${DIAS[diaSemana(fecha)]} ${d}/${m}/${y}`;
}

/** "2026-12-21" → "21/12" */
export function fechaCorta(fecha: string): string {
  const [, m, d] = fecha.split('-');
  return `${d}/${m}`;
}

export function primerDiaDelMes(fecha: string): string {
  return fecha.slice(0, 8) + '01';
}

export function ultimoDiaDelMes(fecha: string): string {
  const [y, m] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export function calcularEdad(fechaNac?: string): string {
  if (!fechaNac) return '';
  const hoy = hoyLocal();
  const [y, m, d] = fechaNac.split('-').map(Number);
  const [hy, hm, hd] = hoy.split('-').map(Number);
  let edad = hy - y;
  if (hm < m || (hm === m && hd < d)) edad--;
  return edad >= 0 ? `${edad} años` : '';
}

export function aMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

export function deMinutos(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Igual que en el backend: el último turno termina al cierre de la franja. */
export function generarRangoHoras(inicio: string, fin: string, duracion: number): string[] {
  const paso = Math.max(10, duracion || 30);
  const horas: string[] = [];
  for (let t = aMinutos(inicio); t + paso <= aMinutos(fin); t += paso) horas.push(deMinutos(t));
  return horas;
}
