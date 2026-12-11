import { useEffect, useState } from 'react';
import type { AdminStateDto } from '@howler/shared';
import { t } from '../i18n';
import { Icon } from '../components/Icon';
import { adminApi } from './adminApi';
import { ConfirmButton } from './ui';
import { useLive } from '../api';
import { highlightGuide, ONBOARDING_EXTRAS, onboardingSteps, readOnboarding, writeOnboarding, type OnboardingStore, type Step } from './onboarding';

/**
 * Tarjeta «Primeros pasos» arriba del panel: qué falta para tener el primer servidor en marcha, en orden. Cada paso lleva a su
 * pantalla y resalta dónde tocar. Se oculta con un clic y se vuelve a abrir desde el botón «Primeros pasos».
 */
export function FirstSteps({ state, onGo }: { state: AdminStateDto; onGo: (group: string, tab: string) => void }) {
  const [store, setStore] = useState<OnboardingStore | null>(readOnboarding);
  const [list, setList] = useState<{ cars: number; track: string } | null>(null);
  const running = state.server.state === 'running';

  useEffect(() => {
    const sync = () => setStore(readOnboarding());
    window.addEventListener('howler-onboarding', sync);
    return () => window.removeEventListener('howler-onboarding', sync);
  }, []);
  useEffect(() => {
    if (!state.check.ok) { setList({ cars: 0, track: '' }); return; }
    adminApi.entryList().then((l) => setList({ cars: l.slots.filter((s) => !s.spectator).length, track: l.track }), () => setList({ cars: 0, track: '' }));
  }, [state.check.ok, state.settings.server.preset]);
  // La primera vuelta se marca en cuanto llega, sin recargar
  const lapsLive = useLive(() => adminApi.laps(1).catch(() => []), [], (e) => e.type === 'lap');
  const laps = lapsLive.data ? lapsLive.data.length : null;
  useEffect(() => { if (running && !store?.ranOnce) setStore(writeOnboarding({ ranOnce: true })); }, [running, store?.ranOnce]);
  // Quien ya tiene vueltas guardadas (instalación vieja) no necesita la guía: arranca oculta, pero se puede abrir.
  useEffect(() => { if (store === null && laps !== null && laps > 0) setStore(writeOnboarding({ hidden: true })); }, [store, laps]);

  if (!list || laps === null) return null;
  const cur = store ?? { hidden: false, skipped: false, visited: [], ranOnce: false, webOpened: false };
  if (cur.skipped) return null;
  const steps = onboardingSteps({
    dirOk: state.check.ok, hasPlugin: state.check.hasPlugin, cars: list.cars, track: list.track, laps,
    visited: cur.visited, ranOnce: cur.ranOnce || running, webOpened: cur.webOpened,
  });
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);

  if (cur.hidden) {
    return (
      <div className="fs-reopen">
        <button type="button" className="btn small" onClick={() => setStore(writeOnboarding({ hidden: false }))}>
          <Icon name="finish" size={16} />{next ? t('Primeros pasos ({done} de {n})', { done, n: steps.length }) : t('Primeros pasos')}
        </button>
      </div>
    );
  }

  const act = (s: Step) => {
    if (s.action === 'open-web') {
      void adminApi.openWeb();
      setStore(writeOnboarding({ webOpened: true }));
      return;
    }
    if (s.go) { onGo(s.go.group, s.go.tab); highlightGuide(s.go.guide); }
  };

  return (
    <section className="fs" aria-labelledby="fs-title">
      <header className="fs-head">
        <h2 id="fs-title">{next ? t('Primeros pasos') : t('¡Tu servidor está listo!')}</h2>
        <span className="fs-count" aria-label={t('{done} de {n} pasos hechos', { done, n: steps.length })}>{done}/{steps.length}</span>
        <div className="fs-bar" aria-hidden="true"><span style={{ width: `${(done / steps.length) * 100}%` }} /></div>
        <button type="button" className="btn small" title={t('La recoge; queda un botón para volver a abrirla')} onClick={() => setStore(writeOnboarding({ hidden: true }))}>{t('Ocultar')}</button>
        <ConfirmButton small label={t('Saltar')} confirmLabel={t('¿Saltar la guía? Se vuelve a activar en Sistema → General')} onConfirm={() => setStore(writeOnboarding({ skipped: true }))} />
      </header>
      <ol className="fs-list">
        {steps.map((s, i) => {
          const isNext = s === next;
          return (
            <li key={s.id} className={`fs-step${s.done ? ' done' : ''}${isNext ? ' next' : ''}`}>
              <span className="fs-mark" aria-hidden="true">{s.done ? <Icon name="lap-valid" size={18} /> : i + 1}</span>
              <div className="fs-text">
                <span className="fs-title">{s.title}{s.done && <span className="sr-only"> ({t('hecho')})</span>}</span>
                {isNext && <p className="fs-why">{s.why}</p>}
                {isNext && s.note && <p className="warn-text">{s.note}</p>}
              </div>
              {(isNext || !s.done) && (
                <button type="button" className={`btn small${isNext ? ' primary' : ''}`} onClick={() => act(s)}>
                  {s.action === 'open-web' ? t('Abrir la web') : isNext ? t('Hacerlo ahora') : t('Ir')}
                </button>
              )}
              {s.done && s.go && <button type="button" className="btn small fs-again" onClick={() => act(s)}>{t('Ver')}</button>}
            </li>
          );
        })}
      </ol>
      {!next && (
        <div className="fs-extras">
          <p className="muted">{t('Cuando quieras, más cosas que puedes montar:')}</p>
          <div className="row">
            {ONBOARDING_EXTRAS.map((x) => <button key={x.tab} type="button" className="btn small" onClick={() => onGo(x.group, x.tab)}>{x.title}</button>)}
          </div>
        </div>
      )}
    </section>
  );
}
