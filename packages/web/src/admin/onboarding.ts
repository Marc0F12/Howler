import { t } from '../i18n';

/**
 * «Primeros pasos» del panel: lista de lo que hay que hacer para montar el primer servidor. Cada paso se marca solo mirando el
 * estado real (carpeta encontrada, coches en la lista, servidor arrancado, primera vuelta…) o, si no hay forma de saberlo,
 * cuando se ha visitado su pantalla. Lógica pura: la tarjeta (`FirstSteps.tsx`) solo la dibuja.
 */

export type StepId = 'dir' | 'cars' | 'session' | 'sheet' | 'start' | 'lap' | 'web';

export interface OnboardingFacts {
  dirOk: boolean;
  hasPlugin: boolean;
  cars: number;
  track: string;
  laps: number;
  /** Pestañas del panel ya visitadas. */
  visited: string[];
  /** Se ha visto el servidor en marcha alguna vez. */
  ranOnce: boolean;
  webOpened: boolean;
}

export interface Step {
  id: StepId;
  title: string;
  why: string;
  done: boolean;
  /** Aviso extra cuando el paso no se puede completar aún (p. ej. falta el plugin). */
  note?: string;
  /** Dónde se hace: grupo y pestaña del panel, y el elemento a resaltar (`data-guide`). */
  go?: { group: string; tab: string; guide: string };
  /** Acción especial en lugar de ir a una pestaña. */
  action?: 'open-web';
}

export function onboardingSteps(f: OnboardingFacts): Step[] {
  const seen = (tab: string) => f.visited.includes(tab);
  // Con vueltas guardadas el servidor ya funcionó: lo de prepararlo está hecho, aunque no se pasara por cada pantalla.
  const ran = f.laps > 0 || f.ranOnce;
  return [
    {
      id: 'dir', title: t('Encuentra tu servidor de Assetto Corsa'), done: f.dirOk && f.hasPlugin,
      why: t('Howler necesita saber en qué carpeta está tu servidor (la que tiene AssettoServer y la carpeta presets).'),
      note: f.dirOk && !f.hasPlugin ? t('Falta el plugin de Howler en esa carpeta: vuelve a ejecutar el instalador de Howler y elige este servidor.') : undefined,
      go: { group: 'system', tab: 'general', guide: 'server-dir' },
    },
    {
      id: 'cars', title: t('Elige el circuito y los coches'), done: f.cars > 0 && f.track !== '',
      why: t('Qué circuito se corre y cuántas plazas hay de cada coche (con su skin).'),
      go: { group: 'prepare', tab: 'cars', guide: 'cars' },
    },
    {
      id: 'session', title: t('Ajusta la sesión'), done: ran || seen('session'),
      why: t('Práctica, clasificación y carrera, su duración, ayudas, neumáticos y daños. Lo de serie ya funciona: cámbialo si quieres.'),
      go: { group: 'prepare', tab: 'session', guide: 'sessions' },
    },
    {
      id: 'sheet', title: t('Ponle nombre a tu servidor'), done: ran || seen('sheet'),
      why: t('El nombre y la descripción que ven los jugadores en Content Manager al buscar servidores.'),
      go: { group: 'prepare', tab: 'sheet', guide: 'sheet' },
    },
    {
      id: 'start', title: t('Arranca el servidor'), done: ran,
      why: t('Con «Arrancar» Howler enciende el servidor y te avisa si algo impide que arranque, con el arreglo.'),
      go: { group: 'server', tab: 'server', guide: 'start' },
    },
    {
      id: 'lap', title: t('Entra y da una vuelta'), done: f.laps > 0,
      why: t('Abre Assetto Corsa o Content Manager, busca tu servidor y conéctate. Al cruzar la meta la vuelta sale en el panel y en la web.'),
      go: { group: 'server', tab: 'server', guide: 'start' },
    },
    {
      id: 'web', title: t('Mira tu web'), done: f.webOpened,
      why: t('Tiempos, récords y pilotos para tu comunidad. Para que la vean desde fuera, abre el puerto de la web (lo explica el manual).'),
      action: 'open-web',
    },
  ];
}

/** Extras que no hacen falta para empezar (sin marca de hecho). */
export const ONBOARDING_EXTRAS: { title: string; group: string; tab: string }[] = [
  { title: t('Avisos en Discord'), group: 'community', tab: 'discord' },
  { title: t('Colores y disposición de la web'), group: 'community', tab: 'appearance' },
  { title: t('Qué vueltas valen'), group: 'competition', tab: 'rules' },
  { title: t('Un campeonato'), group: 'competition', tab: 'championships' },
  { title: t('Acceso desde otro equipo'), group: 'system', tab: 'accounts' },
];

const STORE = 'howler.onboarding';
/** `hidden` = recogida (queda un botón para abrirla); `skipped` = saltada del todo (se vuelve a activar en Sistema → General). */
export interface OnboardingStore { hidden: boolean; skipped: boolean; visited: string[]; ranOnce: boolean; webOpened: boolean }
const EMPTY: OnboardingStore = { hidden: false, skipped: false, visited: [], ranOnce: false, webOpened: false };

export function readOnboarding(): OnboardingStore | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const j = JSON.parse(raw) as Partial<OnboardingStore>;
    return { hidden: j.hidden === true, skipped: j.skipped === true, visited: Array.isArray(j.visited) ? j.visited.filter((x) => typeof x === 'string').slice(0, 50) : [], ranOnce: j.ranOnce === true, webOpened: j.webOpened === true };
  } catch { return null; }
}

export function writeOnboarding(patch: Partial<OnboardingStore>): OnboardingStore {
  const next = { ...(readOnboarding() ?? EMPTY), ...patch };
  try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new Event('howler-onboarding'));
  return next;
}

/** Apunta que se ha visitado una pestaña (lo llama el panel al cambiar de pestaña). */
export function noteVisited(tab: string): void {
  const cur = readOnboarding() ?? EMPTY;
  if (!cur.visited.includes(tab)) writeOnboarding({ visited: [...cur.visited, tab] });
}

/** Resalta un momento el elemento `data-guide` de la pantalla a la que se acaba de ir, para que se vea dónde tocar. */
export function highlightGuide(guide: string, tries = 10): void {
  const el = document.querySelector<HTMLElement>(`[data-guide="${guide}"]`);
  if (!el) { if (tries > 0) window.setTimeout(() => highlightGuide(guide, tries - 1), 150); return; }
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  el.classList.remove('guide-hl');
  void el.offsetWidth; // vuelve a lanzar la animación si ya estaba
  el.classList.add('guide-hl');
  window.setTimeout(() => el.classList.remove('guide-hl'), 4000);
}
