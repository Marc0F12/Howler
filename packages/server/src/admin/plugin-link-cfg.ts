import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { PluginLinkIssueDto } from '@howler/shared';
import { serverCfgPath } from './server-config';

/**
 * Lo que necesita el servidor de AC para mandarle a Howler la sesión, los pilotos, las posiciones y las vueltas
 * (la interfaz UDP de plugins). Si falta, el plugin de Howler sigue vivo (las órdenes del panel funcionan) pero la web
 * se queda en «Esperando al servidor de AC» y no se guarda ninguna vuelta. Content Manager puede vaciar estas claves
 * al guardar un preset, por eso Howler las comprueba y corrige antes de cada arranque.
 */

export interface PluginLinkPorts {
  /** Donde escucha Howler (`acsp.listenPort`): va en UDP_PLUGIN_ADDRESS. */
  listenPort: number;
  /** Donde escucha el servidor (`acsp.serverPort`): va en UDP_PLUGIN_LOCAL_PORT. */
  serverPort: number;
}

export type PluginLinkIssue = PluginLinkIssueDto;

const BOM = '﻿';
const LOCAL_HOSTS = ['127.0.0.1', 'localhost'];

const iniValue = (text: string, key: string) => new RegExp(String.raw`^${key}[ \t]*=[ \t]*(.*?)[ \t]*\r?$`, 'm').exec(text)?.[1] ?? null;
const yamlValue = (text: string) => /^EnableLegacyPluginInterface:[ \t]*([^\s#]*)/m.exec(text)?.[1] ?? null;

function addressOk(value: string | null, port: number): boolean {
  if (!value) return false;
  const m = /^(.+):(\d+)$/.exec(value.trim());
  return !!m && LOCAL_HOSTS.includes(m[1]!.toLowerCase()) && Number(m[2]) === port;
}

/** Qué está mal en el texto de un server_cfg.ini. */
export function serverCfgIssues(text: string, ports: PluginLinkPorts): PluginLinkIssue[] {
  const out: PluginLinkIssue[] = [];
  const addr = iniValue(text, 'UDP_PLUGIN_ADDRESS');
  if (!addressOk(addr, ports.listenPort)) out.push({ file: 'server_cfg.ini', key: 'UDP_PLUGIN_ADDRESS', current: addr || null, expected: `127.0.0.1:${ports.listenPort}` });
  const local = iniValue(text, 'UDP_PLUGIN_LOCAL_PORT');
  if (Number(local) !== ports.serverPort) out.push({ file: 'server_cfg.ini', key: 'UDP_PLUGIN_LOCAL_PORT', current: local || null, expected: String(ports.serverPort) });
  return out;
}

/** Qué está mal en el texto de un extra_cfg.yml. */
export function extraCfgIssues(text: string): PluginLinkIssue[] {
  const v = yamlValue(text);
  return v?.toLowerCase() === 'true' ? [] : [{ file: 'extra_cfg.yml', key: 'EnableLegacyPluginInterface', current: v || null, expected: 'true' }];
}

/** Pone las dos claves del server_cfg.ini (en [SERVER] si faltan), conservando BOM, saltos de línea y el resto. */
export function fixServerCfgText(input: string, ports: PluginLinkPorts): string {
  const hadBom = input.startsWith(BOM);
  let text = hadBom ? input.slice(1) : input;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const set = (key: string, value: string) => {
    const re = new RegExp(String.raw`^(${key}[ \t]*=)(.*?)(\r?)$`, 'm');
    if (re.test(text)) { text = text.replace(re, (_m, k: string, _old: string, cr: string) => `${k}${value}${cr}`); return; }
    const header = /^\[SERVER\][ \t]*\r?\n/im;
    if (!header.test(text)) throw new Error(`server_cfg.ini no tiene la sección [SERVER]: no se puede añadir ${key}.`);
    text = text.replace(header, (m) => `${m}${key}=${value}${eol}`);
  };
  for (const issue of serverCfgIssues(text, ports)) set(issue.key, issue.expected);
  return (hadBom ? BOM : '') + text;
}

/** Pone `EnableLegacyPluginInterface: true` en el extra_cfg.yml (cambia la línea o la añade al final). */
export function fixExtraCfgText(input: string): string {
  if (extraCfgIssues(input).length === 0) return input;
  if (/^EnableLegacyPluginInterface:/m.test(input)) return input.replace(/^(EnableLegacyPluginInterface:[ \t]*)[^\s#]*/m, '$1true');
  const eol = input.includes('\r\n') ? '\r\n' : '\n';
  return `${input}${input === '' || input.endsWith('\n') ? '' : eol}EnableLegacyPluginInterface: true${eol}`;
}

const extraPath = (serverDir: string, preset: string) => join(dirname(serverCfgPath(serverDir, preset)), 'extra_cfg.yml');

/** Problemas del preset en uso (vacío si todo está bien o si no hay archivos que mirar). */
export function checkPluginLink(serverDir: string, preset: string, ports: PluginLinkPorts): PluginLinkIssue[] {
  if (!serverDir) return [];
  const cfg = serverCfgPath(serverDir, preset);
  const extra = extraPath(serverDir, preset);
  return [
    ...(existsSync(cfg) ? serverCfgIssues(readFileSync(cfg, 'utf8'), ports) : []),
    ...(existsSync(extra) ? extraCfgIssues(readFileSync(extra, 'utf8')) : []),
  ];
}

/** Corrige el preset en uso (copia `.howler-prev` de cada archivo que cambia). Devuelve si cambió algo. */
export function fixPluginLink(serverDir: string, preset: string, ports: PluginLinkPorts): boolean {
  if (!serverDir) return false;
  let changed = false;
  const write = (file: string, fix: (t: string) => string) => {
    if (!existsSync(file)) return;
    const text = readFileSync(file, 'utf8');
    const next = fix(text);
    if (next === text) return;
    copyFileSync(file, `${file}.howler-prev`);
    writeFileSync(file, next);
    changed = true;
  };
  write(serverCfgPath(serverDir, preset), (t) => fixServerCfgText(t, ports));
  write(extraPath(serverDir, preset), fixExtraCfgText);
  return changed;
}
