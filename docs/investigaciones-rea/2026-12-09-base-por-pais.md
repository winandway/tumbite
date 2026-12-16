# Base de datos por país (celdas): investigación y decisión

**Fecha:** 9 dic 2026 · **Rama:** `claude/fase-base-por-pais-2f2203` · **Quién pidió:** Richard, por Gerencia
(preparar Divoox para 60 mil usuarios en Carabobo y un millón en el país). · **País:** todos (Venezuela y
EE. UU. primero). · **Candado:** C-BASE-POR-PAIS.

**Actualización del 9 dic (tarde): la celda pasa a ser el ESTADO en Venezuela; ver §7, que manda sobre §5.3 y §5.4.**

Plan acordado, en orden: (1) base por país y caché, (2) tope de tamaño de las apps, (3) subdominios.
Esta ficha cubre el paso 1. El paso 3 encaja con él: el subdominio de cada país (`us.divoox.com`) ya
es una de las señales del enrutador.

## 1. Referencia estudiada

| Referencia                   | Qué se estudió                                                    | Por qué                                                      |
| ---------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------ |
| Uber                         | Docstore, Schemaless, replicación entre centros, caché CacheFront | El más grande de transporte; su caché de lecturas es pública |
| DoorDash                     | Tráfico por celdas, salida de una sola Postgres, caché en capas   | El estándar de reparto; ya pasó por «una sola base se cae»   |
| Rappi                        | Operación por país                                                | El grande de Latinoamérica                                   |
| AWS (documento de celdas)    | Qué es una celda, el enrutador delgado, plano de control          | Es la definición pública del patrón                          |
| GitLab Cells                 | Directorio global, token que lleva su celda, celda «heredada»     | El ejemplo público más claro de migrar a celdas sin apagar   |
| Cloudflare D1 (nuestra base) | Límites, una escritura a la vez, réplicas de lectura              | Es lo que hay debajo de YaDominios Cloud                     |
| YaDominios Cloud             | Varias bases por sitio, cómo llegan al código                     | Es donde publicamos                                          |

No se usó REA sobre terceros (sus términos lo prohíben). Sobre lo nuestro no hizo falta: el mapa del
código sale del propio repositorio (`archivo:línea` abajo) y las cifras de la base de producción, de una
lectura directa (cero filas escritas, ver §2.6).

## 2. Evidencia y sus limitaciones

### 2.1 Cómo separan los grandes

- **[DOC]** Uber: Docstore tiene una capa de consultas sin estado que enruta y reparte (sharding); cada
  partición son tres nodos MySQL con Raft (15 feb 2024).
  https://www.uber.com/us/en/blog/how-uber-serves-over-40-million-reads-per-second-using-an-integrated-cache
- **[DOC]** Uber replica Schemaless entre centros de datos (Herb), asíncrono, para su arquitectura
  activa-activa (25 jul 2018). https://www.uber.com/en-PK/blog/herb-datacenter-replication
- **[DOC]** Uber: Kafka regional (se escribe en local) y agregado (réplica asíncrona); si una región cae,
  se lee de otra (21 dic 2020). https://www.uber.com/blog/kafka/
- **[NV]** Uber no publica si parte sus datos por ciudad o por país, ni dónde guarda los de Brasil, India
  o Europa. Lo público muestra separación por **centro de datos**, no por país.
- **[DOC]** DoorDash enruta su tráfico por **celdas**: cada celda tiene sus propios clústeres y un fallo
  queda dentro de su celda (23 ene 2024). https://www.infoq.com/news/2024/01/doordash-service-mesh
- **[DOC]** DoorDash pasó de **una sola** Aurora Postgres (un único primario de escritura) a CockroachDB,
  después de separar tablas en clústeres propios (identidad, por ejemplo). El 17 abr 2020 un pico de
  ~1,6 millones de consultas por segundo tumbó la base principal (28 nov 2023).
  https://www.cockroachlabs.com/blog/aurora-postgres-to-cockroachdb/
- **[NV]** Rappi: no hay fuente pública sobre bases separadas por país. La ficha de AWS dice que usa
  DocumentDB y opera en varios países de Latinoamérica, sin hablar de residencia.
  https://aws.amazon.com/solutions/case-studies/innovators/rappi
- **[DOC]** AWS: una **celda** es una copia completa e independiente del sistema que no comparte estado
  con otras; la carga se parte por una clave (cliente, país); un **enrutador** «lo más delgado posible»
  reparte y da un solo punto de entrada.
  https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
- **[DOC]** AWS: el plano de control crea, mueve y migra celdas; el plano de datos (enrutador y celdas)
  sigue funcionando aunque el de control se caiga.
  https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/control-plane-and-data-plane.html
- **[DOC]** GitLab Cells: un servicio global guarda a qué celda pertenece cada cosa; el enrutador lee un
  **token que lleva su celda dentro** y, si no puede decidir, manda a la **celda heredada** (la de
  siempre). https://docs.gitlab.com/development/cells/http_router/ (parte del diseño sigue en propuesta).
- **[DOC]** Slack trata cada zona de disponibilidad como una celda y la vacía bajando su peso a cero
  (22 ago 2023). https://slack.engineering/slacks-migration-to-a-cellular-architecture/

### 2.2 Caché de lecturas calientes

- **[DOC]** Uber CacheFront: caché lateral (Redis) dentro de la capa de consultas, encendible por tabla;
  invalida al escribir; TTL por defecto 5 minutos; más de 40 millones de lecturas por segundo, hasta
  99 % de aciertos. https://www.uber.com/us/en/blog/how-uber-serves-over-40-million-reads-per-second-using-an-integrated-cache
  y su segunda parte (150 millones de filas por segundo, 26 ago 2025):
  https://www.uber.com/us/en/blog/how-uber-serves-over-150-million-reads/
- **[DOC]** DoorDash: caché en tres capas (por petición, local por proceso, compartida), cada una
  encendible y con su TTL en caliente (28 oct 2023). https://www.infoq.com/news/2023/10/doordash-multilayered-cache/

