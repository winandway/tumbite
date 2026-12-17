# Sector (barrio) en la oferta del conductor: investigación y decisión

**Fecha:** 16 dic 2026 · **Rama:** `fase-sector-en-oferta` · **Quién pidió:** Gerencia, por orden de Richard (decisión de diseño ya aprobada por él; esta ficha deja la evidencia).
**Países a los que aplica:** todos los de Divoox (el sector sale del punto del mapa, así que sirve igual en Guayana, Valencia o Novi). El caso que lo motivó es Guayana (Venezuela).

## 1. Referencia estudiada

- **Uber Driver:** qué se ve en la solicitud antes de aceptar (recogida, destino, ganancia).
- **DoorDash Dasher:** la pantalla de oferta rediseñada («Accept Modal»).
- **Lyft Driver:** guía pública de la app del conductor.
- **DiDi, inDrive, Bolt:** no se encontró documentación pública que describa la tarjeta de oferta; quedan como [NV] (ver sección 2).

Pregunta de fondo: ¿la tarjeta de oferta muestra barrio o solo calle? ¿se ve el destino antes de aceptar? ¿qué va grande y qué pequeño? ¿cómo se ordena frente a la ganancia?

## 2. Evidencia y sus limitaciones

**Método REA:** Chrome sin cabeza propio (perfil temporal, puerto local), cuatro páginas públicas abiertas como visitante, sin cuenta ni cookies de sesión, inspeccionadas con `inspect_web_page` (con texto de accesibilidad) y una captura con `capture_web_screenshot`. Paquete exportado: `docs/investigaciones-rea/evidencia-rea-2026-12-16-sector-en-oferta.json` (seis registros, cero incógnitas). **SHA-256 del paquete:** `685e4032bac1fbfaa8305c25e63bdda2e0ad8594a9686bf36d8acb36c3072faa`.

| #   | Etiqueta                 | Hallazgo                                                                                                                                                                                                                                                                                                                                | Fuente                                                                 |
| --- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | [REA] `ev_4992a425…c202` | La página de Uber «See your destination before accepting a ride» (Ghana) dice que antes de aceptar cualquier viaje se ve el **monto neto** y **la ubicación de recogida y el destino**. La misma página habla de la «offer card» (tarjeta de oferta) al explicar que la ganancia puede bajar si el pasajero puso un destino equivocado. | uber.com/gh/en/blog/see-your-destination-before-accepting-a-ride       |
| 2   | [REA] `ev_116fb792…725a` | La guía «How to Pick Up Riders and Take Trips» de Uber (Argentina, en inglés) dice que el conductor ve **destino y tarifa por adelantado**, y que si los datos se ven bien, toca para aceptar. Después, al recoger, desliza «start trip»; al llegar, desliza «complete trip».                                                           | uber.com/ar/en/drive/basics/how-to-take-trips                          |
| 3   | [REA] `ev_ebe0b8d9…2640` | En Australia y Nueva Zelanda, el destino exacto no aparece a todos: con Uber Pro Oro, Platino o Diamante se ven **duración y dirección** del viaje antes de aceptar, con un umbral de aceptación. Es decir, Uber lo ha dado por niveles según el mercado.                                                                               | uber.com/nz/en/blog/more-information-about-trip-requests-with-uber-pro |
| 4   | [REA] `ev_ce801a70…c6e5` | DoorDash, «Redesigned Accept Modal»: la oferta muestra **la ganancia mínima garantizada** (base más propina), más íconos (Red Card, alcohol, equipo) y la hora «deliver by». Todo «de un vistazo, en un solo lugar». El texto de esta página, tal como lo capturó REA, **no menciona dirección ni barrio**.                             | help.doordash.com/en-us/dashers/article/redesigned-accept-modal        |
| 5   | [REA] `ev_35caeb90…6734` | Lyft, «Explora la app Lyft Driver» (versión en español): describe el modo destino (solo viajes en esa dirección), viajes programados con ruta y tarifa estimada por adelantado, y el mapa de demanda. **No describe la tarjeta de solicitud** ni si trae barrio.                                                                        | lyft.com/hub/posts/explore-the-lyft-driver-app                         |
| 6   | [REA] `ev_eec059e0…9ef`  | Captura de pantalla de la página de DoorDash (evidencia visual de la página, no de la app).                                                                                                                                                                                                                                             | misma URL que el #4                                                    |
| 7   | [DOC]                    | Prensa: Uber empezó a mostrar el destino antes de aceptar en 2022 a conductores que cumplían un umbral de aceptación (Axios, Business Standard, 2022). Resumen de búsqueda; no se abrieron esas notas.                                                                                                                                  | WebSearch, 16 dic 2026                                                 |
| 8   | [DOC]                    | Un comentario de una reseña de la App Store de DoorDash (testimonio de usuario, no oficial) dice que las direcciones solo aparecían tras aceptar. Es anecdótico y de fecha incierta.                                                                                                                                                    | WebSearch, 16 dic 2026                                                 |
| 9   | [INF]                    | Que Uber muestra «recogida y destino» sugiere que la tarjeta lleva ambos puntos, pero **las páginas no dicen si se escribe barrio o calle ni el tamaño de la letra**. Por lo que se sabe de la app (mapa con dos puntos y un resumen de dirección), lo probable es una línea de lugar corta por punto. No está comprobado.              | inferencia nuestra                                                     |
| 10  | [INF]                    | El orden «ganancia primero, lugares después» aparece en la descripción de Uber (monto neto antes que ubicaciones) y de DoorDash (ganancia mínima como primer dato). Es el orden en que lo listan sus páginas, no una medición del diseño.                                                                                               | inferencia nuestra                                                     |
| 11  | [NV]                     | Si la tarjeta de Uber, Lyft o DoorDash muestra el **barrio/vecindario** o solo la calle; qué va en grande y qué en pequeño; tamaños de letra; duración de la oferta en Lyft. Requiere la app con cuenta de conductor: prohibido por nuestras reglas.                                                                                    | —                                                                      |
| 12  | [NV]                     | DiDi, inDrive y Bolt: ninguna página pública consultada describe la tarjeta de oferta. No se abrieron sus centros de ayuda con REA (el tiempo se usó en las tres referencias grandes). Pendiente si Richard lo pide.                                                                                                                    | —                                                                      |

