import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos (lo usa el guion de vistas previas)
import * as reglas from '../../../scripts/vista-previa/reglas.mjs';

/**
 * C-STRIPE-AVISOS-PODA (1 dic 2026, Gerencia; segunda vez que frena): Stripe de prueba admite 16
 * avisos (webhooks) y cada vista previa de rama crea el suyo. Las ramas que se fusionan a main y
 * nunca se borran dejaban su aviso para siempre (el 30 nov se borraron 12 a mano; el 1 dic volvió a
 * frenar). La regla: al abrir una vista previa y cada día se borran los avisos de vistas previas cuya
 * rama ya no existe o ya está entera en main; si aun así quedan menos de 3 lugares, alarma.
 */
type Aviso = { id: string; url: string; created: number };
const r = reglas as {
  urlAvisoStripe: (nombre: string) => string;
  planPodaAvisos: (
    avisos: Aviso[],
    o: {
      vivas: string[];
      existentes?: string[];
      quietas?: string[];
      propio?: string;
      tope?: number;
      margen?: number;
      ahora?: number;
    },
  ) => { borrar: string[]; libres: number; alarma: boolean };
  TOPE_AVISOS_STRIPE: number;
  UMBRAL_PODA_APRETADA: number;
  ramaEnteraEnMain: (salidaCherry: string) => boolean;
  QUIETA_S: number;
  avisoYaBorrado: (estado: number, codigo?: string) => boolean;
};
const DIA = 86_400;
const AHORA = 1_800_000_000;
const aviso = (nombre: string, created: number): Aviso => ({
  id: `we_${nombre}`,
  url: r.urlAvisoStripe(nombre),
  created,
});

