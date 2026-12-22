import { useEffect, useRef, type PointerEvent } from 'react';
import { leerComoDataURL } from '../lib/imagen';
import { avisar } from '../lib/dialogos';

/** Firma dibujada con el mouse, el dedo o un lápiz; también se puede subir una imagen. */
export function FirmaCanvas({ valor, alCambiar }: { valor: string; alCambiar: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (valor) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height);
      img.src = valor;
    }
    // Solo al montar o cuando cambia desde afuera (subir imagen / limpiar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor === '' ? 'vacio' : valor.length]);

  function pos(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * e.currentTarget.width, y: ((e.clientY - r.top) / r.height) * e.currentTarget.height };
  }

  return (
    <div className="firma">
      <canvas
        ref={ref}
        width={380}
        height={120}
        className="firma__lienzo"
        aria-label="Área para firmar"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dibujando.current = true;
          const ctx = e.currentTarget.getContext('2d')!;
          const p = pos(e);
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#0f172a';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!dibujando.current) return;
          const ctx = e.currentTarget.getContext('2d')!;
          const p = pos(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={(e) => {
          if (!dibujando.current) return;
          dibujando.current = false;
          alCambiar(e.currentTarget.toDataURL('image/png'));
        }}
      />
      <div className="fila-botones">
        <button type="button" className="btn btn-outline" onClick={() => alCambiar('')}>Limpiar firma</button>
        <label className="btn btn-outline">
          Subir imagen de la firma
          <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 200_000) return void avisar('La imagen de la firma debe pesar menos de 200 KB.');
            alCambiar(await leerComoDataURL(f));
          }} />
        </label>
      </div>
    </div>
  );
}
