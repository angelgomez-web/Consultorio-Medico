/** Descarga un CSV que Excel abre bien (separador ";" y acentos con BOM UTF-8). */
export function descargarCSV(nombreArchivo: string, encabezados: string[], filas: (string | number)[][]): void {
  const celda = (v: string | number) => {
    const s = String(v ?? '');
    // Evita que Excel interprete el contenido como fórmula (inyección CSV)
    const seguro = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[";\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
  };
  const contenido = [encabezados, ...filas].map((f) => f.map(celda).join(';')).join('\n');
  const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombreArchivo;
  a.click();
  URL.revokeObjectURL(a.href);
}
