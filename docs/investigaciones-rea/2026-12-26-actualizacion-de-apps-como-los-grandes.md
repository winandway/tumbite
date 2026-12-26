# Actualización de la app del conductor: cómo lo hacen los grandes y qué cambia en Divoox

**Fecha:** 26 dic 2026 · **Base leída:** `origin/main` en `037438584e8` · **Quién pidió:** Richard, por Gerencia · **Países:** todos · **Plataformas:** Driver Android (Google Play), Driver iPhone (TestFlight), servidor y panel. Sirve igual para Divoox y Merchant salvo donde se diga Driver.

Amplía la ficha `2026-12-16-actualizar-obligatorio.md`. Candados tocados: C-AVISO-ACTUALIZAR, C-ACTUALIZAR-OBLIGATORIO, C-VERSION-SOLA, C-MINIMA-CON-AVISO, C-VERSION-MINIMA-POR-PLATAFORMA.

## 0. Lo que hay que saber primero

El 25 dic la mínima de Driver subió sola y 21 de 22 conductores conectados quedaron sin ofertas. El plazo de 8 horas (C-MINIMA-CON-AVISO) reduce la probabilidad, pero **no lo impide**: al cumplirse el plazo basta con que la mitad haya actualizado, y la otra mitad, aunque esté conectada, sale del reparto (`operaciones.ts`, `descartar('app_vieja')`).

## 1. Referencia estudiada

Uber Driver, Lyft Driver, DoorDash Dasher, DiDi Conductor, inDrive, Rappi (Soy Rappi), Amazon Flex; Google Play In-App Updates; App Store y TestFlight.

## 2. Evidencia y sus límites

### 2.1 Las apps grandes

| App                  | Hallazgo                                                                                                                                                          | Fuente                                                                                                                                                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uber Driver          | La ayuda pone «instala la última versión» como paso cuando no puedes conectarte                                                                                   | [DOC] https://help.uber.com/en/driving-and-delivering/article/cant-go-online-to-drive?nodeId=4dccdd1e-b800-4140-a9b9-f00885b069ca                                                                                                                                             |
| Uber Driver          | Conductores cuentan «no puedo conectarme hasta actualizar»; otro vio el aviso ya conectado y siguió recibiendo viajes horas. Casos sueltos, viejos, sin confirmar | [OBS] resúmenes de búsqueda: https://www.uberpeople.net/threads/uber-forced-app-update-today.496709/ y https://www.uberpeople.net/threads/your-version-of-the-driver-app-no-longer-works-please-update-your-app.350079/ (la página manda a un muro para robots y no se abrió) |
| Lyft Driver          | Actualizar desde la tienda; pide la versión más nueva. No dice que bloquee                                                                                        | [DOC] https://help.lyft.com/hc/en-us/all/articles/115012926747-How-to-update-your-app                                                                                                                                                                                         |
| DoorDash Dasher      | Actualizar desde la tienda «si te lo pide»; o reinstalar. No dice cuándo obliga                                                                                   | [DOC] https://help.doordash.com/en-us/dashers/article/troubleshooting-the-dasher-app                                                                                                                                                                                          |
| Amazon Flex          | La página de preguntas respondió 403 en esta revisión; el 16 dic se anotó que remite a la tienda                                                                  | [NV] https://flex.amazon.com/faq                                                                                                                                                                                                                                              |
| DiDi, inDrive, Rappi | No se encontró página oficial sobre actualización obligatoria                                                                                                     | [NV]                                                                                                                                                                                                                                                                          |
| Todas                | Cuándo bloquean, si respetan el viaje, cuántas versiones viejas sirven, plazos                                                                                    | [NV]: ninguna lo publica                                                                                                                                                                                                                                                      |

No se puede afirmar que «los grandes nunca bloquean a un conectado». Es una decisión nuestra [INF], apoyada en la guía de Google (abajo).

### 2.2 Google Play [DOC]

- https://developer.android.com/guide/playcore/in-app-updates
  - **Flexible:** descarga en segundo plano y se sigue usando la app. Para cuando es aceptable usarla mientras baja.
  - **Inmediata:** pantalla completa. Para cuando la actualización es crítica para la función principal.
- https://developer.android.com/guide/playcore/in-app-updates/kotlin-java
  - **Antigüedad** (`clientVersionStalenessDays`): ejemplo de Google, avisar con flexible a los pocos días y exigir con inmediata más tarde.
  - **Prioridad 0 a 5** (`inAppUpdatePriority`, por la API de publicación, solo al publicar, no se cambia después): baja para mejoras de interfaz, media para rendimiento (flexible), alta para seguridad crítica (inmediata).
  - Pedir actualizar solo por cambios importantes para la función principal; no cansar.
  - Flexible: al quedar `DOWNLOADED` hay que llamar `completeUpdate()`, que reinicia; revisar al volver a la app. En segundo plano instala en silencio.
  - Inmediata a medias: reanudar con `DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS`.
