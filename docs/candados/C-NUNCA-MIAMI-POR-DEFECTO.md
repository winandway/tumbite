## C-NUNCA-MIAMI-POR-DEFECTO · Un conductor con ciudad nunca queda en Miami (11 dic 2026, Richard) — todos los países · servidor

**Qué se rompió.** 7 conductores de Valencia y Maracay con la ficha en Miami. Uno mandó su ubicación y Miami pasó a ser «su ciudad»: ID `US-MIA-000020`, «bono no le toca», pánico de Miami, y el panel no dejaba corregirlo (lo trataba como cambio de país y tenía papeles).

**Causa real.** `repartidores.zona_id` nace con `US-FL-MIAMI` (valor por defecto de la tabla). Había caminos que creaban la ficha sin ciudad (el panel al listar conductores, el perfil) y la regla de «zona real» daba por buena cualquier ficha con `ubicacion_en`, aunque el punto fuera de Venezuela o no hubiera punto.

**Qué se hizo.**

- `apps/servidor/src/zonaPorDefecto.ts`: la regla en un solo sitio y dos disparadores (`zona_conductor_nace`, `zona_conductor_sigue_a_su_cuenta`) que cubren cualquier alta presente o futura.
- `zonaRealSql` (`cuentaPais.ts`): el Miami por defecto solo vale si se eligió o si el punto guardado está en el sur de Florida; si no, manda la ciudad de la cuenta.
- Reparación `reparacionCiudadMiami.ts` (marca `reparacion:ciudad-miami:v1`, por el reloj, cada minuto un tramo de 40 conductores, auditada como `conductor.ciudad_reparada`, sin tocar dinero; el ID viejo queda en `codigos_repartidor_anteriores`).
- «Cambiar ciudad» del panel: sin ciudad real, el país sale de donde vive o del celular; confirmar la ciudad de la cuenta corrige la ficha y el ID.

**Cómo comprobar.** `npx vitest run src/ciudadMiami.test.ts` (en `apps/servidor`). En producción, solo lectura: ningún conductor con `usuarios.zona_id` de Venezuela y `repartidores.zona_id = 'US-FL-MIAMI'`, y ningún ID `US-` en ellos.

**Qué NO tocar.** No volver a dar por real la zona de una ficha solo porque tiene `ubicacion_en`. No decidir país ni ciudad con `COALESCE(..., 'US-FL-MIAMI')` sin pasar por `zonaRealSql`.

**Pasajeros (mismo día, mismo candado).** Un pasajero venezolano recién registrado no tiene ciudad (`usuarios.zona_id` vacío; en producción 46 cuentas de Venezuela así el 11 dic) y la app, antes del GPS, pregunta sin coordenadas. `/datos/servicios` y `/datos/buscar` le daban la ciudad inicial (Miami) y `/datos/pais` y `/datos/mi-deuda` le daban Estados Unidos y dólares. Ahora `admiteCiudadInicial` (en `cuentaPais.ts`) solo deja la ciudad inicial sin sesión o a quien es de ese país, y `paisYMonedaDeCliente` saca el país de donde vive o de su celular. Prueba: `npx vitest run src/pasajeroNuncaMiami.test.ts` (4 en rojo sin el arreglo). No tocar: no volver a usar `ZONA_INICIAL` ni `'US-FL-MIAMI'` como respaldo de una cuenta con sesión sin pasar por esas dos funciones.
