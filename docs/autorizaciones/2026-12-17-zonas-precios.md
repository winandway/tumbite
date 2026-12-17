# Autorización para tocar un módulo congelado

Módulo: zonas-precios
Tipo: normal
Autor: sesión de precios de Moto en El Vigía (rama claude/fase-precios-vigia-noche-84cb71)
Ordenó: Richard
Cita: «la de disco a esta hora son 5,25. Ponla en $5»; «En el día $3 y después de las 12 de la noche 5,25, ponla en 5»; «estos precios tenemos que ajustarlos en una parte donde no tengamos que el servidor, que el proceso… hacerlo de una manera que se actualice en tiempo real»
Commit: los de la rama claude/fase-precios-vigia-noche-84cb71 (C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO)

## Qué se cambia

Los precios de la zona ganan una franja de madrugada, de 0 a 5 por defecto: cada ruta puede llevar su precio de noche y de madrugada, y cada ciudad y servicio su recargo de madrugada. Se suma el «grupo que es la ciudad»: con él elegido, un lugar con su propia ruta ya no se cobra como carrera corta del casco. Todo se enciende y se apaga desde Viajes, en «Cómo cobra la ciudad», sin publicar código. Tablas nuevas: tarifas de madrugada, precio de madrugada por ruta y el grupo núcleo. Archivos: el de precios de la zona, el de lugares propios y el esquema.

## Por qué

El 17 de diciembre a las 00:48, una Moto de la Avenida 15 a Caño Seco II, en La Blanca, cotizó 1,30 dólares. La calle cobra 5,25 y Richard ordenó 3 de día y 5 después de la medianoche. La causa: la carrera corta de 1 dólar tiene un círculo de 4 kilómetros que se traga La Blanca, y no existía una franja de madrugada.

## Riesgo y consecuencias

Si sale mal, un viaje de Moto en El Vigía cobra un precio distinto del de la hoja. Sin grupo núcleo ni madrugada encendidos, todo cobra exactamente como antes: Guayana, Carro y las demás ciudades no cambian. Al encender la hoja tal cual, la Moto de El Vigía cobra el precio de la hoja aunque el de distancia sea más bajo; hoy se cobra entre 88 y 99 por ciento de la hoja en muchos destinos. No toca el bono del conductor ni la comisión.

## Cómo se vuelve atrás

En el panel, en un minuto y sin publicar: apagar «Cobrar la hoja tal cual», elegir «Ninguno» en el grupo y apagar la madrugada. Si hiciera falta quitar el código, se revierten los commits de la rama y se publica por Trenes.

## Respuesta del dueño

**Qué gana:** Moto en El Vigía deja de cotizar 1,30 en la madrugada en un trayecto que la calle cobra 5,25; la hoja manda 3 de día y 5 después de la medianoche, y se ajusta desde el panel sin publicar código. Las 8 pruebas de `tarifaMadrugada.test.ts` pasan y cubren las fronteras de hora y la reserva que cambia de franja (409).

**Qué puede romper:** el cobro de Moto en El Vigía: con la hoja encendida, la carrera corta puede subir hasta el precio de la hoja (hoy se cobra entre 88 y 99 % de ella) y el grupo núcleo cambia qué ruta gana cerca de La Blanca. Es riesgo alto porque toca precios de clientes y la comisión del conductor sale de ese total. Guayana, Carro y las demás ciudades no cambian mientras no enciendan la madrugada ni el grupo núcleo, y apagar los tres interruptores del panel devuelve el cobro anterior. Condición: encender solo El Vigía y Moto, mirar tres cotizaciones reales antes de dar el visto bueno, y que firme Gerencia o Richard.

**Puede esperar a la 1.0:** no. Es un cobro mal puesto con la competencia cotizando 5,25 y una orden expresa de Richard, y el cambio es apagable al instante y no afecta a otros módulos.

Dueño: investigador (17 dic 2026)

## Ampliación del mismo día (orden de Richard por Gerencia, 17 dic 2026)

- Qué se suma: «Grupo de sectores con un mismo precio» (C-GRUPO-SECTORES): la Moto de El Vigía a La Blanca, Caño Seco y sus sectores cobra 3 $ de día y 5 $ desde las 21:00, ida y vuelta, cargado desde el panel. Reemplaza lo de «después de las 12».
- Riesgo: alto (cambia lo que cobra una zona entera). Se contiene igual: solo rige con la hoja tal cual encendida, no toca comisión ni bono, se deshace desde el panel con otro precio para el grupo y cada guardado deja su auditoría.
- Puede esperar a la 1.0: no. Los conductores de Luis Villamizar trabajan esa zona esta noche y Richard autorizó cargarlo sin esperar su respuesta.

Aprobado-por: Gerencia (sesión Gerencia de relevo, 17 dic 2026; órdenes de Richard en el chat de Gerencia: «En el día $3 y después de las 12 de la noche 5,25, ponla en 5», «5 por la noche, después de las 9 de la noche y $3 por el día» y «¿Estás autorizada a meter los pueblos y los barrios urgentes?»)
Cambio: fe743a873e
Cambio: 9bff44fbf0
