# Tumbite

Marketplace de reparto de comida tipo DoorDash. Arranca en Miami. Empresa: Windoce LLC.
Las reglas globales de Richard aplican; estas se suman.

## CÓMO SE TRABAJA SIN CUELLO DE BOTELLA (REGLA PRINCIPAL, Gerencia por orden de Richard, 16 dic 2026)

> La orden de Richard: terminar la emergencia, parar y matar el cuello de botella de raíz, con la solución en el repositorio y no en la memoria de una sesión (alterna dos cuentas de Claude). Plan: contrapropuesta de Gerencia al plan CI/CD, fase 1.

- **Ganchos centrales (C-GANCHOS-CENTRALES).** Todas las copias usan UNA carpeta de ganchos con ruta absoluta en la carpeta común de git, generada desde origin/main: el commit solo pasa formato y secretos de lo preparado; el empuje, el pre-push ligero. Se pone al día y se repara sola en cada gancho. Si algo falla: `node scripts/devex/ganchos.mjs instalar`; para ver el estado de todas: `… inventario`. Nunca `--no-verify` ni `HUSKY=0`, y nunca se edita la carpeta central a mano.
- **Un archivo por candado y por novedad (C-CANDADOS-UN-ARCHIVO, C-NOVEDADES-UN-ARCHIVO).** Candado nuevo: `node scripts/devex/candados.mjs nuevo C-NOMBRE`. Novedad nueva: `node scripts/devex/novedades.mjs nueva novedad-AAAA-MM-DD-algo`. CANDADOS.md y `novedadesConductores.ts` son índices generados: nunca se editan a mano y git los une solo.
- **Unir una rama vieja.** Si choca en CANDADOS.md o en `novedadesConductores.ts`: `node scripts/devex/candados.mjs resolver` y `node scripts/devex/novedades.mjs resolver`; con los ganchos centrales instalados lo hace solo la unión.
- **Cada copia con su instalación (C-INSTALACION-PROPIA).** `node scripts/devex/instalar.mjs` (npm ci con la caché compartida, unos 15 s). Ninguna copia usa los paquetes de la carpeta principal.
- **La Mac al empezar (C-ARRANQUE-SESION, C-ESTADO-MAC).** Cada sesión corre sola `scripts/devex/arranque.mjs`: repara los ganchos, avisa si falta la instalación y da el semáforo de memoria. En amarillo o rojo no se abren sesiones ni compuertas pesadas. Nunca se cierran procesos ajenos.
- **Copias que sobran (C-COPIAS-LIMPIEZA-EN-SECO).** `node scripts/devex/copias.mjs inventario --salida <archivo>` lista las que se podrían limpiar. No borra: borrar es orden de Gerencia.
- **Medir (C-MEDICION-DEVEX).** `node scripts/devex/eventos.mjs informe --dias 7`: p50, p90 y p95 de cada tramo, del commit a la versión confirmada en producción. No escribe en ninguna base.
- **Las pruebas de verdad corren en la nube** (verify por commit). En la Mac no se corren baterías completas. Ninguna prueba se borra ni se salta para poner algo en verde.

## CADA COMPUTADORA PUEDE TRABAJAR SOLA (REGLA PRINCIPAL, Richard, 23 dic 2026)

> Sus palabras: _«meta como regla que puedas tener todo desde acá… que cuando vuelva a pasar esto, que la otra computadora se apague y no tengamos contacto… nosotros podamos sobrevivir solos»_.

- Ningún trabajo depende de que otra computadora esté encendida. Lo que solo vive en una (claves, guiones, memoria, ramas sin subir, herramientas para compilar, tareas programadas) se copia a la otra apenas se pueda.
- Toda rama se sube a GitHub el mismo día. Lo que solo está en una carpeta local cuenta como perdido.
- Si la otra computadora no responde, su parte se aparta y se sigue con lo demás. Nunca se para todo por esperarla.
- Se trabaja en varias partes a la vez, cada una en su copia y su rama, avisando antes quién toca qué archivo. A main sube una sola sesión a la vez.
- Lo que falta para la independencia se lleva en una lista fuera del repositorio (es público): qué falta, dónde está y cómo se comprueba.
- Las claves nunca viajan por GitHub ni por mensajes: solo por la red de la casa, de una computadora a la otra.
- Para instalar los paquetes hace falta la misma versión de Node que usa la nube. Con una vieja, `npm ci` falla diciendo que falta `msw`: se corre `npx -y npm@11 ci`.

## NINGÚN ANUNCIO EMERGENTE SIN TOPE (REGLA PRINCIPAL, Richard, 16 dic 2026)

> Sus palabras: _«molesta mucho… una página profesional no puede tener el mismo banner mostrándose cada rato. Eso es inaudito… Registra un camión cuando ese no es el fuerte… lo que buscamos son restaurantes… si hay un toggle, desconéctalo, que no salga más desde el servidor»_.

- Todo anuncio emergente o banner que salga encima (web, Driver, la app Divoox, Merchant) lleva SIEMPRE: tope por persona (dos veces como mucho, nunca dos días seguidos; si lo cierra o toca el botón, no vuelve), meta de alcance (personas distintas; al llegar se apaga solo), interruptor en el servidor (Configuración → «Anuncios emergentes», lo apaga al instante sin compilar) y fecha de fin.
- Vive en una sola pieza (`packages/compartido/src/anunciosInternos.ts` y `/datos/anuncios-internos`). Mirar no escribe en la base: solo la primera vez de cada persona, una fila.
- Lo que buscamos ahora son restaurantes: nada de camiones sin orden escrita de Richard. Candado C-ANUNCIOS-CON-TOPE.

## CADA NOVEDAD PARA LOS CONDUCTORES DEJA SU AVISO LISTO (REGLA, Richard por Gerencia, 13 dic 2026)

- Si una rama cambia algo que el conductor tiene que saber (una función nueva, un arreglo, un paso distinto en Driver), agrega en el mismo cambio su novedad: un archivo nuevo en `apps/servidor/src/novedades/` (`node scripts/devex/novedades.mjs nueva novedad-AAAA-MM-DD-algo`), en español y en inglés, con su botón y su país si aplica. El índice `NOVEDADES_CONDUCTORES` se genera solo (C-NOVEDADES-UN-ARCHIVO). Al llegar a producción aparece como borrador en «Avisos a conductores» para que Gerencia lo revise y lo mande; nunca sale solo. Candado C-AVISOS-GENERALES.

## LO QUE PIDE UNA GERENCIA ES UN CASO CON NÚMERO, Y LA SESIÓN LO ANOTA SOLA (REGLA PRINCIPAL, Richard, 25 dic 2026)

> Sus palabras: _«ya no aguanto más estar perdiendo el hilo de un tema… tiene que ser algo muy completo, no algo por la mitad»_.

- Todo lo que pide un Gerente de Zona, un Gerente de Operaciones o un Fleet Partner es un **caso de soporte** con su número (`C-214`). Cada persona tiene su código por ciudad (`VAL-1`). Nada de eso vive en la memoria de una sesión ni en un documento suelto.
- **Cuando Richard nombre un código (`VAL-2`) o un número de caso (`C-214`), la sesión lo busca y anota sola**, sin que él lo pida: `node scripts/casos/caso.mjs ver C-214`, `… buscar VAL-2`, `… abrir VAL-2 --resumen "…"`, `… anotar C-214 …`, `… cerrar C-214 …`. Lo que la sesión averigüe o haga sobre ese caso queda anotado en el caso en ese mismo trabajo.
- **Dos capas, siempre.** Lo que va en `--entendimos`, `--hicimos`, `--falta` y `--te-toca` le llega por correo a quien pidió el caso, en palabras simples. Lo técnico (tablas, commits, consultas) va en `--interna` y nunca sale. Esperar al Gerente exige decirle qué le toca; cerrar exige problema, causa, solución y tema.
- El token de la puerta vive en `~/.config/tumbite/casos-soporte-token` (fuera del repositorio). Nada se escribe a mano en la base de producción: los casos se abren y se mueven por la puerta o por la pantalla «Casos» del superadmin.
- Diseño: `docs/CASOS-DE-SOPORTE-GERENCIAS.md`. Candado C-CASOS-SOPORTE.

