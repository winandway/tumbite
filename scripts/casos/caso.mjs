#!/usr/bin/env node
/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. La puerta de las sesiones de trabajo a los
 * casos de soporte de las gerencias: con una orden se abre, se anota y se cierra un caso, sin escribir
 * nada a mano en la base. El token vive fuera del repositorio, en ~/.config/tumbite/casos-soporte-token.
 *
 *   node scripts/casos/caso.mjs personas
 *   node scripts/casos/caso.mjs lista [--estado abiertos|todos|recibido|en_proceso|esperando_gerente|resuelto] [--zona <id>]
 *   node scripts/casos/caso.mjs ver C-214
 *   node scripts/casos/caso.mjs buscar "retiro de Jean"          (número, código, nombre, tipo o texto)
 *   node scripts/casos/caso.mjs abrir VAL-2 --resumen "…" [--tipo recarga|retiro|verificacion|acceso|viaje|otro]
 *        [--urgencia alta] [--afectado "conductor:Nombre o celular"] [--entendimos "…"] [--hicimos "…"]
 *        [--falta "…"] [--te-toca "…"] [--interna "…"] [--lleva "…"]
 *   node scripts/casos/caso.mjs anotar C-214 [--estado en_proceso|esperando_gerente|recibido]
 *        [--entendimos "…"] [--hicimos "…"] [--falta "…"] [--te-toca "…"] [--interna "…"] [--lleva "…"]
 *   «ver» muestra la respuesta que preparó la IA; se manda (igual o corregida) con «anotar».
 *   node scripts/casos/caso.mjs cerrar C-214 --hicimos "…" --problema "…" --causa "…" --solucion "…"
 *        --tema "…" [--frases "…"] [--aviso-afectado "…"] [--interna "…"]
 *   node scripts/casos/caso.mjs correo VAL-2 persona@ejemplo.com  (a dónde le llegan sus casos)
 *   node scripts/casos/caso.mjs soluciones
 *   node scripts/casos/caso.mjs solucion <id> corregir|apagar|encender|arreglado [--solucion "…"] [--causa "…"] [--frases "…"]
 *
 * Dos capas: «entendimos», «hicimos», «falta» y «te-toca» le llegan por correo a quien pidió el caso;
 * «interna» es la nota técnica del equipo y nunca sale. Quién escribe: --quien <nombre> o CASOS_QUIEN.
 * Otro sitio (pruebas o una vista previa): CASOS_URL=https://… y CASOS_TOKEN_ARCHIVO=/ruta/al/token.
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// eslint-disable-next-line security/detect-non-literal-fs-filename -- es este mismo archivo
const USO = readFileSync(new URL(import.meta.url), 'utf8')
  .split('\n')
  .filter((l) => l.startsWith(' *   node') || l.startsWith(' *        '))
  .map((l) => l.slice(3))
  .join('\n');

export function leerArgumentos(argv) {
  const sueltos = [];
  const banderas = new Map();
  for (let i = 0; i < argv.length; i++) {
    const a = argv.at(i);
    if (a.startsWith('--')) {
      const valor = argv.at(i + 1);
      if (valor === undefined || valor.startsWith('--'))
        throw new Error(`A ${a} le falta su valor.`);
      banderas.set(
        a.slice(2).replace(/-([a-z])/g, (_, l) => l.toUpperCase()),
        valor,
      );
      i++;
    } else sueltos.push(a);
  }
  return { sueltos, banderas: Object.fromEntries(banderas) };
}

const PASO = ['entendimos', 'hicimos', 'falta', 'teToca', 'interna', 'lleva'];
const solo = (b, llaves) =>
  Object.fromEntries(Object.entries(b).filter(([k, v]) => llaves.includes(k) && v));