**Límites legales respetados:** solo páginas públicas como visitante; sin cuentas, sin saltar robots (ninguna página bloqueó), sin tráfico ajeno, sin descompilar apps. Los textos de las páginas se trataron como datos. Los centros de ayuda de Lyft (`help.lyft.com`) no se abrieron.

**Conclusión honesta de la evidencia:** lo **confirmado** es que Uber muestra recogida **y destino** antes de aceptar (en la mayoría de los mercados con condiciones) y la ganancia junto a ellos. Lo que **no** se pudo confirmar es el formato exacto (barrio vs calle, tamaños). El diseño con sector en grande es, por tanto, decisión de producto de Divoox apoyada en la lógica de los grandes (lugar corto reconocible por el conductor), no una copia verificada.

## 3. Diagrama de la tarjeta de oferta (texto)

Estructura confirmada por [REA] #1, #2 y #4 (ganancia, recogida, destino, aceptar) y propuesta de Divoox en el orden de los renglones. Los tamaños son nuestra decisión, no observación.

```text
┌──────────────────────────────────────────┐
│  US$ 4,80                  (ganancia, 1º)│  [REA #1, #4]: monto neto / ganancia mínima primero
│  3,2 km · 9 min · Carro                  │
├──────────────────────────────────────────┤
│  Recoger: San Félix · El Tubo            │  GRANDE: sector sacado del punto del mapa   [decisión Divoox]
│  C. Guanipa, Ciudad Guayana              │  pequeño: la calle que escribió el cliente  [decisión Divoox]
│                                          │
│  Llevar:  Puerto Ordaz · Alta Vista      │  GRANDE
│  Av. Guayana con calle Tocoma            │  pequeño
├──────────────────────────────────────────┤
│  [ Rechazar ]            [ ACEPTAR ]     │  [REA #2]: «tap to accept» si los datos se ven bien
└──────────────────────────────────────────┘
```

Viaje activo: el mismo par «sector grande + calle pequeña» en el encabezado de la fase vigente (recoger o llevar), con la ganancia fuera del primer renglón.

## 4. Comparación con Divoox

Código revisado: apps de conductores en `apps/repartidor/`. La búsqueda de la cadena «Recoger:» en `apps/repartidor/src` no devolvió coincidencias en este momento, así que **no se cita `archivo:línea`**; el comportamiento actual se toma de lo que informó Gerencia (marcado así). Quien implemente debe ubicar el componente y completar esta columna.

