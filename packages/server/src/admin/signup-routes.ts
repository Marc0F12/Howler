import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { cleanSignupSettings, type SignupQueueDto, type SignupRequestDto, type SignupStateDto } from '@howler/shared';
import { resolveSteamProfile } from '../core/steam-profile';
import type { AdminDeps } from './admin-routes';
import type { RouteKit } from './route-kit';

/** Inscripción pública a campeonatos: ajustes, solicitudes pendientes y su aprobación (solo el panel). */
export function registerSignupAdminRoutes(app: FastifyInstance, d: AdminDeps, { fail, body, guard }: RouteKit) {
  const ids = z.object({ id: z.coerce.number().int().positive(), sid: z.coerce.number().int().positive().optional() });
  const p = (req: unknown) => ids.parse((req as { params: unknown }).params);
  const state = (id: number): SignupStateDto => ({ settings: d.repo.signups.settings(id), requests: d.repo.signups.list(id), cars: d.repo.signups.carsOf(id) });
  /** Rol de una cuenta remota (null = el propio PC, que es administrador). */
  const roleOf = (req: unknown) => {
    if (!d.auth || !d.auth.isRemote(req as never)) return null;
    const who = d.auth.caller(req as never);
    return who.kind === 'remote' ? who.account?.role ?? 'viewer' : null;
  };
  const moderator = (req: unknown) => roleOf(req) === 'moderator';
  const modDenied = (id: number) => !d.repo.signups.settings(id).moderatorsApprove;
  const noEmail = (r: SignupRequestDto): SignupRequestDto => ({ ...r, email: '' });

  // Cola de solicitudes de todos los campeonatos (pestaña «Inscripciones»). Un moderador solo ve los campeonatos que le dejan
  // aprobar, y nunca los correos.
  app.get('/admin/api/signups', async (req, reply) => {
    const role = roleOf(req);
    // «Solo ver» no ve inscripciones (hay datos personales); el moderador, solo las que le dejan aprobar.
    if (role === 'viewer') return fail(reply, new Error('Tu cuenta no puede hacer esto.'), 403);
    const mod = role === 'moderator';
    const championships: SignupQueueDto['championships'] = [];
    for (const c of d.repo.championships.list(true)) {
      if (c.sharedFrom) continue;
      const s = d.repo.signups.settings(c.id);
      if (!s.enabled && d.repo.signups.pendingCount(c.id) === 0) continue;
      if (mod && !s.moderatorsApprove) continue;
      const requests = d.repo.signups.list(c.id).filter((r) => r.status === 'pending');
      championships.push({
        id: c.id, name: c.name, teams: d.repo.signups.teams(c.id), cars: d.repo.signups.carsOf(c.id),
        autoApprove: s.autoApprove, requests: mod ? requests.map(noEmail) : requests,
      });
    }
    return { championships } satisfies SignupQueueDto;
  });

  app.get('/admin/api/championships/:id/signups', async (req, reply) => {
    const { id } = p(req);
    return d.repo.championships.get(id) ? state(id) : fail(reply, new Error('Ese campeonato no existe.'), 404);
  });
  app.put('/admin/api/championships/:id/signup', guard(async (req, reply) => {
    const { id } = p(req);
    const b = body(z.object({
      enabled: z.boolean(), askEmail: z.boolean(), askTeam: z.boolean(), askCar: z.boolean(), questions: z.array(z.string().max(300)).max(10), info: z.string().max(2000),
      notifyDiscord: z.boolean().default(false), autoApprove: z.boolean().default(false), moderatorsApprove: z.boolean().default(false),
    }), req);
    if (!d.repo.signups.setSettings(id, cleanSignupSettings(b))) return fail(reply, new Error('Ese campeonato no existe.'), 404);
    return reply.send(state(id));
  }));
  app.post('/admin/api/championships/:id/signups/:sid/approve', guard(async (req, reply) => {
    const { id, sid } = p(req);
    if (moderator(req) && modDenied(id)) return fail(reply, new Error('En este campeonato solo el administrador aprueba las inscripciones.'), 403);
    const b = body(z.object({ teamId: z.number().int().positive().nullable().default(null), car: z.string().max(100).nullable().default(null) }), req);
    const r = d.repo.signups.get(id, sid!);
    if (!r) return fail(reply, new Error('Esa solicitud no existe.'), 404);
    if (r.status === 'approved') return fail(reply, new Error('Esa solicitud ya está aprobada.'));
    // Aquí sí se consulta a Steam (acción del organizador): saca el SteamID del enlace y comprueba que el perfil existe
    const prof = await resolveSteamProfile(r.steam);
    const driver = d.repo.findOrCreateDriver(prof.steamId, r.name);
    d.repo.signups.approve(id, sid!, { driverId: driver.id, teamId: b.teamId, car: b.car });
    d.onLapsChanged();
    return reply.send(state(id));
  }));
  app.post('/admin/api/championships/:id/signups/:sid/reject', guard(async (req, reply) => {
    const { id, sid } = p(req);
    if (moderator(req) && modDenied(id)) return fail(reply, new Error('En este campeonato solo el administrador aprueba las inscripciones.'), 403);
    if (!d.repo.signups.reject(id, sid!)) return fail(reply, new Error('Esa solicitud no existe.'), 404);
    return reply.send(state(id));
  }));
  app.delete('/admin/api/championships/:id/signups/:sid', guard(async (req, reply) => {
    const { id, sid } = p(req);
    if (!d.repo.signups.remove(id, sid!)) return fail(reply, new Error('Esa solicitud no existe.'), 404);
    return reply.send(state(id));
  }));
  app.get('/admin/api/championships/:id/signups.csv', async (req, reply) => {
    const { id } = p(req);
    if (!d.repo.championships.get(id)) return fail(reply, new Error('Ese campeonato no existe.'), 404);
    return reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="inscripciones-${id}.csv"`).send(d.repo.signups.csv(id));
  });
}