## UN SOLO GERENTE DE ZONA, SIN LÍNEAS CON JEFE (REGLA PRINCIPAL, Richard, 30 nov 2026)

- **Antes de tocar líderes, equipos, invitaciones, registro con código, publicidad, videos o textos de conductores, se lee `docs/MODELO-GERENTE-DE-ZONA.md`** (copia de la fuente única de Gerencia). Si un pedido lo contradice, se para y se dice en una línea qué regla choca.
- En cada zona manda UN Gerente de Zona con un solo código. No existen «presidentes» ni «dueños de línea» con su código, su QR, aceptar o rechazar, sacar gente ni avisos de pánico. Las líneas de taxi solo se INVITAN a unirse al equipo del Gerente. Palabras: «equipo», «Gerente de Zona», «únete al equipo de …».
- Lo que quedó del modelo viejo está apagado con la bandera `LINEAS_CON_JEFE_ACTIVAS` (`packages/compartido/src/modeloZona.ts`, candado C-MODELO-GERENTE-ZONA). Solo se enciende con orden escrita de Richard. En los datos el equipo del Gerente sigue guardado como «línea»: eso nunca se muestra.

## CADA CASO CON DECISIÓN VA EN SU PROPIA TARJETA, CON SUS BOTONES DENTRO (REGLA PRINCIPAL, Richard, 17 dic 2026)

> Sus palabras: _«Siempre tengo que preguntar porque no recuerdo si es el de abajo o el de arriba. Es muy confuso este panel»_.

- En toda lista donde hay que decidir algo (aprobar, rechazar, acreditar, pagar, firmar…) cada caso es UNA tarjeta (`TarjetaCaso` dentro de `ListaCasos`, `apps/panel/src/panel/armazon/Piezas.tsx`): arriba la persona y el monto (verde si es ganancia, rojo solo gasto o pérdida), en medio los datos, y abajo, DENTRO de la tarjeta, los botones. Espacio claro entre tarjetas; borde fino, sin franjas de color.
- Los botones dicen a quién afectan («Aprobar y pagar a Edduin RODRIGUEZ», «Rechazar y devolver a Valentina»); donde se mueve dinero, la confirmación repite el nombre y el monto. Nunca «Aprobar» a secas en una lista de casos.
- Cada tarjeta dice la CIUDAD donde pasó el caso, arriba y junto al nombre (`ciudad=`; la del viaje o comercio, y si no, la del conductor), y toda lista con más de una ciudad lleva su filtro por ciudad (`useFiltroCiudad`). En «Viajes pagados con saldo en revisión» también dice de dónde salió el saldo (recarga, bienvenida, promoción con su nombre, regalo). Pedido de Richard, 17 dic 2026.
- Una pantalla nueva con una lista de decisiones usa la pieza. Candado C-TARJETA-POR-CASO (el barrido de `armazon/tarjetaPorCaso.test.tsx` lo exige; las exentas llevan su motivo escrito en el propio test).

## EL MENÚ DEL PANEL VA POR USO: LO DIARIO ARRIBA, LA CONFIGURACIÓN ADENTRO (REGLA PRINCIPAL, Richard, 25 nov 2026)

> Sus palabras: _«todo lo que se usa del día a día debe estar allí… todo lo que sea configuración, metido en configuración… verificación debería estar abajo de resumen porque es el botón que uno más usa. Dale prioridad a lo que tiene prioridad»_.

- El menú del superadmin (y de todo panel) va en este orden: OPERACIÓN (lo del día, por frecuencia: Resumen y justo debajo Verificaciones, luego Pedidos en curso, Tickets, Camila…), PERSONAS, y lo demás; al final, SISTEMA Y CONFIGURACIÓN con lo que se toca cada mes o casi nunca (Configuración, Países y servicios, Ciudades, Zonas, Franquicias, Equipo interno, Para aprobar).
- Lo que es configuración (abrir países, compuertas, límites por moneda, tarifas por país) va dentro de Configuración, nunca suelto en el menú del día. Ningún botón de configuración se llama como una tarea diaria («Moto · Abrir y aprobar» pasó a «Países y servicios»).
- El orden vive en una sola pieza (`ORDEN_MENU_ADMIN` en `apps/panel/src/panel/armazon/menus.ts`) con su candado C-MENU-POR-USO. Una pantalla nueva entra en su grupo por cuánto se usa.
- Medir el uso real: hoy no hay forma de contar qué pantallas se abren sin escribir en la base por mirar (YaDominios Cloud no trae Analytics Engine); el orden sale del encargo de Richard y queda anotado en FILA.md hasta poder medirlo.

## NADIE DICE «ASISTENTE VIRTUAL» SI NO SE LO PREGUNTAN (REGLA PRINCIPAL, Richard, 18 nov 2026)

> Sus palabras: _«cuando dice que es asistente virtual, hasta ahí llegó todo… no quieren que les atienda una máquina… No usar la palabra asistente virtual. Ponga una regla a nivel en todo Divoox. Nosotros no estamos mintiendo: si una persona le pregunta, le dice que sí. Pero si nadie le está preguntando, ¿para qué tiene que decirlo?»_.

- Camila (y cualquier asistente de Divoox) se presenta como «Camila, del equipo de soporte». NUNCA dice por su cuenta «asistente virtual», «inteligencia artificial», «bot» ni nada parecido: ni en el chat de la web, ni en las apps, ni en el correo, ni en SMS o WhatsApp, ni en avisos, en ningún país.
- No existe aviso de primer mensaje ni interruptor para encenderlo. No se vuelve a construir sin una orden expresa de Richard.
- No se miente: si la persona pregunta si habla con una persona o con una máquina, la respuesta es la verdad, desde el código.
- Tampoco va en los textos que presentan a Camila al público (Docs, la web, las tiendas). Los textos legales (la política de privacidad) sí dicen cómo se procesan los mensajes: eso es lo que respalda que no mentimos.
- Candado C-CAMILA-SIN-AVISO en `CANDADOS.md`.

## NO SE ARRANCA EN UN PAÍS SIN LA MARCA EN PROCESO DE REGISTRO (REGLA PRINCIPAL, Richard, 13 nov 2026)

> Sus palabras: _«no podemos arrancar en Venezuela si la marca por lo menos no está en proceso de registro… lo mismo cuenta para Estados Unidos»_.

- Antes de encender cualquier servicio en producción para un país, la marca Divoox tiene que estar al menos presentada para registro, en la clase principal más cercana a lo que hacemos. Las demás clases se agregan después.
- **Ajuste de Richard (14 nov 2026):** la marca ya está presentada en Estados Unidos (número de serie 50218051) y el .com es nuestro. Con eso NO se frenan las pruebas ni el piloto con un grupo pequeño en Venezuela: Moto, Carro y los demás servicios se abren allá para probar. La solicitud venezolana se presenta en paralelo (meta: alrededor de un mes; límite de prioridad: 14 de mayo de 2027). Sus palabras: _«eso no puede frenar lo que estamos haciendo… lo que estamos haciendo es retroceder en vez de adelantar»_.
- Estados Unidos primero (cambio del 14 nov 2026, por consejo del contador de Richard: trámite transparente y su fecha da seis meses de prioridad en Venezuela por el Convenio de París); Venezuela en paralelo y siempre dentro de esos seis meses. Cada país sigue necesitando su propia solicitud presentada antes de encenderse. El trámite lo hacemos nosotros mismos, por la vía más económica. Plan y estado: `docs/PLAN-REGISTRO-DE-MARCA.md`.
- Pagar las tasas y firmar la solicitud es de Richard; todo lo demás (búsqueda, formularios listos, archivos del logo) es de la IA.

