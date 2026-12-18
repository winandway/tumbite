# Cómo abrir una ciudad nueva

Guía interna del equipo (no es pública). Sirve para cualquier país y cualquier ciudad: Detroit, Novi, todo Michigan, Caracas o la próxima. No hace falta tocar código ni pedir un cambio a desarrollo.

## Lo que ya no hay que preparar: la distancia por calles

El precio de los viajes se calcula con la distancia y el tiempo reales por calles (Google Routes, sin tráfico). Esa pieza es mundial: funciona para cualquier origen y destino del planeta y no tiene lista de ciudades. Abrir una ciudad no pide nada para eso. Si un día Google no responde, o se llega al tope de 320 consultas del día, la cotización sigue funcionando con la distancia estimada y el canario lo dice («rutas: estimada»).

## Viajes: Moto, Carro y Envíos (un solo paso)

En el panel del superadmin, en «Moto · Abrir y aprobar», está el formulario «Abrir un servicio de viajes en una ciudad». Se elige el servicio (Moto, Carro o Envíos), se escribe el código de la ciudad con su país al principio (por ejemplo US-MI-DETROIT o VE-CCS-CENTRO), el nombre, el centro en grados con decimales, el radio, la zona horaria y, si hace falta, la moneda. Si se deja vacía, se usa la del país.

La tarifa se escribe en el mismo formulario: banderazo, por kilómetro, por minuto y precio mínimo, en la moneda de los viajes. La única que viene ya puesta es la de Moto en Venezuela, que es la tarifa de mercado. Al tocar el botón, la ciudad queda creada (o puesta al día), con su tarifa, y el servicio encendido allí. Para abrir otro servicio en la misma ciudad se repite el formulario con el otro servicio: la ciudad no se duplica.

Los detalles de la tarifa (espera, cancelación, redondeo, Carro XL, tope del valor de un paquete) se ajustan después en «Moto · Viajes».

![El formulario «Abrir un servicio de viajes en una ciudad» en el panel del equipo](capturas/ciudad-abrir-servicio-es.png)

### Motos y carros por revisar

En la misma pantalla, la cola «Motos y carros por revisar» trae cada vehículo que un conductor envió desde su app: tipo (Moto o Carro), plazas, placa y cada papel con su foto. Se aprueba papel por papel, después el vehículo con «Aprobar el carro» (o la moto), y al final se habilita al conductor para el servicio. Rechazar está en los tres puntos del vehículo y pide el motivo, que el conductor ve en su app.

![La cola «Motos y carros por revisar» con un carro de cuatro plazas y sus papeles](capturas/ciudad-vehiculos-por-revisar-es.png)

Capturas reales del servidor local (El Vigía, datos de prueba), tomadas con `node scripts/recorrido/capturas-carro.mjs`; están también en inglés (`-en.png`). No van a Docs públicos: el panel del equipo es interno.

## Un estado o un país entero

El radio llega hasta cien kilómetros. Para cubrir algo más grande, como todo Michigan, se abre la ciudad con su centro y después, en la lista de ciudades, se entra a «Áreas de cobertura» y se dibuja el contorno del estado como un área. Un punto dentro de un área activa cuenta como dentro de la ciudad, aunque quede lejos del centro. Así, un viaje de Novi a Lansing cotiza igual que uno dentro de Detroit. Ojo: apenas la ciudad tiene un área publicada, deja de contar el círculo del radio y solo se atiende dentro de las áreas activas, así que el contorno tiene que cubrir todo lo que se quiere atender.

## Un estado nuevo lleva su propia base de datos

Desde el 9 de diciembre de 2026, cada estado de Venezuela (y cada país) vive en su propia base de datos (C-BASE-POR-PAIS, ficha del 9 de diciembre en las investigaciones). Abrir la primera ciudad de un estado que todavía no tiene base lleva estos pasos, en este orden y antes de encender ningún servicio:

1. Richard crea la base en YaDominios Cloud, en los dos sitios (primero pruebas, después producción), con el nombre `DB_VE_<ESTADO>` sin acentos (por ejemplo `DB_VE_LARA`), y se vuelve a publicar cada sitio.
2. Se agrega el estado a la lista de celdas del servidor (una línea en `apps/servidor/src/celdas.ts`) y la ciudad nueva queda marcada con su estado al crearla.
3. Se prueba en el sitio de pruebas: una cuenta creada en esa ciudad vive solo en la base del estado.
4. Si el estado ya tiene cuentas en la base central, se mudan con el guion (respaldo, copia, verificación fila por fila y saldo por saldo): `node scripts/celdas/mudar-estado.mjs pruebas <celda> ensayo` y después `… encender`. El guion enciende el estado en `CELDAS_ENCENDIDAS` y republica solo. Si el estado no tiene cuentas, basta con encenderlo en la variable y republicar.
5. La vuelta atrás es `node scripts/celdas/mudar-estado.mjs <sitio> <celda> vuelta`: copia todo de regreso a la central y apaga el estado. Nunca se quita el estado de la variable a mano.

