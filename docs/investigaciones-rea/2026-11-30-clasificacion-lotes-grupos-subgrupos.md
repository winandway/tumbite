# Clasificación de paquetes por lotes, grupos y subgrupos: investigación y decisión

**Fecha:** 30 nov 2026 · **Rama:** fase-logistica-clasificar · **Quién pidió:** Gerencia (empresas de logística de Venezuela que usan Divoox Flex) · **Países:** todos (las direcciones imprecisas de Venezuela hacen que el filtro «Fuera de zona» importe más allá).

## 1. Referencia estudiada

- **Amazon:** del centro de clasificación a la estación de reparto; en la estación, el paquete se clasifica y se mete en bolsas o estantes por ruta (`stow`), y las bolsas se cargan a la camioneta por ruta. Sirve para copiar la idea de «un paquete, un destino físico, dicho en voz o color».
- **UPS:** la etiqueta PAL (Preload Assist Label): le dice al cargador a qué camioneta, estante y posición va el paquete.
- **Onfleet y Routific (y Spoke como contraste):** cómo agrupan por zona o equipo y cortan rutas por capacidad.
- **Base académica:** el algoritmo de barrido (sweep) de Gillett y Miller, 1974.

Documentos propios consultados: `docs/LOGISTICA-COMO-FUNCIONA.md`, `packages/compartido/src/flexOptimizar.ts`, `docs/investigaciones-rea/2026-11-01-logistica-actores-y-flujo.md`.

## 2. Evidencia y sus limitaciones

**[REA] Evidencia ejecutada.** Se inspeccionó con REA (`inspect_web_page`, solo lectura, sin evaluar código ni navegar más) la página pública de Routific `https://www.routific.com/route-optimization`, abierta como visitante en un Chrome sin cuenta. `evidence_id`: `ev_1749202011c466d1d457108d702213abafc22cfec361460defa62dd4647a91f2`. Paquete: `docs/investigaciones-rea/evidencia-rea-clasificacion-2026-11-30.json.gz` (comprimido porque el escáner de secretos del repositorio marca como claves unas cadenas públicas de la página de Routific; sha256 del archivo comprimido `b826a9060f5707acc5afd72a13ca22f02cd9cfe5458a1973bdd60ca11487904b`), **sha256 del JSON sin comprimir `87042959001286e4940383d9fa276a68b7bf4dccd7c12f76bf1b3cce74b8ccfa`**. Límite: REA marcó la captura como `policy_filtered` y `attach_limited`; solo hay texto de la página y su accesibilidad, sin red ni scripts. Por tanto no hay nada que confirme el funcionamiento interno de Routific.

Hallazgos con etiqueta:

