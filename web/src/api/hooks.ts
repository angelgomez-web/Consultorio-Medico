import { aparatoDelMotivo } from '../logic/dominio';
import { useQuery } from '@tanstack/react-query';
import { listarFeriados, listarMedicos } from './datos';
import { Funciones } from './funciones';

export const claves = {
  medicos: ['medicos'] as const,
  feriados: ['feriados'] as const,
  agenda: (medicoId: string) => ['agenda', medicoId] as const,
  horarios: (medicoId: string, fecha: string) => ['horarios', medicoId, fecha] as const,
  paciente: (dni: string) => ['paciente', dni] as const,
  estudiosPendientes: ['estudios', 'pendientes'] as const,
};

export function useMedicos(incluirInactivos = false) {
  return useQuery({
    queryKey: [...claves.medicos, incluirInactivos],
    queryFn: () => listarMedicos(incluirInactivos),
    staleTime: 5 * 60_000,
  });
}

export function useFeriados() {
  return useQuery({ queryKey: claves.feriados, queryFn: listarFeriados, staleTime: 5 * 60_000 });
}

export function useHorariosDisponibles(medicoId: string, fecha: string, motivo = '') {
  // Holter/MAPA tienen su propio horario de colocación (no el del médico).
  const aparato = aparatoDelMotivo(motivo) ? 'aparatos' : '';
  return useQuery({
    queryKey: [...claves.horarios(medicoId, fecha), aparato],
    queryFn: () => Funciones.horariosDisponibles({ medicoId, fecha, motivo }),
    enabled: !!medicoId && !!fecha,
    staleTime: 15_000,
  });
}
