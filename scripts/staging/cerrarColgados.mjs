/**
 * C-GUIONES-CIERRAN-COLGADOS (26 dic 2026) — todos los países. Los guiones de viajes usan cuentas FIJAS
 * y la base de la vista previa se conserva entre vueltas. Si un empuje nuevo cancela la corrida a mitad
 * de un viaje, ese viaje queda abierto y la vuelta siguiente no puede preparar a su conductor (409).
 *
 * Antes cada guion miraba UN viaje del pasajero, pedía «terminar» o «cancelar» y no leía la respuesta:
 * con una parada por hacer el servidor contesta 409 «Te falta una parada» y nadie se enteraba.
 *
 * Ahora se cierra TODO lo abierto, del conductor y del pasajero, siempre por la API (así la comisión
 * apartada, el saldo y la autorización de la tarjeta se sueltan o se cobran por el camino normal), se
 * vuelve a mirar, y si algo no cierra el error dice qué viaje, en qué estado y qué contestó el servidor.
 */
const VUELTAS_MAXIMAS = 4;
const PARADAS_MAXIMAS = 12;
const dormirDe = (ms) => new Promise((listo) => setTimeout(listo, ms));
const bien = (r) => r.estado >= 200 && r.estado < 300;

/**
 * `pedir(metodo, ruta, cuerpo, token, cabeceras)` es el de cada guion y devuelve `{ estado, d }`.
 * `pasajeros`: `{ token, servicios }` (`servicios`: '' el viaje de siempre, 'carga' o 'envios').
 * `conductores`: `{ nombre, token }`, todas las cuentas de conductor del guion.
 */
