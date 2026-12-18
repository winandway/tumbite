# Voz del cliente (Guayana): mapa que sale de la app, no se ve al conductor llegar, PIN tedioso, «Llegué» lejos

Fecha: 17 dic 2026. Países: todos. Servicios: Moto, Carro y Envíos. Origen: un conductor de Guayana contó lo que dicen sus clientes; Richard mandó dos capturas de un viaje de Moto donde la pantalla decía «Tu conductor llegó» y cobraba espera con el conductor a varias cuadras.

## Referencia y límites

- Referencias: Uber, DiDi, inDrive. Solo documentación pública y observación pública. No se descompiló ninguna app de terceros ni se usaron cuentas. Etiquetas: [REA] evidencia de REA, [OBS] observación pública, [DOC] documentación publicada, [INF] inferencia, [NV] no verificable.
- REA se corrió sobre NUESTRO servidor empaquetado (antes y después del arreglo). Cobertura PARCIAL: el análisis excedió el presupuesto de transferencia de hechos por archivo. Lo único que se afirma con esa evidencia es que el paquete se analizó (881 módulos). La conclusión de comportamiento sale de las pruebas y del recorrido en pantalla real, no de REA.

## Evidencia propia

- [REA] Paquete del servidor antes del arreglo: sha256 del paquete `6d99c01c…63b8e6`; evidencia `ev_7707356e65f3522f8812ffb66690b2bf3d64e6e7bcbb30a21cdfeb4eb5812dc5`; sha256 de la carpeta `e57e5627…be6b8`; 881 módulos, 847.118 nodos. Resumen en `evidencia-rea-voz-del-cliente-2026-12-17.json`. Paquete «después»: sha256 `e6db9368…d1d387` (solo huella, sin análisis REA).
- [OBS] Base de producción (solo lectura, 17 dic): 113 llegadas registradas, 43 «lejos» (38 %). De las 43: 31 a más de 1 km, 12 entre 300 m y 1 km, 6 a más de 5 km (máximo 12,5 km, media 2,6 km). 17 de las 43 quedaron con el cobro en revisión.
- [OBS] Recorrido en pantalla real (celular, es y en): con el conductor a 600 m, el pasajero ve «Tu conductor dice que llegó», «Está a 600 m de tu punto», sin cuenta de espera; al tocar «Ya lo veo» aparece «espera gratis 5:00».

## a) Mapa que sale de la app

- Hallazgo: en la app del cliente NO hay ningún enlace a mapas externos. En Driver, tocar el mapa del viaje abría Google Maps, Waze o Apple Maps (`comoLlegar`). La queja es de Driver o de lo que el conductor hace delante del cliente.
- [DOC] Uber Driver ofrece navegación dentro de la app desde 2017, además de Google Maps y Waze.
- Decisión (hecha): tocar el mapa lo agranda dentro de la app; «Abrir navegación» sigue siendo la única salida. Candado C-MAPA-VISTA-PREVIA ajustado.

## b) Qué ve el pasajero según el estado

- [DOC] Uber: la hora de llegada sale del GPS; el pasajero sigue el auto en el mapa y recibe avisos con los minutos que faltan. inDrive: al tocar «Llegué» se avisa al pasajero, ~5 min de espera gratis, el mapa muestra el punto del conductor y su tiempo.
- Nosotros ya mostrábamos minutos y hora de llegada. Faltaba la distancia y el «está llegando».
- Decisión (hecha): línea «a N km de tu recogida» / «de tu destino» y título «Tu conductor está llegando» a 300 m o menos.

## c) PIN

- [DOC] Uber «Verify your ride»: el PIN es opcional. La persona lo activa para todos sus viajes o solo de 9 pm a 6 am; 4 dígitos; 5 intentos. [DOC] DiDi (Australia y Nueva Zelanda): sin PIN; foto, placa y auto, y verificación facial del conductor. [INF] En el resto el PIN es una opción de seguridad, no un paso obligatorio.
- Nosotros: PIN en todo viaje (C-PIN-MATA-MAPA, C-INICIO-FUERA-DEL-PUNTO), obligatorio en viajes de regalo.
- Propuesta (NO aplicada, cambia reglas de Richard): ver informe de Sugerencias. Sin PIN si el conductor está a 300 m o menos del punto y no es viaje de regalo; PIN para empezar lejos y en regalos; el pasajero puede activar «pedir siempre PIN».

## d) «Llegué» lejos

- Antes: el pasajero veía «Tu conductor llegó» y «Se está cobrando la espera» aunque el conductor estuviera lejos. Error nuestro.
- Ahora: ver C-LLEGUE-LEJOS-HONESTO. La regla de aceptar «Llegué» lejos (C-LLEGUE-LEJOS) NO se quitó.

## Pruebas

Servidor (`pinMataMapa.test.ts`, prueba en rojo quitando la protección), cliente (`llegueLejosHonesto.test.ts`), Driver (`llegueLejosPregunta.test.ts`), compartido, esquema de columnas, Docs (`llegueLejos.test.ts`) y recorrido en pantalla real (`e2e/recorrido/llegueLejos.spec.ts`).

## Fuentes

uber.com/blog/pin-verification-drivers · uber.com/en-NZ/blog/verify-your-ride · help.uber.com (Wait time fees) · uber.com/newsroom/seamless-pickups · uber.com/newsroom/a-new-navigation-experience-for-drivers · web.didiglobal.com/nz/safety/rider-safety · inapps.indrive.com (tutorial de llegada)