## NO ES UN MVP: SE TERMINA CADA PANTALLA Y SOLO SE MUESTRA LO TERMINADO (REGLA PRINCIPAL, Richard, 3 nov 2026)

> Sus palabras: _«nosotros no estamos haciendo un MVP. Estamos haciendo la aplicación para terminarla y lanzarla e ir probándola en producción en vivo… todo detalle que haya, tenemos que acabarlo… ya no ponga pronto… vamos a mostrar lo que esté terminado»_.

- Cada pantalla se entrega terminada y bonita: textos que caben (nada partido en dos renglones como «Mercad / o»), dibujos a su tamaño, nada que empuje lo importante hacia abajo.
- **Prohibido «Pronto», «Muy pronto», «En construcción» y las listas de «Ejemplo» de lo que vendrá** en lo que ve el cliente, el restaurante o el repartidor. Lo que no está terminado no se muestra; aparece solo el día que funciona en esa ciudad (C-SOLO-LO-TERMINADO). Se exceptúa el aviso real de que una zona todavía no tiene cobertura.
- Antes de rehacer una pantalla se mira con REA cómo la tienen los grandes y se copia su estándar.

## CADA IDIOMA LLEVA SUS CAPTURAS Y SUS EJEMPLOS (REGLA PRINCIPAL, Richard, 15 nov 2026)

> Sus palabras: _«si se cambia el idioma también se tiene que cambiar la captura de pantalla… la persona que habla inglés está viendo ese tutorial porque quiere leer y ver la captura… el texto con la captura en otro idioma nos presenta como una empresa inepta… una persona en el estado de Michigan no va a estar mirando El Vigía»_.

- **En inglés, todo es de Estados Unidos:** la pantalla en inglés Y los ejemplos de allá. Ciudad, direcciones, moneda y formas de pago de Estados Unidos (Novi, Michigan, que es donde estamos; también sirven Detroit u otra ciudad conocida). Nada de El Vigía, bolívares ni pago móvil en una guía en inglés.
- **En español, los ejemplos son de ciudades de habla hispana:** El Vigía, Caracas u otra conocida. Eso está bien y se queda.
- Vale para Docs, la web, las presentaciones y las tiendas: una captura con la interfaz en inglés pero con datos de Venezuela cuenta como captura en el idioma equivocado.
- Cada guion de capturas toma las dos: la pasada en español en su ciudad y la pasada en inglés en la suya. El texto de cada idioma describe lo que muestra SU captura (si en inglés no hay pago móvil, la guía en inglés no lo enseña en la foto).
- Una guía que todavía tenga capturas en inglés con ejemplos de otro país está sin terminar: se rehace cuando se toque, y queda anotada en `FILA.md` mientras tanto. Candado C-CAPTURAS-POR-IDIOMA.

## NINGUNA GUÍA DE DOCS SIN CAPTURAS (REGLA PRINCIPAL, Richard, 1 nov 2026)

> Sus palabras: _«no poner ninguna explicación para los usuarios si no tiene una captura de pantalla… eso se vende por imágenes»_.

- Toda guía de Docs lleva capturas de la función: tres o más cuando la función tiene varios pasos, al menos una o dos si es pequeña. Las de funciones que se venden (anuncios, Plus, tarjetas, franquicias) llevan capturas grandes de cada paso: dónde se toca, qué se ve, cómo queda.
- Primero capturas REALES de la app o del panel (sitio de pruebas, con datos neutros). Si la pantalla todavía no existe o no se puede encender, se hace una maqueta fiel y se marca para reemplazarla por la real apenas se pueda. Nunca se deja una guía sin imagen.

## NADA PÚBLICO DICE «STARTUP» (corregida el 30 nov 2026 por orden de Richard vía Gerencia)

- La regla del 1 nov («la startup Divoox») quedó reemplazada por la regla global de empresa grande: ningún texto público dice «startup», «beta» ni «estamos empezando» (web, Docs, buscadores, Camila, correos, apps). Divoox se presenta como «Divoox», «la plataforma Divoox» o «la app Divoox». Candado C-SIN-STARTUP (`apps/panel/src/sitio/textosPublicos.test.ts`).

## LA PÁGINA DE PROGRESO SE ACTUALIZA CON CADA TRABAJO Y SU LINK VA AL PIE (REGLA PRINCIPAL, Richard, 1 nov 2026)

> Sus palabras: _«en vez de actualizar un archivo MD para mí, me actualices un link que yo y mi equipo veamos cada actualización… con barras de proceso… y que cuando yo haga del lado mío lo que tenga que hacer, pueda ponerle que ya fue hecho… de manera que usted las pueda leer»_.

- **La página:** https://divoox-progreso.sitios.dev (sitio `divoox-progreso` de YaDominios Cloud, conectado a la rama `progreso-sitio`, que solo lleva la carpeta `progreso/`).
- **Antes de cada respuesta a Richard** se leen sus marcas: `bash scripts/progreso/leer-marcas.sh`. Lo que marcó como hecho se comprueba en su fuente, se quita de «Esperando por ti» y se dice qué se destrabó.
- **Después de cada trabajo** se edita `progreso/datos.json` (fecha `actualizado`, `ahora`, `proximo`, `esperando`, avance de `partes` y `etapas`, una entrada nueva arriba en `bitacora`, `incidencias`), se hace commit y se publica con `bash scripts/progreso/publicar.sh`.
- **El link va al pie de cada respuesta a Richard**, solo, en su propio bloque copiable (es la excepción a la regla del podcast: él lo pidió).
- Los puntos de `esperando` usan un `id` fijo (minúsculas y guiones): su marca se guarda con ese id. No cambiar un id ya publicado.
- **Cada punto de `esperando` lleva su `numero` fijo y Richard lo nombra así: «Progreso 3»** (pedido suyo del 14 nov 2026). El número nunca cambia ni se reutiliza, aunque el punto se cierre o se quite: un punto nuevo toma `siguienteProgreso` de `datos.json` y ese contador sube en uno. Cuando Richard diga «en el progreso 5 ya hice tal cosa», se busca ese número en `datos.json`.
- **Nada privado en la página** (el repositorio es público): ni claves, ni el EIN, ni la dirección del superadmin, ni datos de clientes. La clave del equipo para marcar está en `~/.config/tumbite/progreso-clave`; en el repo solo va su huella.

## SE TRABAJA 24 HORAS, TODOS LOS DÍAS, CONTRA RELOJ (REGLA PRINCIPAL, Richard, 1 nov 2026)

> Sus palabras: _«trabajamos 24 horas, día y noche sin parar… no hay horario fijo aquí para trabajar. Todos los días estamos trabajando porque… estamos contra reloj. Queremos urgente, lo más pronto posible, que nuestra startup Divoox esté lista»_.

- No hay horario: la fábrica corre cada hora, día y noche, también fines de semana (tarea programada «fabrica-divoox», cada hora).
- Nunca se deja un trabajo «para mañana» ni se espera a que Richard vuelva para seguir con lo que no depende de él.
- Cuando la fila se vacía, la IA no se queda quieta: relee el roadmap, la comparación con los grandes y el repaso de las tres apps, y llena la fila con lo siguiente que acerque el lanzamiento (primero lo que toca a clientes y dinero, después el pulido de las tres apps).
- Varias sesiones a la vez sobre la misma carpeta se reparten la fila por bloques escritos en `FILA.md` (`[sesión: nombre]`) y guardan solo sus propios archivos (`git commit -- <archivos>`), para no pisarse.

## LA FÁBRICA: FILA.md ES EL RUMBO Y LA SESIÓN NO SE PARA (Richard, 29 oct 2026)

