import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

/**
 * Escribe `geotags` en un `ui_track.json` de AC sin tocar nada más: el archivo se lee y se escribe byte a byte (muchos traen el símbolo «°» en
 * ANSI, que no es UTF-8), se conserva su sangría y sus saltos de línea y se guarda antes una copia `.howler-prev` (solo la primera vez).
 */
export function writeGeotags(file: string, lat: number, lon: number): void {
  if (!existsSync(file)) throw new Error('No encuentro el archivo ui_track.json de ese circuito.');
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error('Esas coordenadas no son válidas.');
  const raw = readFileSync(file).toString('latin1'); // latin1 = un carácter por byte, así no se estropea ningún byte
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const value = `["${Math.abs(lat).toFixed(5)} ${lat < 0 ? 'S' : 'N'}", "${Math.abs(lon).toFixed(5)} ${lon < 0 ? 'W' : 'E'}"]`;
  let next: string;
  const existing = /("geotags"\s*:\s*)\[[^\]]*\]/;
  if (existing.test(raw)) {
    next = raw.replace(existing, (_m, head: string) => `${head}${value}`);
  } else {
    const open = raw.indexOf('{');
    if (open < 0) throw new Error('El ui_track.json de ese circuito no tiene el formato esperado.');
    const indent = /\n([ \t]+)"/.exec(raw)?.[1] ?? '\t';
    next = `${raw.slice(0, open + 1)}${eol}${indent}"geotags": ${value},${raw.slice(open + 1)}`;
  }
  const backup = `${file}.howler-prev`;
  if (!existsSync(backup)) copyFileSync(file, backup);
  writeFileSync(file, Buffer.from(next, 'latin1'));
}
