/**
 * C-GUIONES-CIERRAN-COLGADOS (26 dic 2026) — todos los países. Reproducción: la lógica de siempre (un
 * solo viaje, sin mirar la respuesta), sacada del guion de Carro y diciendo lo que contestó el servidor.
 */
export async function cerrarColgados({
  pedir,
  vuelta,
  pasajeros,
  conductores,
  avisar = console.error,
}) {
  const [{ token }] = pasajeros;
  const v = (await pedir('GET', '/datos/viajes/actual', undefined, token)).d.viaje;
  if (!v) return;
  const suyo = conductores.find((c) => c.pais === v.pais) ?? conductores[0];
  const r =
    v.estado === 'en_curso'
      ? await pedir('POST', `/datos/conductor/operaciones/${v.id}/terminar`, {}, suyo.token, {
          'idempotency-key': `terminar-${vuelta}`.slice(0, 80),
        })
      : await pedir('POST', `/datos/viajes/${v.id}/cancelar`, {}, token, {
          'idempotency-key': `cancelar-${vuelta}`.slice(0, 80),
        });
  avisar(`colgado: viaje ${v.id} «${v.estado}» → ${r.estado} ${r.d.error ?? 'cerrado'}`);
}
