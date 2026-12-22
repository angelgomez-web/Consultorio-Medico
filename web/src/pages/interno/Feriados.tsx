import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { agregarFeriado, quitarFeriado } from '../../api/datos';
import { claves, useFeriados } from '../../api/hooks';
import { useUsuario } from '../../auth/AuthContext';
import { Aviso, Cargando, Vacio } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { fechaConDia, hoyLocal } from '../../lib/fechas';
import { confirmar } from '../../lib/dialogos';

export function Feriados() {
  const { rol } = useUsuario();
  const puedeEditar = rol === 'ADMIN' || rol === 'RECEPCIONISTA';
  const { data: feriados, isLoading } = useFeriados();
  const qc = useQueryClient();
  const [fecha, setFecha] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [verPasados, setVerPasados] = useState(false);
  const hoy = hoyLocal();

  async function refrescar() {
    await qc.invalidateQueries({ queryKey: claves.feriados });
    await qc.invalidateQueries({ queryKey: ['horarios'] });
  }

  async function agregar(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await agregarFeriado(fecha, motivo.trim());
      setFecha('');
      setMotivo('');
      await refrescar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  const lista = (feriados ?? []).filter((f) => verPasados || f.fecha >= hoy);
  return (
    <div className="pagina">
      <div className="pagina__cabecera">
        <div>
          <h2>🚫 Feriados</h2>
          <p className="texto-suave">En estas fechas la clínica no ofrece turnos para ningún profesional.</p>
        </div>
      </div>
      <div className="card">
        {puedeEditar && (
          <form className="fila-botones" onSubmit={agregar}>
            <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} required aria-label="Fecha" />
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (ej: Día de la Independencia)" required maxLength={80} className="flex-1" aria-label="Motivo" />
            <button type="submit" className="btn-nav-pill btn-nav-solid">+ Agregar</button>
          </form>
        )}
        <Aviso tipo="error">{error}</Aviso>
        <label className="texto-suave"><input type="checkbox" checked={verPasados} onChange={(e) => setVerPasados(e.target.checked)} /> Mostrar feriados pasados</label>
        {isLoading ? <Cargando /> : lista.length === 0 ? <Vacio>No hay feriados cargados.</Vacio> : (
          <ul className="lista-simple">
            {lista.map((f) => (
              <li key={f.id}>
                <span><strong>{fechaConDia(f.fecha)}</strong> — {f.motivo}</span>
                {puedeEditar && f.fecha >= hoy && (
                  <button type="button" className="link-boton texto-peligro" onClick={async () => {
                    if (!await confirmar(`¿Quitar el feriado del ${fechaConDia(f.fecha)}?`)) return;
                    try { await quitarFeriado(f.fecha); await refrescar(); } catch (err) { setError(mensajeError(err)); }
                  }}>Quitar</button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="texto-suave">Si cargás un feriado en una fecha que ya tiene turnos, esos turnos no se cancelan solos: revisalos en el turnero.</p>
      </div>
    </div>
  );
}
