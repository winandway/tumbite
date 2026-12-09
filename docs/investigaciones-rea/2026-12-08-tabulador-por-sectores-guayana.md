# Ficha: cobrar viajes por zona o sector (tabulador de Ciudad Guayana)

Fecha: 8 dic 2026 · Puesto: investigador · País: Venezuela (zona VE-BOL-GUAYANA); la lógica aplica a todos los países con tabulador.
Propósito: respaldar una decisión ya tomada. No cambia código.

## 1. Decisión que se respalda

1. Los pares de la tabla (Alta Vista a sector, y sector a Alta Vista) cobran el precio exacto del tabulador, sin regla de «el menor».
2. Los pares que no están en la tabla cobran la tarifa por km de la ciudad, recalibrada para coincidir con el tabulador.
3. Se descartó la matriz zona a zona: dos sectores de la misma zona pueden estar a 15 km, y las zonas de Guayana son anillos aproximados, no distancia exacta.

## 2. Referencias consultadas

Uber (precio por adelantado), taxis de zonas de Washington DC (hasta 2008), taxis y apps de Venezuela (Ridery, Yummy, Yango), y el tabulador de El Vigía que ya vive en Divoox.

## 3. Evidencia y límites

REA se usó de verdad, solo como visitante: se abrió Chrome sin cuenta, con perfil limpio y puerto de depuración local; se capturó y se inspeccionó la página pública de Uber y la web pública de Ridery. No se descompiló nada, no se usó ninguna cuenta ni se tocó tráfico ajeno.

