import { useEffect, useState } from 'react';
import { parseCoordText, worldKey, type WorldMapAdminDto, type WorldSuggestionDto } from '@howler/shared';
import { adminGet, adminPost, adminPut } from './adminApi';
import { Card, Notice, useNotice } from './ui';
import { useContentNames } from '../content';
import { LocationPicker } from './LocationPicker';
import { t } from '../i18n';

type Manual = Record<string, { lat: number; lon: number }>;

/** Ojo abierto (se ve en el mapa) o tachado (oculto). Solo dibujo: el botón que lo envuelve lleva el nombre accesible. */
function Eye({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

/** Mapa del mundo: permitir satélite y calles, ocultar circuitos y ubicar a mano los que no traen coordenadas. */
export function WorldMapCard() {
  const [state, setState] = useState<WorldMapAdminDto | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [found, setFound] = useState<Record<string, WorldSuggestionDto>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ track: string; layout: string; at: { lat: number; lon: number } | null } | null>(null);
  const { notice, show } = useNotice();
  const { trackName } = useContentNames();
  useEffect(() => { adminGet<WorldMapAdminDto>('/admin/api/world-map').then(setState).catch((e: Error) => show(false, e.message)); }, []);
  if (!state) return <Card title={t('Mapa del mundo')}><Notice notice={notice} /></Card>;

  /** Lo guardado a mano ahora mismo. */
  const manualNow = (): Manual => Object.fromEntries(state.played.filter((p) => p.source === 'manual' && p.lat != null && p.lon != null).map((p) => [worldKey(p.track, p.layout), { lat: p.lat!, lon: p.lon! }]));
  const hiddenNow = (): string[] => state.played.filter((p) => p.hidden).map((p) => worldKey(p.track, p.layout));
  /** Guarda un cambio; lo que no se cambia se queda como está. */
  const save = async (patch: { online?: boolean; manual?: Manual; hidden?: string[] }) => {
    try { setState(await adminPut<WorldMapAdminDto>('/admin/api/world-map', { online: state.online, manual: manualNow(), hidden: hiddenNow(), ...patch })); show(true, t('Guardado.')); } catch (e) { show(false, (e as Error).message); }
  };
  const toggleHidden = (track: string, layout: string, hide: boolean) => {
    const key = worldKey(track, layout);
    void save({ hidden: hide ? [...hiddenNow(), key] : hiddenNow().filter((k) => k !== key) });
  };
  const place = (key: string, track: string, layout: string) => {
    const c = parseCoordText(drafts[key] ?? '');
    if (!c) { show(false, t('No entiendo esas coordenadas. Prueba con «41.57, 2.26» (latitud y longitud, como las da Google Maps).')); return; }
    void save({ manual: { ...manualNow(), [worldKey(track, layout)]: c } }).then(() => setDrafts((d) => ({ ...d, [key]: '' })));
  };
  const search = async (track: string, layout: string) => {
    const key = worldKey(track, layout);
    setBusy(key);
    try { const r = await adminPost<WorldSuggestionDto>('/admin/api/world-map/search', { track, layout }); setFound((f) => ({ ...f, [key]: r })); if (r.error) show(false, r.error); } catch (e) { show(false, (e as Error).message); }
    setBusy(null);
  };
  const searchMissing = async () => {
    for (const p of state.played.filter((x) => x.source === null && !x.hidden)) { await search(p.track, p.layout); }
  };
  const use = (track: string, layout: string, c: { lat: number; lon: number }) => {
    void save({ manual: { ...manualNow(), [worldKey(track, layout)]: { lat: c.lat, lon: c.lon } } }).then(() => setFound((f) => { const n = { ...f }; delete n[worldKey(track, layout)]; return n; }));
  };
  const useAllFirst = () => {
    const m = manualNow();
    for (const f of Object.values(found)) if (f.candidates[0] && !f.approx) m[worldKey(f.track, f.layout)] = { lat: f.candidates[0].lat, lon: f.candidates[0].lon };
    void save({ manual: m }).then(() => setFound({}));
  };
  const savePicked = (lat: number, lon: number) => {
    if (!picker) return;
    use(picker.track, picker.layout, { lat, lon });
    setPicker(null);
  };
  const unplace = (track: string, layout: string) => {
    const m = manualNow();
    delete m[worldKey(track, layout)];
    void save({ manual: m });
  };
  const writeFile = async (track: string, layout: string) => {
    try { setState(await adminPost<WorldMapAdminDto>('/admin/api/world-map/write-file', { track, layout })); show(true, t('Escrito en el archivo del circuito. Queda una copia con la extensión .howler-prev.')); } catch (e) { show(false, (e as Error).message); }
  };
  const pendingFile = state.played.filter((p) => p.source === 'manual' && !p.inFile && p.canWrite);

  return (
    <Card title={t('Mapa del mundo')}>
      <p className="hint">{t('La web enseña dónde está cada circuito jugado, con sus 3 mejores tiempos. Los circuitos salen en su sitio si su ficha trae coordenadas; los demás puedes ubicarlos a mano aquí.')}</p>
      <label className="check">
        <input type="checkbox" checked={state.online} onChange={(e) => void save({ online: e.target.checked })} />
        {t('Permitir mapas de satélite y de calles')}
      </label>
      <p className="hint">{t('Sin esto la web usa un mapa vectorial incluido en Howler, que funciona sin internet y sin contactar con nadie. Con esto activado, el visitante puede cambiar a satélite (Esri) o calles (OpenStreetMap): su navegador descargará esos mapas de esos servicios, que verán su dirección de internet y la dirección de tu web. Úsalo con moderación: son servicios gratuitos de terceros.')}</p>
      <h4>{t('Circuitos jugados')}</h4>
      <p className="hint">{t('El ojo de la izquierda oculta un circuito del mapa (por ejemplo uno inventado o de pruebas): sigue en Howler, solo no sale en el mapa. Se busca por nombre en OpenStreetMap (Nominatim): el nombre del circuito se envía a ese servicio desde tu PC, no desde el visitante. Revisa que el sitio sea el correcto antes de usarlo.')}</p>
      <div className="row">
        <button type="button" className="btn small" disabled={busy !== null || !state.played.some((p) => p.source === null && !p.hidden)} onClick={() => void searchMissing()}>{busy ? t('Buscando…') : t('Buscar los que faltan')}</button>{' '}
        {Object.values(found).some((f) => f.candidates.length > 0 && !f.approx) && <button type="button" className="btn small primary" onClick={useAllFirst}>{t('Usar la primera sugerencia de los seguros')}</button>}
      </div>
      {pendingFile.length > 0 && (
        <p className="hint">{t('Las ubicaciones a mano solo viven en Howler. Con «Guardar en el circuito» se escriben también en el archivo ui_track.json del circuito (con copia de seguridad), y así viajan con él: las verá Content Manager y quien reciba el circuito de tu servidor.')}</p>
      )}
      {state.played.length === 0 ? <p className="muted">{t('Todavía no hay circuitos jugados.')}</p> : (
        <table className="timing world-admin">
          <thead><tr><th aria-label={t('Mostrar en el mapa')} /><th>{t('Circuito')}</th><th>{t('Ubicación')}</th><th>{t('Ubicar a mano')}</th></tr></thead>
          <tbody>
            {state.played.map((p) => {
              const key = worldKey(p.track, p.layout);
              const name = trackName(p.track, p.layout);
              return (
                <tr key={key} className={p.hidden ? 'world-off' : ''}>
                  <td>
                    <button type="button" className="world-eye" aria-pressed={p.hidden} title={p.hidden ? t('Oculto en el mapa. Pulsa para mostrarlo.') : t('Se ve en el mapa. Pulsa para ocultarlo.')} aria-label={p.hidden ? t('Mostrar {name} en el mapa', { name }) : t('Ocultar {name} del mapa', { name })} onClick={() => toggleHidden(p.track, p.layout, !p.hidden)}><Eye off={p.hidden} /></button>
                  </td>
                  <td>{name}{p.hidden && <span className="muted"> · {t('oculto')}</span>}</td>
                  <td>
                    {p.lat == null ? <span className="muted">{t('Sin ubicación: no sale en el mapa')}</span> : <span className="num">{p.lat.toFixed(3)}, {p.lon!.toFixed(3)} <span className="muted">· {p.source === 'manual' ? (p.inFile ? t('a mano, guardada en el circuito') : t('a mano')) : t('de su ficha')}</span></span>}
                    {p.source === 'manual' && !p.inFile && p.canWrite && <> <button type="button" className="btn small" onClick={() => void writeFile(p.track, p.layout)}>{t('Guardar en el circuito')}</button></>}
                  </td>
                  <td>
                    <button type="button" className="btn small" disabled={busy !== null} onClick={() => void search(p.track, p.layout)}>{busy === key ? t('Buscando…') : t('Buscar ubicación')}</button>{' '}
                    <button type="button" className="btn small" onClick={() => setPicker({ track: p.track, layout: p.layout, at: p.lat != null ? { lat: p.lat, lon: p.lon! } : null })}>{p.lat != null ? t('Corregir en el mapa') : t('Ubicar en el mapa')}</button>{' '}
                    <input type="text" value={drafts[key] ?? ''} placeholder="41.57, 2.26" aria-label={t('Coordenadas de {name}', { name })} onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') place(key, p.track, p.layout); }} />{' '}
                    <button type="button" className="btn small" disabled={!(drafts[key] ?? '').trim()} onClick={() => place(key, p.track, p.layout)}>{t('Guardar')}</button>
                    {p.source === 'manual' && <> <button type="button" className="btn small" onClick={() => unplace(p.track, p.layout)}>{t('Quitar ubicación manual')}</button></>}
                    {found[key] && (found[key]!.candidates.length === 0 ? (!found[key]!.error && <p className="muted">{t('No he encontrado ningún sitio con ese nombre. Búscalo en un mapa y escribe las coordenadas.')}</p>) : (
                      <ul className="world-found">
                        {found[key]!.approx && <li className="muted">{t('No he encontrado el circuito con seguridad: estos sitios solo coinciden con el nombre o la ciudad. Revisa bien antes de usar uno.')}</li>}
                        {found[key]!.candidates.map((c) => <li key={`${c.lat},${c.lon}`}><button type="button" className="btn small" onClick={() => use(p.track, p.layout, c)}>{t('Usar')}</button> <button type="button" className="btn small" onClick={() => setPicker({ track: p.track, layout: p.layout, at: c })}>{t('Ver en el mapa')}</button> <span className="num">{c.lat.toFixed(3)}, {c.lon.toFixed(3)}</span> <span className="muted">{c.label}</span></li>)}
                      </ul>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {picker && <LocationPicker name={trackName(picker.track, picker.layout)} initial={picker.at} onSave={savePicked} onClose={() => setPicker(null)} />}
      <Notice notice={notice} />
    </Card>
  );
}
