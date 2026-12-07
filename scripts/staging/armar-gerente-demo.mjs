// C-GERENTE-DEMO (7 dic 2026): arma el Gerente de Zona de demostración en un sitio de pruebas o una
// vista previa (nunca producción) y deja impresos el enlace del panel y su celular.
// Uso: URL_PRUEBAS=<url> RELOJ_SECRETO=<secreto> node scripts/staging/armar-gerente-demo.mjs [--reiniciar-pin]
const url = (process.env.URL_PRUEBAS || '').replace(/\/$/, '');
const secreto = process.env.RELOJ_SECRETO || '';
if (!url || !secreto) {
  console.error('Faltan URL_PRUEBAS y RELOJ_SECRETO.');
  process.exit(2);
}
if (/(^|\.)divoox\.com$|^(www\.)?tumbite\.com$/.test(new URL(url).host))
  throw new Error('Solo en un sitio de pruebas o una vista previa.');
const r = await fetch(`${url}/datos/interno/diagnostico/gerente/demo`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-reloj-secreto': secreto },
  body: JSON.stringify({ reiniciarPin: process.argv.includes('--reiniciar-pin') }),
});
const d = await r.json().catch(() => ({}));
if (!r.ok) {
  console.error(`No se pudo armar (${r.status}):`, d);
  process.exit(1);
}
console.log(`panel=${url}/es/gerente`);
console.log(`celular=${d.telefono}`);
console.log(`pin=${d.tienePin ? 'ya creado' : 'lo crea al entrar'}`);
