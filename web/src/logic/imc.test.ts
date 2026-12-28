import { describe, expect, it } from 'vitest';
import { calcularImc, clasificarImc } from './imc';

describe('IMC', () => {
  it('calcula y clasifica', () => {
    expect(calcularImc(85, 165)).toBe(31.2);
    expect(clasificarImc(31.2).texto).toBe('Obesidad grado 1');
    expect(clasificarImc(22.5).nivel).toBe('normal');
    expect(clasificarImc(18.4).nivel).toBe('bajo');
    expect(clasificarImc(25).texto).toBe('Sobrepeso');
    expect(clasificarImc(40).texto).toBe('Obesidad grado 3');
    expect(calcularImc(85, undefined)).toBeNull();
  });
});