### 2.3 Nuestra base (Cloudflare D1 debajo de YaDominios Cloud)

- **[DOC]** Cada base D1 procesa **una consulta a la vez**: con consultas de 1 ms, el techo es ~1.000
  consultas por segundo; con 100 ms, 10. Tope de **10 GB por base**, que no se puede subir. D1 está
  pensado para «muchas bases pequeñas» (hasta 100.000 por cuenta incluidas).
  https://developers.cloudflare.com/d1/platform/limits/
- **[DOC]** D1 tiene réplicas de lectura globales, pero solo con la API de sesiones (`withSession`); sin
  ella todo va al primario. https://developers.cloudflare.com/d1/best-practices/read-replication/
- **[OBS]** Nuestra base de producción responde desde Chicago (`served_by_region: ENAM`, `ORD`):
  Venezuela y Michigan comparten el mismo primario hoy.

### 2.4 Qué permite YaDominios Cloud

- **[DOC]** Un sitio puede tener **varias bases**: se crean en el panel (YaDominios Cloud → sitio →
  Base de datos) y llegan al código con su nombre (`env.DB_US`, `env.DB_VE`); `env.DB` (la principal)
  siempre está. Nombre en MAYÚSCULAS, letras, números y guion bajo. Después de crear una base **hay que
  volver a publicar** el sitio. Cuántas caben depende del plan; el panel dice cuántas lleva.
  https://yadominios.com/docs/base-de-datos-y-archivos
- **[DOC]** La API de consultas de afuera acepta `"base": "DB_US"`; sin ese campo usa la principal.
- **[NV]** Si `schema.sql` se aplica también a las bases extra en cada publicación. La documentación
  dice «contra la base del sitio». **No hace falta:** el servidor ya crea y migra sus tablas al primer
  pedido (`asegurarEsquema`, `apps/servidor/src/esquema.ts:1240`), y con esta rama lo hace **en cada
  celda** por separado (§5).
- **[NV]** Cuántas bases admite el plan actual del sitio `tumbite`. Lo dice el panel; Gerencia lo
  confirma al crear la primera.

### 2.5 Ley

- **[DOC]** Estados Unidos no exige en general guardar los datos dentro del país (hay excepciones
  sectoriales que no nos tocan). https://chambers.com/practice-guides/guides/data-protection-privacy-2026/usa/law-and-practice
- **[NV]** Venezuela: no se halló una norma pública que obligue a una empresa privada a guardar los
  datos dentro del país. Lo revisa un abogado antes de afirmarlo. Hoy los datos de los dos países ya
  viven en Chicago; esta separación no cambia eso.

### 2.6 Lo nuestro, medido hoy (producción, solo lectura)

Lectura del 9 dic 2026 a la base `site-tumbite-db` (`rows_written: 0`):

| Dato                                    | Cifra                                               |
| --------------------------------------- | --------------------------------------------------- |
| Tamaño de la base                       | 21,8 MB (techo de D1: 10 GB)                        |
| Tablas                                  | 387 en `schema.sql`                                 |
| Cuentas                                 | 1.031: 932 de Venezuela, 62 de EE. UU., 37 sin país |
| Zonas                                   | 18 de Venezuela, 6 de EE. UU.                       |
| Viajes / pedidos / operaciones          | 167 / 47 / 167                                      |
| Conductores (`repartidores`)            | 230                                                 |
| Asientos del libro de dinero            | 653                                                 |
| Sesiones abiertas                       | 1.240                                               |
| Filas escritas el 8 dic (alarma diaria) | **78.416** (tope interno: 10.000)                   |

De esas 78.416 escrituras, el GPS es la mayor parte: 20.688 altas y 7.402 bajas de
`ubicaciones_recientes` y 18.452 cambios de `repartidores` (la posición del conductor). Eso va al Worker
de tiempo real aparte (otra sesión). **Separar por país no baja el total**: Venezuela es el 93 % de las
cuentas. Lo que baja las escrituras es sacar el GPS, que mirar no escriba y la caché (§5.5). Lo que da
la celda es otra cosa: que el techo de una base (una escritura a la vez, 10 GB) sea **por país**, que un
fallo o una carga de Venezuela no frene a EE. UU., y poder partir Venezuela por estados después.

### 2.7 Lo que no se pudo verificar

- Cómo parten por país Uber y Rappi por dentro ([NV]: no lo publican).
- Si la «celda global» de DoorDash existe tal cual (la fuente no se pudo leer).
- El plan de YaDominios del sitio y si `schema.sql` corre en las bases extra (ver §2.4).

## 3. Diagrama técnico

### 3.1 Componentes

```mermaid
flowchart LR
  A["Apps y web"] -->|"token «us.…» · subdominio us. · cabecera de pruebas"| E["Entrada del servidor<br/>celdas.ts (enrutador) [INF→código]"]
  E -->|"VE y países sin celda propia"| P[("DB · principal<br/>Venezuela + directorio + equipo<br/>(celda heredada, como GitLab) [DOC]")]
  E -->|"US, si la celda está encendida"| U[("DB_US · celda EE. UU.<br/>esquema completo [DOC AWS: celda completa]")]
  E -.->|"fase 4"| V[("DB_VE · celda Venezuela")]
  E -.->|"más adelante"| C[("DB_VE_CARABOBO …<br/>por estado si una base se llena")]
  subgraph App["app Hono (las 1.372 llamadas a base(c) no cambian)"]
  end
  E --> App
```

### 3.2 Cómo se elige la celda (secuencia)

```mermaid
sequenceDiagram
  participant C as App
  participant E as Entrada (celdas.ts)
  participant H as App Hono
  participant B as Base de la celda
  C->>E: petición (token «us.XXXX»)
  E->>E: país = prefijo del token → subdominio → cabecera (solo pruebas) → principal
  alt país con celda encendida y su base conectada
    E->>H: env con DB = DB_US, CELDA = US
  else celda encendida pero sin base
    E-->>C: 503 (nunca se escribe un país en la base de otro)
  else país sin celda o celda apagada
    E->>H: env sin cambios (DB principal, lo de hoy)
  end
  H->>B: consultas de siempre (base(c) = c.env.DB)
```

