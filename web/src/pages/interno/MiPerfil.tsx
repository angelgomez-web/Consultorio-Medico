import { sendPasswordResetEmail } from 'firebase/auth';
import { useState, type FormEvent } from 'react';
import { actualizarMiPerfil } from '../../api/datos';
import { useUsuario } from '../../auth/AuthContext';
import { FirmaCanvas } from '../../components/FirmaCanvas';
import { AjustesSonido } from '../../components/AjustesSonido';
import { Aviso, Avatar, Campo } from '../../components/ui';
import { NOMBRE_ROL } from '../../config/constants';
import { mensajeError } from '../../lib/errores';
import { auth } from '../../lib/firebase';
import { reducirFoto } from '../../lib/imagen';
import { TEMAS, useTema } from './temas';
import { AjustesTelemedicina } from '../../components/AjustesTelemedicina';

export function MiPerfil() {
  const { usuario, rol, recargar } = useUsuario();
  const [nombre, setNombre] = useState(usuario.nombre);
  const [telefono, setTelefono] = useState(usuario.telefono ?? '');
  const [foto, setFoto] = useState(usuario.fotoPerfil ?? '');
  const [firma, setFirma] = useState(usuario.firmaDigital ?? '');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    try {
      await actualizarMiPerfil(usuario.uid, { nombre: nombre.trim(), telefono, fotoPerfil: foto, ...(rol === 'MEDICO' ? { firmaDigital: firma } : {}) });
      await recargar();
      setMensaje({ tipo: 'ok', texto: 'Perfil actualizado.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    }
  }

  async function cambiarClave() {
    try {
      await sendPasswordResetEmail(auth, usuario.email);
      setMensaje({ tipo: 'ok', texto: `Te enviamos un enlace a ${usuario.email} para elegir una contraseña nueva.` });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    }
  }

  return (
    <div className="pagina">
      <h2>👤 Mi perfil</h2>
      <form className="card tarjeta-formulario" onSubmit={guardar}>
        <div className="foto-perfil-campo">
          <Avatar nombre={nombre} foto={foto} tam={72} />
          <Campo etiqueta="Foto de perfil">
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFoto(await reducirFoto(f)); }} />
          </Campo>
        </div>
        <Campo etiqueta="Nombre" obligatorio><input value={nombre} onChange={(e) => setNombre(e.target.value)} required /></Campo>
        <div className="grilla-2">
          <Campo etiqueta="Correo"><input value={usuario.email} disabled /></Campo>
          <Campo etiqueta="Teléfono"><input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></Campo>
        </div>
        <p className="texto-suave">Rol: <strong>{NOMBRE_ROL[rol]}</strong> (lo asigna la administración).</p>
        {rol === 'MEDICO' && (
          <Campo etiqueta="Firma digital" ayuda="Se usa en las recetas y documentos que emitís.">
            <FirmaCanvas valor={firma} alCambiar={setFirma} />
          </Campo>
        )}
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        <div className="fila-botones">
          <button type="submit" className="btn btn-primary">Guardar perfil</button>
          <button type="button" className="btn btn-outline" onClick={() => void cambiarClave()}>Cambiar mi contraseña</button>
        </div>
      </form>
    </div>
  );
}

export function Ajustes() {
  const { tema, elegir } = useTema();
  return (
    <div className="pagina">
      <h2>⚙️ Apariencia y sonidos</h2>
      <div className="card tarjeta-formulario">
        <p className="texto-suave">Elegí el fondo del sistema. Se guarda en esta computadora.</p>
        <div className="chips">
          {TEMAS.map((t) => (
            <button key={t.id} type="button" className={`chip${tema.id === t.id ? ' chip--activo' : ''}`} aria-pressed={tema.id === t.id} onClick={() => elegir(t.id)}>{t.nombre}</button>
          ))}
        </div>
      </div>
      <AjustesSonido />
      <AjustesTelemedicina />
    </div>
  );
}
