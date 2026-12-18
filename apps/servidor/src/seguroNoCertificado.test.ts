/**
 * C-SEGURO-NO-CERTIFICADO (18 dic 2026, Richard por Gerencia) — todos los países, Venezuela primero.
 *
 * En producción, 14 de las 69 fotos de seguro pendientes o por repetir eran el «Certificado Médico
 * Vial» del Colegio de Médicos (Valencia 6, Guayana 5, El Vigía 2, Guacara 1). Las instrucciones del
 * lector decían «seguro = cualquier póliza, certificado o carnet del seguro». Ahora el lector lo
 * reconoce, se lo dice al conductor amable (es una confusión, no una trampa) y nunca lo aprueba.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { casillaSeguro, filaSeguro } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { comoMotivo } from './robotIdentidad';
import { guardar, lecturasDePapeles, papelesPorLeer } from './lecturaPapeles';
import {
  type DocAuto,
  type EntradaAuto,
  TEXTO_PEDIR,
  dudasDe,
  fotoMala,
  planAuto,
} from './kycAutoRegla';
import {
  type LlamadaIa,
  avisoCertificadoMedico,
  colorDeFoto,
  comprobarFoto,
  usarModeloVerificacion,
} from './verificacionIa';

afterEach(() => usarModeloVerificacion(null));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const FRASE_VE =
  'Ese es tu certificado médico vial. Aquí va la póliza de seguro de tu vehículo (RCV), la que te dio tu aseguradora.';

/** El modelo de mentira: contesta lo que diga `lectura` y guarda lo que se le pidió. */
function modelo(lectura: Record<string, unknown>) {
  const pedidos: { sistema: string; json: unknown }[] = [];
  const f: LlamadaIa = async (_env, p) => {
    pedidos.push({ sistema: String((p as { sistema?: string }).sistema ?? ''), json: p.json });
    return { texto: JSON.stringify(lectura), entrada: 1300, salida: 120 };
  };
  usarModeloVerificacion(f);
  return pedidos;
}

