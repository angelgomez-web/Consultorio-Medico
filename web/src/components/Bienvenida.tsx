import { useEffect } from 'react';
import { estudiosPendientes, turnosDelDia } from '../api/datos';
import { useUsuario } from '../auth/AuthContext';
import { bienvenidaDelDia, textoBienvenida } from '../lib/bienvenida';
import { hoyLocal } from '../lib/fechas';

/** Saludo por voz al entrar, con el resumen del día. No dibuja nada. */
export function Bienvenida() {
  const { usuario, rol, medicoId } = useUsuario();
  useEffect(() => {
    if (!usuario) return;
    const hoy = hoyLocal();
    bienvenidaDelDia(usuario.uid, hoy, async () => {
      const esMedico = rol === 'MEDICO';
      const [turnos, estudios] = await Promise.all([
        turnosDelDia(hoy, esMedico ? medicoId : null).catch(() => []),
        estudiosPendientes().catch(() => []),
      ]);
      const activos = turnos.filter((t) => t.estado !== 'CANCELADO').length;
      const informes = estudios.filter((e) => e.estado === 'REALIZADO').length;
      const resumen = [
        activos === 0 ? 'No hay turnos para hoy.' : `${esMedico ? 'Tenés' : 'Hay'} ${activos} ${activos === 1 ? 'turno' : 'turnos'} para hoy.`,
        ...(informes > 0 ? [`${informes} ${informes === 1 ? 'informe espera' : 'informes esperan'} ser cargado${informes === 1 ? '' : 's'}.`] : []),
      ];
      return textoBienvenida(usuario.nombre, resumen, rol);
    });
  }, [usuario, rol, medicoId]);
  return null;
}
