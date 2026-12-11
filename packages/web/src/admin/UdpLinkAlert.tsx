import type { AdminStateDto } from '@howler/shared';
import { t } from '../i18n';
import { adminApi } from './adminApi';
import { Notice, useNotice } from './ui';

type Link = NonNullable<AdminStateDto['udpLink']>;

/**
 * El servidor de AC está en marcha y el plugin de Howler responde (por eso el panel puede cambiar la hora), pero la
 * sesión, los pilotos y las vueltas no llegan: la web se queda en «Esperando al servidor de AC». Explica la causa que
 * Howler ve en el preset y ofrece corregirla. Ver `plugin-link-cfg.ts`.
 */
export function UdpLinkAlert({ link, preset, listenPort, startedByHowler, onChanged }: { link: Link; preset: string; listenPort: number; startedByHowler: boolean; onChanged: () => void }) {
  const { notice, run } = useNotice();
  const fix = (restart: boolean) => run(async () => { const r = await adminApi.serverFixUdp(restart); onChanged(); return r; },
    restart ? t('Corregido. El servidor se está reiniciando: en unos segundos deberían llegar los datos.') : t('Corregido. Reinicia el servidor desde donde lo arrancaste para que lea los cambios.'));

  if (link.bindError) {
    return (
      <div className="warn car-alert" role="alert">
        <b>{t('Howler no puede escuchar al servidor: su puerto UDP está ocupado.')}</b>
        <p className="hint">{t('Otro programa (stracker, KissMyRank, un plugin de penalizaciones…) está usando ese puerto. Ciérralo y reinicia Howler. Si quieres usar los dos a la vez, deja en el server_cfg.ini el puerto de Howler y añade el del otro programa en Sistema → General → «Compartir con otros plugins de AC».')}</p>
        <p className="hint">{t('Detalle: {msg}', { msg: link.bindError })}</p>
      </div>
    );
  }

  return (
    <div className="warn car-alert" role="alert">
      <b>{t('El servidor está en marcha pero no le manda datos a Howler.')}</b>
      <p className="hint">{t('Las órdenes del panel funcionan porque van por el plugin de Howler, pero la sesión, los pilotos y las vueltas llegan por otro canal (la interfaz UDP de plugins de AssettoServer) y por ahí no llega nada. Por eso la web pone «Esperando al servidor de AC» y no se guardan las vueltas.')}</p>
      {link.issues.length > 0 ? (
        <>
          <p className="hint">{t('En el preset «{preset}» está mal:', { preset: preset || 'cfg' })}</p>
          <ul className="hint">
            {link.issues.map((i) => (
              <li key={i.key}><code>{i.file}</code> · <code>{i.key}</code>: {i.current ?? t('(no está)')} → <b>{i.expected}</b></li>
            ))}
          </ul>
          <div className="actions">
            {startedByHowler
              ? <button type="button" className="btn primary" onClick={() => fix(true)}>{t('Corregir y reiniciar el servidor')}</button>
              : <button type="button" className="btn primary" onClick={() => fix(false)}>{t('Corregir')}</button>}
          </div>
          <p className="hint">{t('Howler lo corrige también cada vez que arranca el servidor. Si lo arrancas desde Content Manager, CM puede volver a cambiarlo al guardar el preset.')}</p>
        </>
      ) : (
        <p className="hint">{t('En el preset «{preset}» que usa Howler todo está bien. Si el servidor se arrancó desde Content Manager con otro preset, revisa en ese preset UDP_PLUGIN_ADDRESS (127.0.0.1:{listen}) y UDP_PLUGIN_LOCAL_PORT en el server_cfg.ini y EnableLegacyPluginInterface: true en el extra_cfg.yml, o elige ese preset en Sistema → General.', { preset: preset || 'cfg', listen: listenPort })}</p>
      )}
      <Notice notice={notice} />
    </div>
  );
}
