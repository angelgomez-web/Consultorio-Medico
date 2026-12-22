import { Link } from 'react-router-dom';
import { CLINICA } from '../../config/constants';

/**
 * Política de privacidad (Ley 25.326 de Protección de Datos Personales y Ley 26.529 de Derechos del Paciente).
 * Texto modelo: conviene que lo revise un abogado antes de darlo por definitivo.
 */
export function Privacidad() {
  return (
    <main className="privacidad">
      <Link to="/" className="link-boton">← Volver al inicio</Link>
      <h1>Política de privacidad</h1>
      <p className="texto-suave">{CLINICA.nombre} · {CLINICA.nombreCompleto} · {CLINICA.direccion}</p>

      <h2>1. Quién cuida tus datos</h2>
      <p>
        El responsable de la base de datos es <strong>{CLINICA.nombre} ({CLINICA.nombreCompleto})</strong>, con domicilio en {CLINICA.direccion}.
        Para cualquier consulta sobre tus datos escribinos por WhatsApp al {CLINICA.whatsappTexto}{CLINICA.conmutador ? ` o llamá al ${CLINICA.conmutador}` : ''}.
      </p>

      <h2>2. Qué datos guardamos</h2>
      <ul>
        <li><strong>Datos de identificación y contacto:</strong> nombre, DNI, teléfono, correo, localidad y obra social.</li>
        <li><strong>Datos de salud:</strong> turnos, historia clínica, estudios, informes y recetas.</li>
        <li><strong>Datos de tu cuenta:</strong> el correo con el que entrás y, si la cargás, tu foto de perfil.</li>
      </ul>
      <p>Los datos de salud son <strong>datos sensibles</strong>: solo los usamos para tu atención médica.</p>

      <h2>3. Para qué los usamos</h2>
      <ul>
        <li>Darte turnos, recordártelos y avisarte cuando tu informe está listo.</li>
        <li>Llevar tu historia clínica y los estudios que te indiquen.</li>
        <li>Gestionar la atención con tu obra social o el cobro de la consulta particular.</li>
        <li>Estadísticas internas del centro <strong>sin identificar a nadie</strong> (por ejemplo, cuántos turnos hubo en el mes).</li>
      </ul>
      <p>No vendemos ni cedemos tus datos, y no los usamos para publicidad.</p>

      <h2>4. Quién puede verlos</h2>
      <ul>
        <li><strong>Vos</strong>, desde tu portal.</li>
        <li><strong>Los médicos que te atienden</strong>: tu historia clínica y tus estudios.</li>
        <li><strong>Recepción y administración</strong>: tus datos de contacto, turnos y cobertura, para organizar la atención.</li>
      </ul>
      <p>Cada persona del equipo entra con su propio usuario, y el sistema solo le muestra lo que necesita para su tarea. Todo el personal está obligado a guardar secreto profesional.</p>

      <h2>5. Dónde se guardan</h2>
      <p>
        Usamos los servicios de Google Firebase. La información viaja cifrada y se guarda en servidores de Google
        ubicados en San Pablo (Brasil), con las medidas de seguridad de ese proveedor.
      </p>

      <h2>6. Cuánto tiempo</h2>
      <p>
        La historia clínica se conserva el tiempo que exige la ley (Ley 26.529: como mínimo diez años desde la última atención).
        Los demás datos se guardan mientras tengas relación con el centro o mientras sean necesarios para tu atención.
      </p>

      <h2>7. Tus derechos</h2>
      <p>
        Podés pedir <strong>ver</strong>, <strong>corregir</strong>, <strong>actualizar</strong> o <strong>borrar</strong> tus datos
        (salvo los que la ley nos obliga a conservar, como la historia clínica). También podés pedir una copia de tu historia clínica.
        Muchos datos los podés corregir vos mismo desde <em>Mi Portal → Mis datos</em>; para lo demás, escribinos.
      </p>
      <p className="privacidad__legal">
        El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos
        no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3
        de la Ley Nº 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley Nº 25.326,
        tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por
        incumplimiento de las normas vigentes en materia de protección de datos personales.
      </p>

      <h2>8. Tu consentimiento</h2>
      <p>
        Al crear tu cuenta y marcar la casilla de aceptación, das tu consentimiento para que tratemos tus datos, incluidos los de salud,
        con las finalidades descriptas. Podés retirarlo cuando quieras escribiéndonos; en ese caso cerramos tu cuenta del portal.
      </p>

      <p className="texto-suave">Última actualización: diciembre de 2026.</p>
    </main>
  );
}
