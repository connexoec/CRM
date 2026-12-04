/**
 * Descarga una tabla como CSV (con BOM para que Excel respete las tildes). Solo corre cuando la persona
 * pulsa «Descargar»: no sale nada del navegador por su cuenta.
 */
export function descargarCsv(nombreArchivo: string, columnas: string[], filas: (string | number | null | undefined)[][]): void {
  const celda = (v: string | number | null | undefined) => {
    const t = v == null ? '' : String(v);
    // Una celda que empieza con = + - @ se tomaría como fórmula en Excel: se neutraliza.
    const seguro = /^[=+\-@]/.test(t) && Number.isNaN(Number(t)) ? `'${t}` : t;
    return /[",\n;]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
  };
  const cuerpo = [columnas, ...filas].map((f) => f.map(celda).join(',')).join('\r\n');
  const blob = new Blob(['﻿', cuerpo], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