1. [REA] Routific explica en su página que su algoritmo arma rutas con «clean clusters»: agrupa paradas cercanas sin violar restricciones. La misma página dice que algunas empresas fijan territorios por conductor y que los límites duros pueden perjudicar la eficiencia general. Hash: el del paquete de arriba.
2. [DOC] Routific no optimiza por territorios de conductor. Su guía manda a optimizar primero y luego ajustar con la herramienta de selección múltiple en el mapa (dibujar un área y mandarla a un conductor). Considera la carga de las paradas y la capacidad del vehículo. Fuente: `https://academy.routific.com/en/articles/5192224-how-to-setup-driver-territories` (vista en resultados de búsqueda pública).
3. [DOC] Spoke permite dibujar zonas, asignar conductores y que las paradas nuevas entren solas a la ruta de esa zona (`https://spoke.com/dispatch/product-updates/create-geographical-delivery-zones-to-assign-stops-based-on-driver-location-automatically`). Route4Me permite límites por ruta de paradas, piezas y volumen (`https://support.route4me.com/?p=36907`). Ambos [DOC] por resumen de búsqueda.
4. [DOC] Onfleet: los **equipos** segmentan la organización por geografía u otra estructura; un **hub** es donde empiezan y terminan las rutas; un hub puede servir a varios equipos, pero cada equipo tiene un solo hub; la auto-asignación puede restringirse al equipo; la optimización de rutas exige hub y equipo y considera ventanas, capacidad y tiempo de servicio. Fuente: `https://support.onfleet.com/hc/en-us/articles/360047022552-Organization-Structure`, `https://support.onfleet.com/hc/en-us/articles/206195753-Create-a-Hub`, `https://support.onfleet.com/hc/en-us/articles/18307217443476-Team-Assignment`.
5. [DOC] Amazon: en la estación de reparto, los empleados clasifican y meten los paquetes en bolsas, y las bolsas se cargan a las camionetas por ruta de reparto. Sus sistemas de clasificación resaltan el paquete y su lugar correcto para acertar la bolsa de ruta. Fuentes: `https://progressivegrocer.com/amazon-makes-sorting-packages-easier-delivery-station-employees` y `https://www.aboutamazon.com/news/operations/new-amazon-robots-delivery-station` (leídas por resumen de búsqueda; la página directa respondió 403 y **no se forzó**).
6. [DOC] Una patente de Amazon (US 12124989) describe marcar paquetes con un indicador visual (color o patrón) determinado según el reparto. Es un concepto de patente, no confirma la práctica actual. Fuente: `https://patents.justia.com/patent/12124989`.
7. [DOC] Amazon Flex indica un número «Driver Aid» en la etiqueta de color del paquete y sugiere agrupar por los cuatro últimos dígitos del pedido o por la zona de la etiqueta (`https://flex.amazon.com/blog/navigating-the-package-pickup-process-with-ease/`). Es ayuda para el conductor al cargar, no el paso de clasificación en estación.
8. [NV] El formato exacto de la etiqueta de clasificación de Amazon («A-12.3D»), el significado de cada color y el proceso interno «pick to route» **no aparecen en ninguna fuente pública que hayamos podido leer**. No se afirma el formato. Verificarlo exigiría material interno o cuenta de empleado, que están fuera de nuestro límite.
9. [DOC] UPS PAL: etiqueta generada en el centro de paquetes, solo con información de ruteo; le dice al cargador a qué cinta o rampa va el paquete para llegar a la camioneta correcta. Según un artículo de InfoWorld, indica camioneta, estante y posición en el estante. Fuentes: `https://www.infoworld.com/article/2209838/ups-reinvents-package-flow.html` y la patente `https://patents.google.com/patent/EP1642654B1/en`. Esa patente describe además el proceso previo: el cargador leía la dirección y decidía de memoria o con tablas de carga.
10. [NV] En foros de empleados se menciona una camioneta con unos ocho lugares de estante, cuatro de piso y tres en la puerta trasera, y sitios que cambiaron la etiqueta por un sello. Es dato anecdótico y viejo (sin verificar si sigue vigente). No se usa para decidir nada.
11. [DOC] Algoritmo de barrido, Gillett y Miller, «A Heuristic Algorithm for the Vehicle-Dispatch Problem», Operations Research 22(2), 1974, DOI 10.1287/opre.22.2.340: los puntos se asignan a rutas por su ángulo polar respecto al depósito; luego se mejora la distancia. Cálculo casi lineal con el número de puntos. Limitación citada en revisiones: el número de rutas debe fijarse de antemano. Funciona bien (entre 2 % y 9 % del mejor valor conocido en pruebas de referencia, según una revisión citada). Fuente: `https://pubsonline.informs.org/doi/fpi/10.1287/opre.22.2.340` (texto completo no leído; el paso a paso exacto de formar clústeres por capacidad queda [NV] por esta vía, pero es estándar en la literatura).
12. [INF] Ninguno de los grandes públicos que vimos usa los nombres «lote», «grupo» y «subgrupo». Lo que sí es común: división jerárquica de lo que llega (centro, equipo o zona, ruta), un identificador corto por destino físico y un hub de salida.

**Qué NO se pudo verificar:** formato de etiquetas internas de Amazon, uso actual del PAL en UPS, y cómo Onfleet o Routific cortan por capacidad internamente (solo su documentación). No se descompiló ninguna app, no se usaron cuentas ni se capturó tráfico ajeno. Dos páginas respondieron 403 y no se insistió.

## 3. Diagrama técnico

```mermaid
flowchart TD
  C["Camión llega al centro de carga (Venezuela)<br/>LOTE = lo que llega a una ciudad [INF diseño Divoox]"] --> E["Escaneo: dirección + coordenadas"]
  E --> R{"¿Dentro del radio<br/>desde el centro?"}
  R -- "No" --> FZ["Fuera de zona<br/>(revisión manual) [INF]"]
  R -- "Sí" --> B["Barrido por ángulo desde el centro<br/>con capacidad máxima por grupo<br/>[DOC Gillett-Miller 1974]"]
  B --> G["GRUPO = corredor (G1, G2...)<br/>≈ equipo/zona [DOC Onfleet]"]
  G --> O["Orden de ruta del grupo<br/>(vecino más cercano + 2-opt, ya existe)"]
  O --> S["SUBGRUPO = tramo SEGUIDO<br/>1-20 = A, 21-40 = B<br/>≈ estante/posición [DOC UPS PAL]"]
  S --> L["Etiqueta: G2-B·07 + color de grupo + QR<br/>[DOC Amazon Flex: etiqueta de color y Driver Aid]"]
  L --> P["Pantalla Clasificar: escanea y dice en voz alta<br/>grupo y subgrupo [DOC Amazon: sistema que indica el lugar]"]
  P --> K["Subgrupo cerrado ⇒ crea la ruta en orden<br/>y se asigna al conductor"]
```