### 3.3 Estados de la migración de un país

```mermaid
stateDiagram-v2
  [*] --> Apagada: código publicado, CELDAS_ENCENDIDAS sin el país
  Apagada --> EnPruebas: base creada en pruebas + encendida en pruebas
  EnPruebas --> Copiando: base creada en producción; copia de las cuentas del país
  Copiando --> Encendida: verificación igual fila por fila; CELDAS_ENCENDIDAS=US
  Encendida --> Apagada: vuelta atrás (se quita el país de la variable; la principal conserva su copia)
```

## 4. Comparación con Divoox

| Hallazgo de los grandes                                          | Divoox hoy (archivo:línea)                                                                                                                                                                                                                                                                  | Veredicto          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Una pieza única por donde pasa toda consulta (capa de consultas) | `base(c)` en `apps/servidor/src/sesion.ts:61`: 1.372 llamadas en 164 archivos; 120 usos directos de `c.env.DB`                                                                                                                                                                              | ✅                 |
| Enrutador delgado en la entrada                                  | Antes de esta rama no había: `apps/servidor/src/index.ts` exportaba la app tal cual. Ahora `celdas.ts`                                                                                                                                                                                      | ✅ (rama)          |
| Celda = copia completa del sistema                               | 387 tablas unidas por JOIN (`pedidos`↔`usuarios`↔`libro`…): partir tablas entre bases rompería los JOIN; la celda lleva el esquema entero                                                                                                                                                   | ✅ (decisión)      |
| Token que dice su celda                                          | `nuevoToken()` (`apps/servidor/src/cripto.ts:46`) es base64url sin punto: el prefijo «us.» no choca con ningún token viejo                                                                                                                                                                  | ✅ (rama)          |
| Celda heredada para lo que no se sabe                            | La base de siempre (`DB`) atiende todo lo que no tiene celda: Venezuela, Colombia, Perú, Paraguay                                                                                                                                                                                           | ✅                 |
| Directorio global (cuenta → celda) para entrar sin token         | No existe: el inicio de sesión busca el correo en `DB` (`apps/servidor/src/rutas/cuentas.ts`)                                                                                                                                                                                               | ❌ fase 2          |
| Estado del proceso separado por celda                            | `esquemaLista` y `estadoReparacion` eran uno por proceso (`esquema.ts:941`, `reparacionPais.ts:112`): la segunda celda nunca migraba                                                                                                                                                        | ✅ (rama)          |
| Cachés de datos en memoria separadas por celda                   | Algunas ya van por base (`puntos.ts:34`, `agentes.ts:1306`, `internacional/libro.ts:324`); otras por llave sin celda (`banners.ts:195-197`, `rutas/tarifasWeb.ts:87`, `gastosMeta.ts:30`, `lugaresPropios.ts:200`, `municipioDeZona.ts:16`, `destinoEnElPais.ts:17`, `segundoFactor.ts:27`) | 🟡 fase 2          |
| Respaldo y restauración por celda                                | `respaldarBase` copia solo `env.DB` a `respaldos/AAAA-MM-DD/` (`apps/servidor/src/respaldo.ts`)                                                                                                                                                                                             | ❌ fase 2          |
| Salud por celda                                                  | `/datos/salud` mira solo `DB` (`apps/servidor/src/app.ts:480`)                                                                                                                                                                                                                              | ❌ fase 2          |
| Panel del equipo que ve todas las celdas                         | El superadmin vive en `DB`; no lee `DB_US`                                                                                                                                                                                                                                                  | ❌ fase 2          |
| Caché lateral de lecturas calientes                              | Hay caché de página en el borde en lo público (`Cache-Control: s-maxage` en `app.ts` y `rutas/catalogo.ts`) y cachés en memoria con TTL                                                                                                                                                     | 🟡                 |
| Vista previa con las dos celdas                                  | Una sola base por rama (`scripts/vista-previa/reglas.mjs:71`). Ahora, con `VISTA_PREVIA_CELDAS=si`, una segunda `…-us`                                                                                                                                                                      | ✅ (rama, apagado) |

## 5. Decisión de implementación

### 5.1 El modelo: celdas completas, no tablas repartidas

Cada país tiene **su propia base con el esquema entero** (las 387 tablas), igual que la celda de AWS y
DoorDash. El mismo código atiende a todas: cambia solo cuál base recibe. Es la regla «cada país es su
propio sistema» llevada a los datos. Se descarta repartir tablas sueltas (pedidos en una base, cuentas
en otra): las consultas cruzan tablas con JOIN en todo el servidor y D1 no une bases distintas.

**Qué va por país (dentro de la celda):** todo lo operativo y todo lo que tiene dinero o personas:
cuentas (`usuarios`, `usuario_papeles`, `sesiones`, `dispositivos`), pedidos y viajes (`pedidos`,
`viajes`, `operaciones`, `ofertas`, `transiciones_*`), conductores (`repartidores`, `vehiculos`,
`conductor_documentos`, `habilitaciones`), saldos y dinero (`libro`, `saldo_cliente_*`, `recargas`,
`retiros`, `cuentas_cobro`, `ventas_saldo_*`, `cajaGerente`), ubicaciones (`ubicaciones_recientes`,
`lotes_ubicacion`), zonas y equipos (`zonas`, `gerentes_zona`, `equipos`), comercios (`restaurantes`,
`platos`, `catalogo_*`), Flex (`empresas`, `paquetes`, `rutas_flex`), tickets y Camila, avisos y
métricas (`avisos_enviados`, `rastro_cuenta`, `embudo_*`).

**Qué es global:**