/** De la orden a la llamada: método, ruta y cuerpo. Sin red, para poder probarla. */
export function armarLlamada({ sueltos, banderas: b }) {
  const [orden, a, c] = sueltos;
  const falta = (que) => {
    throw new Error(`Falta ${que}.\n\n${USO}`);
  };
  const ref = () => encodeURIComponent(a ?? falta('el número del caso (C-214)'));
  switch (orden) {
    case 'personas':
      return { metodo: 'GET', ruta: '/personas' };
    case 'lista': {
      const q = new URLSearchParams(solo(b, ['estado', 'zona']));
      return { metodo: 'GET', ruta: `/casos${q.size ? `?${q}` : ''}` };
    }
    case 'ver':
      return { metodo: 'GET', ruta: `/casos/${ref()}` };
    case 'buscar':
      return {
        metodo: 'GET',
        ruta: `/buscar?${new URLSearchParams({ q: a ?? falta('qué buscar'), ...solo(b, ['pais']) })}`,
      };
    case 'abrir': {
      const cuerpo = {
        persona: a ?? falta('el código de quien lo pide (VAL-2)'),
        resumen: b.resumen ?? falta('--resumen'),
        ...solo(b, ['tipo', 'urgencia', ...PASO]),
      };
      if (b.afectado) {
        const [tipo, ...resto] = b.afectado.split(':');
        const buscar = resto.join(':').trim();
        if (!['conductor', 'cliente', 'comercio'].includes(tipo) || !buscar)
          throw new Error(
            '--afectado va así: "conductor:Nombre o celular" (o cliente:, o comercio:).',
          );
        cuerpo.afectado = { tipo, buscar };
      }
      return { metodo: 'POST', ruta: '/casos', cuerpo };
    }
    case 'anotar':
      return {
        metodo: 'POST',
        ruta: `/casos/${ref()}/paso`,
        cuerpo: {
          ...solo(b, ['estado', 'ciudadDe', ...PASO]),
          ...(b.corrige === 'si' ? { corrige: true } : {}),
        },
      };
    case 'cerrar': {
      const dados = Object.keys(solo(b, ['hicimos', 'problema', 'causa', 'solucion', 'tema']));
      for (const k of ['hicimos', 'problema', 'causa', 'solucion', 'tema'])
        if (!dados.includes(k)) falta(`--${k}`);
      if (b.avisoAfectado) b.avisoAlAfectado = b.avisoAfectado;
      return {
        metodo: 'POST',
        ruta: `/casos/${ref()}/cerrar`,
        cuerpo: solo(b, [
          'hicimos',
          'falta',
          'teToca',
          'problema',
          'causa',
          'solucion',
          'tema',
          'frases',
          'interna',
          'avisoAlAfectado',
        ]),
      };
    }
    case 'correo':
      return {
        metodo: 'PUT',
        ruta: `/personas/${encodeURIComponent(a ?? falta('el código (VAL-2)'))}/correo`,
        cuerpo: { correo: c ?? falta('el correo') },
      };
    case 'soluciones':
      return { metodo: 'GET', ruta: '/soluciones' };
    case 'solucion':
      return {
        metodo: 'POST',
        ruta: `/soluciones/${encodeURIComponent(a ?? falta('el id de la solución'))}`,
        cuerpo: {
          accion: c ?? falta('qué hacer (corregir, apagar, encender o arreglado)'),
          ...solo(b, ['solucion', 'causa', 'frases']),
        },
      };
    default:
      throw new Error(USO);
  }
}