- [REA] Captura de pantalla e inspección de la página pública de Uber «Your Guide to Upfront Pricing» (https://www.uber.com/gb/en/blog/uk-upfrontpricing/) y captura de la web pública de Ridery (https://web.ridery.app/), 8 dic 2026.
  Paquete: `docs/investigaciones-rea/evidencia-rea-2026-12-08-tabulador-sectores.json` (3 registros).
  Hash SHA-256: `267a65e926f7c08b0993f91609478d9aa12f43160572f7e95bee3233d4717612`.
- Límite de REA: la web de Ridery es una página de marca (su título es «Ridery: Tu app de movilidad»); no publica cómo calcula el precio. Lo que dice cada empresa de su fórmula viene de [DOC]; REA solo prueba qué mostraban esas páginas el día de la captura.
- Ninguna fórmula interna de Uber, Ridery o Yummy es verificable desde fuera.

## 4. Hallazgos

### Uber

- [DOC] El precio por adelantado se calcula con hora del día, distancia y duración estimadas del viaje, y la demanda del momento; el sistema también considera la distancia hasta el pasajero y qué tan ocupado está el destino. Fuente: https://www.uber.com/gb/en/blog/uk-upfrontpricing/ (misma página capturada con [REA]).
- [DOC] El precio por adelantado se respeta casi siempre, pero tiene reglas de salida claras. Si el destino final queda a más de 1 milla en línea recta del esperado, el cobro pasa a seguir la ruta real y no baja del precio inicial. Si el viaje real es menos del 30 % del estimado en distancia y duración, baja. Si hay desvío o demora grande (20 % y 0,5 milla, o 20 % y 10 minutos), sube. Fuente: la misma página.
- [DOC] Si el pasajero cambia de destino o agrega una parada, se muestra un precio nuevo y debe confirmarlo. Fuente: la misma página.
- [DOC] Cuando el cobro real se calcula por tiempo y distancia, la base es la tarifa por defecto de esa ciudad (tarifa base más tiempo y distancia). Fuente: https://www.uber.com/es-PE/blog/como-se-calcula-tarifa-uber y https://www.uber.com/newsroom/upfront-fares-no-math-and-no-surprises/
- [INF] Uber mantiene DOS capas: un precio fijo por adelantado para el trayecto pedido y una tarifa por defecto (por km y minuto) como respaldo cuando el viaje se sale de lo prometido. Eso es el mismo patrón de la decisión: precio exacto cuando el par es conocido, tarifa por km cuando no.
- [NV] Tarifas fijas de aeropuerto o de zona de Uber: no se encontró una página pública que explique su regla ni cómo resuelve un viaje fuera de las zonas definidas. Existen en varios mercados, pero no se afirma su funcionamiento.

### Taxis con zonas (Washington DC)

- [DOC] Washington DC cobró por zonas unos 70 años: un mapa con una zona central y unas 22 zonas alrededor, y el precio dependía del número de zonas cruzadas, no de la distancia. Fuentes: https://ghostsofdc.org/2023/11/10/zone-fare-system-to-taxi-meters-dcs-great-taxi-debate/ y https://www.npr.org/2007/10/17/15377331/d-c-will-soon-lose-zoned-taxi-fare-system
- [DOC] Lo reemplazaron por taxímetro de tiempo y distancia en 2008. Las críticas eran que confundía a los visitantes y que el mismo trayecto podía costar distinto según dónde caía la línea de la zona. Fuentes: https://www.npr.org/2008/05/01/90105827/plan-for-metered-cabs-in-d-c-shifts-into-drive y https://rollcall.com/2007/10/17/zoned-out-taxi-riders-to-finally-get-their-meters/
- [INF] Es la prueba histórica del problema que Richard y el equipo ya vieron: una zona es una aproximación y tiene bordes injustos. El mercado terminó en distancia y tiempo, no en matriz de zonas.

### Taxis y tabuladores en Venezuela

- [DOC interno] El tabulador de las líneas de moto taxi de El Vigía es una lista de precio por destino desde un solo punto base, por vía, con recargo nocturno del 30 %. Fuente: `docs/TABULADOR-EL-VIGIA.md` (hoja de la línea transcrita por el equipo). Es el mismo modelo del tabulador de Alta Vista: salida fija, destino por sector, precio fijo en dólares.
- [DOC] No existe un tabulador oficial nacional de taxis por sector: las tarifas de taxi se fijan por línea o por localidad, y el transporte público regulado (pasaje urbano, suburbano) es otra cosa. Fuentes: https://eldiario.com/2026/02/27/cuanto-cuesta-usar-transporte-diario-en-caracas/ y https://finanzasdigital.com/gaceta-oficial-43284-tarifas-transporte-suburbano-venezuela/
- [NV] No se halló ningún tabulador público de líneas de taxi de Venezuela por sector para comparar; los que existen circulan en hojas impresas o por WhatsApp.

### Yummy Rides, Ridery y Yango (Venezuela)

- [DOC] Yummy ofrece una modalidad donde conductor y pasajero negocian la tarifa, además de categorías económica, confort y plus. Fuente: https://www.bloomberglinea.com/2021/10/02/yummy-rides-impulsando-el-ridesharing-en-venezuela/
- [OBS] Comparación de Finanzas Digital (feb 2026) para 1,2 km en Caracas: moto, Yango 0,31 USD, Ridery 0,98 USD, Yummy 1,29 USD; carro, Ridery 4,20 USD y Yummy 4,25 USD. Muestra que existen precios mínimos por viaje y que el precio varía con distancia, demanda, hora, promociones y conductores disponibles; no son tarifas oficiales. Fuente: https://finanzasdigital.com/venezuela-fija-nuevas-obligaciones-para-las-plataformas-de-delivery/
- [REA] La web pública de Ridery (https://web.ridery.app/) no publica su fórmula de precio (evidencia con el hash de la sección 3).
- [NV] La fórmula exacta de Ridery y de Yummy (por km, mínimo, zonas) no es pública. La app muestra el precio estimado antes de confirmar el viaje; eso solo se comprueba con una cuenta, y no se usan cuentas.

## 5. Diagrama del flujo de precio elegido (texto)

```
pedido: origen A, destino B, servicio (moto o carro)
        |
        v
¿A o B está dentro del radio de la salida del tabulador (Alta Vista)
  y el otro extremo cae dentro del radio de un sector de la tabla?
   |                                   |
  SÍ                                  NO
   |                                   |
   v                                   v
precio fijo exacto del sector      tarifa por km de la ciudad
(el mismo en los dos sentidos,     (base + km, mínimo), recalibrada
sin «el menor»)                    para coincidir con el tabulador
   |                                   |
   +---------------+-------------------+
                   v
        recargo nocturno / paradas / espera (si aplican)
                   v
        precio mostrado ANTES de pedir
        (si el destino cambia, se cotiza otra vez)
```

## 6. Comparación con lo que hace Divoox

- Hoy Divoox ya tiene la mitad del modelo: tabulador del servidor con salida, sector, radio y precio fijo por servicio (`apps/servidor/src/tabuladorZona.ts`, `semillaTabuladorGuayana.ts`) y precio exacto en El Vigía (C-TABULADOR-VIGIA).
- Parecido a Uber: precio prometido antes del viaje, y tarifa por distancia como respaldo. Uber además reprecia si cambia el destino; Divoox debe hacer lo mismo con el par (si el destino sale del sector, cotiza por km).
- Parecido a las líneas de taxi: salida fija y precio por destino.
- Distinto de DC (matriz de zonas): Divoox no cobra por número de zonas; la «zona 1 a 5» solo describe el sector, el precio sale del par.
- Distinto de Uber en la recalibración: Uber ajusta su tarifa por demanda; Divoox ajusta la tarifa por km para que cuadre con el tabulador, lo cual es una decisión propia sin referencia directa.
- Riesgo a vigilar [INF]: si la tarifa por km recalibrada da un precio muy distinto del tabulador para pares cercanos (por ejemplo, sector a sector vecino), el pasajero ve saltos. El rango de la mitad al doble que ya usa el servidor sirve de red de seguridad.

## 7. Decisión recomendada y pruebas de aceptación

Recomendación: mantener la decisión tal cual (precio exacto por par del tabulador; tarifa por km recalibrada para el resto; sin matriz zona a zona).

Pruebas de aceptación:

1. Alta Vista a cada uno de los 33 sectores, moto y carro, cobra exactamente el precio de la tabla; el regreso (sector a Alta Vista) cobra lo mismo.
2. Un par sector a sector que no está en la tabla cobra la tarifa por km, nunca un precio de zona.
3. Dos sectores de la misma zona a distinta distancia no cobran igual si no están en la tabla.
4. Cambiar el destino a mitad de pedido vuelve a cotizar.
5. El precio del tabulador y el de la tarifa recalibrada, para los 33 recorridos, difieren menos de un margen acordado (por ejemplo 15 %); si no, se avisa al Gerente.
6. Recargo nocturno del 30 % se aplica igual sobre el precio fijo (como en El Vigía).

## 8. Conclusión

La decisión coincide con el mercado (Uber: precio prometido más tarifa por distancia de respaldo; DC abandonó las zonas por injustas); solo añadiría la prueba 5, que compara los 33 precios fijos con la tarifa recalibrada.

## 9. Fuentes (URL completas)

- https://www.uber.com/gb/en/blog/uk-upfrontpricing/ [REA + DOC]
- https://www.uber.com/newsroom/upfront-fares-no-math-and-no-surprises/
- https://www.uber.com/es-PE/blog/como-se-calcula-tarifa-uber
- https://web.ridery.app/ [REA]
- https://ghostsofdc.org/2023/11/10/zone-fare-system-to-taxi-meters-dcs-great-taxi-debate/
- https://www.npr.org/2007/10/17/15377331/d-c-will-soon-lose-zoned-taxi-fare-system
- https://www.npr.org/2008/05/01/90105827/plan-for-metered-cabs-in-d-c-shifts-into-drive
- https://rollcall.com/2007/10/17/zoned-out-taxi-riders-to-finally-get-their-meters/
- https://www.bloomberglinea.com/2021/10/02/yummy-rides-impulsando-el-ridesharing-en-venezuela/
- https://finanzasdigital.com/venezuela-fija-nuevas-obligaciones-para-las-plataformas-de-delivery/
- https://eldiario.com/2026/02/27/cuanto-cuesta-usar-transporte-diario-en-caracas/
- https://finanzasdigital.com/gaceta-oficial-43284-tarifas-transporte-suburbano-venezuela/
- Interno: `docs/TABULADOR-EL-VIGIA.md`, `apps/servidor/src/tabuladorZona.ts`, `apps/servidor/src/semillaTabuladorGuayana.ts`
