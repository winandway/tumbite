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
    const vivos = Array.from({ length: 14 }, (_, i) => aviso(`divoox-preview-r${i}`, AHORA - 600 - i));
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

  it('una rama abierta que lleva más de 24 horas sin subir nada suelta su aviso; los de otros proyectos nunca', () => {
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
