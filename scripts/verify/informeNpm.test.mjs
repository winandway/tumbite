import { it, expect } from 'vitest';
import { informeNpm } from '../informeNpm.mjs';
const limpio = {
  auditReportVersion: 2,
  vulnerabilities: {},
  metadata: { vulnerabilities: { total: 0 } },
};
it('acepta un informe vacío completo', () =>
  expect(informeNpm(JSON.stringify(limpio), 0)).toEqual(limpio));
it('mantiene los avisos para evaluar excepciones', () => {
  const r = {
    ...limpio,
    vulnerabilities: { x: { severity: 'high' } },
    metadata: { vulnerabilities: { total: 1 } },
  };
  expect(informeNpm(JSON.stringify(r), 1)).toEqual(r);
});
it.each([
  [{ message: 'ENOTFOUND' }, 1],
  [{ error: {} }, 1],
  [{}, 0],
  [limpio, 1],
  [limpio, null],
  [{ ...limpio, vulnerabilities: { x: {} } }, 0],
])('bloquea una auditoría incompleta %j', (r, c) =>
  expect(() => informeNpm(JSON.stringify(r), c)).toThrow(),
);