## 4. Comparación con Divoox

| Hallazgo                                                                                               | Divoox hoy                                                                                                                 | Veredicto                                                                               |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Dividir lo que llega en zona o equipo antes de armar rutas (Onfleet equipos; Amazon estación por ruta) | No hay agrupación previa: el despachador elige envíos a mano y arma la ruta (`docs/LOGISTICA-COMO-FUNCIONA.md`, §4 paso 3) | ❌ nos falta; el diseño de lote/grupo lo cubre                                          |
| Agrupar por ángulo con capacidad máxima (Gillett-Miller)                                               | No existe. Solo vecino más cercano + 2-opt sobre una ruta ya elegida (`packages/compartido/src/flexOptimizar.ts:95`)       | ❌ nos falta; el barrido es un paso nuevo y puro, reutiliza `distanciaKm` de `catalogo` |
| Capacidad de vehículo                                                                                  | `evaluarCapacidad` (`flexOptimizar.ts:245`) con paquetes, peso, volumen y lado                                             | ✅ reutilizable para el tope de grupo                                                   |
| Hub: toda ruta empieza y termina en un centro (Onfleet)                                                | El centro de carga ya es el origen (`optimizarRuta(paradas, origen)`)                                                      | ✅                                                                                      |
| Etiqueta por paquete con QR/barras                                                                     | Panel → Etiquetas con QR opaco y barras, sin teléfono (`apps/panel/src/panel/flex/PanelEmpresa.test.tsx:363`)              | 🟡 existe; falta lote, grupo, subgrupo y color                                          |
| Identificador corto de posición (UPS PAL: camioneta, estante, posición)                                | No hay código de posición                                                                                                  | ❌ nos falta; «G2-B·07» lo cubre                                                        |
| Guía por color (patente Amazon; etiqueta de color de Flex)                                             | El color de servicio de Flex existe, no el de grupo                                                                        | ❌ nos falta; solo la guía por color, sin inventar un estándar                          |
| Instrucción hablada al escanear                                                                        | Hay escaneo en Driver al cargar; no hay clasificación en panel                                                             | ❌ nos falta                                                                            |
| Fuera de zona / revisión manual                                                                        | Paradas sin coordenadas quedan al final con aviso `sin_coordenadas`                                                        | 🟡 parecido; falta «Fuera de zona» por radio                                            |
| Rutas cortadas en tramos seguidos de la ruta ordenada                                                  | Se ordena toda la ruta; no se parte                                                                                        | ❌ nos falta (el subgrupo)                                                              |

**¿Coincide con el estándar?** En lo importante, sí:

- LOTE/GRUPO/SUBGRUPO es la misma jerarquía de Amazon (estación, ruta, bolsa) y de UPS (camioneta, estante, posición). Nombres propios, estructura estándar [INF].
- El barrido por ángulo con tope de capacidad es el método académico de referencia.
- Subgrupo como tramo **seguido** coincide con la lógica de cargar por orden de paradas: así el último subgrupo cargado es el primero que sale. El estándar que se pudo ver (carga por ruta en Amazon, orden de paradas en la ruta de UPS) no contradice esto [INF].
- Ojo: **Routific no impone territorios duros** porque dañan la eficiencia. Nuestro grupo por ángulo sí es un territorio duro. Es una decisión de negocio razonable para clasificación manual (el trabajo es físico y debe ser sin ambigüedad), pero debe llevar una salida para casos de borde.

## 5. Decisión de implementación

**Se construye como se describió, con estos ajustes:**

