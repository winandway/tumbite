# Ficha: página pública de estado (status page) — 15 dic 2026

Función: página pública de estado de Divoox en `https://divoox.com/status` (inglés) y `/es/estado` (español).
Todos los países (la página es global; los componentes no se separan por país).
Investigador: puesto Investigador. Sin commit.

## 1. Referencias

| Referencia              | Dirección                                                           | Resultado                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub Status           | https://www.githubstatus.com/ (+ /history, /incidents/3frb6d8ttxj6) | Existe. Atlassian Statuspage, diseño clásico.                                                                                               |
| Cloudflare Status       | https://www.cloudflarestatus.com/                                   | Existe. Diseño nuevo de Statuspage, con zona horaria elegible.                                                                              |
| DoorDash Status         | https://www.doordashstatus.com/                                     | Existe. `status.doordash.com` NO resuelve (apunta a un servidor de AWS sin respuesta); la página real es `doordashstatus.com` (Statuspage). |
| Uber                    | `status.uber.com`                                                   | NO resuelve (error de DNS). No se encontró página pública de estado de Uber. [NV]                                                           |
| `status.cloudflare.com` |                                                                     | No resuelve; la dirección real es `cloudflarestatus.com`.                                                                                   |

## 2. Evidencia y límites

- Se usó REA (`capture_browser_scenario`, Chrome sin cabeza, perfil temporal vacío, zona UTC, inglés) como visitante anónimo.
  No se usaron cuentas, no se escribió en ningún formulario (el formulario de suscripción por correo/SMS se abrió pero NO se llenó; tiene reCAPTCHA y no se tocó), no se saltó ninguna verificación y no se capturó tráfico ajeno más allá de lo que carga la propia página pública.
- Las rutas `/api/v2/*.json` de Statuspage son públicas y documentadas por Cloudflare (`/api`); se leyeron con `curl` como visitante, una vez cada una.
- Límite: REA no tiene acción de «pasar el ratón»; los tooltips por día de GitHub y DoorDash NO se pudieron capturar. Lo que sí se vio: el texto de las barras en el árbol de accesibilidad y, en Cloudflare, el texto de cada día con incidente. El contenido del tooltip de GitHub queda como [INF].
- Paquete de evidencia: `docs/investigaciones-rea/evidencia-rea-pagina-estado-2026-12-15.json`
  sha256 `b83f29f8a6e68a563db6215e964472f517f65dc36ec6346131420d36b533b076` (6 registros).
- Capturas (carpeta `docs/investigaciones-rea/capturas-estado-2026-12-15/`):

| Archivo                          | sha256                                                           | Evidencia REA                                                       |
| -------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| github-portada.png               | 22d09a14e37e24d0168ec819cdb2c90108c6677a8edc3aa3959723c77557477e | ev_169b6aba979f5db7174708a979db86de85bd8e86971dbf6aa43d0cbe7d8590e2 |
| github-incidente-suscripcion.png | 47b0438a7b6013141eed1d022c60a01534b322956e3674fd2f3c993b94167721 | ev_a2648f7a586332412bcf6a0597f6b337fe550c31dd34adb13f35242bbb29a8a0 |
| cloudflare-portada.png           | 643763d38b3ffca8aefd0b98f698b7aeb86b82b9e91b71340f8fc3b5185c18a0 | ev_81bd46f4c9bd2a8f5b50f122d30e4dc59977991a2e28859ca56563ce45bc0ade |
| cloudflare-servicios.png         | 3dcd68f07166ad61f3baa8217d96344b864e808225a8d75925f8d95c60635d80 | ev_e04db7c3c80928b65140b094bdacde6e435f148d8a2d11d284974987c0732832 |
| doordash-portada.png             | fbb137c4bbc67d5cc0bfc02fdf7237a5d2ef8badabb8b9713831b1a6eedb07b3 | ev_058a713dab4f1be2076343665796353bc419598440a26d528f86be72ec608567 |

### Hallazgos

**Franja general**

- [REA ev_169b…] GitHub: franja verde ancha con palomita y el texto «All Systems Operational»; verde aproximado `#28a745` (hoja de estilos propia de GitHub) [OBS].
- [REA ev_058a…] DoorDash: mismo texto «All Systems Operational», subtítulo «Uptime over the past 90 days.» y enlace «View historical uptime.» a `/uptime`.
- [REA ev_81bd…] Cloudflare (diseño nuevo): no hay franja de color; tarjeta gris clara con ícono de palomita y el título «No major incidents», más «We're not aware of any widespread severe incidents affecting Cloudflare services. 2 issues affecting some services are listed below.» Debajo: «2 Active issues» y «Active maintenance». Cuando hay problemas menores NO baja a rojo: dice que no hay incidentes graves y lista los problemas. [REA]
- [DOC] `status.json` trae `indicator`: `none | minor | major | critical` y `description`, p. ej. «All Systems Operational». GitHub, DoorDash lo devuelven así [OBS: curl]. Cloudflare documenta que el indicador es una mezcla de todos los servicios.
- [OBS] Colores del indicador en la hoja clásica de Statuspage: none `#2ecc71` (verde), minor `#f1c40f` (amarillo), major `#e67e22` (naranja), critical `#e74c3c` (rojo), mantenimiento `#3498db` (azul).

