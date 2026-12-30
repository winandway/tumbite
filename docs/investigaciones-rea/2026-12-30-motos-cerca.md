# Motos y carros cerca de ti, antes de pedir (C-CERCA-ANTES-DE-PEDIR)

**Fecha:** 30 dic 2026 · **Países:** todos · **Rama:** `fase-motos-cerca` · **Diseño:** aprobado por Richard el 30 dic 2026.

## 1. Referencias y evidencia

- **[DOC] Uber, estimación antes de pedir.** Su API para apps de terceros entrega `pickup_estimate`: minutos aproximados hasta que llega el vehículo, y vacío cuando no hay ninguno disponible. Su guía recomienda enseñarlo antes de pedir. Fuentes: `developer.uber.com/docs/ride-requests/references/api/v1-requests-estimate-post` y `developer.uber.com/docs/guest-rides/guest-ride-api-build-guide/pulling-product-estimates`.
- **[DOC] Uber, por producto.** `GET /v1.2/estimates/time` da la espera de cada producto disponible en un punto. Es la misma comparación «Moto o Carro» de nuestra pantalla 3. Fuente: `developer.uber.com/docs/v1-estimates-time`.
- **[DOC, por prensa] Uber, carros en el mapa.** Declaró que busca que la cantidad y el lugar sean lo más exactos posible en tiempo real, y que en algunas situaciones, por seguridad del conductor, no muestra el lugar exacto hasta que se pide el viaje. Hubo quejas de «carros fantasma» cuando el mapa no coincidía con la realidad. Fuentes: Engadget (29 jul 2015), Gizmodo e Inc. (2015).
- **[INF] Yummy y Ridery.** Que muestran cuántas motos hay y en cuántos minutos llegan lo contó una persona usuaria. No se encontró documentación pública que lo describa; la ficha de Ridery en la App Store solo habla de elegir destino, vehículo y forma de pago.
- **[NV]** Cómo calculan ellos los minutos, cada cuánto refrescan y cuánto redondean el lugar.
- **[REA] Nuestra app.** Escenario sobre la web local a 360 de ancho, sin permiso de ubicación: la portada abre sin errores y el bloque nuevo no aparece (`ev_07831419c9d3e85c1115fc1ad0db941d6adf6670d0186baaa0a2e41cb1b3112f`, escenario `8a8c588cf24eb5c20c018b9f16c88acd2f056264561e9a2f77ace625c3348c00`).

**Límites respetados:** no se descompiló ninguna app ajena, no se usaron cuentas ni se capturó tráfico de terceros.

## 2. Cómo funciona

```
App (pantalla a la vista: portada cada 60 s, «Elige cómo ir» cada 20 s)
  -> GET /datos/viajes/cerca (punto a tres decimales)
     -> interruptor y ciudad
     -> cuadro de unos 5,5 km guardado 20 s
        -> si no está: UNA lectura (Moto y Carro) sobre conductores_elegibles
           menos: ocupados, con oferta sonando, ubicación vieja, vehículo que no sirve para ese servicio
     -> menos quien no tiene saldo ni crédito para la comisión (guardado 60 s por conductor)
     -> redondeo a un cuadro de unos 170 m, sin identificador
  <- por servicio: abierto, cuántos, minutos y, solo con sesión, hasta diez puntos
```

## 3. Comparación y decisión

| Punto                  | Los grandes                             | Divoox antes      | Divoox ahora                                                                   |
| ---------------------- | --------------------------------------- | ----------------- | ------------------------------------------------------------------------------ |
| Espera antes de pedir  | Minutos por producto [DOC]              | No se decía       | Minutos de Moto y de Carro en la portada, al pedir y al elegir                 |
| Sin nadie cerca        | La estimación viene vacía [DOC]         | Se decía al final | Se dice antes; se ofrece «Ver carro» o «Avísame»                               |
| Lugar de los vehículos | Aproximado en algunas situaciones [DOC] | No se mostraba    | Siempre aproximado, en todas partes                                            |
| Que el mapa sea verdad | Quejas de carros fantasma [DOC]         | —                 | Solo libres de verdad, con la misma regla del despacho; si falla, no sale nada |

- **Minutos:** la fórmula que ya usaba el servidor para la llegada sin tráfico (recta por 1,3 de calle, a 25 kilómetros por hora), hacia arriba y nunca menos de uno. No se llama a Google por mirar.
- **Texto:** «a unos 2 min» en la portada y «llega en unos 2 min» en el mapa. En las filas de «Elige cómo ir» no cabe a 360 de ancho y dice «Te recoge en ~2 min» («~2 min away»), con la marca de aproximado.

## 4. Pruebas de aceptación

Las cuatro pantallas en español (Venezuela, dólares y bolívares) y en inglés (Novi, Michigan, dólares), en la app completa y en la variante de iPhone, contra el servidor local: `node scripts/recorrido/capturas-motos-cerca.mjs`. Sin medir: el mapa nativo de Android y de iPhone, y el comportamiento con conductores reales.
