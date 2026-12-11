import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { CLAVES_FIN_BONO, bonoCerradoPara } from '../finBono';
import { regaloDeBienvenidaHoy } from '../camila/cerebro';
import { asegurarEsquema, reiniciarEsquema } from '../esquema';
import { CLAVE_PROMO, leerPromo } from '../promoCarreras';
import { CLAVE_REGALO_TODAS, leerRegaloTodas } from '../regaloTodas';

/**
 * C-PROMOCIONES-PANEL (8 dic 2026, orden de Richard) — todos los países. El superadmin decide desde
 * Dinero → Regalos hasta cuándo se da el regalo de bienvenida de cada tipo de cuenta, lo apaga al
 * instante y fija el plazo de lo prometido; todo queda en la auditoría. La web y Camila leen la MISMA
 * fecha que el servidor usa al entregar (C-FIN-BONO-12DIC), nunca una constante. Comprobado en ROJO:
 * con la fecha de fábrica fija en `/datos/publico` la web seguía anunciando un regalo ya apagado.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const corte = (tipo: string, cuerpo: unknown) =>
    m.llamar('PUT', `/datos/admin/regalos-divoox/promociones/corte/${tipo}`, cuerpo, admin.token);
  return { m, admin, corte };
}

describe('C-PROMOCIONES-PANEL', () => {
  it('«Apagar ahora» corta el regalo de conductores desde este momento, con la auditoría', async () => {
    const { m, admin, corte } = await escenario();
    expect(await bonoCerradoPara(m.DB, 'conductores', '2026-12-08 10:00:00')).toBeNull();
    const r = await corte('conductores', { fin: null, ahora: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.corte.fin).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    // Una cuenta que nace después no lo recibe; la de antes sigue (sin plazo de gracia).
    expect(await bonoCerradoPara(m.DB, 'conductores', '2999-01-01 00:00:00')).toBe(
      'bono_terminado',
    );
    expect(await bonoCerradoPara(m.DB, 'conductores', '2020-01-01 00:00:00')).toBeNull();
    const audit = await m.DB.prepare(
      "SELECT actor_id, objeto FROM auditoria_admin WHERE accion = 'fin_bono_bienvenida'",
    ).first<{ actor_id: string; objeto: string }>();
    expect(audit).toEqual({
      actor_id: admin.id,
      objeto: `config:${CLAVES_FIN_BONO.conductores}`,
    });
  });

  it('el plazo de lo prometido no puede terminar antes del corte; una fecha mal escrita no entra', async () => {
    const { corte } = await escenario();
    expect(
      (await corte('clientes', { fin: '2026-12-20 04:00:00', gracia: '2026-12-19 04:00:00' }))
        .estado,
    ).toBe(422);
    expect((await corte('clientes', { fin: 'mañana' })).estado).toBe(422);
    expect((await corte('nadie', { fin: null })).estado).toBe(404);
    const bien = await corte('clientes', {
      fin: '2026-12-20 04:00:00',
      gracia: '2026-12-27 04:00:00',
    });
    expect(bien.datos.corte).toEqual({ fin: '2026-12-20 04:00:00', gracia: '2026-12-27 04:00:00' });
  });

  it('la web y Camila dicen la fecha del panel, no la de fábrica', async () => {
    const { m, corte } = await escenario();
    // Richard lo apaga antes del 12: la web deja de anunciarlo en ese mismo momento.
    await corte('clientes', { fin: '2020-01-01 04:00:00' });
    const pub = await m.llamar('GET', '/datos/publico');
    expect(pub.datos.bonoBienvenida).toEqual({ vigente: false, fin: '2020-01-01 04:00:00' });
    // Lo pospone: vuelve a salir, con la fecha nueva.
    await corte('clientes', { fin: '2999-12-31 04:00:00' });
    expect((await m.llamar('GET', '/datos/publico')).datos.bonoBienvenida).toEqual({
      vigente: true,
      fin: '2999-12-31 04:00:00',
    });
    expect(regaloDeBienvenidaHoy(new Date('2026-12-10T00:00:00Z'), '2026-12-09 04:00:00')).toMatch(
      /TERMINÓ el 9 de diciembre de 2026/,
    );
    expect(regaloDeBienvenidaHoy(new Date('2026-12-08T00:00:00Z'), '2026-12-20 04:00:00')).toMatch(
      /hasta el 20 de diciembre de 2026/,
    );
    expect(regaloDeBienvenidaHoy(new Date(), null)).not.toMatch(/TERMINÓ/);
  });

  it('la vista junta los cortes, el regalo de cada ciudad, la promo y los clientes de conductores', async () => {
    const { m, admin } = await escenario();
    const r = await m.llamar(
      'GET',
      '/datos/admin/regalos-divoox/promociones',
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(Object.keys(r.datos.cortes)).toEqual(['clientes', 'conductores', 'comercios']);
    expect(r.datos.bienvenida).toHaveProperty('clientes');
    expect(r.datos.bienvenida).toHaveProperty('conductores');
    expect(r.datos.bienvenida).toHaveProperty('comercios');
    expect(r.datos.promo).toHaveProperty('enCamino');
    expect(r.datos.clientesConductor).toHaveProperty('programas');
    // Un cliente no la ve.
    const cliente = await m.cuenta('cliente', 'Ana Cliente');
    expect(
      (await m.llamar('GET', '/datos/admin/regalos-divoox/promociones', undefined, cliente.token))
        .estado,
    ).toBe(403);
  });

  it('lo apagado en producción el 8 dic sigue apagado al publicar: ni la migración ni la fábrica lo encienden', async () => {
    const { m, admin } = await escenario();
    // Los valores exactos que Soporte dejó en producción por orden de Richard (8 dic 2026, 20:17 UTC).
    const corte = '2026-12-08 20:17:16';
    const promo = {
      activa: false,
      desde: '2026-12-01 00:00:00',
      hasta: '2026-12-31 23:59:59',
      carreras: 10,
      monto: 500,
      tope: 100,
      pais: 'VE',
      vigenciaDias: 30,
    };
    await m.DB.batch(
      [
        [CLAVE_REGALO_TODAS, JSON.stringify({ activo: false, monto: 500, presupuesto: 0 })],
        [CLAVE_PROMO, JSON.stringify(promo)],
        [CLAVES_FIN_BONO.clientes, corte],
        ['bono_bienvenida_gracia_hasta', corte],
      ].map(([k, v]) =>
        m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)').bind(k, v),
      ),
    );
    // Una publicación nueva vuelve a correr todo el esquema y sus migraciones.
    reiniciarEsquema();
    await asegurarEsquema(m.DB);
    expect((await leerRegaloTodas(m.DB)).activo).toBe(false);
    expect((await leerPromo(m.DB))?.activa).toBe(false);
    expect(await bonoCerradoPara(m.DB, 'clientes', '2026-12-08 21:00:00')).toBe('bono_terminado');
    const r = await m.llamar(
      'GET',
      '/datos/admin/regalos-divoox/promociones',
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.cortes.clientes).toMatchObject({ fin: corte, gracia: corte });
    // La web ya no anuncia el regalo.
    const pub = await m.llamar('GET', '/datos/publico');
    expect(JSON.stringify(pub.datos)).not.toMatch(/2026-12-12/);
  });
});
