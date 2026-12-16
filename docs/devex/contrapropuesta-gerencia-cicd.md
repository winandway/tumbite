# DIVOOX — Contrapropuesta de Gerencia al plan de transición de arquitectura CI/CD

Respuesta de Gerencia al «Plan de transición de arquitectura CI/CD» del asesor externo (7 páginas, 15 dic 2026),
hecho sobre la radiografía de la arquitectura. Para que Richard la discuta con el equipo.
Fecha: 16 dic 2026, 03:10 UTC (15 dic, 22:10 hora de Michigan).

**Etiquetas**

- **VERIFICADO**: medido con una orden o un archivo; la referencia permite repetirlo.
- **INFERIDO**: se deduce de lo medido; puede estar mal.
- **NO VERIFICADO**: no se pudo comprobar todavía; se dice cómo comprobarlo.
- **PROPUESTA**: decisión o meta que proponemos; no es un resultado.

**La orden de Richard que manda en todo el documento:** primero se termina la emergencia. Después se PARA y se
mata el cuello de botella de raíz. La solución vive EN EL REPOSITORIO (reglas en el CLAUDE.md del proyecto y
scripts versionados), no en la memoria de una sesión. Richard alterna dos cuentas de Claude: una sesión nueva,
en cualquiera de las dos cuentas, tiene que trabajar igual de rápido que la vieja.

---

## 1. En una página

**Aceptamos la dirección del asesor**: el monorepo se queda, igual que los worktrees y las máquinas de GitHub.
No se borran pruebas por durar mucho. main se protege. La cola automática se ensaya antes de encenderla. Se mide
con eventos y se escala de 2 a 5 y a 10 sesiones solo con evidencia. Y se auditan los secretos, porque el
repositorio es público.

**Cambiamos dos cosas:**

1. **El ritmo.** El asesor propone solo la fase 0 y un PR de la fase 1 sin desplegar. Es demasiado lento para
   el dolor de hoy: del último commit a producción, la mediana es de 6 h 6 min y el p90 de 30 h. La radiografía
   ya es casi toda la fase 0. **PROPUESTA**: las fases 0 y 1 en 48 horas, y la fase 2 dentro de la semana.
2. **La revisión humana en cada PR.** Hay un solo humano, Richard. Pedir su aprobación en cada PR vuelve a
   crear el cuello de botella. **PROPUESTA**: lo obligatorio son las pruebas por SHA más la cola automática. La
   aprobación humana va solo en lo de riesgo alto (dinero, seguridad y migraciones de la base).

**Agregamos siete arreglos que el plan no trae.** Son las ganancias rápidas, cada uno con su dato medido:
ganchos al día en todas las copias, un tope de sesiones según la memoria, trenes sin choques fijos, una
instalación propia por copia, la vista previa en verde, todo escrito en el repositorio y la decisión sobre la
cola nativa de GitHub (sección 4).

**Lo único que decide Richard** en este documento es si el repositorio pasa a una organización de GitHub para
usar su cola nativa (sección 4, punto g). Todo lo demás lo ejecuta una sola sesión DevEx con el modelo más
capaz, con la evidencia de salida de cada paso (sección 5).

---

## 2. Dónde estamos de acuerdo con el asesor