- `FILA.md` es la única lista de trabajo de la IA, en orden. Se ejecuta punto por punto sin cerrar el turno.
- El gancho Stop (`scripts/fabrica/seguir.sh`) no deja terminar mientras quede un `[ ]`; la tarea programada «fabrica-divoox» la retoma cada dos horas si la sesión quedó quieta.
- Lo trabado por Richard se marca `[!]` y se sigue. Freno manual: archivo `.fabrica-pausa`.

## EL ROADMAP SE EJECUTA EN PILOTO AUTOMÁTICO (Richard, 29 oct 2026)

> Sus palabras: _«cuando tengas el plan, arranca en piloto automático. No tienes que pedirme permiso, porque estamos trabajando con ingeniería inversa… los estándares del mercado los buscamos por medio de REA y los instalamos»_.

- `docs/ROADMAP-DIVOOX.md` se ejecuta de corrido, etapa por etapa, sin pedir permiso entre puntos. Cada función: REA, ficha, prueba en rojo, construir, publicar.
- Lo que solo puede hacer Richard se agrega a su lista (`PENDIENTES.md`, 👤) en el momento y se sigue con lo demás.

## CADA ACTUALIZACIÓN RENUEVA LAS CAPTURAS DE LA TIENDA (REGLA PRINCIPAL, Richard, 20 dic 2026)

> Sus palabras: _«cada vez que se actualiza la aplicación, las pantallas nuevas se tienen que poner, entonces también quitar las pantallas viejas del Play Store… colocar el máximo que deja de pantallas… las pantallas completas, sin tantas letras por los lados, sino como son, sin marketing que cargue… para que cuando alguien las abra, se le abra completo en su pantalla y la aprecie más»_.

- Cada versión que cambia pantallas lleva, en el mismo trabajo, las capturas nuevas de la ficha de Google Play (y de la App Store): se quitan las viejas y se ponen las nuevas. Una ficha que muestra pantallas que la app ya no tiene está sin terminar.
- Siempre el máximo que deja la tienda: ocho capturas de celular por idioma en Google Play. Lo nuevo va primero.
- A pantalla completa, la pantalla real tal cual: sin marco, sin títulos, sin texto a los lados y sin adornos. Salen de la app real (emulador o teléfono), nunca de una maqueta.
- Cada idioma con sus ejemplos (C-CAPTURAS-POR-IDIOMA): en español una ciudad de habla hispana; en inglés una ciudad de Estados Unidos, con dólares y millas.
- Tamaño que acepta Google: el lado largo no pasa del doble del corto (por ejemplo 1080 × 2160) y PNG sin transparencia.
- Las capturas van en la misma edición que la versión (`CAPTURAS=<carpeta>` en `scripts/tiendas/publicar-google-play.mjs`). Si la versión ya está en revisión, no se toca la ficha (C-PLAY-NO-CANCELAR): las capturas quedan listas y se suben apenas Google apruebe.
- Siguen el APTO del auditor de tiendas y las capturas sin datos reales.

## CADA ACTUALIZACIÓN DE LAS APPS SE SUBE A GOOGLE PLAY (Richard, 29 oct 2026)

> Sus palabras: _«cada que hagas una actualización, pasar esa actualización directo a Google… cuando ellos verifiquen, toda esa cola de actualizaciones va a valer para ellos»_.

- Cada vez que se publica un cambio que toca una app (cliente, Driver o restaurante), se compila esa app y se sube a la pista de producción de Google Play, la que revisa Google: `node scripts/tiendas/compilar-y-subir.mjs <app>` (compila con EAS, espera y sube con la cuenta de servicio). Se juntan los cambios del día en una sola compilación por app cuando son varios seguidos.
- **Ajuste de Richard (15 nov 2026):** no se espera su «compila y sube» ni un permiso aparte. Lo que esté funcional y comprobado se compila y se sube a las tiendas en el mismo trabajo. Sus palabras: _«todo lo que se haga, que esté funcional, que usted considere que está bien, se publica y punto»_. Siguen el APTO del auditor de tiendas, el candado de no cancelar una revisión en curso y una sola compilación por app con los cambios del día. Nunca se dice «publicado» de algo que solo llegó a la web: se dice si llegó o no a la tienda.
- **CORRECCIÓN (30 oct 2026, C-PLAY-NO-CANCELAR):** subir una versión nueva CANCELA la revisión que Google tiene en curso y la fila empieza de cero (Divoox y Driver acumularon nueve envíos cancelados así y nunca llegaban a aprobarse). Mientras una app espera la aprobación de Google NO se sube nada: el script lo impide con el candado `~/.config/tumbite/play-en-revision/<paquete>`. Cuando Google la aprueba, se borra el candado y se sube todo lo acumulado en una sola versión. Antes de decir «en revisión», se comprueba en la consola (Actividad de envío), no en la salida del script.

## Los estudios de Richard se consultan SIEMPRE (dictado el 14 oct 2026)

- Carpeta `Proyectos Para estudiar y copiar clonar ideas /` (con espacio al final del nombre; se queda en el repo). Tiene estudios profundos, con fuentes, de cómo funcionan DoorDash, Uber Eats, Rappi y el reparto de comida en general. Richard los suma cuando encuentra más.
- **Se consultan cada vez que se va a construir una parte, cuando se sospecha que algo no está bien, o cuando llega una orden de desarrollar algo:** se busca en los estudios qué dicen de esa parte y se compara con lo que ya tenemos. Lo que no tengamos se anota como brecha; lo que coincide se confirma. Se sigue sacando información de ahí hasta que una comparación salga sin diferencias.
- **No se le pregunta a Richard si quiere una herramienta que los grandes ya tienen (dictado el 14 oct 2026).** Se copia como la hacen ellos, con interruptor para que el usuario final decida (PIN sí/no, en la puerta o en mano), se decide cómo encaja y se le presenta el plan. Se le pregunta solo lo que únicamente él puede dar: una cuenta, una clave, dinero, un dato legal. Todas las herramientas de los estudios son importantes; ninguna se descarta por «menos prioritaria».
- La comparación viva está en `docs/COMPARACION-CICLO-PEDIDO.md` (sección «Los estudios de Richard»). Cada hallazgo nuevo se anota ahí con la página del estudio de donde salió.

## REA ES LA HERRAMIENTA PRINCIPAL. SE USA DE VERDAD (REGLA PRINCIPAL, Richard, 28 oct 2026)

> Sus palabras: _«he hecho cosas que son un estándar del mercado, y sin REA me ha salido mal, llena de errores… use REA, pero que la use de verdad, porque es la única manera que podemos ver exactamente cómo funciona y cómo está estructurada cualquier función… si sale algún problema o algún error, utilizar la herramienta principal que tenemos, que es REA»_.

1. **Toda función importante arranca con REA ejecutado de verdad**, con evidencia y hash guardados en `docs/investigaciones-rea/` (paquete `evidencia-rea-*.json`). Leer documentos públicos sin correr REA no cuenta como «investigación con REA».
2. **Qué se analiza con REA:**
   - la web pública de los grandes, como visitante (capturas, red, estructura de la página);
   - proyectos de código abierto del mismo rubro cuya licencia lo permita (por ejemplo, apps de transporte abiertas), para ver máquinas de estado, tarifas y despacho reales;
   - **nuestras propias apps y el sitio de pruebas**, siempre.
3. **Todo error o problema en lo que se está construyendo se investiga primero con REA** sobre nuestra app (qué llama, qué guarda, qué responde), antes de tocar el código. Después va la prueba en rojo y el arreglo.
4. **El límite legal sigue igual:** no se descompilan las apps de Uber, DiDi u otros terceros, no se usan cuentas, no se saltan anti-robots y no se captura tráfico ajeno. Lo prohíben sus términos y expondría a Windoce.

