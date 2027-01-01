import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISOS_FICHA_GERENTE } from '@tumbite/compartido';
import { RUTAS_KYC_ZONA } from './puenteKycZona';

/**
 * C-GERENTE-FICHA-SIN-ERRORES (17 dic 2026, Gerencia, víspera de la prueba piloto de Valencia) — todos
 * los países. Loriana abrió la ficha de un conductor de su ciudad, tocó «Envíales lo que falta por
 * WhatsApp» y vio «Esto no es parte de las verificaciones de tu ciudad»: la ficha es la MISMA del
 * superadmin y llamaba a una ruta que el puente del Gerente (`RUTAS_KYC_ZONA`) no abría. Ningún botón
 * de la ficha del Gerente puede dar un error de «fuera de tu ciudad».
 *
 * El recorrido: parte de la ficha (`SuperKycFicha.tsx`), sigue sus piezas hasta dos niveles y saca
 * CADA dirección `/datos/admin/...` que llaman. Cada una tiene que ser:
 *   1. una ruta abierta del puente (`RUTAS_KYC_ZONA`), o
 *   2. una ruta de `OCULTAS_AL_GERENTE`, con su motivo: o la pieza se esconde en el panel del
 *      Gerente (con su guardia en el código, que esta prueba comprueba) o vive en otra pantalla.
 * Una llamada nueva en la ficha sin clasificar rompe esta prueba: quien la agrega decide si el Gerente la
 * tiene (se abre en el puente) o no (se esconde su botón), nunca un error a la cara de la persona.
 */
const PANEL = join(import.meta.dirname, '..', '..', '..', 'panel', 'src', 'panel');

type Oculta = {
  /** La ruta tal como la llama el panel (`:x` = un valor cualquiera). */
  ruta: string;
  /** Por qué el Gerente no la ve. */
  motivo: string;
  /** El archivo del panel donde está la guardia (`useModoKycZona` o el permiso) que la esconde. */
  guardia?: { archivo: string; texto: string };
};

const guardia = (archivo: string, texto: string) => ({ archivo, texto });
const OTRA_PANTALLA = 'Vive en otra pantalla del superadmin: la ficha del Gerente no la dibuja.';