1. **Barrido con orientación fija y desempate.** Ángulo desde el centro de carga con corte en un punto estable (el hueco angular más grande, o el norte) para que el mismo lote dé siempre los mismos grupos. Capacidad máxima por grupo en paquetes; si una zona densa lo supera, se divide en el siguiente grupo y no en «Fuera de zona». Una función pura y probada en `packages/compartido`, junto a `flexOptimizar.ts`.
2. **Dos sentidos del radio.** Radio máximo (lo que se sirve) y, opcional, «hueco cercano» sin tratar: los puntos a pocos metros del centro tienen ángulo inestable. Se agrupan por distancia en un grupo propio o se pegan al primer grupo.
3. **Fuera de zona no es un grupo más:** es una pila visible con su cuenta, con razón (fuera del radio, sin coordenadas, dirección imprecisa) y salida manual: «mover a grupo X» o «dejar para otro día». En Venezuela las direcciones son imprecisas; muchas caerán aquí si no hay coordenada confirmada. Se reutiliza la regla ya existente de ubicación confirmada antes de asignar.
4. **Subgrupo = tramo seguido de la ruta ordenada, sin saltos.** Tamaño por defecto 20, configurable por empresa (por la capacidad real del vehículo). Si cambia el orden después de imprimir etiquetas (un paquete llega tarde), se **recalcula y se avisa** qué etiquetas ya no valen. No se reetiqueta en silencio. Un paquete tardío entra en su grupo y subgrupo nuevo con etiqueta nueva; no se reordena el resto.
5. **Código «G2-B·07»:** grupo, subgrupo y posición dentro del subgrupo (07 = séptimo paquete a manipular). Es el análogo de UPS PAL, que usa posición dentro del estante. Código en letra grande y también en voz alta. Evitar caracteres confundibles (O/0, I/1) y poner el código lejos del borde que se pega.
6. **Color por grupo:** paleta fija de colores bien separados, **nunca el único canal**: el código lleva siempre el texto; hay que poder leerlo en impresión en blanco y negro. Los colores de la marca (rojo, negro) se reservan; usar un conjunto aparte de grupo, que cumpla las reglas de color de Divoox. Esto no es una copia de Amazon: su formato exacto es [NV].
7. **Pantalla «Clasificar»:** cámara o pistola (que escribe como teclado), voz con la voz del navegador en el idioma de la empresa, y **confirmación de color/código en pantalla** además de la voz (hay ruido en una bodega). Escaneo repetido = aviso «ya clasificado». Paquete de otro lote = aviso. Sin conexión: cola local y sincronizar después.
8. **Cierre de subgrupo:** al cerrar se crea la ruta con orden fijo y se muestra para asignar. Cerrar sin todos los paquetes pide confirmación y queda registrado cuáles faltaron (no se «pierden»).
9. **Candado:** `C-FLEX-CLASIFICAR`. El barrido y los tramos son determinísticos y sin dependencias; el servidor nunca reasigna un paquete ya cargado en una ruta que salió (misma idea que C-FLEX-OPTIMIZAR).

**Se descarta:** copiar nombres o formatos de Amazon («A-12.3D») porque no son verificables [NV]; usar el barrido sin tope (Gillett-Miller exige fijar rutas de antemano, aquí el tope de capacidad lo reemplaza); reetiquetar automáticamente.

**Se reutiliza:** `optimizarRuta`, `evaluarCapacidad`, etiquetas con QR, escaneo de Driver, regla de ubicación confirmada de Venezuela.

**Riesgos:** corredores que cruzan un río o una autopista y no son accesibles (el ángulo no ve calles) → el despachador debe poder mover paquetes entre grupos; ciudad con centro de carga en un extremo (el barrido pierde sentido, casi todo cae en un solo ángulo) → opción de elegir otro centro del lote.

## 6. Pruebas de aceptación

Primero en rojo, luego verde.

1. Barrido: el mismo lote da los mismos grupos con la lista en cualquier orden.
2. Ningún grupo supera su capacidad máxima; la suma de grupos más «Fuera de zona» es igual al total (no se pierde ni se duplica un paquete).
3. Un paquete fuera del radio o sin coordenadas cae en «Fuera de zona» con su razón; uno exactamente en el borde del radio entra al grupo.
4. Un punto en el centro de carga (ángulo indefinido) no rompe el cálculo.
5. Subgrupos: paradas 1–20 = A, 21–40 = B; el subgrupo nunca mezcla paradas no consecutivas; el último puede ser menor.
6. El código tiene el formato `G<n>-<letra>·<nn>`, es único dentro del lote y no usa caracteres confundibles.
7. Los colores de grupo son distintos entre sí y la etiqueta es legible en blanco y negro (prueba de captura de la etiqueta).
8. La pantalla Clasificar muestra y dice grupo y subgrupo al escanear; escaneo repetido y paquete de otro lote dan aviso; con cámara y con teclado de pistola.
9. Cerrar subgrupo crea la ruta con el orden del subgrupo y permite asignarla; cerrar incompleto pide confirmación.
10. Cambiar el orden o llegar un paquete tardío marca las etiquetas afectadas como desactualizadas.
11. Sin conexión no se pierde ningún escaneo.
12. Guía pública en Docs, bilingüe, con capturas por idioma (inglés: ejemplos de EE. UU.; español: ciudad hispana) y sin lo interno del superadmin.
13. Probado en el sitio de pruebas con datos de prueba; nada con dinero real.
