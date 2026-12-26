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
- **Quitar un estado mal puesto:** acción aparte en la tarjeta («Quitar el estado», en los tres puntos, con
  confirmación), que manda `quitarRegion`. Queda en la auditoría como `zonas.quitar_estado`. En Venezuela se
  rechaza: el estado decide en qué base viven las cuentas (C-TERRITORIOS-VE).
- **Cómo comprobar:** `apps/servidor/src/zonaGuardarSinPisar.test.ts` y
  `apps/panel/src/panel/ZonaGuardarSinPisar.test.tsx`; vistas en rojo antes del arreglo. En pantalla,
  `scripts/recorrido/capturas-zona-municipio.mjs` guarda de nuevo una ciudad y comprueba que no cambió.
- **Qué NO tocar:** no volver a mandar valores de fábrica desde el formulario. No sumar la moneda al
  `UPDATE` de la ruta: cambiarla exige rehacer tarifas, topes y saldos, y hoy no hay herramienta para eso.
- **No cubierto:** las ciudades que ya se hubieran pisado antes no se corrigen solas.
