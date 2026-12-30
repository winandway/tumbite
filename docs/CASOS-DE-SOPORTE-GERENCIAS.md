# Casos de soporte para gerencias — diseño aprobado

Aprobado por Richard el 25 dic 2026, en la sesión de control de Gerencia. Aplica a **todos los países**; arranca en **Venezuela**.

> Sus palabras: «ya no aguanto más estar perdiendo el hilo de un tema… tiene que ser algo muy completo, no algo por la mitad».

Origen: dos casos reales de Valencia que pidió Loriana Ortega, Gerente de Operaciones. La recarga de Omar Flores con un monto distinto (la herramienta estuvo un día parada y nadie le avisó a ella) y el retiro de Jean Castillo con la cédula mal guardada. Hoy hay tres ciudades; tiene que servir para las veinticinco de Venezuela y para Colombia.

Ficha de investigación: `docs/investigaciones-rea/2026-12-25-casos-soporte-gerencias.md`. Candado: C-CASOS-SOPORTE.

## Qué se copia del mercado

- Dos capas de nota: la respuesta pública y la nota interna que no manda correo (Zendesk, Jira, Freshdesk).
- Estados cortos, y la respuesta de quien pidió devuelve el caso al equipo (Zendesk, Intercom).
- El número del caso en el asunto, más una clave opaca en la dirección de respuesta y las cabeceras del hilo (Zendesk, Salesforce).
- Respuestas guardadas a partir de casos resueltos (macros y base de conocimiento).

Es nuestro, no del mercado: el formato `C-214`, el código de la persona por ciudad y la alarma de 24 horas.

## Las piezas

### 1. Código de la persona (`VAL-1`)

- Lo llevan el Gerente de Zona, el Gerente de Operaciones y el Fleet Partner.
- Tres letras de la ciudad (`codigoCiudad` de la zona, la misma pieza del ID de conductores) y un número en orden por ciudad. Un solo contador por ciudad para los tres cargos.
- Nunca se repite ni se reutiliza: el contador solo sube, y el código de quien deja el cargo no vuelve a darse.
- Tabla `soporte_personas`. Se asigna solo: a los que ya existen (una pasada del reloj, en orden de antigüedad) y a los nuevos (la misma pasada y al abrir su panel).
- Se ve en el panel de la persona y en el superadmin.

### 2. Número de caso (`C-214`)

- Un contador único para toda la empresa (tabla `contadores`, clave `caso_soporte`).
- Va en el asunto de cada correo: `[C-214] …`.
- La respuesta cae en su caso sin escribir el número, por tres vías, de más segura a menos: la dirección de respuesta `support+s<clave>@divoox.com` (clave opaca derivada del caso), las cabeceras del hilo, y el número en el asunto. Las dos últimas solo valen si el remitente es la persona del caso.

### 3. El caso

Tabla `casos_soporte`: quién lo pidió (su código), ciudad y país, afectado (conductor, cliente o comercio), tipo (recarga, retiro, verificación, acceso, viaje, otro), urgencia (normal, alta), quién lo lleva, estado y resumen de una línea.

Estados: **recibido → en proceso → esperando al Gerente → resuelto**. La respuesta del Gerente a un caso que lo esperaba lo devuelve a «en proceso». Un caso resuelto sigue abierto 72 horas (agregado de Richard, 25 dic 2026): el correo de «resuelto» lo dice en su pie fijo, una respuesta en ese plazo lo reabre y, si no llega ninguna, se cierra solo. Lo que llegue después abre uno nuevo enlazado. Todo correo de un caso lleva el pie: que sigue abierto y que se responde a ese mismo correo.