| Global                                                                                      | Dónde vive                           | Cómo                                                                                    |
| ------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------- |
| Marca, colores, textos, idiomas                                                             | Código (`packages/compartido`)       | Ya es global: el mismo paquete en todas las celdas                                      |
| Catálogos de fábrica (`servicios`, `requisitos_def`, `servicio_vehiculos`, `versiones_app`) | Cada celda, sembrados por el código  | El servidor los siembra al migrar: mismo código = mismos datos; sin lecturas cruzadas   |
| Configuración de plataforma (`config` de claves globales)                                   | `DB` principal                       | Lo de cada país (tasas, compuertas, topes por moneda) ya va por país dentro de la celda |
| Directorio de cuentas (correo y celular → país)                                             | `DB` principal (tabla nueva, fase 2) | Una fila por cuenta, escrita una sola vez al crearla                                    |
| Equipo interno y sus permisos (`perfiles_internos`, `equipo_cuentas`, `accesos_sensibles`)  | `DB` principal                       | El superadmin es uno solo; en fase 2 lee las celdas                                     |

Al final del camino (fase 4) la principal queda solo como **global** y Venezuela pasa a `DB_VE`. Hasta
entonces la principal es la «celda heredada» (como GitLab): Venezuela y los países sin celda propia.

### 5.2 Cómo el servidor elige la base: una sola pieza

`apps/servidor/src/celdas.ts` envuelve la app en la entrada del Worker (`index.ts`). Por cada petición:

1. Lee el país en este orden: **prefijo del token** («us.…», el país donde vive la cuenta manda) →
   **subdominio** de dos letras (`us.divoox.com`, paso 3 del plan) → cabecera `x-divoox-celda`, **solo
   en el sitio de pruebas, la computadora y las vistas previas** (en producción se ignora).
2. Si el país tiene celda (`CELDAS`: hoy `US → DB_US`) y está en la variable `CELDAS_ENCENDIDAS`, le pasa
   a la app una copia del `env` con `DB = DB_US` y `CELDA = US`. Las 1.372 llamadas a `base(c)` y los 120
   `c.env.DB` reciben la base de su país sin cambiar una línea.
3. Si la celda está encendida y su base no está conectada: **503**. Nunca se escribe un país en la base
   de otro.
4. Si el país no tiene celda, o no está encendida: todo sigue como hoy, en `DB`.

Las sesiones nuevas de una celda llevan su prefijo («us.» + token). Una sesión vieja, sin prefijo, va a
la principal, como siempre.

**Interruptor:** `CELDAS_ENCENDIDAS` (variable del panel). Vacía = producción idéntica a hoy. Volver
atrás es quitar el país de la variable.

**Estado del proceso por celda:** la migración del esquema (`asegurarEsquema`), la reparación de países
(`repararCuentasDePaisUnaVez`) y el candado de la vista previa ahora llevan la cuenta **por celda**. Antes
eran una sola marca por proceso: la segunda base nunca habría creado sus tablas.

### 5.3 Nombres exactos que hacen falta (Gerencia se los pide a Richard)

Esta rama **no crea nada en la nube**. Para encender:

| Dónde                                                    | Nombre exacto                               | Para qué                                                                                                                                | Quién                                 |
| -------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| YaDominios, sitio `tumbite-pruebas` → Base de datos      | base **`DB_US`**                            | Celda de EE. UU. en el sitio de pruebas                                                                                                 | Richard (o Gerencia con su sí)        |
| YaDominios, sitio `tumbite-pruebas` → Variables          | **`CELDAS_ENCENDIDAS`** = `US`              | Encender la celda en pruebas                                                                                                            | Igual; después, volver a publicar     |
| GitHub, variable del repositorio                         | **`VISTA_PREVIA_CELDAS`** = `si`            | Que cada vista previa abra también su base `divoox-preview-<rama>-us` (una D1 más por rama, en la cuenta windoce1, borrada con la rama) | Richard o Gerencia                    |
| YaDominios, sitio `tumbite` (producción) → Base de datos | base **`DB_US`**                            | Celda de EE. UU. en producción (fase 3)                                                                                                 | Richard, cuando pruebas esté en verde |
| YaDominios, sitio `tumbite` → Variables                  | **`CELDAS_ENCENDIDAS`** = `US`              | Encenderla, después de copiar las cuentas                                                                                               | Richard, fase 3                       |
| Más adelante                                             | `DB_VE` (fase 4), `DB_CO`, `DB_PE`, `DB_PY` | Un país por base; Venezuela por estados si una base pasa de ~5 GB o del techo de escrituras                                             | Richard                               |

### 5.4 Plan de migración por fases, sin apagar producción

| Fase          | Qué                                                                                                                                                                                                                                                                                                                              | Producción                                                     | Vuelta atrás                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 0 (esta rama) | Enrutador, token con celda, estado por celda, candado. Vista previa con `DB_US` detrás de `VISTA_PREVIA_CELDAS`.                                                                                                                                                                                                                 | Sin cambios: `CELDAS_ENCENDIDAS` no existe                     | No hace falta                                                                               |
| 1             | Pruebas: crear `DB_US` y encender `US` en `tumbite-pruebas`. Guion que crea una cuenta de EE. UU. por la celda y comprueba que no aparece en `DB`.                                                                                                                                                                               | Sin cambios                                                    | Quitar la variable en pruebas                                                               |
| 2             | Directorio global (correo/celular → país) para entrar y registrarse sin cabecera; respaldo por celda (`respaldos/US/AAAA-MM-DD/`) y su prueba de restauración aislada; salud por celda; superadmin que lee las celdas; cachés en memoria por celda.                                                                              | Código publicado, celdas apagadas                              | Igual                                                                                       |
| 3             | Producción, EE. UU.: crear `DB_US`; respaldo completo antes; copiar las 62 cuentas de EE. UU. con todo lo suyo (tabla por tabla, en el orden de `restaurarDesdeRespaldo`, llaves diferidas); verificar filas y saldos del libro iguales por cuenta; encender `US`. Las sesiones viejas de esas cuentas vuelven a entrar una vez. | Corte de ~1 minuto solo para EE. UU. (iniciar sesión otra vez) | Quitar `US` de la variable: la principal conserva sus filas 30 días; se borran solo después |
| 4             | `DB_VE` aparte de la global; después Venezuela por estado (Carabobo primero) si una base se acerca a 5 GB o al techo de una escritura a la vez.                                                                                                                                                                                  | Igual que la fase 3, por país                                  | Igual                                                                                       |