**Componentes y estados** [DOC + OBS curl a `/api/v2/components.json`]

- Textos exactos en la API (valor interno): `operational`, `degraded_performance`, `partial_outage`, `major_outage`, `under_maintenance`.
- Textos exactos en pantalla (clásico): «Operational», «Degraded Performance», «Partial Outage», «Major Outage», «Under Maintenance». En el botón de GitHub y DoorDash se ve «Operational» [REA].
- Cloudflare (diseño nuevo) agrupa en filtros: «Operational 130», «Degraded 3», «Offline 0», «Maintenance 0», con buscador «Search services» y secciones plegables («CDN & Performance», «10 services») [REA ev_e04d…].
- GitHub: 11 componentes planos con su descripción en un «?» (p. ej. «Git Operations», «Webhooks», «API Requests», «Issues», «Pull Requests», «Actions», «Packages», «Pages», «Copilot», «Codespaces»). DoorDash: 20 componentes, varios agrupados y plegables («Toggle Drive»). La API marca `group`, `group_id`, `showcase` y `only_show_if_degraded` (ocultar el componente mientras esté bien) [OBS].

**Barras de 90 días**

- [REA] GitHub: por componente, una fila de ~90 barritas verticales (una por día) con tres textos: «90 days ago», «99.99 % uptime», «Today». Debajo, «Normal» (leyenda del estado actual). Los días buenos son verde claro; los días con problema se ven como barras olivas/amarillas/naranjas (las vi en la captura, sin código exacto) [OBS visual].
- [REA] DoorDash: igual, «90 days ago … 100 % uptime … Today». Porcentaje con hasta 2 decimales («99.9 %», «100 %»).
- [REA] Cloudflare (nuevo): NO muestra porcentaje. Cada día con problema es un botón accesible con texto tipo «Oct 2, 2026: Critical incident — Cloudflare CDN experiencing increase in errors.» o «Oct 12, 2026: Issue — Cloudflare Network Performance Issues». Dos categorías: «Critical incident» e «Issue». Resumen: «90-day incident and issue history for CDN/Cache: 5 days with incidents or issues. Use arrow keys to review each day» o «… no days with incidents or issues».
- [INF] Al pasar el ratón sobre una barra de GitHub/DoorDash se abre un tooltip con la fecha y el estado de ese día (no verificado por falta de acción de hover en REA). [NV] su contenido exacto.
- [OBS] `/uptime_showcase` devuelve la forma `{components:{}, timelines:{}, values:[]}` (vacía para visitante anónimo; los datos van cargados en la página).

**Incidentes** [REA ev_a264… + OBS curl `/api/v2/incidents.json`]

- Estados exactos: «Investigating», «Identified», «Monitoring», «Resolved» (y «Postmortem» en la API de Cloudflare). Entre medias, GitHub usa «Update» como título de una actualización sin cambio de estado.
- Impacto (`impact`): `none`, `minor`, `major`, `critical`.
- Página de incidente de GitHub: título «Incident with Webhooks»; «Incident Report for GitHub»; actualizaciones en orden del más nuevo al más viejo, cada una con título de estado, texto, «Posted 2 days ago.» y fecha absoluta «Dec 13, 2026 - 21:00 UTC». Ejemplos de texto: «We are investigating reports of degraded performance for Webhooks»; «The degradation affecting Webhooks has been mitigated. We are monitoring to ensure stability.». La actualización de «Resolved» lleva el resumen posterior (qué pasó, cuánto duró, % de solicitudes afectadas, qué se hizo).
- Cloudflare incidente: cronología «Timeline» con estado, hora «Dec 14, 2026, 12:00 UTC» y texto; también «Refreshed just now» y «Last updated».
- Historial: GitHub `/history` (por mes; ver el archivo); DoorDash lista «Past Incidents» día por día, últimos 7 días incluso vacíos: «No incidents reported today.» / «No incidents reported.»; cada incidente: enlace con título, estado en negrita, texto y hora «Dec 9, 05:00 PST». Cloudflare: pestaña «History», filtros `?type=maintenance` y `?type=scheduled`, `?service=…`.

**Horas y zonas**

