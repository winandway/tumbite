#!/usr/bin/env node
// El cupón de comida del Gerente, de punta a punta (C-CUPON-COMIDA-GERENTE, 26 dic 2026) — todos los
// países con pago directo al comercio. Hermano de probar-comida-venezuela.mjs: hace por la API, como
// las apps y los paneles, el recorrido que Richard les explicó a sus Gerentes, en El Vigía:
//   el equipo deja Comida abierta y dos comercios aprobados, con carta y con su cuenta de cobro →
//   el Gerente entra a SU panel y, sin el permiso, no puede → el equipo se lo enciende → el Gerente
//   sube la captura del pago y genera un lote por comercio → un cliente pide con el código: la comida
//   queda pagada (el pago nace confirmado por «divoox:cupon-comida») y él solo debe la carrera y los
//   cargos de servicio → el comercio lo acepta y lo deja listo, el conductor lo toma, comprueba el
//   código de la bolsa, la foto, entrega y cobra → el cupón queda usado y no sirve otra vez → el de
//   otro comercio no sirve → si pide de más, paga la diferencia al comercio → el Gerente anula lo que
//   sobró y ese código ya no sirve.
// Al terminar (siempre): los permisos quedan cerrados, como nacen, los cupones sin usar anulados, los comercios
// cerrados, el Gerente de prueba suspendido y nadie conectado ni con sesión. La ciudad queda con
// Comida abierta, igual que la deja su hermano.
// Cuentas FIJAS que se reutilizan (zz-cupg-…): los pedidos y el libro no se borran nunca.
// Cuenta sus filas con la vuelta de pruebas (x-vuelta-pruebas) y respeta su presupuesto. Nunca
// escribe en producción.
// Uso:
//   URL_PRUEBAS=https://staging.tumbite.com RELOJ_SECRETO=… node scripts/staging/probar-cupon-gerente.mjs
//   URL_PRUEBAS=http://localhost:8791 RELOJ_SECRETO=… node scripts/staging/probar-cupon-gerente.mjs (local)

import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pedirConReintento } from './pedirConReintento.mjs';
import { saludDelGuion } from './saludGuion.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(URL_PRUEBAS);
if (
  !/^https:\/\/(staging\.tumbite\.com|tumbite-pruebas\.sitios\.dev|divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev)$/.test(
    URL_PRUEBAS,
  ) &&
  !LOCAL
) {
  console.error(
    'PARADA: esto solo corre contra el sitio de pruebas (staging) o un servidor local.',
  );
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}
const VUELTA = process.env.VUELTA_PRUEBAS ?? `cupon-gerente-${Date.now().toString(36)}`;
const FOTOS = join(import.meta.dirname, '..', '..', 'e2e', 'recorrido', 'fotos');
const FOTO_BOLSA = readFileSync(join(FOTOS, 'bolsa-recogida.jpg'));
const FOTO_PUERTA = readFileSync(join(FOTOS, 'bolsa-entrega.jpg'));
const COMPROBANTE = readFileSync(join(FOTOS, 'comprobante-pago-es.jpg'));
const CIUDAD = {
  id: 'VE-MER-ELVIGIA',
  nombre: 'El Vigía',
  lat: 8.6219,
  lng: -71.6506,
  radioKm: 15,
  zonaHoraria: 'America/Caracas',
  moneda: 'USD',
};
const LOCAL_REST = { lat: 8.6225, lng: -71.651 };
const CASA = { lat: 8.6229, lng: -71.6512 }; // a unos 50 m: sin saltos de GPS imposibles
const COMBO = 'Combo de ejemplo';
const PRECIO = 450;
const PROPINA = 50;
const PERMISOS = ['comercios.ver', 'comercios.cupones'];

