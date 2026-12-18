# Celdas de datos: auditoría de lo que hay y propuesta de diseño (ADR) — 15 dic 2026

> Pedido de Gerencia por orden de Richard (15 dic 2026): el código de celdas y bases queda CONGELADO
> hasta aprobar este diseño. Este documento no cambia nada: describe lo que existe y propone cómo
> seguir. Lo prepara la sesión «bases por estado» para la sesión «plan de escala», que arma la
> respuesta formal a la revisión técnica externa. Todo país (Venezuela primero).

## 1. Auditoría: lo que hay hoy

### 1.1 Tamaño del servidor

- Un solo Worker (Hono) en YaDominios Cloud, rutas bajo `/datos`.
- 139 archivos de rutas y unas 1.415 rutas. Por prefijo: `admin` 605, `repartidor` 104, `empresas`
  101, `conductor` 76, `agent` 70, `mi-restaurante` 52, `interno` 45, `viajes` 31, `restaurante` 27,
  `pedidos` 24, `gerente-zona` 14, y el resto con menos de 15 cada uno.
- 1.554 llamadas a `base(c)` y unas 6.100 sentencias SQL preparadas. Todas leen y escriben `env.DB`:
  ninguna ruta sabe en qué base está. Eso es lo que permite partir sin reescribir las rutas.
- 489 tablas en `schema.sql`, más las columnas que agrega `asegurarEsquema` en cada base.

### 1.2 Bases conectadas

- Producción (`tumbite`) y pruebas (`tumbite-pruebas`): UNA base cada una (`DB`), más el almacén
  (`BUCKET`). El registro del sitio de pruebas del 15 dic solo nombra `site-tumbite-pruebas-db`.
- El código ya declara enlaces opcionales `DB_US`, `DB_VE_MERIDA`, `DB_VE_BOLIVAR`, `DB_VE_ARAGUA` y
  `DB_VE_CARABOBO`: ninguno existe en ningún sitio. Las bases extra de YaDominios Cloud solo se crean
  en su panel (la API del sitio no las crea, y su `consultar_base` ignora el campo «base»).
- Límites de D1 que mandan el diseño: una consulta a la vez por base, mil consultas por invocación,
  cien parámetros por sentencia, diez GB por base.

### 1.3 El tiempo real que ya existe

- Worker aparte `tumbite-tiempo-real` (Cloudflare directo, cuenta windoce1), con un Durable Object
  por zona (`ZonaTiempoReal`, `idFromName(zona)`), WebSocket con hibernación y su propio SQLite.
  Recibe peticiones solo del Worker principal (pase firmado). Hoy está conectado al sitio de pruebas.
- Es la pieza natural para sacar el GPS y los sondeos de la base: medido por plan de escala, una
  vuelta del Driver son unas cincuenta consultas, y unos cien Driver conectados llenan una base solo
  con el sondeo. Ninguna partición de base arregla eso sola.

### 1.4 Lo de celdas que ya está en main (fases 0 y 1, apagadas)

- `apps/servidor/src/celdas.ts` (commits del 9 dic): la entrada del Worker elige la base por petición
  y pasa a la app una copia del env con `DB` cambiada. Sin `CELDAS_ENCENDIDAS`, la entrada llama a la
  app directo: producción idéntica.
- La celda sale del prefijo del token (`vemer.…`), y sin sesión del subdominio o de la cabecera
  `x-divoox-zona` (la zona decide la celda con `celdaDeZona`).
- `directorio_cuentas` en la central (cuenta → celda, correo, celular); entrar sin sesión busca ahí.
- Esquema, reparación y vista previa por celda.

### 1.5 Lo hecho en esta rama y NO entregado (fases 2 y 3)

Preparado en la rama `claude/fase-bases-por-estado-e160db`, sin commit todavía, congelado:
sesión leída en la base de su token, mirada del equipo con permiso validado en el servidor, unión
de listas con `TODAS`, reloj y respaldo por base, salud por base, réplica de lo global de la
central a cada base, y la mudanza de datos con verificación fila por fila y saldo por saldo y su
vuelta atrás. Detalle en la ficha del 9 dic, §8. Sirve casi entero para el diseño de abajo: lo que
cambia es de dónde sale la celda (§2.3), no cómo se copia ni cómo se verifica.

### 1.6 Errores y riesgos encontrados

1. **El nombre con número rompe el token** (lo vio la revisión externa). `celdaDelToken` exige
   `^([a-z]{2,5})\.` y `prefijoDeCelda` solo quita el primer guion: `VE-CAR-1` daría `vecar-1`, que
   no se reconoce, y la sesión caería en la central. No se arregla todavía; el diseño de abajo lo
   evita con un identificador opaco.
2. **La celda la elige un dato que manda el cliente.** Sin sesión, la cabecera `x-divoox-zona` decide
   en qué base nace una cuenta. Un cliente puede mandar cualquier zona. Con sesión, el prefijo del
   token lo puso el servidor, pero el servidor confía en él sin mirar el directorio.