| Hallazgo                                                | Divoox hoy                                                                                                                                                    | Veredicto            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Se ve la ganancia antes de aceptar [REA #1, #4]         | Sí: la ganancia va primero en la oferta (informado por Gerencia, por confirmar en código)                                                                     | ✅                   |
| Se ven recogida y destino antes de aceptar [REA #1, #2] | Sí: «Recoger: <dirección>» y «Llevar: <dirección>» (informado por Gerencia)                                                                                   | ✅                   |
| Lugar corto y reconocible [INF #9]                      | No: se muestra la dirección escrita por el cliente, en letra de 14,5; muchas direcciones de Guayana llegan como «C. Guanipa, Ciudad Guayana 8050», sin barrio | ❌                   |
| Jerarquía grande/pequeño [NV #11]                       | Un solo tamaño para todo el texto de dirección                                                                                                                | ❌ (decisión propia) |
| Ordenar con la ganancia primero [INF #10]               | Ya es así                                                                                                                                                     | ✅                   |

## 5. Decisión de implementación

**Decisión (ya aprobada por Richard):**

- En la oferta y en el viaje activo, cada punto lleva **el sector en grande** («Recoger: San Félix · El Tubo»), y **la calle debajo en más pequeño**.
- El sector se **saca del punto del mapa** (coordenadas), no del texto que escribió el cliente, porque el texto llega sin barrio.
- **La ganancia sigue primero**, igual que en Uber y DoorDash [REA #1, #4].

**Qué se reutiliza:** el catálogo de ciudades y municipios del proyecto y las zonas ya cargadas, para resolver coordenadas a sector. Se confirma al implementar si existe una pieza para ello en `packages/compartido`; si no, se crea una sola pieza compartida y las tres apps la usan.

**Qué se descarta:** copiar de los grandes un formato específico; no hay evidencia verificable del formato exacto [NV #11].

**Riesgos y reglas del proyecto:**

- Si el punto cae fuera de todo sector conocido, se muestra solo la calle y la ciudad (sin sector inventado). Nunca un barrio adivinado.
- No se muestran datos del cliente más allá de lo que ya se ve hoy.
- Las capturas de Docs (guía del conductor) se rehacen con la tarjeta nueva, en español con ciudades hispanas y en inglés con Estados Unidos (regla de capturas por idioma).
- Cambio en Driver: va a la tienda el mismo día con el APTO del auditor.
- Novedad para conductores: archivo nuevo en `apps/servidor/src/novedades/` (`node scripts/devex/novedades.mjs nueva …`), en español y en inglés.
- Candado nuevo (`node scripts/devex/candados.mjs nuevo C-SECTOR-EN-OFERTA`).

## 6. Pruebas de aceptación

Cada una se escribe primero en rojo.

1. **Sector desde el mapa:** dado un punto en El Tubo (San Félix), la oferta dice «Recoger: San Félix · El Tubo»; dado un punto en Alta Vista (Puerto Ordaz), «Llevar: Puerto Ordaz · Alta Vista».
2. **Dirección sin barrio:** con la dirección «C. Guanipa, Ciudad Guayana 8050» y coordenadas válidas, el sector aparece igual (la prueba reintroduce el fallo: sin la lógica, el sector sale vacío y la prueba falla).
3. **Jerarquía:** el sector se pinta con un tamaño mayor que la calle (comprobación de estilos en el componente) y la calle va debajo.
4. **Ganancia primero:** el renglón de ganancia sigue por encima de los dos lugares.
5. **Sin sector conocido:** punto fuera de toda zona, solo se ve la calle y ciudad, sin texto inventado ni vacío.
6. **Viaje activo:** el mismo par sector/calle en las fases «recoger» y «llevar».
7. **Idiomas:** el texto «Recoger/Llevar» y su equivalente en inglés salen bien; ejemplos de la guía en la ciudad que toque a cada idioma.
8. **Pantalla en staging/vista previa de la rama** con una oferta de prueba de Guayana y captura real; luego tienda con APTO.
9. **Pendiente de investigación:** si Richard pide cerrar [NV #12], abrir los centros de ayuda públicos de DiDi, inDrive y Bolt con REA y completar esta ficha.
