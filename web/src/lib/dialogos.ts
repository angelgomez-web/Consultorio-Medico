/**
 * Ventanas de aviso y confirmación con el diseño del sistema, en lugar de
 * alert / confirm / prompt del navegador. Devuelven una promesa:
 *   if (!await confirmar('¿Borrar…?')) return;
 *   await avisar('Listo');
 *   const motivo = await preguntar('¿Por qué?');   // null si cancela
 */
import { Sonidos } from './sonidos';

type Opciones = {
  titulo?: string;
  aceptar?: string;
  cancelar?: string;
  /** Botón rojo. Por defecto se deduce del texto (borrar, cancelar, quitar, desactivar). */
  peligro?: boolean;
};

const PELIGRO = /\b(borrar|cancelar el|quitar|desactivar|eliminar)\b/i;

function abrir(mensaje: string, tipo: 'aviso' | 'confirmar' | 'preguntar', op: Opciones = {}): Promise<string | null> {
  return new Promise((resolver) => {
    const d = document.createElement('dialog');
    d.style.maxWidth = '460px';
    const peligro = op.peligro ?? (tipo === 'confirmar' && PELIGRO.test(mensaje));
    d.className = peligro ? 'modal dialogo dialogo--peligro' : 'modal dialogo';
    const titulo = op.titulo ?? (tipo === 'aviso' ? 'Aviso' : tipo === 'preguntar' ? 'Completá el dato' : peligro ? '¿Estás seguro?' : 'Confirmar');

    const cont = document.createElement('div');
    cont.className = 'modal__contenido';
    const cab = document.createElement('div');
    cab.className = 'modal__cabecera';
    const h = document.createElement('h3');
    h.textContent = titulo;
    cab.append(h);
    const p = document.createElement('p');
    p.className = 'dialogo__texto';
    p.textContent = mensaje;
    cont.append(cab, p);

    let campo: HTMLTextAreaElement | null = null;
    if (tipo === 'preguntar') {
      campo = document.createElement('textarea');
      campo.rows = 3;
      campo.maxLength = 300;
      campo.className = 'dialogo__campo';
      cont.append(campo);
    }

    const fila = document.createElement('div');
    fila.className = 'fila-botones fila-botones--fin';
    let resultado: string | null = null;
    if (tipo !== 'aviso') {
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'btn btn-outline';
      no.textContent = op.cancelar ?? 'Volver';
      no.onclick = () => { resultado = null; d.close(); };
      fila.append(no);
    }
    const si = document.createElement('button');
    si.type = 'button';
    si.className = peligro ? 'btn btn-peligro' : 'btn btn-primary';
    si.textContent = op.aceptar ?? (tipo === 'aviso' ? 'Entendido' : peligro ? 'Sí, continuar' : 'Aceptar');
    si.onclick = () => { resultado = campo ? campo.value : 'ok'; d.close(); };
    fila.append(si);
    cont.append(fila);
    d.append(cont);

    d.addEventListener('close', () => { d.remove(); resolver(resultado); });
    document.body.append(d);
    d.showModal();
    (campo ?? si).focus();
    if (peligro) Sonidos.error();
  });
}

export async function confirmar(mensaje: string, op?: Opciones): Promise<boolean> {
  return (await abrir(mensaje, 'confirmar', op)) !== null;
}

export async function avisar(mensaje: string, op?: Opciones): Promise<void> {
  await abrir(mensaje, 'aviso', op);
}

/** Elegir una opción con botones grandes. Devuelve la elegida o null si cancela. */
export function elegir(mensaje: string, opciones: string[], op: Opciones = {}): Promise<string | null> {
  return new Promise((resolver) => {
    const d = document.createElement('dialog');
    d.className = 'modal dialogo';
    d.style.maxWidth = '460px';
    const cont = document.createElement('div');
    cont.className = 'modal__contenido';
    const cab = document.createElement('div');
    cab.className = 'modal__cabecera';
    const h = document.createElement('h3');
    h.textContent = op.titulo ?? 'Elegí una opción';
    cab.append(h);
    const p = document.createElement('p');
    p.className = 'dialogo__texto';
    p.textContent = mensaje;
    const grilla = document.createElement('div');
    grilla.className = 'dialogo__opciones';
    let resultado: string | null = null;
    for (const o of opciones) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-outline';
      b.textContent = o;
      b.onclick = () => { resultado = o; d.close(); };
      grilla.append(b);
    }
    const fila = document.createElement('div');
    fila.className = 'fila-botones fila-botones--fin';
    const no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn btn-outline';
    no.textContent = op.cancelar ?? 'Volver';
    no.onclick = () => d.close();
    fila.append(no);
    cont.append(cab, p, grilla, fila);
    d.append(cont);
    d.addEventListener('close', () => { d.remove(); resolver(resultado); });
    document.body.append(d);
    d.showModal();
    (grilla.firstElementChild as HTMLElement | null)?.focus();
  });
}

/** Pide un texto. Devuelve null si cancela. */
export function preguntar(mensaje: string, op?: Opciones): Promise<string | null> {
  return abrir(mensaje, 'preguntar', op);
}
