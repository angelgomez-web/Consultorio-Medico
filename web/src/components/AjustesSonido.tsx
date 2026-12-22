import { useEffect, useState } from 'react';
import { mensajeError } from '../lib/errores';
import {
  guardarSonido, guardarSonidoPropio, guardarTemaSonido, quitarSonidoPropio, sonidoActivo, Sonidos,
  SONIDOS_PERSONALIZABLES, sonidosPropiosGuardados, temaSonido, type SonidoPersonalizable, type TemaSonido,
} from '../lib/sonidos';
import { Aviso } from './ui';
import { bienvenidaActiva, decir, guardarBienvenida, textoBienvenida } from '../lib/bienvenida';
import { useUsuario } from '../auth/AuthContext';

const TEMAS_SONIDO: { id: TemaSonido; nombre: string; detalle: string }[] = [
  { id: 'suave', nombre: '🎵 Suave', detalle: 'Toques suaves y musicales.' },
  { id: 'clinica', nombre: '✨ Clínica', detalle: 'Campanas de cristal suaves con eco de sala. Moderno y sofisticado.' },
];

/** Elegir el tema de sonidos y, si se quiere, cargar archivos propios para cada acción (solo en esta computadora). */
export function AjustesSonido() {
  const [activo, setActivo] = useState(sonidoActivo);
  const [voz, setVoz] = useState(bienvenidaActiva);
  const { usuario, rol } = useUsuario();
  const [tema, setTema] = useState<TemaSonido>(temaSonido);
  const [propios, setPropios] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState('');

  useEffect(() => { void sonidosPropiosGuardados().then(setPropios); }, []);

  const probar = (id: string) => (Sonidos as Record<string, () => void>)[id]?.();

  async function cargar(id: SonidoPersonalizable, archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setCargando(id);
    try {
      await guardarSonidoPropio(id, archivo);
      setPropios(await sonidosPropiosGuardados());
      probar(id);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando('');
    }
  }

  async function quitar(id: SonidoPersonalizable) {
    await quitarSonidoPropio(id);
    setPropios(await sonidosPropiosGuardados());
    probar(id);
  }

  return (
    <div className="card tarjeta-formulario ajustes-sonido">
      <h3>🔊 Sonidos</h3>
      <label className="atender__check">
        <input type="checkbox" checked={activo} onChange={(e) => { guardarSonido(e.target.checked); setActivo(e.target.checked); }} />
        Sonidos activados
      </label>
      <div className="fila-botones" style={{ alignItems: 'center' }}>
        <label className="atender__check">
          <input type="checkbox" checked={voz} onChange={(e) => { guardarBienvenida(e.target.checked); setVoz(e.target.checked); }} />
          🤖 Bienvenida y despedida por voz (al iniciar y al cerrar sesión)
        </label>
        <button type="button" className="btn btn-outline btn-chico" onClick={() => decir(textoBienvenida(usuario?.nombre ?? '', ['Así suena la bienvenida.'], rol))}>▶ Probar</button>
      </div>

      <p className="texto-suave" style={{ marginBottom: '0.4rem' }}>Tema:</p>
      <div className="ajustes-sonido__temas">
        {TEMAS_SONIDO.map((t) => (
          <button key={t.id} type="button" data-sonido aria-pressed={tema === t.id}
            className={`ajustes-sonido__tema${tema === t.id ? ' ajustes-sonido__tema--activo' : ''}`}
            onClick={() => { guardarTemaSonido(t.id); setTema(t.id); Sonidos.exito(); }}>
            <strong>{t.nombre}</strong>
            <span className="texto-suave">{t.detalle}</span>
          </button>
        ))}
      </div>

      <details className="ajustes-sonido__propios">
        <summary>🎚️ Usar mis propios sonidos <span className="texto-suave">(opcional)</span></summary>
        <p className="texto-suave">
          Elegí un archivo corto (.wav o .mp3, menos de 4 segundos) para cada acción. Reemplaza al del tema y
          se guarda <strong>solo en esta computadora</strong>. Los archivos que cargues son responsabilidad tuya.
        </p>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <ul className="ajustes-sonido__lista">
          {SONIDOS_PERSONALIZABLES.map((s) => {
            const tiene = propios.includes(s.id);
            return (
              <li key={s.id}>
                <span>{s.nombre} {tiene ? <span className="insignia insignia--suave">propio</span> : <span className="texto-suave">· del tema</span>}</span>
                <div className="fila-botones">
                  <button type="button" className="btn btn-outline" data-sonido onClick={() => probar(s.id)}>▶ Probar</button>
                  <label className="btn btn-outline">
                    {cargando === s.id ? 'Cargando…' : tiene ? 'Cambiar' : '📁 Elegir archivo'}
                    <input type="file" accept="audio/*" hidden onChange={(e) => { void cargar(s.id, e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  {tiene && <button type="button" className="btn btn-outline texto-peligro" data-sonido onClick={() => void quitar(s.id)}>Quitar</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}
