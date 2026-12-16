// C-MAIN-SOLO-VERDE (12 dic 2026, plan CI/CD de Richard). Último trabajo de «verify» («verify-listo»):
// el único resultado que exige la protección de main. Junta lo que pasó con cada parte y solo sale en
// verde si todo lo que TENÍA que correr corrió y pasó. Un trabajo saltado sin motivo, cancelado o en
// rojo lo deja en rojo: así un «skipped» nunca pasa por bueno ante la protección de la rama.
import { fileURLToPath } from 'node:url';

/**
 * `r`: { previo, ya, ligero, completo, compuerta, visual, recorrido, congelados } con los resultados de GitHub
 * («success», «failure», «cancelled», «skipped»). Devuelve la lista de lo que falta (vacía = verde).
 */
export function veredicto(r) {
  const falta = [];
  if (r.previo !== 'success') return ['el trabajo «previo» no terminó bien'];
  const ya = r.ya === 'true';
  const ligero = r.ligero === 'true';
  if (ya) {
    // El commit ya tenía su verify completo: nada debía correr otra vez, pero si corrió, que pase.
    for (const [nombre, v] of [
      ['compuerta', r.compuerta],
      ['candado visual', r.visual],
      ['recorrido', r.recorrido],
      ['módulos congelados', r.congelados],
    ])
      if (v !== 'skipped' && v !== 'success') falta.push(`${nombre}: ${v || 'sin resultado'}`);
    return falta;
  }
  if (r.compuerta !== 'success') falta.push(`compuerta: ${r.compuerta || 'sin resultado'}`);
  // C-MODULOS-CONGELADOS: corre también con «ligero» (descongelar es tocar un documento).
  if (r.congelados !== 'success')
    falta.push(`módulos congelados: ${r.congelados || 'sin resultado'}`);
  for (const [nombre, v] of [
    ['candado visual', r.visual],
    ['recorrido', r.recorrido],
  ]) {
    // C-VERIFY-PANTALLAS-EN-TRENES: en una rama suelta las pantallas no corren aquí (corren en su vista
    // previa y en el tren). Solo cuenta si el flujo dijo «completo=false»; sin dato, se exige todo.
    const ramaSuelta = r.completo === 'false';
    const saltadoConMotivo = (ligero || ramaSuelta) && v === 'skipped';
    if (v !== 'success' && !saltadoConMotivo) falta.push(`${nombre}: ${v || 'sin resultado'}`);
  }
  return falta;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const e = process.env;
  const falta = veredicto({
    previo: e.PREVIO,
    ya: e.YA,
    ligero: e.LIGERO,
    completo: e.COMPLETO,
    compuerta: e.COMPUERTA,
    visual: e.VISUAL,
    recorrido: e.RECORRIDO,
    congelados: e.CONGELADOS,
  });
  if (falta.length) {
    console.error(`::error::verify NO está listo. Falta: ${falta.join('; ')}`);
    process.exit(1);
  }
  console.log('verify listo: todo lo que tenía que correr pasó.');
}
