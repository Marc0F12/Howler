import { describe, expect, it } from 'vitest';
import { DEFAULT_SIGNUP_SETTINGS, SCORING_PRESETS } from '@howler/shared';
import { Bus } from './bus';
import { openDatabase } from '../db/database';
import { Repository } from '../db/repository';
import { startSignupAutoApprove } from './signup-auto';

function setup(extra: Partial<typeof DEFAULT_SIGNUP_SETTINGS>) {
  const repo = new Repository(openDatabase(':memory:'));
  const id = repo.championships.save(null, {
    name: 'Copa', format: 'teams', status: 'active', scoring: SCORING_PRESETS.f1!.config,
    teams: [{ key: 'r', name: 'Rojos', color: '#ff0000' }], entries: [], rounds: [{ track: 'monza', cars: ['mx5'] }],
  });
  repo.signups.setSettings(id, { ...DEFAULT_SIGNUP_SETTINGS, enabled: true, askTeam: true, askCar: true, ...extra });
  return { repo, id };
}
const ana = { name: 'Ana', steam: 'https://steamcommunity.com/profiles/76561198000000001', team: 'rojos', car: 'mx5', email: '', answers: [] };

describe('campeonato abierto (inscripciones que se aprueban solas)', () => {
  it('aprueba con el equipo por nombre y el coche, y solo si está activado', async () => {
    const { repo, id } = setup({ autoApprove: true });
    repo.signups.submit(id, ana, []);
    const bus = new Bus();
    const auto = startSignupAutoApprove({ bus, repo, gapMs: 0, resolve: async () => ({ steamId: '76561198000000001' }) });
    await auto.drain();
    auto.stop();
    const r = repo.signups.list(id)[0]!;
    expect(r.status).toBe('approved');
    const c = repo.championships.get(id)!;
    expect(c.entries).toHaveLength(1);
    expect(c.entries[0]!.teamId).toBe(c.teams[0]!.id);
  });
  it('sin la opción, o si Steam falla, la solicitud se queda pendiente', async () => {
    const off = setup({});
    off.repo.signups.submit(off.id, ana, []);
    const a = startSignupAutoApprove({ bus: new Bus(), repo: off.repo, gapMs: 0, resolve: async () => ({ steamId: '1' }) });
    await a.drain(); a.stop();
    expect(off.repo.signups.list(off.id)[0]!.status).toBe('pending');

    const bad = setup({ autoApprove: true });
    bad.repo.signups.submit(bad.id, ana, []);
    const b = startSignupAutoApprove({ bus: new Bus(), repo: bad.repo, gapMs: 0, resolve: async () => { throw new Error('perfil privado'); } });
    await b.drain(); b.stop();
    expect(bad.repo.signups.list(bad.id)[0]!.status).toBe('pending');
  });
  it('si el organizador la rechaza mientras se consulta a Steam, no se aprueba', async () => {
    const { repo, id } = setup({ autoApprove: true });
    repo.signups.submit(id, ana, []);
    const sid = repo.signups.list(id)[0]!.id;
    const a = startSignupAutoApprove({ bus: new Bus(), repo, gapMs: 0, resolve: async () => { repo.signups.reject(id, sid); return { steamId: '76561198000000001' }; } });
    await a.drain(); a.stop();
    expect(repo.signups.list(id)[0]!.status).toBe('rejected');
    expect(repo.championships.get(id)!.entries).toHaveLength(0);
  });
  it('el aviso de Discord solo sale si el campeonato lo pide', () => {
    const off = setup({});
    off.repo.signups.submit(off.id, ana, []);
    expect(off.repo.signups.notice(off.id)).toBeNull();
    const on = setup({ notifyDiscord: true });
    on.repo.signups.submit(on.id, ana, []);
    expect(on.repo.signups.notice(on.id)).toEqual({ championship: 'Copa', name: 'Ana', pending: 1 });
  });
});
