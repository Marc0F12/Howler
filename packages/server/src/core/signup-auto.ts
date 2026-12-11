import type { Bus } from './bus';
import type { Repository } from '../db/repository';

/**
 * «Campeonato abierto»: las solicitudes de inscripción se aprueban solas. Se hace FUERA de la petición pública, de una en una
 * y con una pausa entre ellas, porque aprobar consulta el perfil de Steam (la ruta pública nunca habla con Steam). Si el perfil
 * no se puede comprobar, la solicitud se queda pendiente para que la revise el organizador.
 */
export function startSignupAutoApprove(o: {
  bus: Bus; repo: Repository;
  resolve: (link: string) => Promise<{ steamId: string }>;
  onApproved?: () => void;
  gapMs?: number;
  log?: (m: string) => void;
}): { drain: () => Promise<void>; stop: () => void } {
  const gap = o.gapMs ?? 2000;
  const failed = new Set<number>(); // no reintentar en bucle la misma solicitud (se vuelve a intentar al reiniciar Howler)
  let running: Promise<void> | null = null;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const drain = (): Promise<void> => {
    if (running) return running;
    running = (async () => {
      for (;;) {
        const next = o.repo.signups.autoPending().find((p) => !failed.has(p.sid));
        if (!next) break;
        try {
          const prof = await o.resolve(next.steam);
          // Mientras se consultaba a Steam el organizador pudo rechazarla o quitar «campeonato abierto»: entonces no se toca.
          if (o.repo.signups.get(next.cid, next.sid)?.status !== 'pending' || !o.repo.signups.settings(next.cid).autoApprove) continue;
          const driver = o.repo.findOrCreateDriver(prof.steamId, next.name);
          const cars = o.repo.signups.carsOf(next.cid);
          o.repo.signups.approve(next.cid, next.sid, { driverId: driver.id, teamId: o.repo.signups.teamByName(next.cid, next.team), car: cars.includes(next.car) ? next.car : null });
          o.onApproved?.();
        } catch (e) {
          failed.add(next.sid);
          o.log?.(`[howler] inscripción ${next.sid} sin aprobar sola: ${(e as Error).message}`);
        }
        if (gap > 0) await wait(gap);
      }
    })().finally(() => { running = null; });
    return running;
  };

  const off = o.bus.on((e) => { if (e.type === 'signup') void drain(); });
  void drain(); // las que quedaron de antes de reiniciar
  return { drain, stop: off };
}
