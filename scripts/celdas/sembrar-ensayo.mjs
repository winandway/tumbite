#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: el archivo SQL lo arma este mismo guion en una carpeta temporal */
// C-BASE-POR-PAIS (V4, 17 dic 2026) — Venezuela. Siembra datos INVENTADOS en la base central de la
// vista previa de una rama, para ensayar la mudanza de un estado con volumen: cuentas, dinero, viajes y
// pedidos en Carabobo (Valencia), Mérida (El Vigía) y Bolívar (Ciudad Guayana). Nunca producción ni el
// sitio de pruebas compartido: el guion se niega con cualquier base que no sea «divoox-preview-…».
//
// Uso: node scripts/celdas/sembrar-ensayo.mjs <rama> [--por-estado 1] [--relleno 0]
//   --relleno N: N historiales por cuenta (avisos, entradas, conexiones, mensajes…), para mover tantas filas
//   como tiene de verdad un estado.
//   Todas las cuentas sembradas tienen la clave del archivo ~/.config/tumbite/ensayo-celdas-clave
//   (se crea sola la primera vez; nunca se imprime). Correos: zz-ens-<estado>-<papel>-<n>@ejemplo.com.
import { execFileSync } from 'node:child_process';
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { nombreVistaPrevia, validarBaseVistaPrevia } from '../vista-previa/reglas.mjs';

const rama = process.argv[2];
if (!rama) {
  console.error('Uso: node scripts/celdas/sembrar-ensayo.mjs <rama> [--por-estado 1]');
  process.exit(2);
}
const i = process.argv.indexOf('--por-estado');
const ESCALA = i > 0 ? Math.max(1, Number(process.argv[i + 1]) || 1) : 1;
const r = process.argv.indexOf('--relleno');
const RELLENO = r > 0 ? Math.max(0, Number(process.argv[r + 1]) || 0) : 0;
const base = nombreVistaPrevia(rama);
validarBaseVistaPrevia({ nombre: base });
if (!/^divoox-preview-[a-z0-9-]+$/.test(base))
  throw new Error(`PARADA: ${base} no es una vista previa`);

const carpeta = join(homedir(), '.config', 'tumbite');
const archivoClave = join(carpeta, 'ensayo-celdas-clave');
if (!existsSync(archivoClave)) {
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  writeFileSync(archivoClave, randomBytes(18).toString('base64url'), { mode: 0o600 });
}
const CLAVE = readFileSync(archivoClave, 'utf8').trim();
// El mismo formato del servidor (cripto.ts → hashClave): pbkdf2$100000$sal$hash.
const sal = randomBytes(16);
const HASH = `pbkdf2$100000$${sal.toString('base64')}$${pbkdf2Sync(CLAVE, sal, 100_000, 32, 'sha256').toString('base64')}`;

const ESTADOS = [
  { e: 'car', zona: 'VE-CAR-VALENCIA', nombre: 'Valencia', lat: 10.162, lng: -68.0077 },
  { e: 'mer', zona: 'VE-MER-ELVIGIA', nombre: 'El Vigía', lat: 8.6219, lng: -71.6506 },
  { e: 'bol', zona: 'VE-BOL-GUAYANA', nombre: 'Ciudad Guayana', lat: 8.2968, lng: -62.7114 },
];
const N = {
  clientes: 120 * ESCALA,
  conductores: 40 * ESCALA,
  comercios: 8,
  viajes: 200 * ESCALA,
  pedidos: 150 * ESCALA,
};

const q = (v) =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const filas = [];
const ins = (tabla, obj) =>
  filas.push(
    `INSERT OR IGNORE INTO ${tabla} (${Object.keys(obj).join(', ')}) VALUES (${Object.values(obj).map(q).join(', ')});`,
  );

