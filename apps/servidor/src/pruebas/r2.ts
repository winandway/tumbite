/** Almacén de archivos de mentira, en memoria, para las pruebas (nunca toca el R2 real). */
export function crearAlmacenPruebas() {
  const datos = new Map<
    string,
    { bytes: Uint8Array; tipo?: string; cache?: string; subido: Date }
  >();
  const bucket = {
    async put(
      clave: string,
      valor: Uint8Array | string,
      op?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
    ) {
      datos.set(clave, {
        bytes: typeof valor === 'string' ? new TextEncoder().encode(valor) : valor,
        tipo: op?.httpMetadata?.contentType,
        cache: op?.httpMetadata?.cacheControl,
        // Como el R2 real: la hora en que se subió (C-COPIA-A-SU-HORA la lee en las copias viejas).
        subido: new Date(),
      });
      return {};
    },
    // Como el R2 real: con `range` entrega solo esa parte del archivo.
    async get(clave: string, op?: { range?: { offset: number; length: number } }) {
      const d = datos.get(clave);
      if (!d) return null;
      const parte = op?.range
        ? d.bytes.slice(op.range.offset, op.range.offset + op.range.length)
        : d.bytes;
      return {
        body: new Blob([parte]).stream(),
        // Como el R2 real: la foto entera de una vez (la usa el motor de verificación).
        arrayBuffer: async () => new Blob([d.bytes]).arrayBuffer(),
        uploaded: d.subido,
        httpEtag: `"${clave.length}"`,
        // Como el R2 real: el tipo y la caché con que se guardó.
        httpMetadata: { contentType: d.tipo, cacheControl: d.cache },
        writeHttpMetadata(h: Headers) {
          if (d.tipo) h.set('content-type', d.tipo);
          if (d.cache) h.set('cache-control', d.cache);
        },
      };
    },
    // Como el R2 real: los datos de un archivo sin bajarlo (null si no existe).
    async head(clave: string) {
      const d = datos.get(clave);
      return d
        ? { key: clave, size: d.bytes.length, uploaded: d.subido, httpEtag: `"${clave.length}"` }
        : null;
    },
    // Como el R2 real: con `delimiter`, lo que está más adentro se agrupa en `delimitedPrefixes`; con
    // `limit`, entrega por páginas (`cursor`). Sin ellos, todo de una vez, como siempre.
    async list(op?: { prefix?: string; delimiter?: string; limit?: number; cursor?: string }) {
      const prefijo = op?.prefix ?? '';
      const grupos = new Set<string>();
      const objects: { key: string; size: number; uploaded: Date }[] = [];
      for (const [key, d] of [...datos.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
        if (!key.startsWith(prefijo)) continue;
        const resto = key.slice(prefijo.length);
        const corte = op?.delimiter ? resto.indexOf(op.delimiter) : -1;
        if (corte >= 0) grupos.add(prefijo + resto.slice(0, corte + 1));
        else objects.push({ key, size: d.bytes.length, uploaded: d.subido });
      }
      const desde = Number(op?.cursor ?? 0);
      const hasta = op?.limit ? desde + op.limit : objects.length;
      const truncated = hasta < objects.length;
      return {
        objects: objects.slice(desde, hasta),
        delimitedPrefixes: [...grupos],
        truncated,
        cursor: truncated ? String(hasta) : undefined,
      };
    },
    async delete(claves: string | string[]) {
      for (const k of Array.isArray(claves) ? claves : [claves]) datos.delete(k);
    },
  };
  return { bucket: bucket as unknown as R2Bucket, datos };
}
