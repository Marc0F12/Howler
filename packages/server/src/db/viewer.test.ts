import { describe, expect, it } from 'vitest';
import { openDatabase } from './database';
import { Repository } from './repository';

describe('modo espectador', () => {
  it('el Inicio puede enseñar una sesión copiada de otro Howler; en modo normal solo las propias', () => {
    const repo = new Repository(openDatabase(':memory:'));
    const s = repo.createSession({ track: 'monza', layout: '', name: 'Race', type: 3 });
    const ana = repo.upsertDriver('76561190000000001', 'Ana');
    repo.insertLap({ sessionId: s.id, driverId: ana, track: 'monza', layout: '', car: 'mx5', lapMs: 100_000, sectorsMs: [], cuts: 0, grip: 1, valid: true, invalidReason: null }, []);
    (repo as unknown as { db: { prepare: (q: string) => { run: (...a: unknown[]) => void } } }).db.prepare("UPDATE sessions SET origin = 'otro', origin_id = 1 WHERE id = ?").run(s.id);
    expect(repo.latestSessionWithLaps()).toBeNull();
    expect(repo.latestSessionWithLaps(true)?.id).toBe(s.id);
  });
});