function pintar(orden, d) {
  const linea = (c) =>
    `${`C-${c.numero}`.padEnd(7)} ${String(c.estado).padEnd(18)} ${String(c.codigo ?? '').padEnd(8)} ${String(
      c.ciudad ?? '',
    )
      .slice(0, 18)
      .padEnd(
        18,
      )} ${c.horas_quieto !== undefined ? `${String(c.horas_quieto).padStart(4)} h  ` : ''}${c.alarma ? 'ALARMA  ' : ''}${c.resumen}`;
  if (orden === 'personas')
    return d.personas
      .map(
        (p) =>
          `${p.codigo.padEnd(8)} ${p.cargo.padEnd(20)} ${p.ciudad.slice(0, 22).padEnd(22)} ${p.nombre}${p.tieneCorreo ? '' : '  (sin correo para sus casos)'}${p.abiertos ? `  · ${p.abiertos} abiertos` : ''}`,
      )
      .join('\n');
  if (orden === 'lista')
    return d.casos.length ? d.casos.map(linea).join('\n') : 'No hay casos así.';
  if (orden === 'ver') {
    const c = d.caso;
    const nota = (n) =>
      [
        `  [${n.creado_en}] ${n.autor}${n.desde_otra ? ` (OJO: escribió desde otra dirección, ${n.desde_otra}; no movió el caso)` : ''}${n.estado ? ` → ${n.estado}` : ''}${n.correo ? ` (correo: ${n.correo})` : ''}`,
        n.entendimos && `    Entendimos: ${n.entendimos}`,
        n.hicimos && `    Hicimos: ${n.hicimos}`,
        n.falta && `    Falta: ${n.falta}`,
        n.te_toca && `    Le toca: ${n.te_toca}`,
        n.texto && `    ${n.texto}`,
      ]
        .filter(Boolean)
        .join('\n');
    return [
      linea(c),
      `Tipo: ${c.tipo} · Urgencia: ${c.urgencia} · Lo lleva: ${c.lleva || 'nadie todavía'} · Afectado: ${c.afectado_nombre || 'nadie'}`,
      '',
      'LO QUE VE QUIEN LO PIDIÓ',
      ...d.publico.map(nota),
      ...(d.borrador
        ? [
            '',
            `RESPUESTA PREPARADA POR LA IA (no se ha enviado) · id ${d.borrador.id}`,
            nota({ ...d.borrador, autor: 'borrador', estado: '' }),
            `    Análisis: ${d.borrador.analisis}`,
            d.borrador.avisos && `    OJO: ${d.borrador.avisos}`,
          ]
        : []),
      ...(d.salioSola
        ? [
            '',
            'LA ÚLTIMA RESPUESTA SALIÓ SOLA. Si está mal: anotar --corrige si --hicimos "lo correcto".',
          ]
        : []),
      ...(d.ciudades?.length
        ? [
            '',
            `FALTA SU CIUDAD: ${d.ciudades.map((x) => `${x.ciudad} (${x.codigo})`).join(', ')}. Se fija con anotar --ciudad-de <código>.`,
          ]
        : []),
      '',
      'NOTA INTERNA (nunca sale)',
      ...(d.interno.length
        ? d.interno.map((n) => `  [${n.creado_en}] ${n.quien}: ${n.texto}`)
        : ['  (vacía)']),
    ]
      .filter((x) => typeof x === 'string')
      .join('\n');
  }
  if (orden === 'abrir' || orden === 'anotar' || orden === 'cerrar')
    return [
      `Listo: C-${d.caso.numero} quedó en «${d.caso.estado}».`,
      d.correo ? `Correo a quien lo pidió: ${d.correo}.` : '',
      d.cuentaEncontrada === false
        ? 'Ojo: no encontré la cuenta afectada en su ciudad; quedó solo el nombre.'
        : '',
      d.afectado === 'avisado' ? 'El afectado también recibió su aviso.' : '',
      d.subioALaFila
        ? 'Este problema ya se repitió tres veces: subió a la fila para arreglarlo de raíz.'
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  return JSON.stringify(d, null, 2);
}

async function principal() {
  const args = leerArgumentos(process.argv.slice(2));
  const quien = (args.banderas.quien ?? process.env.CASOS_QUIEN ?? 'gerencia').toLowerCase();
  delete args.banderas.quien;
  const llamada = armarLlamada(args);
  const archivo =
    process.env.CASOS_TOKEN_ARCHIVO ?? join(homedir(), '.config', 'tumbite', 'casos-soporte-token');
  let token;
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- la ruta del token, fuera del repositorio
    token = readFileSync(archivo, 'utf8').trim();
  } catch {
    throw new Error(`No encuentro el token de la puerta de casos en ${archivo}.`);
  }
  const base = (process.env.CASOS_URL ?? 'https://divoox.com').replace(/\/$/, '');
  const res = await fetch(`${base}/datos/casos-soporte/puerta${llamada.ruta}`, {
    method: llamada.metodo,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'x-quien': quien,
    },
    body: llamada.cuerpo ? JSON.stringify(llamada.cuerpo) : undefined,
  });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status}: ${datos.error ?? 'la puerta no respondió bien'}`);
  console.log(args.banderas.json ? JSON.stringify(datos, null, 2) : pintar(args.sueltos[0], datos));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  principal().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