- https://developer.android.com/guide/playcore/in-app-updates/test : solo cuentas que bajaron la app de Play, mismo identificador y firma, número de versión mayor.
- Fuera de Play (instalador directo) no hay actualización dentro de la app [INF]; queda el enlace a la tienda.
- https://support.google.com/googleplay/android-developer/answer/9888379 : una app de Play no puede actualizarse por otro medio que no sea Google Play.
- https://support.google.com/googleplay/android-developer/answer/13812041 : la consola tiene «Prompt users to update»: pantalla a quien tiene una versión rota, sin tocar código. La persona puede cerrarla y vuelve en cada arranque en frío. Útil para versiones viejas que no traen nuestro módulo.

### 2.3 iPhone [DOC]

- No hay actualización nativa dentro de la app: se manda a la tienda (una hoja de la App Store es lo más cercano) https://github.com/SohelIslamImran/expo-in-app-updates
- Regla 2.5.2: no descargar código que cambie funciones https://developer.apple.com/app-store/review/guidelines/ . En la parte leída de las reglas no hay una norma sobre obligar a actualizar [NV].
- TestFlight: cada compilación vence a los 90 días https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/ . Cada persona puede encender «actualizaciones automáticas» por app https://testflight.apple.com/

### 2.4 Lo nuestro [REA] y [OBS]

- [REA] `analyze_javascript_application` sobre 7 archivos de `origin/main` (aviso, decisión, servidor de versiones, app vieja, compuerta, módulo de Play, raíz de Driver). Artefacto `06400d4f…c9f`, evidencia `ev_ae45cfe1625da6dcd86f023bfd045278e1da43cb1c3b254987d26fa85e2a583d`. Paquete: `evidencia-rea-actualizacion-apps-2026-12-26.json.gz` (sha256 `27f313af…7dd7`). Es análisis estático: no ejecuta nada; las brechas salen de leer el código.
- [OBS] 26 dic 05:11 UTC, ruta pública de producción: Driver Android, última 0.1.197, mínima 0.1.188, sin pendiente. iPhone sin mínima.
- [NV] No se miró la base de producción (cuántos hay en cada versión) ni si `APP_VERSION_MINIMA` está puesta.

## 3. Diagrama propuesto [INF]

```mermaid
stateDiagram-v2
  [*] --> AlDia
  AlDia --> HayNueva: la tienda publica
  HayNueva --> Bajando: toca «Actualizar» (flexible)
  Bajando --> Lista
  Lista --> AlDia: reinicia, sin viaje
  HayNueva --> Rutina: pasan 8 h y la mitad actualizó
  state Rutina {
    [*] --> Conectado_o_en_viaje: sigue con ofertas, botón visible
    Conectado_o_en_viaje --> Puerta: se desconecta y no lleva nada
    [*] --> Puerta: abre la app desconectado
    Puerta --> Actualiza: antes de conectarse
  }
  HayNueva --> Critica: el equipo la marca (rompe algo o insegura)
  Critica --> EnViaje: termina el viaje
  EnViaje --> SinOfertas
  Critica --> SinOfertas: sin viaje, pantalla inmediata
```

## 4. Comparación

| Hallazgo o regla                               | Divoox hoy                                                                                | Veredicto             |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------- |
| Aviso de versión nueva que no bloquea          | Tarjeta arriba (`AvisoVersion.tsx`), pero al cerrarla desaparece para esa versión         | a medias              |
| Descarga dentro de la app con un toque         | Solo en la pantalla obligatoria. El botón de la tarjeta llama `abrir` (tienda), línea 278 | falta                 |
| Flexible                                       | El módulo solo tiene `inmediato()`                                                        | falta                 |
| Nunca cortar un viaje                          | `trabajo-en-curso` más `modoObligatorio`                                                  | lo tenemos            |
| No dejar sin ofertas a un conectado            | `conductoresConAppVieja` lo excluye del reparto                                           | falta                 |
| Obligar solo al entrar                         | La pantalla salta al volver a la app aunque esté conectado esperando                      | falta                 |
| Mínima solo por rotura o seguridad             | `MINIMA_SIGUE_A_LA_ULTIMA`: cada versión (orden de Richard del 22 dic)                    | distinto, a propósito |
| Aviso con plazo                                | 8 h en el servidor y en el aviso al celular; la app no muestra la hora                    | a medias              |
| Servidor atiende versiones viejas              | Sí, salvo `APP_VERSION_MINIMA`, que corta toda la API, viaje incluido                     | a medias              |
| Ver cuántos hay en cada versión antes de subir | El panel solo muestra última y mínima                                                     | falta                 |

