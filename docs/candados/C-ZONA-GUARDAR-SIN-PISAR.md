## C-ZONA-GUARDAR-SIN-PISAR · volver a guardar una ciudad solo cambia lo escrito (26 dic 2026, Gerencia) — todos los países · servidor y panel

- **Fecha:** 26 dic 2026 · **País:** todos · **Lo vio:** el revisor de calidad, al revisar C-CARRO-EEUU.
- **Qué se rompía:** en Zonas, escribir el código de una ciudad que ya existe y guardar le ponía encima:
  - la moneda de fábrica del país. Solo cambiaba si la ciudad cobraba en otra (por ejemplo, una de Perú
    en dólares pasaba a soles). Venezuela no se afectaba: su moneda de fábrica ya es el dólar;
  - la hora de fábrica (en Estados Unidos, la de Nueva York, también a una de otra franja horaria);
  - el radio, a 30 km, y el punto central, a latitud 0 y longitud 0 si se dejaba vacío;
  - el municipio oficial que el equipo había corregido, que se recalculaba.
- **Qué NO se pisaba:** el nombre (vacío daba error) y el municipio escrito a mano. La región, el encendido
  y el idioma ya se habían arreglado ese mismo día (C-CARRO-EEUU y C-ZONA-IDIOMA).
- **Causa real:** el mismo formulario sirve para crear y para editar, y mandaba siempre todos los campos con
  sus valores de fábrica; la ruta los guardaba todos.
- **Qué se hizo:** el formulario manda solo lo escrito y avisa «Esta ciudad ya existe». La ruta conserva lo
  que no llega; una coordenada sola o el punto (0, 0) no se guardan; el municipio se recalcula solo si la
  ciudad se movió. **La moneda de una ciudad que ya existe no cambia por esta ruta**: si llega otra,
  responde 409 y no guarda nada.
- **Las tres puertas (26 dic 2026, segunda vuelta; lo reprodujo el revisor):** abrir un servicio de viajes o
  Comida en una ciudad que ya existe hacía lo mismo: una de Perú que cobra en dólares pasaba a soles y su
  radio de 17 a 25. Ahora Zonas (`PUT /admin/zonas`), `POST /admin/viajes/ciudades` y
  `POST /admin/comida/ciudades` pasan por UNA pieza, `prepararCiudad` (`apps/servidor/src/guardarCiudad.ts`):
  - la moneda y el **país** de una ciudad que ya existe no cambian: si llega otro, 409 y no se guarda nada;
  - el servidor decide si la ciudad existe, no el panel (la lista podía no haber cargado); el radio de una
    nueva lo pone él: 30 km en Zonas, 25 en viajes y 25 en Comida (`RADIO_CIUDAD_NUEVA_KM`, en compartido, la única lista);
  - la tarifa de mercado va en la moneda del país: a una ciudad que cobra en otra no se le pone sola, se
    pide escrita. La tarifa escrita en el panel viaja con su moneda;
  - Comida no le cambia la moneda al país por abrir una ciudad que cobra en otra.
- **En la pantalla «Países y servicios»:** el formulario ya no trae radio ni hora de fábrica; si la ciudad
  existe, bastan su código y el motivo. «Usar los datos de esta zona», «Usar Caracas» y «Usar El Vigía» traen
  lo que la ciudad ya tiene; los datos de fábrica solo se usan si todavía no existe.
- **La tarifa que la ciudad ya tiene (26 dic 2026, tercera vuelta):** el servidor ya la conservaba, pero el panel
  exigía escribir una donde no hay de mercado (Envíos, Moto en Colombia), y la escrita la reemplazaba. Ahora el
  formulario lee la tarifa y la moneda de la ciudad (`GET /admin/viajes/tarifas`, que suma `ciudad`), la enseña
  y no la manda. Reemplazarla es un botón aparte, con aviso; en Carga no se ofrece, porque borraría sus
  camiones. Si no se puede leer, no deja abrir a ciegas.
- **La lectura en camino (26 dic 2026, cuarta vuelta):** el botón está apagado, con su motivo escrito, desde la
  primera tecla del código hasta que llega la respuesta, y el formulario tampoco sale si se manda sin tocar el
  botón. Se lee una vez al dejar de escribir (300 ms), y la respuesta de un código anterior se descarta. La
  tarifa escrita vale solo para su servicio, ciudad y moneda: en otra, las casillas nacen vacías. Lo destapó
  una prueba intermitente en el tren 28: leía la tarifa sin esperar la respuesta.
- **Permiso:** quien puede abrir (`viajes.configurar`) puede leer esa tarifa aunque no tenga `viajes.ver`
  (`LECTURA_TAMBIEN_CON`, en `rutasAdmin.ts`). Solo esa lectura.
- **Panel y servidor deciden igual** si hay tarifa de mercado: `tarifaDeMercadoEn(pais, servicio, moneda)`.
  Antes, Venezuela con bolívares quedaba sin casillas y sin poder abrir.
- **Quitar un estado mal puesto:** acción aparte en la tarjeta («Quitar el estado», en los tres puntos, con
  confirmación), que manda `quitarRegion`. Queda en la auditoría como `zonas.quitar_estado`. En Venezuela se
  rechaza: el estado decide en qué base viven las cuentas (C-TERRITORIOS-VE).
- **La hora con que nace una ciudad y cómo corregirla:** C-ZONA-HORA-ESTADO.
- **Cómo comprobar:** `apps/servidor/src/zonaGuardarSinPisar.test.ts` y
  `apps/panel/src/panel/ZonaGuardarSinPisar.test.tsx` y `SuperMoto.test.tsx` («C-ZONA-GUARDAR-SIN-PISAR»); vistas en rojo antes del arreglo. En pantalla,
  `scripts/recorrido/capturas-zona-municipio.mjs` guarda de nuevo una ciudad y comprueba que no cambió.
- **Qué NO tocar:** ninguna ruta del panel escribe `zonas` con su propio `INSERT`/`UPDATE` de ciudad: pasa por
  `prepararCiudad`. No volver a mandar valores de fábrica desde el formulario. No sumar la moneda ni el país al
  `UPDATE` de la pieza: cambiarla exige rehacer tarifas, topes y saldos, y hoy no hay herramienta para eso.
- **No cubierto:** las ciudades que ya se hubieran pisado antes no se corrigen solas.
