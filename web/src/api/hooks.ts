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

export function useHorariosDisponibles(medicoId: string, fecha: string) {
  return useQuery({
    queryKey: claves.horarios(medicoId, fecha),
    queryFn: () => Funciones.horariosDisponibles({ medicoId, fecha }),
    enabled: !!medicoId && !!fecha,
    staleTime: 15_000,
  });
}