- GitHub: UTC fija (`time_zone: Etc/UTC` en la API), «Dec 13, 2026 - 21:00 UTC», más «Posted 2 days ago». [REA]
- DoorDash: Pacífico (`America/Los_Angeles`), «Dec 9, 05:00 PST». [REA/OBS]
- Cloudflare: selector «Time zone» con «Local time» (hora del visitante, «Showing local times») y opción UTC; la fecha lleva siempre la zona («Dec 15, 11:00 PM UTC»). Interruptor de tema claro/oscuro. [REA]

**Mantenimiento programado** [REA Cloudflare + OBS]

- Estados: «scheduled», «in_progress», «completed» (pantalla: «Scheduled», «In Progress», «Completed»). Textos: «Maintenance will begin soon as scheduled.» y «Scheduled maintenance is currently in progress. We will provide updates as necessary.»
- Ficha del mantenimiento: título, ID, «Started», «Scheduled end», línea de tiempo y «Affected locations». Botón «Subscribe to maintenance». Banda «Active maintenance» en la portada con «Until Dec 15, 11:00 PM UTC». GitHub tiene 34 mantenimientos históricos (Codespaces, etc.), todos `completed`.

**Suscripción** [REA ev_a264…]

- GitHub abre un diálogo «Subscribe to updates» con pestañas: «Subscribe via email» (correo + código de un solo uso «Enter OTP», reCAPTCHA), «Subscribe via SMS» (lista de códigos de país), «Subscribe via slack», «Subscribe via webhook», «Contact support», «Subscribe via RSS» (enlaces «Atom Feed» `/history.atom` y «RSS Feed» `/history.rss`).
- Los textos de aviso: correo «creates, updates or resolves an incident»; SMS «creates or resolves an incident» (sin las actualizaciones intermedias).
- Cloudflare: botón azul «Subscribe to updates», página «Notifications» (`/docs/notifications`), «RSS Feeds» y «Status API».

**API pública JSON** [OBS curl + DOC `/api` de Cloudflare]

- Sin autenticación: `/api/v2/summary.json`, `status.json`, `components.json`, `incidents.json` (50 más recientes), `incidents/unresolved.json`, `scheduled-maintenances.json` (y `/upcoming`, `/active`).
- Forma de `summary.json`: `{page{id,name,url,time_zone,updated_at}, status{indicator,description}, components[{id,name,status,created_at,updated_at,position,description,showcase,group_id,group,only_show_if_degraded}], incidents[], scheduled_maintenances[]}`. Cada incidente: `{id,name,status,impact,created_at,resolved_at,shortlink,incident_updates[{status,body,created_at,display_at,affected_components[{code,name,old_status,new_status}]}]}`.
- Cloudflare pide un `User-Agent` identificable y que se use la API y no se raspe el HTML; también ofrece la página como Markdown con `Accept: text/markdown`.

## 3. Diagramas

### Estados del incidente

```mermaid
stateDiagram-v2
    [*] --> Investigando: se crea (Investigating)
    Investigando --> Identificado: causa encontrada (Identified)
    Investigando --> Vigilando: arreglado sin identificar (Monitoring)
    Identificado --> Vigilando: arreglo aplicado (Monitoring)
    Vigilando --> Identificado: reaparece
    Investigando --> Resuelto: falsa alarma / ya ok (Resolved)
    Identificado --> Resuelto
    Vigilando --> Resuelto: estable (Resolved)
    Resuelto --> [*]
    note right of Resuelto: en Resuelto va el resumen final
```

### Estados del mantenimiento

```mermaid
stateDiagram-v2
    [*] --> Programado
    Programado --> EnCurso: llega la hora de inicio
    EnCurso --> Completado: llega la hora de fin
    Completado --> [*]
```

### Franja general (el peor componente manda)

```mermaid
flowchart TD
    C[Estado de cada componente] --> P{Peor estado}
    P -->|todos operational| V["Verde: All Systems Operational"]
    P -->|degraded_performance| A["Amarillo: Partial/Degraded"]
    P -->|partial_outage| N["Naranja: Partial Outage"]
    P -->|major_outage| R["Rojo: Major Outage"]
    P -->|under_maintenance| Z["Azul: Under Maintenance"]
```

[INF] La regla «el peor estado manda» es la usual en Statuspage; Cloudflare documenta que su indicador es «blended».

## 4. Comparación con Divoox

| Tema           | Grandes                                                   | Divoox hoy               | Brecha                                              |
| -------------- | --------------------------------------------------------- | ------------------------ | --------------------------------------------------- |
| Página pública | GitHub, Cloudflare, DoorDash sí; Uber no encontrada       | No existe                | Crear `/status` y `/es/estado`                      |
| Estado interno | Sistemas propios, no públicos                             | Canario interno privado  | Publicar solo un resumen, nunca detalles internos   |
| Barras 90 días | 90 barras por componente, % de disponibilidad             | No hay histórico público | Guardar un punto de estado por componente y por día |
| Incidentes     | 4 estados, actualizaciones con hora                       | No hay                   | Crear tabla de incidentes y actualizaciones         |
| Mantenimiento  | scheduled/in progress/completed                           | No hay                   | Crear                                               |
| Suscripción    | Correo, SMS, RSS/Atom, webhook                            | No hay                   | RSS/Atom y correo (el resto después)                |
| API JSON       | `/api/v2/summary.json`                                    | No hay                   | Ofrecer una igual por compatibilidad                |
| Zona horaria   | UTC (GitHub), Pacífico (DoorDash), local/UTC (Cloudflare) | n/a                      | Hora del visitante y UTC                            |

