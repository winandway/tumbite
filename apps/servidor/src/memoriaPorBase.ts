/**
 * C-BASE-POR-PAIS (fase 2, 15 dic 2026): memoria del proceso SEPARADA POR BASE. Un mismo aislado
 * atiende peticiones de la central y de cada estado; una memoria con la llave sola (el lugar, la
 * ciudad) le serviría a Carabobo lo que leyó de Bolívar. Cada base tiene su propio mapa.
 */
export function memoriaPorBase<K, V>() {
  const mapas = new Map<D1Database | null, Map<K, V>>();
  return {
    /** El mapa de esa base (lo crea la primera vez). */
    de(db: D1Database | null | undefined): Map<K, V> {
      const llave = db ?? null;
      let m = mapas.get(llave);
      if (!m) {
        m = new Map<K, V>();
        mapas.set(llave, m);
      }
      return m;
    },
    /** Olvida todo, en todas las bases (al publicar un cambio o en las pruebas). */
    olvidar(): void {
      for (const m of mapas.values()) m.clear();
    },
  };
}