## 5. Decisión de implementación

**Regla.** Una versión nueva se avisa y se baja con un toque, sin bloquear. A un conductor conectado o en viaje nunca se le quitan ofertas por una versión de rutina.

**Sobre «la mínima solo sube cuando algo se rompe».** La guía de Google lo respalda para la pantalla inmediata. Choca con la orden escrita de Richard del 22 dic («forzar… cada vez que hay una nueva actualización»). No se revierte aquí. Se cumplen las dos separando dos clases de mínima:

- **Rutina** (la del reloj): se exige solo en la puerta, desconectado y sin trabajo. Nunca saca del reparto a un conectado.
- **Crítica** (solo a mano, desde el panel, con motivo): como hoy. Termina lo que lleva y no recibe nada nuevo.

### 5.1 Brechas y cambios

**Servidor**

1. `rutas/versionesApp.ts`, `subirVersionPorUso` y `schema`/`esquema.ts`: columnas `versiones_app.critica` (0/1) y `minima_desde`. El reloj escribe `critica = 0`.
2. `operaciones.ts` (reparto, líneas ~1281 y ~1491) y `rutas/operacion.ts` (~2858, pedidos), vía `appVieja.ts`, `conductoresConAppVieja`: en rutina, no excluir a quien está conectado desde antes de `minima_desde`. Hace falta `repartidores.conectado_desde` (columna nueva, por disparador o al conectar; no encontré hoy un dato equivalente). Tope de gracia: 24 h [INF].
3. `rutas/operacion.ts`, `conectarRepartidor` (~2005): no responder 426 en rutina si ya venía conectado (`ficha.conectado = 1`). Hoy un reintento, o encender un servicio desde `rutas/serviciosConectados.ts` (~224), recibe 426 estando conectado.
4. `appVieja.ts`, `trabajoEnCurso`: contar también una oferta viva sin responder. `conductor_ocupacion` se llena al asignar, así que la pantalla puede tapar una oferta que está sonando [INF; fijar con prueba].
5. `versionesApp.ts`, `PUT /admin/versiones-app`: aceptar `critica` y motivo; si la mínima nueva deja fuera a conectados, responder con la cuenta y exigir confirmación. Hoy guardar solo «última» marca la fila como puesta a mano y el reloj no sube la mínima de esa versión: documentarlo en pantalla o separar las dos marcas.
6. `versionesApp.ts`, `GET /admin/versiones-app`: por app, conductores por versión (vistos en 24 h), conectados ahora, conectados por debajo de la mínima y la pendiente con su hora. Solo lectura, sin escrituras nuevas.
7. `versionApp.ts`, `versionMinimaApp`: eximir las rutas del viaje en curso (pasos, ubicación, cobro, trabajo-en-curso) aun con `APP_VERSION_MINIMA`.
8. `whatsappFalta.ts`, `appVieja` (línea ~469): solo lee la variable, no la tabla `versiones_app`; usar `versionesDe`. `trabadasAuto.ts` (~392) condiciona también por la variable: revisarlo.

**Driver (`packages/movil`, `packages/compartido`, `apps/repartidor`)**

9. `AvisoVersion.tsx`, tarjeta «nueva»: el botón usa la actualización flexible dentro de la app; la tienda solo si Play no la ofrece.
10. Al cerrar la tarjeta queda un botón chico «Actualizar» visible arriba (Inicio y menú) hasta actualizar.
11. `avisoVersion.ts`, `decidirAviso` y `modoObligatorio`: recibir `critica` y `conectado`. Rutina y conectado: nunca `bloquear`. Si el servidor no sabe o no hay red, no bloquear.
12. Rutina: bloquear solo si Play dice que hay actualización disponible para ese teléfono (evita trancar a quien la tienda todavía no se la ofrece) [INF].
13. Mostrar en la tarjeta la hora del corte (`pendiente.desde`, ya la entrega el servidor; es hora UTC, convertirla).
14. `packages/actualizar-play`: añadir `estado()` (disponible, días de antigüedad, prioridad, estado de instalación), `flexible()`, `completar()`, progreso, y manejar cancelar sin reabrir en bucle (hoy cada vuelta a la app relanza la pantalla).
15. `completar()` nunca con viaje u oferta. Conectado: pedir un toque «Reiniciar ahora (unos segundos)» y, al volver, restablecer conexión y ubicación en segundo plano.
16. `Inicio.tsx`, `alternar` y `conectarServicio`: si llega 426 `actualizar_app`, mostrar junto al motivo el botón «Actualizar» (hoy solo texto).