export const OCULTAS_AL_GERENTE: Oculta[] = [
  // Dentro de la ficha, escondidas con el modo zona.
  {
    ruta: '/admin/kyc/:x/liberar-foto',
    motivo: 'Pedir una foto nueva a una identidad ya aprobada: del superadmin.',
    guardia: guardia('SuperKycFicha.tsx', "!zona && d.kyc.estado === 'aprobado'"),
  },
  {
    ruta: '/admin/vehiculos/:x/documentos/:x/leer-placa',
    motivo: 'Leer la placa con la IA: del superadmin.',
    guardia: guardia('KycSimple.tsx', "d.accion?.tipo === 'vehiculo_doc' && !zona"),
  },
  {
    ruta: '/admin/vehiculos/:x/permisos-camion/:x',
    motivo:
      'El ROTC y los otros permisos del camión los ve y los decide el equipo (C-CAMIONES-ROTC).',
    guardia: guardia('KycSimple.tsx', 'zona ? { ...d, fotos: [], accion: null } : d'),
  },
  {
    ruta: '/admin/verificacion/:x/plazo',
    motivo: 'Dar plazo para los papeles: del superadmin.',
    guardia: guardia('SuperPapeles.tsx', "v.plazo.estado === 'sin_plazo' && !zona"),
  },
  ...[
    '/admin/repartidores/:x/equipo',
    '/admin/repartidores/equipo/lote',
    '/admin/gerentes-zona',
  ].map((ruta) => ({
    ruta,
    motivo: 'El equipo del conductor y nombrar Gerente: del superadmin.',
    guardia: guardia('SuperKycFicha.tsx', '{zona ? null : ('),
  })),
  {
    ruta: '/admin/repartidores/:x',
    motivo: 'El saldo del conductor: del superadmin.',
    guardia: guardia('SuperKycFicha.tsx', "p.rol === 'repartidor' && !zona"),
  },
  ...[
    '/admin/kyc/negocio/:x',
    '/admin/kyc/negocio/:x/pieza',
    '/admin/kyc/negocio/:x/zona',
    '/admin/kyc/negocio/:x/pedidos',
    '/admin/kyc/negocio/:x/perfil',
    '/admin/kyc/negocio/:x/productos',
    '/admin/kyc/negocio/:x/conexiones',
    '/admin/kyc/negocio/:x/conexiones/qrbott',
    '/admin/kyc/negocio/:x/conexiones/qrbott/desconectar',
    '/admin/horario/ciudades',
  ].map((ruta) => ({
    ruta,
    motivo: 'La ficha de un comercio: el Gerente solo revisa conductores.',
    guardia: guardia('SuperKycFicha.tsx', "p.rol !== 'restaurante' && !zona"),
  })),
  // Los servicios del conductor (habilitar, cumplimientos, categoría): escondidos en la ficha del Gerente.
  ...[
    '/admin/conductores/:x/pasajeros',
    '/admin/habilitaciones/:x/moto',
    '/admin/habilitaciones/:x/carro',
    '/admin/habilitaciones/:x/carga',
    '/admin/cumplimientos/:x/:x',
    '/admin/cumplimientos/:x/edad_minima_21',
    '/admin/cumplimientos/:x/casco_pasajero',
    '/admin/vehiculos/:x/categoria',
    '/admin/pasajeros-pais',
    '/admin/pasajeros-pais/:x/:x',
    '/admin/tasas-referencia',
    '/admin/tasas-referencia/:x/modo',
    '/admin/comida/ciudades',
    '/admin/viajes/ciudades',
    '/admin/viajes/tarifas',
  ].map((ruta) => ({
    ruta,
    motivo:
      'Habilitar servicios y sus requisitos es del superadmin: el bloque «Servicios» de la ficha se esconde al Gerente (antes mostraba un error rojo).',
    guardia: guardia(
      'RevisionConductor.tsx',
      '{zona ? null : (\n          <section id="revision-servicios"',
    ),
  })),
  {
    ruta: '/admin/datos-personales/:x/:x/:x',
    motivo:
      'El ojito de «ver el dato completo»: el panel del Gerente le da a la ficha solo los permisos de su puente (sin datos personales).',
    guardia: guardia(
      '../agente/VerificacionesZona.tsx',
      '<PermisosContexto.Provider value={PERMISOS_DE_LA_FICHA}>',
    ),
  },
  // Otras pantallas (el recorrido las alcanza por las importaciones, pero la ficha del Gerente no las dibuja).
  { ruta: '/admin/camila/whatsapp', motivo: 'Ajustes del canal: pantalla de Camila.' },
  { ruta: '/admin/camila/whatsapp/zona/:x', motivo: 'Envío masivo por zona: pantalla de Camila.' },
  { ruta: '/admin/camila/recordatorios/:x/mensaje', motivo: OTRA_PANTALLA },
  { ruta: '/admin/usuarios/:x/prueba', motivo: OTRA_PANTALLA },
  { ruta: '/admin/ayuda', motivo: OTRA_PANTALLA },
  { ruta: '/admin/verificacion-ia/tablero', motivo: OTRA_PANTALLA },
  { ruta: '/admin/conductores-ciudad/:x/saldo', motivo: OTRA_PANTALLA },
  { ruta: '/admin/conductores-ciudad/buscar', motivo: OTRA_PANTALLA },
  { ruta: '/admin/equipo/plantillas', motivo: OTRA_PANTALLA },
  { ruta: '/admin/zonas', motivo: OTRA_PANTALLA },
  { ruta: '/admin/equipo/yo', motivo: OTRA_PANTALLA },
];

/** `/datos/admin/x/${id}/y?z=1` → `/admin/x/:x/y` (una dirección del panel, lista para comparar). */
function normalizar(literal: string): string | null {
  const ruta = literal
    .replace(/^\/datos/, '')
    .replace(/\$\{[^}]*\}/g, ':x')
    .split('?')[0]!;
  // Direcciones armadas a pedazos (`...${zona`) o prefijos: no son una ruta completa.
  if (ruta.includes('$') || ruta.endsWith('/') || ruta.endsWith('...')) return null;
  return ruta;
}

/** ¿La ruta del panel encaja con el patrón (`:id`, `:x`… = un tramo cualquiera)? Tramo por tramo, sin regex. */
const aRegex = (patron: string) => ({
  test: (ruta: string) => {
    const p = patron.split('/');
    const r = ruta.split('/');
    return (
      p.length === r.length && p.every((tramo, i) => tramo.startsWith(':') || tramo === r.at(i))
    );
  },
});

