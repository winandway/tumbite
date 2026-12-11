/**
 * C-NUNCA-MIAMI-POR-DEFECTO (11 dic 2026, Richard; todos los países). `repartidores.zona_id` nace con
 * `US-FL-MIAMI` porque SQLite no deja quitar el valor por defecto sin rehacer la tabla. Ese valor NO es
 * una ciudad: solo lo es si la persona la eligió o si su punto guardado está de verdad en el sur de
 * Florida. Aquí vive la regla, para las consultas y para los disparadores.
 */
export const ZONA_POR_DEFECTO_TABLA = 'US-FL-MIAMI';

/** Su punto guardado está en el sur de Florida (alias de la tabla `repartidores`, o `NEW`). */
export const puntoEnMiamiSql = (r: string) =>
  `(${r}.ubicacion_en IS NOT NULL AND ${r}.lat IS NOT NULL AND ${r}.lng IS NOT NULL AND ${r}.lat BETWEEN 24.4 AND 27.2 AND ${r}.lng BETWEEN -81.9 AND -79.8)`;

/**
 * Los dos disparadores que cubren TODOS los caminos (el panel que completa fichas, el perfil, una
 * invitación, lo que venga): la ficha nace con la ciudad de su cuenta, y si la cuenta la recibe
 * después, la ficha que seguía en el valor por defecto la toma.
 */
export const ESQUEMA_ZONA_CONDUCTOR: readonly string[] = [
  `CREATE TRIGGER IF NOT EXISTS zona_conductor_nace AFTER INSERT ON repartidores
     WHEN NEW.zona_id = '${ZONA_POR_DEFECTO_TABLA}' AND NEW.ciudad_elegida_en IS NULL AND NEW.ubicacion_en IS NULL
       AND (SELECT zona_id FROM usuarios WHERE id = NEW.usuario_id) IS NOT NULL
   BEGIN
     UPDATE repartidores SET zona_id = (SELECT zona_id FROM usuarios WHERE id = NEW.usuario_id)
      WHERE usuario_id = NEW.usuario_id;
   END`,
  `CREATE TRIGGER IF NOT EXISTS zona_conductor_sigue_a_su_cuenta AFTER UPDATE OF zona_id ON usuarios
     WHEN NEW.zona_id IS NOT NULL
   BEGIN
     UPDATE repartidores SET zona_id = NEW.zona_id
      WHERE usuario_id = NEW.id AND zona_id = '${ZONA_POR_DEFECTO_TABLA}' AND ciudad_elegida_en IS NULL
        AND NOT ${puntoEnMiamiSql('repartidores')} AND zona_id <> NEW.zona_id;
   END`,
];
