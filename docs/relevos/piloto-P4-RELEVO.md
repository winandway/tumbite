# Relevo: PRUEBA PILOTO — P4 (29 nov 2026)

Sesión de origen: worktree `strange-dhawan-0a98eb`. Se releva por tamaño con P2 y P3 en main. Todavía NO están en vivo: main estaba en rojo por las tandas tres y cuatro del recorrido, que ya fallaban en e4d8390e32. Comprobar en vivo P2 y P3 cuando publique. Cortar la rama nueva de origin/main y `npm ci`.

## HECHO (en main)

- **P2 modo piloto por ciudad** (commit 0bb85dbdf3, candado C-CIUDAD-PILOTO). Tabla `ciudades_piloto`; disparador `vehiculos_aprobar_exige_documentos` con excepción «ciudad piloto + plazo vigente» (rehecho una vez por la marca `ciudades_piloto`); `papelesParaAprobar` (plazoPapeles.ts) y `tituloOpcionalEn` (altaEquipo.ts) con la misma condición. Panel: Sistema → Ciudades, «Encender / Apagar modo piloto» con motivo y auditoría (`PUT /admin/viajes/ciudades/:id/piloto`, permiso viajes.configurar; `GET /admin/ciudades/piloto`). «Registrar conductor» marca el título «(opcional en ciudad piloto)». Prueba: `rutas/ciudadPiloto.test.ts` (rojo comprobado).
- **P3 ficha del conductor** (commit d4936bbd84, candados C-FICHA-VEHICULO-EQUIPO y C-FICHA-CARGAR-SALDO). `PUT /admin/vehiculos/:id/datos` y `POST /admin/vehiculos/:id/fotos?tipo=` (aprobadas por quien sube, la anterior reemplazada). Panel `FichaVehiculoEquipo.tsx`; «Cargar saldo» en la ficha y en «Cuenta creada» (`CargarSaldoConductor`, misma ruta de siempre). Prueba: `rutas/fichaVehiculoEquipo.test.ts` (rojo comprobado).
- **Falta encender:** el modo piloto en El Vigía, Tucaní y Puerto Ordaz/San Félix se enciende desde Ciudades (con motivo). No se encendió por código: es una decisión de operación que queda en la auditoría con nombre.


## PRIMER PUNTO, URGENTE DE RICHARD: la cámara en la Driver WEB (antes que P4)

Caso Yuswaldo, 28 nov: en la Driver web, en un celular sin la app, al verificar la cara y los documentos, «Permitir la cámara» se cuelga o se sale sin explicar nada.
- **Estado al relevar:** NO está arreglado. No hay commit ni candado de este caso; lo comprobé en el historial de main de tres días y en CANDADOS.md.
- **Qué pide (con la corrección de Richard):**
  1. Cada foto de verificación en la web usa la cámara nativa del celular con «Tomar foto» por archivo (`<input type="file" accept="image/*" capture="environment">`, y `capture="user"` para la cara). Funciona en Safari de iPhone y en Chrome de Android sin pedir permisos que se cuelgan. La cámara en vivo queda solo como opción si funciona.
  2. Si algo falla, nunca una pantalla colgada. En Android, un mensaje amable: «Para verificar más rápido, usa la app Divoox Driver», con el botón de Google Play. En iPhone se toman las fotos ahí mismo, SIN mencionar a Apple ni ninguna revisión, y sin explicar por qué.
  3. El resto del flujo web sigue igual para quien no tiene la app.
- **Ojo con C-PAPELES-SOLO-CAMARA** (CANDADOS.md, 20 nov, orden de Richard): en los países con asistente, la foto de verificación tiene que ser en vivo, y el servidor rechaza todo lo que no traiga `origen=camara`. El campo con `capture` abre la cámara del teléfono, no la galería, así que cuenta como «en vivo» y debe subir con `origen=camara`. Nunca agregar «Subir desde archivos». Ojo: algunos navegadores de Android ignoran `capture` y ofrecen la galería; anótalo en el candado como límite conocido.
- **Dónde mirar:** en la web, el asistente de papeles de Driver (`apps/repartidor/src/papeles/`, la pieza de cámara web) y `apps/panel/src/panel/camara.tsx`, que es el patrón del panel con input y cámara.
- **Cierre:** prueba en rojo, candado nuevo (por ejemplo C-CAMARA-WEB-NATIVA), publicar, comprobar en vivo a 375 px con iPhone y Android emulados, y reportar a la Gerencia nueva (local_9e0feb9f-1086-41c6-8898-a0dd4bcf9e24). Después, P4.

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