Antes de la fase 3 se lee `CANDADOS.md` y `docs/RESTAURAR-RESPALDO.md`. Producción sigue sin ruta de
restaurar (por diseño); la copia de la fase 3 se ensaya primero en el sitio de pruebas con los mismos
archivos (paso 4 de `RESTAURAR-RESPALDO.md`).

### 5.5 Caché: que mirar no escriba y que leer no golpee la base

Como Uber (caché lateral con TTL corto) y DoorDash (capas por petición, por proceso y compartida):

1. **Página pública en el borde:** toda respuesta pública sin cookie lleva
   `Cache-Control: public, s-maxage=…, stale-while-revalidate=…` (ya lo usan `app.ts` y
   `rutas/catalogo.ts`; falta en el resto de `/datos/publico/*`). YaDominios la guarda hasta una hora y
   la descarta al publicar. Diagnóstico: cabecera `x-yad-cache`.
2. **Memoria del proceso, por celda:** lecturas calientes de configuración (tasas, servicios abiertos,
   banners, tarifas) con TTL de 30 a 60 s, guardadas con la base como llave (`WeakMap<D1Database, …>`,
   el patrón que ya usan `puntos.ts:34` y `agentes.ts:1306`). Así una celda nunca ve la caché de otra.
3. **Mirar no escribe:** ninguna lectura deja fila (la sesión ya escribe una vez al día como mucho,
   `sesion.ts`, C-SESION-SE-RENUEVA). Lo que hoy escribe por mirar (contadores, rastros) se junta en
   lotes o se va al Worker de tiempo real.
4. **Réplicas de lectura de D1** (API de sesiones): se evalúan cuando YaDominios las ofrezca; no se
   construye sobre lo que la plataforma no da hoy.

### 5.6 Riesgos y lo que NO se toca

- Una consulta que hoy cruza países (el superadmin, reportes globales, Camila del equipo) solo verá la
  principal mientras la celda de EE. UU. esté encendida, hasta la fase 2. Por eso producción no se
  enciende antes.
- Un enlace o pase web sin token (recuperar clave, enlaces de WhatsApp) cae en la principal hasta que
  exista el directorio (fase 2).
- No se toca: `C-VISTA-PREVIA-RAMA` (la vista previa sigue exigiendo su marca, ahora en cada celda),
  `NO_SE_RESPALDAN`, la prueba `restauracionAislada.test.ts`, `C-SESION-SE-RENUEVA`.

## 6. Pruebas de aceptación

| Criterio                                                                                         | Prueba (en rojo primero)                            |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Un token «us.» con la celda encendida llega a `DB_US` y jamás a `DB`                             | `apps/servidor/src/celdas.test.ts`                  |
| Celda encendida sin su base: 503, sin tocar ninguna base                                         | `celdas.test.ts`                                    |
| Celda apagada o país sin celda: la app recibe el `env` de siempre (producción idéntica)          | `celdas.test.ts`                                    |
| La cabecera de pruebas no sirve en producción                                                    | `celdas.test.ts`                                    |
| La segunda celda crea su esquema aunque la primera ya esté lista                                 | `celdas.test.ts` (con el servidor real y dos bases) |
| Una cuenta creada en la celda de EE. UU. no existe en la principal, y su sesión lleva «us.»      | `celdas.test.ts` (registro real por la app)         |
| La vista previa con celdas exige la marca también en `…-us`; el guion nunca usa bases prohibidas | `apps/servidor/src/vistaPreviaGuion.test.ts`        |
| Pruebas (fase 1): guion contra `tumbite-pruebas` con `DB_US`                                     | Pendiente de la base (§5.3)                         |

Candado: **C-BASE-POR-PAIS** en `CANDADOS.md`.

## 7. Por estado (orden de Richard del 9 dic 2026, tarde)

> Sus palabras, por Gerencia: _«Vamos a crear una base de datos por estado. Vamos a hacerlo más serio.
> Ahorita que podemos hacerlo»_. Ese mismo día producción respondió «overloaded» por una pantalla que
> consultaba persona por persona (`/agent/team`; su arreglo va en `fase-emergencia-agent-team`).

Esta sección **manda sobre §5.3 y §5.4** (nombres y fases). El enrutador de §5.2 se mantiene: la celda
deja de ser solo un país y pasa a ser **un estado** (Venezuela) o **un país** (EE. UU.).

### 7.1 El mapa de celdas

| Celda (código) | Base             | Qué vive ahí                                                                                                                  |
| -------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `VE-MER`       | `DB_VE_MERIDA`   | El Vigía, Tucaní y Nueva Bolivia                                                                                              |
| `VE-BOL`       | `DB_VE_BOLIVAR`  | Las 11 zonas de Bolívar (Ciudad Guayana, Upata, Ciudad Bolívar…)                                                              |
| `VE-ARA`       | `DB_VE_ARAGUA`   | Maracay                                                                                                                       |
| `VE-CAR`       | `DB_VE_CARABOBO` | Valencia                                                                                                                      |
| `US`           | `DB_US`          | Todo EE. UU. (Novi, Miami, Huntsville…); se parte por estado cuando pase de ~5 GB                                             |
| central        | `DB` (la de hoy) | Directorio, equipo interno, configuración global, reportes; y, hasta tener base, Agua Blanca (Portuguesa) y Caja Seca (Zulia) |

**La celda la decide la zona: zona → estado → base.** Vive en código, en una sola pieza
(`celdaDeZona` en `apps/servidor/src/celdas.ts`), sin leer la base en cada petición: las zonas nuevas
llevan su estado en el id (`VE-MER-ELVIGIA`, `VE-BOL-UPATA`) y las viejas que no lo traen están anotadas
una por una (`VE-NUEVABOLIVIA` → Mérida). Agua Blanca y Caja Seca siguen en la central hasta que
Portuguesa y Zulia tengan base.