| Punto del asesor                                   | Postura    | Por qué, con dato                                                                                                                                                              |
| -------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Conservar monorepo, worktrees y máquinas de GitHub | De acuerdo | La espera por máquina es baja: p50 0 min, p90 2,1 min. **VERIFICADO** (radiografía, sección 7)                                                                                 |
| No eliminar pruebas por su duración                | De acuerdo | Hay 9.670 pruebas de Vitest, 123 de recorrido y 304 comparaciones visuales. Nadie midió cuáles sobran. **VERIFICADO**                                                          |
| main protegida                                     | De acuerdo | main no tiene protección ni reglas (la API responde 404 y una lista vacía). La regla ya está escrita en el repositorio y no está encendida (C-MAIN-SOLO-VERDE). **VERIFICADO** |
| Cola automática ensayada antes de encenderla       | De acuerdo | La cola propia existe (cola.mjs y cola.yml), pero está apagada: la variable COLA_A_MAIN no existe. **VERIFICADO**                                                              |
| Medir con eventos                                  | De acuerdo | Hoy los tiempos se reconstruyen a mano desde GitHub. Trenes no lleva registro propio. **VERIFICADO**                                                                           |
| Escalar 2 → 5 → 10 con evidencia                   | De acuerdo | La Mac está al límite: el intercambio usa 11,1 de 12,3 GB a las 03:06 UTC. **VERIFICADO**                                                                                      |
| Auditar secretos, porque el repo es público        | De acuerdo | El repositorio es público y de cuenta personal. **VERIFICADO**. Si hubo secretos en el historial, no está medido: **NO VERIFICADO**                                            |
| Separar los estados de la publicación              | De acuerdo | En la emergencia, la versión ya estaba en vivo y el semáforo de producción seguía en rojo (corrida 49693930257). **VERIFICADO**                                                |

---

## 3. Dónde no estamos de acuerdo

### Desacuerdo 1: el ritmo

**El asesor propone** autorizar solo la fase 0 y preparar un PR de la fase 1 para revisión, sin desplegar.

**Nuestra postura.** La fase 0 del asesor pide inventario, datos crudos, versiones en vivo y worktrees: la
radiografía ya lo trae casi todo (4.845 corridas, 6.074 trabajos, 118 worktrees con sus ganchos, la Mac y la
emergencia minuto a minuto). Falta solo la auditoría de secretos. Mientras tanto, el costo de esperar se mide en
horas por cambio. **PROPUESTA**:

- **Primeras 48 horas:** cierre de la fase 0 (auditoría de secretos) y toda la fase 1: ganchos, memoria,
  instalaciones, choques del tren y vista previa.
- **Dentro de la semana:** la fase 2: main protegida por SHA y la cola ensayada y encendida como canario.
- **Seguro:** cada paso entra por un tren normal, con su prueba en rojo y su evidencia. Si un paso empeora un
  número, se revierte solo ese paso.

### Desacuerdo 2: la revisión humana independiente en cada PR

**El asesor propone** una revisión humana independiente en cada PR, y que la IA no simule esa aprobación.

**Nuestra postura.** Estamos de acuerdo en que una IA no puede hacerse pasar por un humano. Pero hay un solo
humano. Con unas 40 ramas al día entrando a main (123 en siete días, por trenes), exigirle a Richard una
aprobación por PR lo convierte en la cola. **VERIFICADO** el volumen; **INFERIDO** el efecto. **PROPUESTA**:

| Tipo de cambio                                         | Qué lo deja entrar a main                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Normal (pantallas, textos, servidor sin dinero)        | Las pruebas obligatorias verdes sobre el SHA exacto que entra, más la cola automática |
| Riesgo alto: dinero, pagos y saldos                    | Lo anterior, más la aprobación escrita de Richard                                     |
| Riesgo alto: seguridad, permisos, secretos y workflows | Lo anterior, más la aprobación escrita de Richard                                     |
| Riesgo alto: migraciones de la base                    | Lo anterior, más la aprobación escrita de Richard                                     |
| Emergencia                                             | Puede ir sola, con aviso a Gerencia (regla vigente), y queda registrada               |

Esto ya es lo que dice el plan de versión estable 1.1. Las carpetas de riesgo alto se marcan en un archivo de
dueños (CODEOWNERS), para que GitHub pida la aprobación solo ahí.

---

## 4. Lo que le falta al plan: las ganancias rápidas

### a) Ganchos al día en todas las copias

**El dato.** Git busca los ganchos en una ruta relativa: cada copia (worktree) corre los ganchos de SU rama, no
los de main. De 118 copias, 107 siguen con el commit viejo que corre pruebas. 71 no tienen el empuje ligero, así
que corren la verificación completa en la Mac. Y 29 no tienen la carpeta de ganchos: no corren ninguno.
**VERIFICADO**. Además, la instalación de paquetes vuelve a escribir esa ruta relativa cada vez que corre: la
herramienta de ganchos hace `git config core.hooksPath .husky/_` en cada instalación. **VERIFICADO** (código de
husky 9).