async function leerSeguro(lectura: Record<string, unknown>) {
  const pedidos = modelo(lectura);
  const m = mundo();
  const env = { DB: m.DB, DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' };
  const r = await comprobarFoto(env as never, m.DB, {
    paso: 'seguro',
    pais: 'VE',
    ingles: false,
    imagen: { bytes: PNG, mime: 'image/png' },
    intentos: 0,
  });
  return { r, pedidos };
}

const CERTIFICADO = {
  // Aunque el modelo se confunda y diga «seguro», la marca del certificado manda.
  clase: 'seguro',
  legible: true,
  vencido: 'no',
  vence: '2030-03-05',
  nacimiento: '',
  confianzaNacimiento: 0,
  confianza: 97,
  certificadoMedico: true,
};

describe('C-SEGURO-NO-CERTIFICADO: el certificado médico vial no pasa por seguro', () => {
  it('las instrucciones del lector ya no dicen que un «certificado» es un seguro y piden la marca', async () => {
    const { pedidos } = await leerSeguro(CERTIFICADO);
    const sistema = pedidos[0]?.sistema ?? '';
    expect(sistema).not.toContain('certificado o carnet del seguro');
    expect(sistema).toMatch(/Certificado Médico Vial/);
    expect(sistema).toMatch(/NO es un seguro/);
    expect(Object.keys((pedidos[0]?.json as { properties: object }).properties)).toContain(
      'certificadoMedico',
    );
  });

  it('subido en la casilla del seguro: rojo y la frase amable, nunca verde', async () => {
    const { r } = await leerSeguro(CERTIFICADO);
    expect(r.color).toBe('rojo');
    expect(r.aviso).toBe(FRASE_VE);
  });

  it('una póliza de verdad sigue en verde (no hay falsos positivos por la marca)', async () => {
    const { r } = await leerSeguro({ ...CERTIFICADO, certificadoMedico: false });
    expect(r.color).toBe('verde');
    expect(r.aviso).toBe('');
  });

  it('el color: la marca manda aunque la clase diga seguro', () => {
    const base = {
      clase: 'seguro' as const,
      legible: true,
      vencido: 'no' as const,
      fotoDeOtraFoto: false,
      confianza: 97,
    };
    expect(colorDeFoto('seguro', { ...base, certificadoMedico: true })).toBe('rojo');
    expect(colorDeFoto('seguro', { ...base, certificadoMedico: false })).toBe('verde');
  });

  it('la frase en los dos idiomas: en Venezuela nombra la RCV; en otro país, sin RCV', () => {
    expect(avisoCertificadoMedico('VE', false)).toBe(FRASE_VE);
    expect(avisoCertificadoMedico('VE', true)).toMatch(
      /medical certificate.*insurance policy \(RCV\)/,
    );
    expect(avisoCertificadoMedico('US', true)).not.toMatch(/RCV/);
    expect(avisoCertificadoMedico('PE', false)).not.toMatch(/RCV/);
  });
});

describe('C-SEGURO-NO-CERTIFICADO: el robot lo pide amable y nunca lo aprueba', () => {
  const seguro = (certificadoMedico: boolean): DocAuto => ({
    clave: 'seguro',
    estado: 'revision',
    opcional: false,
    decidible: true,
    ia: { color: 'verde', clase: 'seguro', numero: '123', vence: '2030-03-05', confianza: 97 },
    fotos: [
      {
        paso: 'seguro',
        color: 'verde',
        confianza: 97,
        legible: true,
        otraClase: false,
        opcional: false,
        certificadoMedico,
        conMarcaCertificado: true,
      },
    ],
  });
  const entrada = (d: DocAuto, yaPedidos: string[] = []): EntradaAuto => ({
    hoy: '2026-12-18',
    documentos: [d],
    cedulaRepetida: false,
    caraParecida: false,
    cruces: 0,
    yaPedidos,
    conVehiculo: true,
  });

  it('con la marca, aunque la lectura vieja diga verde: se pide con su motivo y no se aprueba', () => {
    expect(fotoMala(seguro(true))).toBe('certificado_medico');
    const plan = planAuto(entrada(seguro(true)));
    expect(plan.pedir).toEqual([{ clave: 'seguro', motivo: 'certificado_medico' }]);
    expect(plan.aprobar.map((a) => a.clave)).not.toContain('seguro');
    // El texto de la regla no nombra tipos de póliza (C-SEGURO-UNICO); el de su país lo pone el robot.
    expect(TEXTO_PEDIR.certificado_medico.es).toMatch(/certificado médico.*póliza de seguro/);
    expect(TEXTO_PEDIR.certificado_medico.en).toMatch(/medical certificate/);
    expect(comoMotivo(avisoCertificadoMedico('VE', false))).toBe(
      'ese es tu certificado médico vial. Aquí va la póliza de seguro de tu vehículo (RCV), la que te dio tu aseguradora',
    );
  });

  it('la segunda vez ya no se pide sola: la mira una persona, y tampoco se aprueba', () => {
    const plan = planAuto(entrada(seguro(true), ['seguro']));
    expect(plan.pedir).toEqual([]);
    expect(plan.aprobar.map((a) => a.clave)).not.toContain('seguro');
  });

  it('sin la marca, el seguro claro sigue su camino de siempre (no se pide)', () => {
    expect(fotoMala(seguro(false))).toBeNull();
  });

  it('una lectura de ANTES del arreglo (sin la marca) nunca se aprueba sola, aunque esté en verde', () => {
    const viejo = seguro(false);
    const sinMarca: DocAuto = {
      ...viejo,
      fotos: viejo.fotos.map((f) => ({ ...f, conMarcaCertificado: false })),
    };
    expect(dudasDe(sinMarca, entrada(sinMarca))).toContain('sin_lectura');
    const conMarca: DocAuto = {
      ...viejo,
      fotos: viejo.fotos.map((f) => ({ ...f, conMarcaCertificado: true })),
    };
    expect(dudasDe(conMarca, entrada(conMarca))).toEqual([]);
  });
});

describe('C-SEGURO-NO-CERTIFICADO: la casilla dice qué papel va y cuál no', () => {
  it('Venezuela, en español y en inglés', () => {
    expect(casillaSeguro('VE', false)).toEqual({
      nombre: 'Póliza de seguro del vehículo (RCV)',
      ayuda: 'La que te dio tu aseguradora. No el certificado médico ni la licencia.',
    });
    const en = casillaSeguro('VE', true);
    expect(en.nombre).toBe('Vehicle insurance policy (RCV)');
    expect(en.ayuda).toMatch(/Not your medical certificate or your driver’s license/);
  });

  it('otro país: el mismo texto claro, sin la RCV (C-SEGURO-UNICO: ningún tipo de póliza exigido)', () => {
    expect(casillaSeguro('US', true).nombre).toBe('Vehicle insurance policy');
    expect(casillaSeguro('PE', false).nombre).toBe('Póliza de seguro del vehículo');
    expect(casillaSeguro(null, false).ayuda).toMatch(/No el certificado médico/);
  });
});

describe('C-SEGURO-NO-CERTIFICADO: los seguros leídos antes de la marca se leen otra vez', () => {
  it('el lector de papeles vuelve a pedir el seguro viejo y lo reescribe; el nuevo queda quieto', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor', 'Conductor Del Seguro');
    const db = m.DB;
    // Dos vehículos: dos seguros del mismo vehículo se reemplazan entre sí.
    for (const id of ['viejo', 'nuevo']) {
      await db
        .prepare(
          `INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES (?, ?, 'moto', ?, 'registrado')`,
        )
        .bind(`veh-${id}`, c.id, id === 'viejo' ? 'AB1C23D' : 'AB1C24D')
        .run();
      await db
        .prepare(
          `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, 'seguro', ?, 'pendiente')`,
        )
        .bind(`doc-${id}`, `veh-${id}`, `vehiculos/doc-${id}.jpg`)
        .run();
    }
    const lectura = (doc: string, json: object) =>
      db
        .prepare(
          `INSERT INTO lecturas_papeles (doc_id, conductor_id, tipo, color, clase, confianza, legible, json, titular, motivo)
           VALUES (?, ?, 'seguro', 'verde', 'seguro', 95, 1, ?, '', '')`,
        )
        .bind(doc, c.id, JSON.stringify(json))
        .run();
    await lectura('doc-viejo', { clase: 'seguro', vence: '2030-01-01' });
    await lectura('doc-nuevo', { clase: 'seguro', vence: '2030-01-01', certificadoMedico: false });
    const porLeer = await papelesPorLeer(db, [c.id]);
    expect(porLeer.map((p) => p.id)).toEqual(['doc-viejo']);
    const leidas = await lecturasDePapeles(db, c.id);
    expect(leidas.get('doc-viejo')?.conMarcaCertificado).toBe(false);
    expect(leidas.get('doc-nuevo')?.conMarcaCertificado).toBe(true);
    // La lectura nueva reescribe la vieja (y solo esa): el certificado queda marcado.
    const nueva = { color: 'rojo', clase: 'otra_cosa', confianza: 97, legible: true };
    for (const id of ['viejo', 'nuevo'])
      await guardar(
        db,
        { id: `doc-${id}`, conductor: c.id, tipo: 'seguro', clave: `vehiculos/doc-${id}.jpg` },
        { ...nueva, json: { clase: 'otra_cosa', certificadoMedico: true } },
      );
    const despues = await lecturasDePapeles(db, c.id);
    expect(despues.get('doc-viejo')?.certificadoMedico).toBe(true);
    expect(despues.get('doc-viejo')?.color).toBe('rojo');
    expect(despues.get('doc-nuevo')?.certificadoMedico).toBe(false);
    expect(despues.get('doc-nuevo')?.color).toBe('verde');
    expect((await papelesPorLeer(db, [c.id])).length).toBe(0);
  });
});