- **El viaje o el pedido vive en el estado donde empieza** (la zona de recogida).
- **La cuenta y su saldo viven en su estado de origen** (la zona donde se registró). El directorio
  central guarda `cuenta → celda`, correo y celular, para entrar y para buscar.
- **El token lleva la celda** como prefijo: `vemer.…`, `vebol.…`, `us.…` (generaliza el «us.» de hoy).

### 7.2 Capacidad por estado (producción, 9 dic 2026, solo lectura)

| Celda   | Zonas | Cuentas hoy (clientes / conductores / comercios)                          | Operaciones (total / 8 dic) | GPS del 8 dic |
| ------- | ----- | ------------------------------------------------------------------------- | --------------------------- | ------------- |
| VE-BOL  | 11    | 765 (561 / 166 / 38)                                                      | 143 / 34                    | 15            |
| VE-MER  | 3     | 168 (65 / 82 / 21) + parte de las 11 sin estado                           | 46 / 1                      | 11            |
| VE-ARA  | 1     | 0 (Maracay recién abierta)                                                | 0 / 0                       | 0             |
| VE-CAR  | 1     | 0 (Valencia recién abierta; meta: 60 mil)                                 | 0 / 0                       | 0             |
| US      | 6     | 61 (25 / 31 / 5)                                                          | 5 / 0 (y 46 pedidos)        | 0             |
| central | —     | 80 sin zona (6 del equipo) + 11 de Agua Blanca, Caja Seca y Nueva Bolivia | —                           | —             |

Techo de cada base **[DOC]**: 10 GB y una consulta a la vez (~1.000 por segundo con consultas de 1 ms).
Hoy pesamos 21,8 MB con 1.031 cuentas: unos **21 KB por cuenta** **[INF]**. A ese ritmo una base llega
a ~5 GB (la mitad del techo, nuestro margen) con **unas 235 mil cuentas**. Lectura:

- Carabobo con 60 mil usuarios: ~1,3 GB. Cabe con holgura.
- Un millón en Venezuela: Bolívar es hoy el 74 % de las cuentas. Si mantiene esa parte, pasa del
  margen: se parte por ciudad (nombre reservado `DB_VE_BOLIVAR_GUAYANA`) cuando llegue a 4 GB.
- **Las escrituras no bajan por partir**: Bolívar hizo 34 de las 35 operaciones del 8 dic. Lo que
  libera la base es sacar el GPS de D1 (fase G) y que mirar no escriba (§5.5). La celda aísla: un
  pico de Bolívar ya no frena a Mérida ni a EE. UU.

### 7.3 El cruce entre estados (la parte delicada)

Caso: una clienta de Mérida pide en Bolívar y paga con su saldo. El dinero **nunca** queda en dos
bases: el saldo sigue en Mérida y el pedido en Bolívar solo apunta a una **retención**. Es el patrón de
los pagos con autorización y captura (retener, cobrar o liberar) y de las sagas con pasos idempotentes.

1. La petición entra con su token `vemer.` → celda Mérida. El servidor ve que la zona del pedido es
   `VE-BOL` → pedido cruzado.
2. **En Mérida:** crea la retención (`retenciones_saldo`, llave = id de la operación, única). Baja el
   disponible. Si la llave ya existe, devuelve la misma (repetir no cobra dos veces).
3. **En Bolívar:** crea el pedido con `pago = retención en VE-MER, id`. Ninguna fila de saldo.
4. **Al entregar:** Bolívar le pide a Mérida «cobrar la retención id» (idempotente). Al cancelar:
   «liberar». Si Bolívar falla después del paso 2, la retención se libera sola.
5. **La pasada del reloj (cada minuto)** busca retenciones abiertas de más de 15 minutos, pregunta a
   la celda del pedido en qué quedó y cobra o libera. La conciliación suma por celda y por retención.
6. **El conductor** cobra en su estado de origen por el mismo mensaje idempotente; la comisión de la
   plataforma queda en el estado del pedido. Tarjeta (Stripe, EE. UU.) y efectivo no cruzan saldo.

Pruebas en rojo primero: (a) el mismo cobro repetido descuenta una sola vez; (b) dos pedidos a la vez
en dos estados no pasan del saldo; (c) Bolívar cae después de retener → se libera; (d) la suma del
libro de las dos celdas cuadra al céntimo; (e) un pedido no cruzado no toca la otra base.

### 7.4 Gerente con dos estados y superadmin

- **Gerente (José: Aragua y Carabobo):** su panel lee las celdas de sus zonas (`celdaDeZona`), en
  paralelo, y junta el resultado. Nunca escribe en una celda que no es la de la operación.
- **Superadmin:** lee todas las celdas en paralelo y suma; los reportes pesados salen de un resumen
  nocturno guardado en la central, para no recorrer seis bases en cada vista.

### 7.5 Respaldo y salud por base

- Respaldo diario de cada celda en `respaldos/<CELDA>/AAAA-MM-DD/`, con su prueba de restauración
  aislada por celda (`restauracionAislada.test.ts` recorre todas).
- `/datos/salud` informa cada base: responde, tamaño, huella del esquema y escrituras del día; la
  alarma diaria de escrituras es por base.
- Al abrir un estado se crea su base: paso agregado a `docs/COMO-ABRIR-UNA-CIUDAD.md`.

### 7.6 Migración de un estado

1. Respaldo completo de la central antes de empezar (y su prueba de restauración en pruebas).
2. Copiar las filas del estado (cuentas, saldos, operaciones, conductores, comercios) en el orden de
   `restaurarDesdeRespaldo`, con llaves diferidas, a una base vacía con el esquema.
3. **Verificar saldo por saldo:** cada cuenta, cada saldo y cada asiento del libro, igual en las dos
   bases; si una sola cifra no cuadra, no se enciende.
4. Encender la celda en `CELDAS_ENCENDIDAS`. Las sesiones viejas de esas cuentas vuelven a entrar.
5. **Vuelta atrás:** quitar la celda de la variable. La central conserva sus filas 30 días.
6. Todo se ensaya primero en `tumbite-pruebas` con los mismos guiones.