## 5. Decisión recomendada

Copiamos el estándar de Statuspage con el estilo de Cloudflare para la hora:

1. **Franja grande** arriba con el peor estado: verde «Todos los sistemas operativos» / «All Systems Operational»; degradación en amarillo; caída parcial en naranja; caída total en rojo; mantenimiento en azul. En una caída el texto dice qué componentes están afectados.
2. **Seis componentes públicos**: App de clientes, Driver, Restaurantes/Merchant, Pagos, Web y paneles, Notificaciones. Estados con los cinco textos: Operativo, Rendimiento degradado, Caída parcial, Caída total, En mantenimiento (inglés: Operational, Degraded Performance, Partial Outage, Major Outage, Under Maintenance). Cada uno con su «?» descriptivo.
3. **Barras de 90 días** por componente, con «Hace 90 días / % de disponibilidad / Hoy» y una leyenda de colores; tooltip por día con fecha, estado y, si hubo, el título del incidente. Además texto accesible por día (botón con el texto, como Cloudflare).
4. **Incidentes** con Investigando / Identificado / Vigilando / Resuelto; cada actualización con hora; el resumen final en «Resuelto». Impacto: ninguno, menor, mayor, crítico. Página por incidente.
5. **Historial** por fecha: últimos días siempre visibles con «Sin incidentes».
6. **Mantenimiento programado**: Programado / En curso / Completado, con inicio y fin previstos.
7. **Hora**: la del visitante, con «UTC» siempre visible y un selector «Hora local / UTC» como Cloudflare.
8. **Suscripción**: RSS/Atom y API JSON compatible con Statuspage (`/api/v2/summary.json`, `status.json`, `components.json`, `incidents.json`). Correo con código de un solo uso en una segunda entrega (con Cloudflare Turnstile). SMS y webhook no en esta primera entrega (SMS cuesta dinero: lo decide Richard).
9. Cada país NO tiene página aparte: una sola global. Se muestra solo lo terminado (nada de «pronto»). Español e inglés con las mismas barras y datos; los ejemplos de textos en inglés usan casos de Estados Unidos.
10. Seguridad: la página solo publica el estado de los seis componentes y los textos que el equipo escribe. Nunca nombres de proveedores internos, claves, direcciones ni datos de clientes. Se actualiza desde el canario pero un humano publica los incidentes.

## 6. Pruebas de aceptación

1. Con todos los componentes sanos, la franja dice «All Systems Operational» / «Todos los sistemas operativos» en verde.
2. Un componente en `degraded_performance` cambia la franja a amarillo y marca ese componente; en `major_outage`, a rojo.
3. Hay exactamente seis componentes con esos nombres en ambos idiomas.
4. Cada componente muestra 90 barras (una por día), «Hace 90 días» y «Hoy», con porcentaje de disponibilidad; un día con caída se ve con el color de su gravedad y su tooltip trae fecha, estado y título.
5. Un incidente nuevo aparece en «Investigando» con hora; al avanzar pasa por «Identificado», «Vigilando» y «Resuelto»; el orden de las actualizaciones es del más nuevo al más viejo; «Resuelto» lleva resumen.
6. Un mantenimiento programado aparece como «Programado», cambia a «En curso» y a «Completado» solo.
7. Las horas aparecen en la zona del visitante y con «UTC» a la vista; un selector cambia entre las dos.
8. `/api/v2/summary.json` y `status.json` devuelven la forma de Statuspage (indicator `none|minor|major|critical`).
9. RSS/Atom lista los incidentes.
10. Sin datos internos: una prueba busca nombres de proveedores, claves y rutas internas en la salida (debe salir vacía).
11. Accesible: cada barra/día es alcanzable con teclado y tiene texto; funciona a 375 px; no hay «Pronto».
12. Rendimiento: la página se sirve en caché de unos 60 segundos y no escribe en la base solo por mirar.

## 7. Resumen de etiquetas

[REA] páginas capturadas con REA (hashes arriba). [OBS] curl a las rutas públicas de la API y hojas de estilo públicas. [DOC] documentación pública `/api` de Cloudflare. [INF] contenido del tooltip y regla del peor estado. [NV] página de estado de Uber (no se encontró) y el tooltip exacto de GitHub/DoorDash.