**Panel**

17. `apps/panel/src/panel/VersionesApps.tsx`: tabla de conductores por versión, conectados, pendiente y hora, casilla «crítica» con motivo, confirmación con el número de afectados. Actualizar la guía interna `ayudaInterna/versionesApps.ts` y sus capturas.

**Publicación**

18. `scripts/tiendas/publicar-google-play.mjs`: admitir `inAppUpdatePriority` (5 solo en la crítica). Opcional: la mínima de la base sigue siendo la que manda.

**Candados:** actualizar C-VERSION-SOLA, C-MINIMA-CON-AVISO y C-ACTUALIZAR-OBLIGATORIO. La frase de CLAUDE.md sobre la versión obligatoria no la cambia un agente.

**No se toca:** rutas del viaje en curso, C-SENAL-NO-DESCONECTA, C-PLAY-NO-CANCELAR, la subida al 100 %, el umbral de tres, iPhone sin mínima de Google Play.

**iPhone:** `appStoreDe` devuelve null, así que en TestFlight no hay aviso. Mientras no esté en el App Store: recordar activar actualizaciones automáticas de TestFlight y no cortar. Con ficha pública: enlace a la App Store, con su propia mínima y solo cuando la cabecera mande número de compilación (C-VERSION-MINIMA-POR-PLATAFORMA). Vigilar el vencimiento de 90 días.

### 5.2 Biblioteca

**Seguir con el módulo propio `@tumbite/actualizar-play`** (Play Core `app-update:2.1.0`, el que documenta Google) y ampliarlo.

| Opción (npm, 26 dic)                   | Motivo para no usarla                                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `expo-in-app-updates` 0.14.0           | Pide Expo SDK 58 y RN 0.88; Driver está en SDK 57 y RN 0.86.3. La 0.12 es para SDK 56                 |
| `sp-react-native-in-app-updates` 2.0.0 | Soporta la arquitectura nueva, pero pide `react-native-device-info` o un reemplazo con alias de Babel |
| `react-native-in-app-updates` 0.3.2    | No se evaluó a fondo [NV]; paquete joven                                                              |

Riesgos del módulo propio: el mantenimiento es nuestro; solo se prueba con una versión firmada desde Play; reiniciar detiene un momento el rastreo en segundo plano (comprobar que vuelve [NV]); llega solo a quien instale la compilación que lo traiga. Para las anteriores queda la tienda y «Prompt users to update».

## 6. Pruebas de aceptación (primero en rojo)

Servidor:

1. Rutina: conductor conectado antes de `minima_desde` con versión vieja recibe la oferta de viaje y de pedido.
2. Rutina: ese conductor enciende otro servicio o reintenta conectar y no recibe 426.
3. Rutina: se desconecta, intenta conectar y recibe 426; con versión al día, 200.
4. Rutina: pasado el tope de gracia sale del reparto.
5. Crítica: conectado y viejo no recibe ofertas nuevas; el viaje en curso llega hasta el cobro.
6. El reloj nunca marca una mínima como crítica.
7. Poner una mínima que afecta conectados exige confirmación y dice cuántos.
8. `APP_VERSION_MINIMA` no corta los pasos de un viaje en curso.
9. Repetición del 25 dic: 22 conectados, 9 al día, pasa el plazo y la mitad actualiza: los conectados viejos siguen recibiendo.
10. Las cifras del panel por versión coinciden con datos sembrados.

App y compartido:

11. Rutina y conectado: nunca pantalla que no se cierra; botón visible.
12. Rutina, desconectado, sin trabajo y Play la ofrece: pantalla antes de conectarse.
13. Sin red o sin saber: no bloquea.
14. Con oferta sonando o viaje: ni pantalla ni reinicio.
15. «Actualizar» de la tarjeta llama a la flexible; si no hay, abre la tienda.
16. Cancelar en Play no relanza la pantalla en bucle.

En teléfono Android, con dos compilaciones por Play (prueba interna): flexible de punta a punta, inmediata interrumpida y reanudada, y tras reiniciar el conductor vuelve a recibir ofertas con la app en segundo plano. Guía interna y guía de Driver en Docs (español e inglés) con capturas.