### 7.7 Nombres exactos (Gerencia se los pide a Richard; esta rama no crea nada)

**Cuántas bases permite el plan:** los dos sitios están en el plan **Cosmos** (consultado el 9 dic con
la llave del sitio, solo lectura). La documentación dice «depende del plan, el panel dice cuántas
llevas»; ni la documentación pública ni la llave dan el número **[NV]**. Lo confirma quien entre al
panel (YaDominios Cloud → sitio → Base de datos). Hacen falta **5 bases extra por sitio** (6 con la
principal).

| Sitio                       | Bases (crear en Base de datos)                                                        | Variable (después del ensayo)                          |
| --------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `tumbite-pruebas` (pruebas) | `DB_US`, `DB_VE_MERIDA`, `DB_VE_BOLIVAR`, `DB_VE_ARAGUA`, `DB_VE_CARABOBO`            | `CELDAS_ENCENDIDAS` = `US,VE-MER,VE-BOL,VE-ARA,VE-CAR` |
| `tumbite` (producción)      | las mismas cinco                                                                      | la misma, estado por estado (§7.8)                     |
| GitHub (variable del repo)  | —                                                                                     | `VISTA_PREVIA_CELDAS` = `si`                           |
| Más adelante                | `DB_VE_PORTUGUESA`, `DB_VE_ZULIA`, `DB_VE_BOLIVAR_GUAYANA`, `DB_CO`, `DB_PE`, `DB_PY` | —                                                      |

### 7.8 Fases con fechas

| Fase | Fechas        | Qué                                                                                                                                                                                              | Depende de                              |
| ---- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| G    | 10–12 dic     | **GPS fuera de D1, primero.** Hecho en `fase-gps-libre` (C-GPS-LIBRE-SIN-MUESTRAS), ya en main: el conductor libre no guarda muestras; después la posición en vivo pasa al Worker de tiempo real | El tren; la sesión que la lleve         |
| 0    | hecha (9 dic) | Enrutador por país, apagado (esta rama)                                                                                                                                                          | —                                       |
| 1    | 9 dic         | **Hecha el 9 dic.** Celda = estado (`celdaDeZona`), directorio central (`directorio_cuentas`), token `vemer.`, entrar sin sesión por el directorio, vista previa con las cinco celdas            | —                                       |
| 2    | 11–14 dic     | Cruce entre estados (§7.3), Gerente con dos estados y superadmin (§7.4), respaldo y salud por base (§7.5), cachés por celda                                                                      | —                                       |
| 3    | 14–16 dic     | Ensayo completo en `tumbite-pruebas`: migrar Mérida, verificar saldo por saldo, volver atrás                                                                                                     | Las 5 bases de pruebas (para el 13 dic) |
| 4a   | 16 dic        | Producción: Aragua y Carabobo (0 cuentas: no hay que mudar nada; las cuentas nuevas nacen allá)                                                                                                  | Las 5 bases de producción (15 dic)      |
| 4b   | 17 dic        | Producción: EE. UU. (61 cuentas)                                                                                                                                                                 | 4a en verde                             |
| 4c   | 18 dic        | Producción: Mérida (168 cuentas)                                                                                                                                                                 | 4b en verde                             |
| 4d   | 20 dic        | Producción: Bolívar (765 cuentas), en la hora de menos movimiento                                                                                                                                | 4c en verde                             |

Cada fase entra a main por el tren, nunca sola.

**Qué quedó en la fase 1 (9 dic):** con sesión manda el token y nada más (un token sin prefijo vive en
la central: el superadmin nunca cae en un estado por una cabecera). Sin sesión: subdominio del país →
cabecera `x-divoox-zona` (la mandan las apps al registrarse y al mirar una ciudad: falta en las apps,
fase 2) → cabecera de pruebas. Entrar sin sesión con correo o celular busca la celda en el directorio
central, y solo si hay alguna celda encendida (apagadas, cero lecturas de más). Al borrar la cuenta,
su fila del directorio también se va. Pendiente de la fase 2: actualizar el directorio cuando la
persona cambia su correo o su celular, y las demás rutas sin sesión (recuperar la clave, enlaces).

## 8. Fases 2 y 3 en código (15 dic 2026, orden de Richard por Gerencia: «Sí, créalas») — Venezuela

Richard autorizó crear las cuatro bases por estado en `tumbite` y en `tumbite-pruebas` y encenderlas una
por una. `DB_US` NO está autorizada. Todo lo de abajo queda APAGADO mientras `CELDAS_ENCENDIDAS` esté vacía.

### 8.1 Sesión y mirada del equipo

- La sesión vive en la base de su token y se lee SIEMPRE ahí (`baseDeSesion`). La cabecera
  `x-divoox-celda` ya no muda a nadie: es una MIRADA. Solo el equipo activo y el Gerente con fila en
  `gerentes_zona` de la base mirada pueden mirar; cualquier otro recibe 403 sin escribir nada.
- Con `x-divoox-celda: TODAS` (solo GET de rutas del equipo) la entrada pregunta a la central y a cada
  estado encendido y junta las respuestas: listas unidas con `_celda` en cada fila, totales sumados.
- Al mirar, la cuenta del equipo queda como reflejo en esa base (`clave_hash = '!reflejo'`), solo para
  que sus llaves foráneas cuadren; con esa clave nadie entra.

### 8.2 Reloj, respaldo, salud y avisos

- El reloj corre en la central y luego en cada estado encendido (cabecera `x-divoox-celdas` con el
  resultado de cada uno). Antes de la vuelta de cada estado llega lo global (§8.4).
- Respaldo por base en `respaldos-celdas/<celda>/` del almacén; la central sigue en `respaldos/`.
- `/datos/salud` trae `celdas`: por estado, si responde, sus tablas frente a la central, sus cuentas,
  su último respaldo y cuántas cuentas tienen la zona en otro estado (aviso, no error: una persona
  que se muda de ciudad sigue en su base de origen).