describe('C-STRIPE-AVISOS-PODA: los avisos de Stripe de prueba de las vistas previas', () => {
  it('borra los de ramas que ya no existen o ya están en main; deja los vivos y los que no son de vistas previas', () => {
    const avisos = [
      aviso('divoox-preview-pago-dividido', 1),
      aviso('divoox-preview-gerentes-zona', 2),
      aviso('divoox-preview-robot-c', 3),
      { id: 'we_staging', url: 'https://staging.tumbite.com/datos/stripe/aviso', created: 0 },
    ];
    const p = r.planPodaAvisos(avisos, {
      vivas: ['divoox-preview-gerentes-zona'],
      ahora: AHORA,
    });
    expect(p.borrar.sort()).toEqual([
      'we_divoox-preview-pago-dividido',
      'we_divoox-preview-robot-c',
    ]);
    expect(p.libres).toBe(r.TOPE_AVISOS_STRIPE - 2);
    expect(p.alarma).toBe(false);
  });

  it('una rama ya fusionada que nadie borró suelta su aviso a las tres horas, no a los dos días', () => {
    // Pasó el 3 dic 2026: con dos días de gracia, las ramas fusionadas y sin borrar guardaban su aviso
    // y Stripe volvió a 16 de 16. Una vuelta de vista previa dura menos de una hora.
    const p = r.planPodaAvisos([aviso('divoox-preview-fusionada', AHORA - 4 * 3600)], {
      vivas: [],
      existentes: ['divoox-preview-fusionada'],
      ahora: AHORA,
    });
    expect(p.borrar).toEqual(['we_divoox-preview-fusionada']);
    const recien = r.planPodaAvisos([aviso('divoox-preview-fusionada', AHORA - 3600)], {
      vivas: [],
      existentes: ['divoox-preview-fusionada'],
      ahora: AHORA,
    });
    expect(recien.borrar).toEqual([]);
  });

  it('un aviso de menos de tres horas no se borra aunque su rama ya esté en main: su vuelta puede estar corriendo', () => {
    // Pasó el 1 dic 2026: una rama recién subida con todo ya en main contaba como fusionada y la poda
    // le borró el aviso en medio de su vuelta (el pago con tarjeta de la comida quedó sin aviso).
    const p = r.planPodaAvisos([aviso('divoox-preview-recien', AHORA - 3600)], {
      vivas: [],
      ahora: AHORA,
    });
    expect(p.borrar).toEqual([]);
    const viejo = r.planPodaAvisos([aviso('divoox-preview-viejo', AHORA - 3 * DIA)], {
      vivas: [],
      ahora: AHORA,
    });
    expect(viejo.borrar).toEqual(['we_divoox-preview-viejo']);
  });

  it('la gracia de dos días es solo para ramas que siguen existiendo: si la rama ya se borró, su aviso se va enseguida', () => {
    // Pasó el 2 dic 2026: seis ramas se fusionaron y se borraron en horas; sus avisos tenían menos de
    // dos días, la poda no borró ninguno y Stripe llegó a 16 de 16 (ninguna vista previa podía abrirse).
    const p = r.planPodaAvisos(
      [
        aviso('divoox-preview-ya-borrada', AHORA - 3600),
        aviso('divoox-preview-existe-sin-cambios', AHORA - 3600),
      ],
      { vivas: [], existentes: ['divoox-preview-existe-sin-cambios'], ahora: AHORA },
    );
    expect(p.borrar).toEqual(['we_divoox-preview-ya-borrada']);
  });

  it('el aviso de la rama que se está abriendo nunca se borra (se rehace aparte)', () => {
    const p = r.planPodaAvisos([aviso('divoox-preview-nueva', 1)], {
      vivas: [],
      propio: 'divoox-preview-nueva',
    });
    expect(p.borrar).toEqual([]);
  });

  it('con menos de 3 lugares libres después de podar, alarma (solo si todos son de menos de tres horas)', () => {
    const vivos = Array.from({ length: 14 }, (_, i) =>
      aviso(`divoox-preview-r${i}`, AHORA - 600 - i),
    );
    const p = r.planPodaAvisos(vivos, {
      vivas: vivos.map((_, i) => `divoox-preview-r${i}`),
      ahora: AHORA,
    });
    expect(p.borrar).toEqual([]);
    expect(p.libres).toBe(2);
    expect(p.alarma).toBe(true);
    const ok = r.planPodaAvisos(vivos.slice(0, 13), {
      vivas: vivos.map((_, i) => `divoox-preview-r${i}`),
      ahora: AHORA,
    });
    expect(ok.alarma).toBe(false);
  });

  it('una rama abierta que lleva tiempo sin subir nada suelta su aviso; los de otros proyectos nunca', () => {
    // Autorizado por Gerencia el 3 dic 2026: el aviso se rehace solo en su próxima subida.
    const p = r.planPodaAvisos(
      [
        aviso('divoox-preview-quieta', AHORA - 30 * 3600),
        aviso('divoox-preview-activa', AHORA - 30 * 3600),
        aviso('divoox-preview-quieta-recien', AHORA - 3600),
        { id: 'we_yadominios', url: 'https://app.yadominios.com/ipn.php?gateway_id=3', created: 0 },
        { id: 'we_alira', url: 'https://staging.aliramoney.com/api/webhooks/stripe', created: 0 },
      ],
      {
        vivas: ['divoox-preview-quieta', 'divoox-preview-activa', 'divoox-preview-quieta-recien'],
        existentes: [
          'divoox-preview-quieta',
          'divoox-preview-activa',
          'divoox-preview-quieta-recien',
        ],
        quietas: ['divoox-preview-quieta', 'divoox-preview-quieta-recien'],
        ahora: AHORA,
      },
    );
    expect(p.borrar).toEqual(['we_divoox-preview-quieta']);
  });

  // C-VISTAS-PREVIAS-PODADAS (6 dic 2026, Gerencia): la poda automática salía en rojo y no borraba
  // nada. main recibe las ramas rebasadas (otros códigos de commit), así que GitHub decía que toda
  // rama fusionada seguía «adelante» de main y su aviso no se soltaba nunca: Stripe llegó a 16 de 16.
  it('EN ROJO: una rama que entró a main rebasada (otros códigos, mismos cambios) cuenta como entera en main', () => {
    // Salida de «git cherry main rama»: «-» = ese cambio ya está en main; «+» = todavía no.
    expect(r.ramaEnteraEnMain('- 1111111\n- 2222222\n')).toBe(true);
    expect(r.ramaEnteraEnMain('')).toBe(true);
    expect(r.ramaEnteraEnMain('- 1111111\n+ 3333333\n')).toBe(false);
  });

  it('EN ROJO: con 14 de 16 lugares ocupados, la poda suelta YA los avisos de ramas enteras en main, sin esperar las tres horas', () => {
    expect(r.UMBRAL_PODA_APRETADA).toBe(14);
    const vivos = Array.from({ length: 12 }, (_, i) => aviso(`divoox-preview-v${i}`, AHORA - 3600));
    const fusionada = aviso('divoox-preview-fusionada', AHORA - 3600);
    const p = r.planPodaAvisos([...vivos, fusionada, aviso('divoox-preview-nueva', AHORA - 60)], {
      vivas: vivos.map((_, i) => `divoox-preview-v${i}`),
      existentes: [...vivos.map((_, i) => `divoox-preview-v${i}`), 'divoox-preview-fusionada'],
      propio: 'divoox-preview-nueva',
      ahora: AHORA,
    });
    expect(p.borrar).toEqual(['we_divoox-preview-fusionada']);
    expect(p.libres).toBe(r.TOPE_AVISOS_STRIPE - 13);
    // Con lugar de sobra, la gracia de tres horas sigue protegiendo a la recién abierta.
    const holgado = r.planPodaAvisos([fusionada], {
      vivas: [],
      existentes: ['divoox-preview-fusionada'],
      ahora: AHORA,
    });
    expect(holgado.borrar).toEqual([]);
  });

  // C-VISTAS-PREVIAS-QUIETA-2H (6 dic 2026, Gerencia): con 13 ramas abiertas a la vez, las 24 horas
  // dejaban el cupo lleno de vistas previas de ramas que nadie subía hacía horas.
  it('EN ROJO: una rama abierta que lleva más de 2 horas sin subir suelta su aviso, aunque el aviso tenga menos de 3 horas', () => {
    expect(r.QUIETA_S).toBe(2 * 3600);
    const p = r.planPodaAvisos(
      [
        aviso('divoox-preview-quieta-2h', AHORA - 2.5 * 3600),
        aviso('divoox-preview-corriendo', AHORA - 30 * 60),
      ],
      {
        vivas: ['divoox-preview-quieta-2h', 'divoox-preview-corriendo'],
        existentes: ['divoox-preview-quieta-2h', 'divoox-preview-corriendo'],
        quietas: ['divoox-preview-quieta-2h', 'divoox-preview-corriendo'],
        ahora: AHORA,
      },
    );
    // La de media hora puede estar en plena vuelta: su aviso no se toca.
    expect(p.borrar).toEqual(['we_divoox-preview-quieta-2h']);
  });

  it('C-STRIPE-AVISOS-POR-ANTIGUEDAD: con el cupo lleno de ramas vivas, se suelta el aviso más viejo hasta dejar 3 lugares', () => {
    // Pasó el 6 dic 2026: trece ramas vivas con subidas del mismo día y tres avisos de otros servicios
    // llenaron los 16 lugares; la poda no podía borrar ninguno y quedó en rojo siete vueltas seguidas.
    // El aviso de una vista previa se rehace en su próxima subida, así que el más viejo se suelta.
    const ajenos = [
      { id: 'we_yadominios', url: 'https://app.yadominios.com/ipn.php?gateway_id=3', created: 0 },
      { id: 'we_alira', url: 'https://staging.aliramoney.com/api/webhooks/stripe', created: 0 },
      { id: 'we_yd2', url: 'https://www.yadominios.com/paymentpage.php', created: 0 },
    ];
    const nombres = Array.from({ length: 13 }, (_, i) => `divoox-preview-v${i}`);
    // v0 es el más viejo (8 h), v12 el más nuevo; los cuatro últimos tienen menos de tres horas.
    const vivos = nombres.map((n, i) => aviso(n, AHORA - (8 * 3600 - i * 1800)));
    const p = r.planPodaAvisos([...vivos, ...ajenos], {
      vivas: nombres,
      existentes: nombres,
      quietas: [],
      ahora: AHORA,
    });
    expect(p.borrar).toEqual([
      'we_divoox-preview-v0',
      'we_divoox-preview-v1',
      'we_divoox-preview-v2',
    ]);
    expect(p.libres).toBe(3);
    expect(p.alarma).toBe(false);
    // Nunca el propio, nunca uno de menos de tres horas, nunca uno ajeno.
    const soloRecientes = nombres.map((n) => aviso(n, AHORA - 600));
    const q = r.planPodaAvisos([...soloRecientes, ...ajenos], {
      vivas: nombres,
      existentes: nombres,
      ahora: AHORA,
    });
    expect(q.borrar).toEqual([]);
    expect(q.alarma).toBe(true);
    const conPropio = r.planPodaAvisos([...vivos, ...ajenos], {
      vivas: nombres,
      existentes: nombres,
      propio: 'divoox-preview-v0',
      ahora: AHORA,
    });
    expect(conPropio.borrar).toEqual([
      'we_divoox-preview-v1',
      'we_divoox-preview-v2',
      'we_divoox-preview-v3',
    ]);
  });
});