const casos = [];
async function pedir(metodo, ruta, cuerpo, token, cabeceras = {}) {
  const enBytes = cuerpo instanceof Uint8Array;
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': enBytes ? 'image/jpeg' : 'application/json',
      'x-idioma': 'es',
      'x-vuelta-pruebas': VUELTA,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...cabeceras,
    },
    body: cuerpo === undefined ? undefined : enBytes ? cuerpo : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 429 && String(d.error ?? '').startsWith('presupuesto'))
    throw new Error(`PRESUPUESTO: ${d.error}`);
  return { estado: r.status, d, galleta: (r.headers.get('set-cookie') ?? '').split(';')[0] ?? '' };
}
const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const igual = (visto, esperado, que) =>
  exigir(
    visto === esperado,
    `${que}: esperaba ${JSON.stringify(esperado)} y llegó ${JSON.stringify(visto)}`,
  );
const ok = (r, que) => {
  exigir(r.estado >= 200 && r.estado < 300, `${que}: ${r.estado} ${r.d.error ?? ''}`);
  return r.d;
};
/** Un rechazo de verdad: su estado y su mensaje en palabras. */
const rechaza = (r, estado, mensaje, que) => {
  igual(r.estado, estado, `${que} (${r.d.error ?? 'sin mensaje'})`);
  igual(r.d.error, mensaje, `${que}, mensaje`);
};
/** La comisión de un monto con la regla congelada de un pago; `null` es que ese pago no la lleva. */
function comisionDe(congelada, monto) {
  if (congelada === null) return 0;
  const { regla, descuentoPb } = congelada ?? {};
  exigir(
    regla?.tipo === 'porcentaje' && regla.minimo === undefined && regla.maximo === undefined,
    `el guion no sabe calcular esta regla de comisión: ${JSON.stringify(congelada)}`,
  );
  const entera = Math.round((monto * regla.pb) / 10_000);
  return descuentoPb ? Math.round((entera * (10_000 - descuentoPb)) / 10_000) : entera;
}
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/pruebas/cupon-gerente/${ruta}`, cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });

/**
 * La captura de cada compra tiene que ser una imagen distinta (el servidor compara su huella): la
 * misma foto de ejemplo con un bloque de color propio de esta vuelta, que ninguna pantalla nota.
 */
function capturaNueva() {
  const datos = Buffer.concat([Buffer.from('ICC_PROFILE\0\x01\x01', 'latin1'), randomBytes(16)]);
  const cabeza = Buffer.from([0xff, 0xe2, 0, datos.length + 2]);
  // Después de la marca de inicio (2) y de la cabecera JFIF (su marca, 2, y su largo).
  const finJfif = 4 + COMPROBANTE.readUInt16BE(4);
  return new Uint8Array(
    Buffer.concat([COMPROBANTE.subarray(0, finJfif), cabeza, datos, COMPROBANTE.subarray(finJfif)]),
  );
}

const armado = await interno('armar');
exigir(armado.estado === 200, `armar: ${armado.estado} ${armado.d.error ?? ''}`);
const { tokens, clave, versionTerminos, ids, gerente: cuentaGerente } = armado.d;
const como = (token) => (m, r, c) => pedir(m, r, c, token);
const equipo = como(tokens.equipo);
const cliente = como(tokens.cliente);
const comercio = como(tokens.comercio);
const otro = como(tokens.otroComercio);
const conductor = como(tokens.repartidor);
let galleta = '';
const gerente = (m, r, c) =>
  pedir(m, `/datos/agent/${r}`, c, undefined, galleta ? { cookie: galleta } : {});

const ponerPermiso = (permiso, activo) =>
  equipo('PUT', '/datos/admin/permisos-gerentes', {
    tipo: 'gerente',
    id: ids.gerente,
    permiso,
    activo,
  });
/** Los permisos de esta cuenta de prueba nacen cerrados: así se dejan siempre al terminar. */
let permisosTocados = false;
const lotes = [];

/** Cancela lo que quedó abierto y lo vuelve a mirar: si algo sigue abierto, falla y dice cuál. */
async function cerrarColgados() {
  const abiertos = async () =>
    (ok(await cliente('GET', '/datos/mis-pedidos'), 'mis pedidos').pedidos ?? []).filter(
      (x) => !['entregado', 'cancelado'].includes(x.estado),
    );
  const rechazos = [];
  for (const p of await abiertos()) {
    const r = await equipo('POST', `/datos/admin/pedidos/${p.id}/cancelar`, {
      motivo: 'Cierre de una vuelta de pruebas anterior',
    });
    if (r.estado >= 300) rechazos.push(`${p.id}: ${r.estado} ${r.d.error ?? ''}`);
  }
  const quedan = await abiertos();
  exigir(
    !quedan.length,
    `quedan pedidos abiertos: ${quedan.map((p) => `${p.id} (${p.estado})`).join(', ')}${rechazos.length ? `; no se dejaron cancelar: ${rechazos.join(', ')}` : ''}`,
  );
}

/** Los lotes del Gerente de prueba que todavía tienen cupones libres, según el servidor. */
async function lotesConLibres() {
  const conLibres = [];
  let antesDe = null;
  do {
    const pagina = ok(
      await gerente(
        'GET',
        `food-coupons${antesDe ? `?before=${encodeURIComponent(antesDe)}` : ''}`,
      ),
      'los lotes del Gerente',
    );
    conLibres.push(...pagina.lotes.filter((l) => l.libres > 0).map((l) => l.lote));
    antesDe = pagina.siguiente;
  } while (antesDe);
  return conLibres;
}

/** El comercio se registra, el equipo lo aprueba, carga su combo, su horario y su cuenta, y abre. */
async function montarComercio(quien, nombre, telefono) {
  const r = ok(
    await quien('PUT', '/datos/mi-restaurante', {
      nombre,
      descripcionEs: 'Combos de ejemplo',
      descripcionEn: 'Sample combos',
      direccion: 'Avenida de ejemplo, El Vigía, Mérida',
      ...LOCAL_REST,
      categoria: 'Venezolana',
      telefono,
      tiempoPrepMin: 10,
    }),
    `registrar ${nombre}`,
  ).restaurante;
  ok(
    await equipo('PATCH', `/datos/admin/restaurantes/${r.id}`, { estado: 'aprobado' }),
    `aprobar ${nombre}`,
  );
  const carta = ok(await quien('GET', '/datos/mi-restaurante'), 'carta').platos ?? [];
  const plato =
    carta.find((p) => p.nombreEs === COMBO) ??
    ok(
      await quien('POST', '/datos/mi-restaurante/platos', {
        nombreEs: COMBO,
        nombreEn: 'Sample combo',
        precioCentavos: PRECIO,
      }),
      'cargar el combo',
    ).plato;
  ok(
    await quien('PUT', '/datos/mi-restaurante/horarios', {
      turnos: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '00:00', cierra: '23:59' })),
    }),
    'horario',
  );
  if (!ok(await quien('GET', '/datos/restaurante/cuenta-cobro'), 'cuenta del comercio').cuenta)
    ok(
      await quien('POST', '/datos/restaurante/cuenta-cobro', {
        clave,
        banco: 'Banco de ejemplo',
        telefono: '04140000000',
        documento: 'J-000000001',
        titular: 'Comercio de ejemplo',
      }),
      'cuenta de cobro del comercio',
    );
  // C-COMERCIO-LISTA-UNICA: se abre DESPUÉS de cargar la cuenta (sin ella el local no enciende).
  ok(await quien('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }), `abrir ${nombre}`);
  return { id: r.id, nombre, platoId: plato.id };
}

try {
  await cerrarColgados();

  // ── 1. El equipo: Comida abierta en la ciudad y dos comercios listos para vender. ──
  const abierta = ok(
    await equipo('POST', '/datos/admin/comida/ciudades', {
      zona: CIUDAD,
      motivo: 'Comida de pruebas en El Vigía (guion del cupón del Gerente)',
    }),
    'abrir Comida en El Vigía',
  );
  igual(abierta.zona.moneda, 'USD', 'la moneda de El Vigía');
  igual(
    ok(await equipo('GET', '/datos/admin/paises/VE'), 'país').config.comidaPagoRestaurante,
    true,
    'el pago directo al comercio en Venezuela',
  );
  const local = await montarComercio(comercio, 'Comercio de ejemplo', '+584140000001');
  const ajeno = await montarComercio(otro, 'Otro comercio de ejemplo', '+584140000002');
  // Si el país le cobra comisión al comercio, la diferencia que paga el cliente en el paso 6 sale de su
  // saldo: el equipo se lo repone cuando muchas vueltas lo gastaron.
  const saldoComercio = async () =>
    ok(
      await equipo('GET', `/datos/admin/finanzas/restaurantes/${local.id}/saldo`),
      'saldo del comercio',
    ).disponible;
  if ((await saldoComercio()) < 200)
    ok(
      await equipo('POST', `/datos/admin/finanzas/restaurantes/${local.id}/saldo`, {
        monto: 500,
        motivo: 'Saldo de regalo de pruebas (guion del cupón)',
        comprobante: '',
      }),
      'carga de saldo al comercio',
    );
  casos.push('Comida abierta y dos comercios aprobados, con carta y con su cuenta de cobro');

  // ── 2. El Gerente entra a su panel; sin el permiso no puede, y el equipo se lo enciende. ──
  const entrada = await pedir('POST', '/datos/agent/login', cuentaGerente);
  ok(entrada, 'el Gerente entra');
  galleta = entrada.galleta;
  exigir(entrada.d.codigoPrueba, 'el sitio de pruebas no devolvió el código de entrada');
  const verificada = await gerente('POST', 'verify', { codigo: entrada.d.codigoPrueba });
  ok(verificada, 'segundo paso del Gerente');
  galleta = verificada.galleta || galleta;

  const suFicha = ok(await equipo('GET', '/datos/admin/permisos-gerentes'), 'permisos de gerentes')
    .ciudades.flatMap((c) => c.personas)
    .find((p) => p.tipo === 'gerente' && p.id === ids.gerente);
  exigir(suFicha, 'el Gerente de prueba no sale en «Permisos de gerentes»');
  // Una vuelta cortada a la mitad pudo dejarlos encendidos: se parte de cerrado, como nacen.
  permisosTocados = true;
  for (const p of PERMISOS) ok(await ponerPermiso(p, false), `cerrar ${p}`);
  const sinPermiso = await gerente('GET', 'food-coupons');
  igual(sinPermiso.estado, 403, 'sin el permiso, los cupones');
  for (const p of PERMISOS) ok(await ponerPermiso(p, true), `encender ${p}`);
  casos.push('el Gerente entra a su panel; sin el permiso, 403; el equipo se lo enciende');

  // ── 3. El Gerente sube la captura y genera sus cupones. ──
  const panel = ok(await gerente('GET', 'food-coupons'), 'cupones del Gerente');
  const listo = panel.comercios.find((c) => c.id === local.id);
  exigir(listo, 'el comercio no sale entre los que el Gerente puede comprar');
  exigir(
    panel.comercios.some((c) => c.id === ajeno.id),
    'el otro comercio no sale en la lista',
  );
  const subir = async () =>
    ok(await gerente('POST', 'food-coupons/proof', capturaNueva()), 'subir la captura').captura;
  const comprar = (donde, cantidad, captura) =>
    gerente('POST', 'food-coupons', {
      restauranteId: donde.id,
      combo: COMBO,
      valor: PRECIO,
      cantidad,
      vence: listo.maximo,
      captura,
    });
  const captura = await subir();
  const lote = ok(await comprar(local, 3, captura), 'generar el lote');
  lotes.push(lote.lote);
  igual(lote.restaurante, local.nombre, 'el comercio del lote');
  igual(lote.combo, COMBO, 'el combo del lote');
  igual(lote.valor, PRECIO, 'el valor del lote');
  igual(lote.moneda, 'USD', 'la moneda del lote');
  igual(lote.vence, listo.maximo, 'el vencimiento del lote');
  igual(new Set(lote.codigos).size, 3, 'los códigos distintos del lote');
  exigir(
    lote.codigos.every((c) => /^C[A-Z2-9]{8}$/.test(c)),
    `códigos raros: ${lote.codigos}`,
  );
  rechaza(
    await comprar(local, 1, captura),
    409,
    'Esa captura ya respalda otro lote. Sube la captura de esta compra.',
    'la misma captura en otra compra',
  );
  const [usado, conDiferencia, sobrante] = lote.codigos;
  const loteAjeno = ok(await comprar(ajeno, 1, await subir()), 'generar el lote del otro comercio');
  lotes.push(loteAjeno.lote);
  const tique = async (codigo) =>
    ok(await gerente('GET', `food-coupons/${lote.lote}`), 'los tiques').cupones.find(
      (c) => c.codigo === codigo,
    );
  const t0 = await tique(usado);
  igual(
    JSON.stringify([t0.restaurante, t0.combo, t0.valor, t0.moneda, t0.vence, t0.estado]),
    JSON.stringify([local.nombre, COMBO, PRECIO, 'USD', listo.maximo, 'libre']),
    'los datos del tique',
  );
  casos.push(
    `el Gerente sube la captura y genera 3 cupones de «${COMBO}» de ${PRECIO} centavos; la captura no se repite y el tique trae comercio, combo, valor y fecha`,
  );

  // ── 4. El cliente pide con el código: la comida ya está pagada. ──
  ok(
    await conductor('POST', '/datos/repartidor/terminos', { version: versionTerminos }),
    'términos',
  );
  ok(
    await conductor('POST', '/datos/repartidor/conectar', { conectado: true, ...LOCAL_REST }),
    'el conductor se conecta',
  );
  const pedirCon = async (cupon, cantidad = 1) => {
    // C-PAUSA-SIN-SENAL: el comercio tiene su app abierta escuchando pedidos.
    ok(await comercio('GET', '/datos/restaurante/pedidos'), 'el comercio escucha pedidos');
    return cliente('POST', '/datos/pedidos', {
      restauranteId: local.id,
      lineas: [{ platoId: local.platoId, cantidad }],
      propinaCentavos: PROPINA,
      direccion: 'Calle de ejemplo 1, El Vigía',
      ...CASA,
      metodoPago: 'efectivo',
      cupon,
    });
  };
  const probar = (codigo, subtotal = PRECIO) =>
    cliente('POST', '/datos/cupones/validar', { codigo, restauranteId: local.id, subtotal });
  /** Los montos exactos de un pedido con cupón, en la respuesta, en su ficha y en el pago. */
  async function cuadrar(p, cantidad) {
    const d = p.desglose;
    const comida = PRECIO * cantidad;
    const aDeber = comida - PRECIO;
    const enMano = d.envio + d.servicio + d.cargoPedidoPequeno + d.impuesto;
    exigir(d.envio > 0, 'la carrera salió en cero');
    igual(d.subtotal, comida, 'la comida del pedido');
    igual(d.descuento, PRECIO, 'el descuento del cupón');
    igual(d.pagoRestaurante, comida, 'lo que le toca al comercio');
    igual(d.totalCliente, aDeber + enMano + PROPINA, 'el total del cliente');
    igual(p.pagoComida.comida, aDeber, 'la comida que le falta pagar');
    igual(p.pagoComida.pagadoPorDivoox, PRECIO, 'la comida pagada con el cupón');
    igual(p.pagoComida.envioAlConductor, enMano, 'lo que se le paga al conductor');
    const f = ok(await cliente('GET', `/datos/pedidos/${p.pedidoId}`), 'el pedido').pedido;
    igual(f.total, d.totalCliente, 'el total guardado');
    igual(f.enMano?.monto, enMano, 'lo que paga en mano');
    return enMano;
  }
  const enCarrito = ok(await probar(usado.toLowerCase()), 'el cupón en el carrito');
  igual(enCarrito.tipo, 'cupon_comida', 'el tipo del cupón');
  igual(enCarrito.descuento, PRECIO, 'el descuento en el carrito');
  const p1 = ok(await pedirCon(usado), 'pedir con el cupón');
  const enMano1 = await cuadrar(p1, 1);
  igual(p1.pagoComida.estado, 'confirmado', 'el pago de la comida');
  const pago1 = ok(await interno('pago', { pedidoId: p1.pedidoId }), 'quién confirmó el pago');
  igual(
    JSON.stringify([pago1.estado, pago1.monto, pago1.confirmadoPor]),
    JSON.stringify(['confirmado', 0, 'divoox:cupon-comida']),
    'el pago de la comida',
  );
  igual((await tique(usado)).estado, 'apartado', 'el cupón con el pedido en curso');
  casos.push(
    `pedido con el cupón: comida ${PRECIO} cubierta entera, pago confirmado por divoox:cupon-comida; el cliente debe ${enMano1} de carrera y servicio, más ${PROPINA} de propina que él eligió`,
  );

  // ── 5. El comercio prepara, el conductor recoge, entrega y cobra su carrera. ──
  const saldo = async () =>
    ok(await conductor('GET', '/datos/repartidor/saldo-prepago'), 'saldo del conductor');
  const ubicar = async (donde) => {
    for (let i = 0; i < 2; i++)
      ok(
        await conductor('POST', '/datos/repartidor/ubicacion', { ...donde, precision: 8 }),
        'ubicación',
      );
  };
  const foto = (id, cual, bytes, donde) =>
    conductor(
      'POST',
      `/datos/repartidor/pedidos/${id}/${cual}?lat=${donde.lat}&lng=${donde.lng}`,
      new Uint8Array(bytes),
    );
  /** Del comercio que acepta hasta el cobro de la carrera. `diferencia`: lo que falta por pagar. */
  async function recorrer(id, enMano, diferencia) {
    const suyos = ok(await comercio('GET', '/datos/restaurante/pedidos'), 'pedidos del comercio');
    exigir(JSON.stringify(suyos).includes(id), 'el pedido no le llegó al comercio');
    ok(
      await comercio('POST', `/datos/restaurante/pedidos/${id}/aceptar`, { minutos: 5 }),
      'el comercio acepta',
    );
    const ofertas = ok(await conductor('GET', '/datos/repartidor/ofertas'), 'ofertas').ofertas;
    exigir(
      (ofertas ?? []).some((o) => o.id === id),
      'el conductor no recibió la oferta',
    );
    const antes = await saldo();
    ok(await conductor('POST', `/datos/repartidor/ofertas/${id}/aceptar`, {}), 'toma la oferta');
    const pago = ok(await cliente('GET', `/datos/pedidos/${id}/pago-comida`), 'pago').pagoComida;
    if (diferencia) {
      igual(pago.estado, 'por_pagar', 'la diferencia, con el conductor asegurado');
      igual(pago.comida, diferencia, 'la diferencia que paga el cliente');
      exigir(pago.cuenta?.telefono, 'el cliente no ve la cuenta del comercio');
      igual(
        (await comercio('POST', `/datos/restaurante/pedidos/${id}/listo`, {})).estado,
        409,
        'marcar listo sin la diferencia pagada',
      );
      ok(
        await cliente('POST', `/datos/pedidos/${id}/pago-comida`, {
          referencia: `${Date.now()}`.slice(-8),
        }),
        'el cliente reporta la diferencia',
      );
      ok(
        await comercio('POST', `/datos/restaurante/pedidos/${id}/pago-comida`, { llego: true }),
        'el comercio dice «Me llegó»',
      );
    } else {
      igual(pago.estado, 'confirmado', 'el pago cubierto, con el conductor asegurado');
      igual(pago.cuenta, null, 'la cuenta del comercio en un pedido ya pagado');
    }
    ok(await comercio('POST', `/datos/restaurante/pedidos/${id}/listo`, {}), 'listo');
    await ubicar(LOCAL_REST);
    igual(
      (
        await conductor('POST', `/datos/repartidor/pedidos/${id}/verificar`, {
          codigo: 'tumbite:pedido:otro',
        })
      ).estado,
      409,
      'el código de otra bolsa',
    );
    // El código QR de la pantalla del comercio lleva el pedido; con la foto, sale en camino.
    ok(
      await conductor('POST', `/datos/repartidor/pedidos/${id}/verificar`, {
        codigo: `tumbite:pedido:${id}`,
      }),
      'código de la bolsa',
    );
    const recogida = ok(
      await foto(id, 'foto-recogida', FOTO_BOLSA, LOCAL_REST),
      'foto de recogida',
    );
    igual(recogida.salio, true, 'salir en camino con código y foto');
    await ubicar(CASA);
    ok(await foto(id, 'foto-entrega', FOTO_PUERTA, CASA), 'foto de entrega');
    ok(
      await conductor('POST', `/datos/repartidor/pedidos/${id}/entregado`, {
        ...CASA,
        modo: 'puerta',
      }),
      'desliza para entregar',
    );
    const cobro = ok(
      await conductor('POST', `/datos/repartidor/pedidos/${id}/cobre`, { montoRecibido: enMano }),
      'cobré',
    );
    igual(cobro.cobroEstado, 'confirmado', 'el cobro de la carrera');
    const f = ok(await cliente('GET', `/datos/pedidos/${id}`), 'el pedido').pedido;
    igual(f.estado, 'entregado', 'el estado final del pedido');
    igual(f.conciliacionEstado, 'conciliado', 'la conciliación del pedido');
    const despues = await saldo();
    igual(despues.reservado, antes.reservado, 'lo apartado del conductor');
    igual(despues.disponible, antes.disponible, 'el saldo disponible del conductor');
    return { antes: antes.disponible, despues: despues.disponible };
  }
  const saldoAntes = await saldoComercio();
  const s1 = await recorrer(p1.pedidoId, enMano1, 0);
  igual(
    await saldoComercio(),
    saldoAntes,
    'el saldo del comercio con la comida pagada por el cupón',
  );
  casos.push(
    `el comercio acepta y deja listo sin tocar «Me llegó»; el conductor comprueba el código, la foto, entrega y cobra ${enMano1}; entregado y conciliado (su saldo: ${s1.antes} → ${s1.despues})`,
  );
  igual((await tique(usado)).estado, 'usado', 'el cupón del pedido entregado');
  const YA = 'Ese cupón ya se usó.';
  const cuantos = async () =>
    (ok(await cliente('GET', '/datos/mis-pedidos'), 'mis pedidos').pedidos ?? []).length;
  const antesDeRechazos = await cuantos();
  rechaza(await probar(usado), 409, YA, 'el cupón usado en el carrito');
  rechaza(await pedirCon(usado), 409, YA, 'un segundo pedido con el cupón usado');
  casos.push(`el cupón queda usado y no sirve otra vez («${YA}»)`);

  // ── 6. Los bordes: de otro comercio, un pedido más caro y un cupón anulado. ──
  const DE_OTRO = `Este cupón es para pedir en ${ajeno.nombre}.`;
  rechaza(await probar(loteAjeno.codigos[0]), 409, DE_OTRO, 'el cupón de otro comercio');
  rechaza(await pedirCon(loteAjeno.codigos[0]), 409, DE_OTRO, 'pedir con el de otro comercio');
  igual(await cuantos(), antesDeRechazos, 'pedidos creados por un cupón rechazado');
  casos.push(`el cupón de otro comercio no sirve («${DE_OTRO}») y no deja ningún pedido`);

  const p2 = ok(await pedirCon(conDiferencia, 2), 'pedir dos combos con un cupón');
  const enMano2 = await cuadrar(p2, 2);
  igual(p2.pagoComida.estado, 'esperando_conductor', 'el pago de la diferencia');
  await recorrer(p2.pedidoId, enMano2, PRECIO);
  // La comisión, con la regla que el servidor congeló en ESTE pedido y calculada aquí aparte: solo
  // sobre la diferencia, nunca sobre la comida entera (lo del cupón no paga comisión).
  const pago2 = ok(await interno('pago', { pedidoId: p2.pedidoId }), 'el pago de la diferencia');
  igual(pago2.estado, 'confirmado', 'el pago de la diferencia');
  igual(pago2.monto, PRECIO, 'el monto sobre el que se cobra la comisión');
  const comision = comisionDe(pago2.regla, PRECIO);
  igual(pago2.comision, comision, 'la comisión anotada en el pago (solo sobre la diferencia)');
  igual(
    saldoAntes - (await saldoComercio()),
    comision,
    'lo que bajó el saldo del comercio (comisión solo sobre la diferencia)',
  );
  igual((await tique(conDiferencia)).estado, 'usado', 'el cupón del pedido más caro');
  casos.push(
    `pedido de ${PRECIO * 2} con un cupón de ${PRECIO}: el cliente le paga la diferencia (${PRECIO}) al comercio y ${enMano2} al conductor; entregado y conciliado (comisión del comercio: ${comision}, exacta y solo sobre la diferencia; regla ${pago2.regla ? `${pago2.regla.regla.pb / 100} %` : 'sin comisión'})`,
  );

  const anulado = ok(await gerente('POST', `food-coupons/${lote.lote}/void`), 'anular');
  igual(anulado.anulados, 1, 'los cupones anulados (solo el que nadie usó)');
  igual((await tique(sobrante)).estado, 'anulado', 'el cupón anulado');
  igual((await tique(usado)).estado, 'usado', 'el cupón usado, después de anular el resto');
  const NO_ESTA = 'Ese cupón ya no está disponible.';
  rechaza(await probar(sobrante), 409, NO_ESTA, 'el cupón anulado en el carrito');
  rechaza(await pedirCon(sobrante), 409, NO_ESTA, 'pedir con el cupón anulado');
  casos.push(`el Gerente anula lo que sobró (1; los usados no se tocan) y no sirve («${NO_ESTA}»)`);

  const cuenta = ok(await gerente('GET', 'food-coupons'), 'sus lotes').lotes.find(
    (l) => l.lote === lote.lote,
  );
  igual(
    JSON.stringify([cuenta.libres, cuenta.enPedido, cuenta.usados, cuenta.anulados]),
    JSON.stringify([0, 0, 2, 1]),
    'las cuentas del lote (libres, en pedido, usados, anulados)',
  );
  const salud = saludDelGuion(await pedir('GET', '/datos/salud'));
  igual(salud.piezas?.pagoComida, 'ok', 'la salud del pago de la comida');
  casos.push(
    'el lote cuadra (2 usados, 1 anulado) y la salud del pago de la comida sigue en verde',
  );
} catch (e) {
  // Lo que alcanzó a pasar antes del fallo, para no buscarlo a ciegas.
  console.error(JSON.stringify({ ok: false, vuelta: VUELTA, casos }, null, 2));
  throw e;
} finally {
  const fallas = [];
  const cerrar = async (que, hacer) => {
    try {
      const r = await hacer();
      if (r && r.estado >= 300) fallas.push(`${que}: ${r.estado} ${r.d.error ?? ''}`);
    } catch (e) {
      fallas.push(`${que}: ${e instanceof Error ? e.message : e}`);
    }
  };
  await cerrar('pedidos abiertos', cerrarColgados);
  // Los que nadie usó no se quedan sueltos: los anotados y los que diga el servidor, por si se perdió
  // la respuesta de una compra. Va antes de cerrarle los permisos y la sesión al Gerente.
  if (permisosTocados) {
    await cerrar('mirar los lotes del Gerente', async () => {
      for (const p of PERMISOS) ok(await ponerPermiso(p, true), `encender ${p}`);
      for (const l of await lotesConLibres()) if (!lotes.includes(l)) lotes.push(l);
    });
    for (const l of lotes)
      await cerrar(`anular lo que sobró de ${l}`, () =>
        equipo('POST', '/datos/admin/cupones-comida/anular', { lote: l }),
      );
    await cerrar('cupones libres', async () => {
      const quedan = await lotesConLibres();
      exigir(!quedan.length, `quedaron cupones libres en ${quedan.join(', ')}`);
    });
  }
  if (permisosTocados)
    for (const p of [...PERMISOS].reverse())
      await cerrar(`permiso ${p}`, () => ponerPermiso(p, false));
  await cerrar('limpieza', () => interno('limpiar'));
  if (fallas.length) {
    console.error(`LA LIMPIEZA FALLÓ: ${fallas.join(' · ')}`);
    process.exitCode = 1;
  } else
    casos.push(
      'limpieza: permisos cerrados, como nacen, cupones sin usar anulados, comercios cerrados, Gerente suspendido y nadie con sesión',
    );
}
const cuenta = await pedir('POST', '/datos/interno/diagnostico/vuelta', { id: VUELTA }, undefined, {
  'x-reloj-secreto': SECRETO,
});
console.log(
  JSON.stringify({ ok: !process.exitCode, vuelta: VUELTA, filas: cuenta.d, casos }, null, 2),
);
