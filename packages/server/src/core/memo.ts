import type { Bus } from './bus';

/**
 * Guarda el resultado de consultas pesadas (mapa del mundo, rankings, tablas, fichas) mientras no cambien los datos, y caduca a los `ttlMs`
 * por si algún cambio no se anuncia (p. ej. una sincronización de MultiHowler).
 * - Un cambio del panel (`results`) lo vacía al momento.
 * - Una vuelta nueva (`lap`) también, para que la web (que recarga con cada vuelta: tabla, tira de récord) vea lo último. Cada resultado se
 *   calcula una vez por vuelta aunque lo pidan muchos visitantes.
 * - Con `clearOnLap = false` las vueltas no cuentan y vale el tiempo: para consultas muy caras (rankings, mapa, ~1 s con 200.000 vueltas) que en
 *   plena carrera se recalcularían con cada vuelta y pararían a Howler. La web las vuelve a pedir sola cada 30 s.
 */
export function createMemo(bus: Pick<Bus, 'on'>, ttlMs = 30_000, now: () => number = Date.now, max = 200, clearOnLap = true) {
  const cache = new Map<string, { at: number; value: unknown }>();
  bus.on((e) => { if (e.type === 'results' || (e.type === 'lap' && clearOnLap)) cache.clear(); });
  return function memo<T>(key: string, compute: () => T): T {
    const hit = cache.get(key);
    const t = now();
    if (hit && t - hit.at < ttlMs) return hit.value as T;
    const value = compute();
    cache.delete(key);
    cache.set(key, { at: t, value });
    if (cache.size > max) cache.delete(cache.keys().next().value as string); // nunca crece sin límite (hay filtros por circuito, periodo, piloto…)
    return value;
  };
}
