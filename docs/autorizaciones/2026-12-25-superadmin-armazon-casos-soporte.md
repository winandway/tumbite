# «Casos» entra al menú del superadmin, debajo de Tickets

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión de casos de soporte para gerencias
Ordenó: Richard
Cita: «ya no aguanto más estar perdiendo el hilo de un tema… tiene que ser algo muy completo, no algo por la mitad»
Commit: c3a341a8789d65a50fe188b10f3353f925b4bbf0

## Qué se cambia

Todos los países; arranca en Venezuela. Del módulo se tocan dos archivos, dieciséis líneas:

- `apps/panel/src/panel/armazon/menus.ts`: una entrada nueva, «Casos» (clave `cases`, con su ícono), en el grupo Operación, justo debajo de Tickets. Es lo que pidió Richard: los casos de las gerencias son trabajo de todos los días.
- `apps/panel/src/panel/armazon/menuPorUso.test.ts`: la prueba que lo exige, en español y en inglés.

No se cambia ninguna pieza del armazón (ni `Piezas.tsx`, ni el orden de lo demás, ni el contador). Las pantallas nuevas (`Casos.tsx` y las suyas) viven fuera del módulo y usan sus piezas tal como están: `ListaCasos`, `TarjetaCaso`, `Pastilla`, `EstadoVacio`, `EsqueletoTabla` y `AyudaAqui`. El contador del menú usa el mecanismo que ya existe (`casosPendientes.ts`, una lectura). Candado C-CASOS-SOPORTE; el orden sigue C-MENU-POR-USO.

## Por qué

Sin la entrada en el menú, la pantalla «Casos» no se puede abrir desde el panel y el equipo no vería lo que piden los Gerentes de Zona, los Gerentes de Operaciones y los Fleet Partners.

## Riesgo y consecuencias

Bajo. Es una entrada más en una lista. La ve solo quien tiene el permiso de soporte; quien no lo tiene no la ve ni pregunta por su contador. Si la pantalla fallara, el resto del menú sigue igual. La prueba en navegador (`scripts/docs/capturas-casos-soporte.mjs`) abrió el menú y la pantalla en escritorio y a 375 px, en los dos idiomas, sin errores de consola y sin desborde.

## Cómo se vuelve atrás

Quitar la clave `cases` de `ORDEN_MENU_ADMIN` y su ícono, o revertir el commit. Un minuto.

## Respuesta del dueño

Contesta: revisor-calidad

Veredicto: APROBADO en la segunda vuelta, revisado hasta `f9023bd300e`.

Qué gana: el equipo encuentra «Casos» debajo de Tickets, con su contador y solo con permiso de tickets; las gerencias tienen «Mis casos» y su guía. La capa interna no llega a ellas. Las tres cosas devueltas quedaron corregidas: la guía dice dónde lo ve el Fleet Partner y que pasada una semana se abre un caso nuevo, y en un caso solo escribe quien lo pidió (403 en el servidor, sin casilla ni botón en la pantalla). Corrí en serie el servidor de casos, «Mis casos» y las guías: 47 archivos, 266 pruebas en verde; en la primera vuelta, las del armazón y las pantallas tocadas.

Qué puede romper: el Gerente de Zona ya no puede escribir en el caso de otra gerencia de su ciudad, solo seguirlo. El contador del menú lee la lista de casos cada dos minutos. No hay captura de «Mis casos» visto por un Fleet Partner; no frena, es la misma pieza y la guía dice dónde está.

¿Puede esperar a la 1.0?: No. El pedido es de Richard y va con los casos de soporte que ya están hechos.
