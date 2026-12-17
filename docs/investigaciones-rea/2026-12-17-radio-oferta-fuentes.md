# Radio de oferta y tiempo hasta la recogida: fuentes públicas (17 dic 2026)

Solo documentación pública, prensa, patentes y código abierto. Sin cuentas, sin descompilar apps. Etiquetas: [DOC] oficial, [OBS] observación/prensa, [INF] inferencia, [NV] no verificable.

## 1. Radio o ETA máximo hasta la recogida

- Uber: no publica cifra de radio ni de ETA máximo. [NV]
- Bolt: existen pedidos «obligatorios» según un umbral por ciudad y pedidos «opcionales» (borde naranja) fuera del radio personal del conductor. No da la cifra. [DOC] https://bolt.eu/en/support/articles/37263/
- Hopp (app de Bolt): el conductor puede recibir pedidos fuera de su radio elegido si no hay conductores más cerca; sale un aviso arriba y rechazarlo no penaliza. [DOC] https://gethopp.com/en/support/articles/60003
- Grab: lista de conductores dentro de un «allocation radius» (con geohash), filtrada por ETA y por más de 40 factores; no siempre gana el más cercano. Sin cifras. [DOC] https://www.grab.com/inside-grab/stories/matching-driver-partners-and-riders-allocation/
- inDrive: el conductor ve la oferta del pasajero y acepta, ignora o contraoferta; reseñas citan distancias de recogida mal mostradas. Sin radio oficial. [OBS] https://apps.apple.com/ca/app/id780125801
- DiDi/Yango/Cabify/Rappi: no se halló documento oficial con radio. [NV]

## 2. Tarifa vs distancia de recogida (long pickup)

- Uber «Long Pickup Premium»: el umbral es tiempo mínimo de viaje hacia la recogida; pagan al pasar ese umbral; tope 20 USD por ciudad; no aplica a Black, XL, Surge, Boost, Eats, etc. Cifra de minutos: no pública, y varía. [DOC] https://help.uber.com/h/20d33df7-7317-4f86-aa38-5db09a219c27
- En mercados con tarifa por adelantado (upfront), ya no hay cargo separado: la recogida larga va dentro de la tarifa. [DOC] misma página.
- Una nota de 2017 dice que el umbral varía por conductor. [OBS] https://thepointsguy.com/news/uber-introducing-new-fees/
- Bolt, DiDi, Lyft («pickup pay»): no verificado en esta pasada. [NV]
- Idea para Divoox [INF]: la recogida lejana se paga aparte o se evita; no se manda un viaje barato a alguien lejos sin compensarlo.

## 3. Crecimiento del radio por ronda y techo

- Duan et al., ICCCN 2019 (datos de DiDi): el radio máximo es proporcional a la longitud del viaje; el número de expansiones lo limita la espera máxima aceptable. Modelo académico, no producción. [DOC] https://cis.temple.edu/~jiewu/research/publications/Publication_files/duan_icccn_2019.pdf
- Radio por zona y hora en modo «broadcast» (DiDi, Uber lo usan): radio chico = pocos pedidos; radio grande = recogidas largas. Su modelo sube ingresos 7,55 % y cumplimiento 13 %. [DOC] https://arxiv.org/pdf/2312.05576
- DiDi: matching por lotes con ventana fija y «holding» (espera para decidir mejor). [DOC] https://arxiv.org/pdf/2408.10479
- Una app genérica documenta dos rondas: radio de trabajo y luego hasta el doble. No es Bolt confirmado. [OBS] https://ondelight.tawk.help/article/how-does-the-intelligent-queue-algorithm-works
- Patentes Uber: selección por umbral de tiempo de viaje desde la recogida (US 2015/0161554) y asignación de candidatos que llegan en un tiempo dado (US 2015/0161564). No se halló patente con «expandir radio». [DOC] https://uspto.report/patent/app/20150161554 y https://uspto.report/patent/app/20150161564
- Tabla de ronda a ronda (metros por ronda, techo) de Uber, Bolt, DiDi, Yango: [NV].

## 4. Qué ve el pasajero si nadie acepta

- Uber: mensaje tipo «No cars available»; un sitio de terceros dice que la búsqueda dura unos 10 minutos. No es cifra oficial. [OBS] https://vihail.freshdesk.com/support/solutions/articles/157000371015-why-drivers-may-not-be-available
- Causas y consejo habitual (reintentar, esperar, otra app): prensa. [OBS] https://www.npr.org/transcripts/1025018864
- inDrive: sin respuestas suele ser oferta baja; la app guía el precio con colores y probabilidad de respuesta. [OBS] https://www.thisdaylive.com/2026/11/28/indrive-introduces-new-app-features-to-enhance-passenger-experience/
- Tiempo de rendición de cada app: [NV] salvo lo anterior.

## 5. Código abierto

- MATSim DRT. Repositorio https://github.com/matsim-org/matsim-libs . Licencia: GPL v2 según lo que sé; la API de GitHub devolvió «null», verificar. [INF]
  - `maxWaitTime`: «Max wait time for the bus to come», en segundos. https://github.com/matsim-org/matsim-libs/blob/master/contribs/drt/src/main/java/org/matsim/contrib/drt/optimizer/constraints/DrtOptimizationConstraintsSet.java
  - `rejectRequestIfMaxWaitOrTravelTimeViolated` (por defecto true): si se viola espera o viaje, la solicitud se rechaza; si es false son restricciones blandas con penalización. Mismo archivo.
  - `maxAllowedPickupDelay` (por defecto sin límite): retraso máximo sobre la recogida prometida; sugieren 0 a 240 s. Mismo archivo.
  - `maxTravelTimeAlpha` y `maxTravelTimeBeta`: viaje máximo = min(sinCompartir + maxAbsoluteDetour, alpha × sinCompartir + beta); alpha ≥ 1, beta ≥ 0. https://github.com/matsim-org/matsim-libs/blob/master/contribs/drt/src/main/java/org/matsim/contrib/drt/optimizer/constraints/DrtOptimizationConstraintsSetImpl.java
  - Ejemplo de uso: espera 600 s, alpha 3,0, beta 1200 s. [OBS] https://github.com/matsim-org/matsim-libs/issues/2999
- FleetPy (TUM). Repositorio https://github.com/TUM-VT/FleetPy . Licencia MIT (LICENSE: «MIT License, Copyright (c) 2021 TUM-VT»). [DOC]
  - `op_max_wait_time` (G_OP_MAX_WT): «maximum waiting time for request [s]», por defecto muy grande; también `op_min_wait_time`, `user_max_wait_time`, `op_max_detour_time_factor`. https://github.com/TUM-VT/FleetPy/blob/main/Input_Parameters.md
  - Qué pasa con la rechazada: la tabla no lo dice; hay que leer FleetControlBase en el código. [NV]
- Estudio de MATSim con rechazo si no se puede servir en 10 minutos: https://svn.vsp.tu-berlin.de/repos/public-svn/publications/vspwp/2024/24-16/LuKuehnel2024DrtConstraintsStudy.pdf [OBS]

## Conclusión corta [INF]

Ninguna plataforma publica el radio exacto. Lo común: límite de espera/ETA, ampliar por rondas con techo por espera máxima, pedidos fuera del radio marcados y sin penalización, y pago aparte por recogida larga (Uber, tope 20 USD). Falta confirmar cifras de Bolt, DiDi y Yango.