export async function cerrarColgados({
  pedir,
  vuelta,
  pasajeros,
  conductores,
  avisar = console.error,
  dormir = dormirDe,
}) {
  let claves = 0;
  let pasos = [];
  const mirar = async (ruta, token) => {
    const r = await pedir('GET', ruta, undefined, token);
    if (!bien(r))
      throw new Error(`no se pudo mirar ${ruta}: ${r.estado} ${r.d.error ?? ''}`.trim());
    return r.d;
  };
  /** Un paso con su clave propia; lo que contestó el servidor queda anotado. */
  const hacer = async (viaje, ruta, token, cuerpo = {}) => {
    const r = await pedir('POST', ruta, cuerpo, token, {
      'idempotency-key': `colgado-${++claves}-${Date.now().toString(36)}-${vuelta}`.slice(0, 80),
    });
    pasos.push(`${ruta.split(viaje.id)[1]} → ${r.estado}${r.d.error ? ` ${r.d.error}` : ''}`);
    return r;
  };

  /** Todo lo abierto de las cuentas del guion, sin repetir: lo ve su conductor, su pasajero o los dos. */
  const buscarAbiertos = async () => {
    const abiertos = new Map();
    const anotar = (id, dato) => abiertos.set(id, { ...abiertos.get(id), id, ...dato });
    for (const { token, servicios = [''] } of pasajeros) {
      for (const s of servicios) {
        const d = await mirar(`/datos/viajes/actual${s ? `?servicio=${s}` : ''}`, token);
        if (d.viaje)
          anotar(d.viaje.id, {
            estado: d.viaje.estado,
            pasajero: token,
            paradas: d.viaje.paradas ?? [],
            pinEntrega: d.paquete?.pinEntrega,
          });
      }
      // Una reserva olvidada sale a buscar conductor horas después, en medio de otra vuelta.
      const { programados } = await mirar('/datos/viajes/programados', token);
      for (const p of programados ?? []) anotar(p.id, { estado: 'programado', pasajero: token });
    }
    for (const { nombre, token } of conductores) {
      const { operacion } = await mirar('/datos/conductor/operaciones/actual', token);
      if (operacion)
        anotar(operacion.id, {
          estado: operacion.estado,
          conductor: token,
          nombre,
          paradas: operacion.paradas ?? [],
        });
    }
    return [...abiertos.values()];
  };

  const cerrarParadas = async (v) => {
    let { paradas } = v;
    for (let i = 0; i < PARADAS_MAXIMAS; i++) {
      const p =
        paradas.find((x) => x.estado === 'en_parada') ??
        paradas.find((x) => x.estado === 'pendiente');
      if (!p) return;
      const ruta = `/datos/conductor/operaciones/${v.id}/paradas/${p.orden}`;
      let r;
      if (p.estado === 'en_parada') r = await hacer(v, `${ruta}/seguir`, v.conductor);
      else {
        r = await hacer(v, `${ruta}/saltar`, v.conductor);
        // Con precio de la zona una parada no se salta: se hace, con la lectura del punto (como la
        // app cuando manda un paso guardado sin señal).
        if (!bien(r)) {
          const ahora = Date.now();
          r = await hacer(v, `${ruta}/llegue`, v.conductor, {
            sinSenal: {
              hechoEn: ahora,
              enviadoEn: ahora,
              lectura: { lat: p.lat, lng: p.lng, precisionM: 10, tomadaEn: ahora },
            },
          });
        }
      }
      if (!bien(r)) return;
      paradas = r.d.paradas ?? [];
    }
  };

  const cerrar = async (v) => {
    if (v.estado === 'programado')
      return hacer(v, `/datos/viajes/programados/${v.id}/cancelar`, v.pasajero);
    if (v.estado === 'en_curso') {
      if (!v.conductor) return void pasos.push('lo lleva un conductor que no es de este guion');
      await cerrarParadas(v);
      const cuerpo = v.pinEntrega ? { pinEntrega: v.pinEntrega } : {};
      return hacer(v, `/datos/conductor/operaciones/${v.id}/terminar`, v.conductor, cuerpo);
    }
    // Primero lo suelta el conductor: cancelar con el conductor asignado hace rato deja un cargo y
    // una deuda del pasajero que estorban a la vuelta nueva.
    if (v.conductor && ['asignado', 'conductor_llego'].includes(v.estado))
      await hacer(v, `/datos/conductor/operaciones/${v.id}/liberar`, v.conductor, {
        motivo: 'Vuelta de pruebas cortada',
      });
    if (v.pasajero) await hacer(v, `/datos/viajes/${v.id}/cancelar`, v.pasajero);
  };

  for (let i = 1; ; i++) {
    const abiertos = await buscarAbiertos();
    if (!abiertos.length) return;
    if (i > VUELTAS_MAXIMAS) {
      const quedan = abiertos.map(
        (v) => `viaje ${v.id} en «${v.estado}»${v.nombre ? ` de ${v.nombre}` : ''}`,
      );
      throw new Error(
        `quedó abierto de una vuelta anterior: ${quedan.join('; ')}. Lo último que contestó el servidor: ${pasos.join(' · ') || 'nada'}`,
      );
    }
    if (i > 1) await dormir(1500);
    pasos = [];
    for (const v of abiertos) {
      const desde = pasos.length;
      await cerrar(v);
      avisar(`colgado: viaje ${v.id} en «${v.estado}»: ${pasos.slice(desde).join(' · ')}`);
    }
  }
}

/**
 * Para el final del guion: no tapa el fallo que ya venía, pero tampoco se calla el suyo: el paso sale en
 * rojo (C-GUIONES-LIMPIEZA-DICE).
 */
export async function cerrarAlFinal(cerrarLoAbierto, avisar = console.error) {
  try {
    await cerrarLoAbierto();
  } catch (e) {
    avisar(`LA LIMPIEZA DE VIAJES FALLÓ: ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  }
}

/** Los pedidos de comida que quedaron abiertos: los cancela el equipo y se vuelve a mirar. */
export async function cerrarPedidosColgados({ cliente, equipo }) {
  const abiertos = async () => {
    const r = await cliente('GET', '/datos/mis-pedidos');
    if (!bien(r)) throw new Error(`mis pedidos: ${r.estado} ${r.d.error ?? ''}`.trim());
    return (r.d.pedidos ?? []).filter((p) => !['entregado', 'cancelado'].includes(p.estado));
  };
  const rechazos = [];
  for (const p of await abiertos()) {
    const r = await equipo('POST', `/datos/admin/pedidos/${p.id}/cancelar`, {
      motivo: 'Cierre de una vuelta de pruebas anterior',
    });
    if (!bien(r)) rechazos.push(`${p.id}: ${r.estado} ${r.d.error ?? ''}`);
  }
  const quedan = await abiertos();
  if (quedan.length)
    throw new Error(
      `quedan pedidos abiertos: ${quedan.map((p) => `${p.id} (${p.estado})`).join(', ')}; lo que contestó el servidor: ${rechazos.join(', ') || 'nada'}`,
    );
}
