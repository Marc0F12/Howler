import { readEntryList, saveEntryList, saveServerTrack, MAX_SLOTS, type EntrySlot } from './entry-list';
import { readWeatherState, saveWeatherFx, saveWeatherList } from './weather';

/**
 * Lo que un preset de sesión guarda además de los ajustes y las sesiones: circuito, lista de coches (skin, setup fijo,
 * lastre, restrictor) y clima (sistema y lista de climas clásicos). Cada parte es opcional: un preset solo cambia lo que
 * lleva. Los pilotos reservados (Steam ID, nombre, equipo) NO se guardan: son de cada servidor; al aplicar se conservan
 * los de las plazas que ya había de ese coche.
 */

export interface PresetCar { model: string; skin: string; fixedSetup: string; ballast: number; restrictor: number; spectator: boolean }
export interface PresetSetup {
  track?: { track: string; layout: string };
  cars?: PresetCar[];
  weather?: { fx: boolean; list: string[] };
}
export type PresetPart = 'track' | 'cars' | 'weather';
export const PRESET_PARTS: PresetPart[] = ['track', 'cars', 'weather'];

const NAME = /^[\w.\- ()]{1,120}$/;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);

/** Limpia lo que llega del archivo: lo que no encaja se descarta en vez de romper el preset. */
export function cleanPresetSetup(raw: unknown): PresetSetup | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: PresetSetup = {};
  const tr = r.track as Record<string, unknown> | undefined;
  if (tr && NAME.test(str(tr.track)) && (str(tr.layout) === '' || NAME.test(str(tr.layout)))) out.track = { track: str(tr.track), layout: str(tr.layout) };
  if (Array.isArray(r.cars)) {
    const cars = r.cars.flatMap((c): PresetCar[] => {
      const q = (c ?? {}) as Record<string, unknown>;
      if (!NAME.test(str(q.model))) return [];
      const skin = str(q.skin), setup = str(q.fixedSetup);
      return [{
        model: str(q.model), skin: skin === '' || NAME.test(skin) ? skin : '', fixedSetup: setup === '' || /^[^\0\r\n]{1,200}$/.test(setup) ? setup : '',
        ballast: num(q.ballast, 1000), restrictor: num(q.restrictor, 100), spectator: q.spectator === true,
      }];
    }).slice(0, MAX_SLOTS);
    if (cars.length > 0) out.cars = cars;
  }
  const w = r.weather as Record<string, unknown> | undefined;
  if (w && typeof w.fx === 'boolean') out.weather = { fx: w.fx, list: Array.isArray(w.list) ? w.list.map(str).filter((g) => NAME.test(g)).slice(0, 20) : [] };
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Lee del preset del servidor lo que se pide guardar. Lo que no se puede leer (p. ej. sin extra_cfg.yml) se omite. */
export function capturePresetSetup(serverDir: string, preset: string, parts: PresetPart[]): PresetSetup | undefined {
  if (parts.length === 0 || !serverDir) return undefined;
  const out: PresetSetup = {};
  if (parts.includes('track') || parts.includes('cars')) {
    try {
      const list = readEntryList(serverDir, preset);
      if (parts.includes('track') && list.track) out.track = { track: list.track, layout: list.layout };
      if (parts.includes('cars') && list.slots.length > 0) {
        out.cars = list.slots.map((s) => ({ model: s.model, skin: s.skin, fixedSetup: s.fixedSetup, ballast: s.ballast, restrictor: s.restrictor, spectator: s.spectator }));
      }
    } catch { /* sin server_cfg.ini o entry_list.ini legibles: el preset se guarda sin circuito ni coches */ }
  }
  if (parts.includes('weather')) {
    try { const w = readWeatherState(serverDir, preset); out.weather = { fx: w.fx, list: w.list.map((e) => e.graphics) }; } catch { /* sin clima legible */ }
  }
  return cleanPresetSetup(out);
}

/** Pasa la lista de coches del preset a plazas, conservando el piloto reservado de las plazas que ya había de cada coche. */
export function presetSlots(cars: PresetCar[], current: EntrySlot[]): EntrySlot[] {
  const used = new Map<string, number>();
  return cars.map((c) => {
    const i = used.get(c.model) ?? 0;
    used.set(c.model, i + 1);
    const old = current.filter((s) => s.model === c.model)[i];
    return {
      model: c.model, skin: c.skin, fixedSetup: c.fixedSetup, ballast: c.ballast, restrictor: c.restrictor, spectator: c.spectator,
      driverName: old?.driverName ?? '', team: old?.team ?? '', guid: old?.guid ?? '', extras: old?.extras ?? [],
    };
  });
}

/**
 * Escribe en el preset del servidor las partes que lleva el preset (cada archivo deja su `.howler-prev`). Se aplica al reiniciar.
 * Cada parte va por separado: si una falla (p. ej. un clima que no está instalado en este PC) las demás se aplican igual y el fallo
 * se devuelve en `errors`.
 */
export function applyPresetSetup(serverDir: string, preset: string, setup: PresetSetup | undefined, parts: PresetPart[] = PRESET_PARTS): { applied: PresetPart[]; errors: string[] } {
  const applied: PresetPart[] = [];
  const errors: string[] = [];
  if (!setup) return { applied, errors };
  const part = (p: PresetPart, fn: () => void) => {
    if (!parts.includes(p)) return;
    try { fn(); applied.push(p); } catch (e) { errors.push((e as Error).message); }
  };
  if (setup.track) part('track', () => saveServerTrack(serverDir, preset, setup.track!.track, setup.track!.layout));
  if (setup.cars) part('cars', () => saveEntryList(serverDir, preset, presetSlots(setup.cars!, readEntryList(serverDir, preset).slots)));
  if (setup.weather) part('weather', () => {
    if (!setup.weather!.fx && setup.weather!.list.length > 0) saveWeatherList(serverDir, preset, setup.weather!.list); // antes de cambiar el sistema: si el clima no existe, no se toca nada
    saveWeatherFx(serverDir, preset, setup.weather!.fx);
  });
  return { applied, errors };
}
