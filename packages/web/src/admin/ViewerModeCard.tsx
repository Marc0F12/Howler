import { useState } from 'react';
import { t } from '../i18n';
import { adminPost } from './adminApi';
import { Card, ConfirmButton, Notice, useNotice } from './ui';

/**
 * Modo espectador (web 24/7): un Howler en un equipo siempre encendido (VPS, NAS, Raspberry, Docker) que solo sirve la web con lo
 * que le manda el Howler principal por MultiHowler. Se cambia aquí y vale al reiniciar Howler.
 */
export function ViewerModeCard({ mode, next, fromEnv }: { mode: 'full' | 'viewer'; next: 'full' | 'viewer'; fromEnv: boolean }) {
  const { notice, run } = useNotice();
  const [saved, setSaved] = useState(next);
  const viewer = saved === 'viewer';
  const change = (next: 'full' | 'viewer') => run(async () => {
    await adminPost('/admin/api/settings/mode', { mode: next });
    setSaved(next);
    return { ok: true, reply: t('Reinicia Howler para que el cambio se aplique.') };
  }, t('Guardado'));

  return (
    <Card title={t('Web siempre encendida (modo espectador)')}>
      <p className="hint">
        {t('Para que tu web siga abierta aunque apagues tu PC: instala otro Howler en un equipo que esté siempre encendido (un VPS, un NAS, una Raspberry o Docker) y ponlo en modo espectador. Ese Howler no gestiona ningún servidor de AC: solo enseña los tiempos que le manda tu Howler principal.')}
      </p>
      <ol className="howto-steps">
        <li>{t('En el equipo siempre encendido: instala Howler (en Linux o Docker con HOWLER_MODE=viewer) y activa aquí el modo espectador.')}</li>
        <li>{t('Abre en ese equipo el puerto de la web (8420 de serie) para que lo vean tus pilotos y tu Howler principal.')}</li>
        <li>{t('En tu Howler principal: Comunidad y web → MultiHowler → «Vincular con otro Howler» con la invitación del espectador, marcando «dar». En el espectador, aprueba la solicitud marcando «recibir».')}</li>
        <li>{t('Listo: cada minuto que tu Howler esté encendido, y justo antes de apagarse, manda las vueltas nuevas. Lo en directo (mapa y torre) solo se ve mientras tu Howler principal está encendido y en su propia web.')}</li>
      </ol>
      <p>
        <strong>{mode === 'viewer' ? t('Este Howler está en modo espectador.') : t('Este Howler está en modo normal (escucha a tu servidor de AC).')}</strong>
        {saved !== mode && <span className="muted"> {t('(cambiará al reiniciar Howler)')}</span>}
      </p>
      {fromEnv && <p className="hint">{t('El modo lo fija la variable HOWLER_MODE (por ejemplo en docker-compose.yml): cámbialo allí.')}</p>}
      <div className="row">
        {fromEnv ? null : viewer
          ? <button type="button" className="btn small" onClick={() => change('full')}>{t('Volver al modo normal')}</button>
          : <ConfirmButton label={t('Activar el modo espectador')} confirmLabel={t('¿Seguro? Dejará de escuchar al servidor de AC')} onConfirm={() => change('viewer')} />}
      </div>
      <Notice notice={notice} />
    </Card>
  );
}
