import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseGeotags } from '@howler/shared';
import { writeGeotags } from './geotags-file';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
function file(content: Buffer | string) {
  const d = mkdtempSync(join(tmpdir(), 'howler-geo-'));
  dirs.push(d);
  const f = join(d, 'ui_track.json');
  writeFileSync(f, content);
  return f;
}

describe('writeGeotags', () => {
  it('cambia las coordenadas y respeta el resto de bytes (el «°» en ANSI)', () => {
    const original = Buffer.concat([Buffer.from('{\n\t"name": "Nordschleife",\n\t"geotags": ["50.3356'), Buffer.from([0xb0]), Buffer.from(' N", "6.9475'), Buffer.from([0xb0]), Buffer.from(' E"],\n\t"country": "Germany"\n}\n')]);
    const f = file(original);
    writeGeotags(f, 41.57, -2.26);
    const text = readFileSync(f, 'latin1');
    expect(text).toContain('"geotags": ["41.57000 N", "2.26000 W"],');
    expect(text).toContain('"country": "Germany"\n}');
    expect(parseGeotags(JSON.parse(text).geotags)).toEqual({ lat: 41.57, lon: -2.26 });
    expect(readFileSync(`${f}.howler-prev`).equals(original)).toBe(true);
  });
  it('añade la clave si no existe y respeta los saltos CRLF', () => {
    const f = file('{\r\n  "name": "Mod",\r\n  "country": "Spain"\r\n}\r\n');
    writeGeotags(f, -33.9, 151.2);
    const text = readFileSync(f, 'latin1');
    expect(text).toBe('{\r\n  "geotags": ["33.90000 S", "151.20000 E"],\r\n  "name": "Mod",\r\n  "country": "Spain"\r\n}\r\n');
    expect(parseGeotags(JSON.parse(text).geotags)).toEqual({ lat: -33.9, lon: 151.2 });
  });
  it('no pisa la copia original al escribir otra vez', () => {
    const f = file('{ "name": "A" }');
    writeGeotags(f, 1, 1);
    writeGeotags(f, 2, 2);
    expect(readFileSync(`${f}.howler-prev`, 'utf8')).toBe('{ "name": "A" }');
  });
  it('rechaza lo que no puede escribir', () => {
    expect(() => writeGeotags(join(tmpdir(), 'no-existe-howler.json'), 1, 1)).toThrow();
    const f = file('{}');
    expect(() => writeGeotags(f, 200, 0)).toThrow();
    expect(existsSync(`${f}.howler-prev`)).toBe(false);
  });
});