3. **La celda está escrita en el código** (`CELDAS` y `celdaDeZona` con listas de zonas). Partir
   una celda llena exige cambiar código y publicar.
4. **El panel no conoce las rutas `gerente-zona`** en la lista de lecturas del equipo de la rama.
5. **Un viaje que cruza estados** vive en la base de la zona de origen; un conductor de Carabobo que
   termina en Aragua no ve las ofertas de Aragua mientras siga en la base de Carabobo.

## 2. Propuesta de diseño (ADR)

### 2.1 Decisión

Celdas por CAPACIDAD, con identificador opaco, asignadas por el directorio central. La geografía
solo propone la celda de una cuenta nueva; nunca la decide el cliente y nunca está en el código.

### 2.2 Dueño de cada dato

| Dato                                                                                          | Dueño                                       | Por qué                                                                                                           |
| --------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Cuenta, sesiones, billetera, libro de dinero, pedidos, viajes, KYC, tickets de la persona     | Su celda                                    | Todo lo que cambia a diario y es de una persona va junto: una cuenta nunca cruza bases en una operación de dinero |
| Directorio (cuenta → celda), mapa zona → celda de alta, lista de celdas con su base y su tope | Central                                     | Es el enrutado: una sola verdad                                                                                   |
| Equipo interno, permisos, auditoría del equipo                                                | Central                                     | El equipo ve todas las celdas; sus cuentas nunca se mudan                                                         |
| Catálogos y configuración por zona (zonas, áreas, tarifas, servicios, banners, tasas)         | Central, con copia de lectura en cada celda | Se editan en un solo lugar; la copia se pone al día sola                                                          |
| Posición en vivo, ofertas en curso, sondeos                                                   | Durable Object por zona (tiempo real)       | Sale de D1: es la carga que más pesa                                                                              |
| Respaldos                                                                                     | Almacén, uno por base                       | Cada base se restaura sola                                                                                        |

### 2.3 Directorio y enrutado

- **Identificador de celda opaco y corto**, sin geografía: `c01`, `c02`… Es el prefijo del token
  (`c01.xxxx`) y el nombre de la base (`DB_C01`). Lo que dice qué estado atiende es un dato de la
  central, no el nombre. Así el prefijo nunca choca con la expresión del token.
- **Tabla central `celdas`**: id, base, estado de la celda (abierta para altas, llena, en mudanza),
  tope de cuentas activas, cuentas activas de hoy.
- **Tabla central `zona_celda`**: zona → celda de alta. Una zona vive entera en una celda (el reparto
  y las ofertas no cruzan bases). Un estado grande se parte por zonas.
- **Cuenta nueva:** la zona sale del servidor (las coordenadas que el servidor valida con el
  territorio), no de una cabecera. La central elige la celda de alta de esa zona y escribe el
  directorio en la misma operación que crea la cuenta.
- **Cada petición con sesión:** el prefijo del token dice dónde buscar la sesión; el servidor comprueba
  contra el directorio (con memoria de un minuto) que esa cuenta sigue en esa celda. Si se mudó, la
  sesión vieja se cierra y la persona vuelve a entrar una vez.
- **Sin sesión:** entrar y recuperar la clave buscan la celda en el directorio por correo o celular.
- **El equipo:** su sesión vive en la central; mira una celda o todas con permiso validado en el
  servidor (lo hecho en la fase 2 de esta rama sirve tal cual).

### 2.4 Crear y partir celdas

- **Crear:** la base se crea en el panel de YaDominios (paso de Richard), se agrega una fila en
  `celdas` y se republica. Sin código.
- **Tope:** cada celda tiene su tope de cuentas activas en la tabla; la salud avisa al 70 % y la celda
  deja de recibir altas al 100 % (las nuevas van a la siguiente celda de su zona).
- **Partir:** se mueve una o varias zonas enteras a otra celda con la mudanza de esta rama (plan por
  dueño, copia sin disparadores, verificación fila por fila y saldo por saldo, vuelta atrás). Lo único
  que cambia es que el plan se arma por zonas y el directorio se reescribe al final.
- **El tope se fija con datos:** la prueba de carga de plan de escala dice cuántos teléfonos aguanta
  una base. Hasta tenerla, ninguna celda se enciende en producción.

### 2.5 Orden propuesto

1. Sacar el GPS y los sondeos de D1 al tiempo real (es lo que más carga, y no depende de celdas).
2. Prueba de carga: tope real por base.
3. Directorio y enrutado por celda opaca, con las tablas `celdas` y `zona_celda` (reusa la fase 2).
4. Primera celda en pruebas, recorrido completo, luego producción por zonas, con la mudanza y su
   vuelta atrás.

### 2.6 Lo que se descarta y por qué

- **Celda = estado:** Carabobo solo ya puede llenar una base; obliga a cambiar código para partir.
- **Celda con nombre geográfico y número** (`VE-CAR-1`): rompe el prefijo del token y mezcla dos cosas
  que cambian por separado.
- **Elegir la base por una cabecera del cliente:** cualquiera podría escribir en otra celda.
- **Una base por país sin más:** Venezuela entera ya saturó una base el 15 dic.