## CADA PAÍS ES SU PROPIO SISTEMA (REGLA PRINCIPAL, Richard, 28 oct 2026)

> Sus palabras: _«el sistema de Estados Unidos es uno y el sistema de Venezuela es otro. Entonces, separémoslos… cada vez que hagamos un cambio, tenemos que indicar para dónde va ese cambio»_.

1. **Al crear una cuenta (empresa de Flex, restaurante, conductor) se elige el país**, y el país decide: formas de pago, moneda, cómo se ubica al destinatario, qué datos se piden y qué exige la app. Vive en un perfil por país en código (una sola pieza), nunca repartido en condiciones sueltas.
2. **Todo cambio dice a qué país aplica** (Venezuela, EE. UU., Colombia o todos): en el commit, en el documento de la fase y en el reporte a Richard.
3. **Antes de construir para un país se estudia con REA el software más popular de ese país** (en Venezuela: MRW, Zoom, Tealca y las apps locales), se copia su estándar y, si se puede, se mejora. La evidencia queda en `docs/investigaciones-rea/`.

## TODA FUNCIÓN NUEVA SE TERMINA DE PUNTA A PUNTA (REGLA PRINCIPAL, Richard, 28 oct 2026)

> Sus palabras: _«si agregamos una función, terminarla y no dejarla por la mitad»_.

- Una función nueva no está hecha hasta que la persona final la puede usar: servidor, panel, apps (cliente, conductor, restaurante según toque), Docs y web, pruebas y publicación (encendida en pruebas; en producción por país cuando Richard lo decida). Las fases son pasos internos del mismo trabajo, no entregas a medias.

## TODA CASILLA DE DIRECCIÓN SUGIERE DIRECCIONES REALES (REGLA PRINCIPAL, Richard, 28 oct 2026)

> Sus palabras: _«todo lo que sea búsqueda de direcciones en todas las aplicaciones… la sugerencia de direcciones va a estar aplicada a todas las búsquedas de ahora y a las futuras»_.

- Toda casilla donde alguien escribe una dirección (portada, comida, Moto recogida y destino, Flex, envíos de A a B, restaurantes, centros, direcciones guardadas, cambiar la dirección de un pedido, y cualquier pantalla futura) usa la pieza única de sugerencias: `CampoDireccion` (web: `apps/panel/src/sitio/CampoDireccion.tsx`; apps: `packages/movil/src/CampoDireccion.tsx`), sobre el hook `useSugerenciasDireccion` de `packages/compartido/src/lugares.ts`.
- Al elegir una sugerencia se guardan sus coordenadas reales. PROHIBIDO un `<input>` o `TextInput` suelto para una dirección. Candado C-DIRECCION-SUGERENCIAS.
- La llave de Google va SIEMPRE por el servidor (`/datos/lugares/*`), con los topes diarios de Google Cloud.

## «No inventemos la rueda» (eslogan y regla, Richard, 18 oct 2026)

Se copia el **estándar del mercado** de reparto (DoorDash, Uber Eats, Rappi): la interfaz, los menús, el orden de las cosas y los flujos. Buscador arriba, «Hola, fulano», logo, campana, cupón, servicios, y abajo lo que publicó el vendedor. Cambiamos colores, marca y lo nuestro; no la estructura. Antes de diseñar una pantalla se pregunta «¿cuál es el estándar?» y se copia, salvo motivo de negocio escrito. Richard autorizó estudiar los planos de los grandes con REA y observación pública (no se descompilan sus apps de tienda: lo prohíben sus términos y expondría a Windoce; no hace falta).

## NADA SE IMPROVISA: SE BUSCA AFUERA, SE COPIA Y SE MEJORA CON LOS USUARIOS (REGLA PRINCIPAL, Richard, 29 oct 2026)

> Sus palabras: _«no estamos improvisando nada… no vamos a inventar nada. Siempre vamos a buscar la lógica… mejorar lo que ya existe… con práctica, con opinión de los usuarios… adaptándonos a un país, a una ciudad»_.

- Ninguna función ni decisión de producto sale de «la lógica» de la IA: sale de cómo lo hacen los grandes (REA, estudios de Richard, documentación pública), con su fuente anotada.
- Se mejora solo cuando no afecta nada, y sobre todo con lo que dicen los usuarios, la práctica y la adaptación a cada país y ciudad.
- Richard no tiene experiencia en startups de reparto: la IA nunca le pide que decida cómo funciona algo que el mercado ya resolvió; le trae cómo lo resolvió el mercado.

## Metodología permanente de Tumbite (dictada por Richard, 18 oct 2026)

REA es una herramienta **principal** de investigación y comparación funcional durante el desarrollo, no solo cuando aparecen dudas. Antes de desarrollar o modificar una funcionalidad importante:

1. Investigar cómo la resuelven DoorDash, Uber Eats, Rappi u otras referencias relevantes.
2. Estudiar el **proceso completo**, no solamente una pantalla aislada.
3. Identificar los estándares funcionales que usan esas plataformas.
4. Compararlos con el código actual de Tumbite.
5. Reutilizar lo que ya funciona correctamente.
6. Implementar las capacidades faltantes con nuestro propio código y diseño.
7. Mantener coherencia entre cliente, restaurante, repartidor, servidor y paneles.
8. Diferenciar los comportamientos observados de las reglas internas que no podemos verificar ([OBS]/[DOC] frente a [INF]/[NV]).
9. Probar en staging y publicar en producción por el flujo habitual.

Objetivo: que Tumbite alcance los estándares funcionales de las principales plataformas del mercado. **No improvisar** procesos cuando existen referencias funcionales que podemos estudiar. **No reconstruir** componentes que ya funcionan. **No limitar** artificialmente las funcionalidades por el tamaño de la competencia. **No atribuir al propietario** restricciones o decisiones que no haya expresado.

## Ingeniería con REA: regla permanente (dictada por Richard, 16 oct 2026)

Método completo: `docs/METODOLOGIA-INGENIERIA-REA.md`. Se lee antes de diseñar o modificar cualquier función importante. Aprobada por Richard el 16 oct 2026.

**Toda función nueva importante empieza así, en este orden:**

INVESTIGACIÓN → EVIDENCIA [REA] / [OBS] / [DOC] → DIAGRAMA → COMPARACIÓN CON TUMBITE → DECISIÓN DE ARQUITECTURA → IMPLEMENTACIÓN → PRUEBAS

**No frena lo urgente ni lo simple:** una emergencia (algo roto que afecta usuarios o dinero), un arreglo con causa clara, un texto o un estilo van directo a la prueba en rojo y al arreglo. La ficha, si hace falta, se escribe después. Las restricciones de pagos siguen intactas, y la publicación sigue el flujo permanente (ver «Flujo permanente de publicación»).

- **Antes de diseñar o cambiar una función importante**, en este orden:
  1. Identificar las referencias.
  2. Investigar cómo lo resuelven. REA se usa solo si hay un artefacto **autorizado** y compatible.
  3. Completar con documentación técnica pública y observación directa.
  4. Hacer diagramas de arquitectura, estados, componentes y flujos.
  5. Comparar con nuestro código.
  6. Decidir qué mejorar, reutilizar o simplificar.
  7. Diseñar la solución propia, compatible con la arquitectura actual.
  8. Implementar con pruebas, la primera en rojo, y validar en staging.
- **Referencias:**
  - Comida: DoorDash, Uber Eats y Grubhub.
  - Repartidores: DoorDash Dasher y Uber Driver.
  - Restaurantes: DoorDash Merchant y Uber Eats Manager.
  - Otras plataformas cuando aporten algo.
  - Además, los estudios de Richard (sección de arriba).
- **REA va primero en:** arquitectura de apps, experiencia del cliente, catálogo y carrito, ciclo del pedido, despacho y asignación, tiempo real, apps de restaurante y de repartidor, rendimiento y escala.
  - No se impone en arreglos simples: ahí la prueba directa es mejor evidencia.