Mientras un estado no tenga su base, sus ciudades viven en la base central, como hasta hoy. La configuración de las ciudades (zonas, áreas, tarifas) se sigue editando igual, en la central: cada estado recibe la copia solo, en la siguiente vuelta del reloj (C-BASE-POR-PAIS fases 2 y 3).

## Producción

En el sitio de pruebas los servicios de viajes se encienden sin más. En producción no: Moto y Carro siguen apagados por candado y solo se encienden en un país que el superadmin abrió con su número de solicitud, en la sección de compuerta del país del mismo panel. En Estados Unidos no hay Moto. Nada de esto se enciende en producción sin la decisión de Richard.

## Comida (el mismo paso)

Comida se abre con el mismo formulario: en «Servicio» se elige Comida. Para las pruebas de Venezuela está el botón «Usar El Vigía de pruebas» (estado Mérida, en dólares). Al tocar «Abrir Comida en esta ciudad», la ciudad queda creada (o puesta al día) y la configuración del país queda en la moneda de esa ciudad, con sus tarifas de comida, sus topes y sus propinas sugeridas; se encienden el efectivo, el pago móvil y las recargas en puntos de venta, y Comida queda encendida en esa ciudad.

- En Venezuela, si el país todavía no tiene tarifas de comida, se ponen solas las de mercado, en dólares (envío por distancia desde 1,50, cargo de servicio del 5 %, pedido pequeño de 0,50, propinas de 0, 5, 10 y 15 %). En otro país hay que escribir antes las tarifas de comida del país en «Control de dinero»; si no, el paso lo dice y no abre nada.
- Si las tarifas del país ya están en otra moneda que la de la ciudad, el paso lo dice y no abre nada: primero se cambia la configuración del país.
- Si el país tiene una política de comisión de comida en otra moneda, el paso tampoco abre (la comisión no se cobraría). El canario de salud tiene la pieza «comidaPaises» para vigilarlo.
- El equivalente en bolívares que ven el cliente y el repartidor sale de la tasa del día que el equipo escribe en este mismo panel («Tasa de referencia»). Sin tasa de las últimas 48 horas, no se muestra.
- Para recibir pedidos por pago móvil, cada repartidor agrega su cuenta de pago móvil en Ganancias y el equipo la confirma (si no, entra en vigor a las 24 horas). Para cobrar en efectivo o pago móvil necesita saldo: el equipo es su propio punto de venta en dólares.
- En producción este paso no abre Comida en un país nuevo: es una decisión de Richard.
- En Estados Unidos no se usa: Comida sigue con la configuración de siempre.

## Una ciudad de Perú (Ica es la primera)

Una ciudad de Perú se abre con el mismo paso de «Moto · Abrir y aprobar». Nace sola en soles, con hora de Lima y la tarifa de mercado de Perú; se abre una vez para Moto y otra para Carro. No se usa el formulario «Zonas» para crearla.

- Antes, en producción, hacen falta tres cosas y las tres son decisión de Richard: la compuerta de Perú abierta, la comisión del saldo aprobada en Flex · Dinero, Políticas, y la marca presentada en Perú.
- Después, en Dinero, país PE: encender «Recargas en puntos de venta» y «Recargas con tarjeta», y escribir la «Recarga mínima con tarjeta». El aviso rojo de «faltan las tarifas, los topes» es de Comida, que en Perú todavía no se abre.
- El líder de la ciudad vende saldo como punto de venta en soles: se crea el punto con su cuenta y se le carga fondo.
- Cada conductor carga su Yape o su Plin en Ganancias; el equipo lo confirma (si no, entra en uso a las 24 horas). Sin número solo recibe viajes en efectivo.
- En el sitio de pruebas todo esto ya está armado: lo hace el guion `scripts/staging/probar-moto-peru.mjs` en cada rama `fase-*`.
- El mismo día que se encienda Ica en producción se encienden sus guías públicas: `PERU_PUBLICADA = true` en `apps/panel/src/sitio/docs/peru.ts`, `node scripts/camila/generar-docs.mjs`, Ica en `cobertura.ts`, y publicar. Hasta entonces están ocultas.

## Cómo se comprueba

Con una cuenta de cliente de pruebas, cotizar un viaje dentro de la ciudad. La cotización tiene que salir con precio, kilómetros y minutos. En el canario de salud, la pieza «rutas» debe decir «ok» y el contador de consultas del día tiene que subir en uno; si dice «estimada», la llave de Google no tiene Routes habilitada.