for (const s of ESTADOS) {
  ins('zonas', {
    id: s.zona,
    nombre: s.nombre,
    pais: 'VE',
    moneda: 'USD',
    zona_horaria: 'America/Caracas',
    lat: s.lat,
    lng: s.lng,
    radio_km: 20,
    activa: 1,
  });
  const usuario = (papel, n, rol) => {
    const id = `zz-ens-${s.e}-${papel}-${n}`;
    ins('usuarios', {
      id,
      correo: `${id}@ejemplo.com`,
      nombre: `Persona Ensayo ${s.e.toUpperCase()} ${papel}${n}`,
      rol,
      clave_hash: HASH,
      zona_id: s.zona,
      // Celulares que no existen, distintos en cada estado: el Gerente busca a su conductor por el suyo.
      ...(papel === 'k'
        ? {
            telefono: `+58414${ESTADOS.indexOf(s)}0${String(n).padStart(5, '0')}`,
            telefono_canonico: `58414${ESTADOS.indexOf(s)}0${String(n).padStart(5, '0')}`,
          }
        : {}),
    });
    if (papel === 'k') ins('repartidores', { usuario_id: id, zona_id: s.zona });
    return id;
  };
  const clientes = Array.from({ length: N.clientes }, (_, n) => usuario('c', n, 'cliente'));
  const conductores = Array.from({ length: N.conductores }, (_, n) =>
    usuario('k', n, 'repartidor'),
  );
  const comercios = Array.from({ length: N.comercios }, (_, n) => {
    const dueno = usuario('r', n, 'restaurante');
    const id = `zz-ens-${s.e}-rest-${n}`;
    ins('restaurantes', {
      id,
      dueno_id: dueno,
      nombre: `Comercio Ensayo ${s.e.toUpperCase()} ${n}`,
      estado: 'aprobado',
      zona_id: s.zona,
      lat: s.lat,
      lng: s.lng,
    });
    return id;
  });
  // El Gerente de la ciudad, con su caja y su sesión del panel abierta (ensayo-estado.mjs la usa).
  const ge = usuario('g', 0, 'cliente');
  ins('equipos', {
    id: `zz-ens-${s.e}-eq`,
    nombre: `Equipo Ensayo ${s.nombre}`,
    lider_id: ge,
    codigo: `ZZENS${s.e.toUpperCase()}`,
    zona_id: s.zona,
  });
  ins('gerentes_zona', {
    id: `zz-ens-${s.e}-gz`,
    usuario_id: ge,
    zona_id: s.zona,
    equipo_id: `zz-ens-${s.e}-eq`,
    inicio_en: '2026-12-01 00:00:00',
  });
  ins('agentes_ciudad', { zona_id: s.zona, activo: 1, paga_en: 'USD' });
  ins('agentes', {
    id: `zz-ens-${s.e}-ag`,
    nombre: `Gerente Ensayo ${s.nombre}`,
    correo: `zz-ens-${s.e}-ag@ejemplo.com`,
    zona_id: s.zona,
    usuario_id: ge,
  });
  const galleta = createHash('sha256').update(`gerente:${s.e}:${CLAVE}`).digest('hex');
  ins('agentes_sesiones', {
    id: createHash('sha256').update(galleta).digest('hex'),
    agente_id: `zz-ens-${s.e}-ag`,
    verificada: 1,
    vista_en: '2099-01-01 00:00:00',
    expira_en: '2099-01-01 00:00:00',
  });
  // El dinero: cada conductor recarga y paga comisiones (centavos de dólar, en su bolsillo prepago).
  for (const [n, k] of conductores.entries()) {
    ins('libro', {
      id: `zz-ens-${s.e}-l-${n}-0`,
      cuenta_id: k,
      bolsillo: 'prepago',
      pais: 'VE',
      moneda: 'USD',
      monto: 2000 + n,
      concepto: 'carga',
    });
    for (let j = 1; j <= 3; j++)
      ins('libro', {
        id: `zz-ens-${s.e}-l-${n}-${j}`,
        cuenta_id: k,
        bolsillo: 'prepago',
        pais: 'VE',
        moneda: 'USD',
        monto: -(100 + j * 7),
        concepto: 'comision',
      });
  }
  for (let n = 0; n < N.viajes; n++) {
    const id = `zz-ens-${s.e}-op-${n}`;
    const terminado = n % 10 !== 0;
    ins('operaciones', {
      id,
      servicio_id: 'moto',
      tipo_operacion: 'viaje_pasajero',
      cliente_id: clientes[n % clientes.length],
      conductor_id: terminado ? conductores[n % conductores.length] : null,
      zona_id: s.zona,
      estado_general: terminado ? 'terminada' : 'cancelada',
    });
    ins('viajes', {
      operacion_id: id,
      estado: terminado ? 'terminado' : 'cancelado',
      ultimo_actor: 'sistema',
      ultima_clave: `ensayo-${n}`,
      origen_lat: s.lat,
      origen_lng: s.lng,
      origen_direccion: `Plaza ${s.nombre}`,
      destino_lat: s.lat + 0.01,
      destino_lng: s.lng + 0.01,
      destino_direccion: `Centro ${s.nombre}`,
      pin_recogida: String(1000 + (n % 9000)),
      total_final_centavos: terminado ? 150 + (n % 50) : null,
    });
  }
  for (let n = 0; n < N.pedidos; n++)
    ins('pedidos', {
      id: `zz-ens-${s.e}-p-${n}`,
      cliente_id: clientes[(n * 7) % clientes.length],
      restaurante_id: comercios[n % comercios.length],
      repartidor_id: conductores[(n * 3) % conductores.length],
      estado: 'entregado',
      lineas_json: '[]',
      subtotal: 1000,
      envio: 200,
      servicio: 50,
      cargo_pequeno: 0,
      propina: 0,
      total: 1250,
      comision: 100,
      pago_restaurante: 900,
      pago_repartidor: 200,
      complemento: 0,
      ganancia: 150,
      plan: 'inicial',
      direccion: `Calle ${n}, ${s.nombre}`,
      // Como el pedido real (rutas/pedidos.ts): la zona del comercio. Sin ella queda la de fábrica.
      zona_id: s.zona,
    });
}

