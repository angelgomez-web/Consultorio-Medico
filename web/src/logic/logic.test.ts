import { describe, expect, it } from 'vitest';
import { agendaPorDefecto, evaluarDisponibilidad, franjasDelDia, generarRangoHoras, horariosOfrecidos, validarAgenda } from './agenda';
import { normalizar, tokensBusqueda } from './dominio';
import { calcularEstadisticas, calcularResumen, periodoAnterior, type TurnoParaEstadistica } from './estadisticas';
import { ahoraLocal, diaSemana, esFechaValida, sumarDias } from './fechas';

describe('fechas', () => {
  it('usa la hora de Argentina (UTC-3)', () => {
    // 02:30 UTC del 21/12 son las 23:30 del 20/12 en Argentina
    expect(ahoraLocal(new Date('2026-12-21T02:30:00Z'))).toEqual({ fecha: '2026-12-20', minutos: 23 * 60 + 30 });
  });
  it('valida fechas reales', () => {
    expect(esFechaValida('2026-02-29')).toBe(false);
    expect(esFechaValida('2028-02-29')).toBe(true);
    expect(esFechaValida('2026-13-01')).toBe(false);
  });
  it('calcula día de semana y suma días', () => {
    expect(diaSemana('2026-12-20')).toBe(0); // domingo
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('agenda', () => {
  it('el último turno termina al cierre de la franja', () => {
    expect(generarRangoHoras('08:00', '10:00', 30)).toEqual(['08:00', '08:30', '09:00', '09:30']);
    expect(generarRangoHoras('08:00', '09:00', 45)).toEqual(['08:00']);
  });

  it('no ofrece horarios en feriados, bloqueos ni días que no atiende', () => {
    const ag = { ...agendaPorDefecto('m1'), fechasBloqueadas: ['2026-12-22'] };
    expect(horariosOfrecidos(ag, '2026-12-21', false).length).toBe(16); // lunes: 8 mañana + 8 tarde
    expect(horariosOfrecidos(ag, '2026-12-21', true)).toEqual([]);
    expect(horariosOfrecidos(ag, '2026-12-22', false)).toEqual([]);
    expect(horariosOfrecidos(ag, '2026-12-20', false)).toEqual([]); // domingo
  });

  it('respeta un horario distinto para un día (viernes corto)', () => {
    const ag = {
      ...agendaPorDefecto('sosa'),
      tardeInicio: '17:00', tardeFin: '21:00',
      franjasPorDia: { '5': { manana: true, mananaInicio: '08:00', mananaFin: '12:00', tarde: true, tardeInicio: '17:00', tardeFin: '18:00' } },
    };
    // jueves 2026-12-24: 8 mañana + 8 tarde (17:00 a 20:30)
    const jueves = horariosOfrecidos(ag, '2026-12-24', false);
    expect(jueves.length).toBe(16);
    expect(jueves.at(-1)).toBe('20:30');
    // viernes 2026-12-18: 8 mañana + 2 tarde (17:00 y 17:30)
    const viernes = horariosOfrecidos(ag, '2026-12-18', false);
    expect(viernes.slice(-2)).toEqual(['17:00', '17:30']);
    expect(viernes.length).toBe(10);
    expect(franjasDelDia(ag, 1).tardeFin).toBe('21:00');
    expect(validarAgenda(ag)).toBeNull();
    expect(validarAgenda({ ...ag, franjasPorDia: { '5': { ...ag.franjasPorDia['5'], tardeFin: '16:00' } } })).toMatch(/viernes/);
  });

  it('marca ocupados y horarios pasados', () => {
    const r = evaluarDisponibilidad({
      agenda: agendaPorDefecto('m1'),
      fecha: '2026-12-21',
      feriado: null,
      ocupadas: new Set(['09:00']),
      ahora: { fecha: '2026-12-21', minutos: 8 * 60 + 30 },
    });
    const porHora = Object.fromEntries(r.slots.map((s) => [s.hora, s.estadoTexto]));
    expect(porHora['08:00']).toBe('Horario pasado');
    expect(porHora['08:30']).toBe('Horario pasado');
    expect(porHora['09:00']).toBe('Ocupado');
    expect(porHora['09:30']).toBe('Disponible');
    expect(r.ok).toBe(true);
  });

  it('rechaza fechas pasadas y feriados', () => {
    const base = { agenda: agendaPorDefecto('m1'), ocupadas: new Set<string>(), ahora: { fecha: '2026-12-21', minutos: 0 } };
    expect(evaluarDisponibilidad({ ...base, fecha: '2026-12-20', feriado: null }).ok).toBe(false);
    const fer = evaluarDisponibilidad({ ...base, fecha: '2026-12-25', feriado: { motivo: 'Navidad' } });
    expect(fer.motivo).toContain('Navidad');
  });

  it('detecta agendas incoherentes', () => {
    expect(validarAgenda(agendaPorDefecto('m1'))).toBeNull();
    expect(validarAgenda({ ...agendaPorDefecto('m1'), mananaInicio: '13:00' })).toMatch(/mañana/);
    expect(validarAgenda({ ...agendaPorDefecto('m1'), mananaFin: '15:00' })).toMatch(/tarde/);
    expect(validarAgenda({ ...agendaPorDefecto('m1'), duracionTurno: 7 })).toMatch(/duración/);
  });
});

describe('búsqueda', () => {
  it('normaliza acentos y genera prefijos', () => {
    expect(normalizar('  María  GÓMEZ ')).toBe('maria gomez');
    const t = tokensBusqueda('Carlos Gómez', '34567890');
    expect(t).toContain('go');
    expect(t).toContain('gomez');
    expect(t).toContain('carlos');
    expect(t).toContain('34567890');
    expect(t).not.toContain('c');
  });
});

function turno(p: Partial<TurnoParaEstadistica>): TurnoParaEstadistica {
  return {
    fecha: '2026-12-01', hora: '09:00', estado: 'ATENDIDO', medicoId: 'm1', motivo: 'Consulta',
    modalidadPago: 'Obra Social', obraSocialNombre: 'OSDE', arancel: 0, creadoPorRol: 'PACIENTE', pacienteId: 'p1', ...p,
  };
}

describe('estadísticas', () => {
  it('el resumen usa definiciones coherentes', () => {
    const r = calcularResumen([
      turno({ estado: 'ATENDIDO', modalidadPago: 'Particular', arancel: 15000, cobrado: true, montoCobrado: 15000 }),
      turno({ estado: 'ATENDIDO', pacienteId: 'p2' }),
      turno({ estado: 'AUSENTE' }),
      turno({ estado: 'CANCELADO', modalidadPago: 'Particular', arancel: 15000, cobrado: true, montoCobrado: 15000 }),
      turno({ estado: 'PENDIENTE', fecha: '2026-12-01' }), // pasado sin cerrar
      turno({ estado: 'PENDIENTE', fecha: '2026-12-30', modalidadPago: 'Particular', arancel: 15000 }), // futuro
    ], '2026-12-20');
    expect(r.total).toBe(6);
    expect(r.agendados).toBe(5);
    expect(r.atendidos).toBe(2);
    expect(r.sinCerrar).toBe(1);
    // Se suma lo marcado como cobrado, sin contar turnos cancelados
    expect(r.cobradoParticular).toBe(15000);
    expect(r.tasaAusentismo).toBe(33.3); // 1 ausente / (2 atendidos + 1 ausente)
    expect(r.tasaCancelacion).toBe(16.7); // 1 / 6
    expect(r.pacientesUnicos).toBe(2);
  });

  it('el período anterior tiene la misma duración', () => {
    expect(periodoAnterior('2026-12-01', '2026-12-31')).toEqual({ desde: '2026-10-31', hasta: '2026-11-30' });
  });

  it('calcula ocupación sobre los horarios ofrecidos', () => {
    const res = calcularEstadisticas({
      turnos: [turno({ fecha: '2026-12-21' }), turno({ fecha: '2026-12-21', hora: '09:30', estado: 'CANCELADO' })],
      turnosAnteriores: [],
      medicos: [{ id: 'm1', nombre: 'Dra. Méndez' }],
      agendas: new Map([['m1', agendaPorDefecto('m1')]]),
      feriados: new Set(),
      desde: '2026-12-21',
      hasta: '2026-12-21',
      hoy: '2026-12-22',
    });
    expect(res.ocupacion[0]).toMatchObject({ ofrecidos: 16, agendados: 1, porcentaje: 6.3 });
    expect(res.granularidad).toBe('dia');
    expect(res.evolucion).toEqual([{ periodo: '2026-12-21', agendados: 1, atendidos: 1, cancelados: 1, ausentes: 0, pendientes: 0 }]);
  });

  it('desglosa por estudio y por período, y los totales coinciden', () => {
    const res = calcularEstadisticas({
      turnos: [
        turno({ fecha: '2026-03-02', motivo: 'Ergometría' }),
        turno({ fecha: '2026-03-09', motivo: 'Ergometría', estado: 'AUSENTE' }),
        turno({ fecha: '2026-03-09', motivo: 'Holter', estado: 'CANCELADO' }),
        turno({ fecha: '2026-05-04', motivo: 'Holter', estado: 'PENDIENTE' }),
        turno({ fecha: '2026-05-04', motivo: '' }),
      ],
      turnosAnteriores: [],
      medicos: [],
      agendas: new Map(),
      feriados: new Set(),
      desde: '2026-01-01',
      hasta: '2026-12-31',
      hoy: '2026-04-01',
    });
    expect(res.granularidad).toBe('mes');
    expect(res.evolucion).toHaveLength(12);
    expect(res.evolucion[2]).toEqual({ periodo: '2026-03', agendados: 2, atendidos: 1, ausentes: 1, pendientes: 0, cancelados: 1 });
    expect(res.evolucion[4]).toMatchObject({ agendados: 2, atendidos: 1, pendientes: 1 });
    expect(res.porEstudio[0]).toEqual({ nombre: 'Ergometría', agendados: 2, atendidos: 1, ausentes: 1, pendientes: 0, cancelados: 0 });
    expect(res.porEstudio.find((e) => e.nombre === 'Holter')).toMatchObject({ agendados: 1, pendientes: 1, cancelados: 1 });
    expect(res.porEstudio.find((e) => e.nombre === 'Consulta')).toMatchObject({ agendados: 1 });
    // La suma de cada columna de la tabla estudio × mes es la altura de la barra del mes.
    for (let i = 0; i < 12; i++) {
      const suma = res.estudiosPorPeriodo.reduce((s, e) => s + e.valores[i], 0);
      expect(suma).toBe(res.evolucion[i].agendados);
    }
  });
});

describe('geografía de pacientes', () => {
  it('agrupa variantes de la misma localidad y cuenta los sin dato', async () => {
    const { calcularGeografia, localidadCanonica } = await import('./ubicacion.js');
    expect(localidadCanonica('fsa', 'Formosa')).toBe('Formosa (Capital)');
    expect(localidadCanonica('FORMOSA CAPITAL', '')).toBe('Formosa (Capital)');
    expect(localidadCanonica(' pirane ', 'Formosa')).toBe('Pirané');
    expect(localidadCanonica('resistencia', 'Chaco')).toBe('Resistencia');
    expect(localidadCanonica('', 'Formosa')).toBeNull();
    const g = calcularGeografia([
      { ciudad: 'Formosa (Capital)', provincia: 'Formosa', barrio: 'San Miguel' },
      { ciudad: 'formosa', provincia: 'Formosa', barrio: 'san miguel' },
      { ciudad: 'Formosa', provincia: 'Formosa' },
      { ciudad: 'Clorinda', provincia: 'Formosa' },
      { ciudad: 'Resistencia', provincia: 'Chaco' },
      {},
    ]);
    expect(g.pacientes).toBe(6);
    expect(g.sinDato).toBe(1);
    expect(g.porLocalidad[0]).toEqual({ nombre: 'Formosa (Capital)', provincia: 'Formosa', pacientes: 3 });
    expect(g.porProvincia).toEqual([{ nombre: 'Formosa', pacientes: 4 }, { nombre: 'Chaco', pacientes: 1 }]);
    expect(g.barriosCapital).toEqual([{ nombre: 'San Miguel', pacientes: 2 }]);
    expect(g.capitalSinBarrio).toBe(1);
  });
});