function archivosDeLaFicha(): string[] {
  const nivel = new Map<string, number>([['SuperKycFicha.tsx', 0]]);
  const cola = ['SuperKycFicha.tsx'];
  while (cola.length) {
    const f = cola.shift()!;
    const n = nivel.get(f)!;
    if (n >= 2) continue;
    const fuente = readFileSync(join(PANEL, f), 'utf8');
    for (const m of fuente.matchAll(/from '(\.\/[^']+)'/g)) {
      const base = m[1]!.slice(2);
      for (const ext of ['.tsx', '.ts']) {
        const candidato = `${base}${ext}`;
        if (existsSync(join(PANEL, candidato)) && !nivel.has(candidato)) {
          nivel.set(candidato, n + 1);
          cola.push(candidato);
        }
      }
    }
  }
  return [...nivel.keys()];
}

function rutasQueLlama(archivo: string): string[] {
  const fuente = readFileSync(join(PANEL, archivo), 'utf8');
  const r = new Set<string>();
  for (const m of fuente.matchAll(/[`'"](\/datos\/admin\/[^`'"\s]*)/g)) {
    const n = normalizar(m[1]!);
    if (n) r.add(n);
  }
  return [...r];
}

describe('C-GERENTE-FICHA-SIN-ERRORES: cada llamada de la ficha del Gerente tiene su ruta abierta o su botón escondido', () => {
  const abiertas = RUTAS_KYC_ZONA.map((r) => aRegex(r.split(' ')[1]!));
  const ocultas = OCULTAS_AL_GERENTE.map((o) => ({ ...o, rx: aRegex(o.ruta) }));
  const archivos = archivosDeLaFicha();

  it('el recorrido alcanza la ficha y sus piezas principales', () => {
    expect(archivos).toEqual(
      expect.arrayContaining([
        'SuperKycFicha.tsx',
        'KycSimple.tsx',
        'RevisionConductor.tsx',
        'SuperPapeles.tsx',
        'WhatsappFalta.tsx',
      ]),
    );
  });

  it('«Envíales lo que falta por WhatsApp» (una persona) está abierto en el puente', () => {
    expect(RUTAS_KYC_ZONA).toContain('POST /admin/camila/whatsapp/:id');
    expect(RUTAS_KYC_ZONA).toContain('POST /admin/kyc/:id/corregir');
    // Y el envío por zona y los ajustes del canal NO.
    expect(RUTAS_KYC_ZONA.some((r) => r.includes('whatsapp/zona'))).toBe(false);
    expect(RUTAS_KYC_ZONA.some((r) => /PUT \/admin\/camila\/whatsapp$/.test(r))).toBe(false);
  });

  it('toda dirección que llama la ficha está abierta en el puente o clasificada como escondida', () => {
    const sinClasificar: string[] = [];
    for (const archivo of archivos)
      for (const ruta of rutasQueLlama(archivo)) {
        if (abiertas.some((rx) => rx.test(ruta))) continue;
        if (ocultas.some((o) => o.rx.test(ruta))) continue;
        sinClasificar.push(`${archivo} → ${ruta}`);
      }
    expect(
      sinClasificar,
      'Una llamada de la ficha no está en RUTAS_KYC_ZONA ni en OCULTAS_AL_GERENTE: el Gerente vería ' +
        'un error. Ábrela en el puente (puenteKycZona.ts) o esconde su botón y anótala aquí.',
    ).toEqual([]);
  });

  it('cada ruta escondida tiene su guardia en el código del panel (no es una promesa vacía)', () => {
    const rotas: string[] = [];
    for (const o of OCULTAS_AL_GERENTE) {
      if (!o.guardia) continue;
      const fuente = readFileSync(join(PANEL, o.guardia.archivo), 'utf8');
      if (!fuente.includes(o.guardia.texto)) rotas.push(`${o.ruta}: falta «${o.guardia.texto}»`);
    }
    expect(rotas).toEqual([]);
  });

  it('los permisos que el panel le da a la ficha son los del puente, sin datos personales ni configuración', () => {
    expect(PERMISOS_FICHA_GERENTE).toContain('tickets.responder');
    for (const p of [
      'clientes.datos_personales',
      'tickets.configurar',
      'repartidores.editar_saldo',
    ])
      expect(PERMISOS_FICHA_GERENTE as readonly string[]).not.toContain(p);
  });

  it('ninguna ruta escondida está también abierta (sería una contradicción)', () => {
    const dobles = OCULTAS_AL_GERENTE.filter((o) =>
      abiertas.some((rx) => rx.test(o.ruta.replace(/:x/g, 'x'))),
    ).map((o) => o.ruta);
    expect(dobles).toEqual([]);
  });
});