**Opciones estudiadas:**

| Opción                                        | Qué hace                                                                                                                      | Riesgo                                                                                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1. Solo avisar al arrancar la sesión          | Una revisión al empezar dice «tu gancho es viejo, trae main»                                                                  | La regla de arranque también vive en cada rama: las copias viejas no la tienen. Y avisar no arregla nada                 |
| 2. Ganchos centrales                          | La ruta de ganchos pasa a ser ABSOLUTA, en una carpeta común de git, y su contenido se genera desde origin/main               | Cualquier instalación en una rama vieja la devuelve a la ruta relativa. Hay que cambiar la instalación en main y vigilar |
| 3. Ganchos centrales con candado (la nuestra) | La opción 2, más: el gancho central corre la política de origin/main sin depender de los scripts de la rama, y se repara solo | Es la más segura. Pide más trabajo de construcción, unas 4 horas                                                         |

**PROPUESTA: la opción 3.**

- **Un gancho para todas las copias.** La ruta de ganchos apunta a una carpeta dentro de la carpeta común de
  git. Esa carpeta la llena un script del repositorio con lo que dice origin/main.
- **Las 118 copias cambian juntas** y en el acto, sin tocar ninguna rama ni ningún archivo con cambios.
- **El gancho central es corto y fijo.** Revisa el formato y los secretos de lo preparado. No corre pruebas ni
  usa la fila de la Mac.
- **Si falta una herramienta en una copia vieja,** el gancho no se cuelga: lo dice en una línea.
- **Se repara solo.** La instalación de paquetes de main deja de llamar a husky y llama al instalador central.
  Si una rama vieja vuelve a poner la ruta relativa, la revisión de arranque, el script de estado de la Mac y el
  propio tren la corrigen.
- **Nada de esto es la defensa real.** La defensa son las pruebas obligatorias en la nube por SHA (punto 5). El
  gancho local solo ahorra tiempo.

**Evidencia de salida:** un inventario que dé 0 copias con gancho viejo, y un commit en 3 copias viejas en
menos de 15 segundos, sin fila.

### b) Tope de sesiones según la memoria, y limpieza de copias

**El dato.** A las 03:06 UTC había 38 procesos de Claude que suman 4,0 GB, y 60 procesos con «claude» en el
nombre. El intercambio usaba 11,1 de 12,3 GB. En la radiografía: 23 de 24 GB usados, 131 servidores MCP y 7,09
millones de páginas leídas del intercambio en 4 h 20 min. **VERIFICADO**.

**PROPUESTA:**

- **Un script del repositorio** que mide la memoria libre, el intercambio, los procesos de Claude y de MCP, y las
  sesiones activas. Dice «verde», «amarillo» o «rojo», y cuántas sesiones más caben.
- **Tope inicial:** 6 sesiones activas con sus servidores. Se sube solo con la medición en verde dos jornadas
  seguidas (2 → 5 → 10, como pide el asesor).
- **Limpieza de copias en seco por defecto.** El script lista solo las copias SIN cambios únicos: sin cambios
  sin commit y con la rama ya contenida en origin/main o empujada igual. Borra solo con la orden expresa y deja
  un registro. Nunca toca una copia con trabajo propio.

### c) Quitar los choques fijos de cada tren

**El dato.**

- CANDADOS.md pesa 2,9 MB y tiene 12.507 líneas. 391 de los 519 commits de main de los últimos 7 días lo
  tocaron: el 75 %. **VERIFICADO**.
- novedadesConductores.ts lo tocaron 5 commits en 7 días. **VERIFICADO**.
- Trenes informa que los dos chocan en cada tren y se unen a mano. **VERIFICADO**, por su mensaje.

**PROPUESTA:**

