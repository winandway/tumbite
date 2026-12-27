import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { type FichaKyc, fichaKyc } from './kycSimple';
import { avisoFotoNoEs } from './rutas/servicios';
import {
  type QueMuestra,
  colorDeVehiculo,
  esperadoDeFoto,
  usarModeloVerificacion,
} from './verificacionIa';

/**
 * C-FOTO-ES-VEHICULO (7 dic 2026, Richard con la ficha de un conductor de Puerto Ordaz que subió como
 * «foto de la moto» la captura de la tienda de apps) — todos los países. El frente, el lado y el
 * interior del vehículo pasan por la IA: si con seguridad no muestran el vehículo, no entran y el
 * conductor sabe por qué; a la tercera entran igual, en rojo, y decide el equipo.
 */
afterEach(() => usarModeloVerificacion(null));

/** El modelo de mentira contesta lo que le digamos; cuenta las llamadas. */
function modelo(que: QueMuestra, confianza = 95) {
  const r = { llamadas: 0 };
  usarModeloVerificacion(async () => {
    r.llamadas++;
    return { texto: JSON.stringify({ que, confianza }), entrada: 1000, salida: 20 };
  });
  return r;
}

async function escenario(tipo: 'moto' | 'carro' = 'moto', conPermiso = true, soloPersona = false) {
  const m = mundo({ DEEPSEEK_API_KEY: 'llave-de-prueba' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  if (conPermiso || soloPersona)
    await m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, ?)',
    )
      .bind(rep.id, soloPersona ? 0 : 1, `${VERSION_AVISO_IA}/android/registro`)
      .run();
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo,
    marca: 'Marca de ejemplo',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    placaEstado: 'FL',
  });
  const vid = v.datos.id as string;
  const subir = (t: string) =>
    subirA(e, `/datos/conductor/vehiculos/${vid}/documentos?tipo=${t}`, rep.token);
  const fotos = async (t: string) =>
    (
      await m.DB.prepare(
        "SELECT ia_que AS que, ia_confianza AS confianza FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo = ? AND estado != 'reemplazado'",
      )
        .bind(vid, t)
        .all<{ que: string; confianza: number | null }>()
    ).results;
  const tarjeta = async (clave: string) => {
    const f = (await fichaKyc(m.DB, rep.id)) as FichaKyc;
    return f.documentos.find((d) => d.clave === clave);
  };
  const pedir = (clave: string) =>
    m.llamar(
      'POST',
      `/datos/admin/conductores/${rep.id}/kyc/pedido`,
      { clave, motivo: 'No se ve bien' },
      admin.token,
    );
  return { subir, fotos, tarjeta, pedir };
}

describe('C-FOTO-ES-VEHICULO: la foto del vehículo tiene que mostrar el vehículo', () => {
  it('una captura de la tienda se frena dos veces con su motivo y a la tercera entra en rojo', async () => {
    const s = await escenario('moto');
    const ia = modelo('pantalla');
    for (let i = 0; i < 2; i++) {
      const r = await s.subir('foto_frente');
      expect(r.estado).toBe(422);
      expect(JSON.stringify(r.datos)).toContain('looks like a screenshot');
      expect(JSON.stringify(r.datos)).toContain('foto_no_es_vehiculo');
    }
    expect(await s.fotos('foto_frente')).toHaveLength(0);
    expect((await s.subir('foto_frente')).estado).toBe(201);
    expect(await s.fotos('foto_frente')).toEqual([{ que: 'pantalla', confianza: 95 }]);
    const t = await s.tarjeta('foto_frente');
    expect(t?.ia).toMatchObject({ color: 'rojo', clase: 'veh_pantalla' });
    expect(ia.llamadas).toBe(3);
  });

  // C-PEDIDO-SE-SUBE (26 dic 2026): lo que el equipo pidió de nuevo entra siempre y lo mira el equipo.
  it('la foto que se le pidió de nuevo entra a la primera, y lo que vio la máquina queda anotado', async () => {
    const s = await escenario('moto');
    modelo('pantalla');
    expect((await s.pedir('foto_frente')).estado).toBe(200);
    expect((await s.subir('foto_frente')).estado).toBe(201);
    expect((await s.tarjeta('foto_frente'))?.ia).toMatchObject({ color: 'rojo' });
  });

  it('una moto de verdad, aunque vieja u oscura, entra al primer intento en verde', async () => {
    const s = await escenario('moto');
    modelo('moto', 88);
    expect((await s.subir('foto_frente')).estado).toBe(201);
    expect((await s.tarjeta('foto_frente'))?.ia).toMatchObject({
      color: 'verde',
      clase: 'veh_moto',
    });
  });

  it('con dudas de la IA la foto entra y la decide una persona (amarillo)', async () => {
    const s = await escenario('moto');
    modelo('otra_cosa', 50);
    expect((await s.subir('foto_frente')).estado).toBe(201);
    expect((await s.tarjeta('foto_frente'))?.ia?.color).toBe('amarillo');
  });

  // C-LECTURA-SIN-CASILLA (12 dic 2026): la casilla del aviso ya no frena la mirada.
  it('sin haber contestado el aviso, la foto también se mira', async () => {
    const s = await escenario('moto', false);
    const ia = modelo('pantalla');
    expect((await s.subir('foto_frente')).estado).toBe(422);
    expect(ia.llamadas).toBe(1);
  });

  it('a quien eligió revisión solo por una persona no se le pregunta a nadie y la foto entra como siempre', async () => {
    const s = await escenario('moto', false, true);
    const ia = modelo('pantalla');
    expect((await s.subir('foto_frente')).estado).toBe(201);
    expect(ia.llamadas).toBe(0);
    expect((await s.tarjeta('foto_frente'))?.ia).toBeNull();
  });

  it('los papeles no pasan por esta mirada', async () => {
    const s = await escenario('moto');
    const ia = modelo('pantalla');
    expect((await s.subir('seguro')).estado).toBe(201);
    expect(ia.llamadas).toBe(0);
  });

  it('lo esperado por foto y vehículo, y el color', () => {
    expect(esperadoDeFoto('foto_frente', 'moto')).toEqual(['moto']);
    expect(esperadoDeFoto('foto_lado', 'carro')).toEqual(['carro']);
    expect(esperadoDeFoto('foto_interior', 'carro')).toEqual(['interior']);
    // C-INTERIOR-DE-CAMION: en un vehículo de carga el interior es el cajón; no se juzga solo.
    for (const c of [
      'camion_mudanza',
      'camion_cerrado',
      'camion_350',
      'camion_refrigerado',
      'pickup',
    ])
      expect(esperadoDeFoto('foto_interior', 'carro', c)).toBeNull();
    expect(esperadoDeFoto('foto_interior', 'moto', 'motocarga')).toBeNull();
    expect(esperadoDeFoto('foto_interior', 'carro', 'auto')).toEqual(['interior']);
    expect(esperadoDeFoto('foto_frente', 'carro', 'camion_mudanza')).toEqual(['carro']);
    expect(esperadoDeFoto('foto_frente', 'bicicleta')).toBeNull();
    expect(esperadoDeFoto('registro', 'moto')).toBeNull();
    expect(colorDeVehiculo(['moto'], { que: 'carro', confianza: 90 })).toBe('rojo');
    expect(colorDeVehiculo(['moto'], { que: 'moto', confianza: 60 })).toBe('amarillo');
    expect(avisoFotoNoEs('foto_interior', 'carro', 'otra_cosa')).toContain('interior');
    expect(avisoFotoNoEs('foto_frente', 'carro', 'otra_cosa')).toContain('un carro');
  });
});
