# Bienvenida con el grupo de WhatsApp de la zona (9 dic 2026)

Orden de Richard para el arranque de Valencia, Maracay y El Vigía: al terminar el registro, el
conductor y el cliente ven una sola vez una ventana que dice que Divoox está abriendo su ciudad y los
invita al grupo de WhatsApp de su zona, donde el Gerente de Zona explica cómo empezar.

Evidencia REA: `evidencia-rea-2026-12-09-bienvenida-grupo-zona.json.gz`
(SHA-256 `ca827fc90b9d8f29c51780190f3ba18aff16c471fe058a79127bfd3bba50b896`, tres registros).

## Lo que hacen los grandes

- [REA] La página pública de requisitos para conductores de Uber, como visitante: después del registro
  el siguiente paso se presenta en un solo bloque («For your next step…», «It's easy to get started»),
  con UN botón de acción y sin texto de relleno.
- [REA] La página pública de Dasher de DoorDash: la bienvenida dice qué sigue y lleva a un solo lugar
  (la orientación), con el botón grande arriba y el resto debajo.
- [REA] La ayuda pública de Uber: el lugar donde se explica cómo empezar queda a mano después, desde la
  cuenta, no solo en la primera pantalla.
- [OBS] En los arranques de ciudad de las apps de reparto de Latinoamérica, la comunidad de conductores
  se organiza en grupos de WhatsApp por ciudad, con un responsable local.
- [INF] Uber y DoorDash no usan grupos de WhatsApp (tienen centros de orientación propios); en una
  ciudad que abre, el grupo del Gerente de Zona cumple ese papel.
- [NV] Cuántas veces y a quién muestran internamente esas bienvenidas no es público.

## Comparación con Divoox

- Ya existía el enlace del grupo del Gerente en «Datos para mi equipo», pero solo lo veía el conductor
  en «Mi equipo»; el cliente no lo veía nunca y nadie lo recibía al registrarse.
- No había un enlace por zona que pudiera cargar el superadmin.

## Decisión

1. Un solo enlace por zona (`zona_grupo_whatsapp`); lo cargan el Gerente de la zona (en su panel) o el
   superadmin (en la ficha de la zona). Gana el último que guarda. Solo enlaces de grupo
   (chat.whatsapp.com).
2. La ventana sale una sola vez (`bienvenida_grupo_vista`), solo a cuentas nuevas (30 días), de
   conductor o cliente, que no sean el Gerente ni cuentas internas. Sin enlace, no sale.
3. Después queda en el menú: «Grupo de tu zona» (Cuenta en Driver, «Mi cuenta» en la app y la web).
4. Un solo botón grande («Entrar al grupo») y «Ahora no», como Uber y DoorDash. Habla como empresa
   grande: nada de «beta», «pronto» ni «estamos empezando».

## Pruebas de aceptación

- `apps/servidor/src/grupoZona.test.ts` (ocho pruebas; ROJO comprobado al quitar la condición de «ya
  la vio»).
- `packages/movil/src/GrupoZona.test.ts` (textos sin palabras prohibidas; ROJO comprobado).
- Candado visual: `driver-bienvenida-grupo` y `cliente-bienvenida-grupo`.
