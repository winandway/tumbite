/**
 * C-FOTO-HDR-SE-VE (31 dic 2026, Richard: «cuando la abro, no se ve») — todos los países.
 *
 * Muchos celulares guardan la foto en «Ultra HDR»: un JPEG normal con una segunda imagen pegada (el
 * mapa de brillo). En una pantalla HDR, Chrome las combina; con algunas fotos el resultado sale entero
 * en negro o en blanco aunque la imagen normal esté sana. Aquí se apagan los avisos que anuncian esa
 * segunda imagen, así todo navegador pinta la normal.
 *
 * Solo cambia UN byte del nombre de cada aviso: el archivo mide lo mismo y los píxeles no se tocan ni
 * se recomprimen. Se aplica al servir; la evidencia guardada sigue intacta. Lo que no sea un JPEG con
 * estructura clara sale tal cual.
 */
const APP1 = 0xe1;
const APP2 = 0xe2;
const INICIO_ESCANEO = 0xda;

export function sinCapaHdr(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(bytes);
  if (b.at(0) !== 0xff || b.at(1) !== 0xd8) return b;
  const texto = (desde: number, hasta: number) =>
    new TextDecoder('latin1').decode(b.subarray(desde, hasta));
  let i = 2;
  while (i + 4 <= b.length && b.at(i) === 0xff) {
    const marca = b.at(i + 1);
    if (marca === 0xff) {
      i++;
      continue;
    }
    if (marca === INICIO_ESCANEO) break;
    const fin = i + 2 + (((b.at(i + 2) ?? 0) << 8) | (b.at(i + 3) ?? 0));
    if (fin < i + 4 || fin > b.length) break;
    if (marca === APP1 || marca === APP2) {
      const datos = texto(i + 4, fin);
      const anunciaHdr =
        marca === APP2
          ? datos.startsWith('MPF\0') || datos.startsWith('urn:iso:std:iso:ts:21496')
          : datos.startsWith('http://ns.adobe.com/') && datos.includes('hdr-gain-map');
      if (anunciaHdr) b[i + 4] = 0x58;
    }
    i = fin;
  }
  return b;
}
