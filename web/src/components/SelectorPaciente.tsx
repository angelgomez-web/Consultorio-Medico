import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { buscarPacientes } from '../api/datos';
import type { Paciente } from '../types';

/** Campo para elegir un paciente buscándolo por nombre o DNI. */
export function SelectorPaciente({ valor, alElegir }: { valor: Paciente | null; alElegir: (p: Paciente | null) => void }) {
  const [texto, setTexto] = useState('');
  const [consulta, setConsulta] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setConsulta(texto.trim()), 300);
    return () => clearTimeout(id);
  }, [texto]);
  const { data = [], isFetching } = useQuery({
    queryKey: ['pacientes', 'buscar', consulta],
    queryFn: () => buscarPacientes(consulta),
    enabled: consulta.length >= 2 && !valor,
  });

  if (valor) {
    return (
      <div className="selector-paciente selector-paciente--elegido">
        <span><strong>{valor.nombre}</strong> · DNI {valor.dni}</span>
        <button type="button" className="link-boton" onClick={() => { alElegir(null); setTexto(''); }}>Cambiar</button>
      </div>
    );
  }
  return (
    <div className="selector-paciente">
      <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscá por nombre o DNI..." aria-label="Buscar paciente" />
      {consulta.length >= 2 && (
        <ul className="selector-paciente__resultados" role="listbox">
          {isFetching && <li className="texto-suave">Buscando...</li>}
          {!isFetching && data.length === 0 && <li className="texto-suave">Sin resultados. Dalo de alta en Pacientes.</li>}
          {data.map((p) => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected={false} onClick={() => alElegir(p)}>{p.nombre} · DNI {p.dni}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