- **Cada hallazgo lleva su etiqueta**, y una inferencia nunca se presenta como componente interno confirmado:
  - [REA]: evidencia de REA, con su hash.
  - [OBS]: observación pública.
  - [DOC]: documentación publicada.
  - [INF]: inferencia.
  - [NV]: no verificable.
- **Límite legal (no se negocia):**
  - Nunca se descompila ni se analiza con REA una app o un paquete de terceros sin autorización. Sus términos lo prohíben y REA solo autoriza software propio o con permiso.
  - Nunca se entra a sistemas privados, se usan cuentas, se saltan verificaciones anti-robots o se captura tráfico ajeno.
  - REA se usa sobre nuestras propias apps, el sitio de pruebas y bibliotecas con licencia que lo permita.
  - Los competidores se estudian con su documentación pública y observando su web como visitante.
- **Cada función investigada deja su ficha** en `docs/investigaciones-rea/`, con la plantilla de la metodología: referencia, evidencia y límites, diagrama, comparación, decisión y pruebas de aceptación.

## Leer antes de trabajar

- `docs/DUENOS-DE-MODULO.md` — desde el 16 dic (orden de Richard): cada módulo tiene un dueño cuyo trabajo es decir que NO. ANTES de programar un cambio se busca el módulo y el dueño contesta qué gana, qué puede romper y si puede esperar a la 1.0. Lo que puede esperar va a `docs/DESPUES-DE-LA-1.0.md`, también las ideas de Richard. Solo pasan sin freno las emergencias y «autorizo romper el congelamiento de <módulo>».
- `docs/MODELO-GERENTE-DE-ZONA.md` — UN Gerente de Zona por zona, sin líneas con jefe. Se lee ANTES de tocar líderes, equipos o publicidad.
- `docs/REQUISITOS.md` — documento madre (modelo de dinero, planes, regalos, niveles, fases).
- `docs/PANTALLAS-Y-PLAN.md` — mapa de pantallas y los 10 pasos de la Fase 1.
- `docs/ROADMAP-DIVOOX.md` — EL PLAN MAESTRO desde el 29 oct: estado de cada servicio y las siete etapas en orden. La fila (`FILA.md`) lo sigue. (`docs/ROADMAP.md` queda como historia.)
- `PENDIENTES.md` — la fila; los 👤 dependen de Richard.
- `CANDADOS.md` — índice GENERADO de lo que funciona y no se toca; cada candado vive en `docs/candados/<ID>.md` (`node scripts/devex/candados.mjs leer <palabra>`; uno nuevo con `… nuevo C-NOMBRE`). Nunca se escribe dentro de CANDADOS.md.
- `VERIFICAR-PAGOS.md` — estado del circuito de pagos. Se lee ANTES de decir nada sobre cobros.
- `docs/RESTAURAR-RESPALDO.md` — cómo se restaura la base desde una copia (pruebas y, a mano, producción).
- `docs/CONTRATO-YADOMINIOS.md` — cómo se publica.
- `docs/PLAN-MAESTRO-FASE-2.md`, `docs/INFORME-FINAL-FASE-2.md` y `docs/DECISIONES-RICHARD-FASE-2.md` — la Fase 2 (modelo internacional): el plan, el cierre del 18 oct y lo que solo Richard decide.
- `docs/COMPARACION-CICLO-PEDIDO.md` — cómo funciona de verdad un pedido en DoorDash y Uber Eats frente al nuestro, con las brechas por orden. Se lee antes de tocar el ciclo del pedido.
- `docs/REQUISITO-MONETIZACION-PREPAGO-MULTISERVICIO.md` — requisito permanente de Richard (27 oct 2026): las comisiones se descuentan del saldo prepago del conductor en todos los servicios donde el mercado lo habilite; EE. UU. conserva Stripe Connect. Una sola billetera y una sola capa de políticas.
- `docs/AUDITORIA-DIVOOX-FLEX-2026.md`, `docs/DIVOOX-FLEX-FASE-1-RESULTADOS.md`, `docs/DIVOOX-FLEX-FASE-2-RESULTADOS.md` y `docs/API-DIVOOX-FLEX-V1.md` — Divoox Flex (logística empresarial de paquetes): la auditoría, lo hecho en la Fase 1 y la API. Las rutas viven en `apps/servidor/src/flex/` bajo `/datos/v1/flex`; el panel en `apps/panel/src/panel/flex/` (`/panel/business`); «Mi ruta» del conductor en `apps/repartidor/src/flex/`. Regla: una ruta Flex ocupa al conductor como UNA sola operación (C-FLEX-OCUPACION).

## Identidad de Divoox (aprobada por Richard el 23 oct 2026) — SOLO estos colores

