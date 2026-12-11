import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { Card } from './ui';
import { readOnboarding, writeOnboarding } from './onboarding';

/** Sistema → General: volver a enseñar la guía «Primeros pasos» después de saltarla u ocultarla. */
export function FirstStepsSetting() {
  const [store, setStore] = useState(readOnboarding);
  useEffect(() => {
    const sync = () => setStore(readOnboarding());
    window.addEventListener('howler-onboarding', sync);
    return () => window.removeEventListener('howler-onboarding', sync);
  }, []);
  const shown = !store?.skipped && !store?.hidden;
  return (
    <Card title={t('Guía de primeros pasos')}>
      <p className="hint">{t('La lista que sale arriba del panel con lo que falta para montar tu primer servidor. Se guarda en este navegador.')}</p>
      <p><strong>{store?.skipped ? t('Saltada: no se enseña.') : store?.hidden ? t('Oculta: se abre con el botón «Primeros pasos».') : t('Se enseña arriba del panel.')}</strong></p>
      {!shown && (
        <div className="row">
          <button type="button" className="btn small" onClick={() => setStore(writeOnboarding({ skipped: false, hidden: false }))}>{t('Volver a mostrar la guía')}</button>
        </div>
      )}
    </Card>
  );
}
