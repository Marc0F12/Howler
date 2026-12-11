import { describe, expect, it, vi } from 'vitest';
import { Bus } from './bus';
import { createMemo } from './memo';

describe('createMemo', () => {
  it('repite el resultado hasta que cambian los datos', () => {
    const bus = new Bus();
    const memo = createMemo(bus);
    const compute = vi.fn(() => ({ n: Math.random() }));
    const a = memo('k', compute);
    expect(memo('k', compute)).toBe(a);
    expect(compute).toHaveBeenCalledTimes(1);
    bus.emit({ type: 'lap', lapId: 1, valid: true, sessionId: 1, driverId: 1, track: 't', layout: '', car: 'c' });
    expect(memo('k', compute)).not.toBe(a);
    expect(compute).toHaveBeenCalledTimes(2);
    bus.emit({ type: 'results' });
    memo('k', compute);
    expect(compute).toHaveBeenCalledTimes(3);
  });
  it('sin vaciar con cada vuelta (rankings), pero sí con los cambios del panel', () => {
    const bus = new Bus();
    const memo = createMemo(bus, 60_000, Date.now, 200, false);
    const compute = vi.fn(() => ({}));
    memo('k', compute);
    bus.emit({ type: 'lap', lapId: 1, valid: true, sessionId: 1, driverId: 1, track: 't', layout: '', car: 'c' });
    memo('k', compute);
    expect(compute).toHaveBeenCalledTimes(1);
    bus.emit({ type: 'results' });
    memo('k', compute);
    expect(compute).toHaveBeenCalledTimes(2);
  });
  it('caduca solo y distingue claves', () => {
    let t = 0;
    const memo = createMemo(new Bus(), 1000, () => t);
    const compute = vi.fn(() => 1);
    memo('a', compute); memo('b', compute);
    expect(compute).toHaveBeenCalledTimes(2);
    t = 999; memo('a', compute);
    expect(compute).toHaveBeenCalledTimes(2);
    t = 1001; memo('a', compute);
    expect(compute).toHaveBeenCalledTimes(3);
  });
  it('un evento que no cambia vueltas no vacía nada', () => {
    const bus = new Bus();
    const memo = createMemo(bus);
    const compute = vi.fn(() => 1);
    memo('k', compute);
    bus.emit({ type: 'status' } as never);
    memo('k', compute);
    expect(compute).toHaveBeenCalledTimes(1);
  });
});
