// C-GERENTE-DEMO (7 dic 2026): arma el Gerente de Zona de demostración en un sitio de pruebas o una
// vista previa (nunca producción) con las rutas de siempre: el Gerente y su caja (ruta interna), Moto
// abierta en su ciudad y seis conductores dados de alta con sus fotos por el equipo (aprobados), de los
// que tres quedan conectados. Deja impresos el enlace del panel y el celular del Gerente.
// Uso: URL_PRUEBAS=<url> RELOJ_SECRETO=<secreto> node scripts/staging/armar-gerente-demo.mjs [--reiniciar-pin]
const url = (process.env.URL_PRUEBAS || '').replace(/\/$/, '');
const secreto = process.env.RELOJ_SECRETO || '';
if (!url || !secreto) {
  console.error('Faltan URL_PRUEBAS y RELOJ_SECRETO.');
  process.exit(2);
}
if (/(^|\.)divoox\.com$|^(www\.)?tumbite\.com$/.test(new URL(url).host))
  throw new Error('Solo en un sitio de pruebas o una vista previa.');

const interno = async (cuerpo) => {
  const r = await fetch(`${url}/datos/interno/diagnostico/gerente/demo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-reloj-secreto': secreto },
    body: JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`No se pudo armar (${r.status}): ${JSON.stringify(d)}`);
  return d;
};

const d = await interno({ reiniciarPin: process.argv.includes('--reiniciar-pin') });
const equipo = { authorization: `Bearer ${d.equipo}` };

// Moto abierta en la ciudad de demostración (la misma ruta del superadmin).
const abrir = await fetch(`${url}/datos/admin/viajes/ciudades`, {
  method: 'POST',
  headers: { ...equipo, 'content-type': 'application/json' },
  body: JSON.stringify({
    servicio: 'moto',
    zona: {
      id: d.zona,
      nombre: 'Ciudad de demostración',
      lat: 10.2,
      lng: -68.0,
      radioKm: 15,
      zonaHoraria: 'America/Caracas',
    },
    motivo: 'Demostración del panel del Gerente de Zona',
  }),
});
if (abrir.status !== 201) throw new Error(`Moto no abrió (${abrir.status}): ${await abrir.text()}`);

// Seis conductores con datos neutros, dados de alta por el equipo con sus fotos (quedan aprobados).
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const gente = [
  'Andrés Ejemplo',
  'Brenda Muestra',
  'Carlos Ejemplo',
  'Diana Muestra',
  'Eduardo Ejemplo',
  'Fabiola Muestra',
];
for (const [i, nombre] of gente.entries()) {
  const n = String(i + 1).padStart(2, '0');
  const f = new FormData();
  const campos = {
    nombre,
    telefono: `04140000${String(210 + i)}`,
    zonaId: d.zona,
    fechaNacimiento: `199${i}-05-1${i}`,
    cedula: `V-20.000.0${n}`,
    marca: 'Moto Ejemplo',
    modelo: '150',
    color: 'Rojo',
    anio: '2023',
    placa: `AA${String(i + 1)}B${n}C`,
    consentimiento: 'si',
  };
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  for (const foto of ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'])
    f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
  const r = await fetch(`${url}/datos/admin/kyc/alta-conductor`, {
    method: 'POST',
    headers: equipo,
    body: f,
  });
  const t = await r.text();
  // 409: ya estaba dado de alta en una corrida anterior.
  if (r.status !== 201 && r.status !== 409)
    throw new Error(`Alta de ${nombre} (${r.status}): ${t}`);
  console.log(`conductor ${nombre}: ${r.status === 201 ? 'dado de alta' : 'ya estaba'}`);
}

// Saldo promocional para los regalos de 5 dólares a los conductores (la misma carga del superadmin;
// la referencia fija hace que no se cargue dos veces).
const promo = await fetch(`${url}/datos/admin/agentes/${d.agente}/promo`, {
  method: 'POST',
  headers: { ...equipo, 'content-type': 'application/json' },
  body: JSON.stringify({
    accion: 'cargar',
    monto: 5000,
    motivo: 'Saldo promocional de la demostración',
    idem: 'demo-gerente-promo-1',
  }),
});
if (!promo.ok) throw new Error(`Saldo promocional (${promo.status}): ${await promo.text()}`);
console.log(`promocional=${(await promo.json()).disponible}`);

const fin = await interno({ conectar: 3 });
console.log(`conectados=${fin.conectados}`);
console.log(`panel=${url}/es/gerente`);
console.log(`celular=${d.telefono}`);
console.log(`pin=${fin.tienePin ? 'ya creado' : 'lo crea al entrar'}`);