La gerencia abre casos por su cuenta (agregado de Richard, 25 dic 2026): con el botón «Abrir un caso nuevo» de su panel, o escribiendo al correo de soporte desde el correo de su cuenta (no el que guardó para recibir sus casos, que nadie confirmó), mientras su cargo siga vigente. El correo de la cuenta tiene que estar confirmado. Un Gerente de Operaciones cuenta solo mientras su Gerente de Zona siga vigente, y su cuenta (se halla por el celular) solo vale con el celular verificado; sin eso sale en la lista «sin correo». Quien ya no tiene el cargo vigente y responde a un caso viejo deja su nota, pero no recibe respuesta de Camila ni abre casos: lo ve el equipo. Los avances solo salen al correo de la cuenta si está confirmado; el correo del panel del Gerente de Zona lo pone el equipo al nombrarlo. Un Gerente de Zona con más de una ciudad no abre por correo: su correo va al equipo, que elige la ciudad al abrirlo. Con un correo sin confirmar nunca se abre nada solo. Ese correo tiene que llegar autenticado; la respuesta es el correo del caso con su número. Varios casos van en paralelo por persona y por ciudad; por correo, hasta cinco nuevos al día.

El código de cada persona se ve en su panel («Mis casos») y en la ficha de su cuenta en el superadmin.

Bitácora en **dos tablas separadas**:

- `casos_soporte_publico`: lo que el Gerente ve, en palabras sencillas. Cada nota lleva cuatro partes: qué entendimos, qué se hizo, qué falta y qué debe hacer él.
- `casos_soporte_interno`: la nota técnica. Nunca sale del equipo.

El código que arma correos, el panel del Gerente y lo que lee Camila solo conoce la tabla pública. Hay una prueba que lo exige archivo por archivo, y otra que siembra una palabra trampa en la capa interna y comprueba que no aparece en ningún correo, en ninguna respuesta del panel del Gerente ni en lo que Camila recibe.

### 4. Puerta para las sesiones de trabajo

- Rutas `/datos/casos-soporte/puerta/*`, con el token `CASOS_SOPORTE_TOKEN` (comparación en tiempo constante y tope de intentos). Sin el token configurado la puerta está cerrada.
- Guion `scripts/casos/caso.mjs`, que lee el token de `~/.config/tumbite/casos-soporte-token`:
  `abrir`, `anotar`, `estado`, `cerrar`, `ver`, `buscar`. Una orden por acción.
- Cada escritura lleva quién la hizo (`--quien`), y queda en la bitácora.
- Regla en `CLAUDE.md`: cuando Richard nombra un código de persona o un número de caso, la sesión anota en ese caso sola.

### 5. Correos

- Uno en cada cambio de estado: recibido, avance, qué necesitamos de ti y resuelto.
- Con `enviarCorreo` y la plantilla de siempre, remitente de soporte, en el idioma de la persona. Pasa por el cupo de correo: tipo `normal`, que se aplaza si el día va lleno, nunca se pierde.
- Al cerrar, aviso al tercero afectado cuando corresponde, por el canal que ya usa (la campana de su app y, si lo tiene confirmado, su correo). Solo dice que su caso quedó resuelto y qué cambió para él.

### 6. Camila contesta sobre los casos

Cuando un Gerente responde el correo o pregunta, Camila dice en qué punto va usando solo la capa pública. Buscador con cinco puertas, de exacta a amplia:

1. Número de caso.
2. Código de la persona: sus abiertos y sus últimos cerrados.
3. Afectado por nombre, celular o últimos números de la cédula.
4. Etiqueta de tipo.
5. Parecido de texto contra las soluciones aprendidas: las tres más cercanas.

Lee primero los resúmenes de una línea y abre solo la bitácora que sirve.

### 7. Consultas por dentro

De solo lectura y limitadas a las ciudades de ese Gerente (`zonasDeSoporte`):

- Identidad y verificación: estado de cédula, cara y licencia; qué se pidió de nuevo y por qué.
- Documentos e imágenes: qué falta, cuál se rechazó, placa y seguro.
- Saldo, crédito y recargas, incluido por qué no recibe viajes.
- Retiros: estado, plazo y datos que no cuadran.
- Viajes: qué pasó, cancelaciones, cargos y alertas.
- Cuenta y acceso: por qué no se conecta, versión de la app, permisos y celular.

Límites, cada uno con su prueba en rojo:

- Nunca manda una foto ni una cédula completa: dice el estado y enlaza a la ficha en el panel.
- No mueve dinero ni aprueba identidades.
- Un Gerente no obtiene datos de otra zona.
- Lo que no resuelve lo pasa al equipo con la ficha ya armada (abre el caso).

### 8. Aprendizaje, con el motor de C-CAMILA-PROBLEMAS

- Cada caso cerrado guarda problema, causa, solución y el correo que funcionó (en el caso), y suma a su tema en una tabla propia, `casos_soporte_soluciones` (una fila por tema y país).
- La tabla es propia porque la de Camila no admite un papel nuevo sin reconstruirla en producción. Lo que se reutiliza es su motor: las mismas frases limpias, el mismo puntaje de parecido, el mismo filtro de datos personales y el mismo umbral de tres. `camila/problemas.ts` no se toca.
- Cuando llega un caso parecido, Camila y la sesión ven primero la solución anterior de ese país.
- La solución la escribe quien cierra el caso (el equipo o una sesión), así que nace aprobada; el equipo puede corregirla o apagarla desde «Casos», y una corrección no la pisa un caso posterior.
- Un problema que se repite tres veces sube solo a la fila para arreglarlo de raíz: sale marcado en «Lo aprendido» y manda un aviso al equipo.
- Nada guarda datos personales ni montos, y una solución es de su país. Para clientes, conductores y comercios no cambia nada.

### 9. Pantallas

- Superadmin: «Casos» dentro de Operación, con lista por ciudad, cuánto lleva cada uno sin moverse y buscador. Cada caso es una tarjeta con sus botones dentro.
- Panel del Gerente: «Mis casos», con su historial y su código arriba.
- Ficha de cada conductor, cliente o comercio: los casos que ha tenido.
- Alarma: un caso abierto sin movimiento por 24 horas avisa al equipo (correo y campana) y sale en rojo. Esperar al Gerente también cuenta: se le recuerda a él y se avisa al equipo.

### 10. Carga inicial

Por la puerta nueva, nunca a mano en la base: los dos casos de Loriana Ortega y los de `docs/CASOS-DE-GERENTES.md`.

## Qué queda fuera, dicho claro

- Camila no ejecuta acciones sobre cuentas desde un caso. Solo lee y explica.
- El Fleet Partner solo ve casos de conductores de su flota.

## Hecho significa

Loriana recibe un correo con su número de caso, responde, y Camila le contesta el estado real. Y desde una sesión se abre, se anota y se cierra un caso con una orden.

## El correo que recibe la gerencia (ajuste del 26 dic 2026, Richard) — todos los países

- Arriba, su código: «Tu código de Gerente es VIG-1. Con él te ubicamos al instante.» Así lo conoce y Gerencia puede ubicarlo por nombre y zona.
- El pie: «En estos días estamos recibiendo muchas consultas. Si tienes otra pregunta sobre este mismo tema, respóndenos aquí mismo, en este correo, antes de escribir por WhatsApp u otro medio…». Mientras el caso camina dice que sigue abierto; al resolverlo, que se cierra solo en 72 horas.
- Firma: «El equipo de soporte de Divoox».

## Fase 0: aviso, grupos, varias ciudades y respuesta preparada (30 dic 2026, aprobada por Richard) — todos los países

- **Aviso al abrir.** El equipo recibe un correo cuando una gerencia abre un caso.
- **Cuatro grupos.** Sin responder, lo tenemos nosotros, esperando al Gerente y cerrado. Rojo solo si nos toca y pasó el plazo (15 minutos lo urgente y lo de dinero, 2 horas lo demás, 24 horas lo ya contestado).
- **Varias ciudades.** El correo de un Gerente con más de una ciudad abre su caso. Si no dice la ciudad, se le pregunta y su respuesta lo pone en la suya.
- **Respuesta preparada.** La IA investiga con los datos de esa ciudad y escribe la respuesta. El equipo la envía, la corrige o la descarta, y cada corrección le enseña. No manda nada sola.
- **Qué falta para que conteste sola (etapa siguiente):** medir cuántas salen sin cambios. El número está en «Lo aprendido».

Candado: C-CASOS-SOPORTE-FASE-0.