- Los avisos al equipo (pánico, verificaciones, correos y SMS del equipo) leen los aparatos y
  contactos del equipo en la central, aunque el hecho pase en un estado.

### 8.3 Directorio y cuentas

- Cambiar el correo o el celular pone al día `directorio_cuentas` (también cuando lo corrige el equipo).
- Un correo o un celular que ya tiene cuenta en otra base no abre una segunda (409).
- Las memorias del proceso (banners, tarifas de la web, lugares propios) van por base.

### 8.4 Lo global manda la central

Catálogos (servicios, requisitos, tasas, banners, cupones…) y la configuración por zona (zonas, áreas,
tarifas, servicios por zona, precios por ruta, ciudades…) se editan en la central y cada estado tiene
una copia exacta que se pone al día en cada vuelta de su reloj (`replicaGlobal.ts`, lista
`TABLAS_GLOBALES` y `CONFIG_GLOBAL` en `mudanza.ts`). Solo escribe si algo cambió. Lo que un estado
sembró de más en esas tablas se quita. La apertura automática de una ciudad crea la zona en la central
y la copia al estado al momento. Las marcas propias de cada base (reloj, semillas, reparaciones,
populares) no se copian.

### 8.5 La mudanza de un estado

`mudanza.ts` + ruta `POST /datos/interno/mudanza` (solo con `MUDANZA_SECRETO`) + guion
`scripts/celdas/mudar-estado.mjs`:

1. **Plan:** cada fila tiene dueño por su zona o, si no tiene, por la fila que nombra (la cuenta, el
   pedido, el viaje…), por pasadas. Las cuentas sin zona son del estado de su conductor, comercio o
   zona de Gerente. El equipo (administradores y `equipo_cuentas`) se queda SIEMPRE en la central.
   Lo de otro estado que una fila mudada nombra viaja como reflejo (`filas_reflejo`).
2. **Respaldo** de las dos bases en `respaldos-mudanza/<celda>-<hora>/` antes de tocar nada.
3. **Copia** tabla por tabla en el orden de sus llaves, por tandas, con «insertar o poner al día»
   (se puede repetir). Cada tanda quita los disparadores de la base, escribe y los vuelve a poner
   en la MISMA transacción: un disparador de saldo no acredita dos veces lo que solo se copia.
4. **Verificación** fila por fila (tipo y valor de cada columna) y saldo por saldo de los libros de
   dinero (`libro`, `movimientos`, `saldo_cliente_movimientos`, `agente_libro`, `promo_gerente_libro`).
   Una diferencia para todo.
5. **Encendido:** directorio, estado en `CELDAS_ENCENDIDAS`, republicar, esperar verlo en la salud,
   copia final de lo de última hora y su verificación, cierre de las sesiones de las cuentas mudadas
   (vuelven a entrar una vez) y salida de la central (lo que otra fila de la central nombra queda allí
   como reflejo).
6. **Vuelta atrás:** la misma copia al revés (el estado → la central, con lo que pasó allá), su
   verificación, borrar el directorio del estado y quitarlo de la variable. Quitarlo de la variable
   sin copiar de vuelta perdería lo que pasó en el estado: por eso la vuelta es copia + variable.
   Los respaldos de la mudanza se guardan treinta días en el almacén.

**Por qué la central no conserva las filas activas:** si se quedaran, el reloj de la central seguiría
operando sobre ellas (retiros, regalos, avisos) a la vez que el estado: doble pago. Se conservan en el
respaldo de la mudanza, no en la base viva.

### 8.6 Lo que sigue abierto

- El panel no manda todavía `x-divoox-celda` en sus escrituras: el equipo edita lo de un estado
  mirándolo (cabecera de la celda) o desde la lista `TODAS`, que marca `_celda` en cada fila.
- El cruce de un viaje entre dos estados (§7.3) se queda en la base de la zona de origen; el destino
  solo es un punto del mapa. Una retención de saldo entre bases no hace falta mientras cada cuenta
  pague y cobre en su base.
- Nota de la sesión del plan de escala (15 dic): que una celda admita número (`VE-CAR-1`) y que la
  celda de una cuenta la diga solo el directorio. No cambia nada de esta fase.

## 9. CONGELADO (15 dic 2026, orden de Richard por Gerencia)

El código de celdas y bases queda congelado hasta aprobar el diseño nuevo. No se crean bases, no se
enciende nada y no se sigue el enrutado ni el directorio. Lo de las secciones 8.1 a 8.6 queda en la
rama sin entregar.

**Error encontrado por la revisión externa, sin arreglar a propósito:** un nombre de celda con número
(`VE-CAR-1`) rompe el token. `celdaDelToken` exige `^([a-z]{2,5})\.` y `prefijoDeCelda` solo quita el
primer guion, así que el prefijo saldría `vecar-1`, no se reconocería y la sesión caería en la
central. Además, sin sesión la cabecera de zona que manda el cliente decide la base de una cuenta
nueva: el servidor no debe confiar en la celda que manda el cliente.

Auditoría completa y propuesta de diseño (celdas opacas por capacidad, asignadas por el directorio
central): `2026-12-15-celdas-auditoria-y-adr.md`.

## 10. DESCONGELADO: una base por estado (16 dic 2026, orden de Richard)

Richard, en la sesión de plan-escala: «La base de datos debe ser por estado… uno falla, quedan otros trabajando… el mismo
plan, pero por estado… Lo que quiero es dividir las celdas. Entonces, trabajemos en eso.» La celda opaca por capacidad del
ADR del 15 dic queda descartada: celda = estado. Los dos errores de la sección 9 quedan arreglados: el prefijo de la sesión
admite números (`[a-z0-9]{2,8}`) y la base de una cuenta nueva la decide el servidor (C-CELDA-LA-DECIDE-EL-SERVIDOR). Se
sumó el interruptor por estado (C-PAUSA-POR-ESTADO). Plan completo: `2026-12-16-adr-bases-por-estado.md`.
