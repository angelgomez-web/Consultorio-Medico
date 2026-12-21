import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile,
} from 'firebase/auth';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useSesion } from '../../auth/AuthContext';
import { Aviso, Campo, Modal } from '../../components/ui';
import { mensajeError } from '../../lib/errores';
import { obtenerUsuario } from '../../api/datos';
import { auth } from '../../lib/firebase';
import { CamposDatosPaciente, DATOS_VACIOS, esquemaDatosPaciente, registroPendiente } from './DatosPaciente';

type Vista = 'login' | 'registro' | 'recuperar';

const esquemaCuenta = z.object({
  email: z.string().trim().toLowerCase().email('El correo electrónico no es válido.'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.'),
  confirmacion: z.string(),
}).refine((d) => d.password === d.confirmacion, { message: 'Las contraseñas no coinciden.', path: ['confirmacion'] });

export function AuthModal({ abierto, alCerrar, vistaInicial = 'login', volverA }: {
  abierto: boolean;
  alCerrar: () => void;
  vistaInicial?: Vista;
  volverA?: string;
}) {
  const [vista, setVista] = useState<Vista>(vistaInicial);
  const titulo = vista === 'login' ? 'Acceso al Portal' : vista === 'registro' ? 'Crear cuenta de paciente' : 'Recuperar contraseña';
  return (
    <Modal titulo={titulo} abierto={abierto} alCerrar={alCerrar} ancho={560}>
      {vista !== 'recuperar' && (
        <div className="pestanas" role="tablist">
          <button type="button" role="tab" aria-selected={vista === 'login'} className={`btn-nav-pill ${vista === 'login' ? 'btn-nav-solid' : 'btn-nav-outline'}`} onClick={() => setVista('login')}>Iniciar sesión</button>
          <button type="button" role="tab" aria-selected={vista === 'registro'} className={`btn-nav-pill ${vista === 'registro' ? 'btn-nav-solid' : 'btn-nav-outline'}`} onClick={() => setVista('registro')}>+ Crear usuario</button>
        </div>
      )}
      {vista === 'login' && <FormLogin alRecuperar={() => setVista('recuperar')} alRegistrar={() => setVista('registro')} volverA={volverA} alEntrar={alCerrar} />}
      {vista === 'registro' && <FormRegistro alTerminar={alCerrar} />}
      {vista === 'recuperar' && <FormRecuperar alVolver={() => setVista('login')} />}
    </Modal>
  );
}

function FormLogin({ alRecuperar, alRegistrar, volverA, alEntrar }: { alRecuperar: () => void; alRegistrar: () => void; volverA?: string; alEntrar: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navigate = useNavigate();
  const { recargar } = useSesion();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await recargar();
      const perfil = await obtenerUsuario(cred.user.uid);
      if (perfil && perfil.activo === false) {
        await auth.signOut();
        throw new Error('Tu usuario está desactivado. Consultá con la administración.');
      }
      const rol = perfil?.rol;
      alEntrar();
      if (!rol) navigate('/completar-registro');
      else if (volverA && volverA !== '/') navigate(volverA);
      else navigate(rol === 'PACIENTE' ? '/portal' : '/intranet');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate>
      <p className="texto-suave">Ingresá con tu correo electrónico y contraseña.</p>
      <Campo etiqueta="Correo electrónico">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="usuario@mail.com" required autoComplete="email" />
      </Campo>
      <Campo etiqueta="Contraseña">
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      </Campo>
      <Aviso tipo="error">{error}</Aviso>
      <button type="submit" className="btn btn-primary ancho-completo" disabled={enviando}>{enviando ? 'Ingresando...' : 'Ingresar'}</button>
      <button type="button" className="link-boton" onClick={alRecuperar}>Olvidé mi contraseña</button>
      <div className="separador">
        <p className="texto-suave">¿Todavía no tenés cuenta?</p>
        <button type="button" className="btn btn-outline ancho-completo" onClick={alRegistrar}>Crear nuevo usuario paciente</button>
      </div>
    </form>
  );
}

function FormRegistro({ alTerminar }: { alTerminar: () => void }) {
  const [datos, setDatos] = useState(DATOS_VACIOS);
  const [cuenta, setCuenta] = useState({ email: '', password: '', confirmacion: '' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navigate = useNavigate();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError('');
    const d = esquemaDatosPaciente.safeParse(datos);
    const c = esquemaCuenta.safeParse(cuenta);
    if (!d.success) return setError(d.error.issues[0].message);
    if (!c.success) return setError(c.error.issues[0].message);
    setEnviando(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, c.data.email, c.data.password);
      await updateProfile(cred.user, { displayName: d.data.nombre });
      registroPendiente.guardar(d.data);
      await sendEmailVerification(cred.user, { url: `${window.location.origin}/completar-registro` });
      alTerminar();
      navigate('/completar-registro');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate>
      <p className="texto-suave">Los campos con <span className="obligatorio">*</span> son obligatorios. Te vamos a enviar un correo para confirmar tu cuenta.</p>
      <CamposDatosPaciente valor={datos} alCambiar={setDatos} />
      <div className="grilla-2">
        <Campo etiqueta="Correo electrónico" obligatorio>
          <input type="email" value={cuenta.email} onChange={(e) => setCuenta({ ...cuenta, email: e.target.value })} placeholder="nombre@mail.com" required autoComplete="email" />
        </Campo>
        <Campo etiqueta="Contraseña" obligatorio ayuda="Mínimo 8 caracteres">
          <input type="password" value={cuenta.password} onChange={(e) => setCuenta({ ...cuenta, password: e.target.value })} minLength={8} required autoComplete="new-password" />
        </Campo>
      </div>
      <Campo etiqueta="Repetí la contraseña" obligatorio>
        <input type="password" value={cuenta.confirmacion} onChange={(e) => setCuenta({ ...cuenta, confirmacion: e.target.value })} required autoComplete="new-password" />
      </Campo>
      <Aviso tipo="error">{error}</Aviso>
      <button type="submit" className="btn btn-primary ancho-completo" disabled={enviando}>{enviando ? 'Creando cuenta...' : 'Continuar y verificar correo'}</button>
    </form>
  );
}

function FormRecuperar({ alVolver }: { alVolver: () => void }) {
  const [email, setEmail] = useState('');
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setEstado({ tipo: 'ok', texto: 'Si el correo está registrado, te llegará un enlace para crear una nueva contraseña. Revisá también la carpeta de spam.' });
    } catch (err) {
      setEstado({ tipo: 'error', texto: mensajeError(err) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar}>
      <p className="texto-suave">Te enviamos un enlace a tu correo para que elijas una contraseña nueva.</p>
      <Campo etiqueta="Correo electrónico">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      </Campo>
      {estado && <Aviso tipo={estado.tipo}>{estado.texto}</Aviso>}
      <button type="submit" className="btn btn-primary ancho-completo" disabled={enviando}>Enviar enlace</button>
      <button type="button" className="link-boton" onClick={alVolver}>← Volver a iniciar sesión</button>
    </form>
  );
}
