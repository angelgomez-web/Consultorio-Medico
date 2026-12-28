import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useUsuario } from '../auth/AuthContext';
import { GALERIA_DRA } from '../config/constants';
import { confirmar } from '../lib/dialogos';
import { mensajeError } from '../lib/errores';
import {
  actualizarFoto, ENCUADRES, importarFotosDeFabrica, leerGaleria, marcarPropias, MAX_FOTOS, moverFoto, quitarFoto, srcFoto, subirFoto, type FotoGaleria,
} from '../lib/galeria';
import { Aviso, Campo } from './ui';

/** Intranet → Fotos de la página (solo administración): subir, quitar, ordenar y poner el texto de cada foto. */
export function PaginaGaleria() {
  const { usuario, rol } = useUsuario();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['galeria'], queryFn: leerGaleria, enabled: rol === 'ADMIN' });
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [trabajando, setTrabajando] = useState('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [pie, setPie] = useState('');

  if (rol !== 'ADMIN' || !usuario) return null;
  const propias = data?.propias ?? false;
  const fotos = data?.fotos ?? [];
  const refrescar = () => qc.invalidateQueries({ queryKey: ['galeria'] });

  async function hacer(que: string, accion: () => Promise<void>, ok: string) {
    setTrabajando(que);
    setAviso(null);
    try {
      await accion();
      await refrescar();
      setAviso({ tipo: 'ok', texto: ok });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setTrabajando('');
    }
  }

  async function subir() {
    if (!archivos.length || !usuario) return;
    const lugar = MAX_FOTOS - fotos.length;
    if (lugar <= 0) return setAviso({ tipo: 'error', texto: `Entran hasta ${MAX_FOTOS} fotos. Quitá alguna para subir otra.` });
    if (!propias && !await confirmar('Al subir tu primera foto, las fotos que hay ahora en la página dejan de mostrarse. ¿Seguir?')) return;
    const elegidas = archivos.slice(0, lugar);
    let orden = fotos.length ? Math.max(...fotos.map((f) => f.orden)) + 1 : 0;
    await hacer('subir', async () => {
      for (const f of elegidas) await subirFoto(f, pie, orden++, usuario.uid);
      setArchivos([]);
      setPie('');
    }, elegidas.length === 1 ? 'Foto subida: ya se ve en la página.' : `${elegidas.length} fotos subidas: ya se ven en la página.`);
  }

  return (
    <div className="pagina">
      <div className="card admin-galeria">
        <h2>🖼️ Fotos de la página</h2>
        <p className="texto-suave">Son las fotos de <strong>"Formación continua"</strong> en la página principal. Subí fotos buenas (las del celular sirven): el sistema las achica sin que pierdan nitidez. Hasta {MAX_FOTOS} fotos.</p>
        {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

        <div className="admin-galeria__subir">
          <Campo etiqueta="Elegí una o varias fotos">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={!!trabajando}
              onChange={(e) => setArchivos(Array.from(e.target.files ?? []))} />
          </Campo>
          <Campo etiqueta="Texto debajo de la foto (opcional, después se puede cambiar)">
            <input value={pie} maxLength={200} onChange={(e) => setPie(e.target.value)} placeholder="Ej.: En el Congreso Argentino de Cardiología 2026." />
          </Campo>
          <button type="button" className="btn-nav-pill btn-nav-solid" disabled={!archivos.length || !!trabajando} onClick={() => void subir()}>
            {trabajando === 'subir' ? 'Subiendo…' : `⬆️ Subir ${archivos.length > 1 ? `${archivos.length} fotos` : 'foto'}`}
          </button>
        </div>

        {isLoading ? <p className="texto-suave">Cargando…</p> : !propias ? (
          <div className="admin-galeria__fabrica">
            <h3>Fotos que se ven ahora</h3>
            <p className="texto-suave">Son las que vinieron con la página. Podés pasarlas al sistema para quitarlas una por una, o empezar de cero (la sección se oculta hasta que subas fotos).</p>
            <ul className="admin-galeria__lista">
              {GALERIA_DRA.map((f) => (
                <li key={f.src} className="admin-galeria__foto">
                  <img src={f.src} alt={f.alt} style={f.posicion ? { objectPosition: f.posicion } : undefined} />
                  <p>{f.pie}</p>
                </li>
              ))}
            </ul>
            <div className="fila-botones">
              <button type="button" className="btn btn-outline" disabled={!!trabajando}
                onClick={() => void hacer('importar', () => importarFotosDeFabrica(GALERIA_DRA, usuario.uid), 'Listo: ahora podés quitar, ordenar o cambiar el texto de cada foto.')}>
                {trabajando === 'importar' ? 'Pasando…' : 'Administrar estas fotos'}
              </button>
              <button type="button" className="btn btn-outline btn-borrar" disabled={!!trabajando}
                onClick={async () => { if (await confirmar('¿Quitar todas estas fotos de la página? La sección se oculta hasta que subas nuevas.')) await hacer('cero', () => marcarPropias(usuario.uid), 'Listo: se quitaron. Subí las fotos nuevas cuando quieras.'); }}>
                Quitarlas todas
              </button>
            </div>
          </div>
        ) : fotos.length === 0 ? (
          <p className="vacio">No hay fotos: la sección "Formación continua" no se muestra en la página. Subí una para que aparezca.</p>
        ) : (
          <ul className="admin-galeria__lista">
            {fotos.map((f, i) => (
              <FotoAdmin key={f.id} foto={f} anterior={fotos[i - 1]} siguiente={fotos[i + 1]} ocupado={!!trabajando}
                alHacer={(accion, ok) => void hacer(f.id, accion, ok)}
                alQuitar={async () => { if (await confirmar('¿Quitar esta foto de la página?')) await hacer(f.id, () => quitarFoto(f.id, usuario.uid), 'Foto quitada.'); }} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function FotoAdmin({ foto, anterior, siguiente, ocupado, alHacer, alQuitar }: {
  foto: FotoGaleria; anterior?: FotoGaleria; siguiente?: FotoGaleria; ocupado: boolean;
  alHacer: (accion: () => Promise<void>, ok: string) => void; alQuitar: () => void;
}) {
  const [pie, setPie] = useState(foto.pie);
  return (
    <li className="admin-galeria__foto">
      <img src={srcFoto(foto)} alt={foto.pie || 'Foto de la galería'} style={{ objectPosition: foto.posicion }} />
      <Campo etiqueta="Texto debajo de la foto">
        <input value={pie} maxLength={200} onChange={(e) => setPie(e.target.value)}
          onBlur={() => { if (pie !== foto.pie) alHacer(() => actualizarFoto(foto.id, { pie }), 'Texto guardado.'); }} />
      </Campo>
      <Campo etiqueta="Encuadre (qué parte se ve)">
        <select value={ENCUADRES.some((e) => e.valor === foto.posicion) ? foto.posicion : 'center'} disabled={ocupado}
          onChange={(e) => alHacer(() => actualizarFoto(foto.id, { posicion: e.target.value }), 'Encuadre guardado.')}>
          {ENCUADRES.map((e) => <option key={e.valor} value={e.valor}>{e.texto}</option>)}
        </select>
      </Campo>
      <div className="fila-botones">
        <button type="button" className="btn btn-outline btn-chico" disabled={ocupado || !anterior} onClick={() => anterior && alHacer(() => moverFoto(foto, anterior), 'Orden cambiado.')} aria-label="Mover antes">◀ Antes</button>
        <button type="button" className="btn btn-outline btn-chico" disabled={ocupado || !siguiente} onClick={() => siguiente && alHacer(() => moverFoto(foto, siguiente), 'Orden cambiado.')} aria-label="Mover después">Después ▶</button>
        <button type="button" className="btn btn-outline btn-chico btn-borrar" disabled={ocupado} onClick={alQuitar}>🗑 Quitar</button>
      </div>
    </li>
  );
}
