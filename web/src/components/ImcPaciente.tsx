import { useEffect, useState } from 'react';
import { listarMediciones, obtenerPaciente } from '../api/datos';
import { calcularImc, clasificarImc, formatoImc } from '../logic/imc';

/** Estudios en los que se muestra el IMC del paciente como dato extra. */
export const TIPOS_CON_IMC = ['Presurometría', 'EcoDoppler'];

/** Peso, altura e IMC del paciente (última medición), con su clasificación. */
export function ImcPaciente({ dni }: { dni: string }) {
  const [m, setM] = useState<{ peso?: number; altura?: number } | null>(null);
  useEffect(() => {
    let vivo = true;
    setM(null);
    (async () => {
      try {
        const lista = await listarMediciones(dni);
        let peso = lista.find((x) => x.peso)?.peso;
        let altura = lista.find((x) => x.altura)?.altura;
        if (!peso || !altura) {
          const p = await obtenerPaciente(dni);
          peso = peso || Number(p?.peso) || undefined;
          altura = altura || Number(p?.altura) || undefined;
        }
        if (vivo) setM({ peso, altura });
      } catch { /* sin permiso o sin datos: no se muestra */ }
    })();
    return () => { vivo = false; };
  }, [dni]);

  if (!m) return null;
  const v = calcularImc(m.peso, m.altura);
  if (v === null) return <p className="texto-suave ver-estudio__imc">⚖️ Sin peso y altura cargados (se cargan en la Ficha, arriba de todo).</p>;
  const c = clasificarImc(v);
  return (
    <p className="ver-estudio__imc" title={c.detalle}>
      ⚖️ {m.peso} kg · {m.altura} cm · IMC <span className={`imc imc--${c.nivel}`}>{formatoImc(v)} · {c.texto}</span>
    </p>
  );
}
