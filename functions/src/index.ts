// La región y el límite de instancias se configuran en comun.ts (se carga primero).
export { registrarPaciente, activarAdminInicial, crearUsuarioPersonal, cambiarAccesoUsuario } from './cuentas.js';
export { horariosDisponibles, reservarTurno, alActualizarTurno, recordatoriosTurnos } from './turnos.js';
export { estadisticas } from './estadisticas.js';
export { sembrarDatosIniciales, recalcularAsignaciones } from './mantenimiento.js';
