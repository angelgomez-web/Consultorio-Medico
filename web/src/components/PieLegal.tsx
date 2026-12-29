import { Link } from 'react-router-dom';
import { CLINICA } from '../config/constants';

/** Leyenda legal al pie de todas las páginas (la página de inicio tiene la suya dentro de su pie). */
export function PieLegal() {
  return (
    <footer className="pie-legal">
      © {new Date().getFullYear()} {CLINICA.nombre} — {CLINICA.nombreCompleto} · {CLINICA.direccion} ·{' '}
      <Link to="/privacidad">Ver política de privacidad</Link>
      <br />
      Los datos personales y de salud se tratan con confidencialidad, según las Leyes 25.326 de Protección de Datos Personales y 26.529 de Derechos del Paciente.
    </footer>
  );
}
