import { useEffect, useState } from 'react';
import type { SignupQueueDto } from '@howler/shared';
import { t } from '../i18n';
import { adminApi } from './adminApi';
import { Card, Notice, useNotice } from './ui';
import { PendingRow } from './SignupsCard';
import { Empty } from '../components/Empty';

/**
 * Competición → Inscripciones: las solicitudes pendientes de todos los campeonatos en un solo sitio. Es lo que usan los
 * moderadores (solo ven los campeonatos que les dejan aprobar, y sin correos); los ajustes de cada inscripción siguen en
 * Campeonatos → Gestionar.
 */
export function SignupsSection({ onCount }: { onCount?: (n: number) => void }) {
  const [queue, setQueue] = useState<SignupQueueDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { notice, run } = useNotice();
  const load = () => adminApi.signupQueue().then((q) => { setQueue(q); setError(null); onCount?.(q.championships.reduce((n, c) => n + c.requests.length, 0)); }, (e: Error) => setError(e.message));
  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 20_000);
    return () => window.clearInterval(timer);
  }, []);

  if (error) return <p className="warn">{error}</p>;
  if (!queue) return <p className="empty">{t('Cargando…')}</p>;
  const total = queue.championships.reduce((n, c) => n + c.requests.length, 0);

  return (
    <div className="stack">
      <Notice notice={notice} />
      {queue.championships.length === 0 && (
        <Empty next={t('Se abre en Competición → Campeonatos → Gestionar → «Inscripción pública».')}>{t('Ningún campeonato tiene la inscripción pública abierta.')}</Empty>
      )}
      {queue.championships.length > 0 && total === 0 && <p className="empty">{t('No hay solicitudes pendientes.')}</p>}
      {queue.championships.filter((c) => c.requests.length > 0).map((c) => (
        <Card key={c.id} title={c.name} aside={<span className="badge pending">{t('{n} por revisar', { n: c.requests.length })}</span>}>
          {c.autoApprove && <p className="hint">{t('Campeonato abierto: estas son las que Howler no pudo aprobar solo (perfil de Steam privado o que no existe).')}</p>}
          <ul className="signup-list">
            {c.requests.map((r) => (
              <PendingRow key={r.id} r={r} teams={c.teams} cars={c.cars}
                onApprove={(teamId, car) => run(async () => { await adminApi.approveSignup(c.id, r.id, teamId, car); await load(); return { ok: true }; }, t('{name} ya está inscrito', { name: r.name }))}
                onReject={() => run(async () => { await adminApi.rejectSignup(c.id, r.id); await load(); return { ok: true }; }, t('Solicitud rechazada'))} />
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