describe('C-SEGURO-NO-CERTIFICADO: toda lista de papeles del vehículo en Driver dice qué seguro va', () => {
  it('la fila del seguro: nombre claro; la ayuda se quita cuando ya está aprobado o en revisión', () => {
    expect(filaSeguro('registro', 'VE', false)).toBeNull();
    expect(filaSeguro('seguro', 'VE', false)).toEqual({
      nombre: 'Póliza de seguro del vehículo (RCV)',
      ayuda: 'La que te dio tu aseguradora. No el certificado médico ni la licencia.',
    });
    expect(filaSeguro('seguro', 'VE', false, 'rechazado')?.ayuda).toMatch(
      /No el certificado médico/,
    );
    expect(filaSeguro('seguro', 'VE', false, 'aprobado')?.ayuda).toBeUndefined();
    expect(filaSeguro('seguro', 'VE', false, 'pendiente')?.ayuda).toBeUndefined();
    // Sin subir: la ayuda va (el 18 dic la tapaba «Sin subir» en la pantalla real).
    expect(filaSeguro('seguro', 'VE', false, undefined)?.ayuda).toMatch(/No el certificado médico/);
    expect(filaSeguro('seguro', 'US', true)?.nombre).toBe('Vehicle insurance policy');
  });

  it('las tres pantallas que suben papeles del vehículo usan la misma pieza (el 18 dic dos decían «Seguro»)', () => {
    const repartidor = join(__dirname, '..', '..', 'repartidor', 'src');
    // Toda pantalla de Driver que sube papeles del vehículo entra en esta lista (una nueva la rompe).
    const conSubida = archivosTsx(repartidor).filter((f) =>
      readFileSync(join(repartidor, f), 'utf8').includes('documentos?tipo='),
    );
    expect(conSubida.sort()).toEqual([
      'servicios/PerfilAcordeon.tsx',
      'vehiculo/AgregarVehiculo.tsx',
      'viajes/AltaPasajeros.tsx',
    ]);
    for (const archivo of conSubida) {
      const codigo = readFileSync(join(repartidor, archivo), 'utf8');
      expect(codigo, archivo).toMatch(/filaSeguro\(/);
      expect(codigo, archivo).toMatch(/(filaSeguro\([^)]*\)|seguro)\?\.nombre/);
      // La ayuda va ANTES que el texto del estado («Sin subir» la tapaba en la pantalla real).
      expect(codigo, archivo).toMatch(
        /(filaSeguro\([^)]*\)|seguro)\?\.ayuda\s*\?\?\s*\(dice\.texto/,
      );
    }
  });
});

/** Los .tsx de una carpeta, con su ruta relativa (sin pruebas). */
function archivosTsx(raiz: string, dentro = ''): string[] {
  return readdirSync(join(raiz, dentro)).flatMap((n) => {
    const rel = dentro ? `${dentro}/${n}` : n;
    if (statSync(join(raiz, rel)).isDirectory()) return archivosTsx(raiz, rel);
    return n.endsWith('.tsx') && !n.includes('.test.') ? [rel] : [];
  });
}
