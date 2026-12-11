import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkPluginLink, extraCfgIssues, fixExtraCfgText, fixPluginLink, fixServerCfgText, serverCfgIssues } from './plugin-link-cfg';

const ports = { listenPort: 12000, serverPort: 11000 };

describe('interfaz UDP de plugins en el preset', () => {
  it('ve las claves vacías, ausentes o con otro puerto', () => {
    expect(serverCfgIssues('[SERVER]\nUDP_PLUGIN_ADDRESS=127.0.0.1:12000\nUDP_PLUGIN_LOCAL_PORT=11000\n', ports)).toEqual([]);
    expect(serverCfgIssues('[SERVER]\nUDP_PLUGIN_ADDRESS=localhost:12000\nUDP_PLUGIN_LOCAL_PORT=11000\n', ports)).toEqual([]);
    const bad = serverCfgIssues('[SERVER]\r\nUDP_PLUGIN_ADDRESS=\r\nUDP_PLUGIN_LOCAL_PORT=0\r\n', ports);
    expect(bad.map((i) => [i.key, i.current, i.expected])).toEqual([['UDP_PLUGIN_ADDRESS', null, '127.0.0.1:12000'], ['UDP_PLUGIN_LOCAL_PORT', '0', '11000']]);
    expect(serverCfgIssues('[SERVER]\nUDP_PLUGIN_ADDRESS=127.0.0.1:12500\n', ports)).toHaveLength(2);
  });

  it('corrige el server_cfg.ini conservando BOM, CRLF y lo demás', () => {
    const src = '﻿[SERVER]\r\nNAME=Mi server\r\nUDP_PLUGIN_ADDRESS=\r\n[DYNAMIC_TRACK]\r\nSESSION_START=95\r\n';
    const out = fixServerCfgText(src, ports);
    expect(out).toBe('﻿[SERVER]\r\nUDP_PLUGIN_LOCAL_PORT=11000\r\nNAME=Mi server\r\nUDP_PLUGIN_ADDRESS=127.0.0.1:12000\r\n[DYNAMIC_TRACK]\r\nSESSION_START=95\r\n');
    expect(fixServerCfgText(out, ports)).toBe(out);
  });

  it('pone EnableLegacyPluginInterface: true en el extra_cfg.yml', () => {
    expect(extraCfgIssues('EnableLegacyPluginInterface: true\n')).toEqual([]);
    expect(fixExtraCfgText('EnableLegacyPluginInterface: false # comentario\r\nEnableAi: false\r\n')).toBe('EnableLegacyPluginInterface: true # comentario\r\nEnableAi: false\r\n');
    expect(fixExtraCfgText('EnableAi: false')).toBe('EnableAi: false\nEnableLegacyPluginInterface: true\n');
  });

  it('comprueba y corrige el preset en disco con copia .howler-prev', () => {
    const dir = mkdtempSync(join(tmpdir(), 'howler-udp-'));
    const preset = join(dir, 'presets', 'SERVER_00');
    mkdirSync(preset, { recursive: true });
    writeFileSync(join(preset, 'server_cfg.ini'), '[SERVER]\nUDP_PLUGIN_ADDRESS=\nUDP_PLUGIN_LOCAL_PORT=\n');
    writeFileSync(join(preset, 'extra_cfg.yml'), 'EnableLegacyPluginInterface: false\n');
    expect(checkPluginLink(dir, 'SERVER_00', ports)).toHaveLength(3);
    expect(fixPluginLink(dir, 'SERVER_00', ports)).toBe(true);
    expect(checkPluginLink(dir, 'SERVER_00', ports)).toEqual([]);
    expect(existsSync(join(preset, 'server_cfg.ini.howler-prev'))).toBe(true);
    expect(readFileSync(join(preset, 'extra_cfg.yml.howler-prev'), 'utf8')).toBe('EnableLegacyPluginInterface: false\n');
    expect(fixPluginLink(dir, 'SERVER_00', ports)).toBe(false);
    expect(checkPluginLink('', '', ports)).toEqual([]);
  });
});