// El relleno lo arma la propia base: una fila por cuenta y vuelta, con textos del largo de los reales.
const LARGO = 'Aviso inventado para el ensayo de la mudanza, del largo de un aviso de verdad.';
for (let n = 0; n < RELLENO; n++)
  filas.push(
    `INSERT INTO avisos_enviados (usuario_id, tipo, titulo_es, cuerpo_es, titulo_en, cuerpo_en) SELECT id, 'ensayo', 'Ensayo ${n}', ${q(LARGO)}, 'Test ${n}', ${q(LARGO)} FROM usuarios WHERE id LIKE 'zz-ens-%';`,
    `INSERT OR IGNORE INTO embudo_cuenta (usuario_id, paso) SELECT id, 'ensayo-${n}' FROM usuarios WHERE id LIKE 'zz-ens-%';`,
    `INSERT OR IGNORE INTO comunicaciones (usuario_id, id, canal, asunto, texto) SELECT id, 'ens-${n}', 'push', 'Ensayo', ${q(LARGO)} FROM usuarios WHERE id LIKE 'zz-ens-%';`,
    `INSERT INTO rastro_cuenta (usuario_id, tipo, app) SELECT id, 'entrada', 'cliente' FROM usuarios WHERE id LIKE 'zz-ens-%';`,
    `INSERT OR IGNORE INTO aparatos_usuario (usuario_id, huella) SELECT id, 'ensayo-${n}' FROM usuarios WHERE id LIKE 'zz-ens-%';`,
    `INSERT INTO historial_conexion (conductor_id, zona_id, evento, motivo, origen) SELECT id, zona_id, 'desconectado', 'ensayo', 'app' FROM usuarios WHERE id LIKE 'zz-ens-%-k-%';`,
    `INSERT OR IGNORE INTO sms_enviados (id, usuario_id, tipo, estado, texto) SELECT 'ens-${n}-' || id, id, 'ensayo', 'enviado', ${q(LARGO)} FROM usuarios WHERE id LIKE 'zz-ens-%';`,
  );

const dir = mkdtempSync(join(tmpdir(), 'sembrar-ensayo-'));
try {
  const archivo = join(dir, 'semilla.sql');
  writeFileSync(archivo, filas.join('\n'));
  const env = process.env.CLOUDFLARE_API_TOKEN
    ? process.env
    : { ...process.env, HOME: join(homedir(), '.tumbite-cloudflare') };
  execFileSync('npx', ['wrangler', 'd1', 'execute', base, '--remote', '--yes', '--file', archivo], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env,
  });
  console.log(
    `sembrado en ${base}: ${filas.length} filas (3 estados × ${N.clientes} clientes, ${N.conductores} conductores, ${N.viajes} viajes, ${N.pedidos} pedidos)`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
