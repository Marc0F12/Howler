import { describe, expect, it } from 'vitest';
import { onboardingSteps, type OnboardingFacts } from './onboarding';

const base: OnboardingFacts = { dirOk: false, hasPlugin: false, cars: 0, track: '', laps: 0, visited: [], ranOnce: false, webOpened: false };
const next = (f: OnboardingFacts) => onboardingSteps(f).find((s) => !s.done)?.id;

import { readOnboarding, writeOnboarding } from './onboarding';

describe('saltar la guía', () => {
  it('guarda «saltada» aparte de «oculta» y se puede volver a mostrar', () => {
    const mem = new Map<string, string>();
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v) }, window: { dispatchEvent: () => true } });
    writeOnboarding({ skipped: true });
    expect(readOnboarding()).toMatchObject({ skipped: true, hidden: false });
    writeOnboarding({ skipped: false, hidden: false });
    expect(readOnboarding()?.skipped).toBe(false);
  });
});

describe('primeros pasos', () => {
  it('va en orden y cada paso se marca con el estado real', () => {
    expect(next(base)).toBe('dir');
    expect(onboardingSteps({ ...base, dirOk: true })[0]!.note).toMatch(/plugin/);
    const ready = { ...base, dirOk: true, hasPlugin: true };
    expect(next(ready)).toBe('cars');
    expect(next({ ...ready, cars: 4, track: 'imola' })).toBe('session');
    expect(next({ ...ready, cars: 4, track: 'imola', visited: ['session', 'sheet'] })).toBe('start');
    expect(next({ ...ready, cars: 4, track: 'imola', ranOnce: true })).toBe('lap');
  });
  it('con vueltas guardadas lo de preparar ya cuenta como hecho', () => {
    const steps = onboardingSteps({ ...base, dirOk: true, hasPlugin: true, cars: 2, track: 'spa', laps: 10 });
    expect(steps.filter((s) => !s.done).map((s) => s.id)).toEqual(['web']);
    expect(next({ ...base, dirOk: true, hasPlugin: true, cars: 2, track: 'spa', laps: 10, webOpened: true })).toBeUndefined();
  });
});