describe('C-STRIPE-AVISO-YA-BORRADO: dos vistas previas podan a la vez', () => {
  it('borrar un aviso que otra vista previa ya borró cuenta como hecho; los demás errores no', () => {
    expect(r.avisoYaBorrado(404, 'resource_missing')).toBe(true);
    expect(r.avisoYaBorrado(404)).toBe(true);
    expect(r.avisoYaBorrado(400, 'resource_missing')).toBe(true);
    expect(r.avisoYaBorrado(401, 'api_key_expired')).toBe(false);
    expect(r.avisoYaBorrado(500)).toBe(false);
  });
  it('el guion borra avisos SOLO por borrarAviso (nunca un DELETE suelto que tumbe la vista previa)', () => {
    const s = readFileSync(
      join(import.meta.dirname, '..', '..', '..', 'scripts', 'vista-previa', 'vista-previa.mjs'),
      'utf8',
    );
    const deletes = s.match(/stripe\(sk, 'DELETE'/g) ?? [];
    expect(deletes).toHaveLength(1);
    expect(s).toMatch(
      /async function borrarAviso\(sk, id\) \{\n {2}try \{\n {4}await stripe\(sk, 'DELETE'/,
    );
  });
});

describe('C-STRIPE-AVISO-EN-VUELTA: nunca se borra el aviso de una vista previa que sigue probando', () => {
  it('rama recién fusionada (y borrada) con su vista previa en marcha: su aviso se queda, aunque Stripe esté apretado', () => {
    const AHORA = 1_800_000_000;
    const avisos: Aviso[] = [
      // La vista previa del tren abrió hace 35 minutos y sigue probando Stripe (16 dic, 08:08 UTC).
      {
        id: 'we_en_vuelta',
        url: r.urlAvisoStripe('divoox-preview-tren-16dic-semaforo'),
        created: AHORA - 35 * 60,
      },
      // Una vieja de una rama ya borrada: esa sí se va.
      {
        id: 'we_vieja',
        url: r.urlAvisoStripe('divoox-preview-fase-vieja'),
        created: AHORA - 5 * 3600,
      },
      ...Array.from({ length: 13 }, (_, i) => ({
        id: `we_ajeno_${i}`,
        url: `https://otro-servicio.example/${i}`,
        created: AHORA - 9 * 3600,
      })),
    ];
    const p = r.planPodaAvisos(avisos, { vivas: [], existentes: [], ahora: AHORA });
    expect(p.borrar).toContain('we_vieja');
    expect(p.borrar).not.toContain('we_en_vuelta');
  });
});