- **La marca pública es Divoox; Tumbite es el nombre interno del proyecto** (tablas, código, repositorio, sitio de pruebas). Solo cambia lo visible.
- **Archivos maestros:** carpeta `identidad-divoox/` en la raíz (manual de marca en PDF, vectores SVG aprobados, PNG, favicon). Las piezas de la web y las apps se generan SOLO desde esos vectores con `node scripts/marca/generar-identidad.mjs` (nunca a mano, nunca estiradas).
- Rojo principal `#F20D20` (acento oscuro de apoyo `#C20A1A`), negro principal `#101010`, blanco `#FFFFFF`, gris de apoyo `#666B73`.
- PROHIBIDO el morado y cualquier otro color de marca. Grises neutros solo para bordes y textos suaves.
- **Excepción decidida por Richard (30 oct 2026): logística tiene su propio color de servicio** (Flex y Envíos), distinto de comida, para reconocer una captura de un vistazo. Referencia: el azul petróleo oscuro con botones azul claro de Amazon Flex (`docs/investigaciones-rea/2026-10-30-amazon-flex-capturas.md`). Vive en `MARCA` como color de servicio; el rojo sigue siendo la marca.
- Reglas del manual: no deformar, inclinar ni poner sombras o efectos 3D; espacio libre alrededor; en tamaño pequeño, el isotipo. El logo completo para fondo oscuro lleva la X roja: nunca sobre fondo rojo.
- Íconos de las apps (variantes oficiales, lámina aprobada por Richard el 3 nov 2026 para que Apple no las lea como apps repetidas): cliente fondo rojo, Driver fondo azul de logística (#1F4D69), Restaurants fondo negro; el mismo isotipo en las tres (C-ICONOS-POR-APP).
- Estilo de referencia: Uber Eats (titular grande, buscador de dirección con pin, comida grande a la derecha), con PIZZAS, no hamburguesas.
- Tipografías: Poppins (titulares y botones) y Montserrat (textos).

## Kit de marca anterior (Tumbite, retirado)

- La carpeta `logo-imagenes-banner-marketing/` (fuera de git) es el kit de Tumbite: ya no se usa para nada visible. La mascota se reemplazó por el isotipo de Divoox.

## Estructura

- `apps/cliente`, `apps/repartidor`, `apps/restaurante` — tres apps Expo (un solo código compartido). Se instalan dependencias con `npx expo install` dentro de cada app.
- `apps/panel` — paneles web (Vite + React).
- `apps/servidor` — servidor Hono; se empaqueta como `_worker.js`. Rutas bajo `/datos`, NUNCA `/api`.
- `packages/compartido` — marca, idiomas, dinero (siempre en centavos enteros).

## Publicación

- Cuenta de YaDominios Cloud y del dominio tumbite.com: tumbite.com@gmail.com (de Richard). No hace falta ninguna API ni credencial para publicar: el sitio se conecta en el panel con el repo y la rama.
- El sitio sirve la landing pública en «/» y los paneles en «/panel».

- Servidor + panel: YaDominios Cloud, sitio conectado a la rama `yapanel-build` (la llena el Action `publicar`).
- YaDominios Cloud no tiene Durable Objects ni cron: el seguimiento en vivo empieza con consultas cada pocos segundos; si hace falta tiempo real con Durable Objects, esa pieza va directo a Cloudflare (regla de Richard).
- Apps: EAS Build → TestFlight y Google Play, cuenta de Windoce LLC.

## Base de datos: cuidado con los cambios de tablas

- `schema.sql` corre en CADA publicación y solo con `CREATE ... IF NOT EXISTS`. Agregar una columna a una tabla que YA existe en producción NO se aplica solo (en SQLite `ALTER TABLE ADD COLUMN` no es idempotente y rompería la publicación).
- Hasta el primer lanzamiento las tablas nacen completas. Después de lanzar, cada columna nueva se hace con una migración aparte (ruta de admin o la API de consultas de YaDominios con el token del panel), anotada en `CANDADOS.md`.

## Todas las pruebas: solo en el sitio de pruebas y con Stripe en modo prueba (regla permanente, Richard, 15 oct 2026)

- Toda prueba nueva de Tumbite se hace en el sitio de pruebas (staging.tumbite.com), **exclusivamente con Stripe en modo prueba**.
- **Prohibido usar tarjetas reales o generar cobros reales para probar**, también en tumbite.com. Lo que pasó: una compra de prueba real de 7,18 dólares quedó abierta desde el 12 oct; Richard decidió no reembolsarla y se marcó como entregada el 15 oct.
- Nada se publica en producción sin pasar antes por staging (flujo permanente, abajo).

## Cada rama se prueba en SU vista previa, no en la fila compartida (Gerencia, 26 nov 2026)

- **Camino normal:** cada rama `fase-*` tiene su propio sitio de pruebas en Cloudflare (`https://divoox-preview-<rama>.windoce1.workers.dev`) con su propia base D1 (`divoox-preview-<rama>`), creada, sembrada y borrada sola (flujos `vista-previa-rama` y `vista-previa-cerrar`). Las ramas corren a la vez; la fila compartida (staging.tumbite.com) queda solo para `main`.
- Desde esta Mac: `node scripts/vista-previa/vista-previa.mjs abrir <rama>` (con el paquete de pruebas ya armado). Guía completa: `docs/VISTAS-PREVIAS-POR-RAMA.md`.
- **Candado C-VISTA-PREVIA-RAMA:** una vista previa jamás usa la base de producción ni la del sitio compartido (el servidor responde 503 sin su marca; el guion se niega con esas bases). Se enciende en GitHub con la variable `VISTA_PREVIA_POR_RAMA=si` y el secreto `CLOUDFLARE_TOKEN_VISTAS_PREVIAS`; sin ellos, las ramas siguen con `pruebas-rama` como antes.

## Flujo permanente de publicación (dictado por Richard, 17 oct 2026)

DESARROLLO → STAGING → PRUEBAS → PRODUCCIÓN. **Toda versión aprobada en staging continúa a producción como parte normal del ciclo**, sin esperar otra autorización. Entregas frecuentes: nada aprobado se queda acumulado sin publicar.

- En producción NO se repite la batería completa que ya pasó en staging: control previo («antes»), puntos de restauración (etiquetas), publicar, y verificación breve («despues») con el verificador de producción.
- Se comprueba que lo publicado sea idéntico al código aprobado en staging (solo pueden diferir documentos).
- Siguen prohibidos sin orden expresa: cambiar configuraciones financieras, activar retiros, activar servicios pendientes (Moto, Carro, reloj de Cloudflare en producción) y cualquier operación con dinero real.
- Si aparece un fallo real, se corrige y se sigue el flujo habitual (vuelve a pasar por staging).

## Perímetro

- Carpeta: solo `/Users/windocellc/Divoox` (renombrada el 31 oct 2026; `/Users/windocellc/tumbite` queda como acceso directo a la misma carpeta).
- GitHub: repositorio `tumbite` de la cuenta conectada en `gh`.
- YaDominios Cloud: solo el sitio `tumbite`.
- Stripe: solo la cuenta de Windoce LLC (modo de prueba hasta probar el circuito completo).
- Cloudflare (Workers externos de la Fase 2, decidido por Richard el 15 oct 2026): cuenta de windoce1@gmail.com (id 4d9e131f2c18bc10ac4700d689d5556c), SIEMPRE en la sesión aparte `HOME=~/.tumbite-cloudflare npx wrangler …` (la sesión por defecto de esta computadora es OTRA cuenta). Solo los Workers `tumbite-tiempo-real` y `tumbite-reloj` (conectados a staging) y `tumbite-reloj-produccion` (el reloj exacto de producción: cada minuto llama a `POST https://divoox.com/datos/reloj`; encendido el 13 nov 2026 con el sí de Richard; candado C-RELOJ-PRODUCCION-CLOUDFLARE).
- Nada más existe para la IA en este proyecto.

## Compuertas

`npm run verify` = typecheck + lint + pruebas con cobertura + build + audit. El pre-push lo exige.
La auditoría de seguridad cubre servidor, panel y compartido; los avisos de las herramientas de compilación de Expo están anotados en `CANDADOS.md` (deuda vigilada).

## Diseño: nada que huela a plantilla de IA (dictado por Richard, 12 oct 2026)

- PROHIBIDAS las franjas gruesas de color arriba o al costado de las tarjetas (la «sonrisa» roja de los formularios). Las tarjetas llevan borde fino gris oscuro (`1px solid #2a2a2a`) y sombra suave.
- Moderno y sobrio: nada de degradados, brillos, emojis ni adornos repetidos que se ven en todas las páginas hechas con IA.

## Cada actualización pone al día Docs Y la web, con capturas originales (dictado por Richard, 18 oct 2026)

- En **cada** actualización visible no basta con actualizar las capturas y las guías de Docs: **también se actualiza la web pública** (la portada, «Cómo funciona», las páginas para restaurantes, repartidores y franquicias).
- **La web solo muestra capturas ORIGINALES de la app real** (las del recorrido, `docs/capturas/recorrido/` → WebP en `apps/panel/public/`). Mostrar pantallas que no son las de la app es engañar al público. Nada de maquetas, dibujos ni pantallas inventadas donde se presente «así es la app».
- Cada vez que una pantalla cambia, su captura en la web y en Docs se rehace en el mismo trabajo (`npm run recorrido:capturas`).
- El texto de la web se refuerza con información precisa de lo que la app ya hace; nunca promete lo que no existe (lo que viene se dice «muy pronto»).
- Las capturas de las tiendas (App Store y Google Play) salen de las mismas originales, y solo se suben cuando las pantallas estén cerradas (ver `docs/AUDITORIA-FINAL-*.md`).

## DOCS PÚBLICOS SOLO PARA CLIENTES Y TERCEROS; EL SUPERADMIN, EN LA AYUDA INTERNA «?» (REGLA PRINCIPAL, Richard, 16 nov 2026)

> Sus palabras: _«solo se pone en público lo necesario para nuestros clientes o terceros; nosotros como empresa y nuestros datos importantes no se ponen en público, y menos cómo funciona nuestro panel de control»_.

- Docs públicos (`/docs`) explican solo lo que usan clientes, restaurantes (su app y su panel), repartidores y conductores, y empresas (Divoox Flex, `/panel/business`), y franquicias.
- **Nada del panel de operaciones (el superadmin) va a Docs**: ni sus pantallas, ni su buscador, ni sus bandejas (tickets, reportes, «Para aprobar»), ni cómo se monitorea, ni el equipo y sus permisos. Eso va en la **ayuda interna**: el botón «?» junto a la campana del superadmin, detrás de su dirección secreta y de la sesión del equipo (`apps/servidor/src/ayudaInterna/guias.ts`, capturas en `~/Divoox-privado/ayuda-interna`, subidas con `node scripts/docs/subir-ayuda-interna.mjs`). Escrita para novatos del equipo, en español e inglés, con capturas. Además, cada parte del superadmin que tiene explicación lleva su «?» al lado (pieza `AyudaAqui`), que abre esa explicación en un panel lateral sin sacar a la persona de donde está.
- Candados C-DOCS-SIN-INTERNO y C-AYUDA-INTERNA en `CANDADOS.md`.

## Docs públicos de cada función (dictado por Richard, 12 oct 2026)

- Toda función nueva visible **para clientes y terceros** lleva su guía en `/docs` (`apps/panel/src/sitio/docs/guias.ts`), en español e inglés, para el público (cliente, restaurante, repartidor, vendedor, empresa), con capturas en `apps/panel/public/docs/`. Nada técnico ni privado (nunca la dirección del superadmin). Lo del superadmin lleva su guía en la ayuda interna «?», no aquí (regla de arriba).

## LA ÚLTIMA VERSIÓN DE DRIVER ES LA MÍNIMA: SE OBLIGA A ACTUALIZAR EL MISMO MINUTO QUE GOOGLE LA APRUEBA (REGLA PRINCIPAL, Richard, 21 dic 2026)

> Sus palabras: _«Uno tiene que forzarlos a actualizar… la gente se sigue quejando en los grupos… actualizó y no funciona porque piensan que la actualización que hicieron era la correcta… salieron dos casi una tras de otra… ya la gente había actualizado en la primera, pero en la segunda no»_.

- **Cada vez que Google aprueba una versión de Driver, esa versión pasa a ser la ÚLTIMA y la MÍNIMA en producción en ese mismo momento.** Quien tenga una más vieja ve la pantalla de actualizar que no se cierra (si está en un viaje, al terminarlo). Nunca queda una versión aprobada sin obligar.
- **Lo hace el servidor solo** (C-VERSION-SOLA): el reloj sube la versión apenas tres conductores la usan (Richard, 21 dic 2026: tres, para que la descarguen apenas esté disponible). Además, quien vea «Publicado» en la consola de Google Play la pone a mano en ese mismo trabajo, sin esperar al reloj, y comprueba en vivo la ruta pública de la versión de Driver. Una subida a la tienda no está terminada hasta que esa ruta dice la versión nueva como mínima.
- **Dos versiones seguidas el mismo día obligan dos veces:** quien actualizó a la primera también tiene que pasar a la segunda. Por eso se junta todo en una sola versión por día (C-PLAY-NO-CANCELAR) y, si sale otra, se obliga igual.
- Divoox (clientes) y Merchant: la versión aprobada pasa a ser la ÚLTIMA (aviso y tarjeta) en el mismo momento; la mínima se sube cuando su pantalla obligatoria sepa esperar un pedido en curso.
- Origen: del 18 al 21 de diciembre se aprobaron seis versiones de Driver y la mínima se quedó en la 0.1.115, porque se ponía a mano. Más de 400 conductores siguieron con versiones viejas sin ningún aviso, y los grupos se llenaron de quejas.

## LOS MAPAS SE PRUEBAN EN VIVO AQUÍ ANTES DE LANZARLOS (REGLA PRINCIPAL, Richard, 21 dic 2026)

> Sus palabras: _«ese mapa hay que probarlo, nosotros lo tenemos que probar en vivo. Y ese ha sido el error de esta aplicación, que nosotros dejamos que otros prueben en otro país sin probar aquí nada… los mapas, todos los probamos acá, hacemos videos, lo analizamos nosotros mismos y hasta que no estemos seguros de que funciona, entonces ahí vemos qué es lo que hay que actualizar y lanzamos las versiones»_.

- Todo cambio de mapa (navegación, cámara, rumbo, ruta, puntero, oferta con mapa, en Driver y en las demás apps) se prueba EN VIVO en Novi, manejando, con el teléfono de Richard, antes de darlo por bueno. El emulador y las pruebas automáticas son el paso previo, no la prueba.
- Cada prueba en la calle se graba en video. El video lo analizamos nosotros (cuadro por cuadro si hace falta) y lo que salga mal se arregla y se vuelve a probar.
- Ninguna versión con cambios de mapa se da por buena ni se anuncia a los conductores de otros países mientras no estemos seguros aquí. Los conductores de Venezuela no son los probadores.
- La carrera de prueba se la prepara la IA (pasajero de prueba, en efectivo, sin cobro real), pero sale cuando Richard dice que está listo, no sola.
- Excepción a «todo cambio de una app va a la tienda el mismo día» (regla de abajo): un cambio de mapa espera la prueba en vivo. Los demás cambios siguen esa regla.

## REGLA ESTRICTA (Richard, 1 dic 2026): todo cambio de una app va a la tienda EL MISMO DÍA

- Lo que se haga en Driver, Divoox o Merchant se compila y se manda a revisión de la tienda de inmediato, el mismo día, con el APTO del auditor-tiendas. No se espera a «probarla afuera» ni a que Richard lo pida.
- Publicar solo la web NO cierra un trabajo de app: el reporte de «hecho» lleva la versión subida a la tienda.
- Si hay una versión en revisión, no se cancela (C-PLAY-NO-CANCELAR): la siguiente queda lista y se sube al salir.
- Origen: el 1 dic, Heriberto, reunido con su equipo en pleno lanzamiento, no veía «Mi equipo»: estaba en la web desde el 30 nov y la app de Play era vieja.

## REGLA (Gerencia, 2 dic 2026): turno de main y verificación de la rama antes de subir

- Una sola sesión sube a main a la vez: se pide turno a Gerencia y se sube en un solo empuje. Las subidas simultáneas se cancelan la verificación unas a otras y frenan a todos.
- Antes de subir a main, la rama tiene que pasar su verificación COMPLETA en la nube (pruebas de la rama o vista previa), no solo las pruebas de los archivos tocados: hay candados que recorren todo el esquema, todas las rutas y todos los textos.
- **Ajuste del 16 dic 2026 (Gerencia, C-VERIFY-PANTALLAS-EN-TRENES):** la rama pasa la compuerta entera menos las pantallas (recorrido y candado visual). Las pantallas corren SIEMPRE en el tren o en la cola antes de main, y nada entra a main sin `verify-listo`. Si una rama toca pantallas, las pide antes de su tren con «[pantallas]» en el commit o con `node scripts/verify/nube.mjs pantallas <rama>`. Motivo: el 16 dic la fila de máquinas de GitHub pasó 230 de 529 minutos en el techo de 40 trabajos; con este cambio, unos 3. Si más de uno de cada cinco trenes sale rojo por pantallas (medidor `scripts/devex/trenes-rojos.mjs`), se vuelve atrás.
- Nunca se salta la compuerta local (--no-verify). Si main está en rojo por otra sesión, se espera su arreglo.
- La referencia visual nueva entra en el MISMO cambio que el diseño.

## SEO técnico de Divoox en todas las páginas públicas

- Entregar cada ruta pública mediante SSR o SSG/ISR. La primera respuesta HTML incluye el contenido de su idioma sin ejecutar JavaScript. Para información cambiante, revalidar en el servidor en 60 segundos o menos.
- Prohibido depender de useEffect o de consultas exclusivas del navegador para textos, métricas, listas, tarifas, preguntas frecuentes o historiales públicos. La actualización interactiva posterior conserva el contenido inicial.
- Usar HTML visible y semántico (article, section, h1 a h3, time, p, table). Un gráfico, canvas, tooltip SVG o bloque JSON aislado nunca reemplaza el texto o los datos visibles.
- Cada URL pública tiene título y meta description propios, dirección canónica correcta y alternates por idioma. Comprobar enlaces del pie, mapa del sitio y respuesta inicial sin JavaScript desde la entrada real.
- Conservar las restricciones de pruebas, paneles, enlaces privados, datos personales y páginas retiradas. Nunca retirar noindex globalmente. Comprobar también X-Robots-Tag.