- **Un archivo por candado:** docs/candados/C-NOMBRE.md. El índice se genera solo, con un script y su prueba.
- **Una novedad por archivo:** una carpeta de novedades, una por archivo, que el servidor junta al compilar.
- **Dos ramas que agregan candados o novedades** ya no tocan el mismo archivo, así que no chocan.
- **CANDADOS.md se queda** como índice generado, para no romper los enlaces viejos.

**Evidencia de salida:** un tren de ensayo con 5 ramas que agregan candado y novedad, que se une sin tocar
nada a mano.

### d) Una instalación propia por copia

**El dato.** 49 copias tienen paquetes propios y 69 no tienen. Las que no tienen toman los de la carpeta
principal y los tipos fallan: Trenes lo confirma. Los paquetes ya ocupan 67 GB, unos 1,4 GB por instalación.
**VERIFICADO**.

**PROPUESTA:**

- **Instalación limpia con la caché compartida** de npm (npm ci), solo en las copias ACTIVAS: las que deja el
  tope del punto b.
- **Las copias inactivas pierden sus paquetes** con la limpieza del punto b. Así el disco no crece.
- **El script de estado avisa** si una copia activa no tiene paquetes propios.

### e) La vista previa en verde

**El dato.** La vista previa sale roja el 49 % de las veces: 158 de 322. 37 de 40 muestras fallan en el
«Recorrido completo de Comida». **VERIFICADO** (radiografía). Hoy se miraron las 3 vistas previas rojas más
recientes: en las 3 falla la misma prueba, la de la lupa de las capturas de Docs. Fallaron 2 pruebas, pasaron 23
y se saltaron 112. **VERIFICADO**.

**La causa:** la prueba espera la imagen nítida que sale del almacén del sitio. La vista previa no tiene esas
imágenes, así que el visor nunca la carga y la prueba espera 20 segundos y cae. **INFERIDO**: la propia prueba
dice que sin almacén queda la imagen liviana. Además, los recorridos de Venezuela, Perú y Moto caen con «salud:
503» en la vista previa. **VERIFICADO**; la causa está **NO VERIFICADA**.

**PROPUESTA:** la vista previa siembra esas imágenes en su almacén, o la prueba pregunta si el entorno tiene
almacén, como ya hace en local. Lo que exige no cambia. Aparte, se investiga el 503 de salud con su prueba en
rojo.

**Evidencia de salida:** 10 vistas previas seguidas en verde.

### f) Todo escrito en el repositorio, nada en la memoria de una sesión

**PROPUESTA:** cada arreglo de este documento deja tres cosas en el mismo cambio.

1. **Una regla en el CLAUDE.md del proyecto:** ganchos centrales, tope de sesiones, un archivo por candado y por
   novedad, instalación propia y el método de entrada a main.
2. **Un script versionado** en una carpeta DevEx: estado de la Mac, limpieza en seco, instalador de ganchos,
   índice de candados e inventario de copias.
3. **Una prueba candado** que falla si la regla o el script desaparecen.

Así, una sesión nueva en cualquiera de las dos cuentas de Richard lee lo mismo y corre lo mismo. Las claves
siguen en la carpeta de configuración de la Mac, que no depende de la cuenta. **INFERIDO**: las dos cuentas usan
la misma carpeta de usuario; se comprueba abriendo una sesión en la otra cuenta.

### g) La cola nativa de GitHub: ¿pasar a una organización o terminar la cola propia?

GitHub ofrece su cola nativa (Merge Queue) en los repositorios públicos de una organización. El nuestro es de
cuenta personal, así que no la tiene. **VERIFICADO** el dueño del repo; **NO VERIFICADO** el alcance del plan
gratis de GitHub, que se confirma en su documentación antes de decidir.

