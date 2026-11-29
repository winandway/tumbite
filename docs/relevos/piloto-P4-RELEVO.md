# Relevo: PRUEBA PILOTO — P4 (29 nov 2026)

Sesión de origen: worktree `strange-dhawan-0a98eb`. Se releva por tamaño con P2 y P3 cerrados. Cortar la rama nueva de origin/main y `npm ci`.

## HECHO (en main)

- **P2 modo piloto por ciudad** (commit 0bb85dbdf3, candado C-CIUDAD-PILOTO). Tabla `ciudades_piloto`; disparador `vehiculos_aprobar_exige_documentos` con excepción «ciudad piloto + plazo vigente» (rehecho una vez por la marca `ciudades_piloto`); `papelesParaAprobar` (plazoPapeles.ts) y `tituloOpcionalEn` (altaEquipo.ts) con la misma condición. Panel: Sistema → Ciudades, «Encender / Apagar modo piloto» con motivo y auditoría (`PUT /admin/viajes/ciudades/:id/piloto`, permiso viajes.configurar; `GET /admin/ciudades/piloto`). «Registrar conductor» marca el título «(opcional en ciudad piloto)». Prueba: `rutas/ciudadPiloto.test.ts` (rojo comprobado).
- **P3 ficha del conductor** (commit d4936bbd84, candados C-FICHA-VEHICULO-EQUIPO y C-FICHA-CARGAR-SALDO). `PUT /admin/vehiculos/:id/datos` y `POST /admin/vehiculos/:id/fotos?tipo=` (aprobadas por quien sube, la anterior reemplazada). Panel `FichaVehiculoEquipo.tsx`; «Cargar saldo» en la ficha y en «Cuenta creada» (`CargarSaldoConductor`, misma ruta de siempre). Prueba: `rutas/fichaVehiculoEquipo.test.ts` (rojo comprobado).
- **Falta encender:** el modo piloto en El Vigía, Tucaní y Puerto Ordaz/San Félix se enciende desde Ciudades (con motivo). No se encendió por código: es una decisión de operación que queda en la auditoría con nombre.

## P4 — clientes de prueba por ciudad con saldo de regalo y tablero en vivo (SIN EMPEZAR)

Diseño propuesto:
1. `POST /admin/piloto/clientes` (archivo nuevo `rutas/pruebaPiloto.ts`): nombre, celular, ciudad, consentimiento, regalo opcional. Crea la cuenta de cliente como el alta del equipo (correo `<números>@celular.divoox.invalid`, `alta_equipo_por`, términos), la marca `es_prueba = 1` (C-CUENTA-PRUEBA: los reportes la dejan fuera) y carga el regalo con la MISMA pieza de `POST /admin/saldo-clientes/:id/cargas` (sus topes y su segunda firma). Comprobar que `entrar/codigo` acepta clientes con `alta_equipo_por`. Nombres de nuestras cuentas: «Soporte …».
2. `GET /admin/piloto/tablero?zona=`: SOLO lectura, con LIMIT: conductores (registrados, aprobados, conectados, en viaje), clientes de prueba con su saldo (moneda de la ciudad), viajes de hoy (pedidos, en curso, terminados, cancelados) y los últimos diez. Incluye cuentas de prueba (es la prueba). Mirar el tope de lecturas (`lecturasPorPeticion.test.ts`).
3. Panel: pantalla «Prueba piloto» en OPERACIÓN (C-MENU-POR-USO, `ORDEN_MENU_ADMIN`), con selector de las ciudades en modo piloto (`useCiudadesPiloto` de SuperFichas), el formulario del cliente (useBorrador) y el tablero que se refresca cada 15 segundos solo con la pestaña visible.
4. Rutas nuevas en `packages/compartido/src/rutasAdmin.ts` (permiso y alcance) y mensajes en `mensajesEn.ts`; tabla nueva → `borradoEsquema.ts`.
5. Ayuda interna «?» con capturas; candado; prueba en rojo.

## Avisos

- La máquina estuvo con carga de más de 60: el control del commit se pasa de tiempo (no son fallos). Las pruebas del área pasan solas; la nube corre la verificación completa.
- El flujo «publicar» arranca solo al terminar «verify» de main; un empujón nuevo no cancela el que corre.
- Después de P4: botón «Entrar con mi celular» en Driver (sin compilar hasta que Google apruebe la 0.1.82) y la bitácora de la página de progreso con P2 y P3.
