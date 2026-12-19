import { it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const completo = {
  auditReportVersion: 2,
  vulnerabilities: {},
  metadata: { vulnerabilities: { total: 0 } },
};
it.each([
  ['registro inaccesible', { error: { code: 'ENOTFOUND' } }, 1, 1],
  ['informe cortado', {}, 0, 1],
  ['totales incompatibles', { ...completo, metadata: { vulnerabilities: { total: 1 } } }, 0, 1],
  ['salida fallida sin informe de vulnerabilidades', completo, 1, 1],
  ['informe válido', completo, 0, 0],
  [
    'aviso alto sin excepción',
    {
      auditReportVersion: 2,
      vulnerabilities: {
        ejemplo: {
          severity: 'high',
          via: [{ severity: 'high', url: 'https://example.invalid/test' }],
        },
      },
      metadata: { vulnerabilities: { total: 1 } },
    },
    1,
    1,
  ],
])('auditoría con npm simulado, %s', (_nombre, informe, estado, esperado) => {
  const dir = mkdtempSync(join(tmpdir(), 'auditoria-ensayo-'));
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- nombre fijo en directorio temporal privado creado por esta prueba
    writeFileSync(join(dir, 'npm'), '#!/bin/sh\necho "$INFORME"\nexit "$ESTADO"\n', {
      mode: 0o700,
    });
    const r = spawnSync(process.execPath, ['scripts/auditoria.mjs'], {
      encoding: 'utf8',
      env: { PATH: dir, INFORME: JSON.stringify(informe), ESTADO: String(estado) },
    });
    expect(r.status, r.stderr).toBe(esperado);
    if (esperado === 1) expect(r.stdout).not.toContain('0 avisos');
    else expect(r.stdout).toContain('0 avisos');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
