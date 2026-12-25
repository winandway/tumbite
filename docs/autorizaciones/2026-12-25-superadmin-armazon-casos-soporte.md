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

Contesta: revisor-calidad. DEVUELTO, sin firma.

Qué gana: el menú está bien (`cases` debajo de Tickets, con su permiso, y el segundo `conPendientes` no borra los avisos anteriores). Las 140 pruebas de diez archivos tocados pasan. La capa interna no llega a «Mis casos»: el servidor lee de la tabla pública. Vi las capturas en los dos idiomas: ejemplos neutros, sin «Pronto» y sin nada del superadmin.

Qué puede romper: se devuelve por tres cosas que la persona lee mal.

1. `apps/panel/src/sitio/docs/casosSoporte.ts`, líneas 21, 64, 81 y 124: mandan también al Fleet Partner a abrir la pestaña «Mis casos». No tiene esa pestaña: la sección está al final de su pantalla «Fleet Partner» (`apps/panel/src/panel/MiFlotaSocio.tsx:409`). La guía debe decirlo, en los dos idiomas.
2. El mismo archivo, líneas 29 y 89: prometen que al responder el correo el caso se abre otra vez. Pasados siete días se abre un caso NUEVO con otro número (`apps/servidor/src/casosSoporte/casos.ts:23`). La guía debe decirlo.
3. `apps/panel/src/panel/CasosNotas.tsx:166`: en un caso propio, toda nota de gerencia se firma «Tú». El Gerente de Zona puede escribir en el caso de su Gerente de Operaciones o de un Fleet Partner, y el dueño del caso lee como suyo lo que no escribió. La nota no guarda quién la escribió: o se guarda, o no se firma «Tú» cuando pudo ser otro. Con su prueba en rojo. Visto en el código, sin sonda.

¿Puede esperar a la 1.0?: el pedido no. Estas tres correcciones son cortas y van antes de publicar.

Observaciones que no frenan: el contador del menú lee la lista completa cada dos minutos; `capturasMedidas.json` cambió 77 capturas ajenas que ahora apuntan a versiones nítidas sin subir (hoy caen a la liviana): al publicar, correr `scripts/docs/subir-capturas-grandes.mjs`; no hay captura de la vista del Fleet Partner.