|                             | Organización de GitHub con cola nativa                                                                              | Terminar la cola propia (cola.mjs)            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Costo                       | Plan gratis de organización para repos públicos: 0 USD. **NO VERIFICADO**                                           | 0 USD; ya está escrita. **VERIFICADO**        |
| Tiempo                      | Mudar el repo es rápido, más 1 o 2 días para revisar todo lo conectado                                              | 1 o 2 días de ensayo con los casos del asesor |
| Qué tan probada está        | Es la de GitHub, usada por muchos equipos                                                                           | Nunca corrió con tráfico real                 |
| Riesgo: YaDominios          | El sitio está conectado al repo y a la rama de publicación. Puede haber que volver a conectarlo. **NO VERIFICADO**  | Ninguno                                       |
| Riesgo: secretos de Actions | Hay que comprobar si viajan con el repo o se cargan otra vez. **NO VERIFICADO**                                     | Ninguno                                       |
| Riesgo: Expo                | Las compilaciones son locales (regla del 18 nov). El riesgo es bajo si EAS no está unido al repo. **NO VERIFICADO** | Ninguno                                       |
| Riesgo: enlaces y remotos   | GitHub redirige el nombre viejo. **INFERIDO**                                                                       | Ninguno                                       |
| Mantenimiento               | Lo mantiene GitHub                                                                                                  | Lo mantenemos nosotros, con candados          |

**PROPUESTA de Gerencia:** no frenar nada por esta decisión.

- **Esta semana** se ensaya y se enciende la cola propia como canario, porque ya existe.
- **En paralelo, la sesión DevEx comprueba en seco** los tres riesgos marcados como NO VERIFICADO: YaDominios,
  secretos y Expo.
- **Con eso, Richard decide** si se muda a una organización. Es decisión suya: cambia el dueño legal del código.

---

## 5. Orden de ejecución, responsable y evidencia de salida

**Responsable único:** una sola sesión DevEx, con el modelo más capaz. Trenes sigue integrando a mano hasta que
la cola apruebe su canario: nunca hay dos integradores a la vez. Las demás sesiones no tocan ganchos,
workflows ni scripts de verificación mientras dure el plan. **PROPUESTA**.

| Hora      | Paso                                                                                                                                                             | Responsable                              | Evidencia de salida                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 0         | Terminar la emergencia. Se congelan las funciones nuevas                                                                                                         | La sesión de la emergencia, con Gerencia | Salud de viajes y del botón de pánico en verde en producción, con su versión confirmada              |
| 0 a 4     | **a)** Ganchos centrales con candado                                                                                                                             | DevEx                                    | Inventario con 0 copias con gancho viejo. Commit en 3 copias viejas en menos de 15 s y sin fila      |
| 0 a 6     | **b)** Script de estado de la Mac, tope de sesiones y limpieza en seco                                                                                           | DevEx; Gerencia aplica el tope           | Medición antes y después. Lista de copias limpiadas, todas sin cambios únicos. El intercambio baja   |
| 4 a 12    | **c)** Un archivo por candado y por novedad, con índice generado                                                                                                 | DevEx                                    | Tren de ensayo con 5 ramas unido sin tocar nada a mano                                               |
| 6 a 12    | **d)** Instalación propia en las copias activas                                                                                                                  | DevEx                                    | El script de estado muestra 0 copias activas sin paquetes propios. El disco no crece                 |
| 12 a 24   | **e)** Vista previa: imágenes de Docs y salud 503                                                                                                                | DevEx                                    | 10 vistas previas seguidas en verde. La prueba de la lupa sigue exigiendo lo mismo                   |
| 0 a 48    | **f)** Reglas en CLAUDE.md, scripts y pruebas candado, en cada paso                                                                                              | DevEx                                    | Una sesión nueva en la otra cuenta arranca y trabaja igual de rápido (se mide el commit y el empuje) |
| 0 a 48    | Fase 0: auditoría de secretos en el historial del repo público                                                                                                   | DevEx                                    | Informe con lo encontrado. Si algo se expuso, se rota y Richard lo aprueba                           |
| 24 a 48   | main protegida: entra solo el SHA con las pruebas obligatorias en verde. Dueños para el riesgo alto                                                              | DevEx; Richard aprueba encenderla        | Un empuje sin pruebas verdes es rechazado. Un tren verde entra. Se ensaya la entrada de emergencia   |
| Día 3 a 5 | Ensayo de la cola propia: los casos del asesor (dos compatibles, dos en conflicto, fallo real, SHA viejo, empuje nuevo, reinicio, duplicado, cambio de workflow) | DevEx                                    | Ningún candidato malo entra. Ninguno entra dos veces                                                 |
| Día 5 a 7 | Cola encendida como canario, con Trenes de respaldo                                                                                                              | DevEx y Trenes                           | 10 entradas seguidas sin mano humana y sin rojo en main                                              |
| Día 1 a 7 | Eventos medidos: commit, empuje, listo, en cola, pruebas, en main, publicado, versión confirmada, salud                                                          | DevEx                                    | Tablero con p50, p90 y p95 de cada tramo                                                             |
| Día 7     | Informe de escalado 2 → 5 → 10 y la decisión de la organización (punto g)                                                                                        | DevEx; decide Richard                    | Números antes y después contra las metas de abajo                                                    |

