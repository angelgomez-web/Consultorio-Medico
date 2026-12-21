import { sendEmailVerification } from 'firebase/auth';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Funciones } from '../../api/funciones';
import { useSesion } from '../../auth/AuthContext';
import { Aviso, Cargando, Campo } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { CLINICA } from '../../config/constants';
import { CamposDatosPaciente, DATOS_VACIOS, esquemaDatosPaciente, registroPendiente } from './DatosPaciente';

/** Pantalla para quien ya creó su cuenta pero todavía no confirmó el correo o no completó sus datos. */
export function CompletarRegistro() {
  const s = useSesion();
  const navigate = useNavigate();
  const [datos, setDatos] = useState(() => registroPendiente.leer() ?? { ...DATOS_VACIOS, nombre: s.cuenta?.displayName ?? '' });
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error' | 'info'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [acepta, setAcepta] = useState(false);
  // La activación del primer administrador no se muestra: solo se llega con /completar-registro?configuracion=inicial
  const [params] = useSearchParams();
  const [modoAdmin, setModoAdmin] = useState(params.get('configuracion') === 'inicial');

  if (s.cargando) return <Cargando pantallaCompleta />;
  if (!s.cuenta) return <Navigate to="/" replace state={{ abrirLogin: true }} />;
  if (s.rol) return <Navigate to={s.rol === 'PACIENTE' ? '/portal' : '/intranet'} replace />;

  const cuenta = s.cuenta;

  async function verificarCorreo() {
    setOcupado(true);
    await s.recargar(true);
    setOcupado(false);
    if (!cuenta.emailVerified) setMensaje({ tipo: 'error', texto: 'Todavía no vemos el correo confirmado. Abrí el enlace que te enviamos y volvé a tocar el botón.' });
    else setMensaje(null);
  }

  async function reenviar() {
    try {
      await sendEmailVerification(cuenta, { url: `${window.location.origin}/completar-registro` });
      setMensaje({ tipo: 'ok', texto: `Te reenviamos el correo a ${cuenta.email}. Revisá también la carpeta de spam.` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeError(e) });
    }
  }

  async function completar(e: FormEvent) {
    e.preventDefault();
    if (!acepta) return setMensaje({ tipo: 'error', texto: 'Para crear tu cuenta tenés que aceptar la política de privacidad.' });
    const d = esquemaDatosPaciente.safeParse(datos);
    if (!d.success) return setMensaje({ tipo: 'error', texto: d.error.issues[0].message });
    setOcupado(true);
    setMensaje(null);
    try {
      // Token nuevo: así el servidor ve el correo como confirmado
      await cuenta.getIdToken(true);
      const r = await Funciones.registrarPaciente(d.data);
      registroPendiente.borrar();
      await s.recargar(true);
      navigate('/portal', { replace: true, state: { bienvenida: r.vinculado ? 'vinculado' : 'nuevo' } });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setOcupado(false);
    }
  }

  async function activarAdmin() {
    if (datos.nombre.trim().length < 3) return setMensaje({ tipo: 'error', texto: 'Escribí tu nombre completo arriba.' });
    setOcupado(true);
    try {
      await cuenta.getIdToken(true);
      await Funciones.activarAdminInicial({ nombre: datos.nombre.trim() });
      registroPendiente.borrar();
      await s.recargar(true);
      navigate('/intranet', { replace: true });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="pantalla-centrada">
      <div className="card tarjeta-registro">
        {!cuenta.emailVerified ? (
          <>
            <h2>Confirmá tu correo electrónico</h2>
            <p>Te enviamos un enlace a <strong>{cuenta.email}</strong>. Abrilo para confirmar que el correo es tuyo y después tocá el botón.</p>
            {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
            <button type="button" className="btn btn-primary ancho-completo" onClick={verificarCorreo} disabled={ocupado}>Ya confirmé mi correo</button>
            <div className="fila-botones">
              <button type="button" className="link-boton" onClick={reenviar}>Reenviar el correo</button>
              <button type="button" className="link-boton" onClick={() => void s.cerrarSesion()}>Usar otra cuenta</button>
            </div>
          </>
        ) : modoAdmin ? (
          <>
            <h2>Activar administrador inicial</h2>
            <p className="texto-suave">Esto funciona una sola vez, cuando el sistema todavía no tiene administrador, y solo con el correo configurado en el servidor.</p>
            <Campo etiqueta="Tu nombre completo" obligatorio>
              <input value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} required />
            </Campo>
            {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
            <button type="button" className="btn btn-primary ancho-completo" onClick={activarAdmin} disabled={ocupado}>Activar como administrador</button>
            <button type="button" className="link-boton" onClick={() => setModoAdmin(false)}>← Soy paciente</button>
          </>
        ) : (
          <form onSubmit={completar} noValidate>
            <h2>Completá tus datos</h2>
            <p className="texto-suave">Tu correo <strong>{cuenta.email}</strong> ya está confirmado. Revisá tus datos para terminar.</p>
            <CamposDatosPaciente valor={datos} alCambiar={setDatos} />
            <label className="check-privacidad">
              <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} required />
              <span>Leí y acepto la <a href="/privacidad" target="_blank" rel="noopener">política de privacidad</a> y autorizo a {CLINICA.nombre} a usar mis datos, incluidos los de salud, para mi atención médica.</span>
            </label>
            {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
            <button type="submit" className="btn btn-primary ancho-completo" disabled={ocupado}>{ocupado ? 'Guardando...' : 'Activar mi cuenta'}</button>
            <p className="separador texto-suave">¿Trabajás en el centro? No te registres acá: tu usuario te lo crea la administración.</p>
          </form>
        )}
      </div>
    </div>
  );
}
