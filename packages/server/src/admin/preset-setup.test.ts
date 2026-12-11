import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SESSIONS } from '@howler/shared';
import { applyPresetSetup, capturePresetSetup, cleanPresetSetup } from './preset-setup';
import { parseEntryList } from './entry-list';
import { readSessionPresets, saveSessionPreset } from './session-presets';

let dir: string;
const presetDir = () => join(dir, 'presets', 'SERVER_00');
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'howler-psetup-'));
  mkdirSync(presetDir(), { recursive: true });
  writeFileSync(join(presetDir(), 'server_cfg.ini'), '[SERVER]\r\nTRACK=imola\r\nCONFIG_TRACK=\r\nCARS=mazda_mx5\r\nMAX_CLIENTS=2\r\n');
  writeFileSync(join(presetDir(), 'extra_cfg.yml'), 'EnableWeatherFx: true\r\n');
  writeFileSync(join(presetDir(), 'entry_list.ini'), '[CAR_0]\r\nMODEL=mazda_mx5\r\nSKIN=red\r\nDRIVERNAME=Ana\r\nGUID=76561198000000001\r\nFIXED_SETUP=mx5.ini\r\nBALLAST=20\r\n\r\n[CAR_1]\r\nMODEL=bmw_m3\r\nSKIN=blue\r\nDRIVERNAME=\r\nGUID=\r\n');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('circuito, coches y clima en los presets de sesión', () => {
  it('captura lo pedido sin guardar los pilotos reservados', () => {
    const s = capturePresetSetup(dir, 'SERVER_00', ['track', 'cars', 'weather'])!;
    expect(s.track).toEqual({ track: 'imola', layout: '' });
    expect(s.cars).toEqual([
      { model: 'mazda_mx5', skin: 'red', fixedSetup: 'mx5.ini', ballast: 20, restrictor: 0, spectator: false },
      { model: 'bmw_m3', skin: 'blue', fixedSetup: '', ballast: 0, restrictor: 0, spectator: false },
    ]);
    expect(s.weather?.fx).toBe(true);
    expect(JSON.stringify(s)).not.toContain('7656119');
    expect(capturePresetSetup(dir, 'SERVER_00', ['track'])).toEqual({ track: { track: 'imola', layout: '' } });
  });

  it('aplica la lista conservando el piloto de la plaza que ya había y solo las partes elegidas', () => {
    const setup = { track: { track: 'monza', layout: 'gp' }, cars: [{ model: 'mazda_mx5', skin: 'white', fixedSetup: '', ballast: 0, restrictor: 0, spectator: false }, { model: 'ferrari', skin: 'rosso', fixedSetup: '', ballast: 0, restrictor: 0, spectator: false }] };
    expect(applyPresetSetup(dir, 'SERVER_00', setup, ['cars'])).toEqual({ applied: ['cars'], errors: [] });
    expect(readFileSync(join(presetDir(), 'server_cfg.ini'), 'utf8')).toMatch(/TRACK=imola/);
    const slots = parseEntryList(readFileSync(join(presetDir(), 'entry_list.ini'), 'utf8'));
    expect(slots.map((s) => [s.model, s.skin, s.driverName])).toEqual([['mazda_mx5', 'white', 'Ana'], ['ferrari', 'rosso', '']]);
    applyPresetSetup(dir, 'SERVER_00', setup);
    expect(readFileSync(join(presetDir(), 'server_cfg.ini'), 'utf8')).toMatch(/TRACK=monza/);
  });

  it('una parte que falla no impide las demás, y guardar no falla si falta un archivo', () => {
    const r = applyPresetSetup(dir, 'SERVER_00', { track: { track: 'spa', layout: '' }, weather: { fx: false, list: ['no_existe'] } });
    expect(r.applied).toEqual(['track']);
    expect(r.errors[0]).toMatch(/no_existe/);
    expect(readFileSync(join(presetDir(), 'extra_cfg.yml'), 'utf8')).toMatch(/EnableWeatherFx: true/); // el sistema de clima no se cambió
    rmSync(join(presetDir(), 'entry_list.ini'));
    rmSync(join(presetDir(), 'server_cfg.ini'));
    expect(capturePresetSetup(dir, 'SERVER_00', ['track', 'cars'])).toBeUndefined();
  });

  it('descarta lo que no es válido y lo guarda con el preset', () => {
    expect(cleanPresetSetup({ track: { track: '../x', layout: '' }, cars: [{ model: 'a/b' }] })).toBeUndefined();
    saveSessionPreset(dir, 'Liga', { fuelRate: 50 }, DEFAULT_SESSIONS, { track: { track: 'spa', layout: '' } });
    expect(readSessionPresets(dir).presets[0]!.setup).toEqual({ track: { track: 'spa', layout: '' } });
  });
});