**Nota sobre main protegida.** Si GitHub exige pruebas verdes pero no exige PR, un empuje entra solo si su SHA
ya pasó las pruebas obligatorias. Así Trenes y la cola pueden empujar sin un permiso general para saltarse la
regla, que es lo que el asesor pide evitar. **INFERIDO**: se confirma en el ensayo del paso de las 24 a 48 horas.

### Metas (PROPUESTA), sobre la línea base medida

| Indicador               | Hoy                                                 | Meta a 7 días                                      |
| ----------------------- | --------------------------------------------------- | -------------------------------------------------- |
| Commit local            | Más de 10 min con fila de 2 a 4 sesiones            | p95 de 15 s o menos, sin fila                      |
| Empuje local            | Entre 65 y 86 s, más 1,5 a 2,5 min de fila (Trenes) | p95 de 90 s o menos                                |
| Rama lista → en main    | Último commit → tren: p50 2 h 26 min                | p50 de 30 min o menos; p95 de 90 min o menos       |
| Último commit → en vivo | p50 6 h 6 min; p90 30 h                             | p50 de 90 min o menos                              |
| Vista previa en rojo    | 49 %                                                | Menos del 10 %, y cada rojo con su causa real      |
| Trenes con unión a mano | Todos (CANDADOS.md y novedades)                     | Cero por esos dos archivos                         |
| Intercambio de la Mac   | 11,1 de 12,3 GB                                     | Sin crecer durante la jornada con el tope aplicado |
| main                    | Sin protección; cero rojos desde el 12 dic          | Protegida y con cero rojos                         |

---

## 6. Fuentes

- Plan del asesor: «Divoox: plan de transición de arquitectura CI/CD», 7 páginas, 15 dic 2026.
- Radiografía de la arquitectura (el .md y el PDF de esta misma carpeta), corte del 16 dic, 02:22 UTC.
- Mediciones nuevas de este documento (16 dic, entre 02:55 y 03:10 UTC):
  - El peso de CANDADOS.md y los commits que lo tocan: `git show origin/main:CANDADOS.md | wc -l -c` y
    `git log origin/main --since='7 days ago' -- CANDADOS.md`.
  - Lo mismo para `apps/servidor/src/novedadesConductores.ts`.
  - Que husky reescribe la ruta en cada instalación: `node_modules/husky/index.js` (llama a `git config
core.hooksPath .husky/_`) y el `prepare: husky` de `package.json`.
  - Las vistas previas rojas: corridas 49698377490, 49696331798 y 49695660504 con `gh run view --log-failed`. La
    prueba que cae es `e2e/…LupaBuscador.spec.ts:13`, línea 38 (`toHaveAttribute('src', /flex-billetera-es/)`).
    Resultado: 2 fallidas, 23 aprobadas y 112 saltadas.
  - La memoria: `sysctl vm.swapusage` (11.100 de 12.288 MB) y `ps` (38 procesos de Claude con 4,0 GB) a las
    03:06 UTC; `git worktree list` da 120 líneas.
- Mensaje de la sesión Trenes, 15 dic: uniones a mano en cada tren, npm ci en la carpeta del tren y tiempos del
  empuje ligero.
- No se modificó nada del proyecto para escribir este documento.
