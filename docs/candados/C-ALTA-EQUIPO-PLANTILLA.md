## C-ALTA-EQUIPO-PLANTILLA · La bienvenida del alta por WhatsApp no habla de códigos (29 nov 2026, prueba piloto) — todos los países · servidor

- **Qué se rompió:** la plantilla de Meta `divoox_driver_alta_equipo` salió RECHAZADA con motivo INCORRECT_CATEGORY en los dos idiomas. Sin ella, el conductor registrado por el equipo recibía la de «tu cuenta fue activada» y no sabía que podía entrar con su celular.
- **Causa real:** el texto decía «te mandamos un código por WhatsApp» y llevaba el celular como variable; Meta la leyó como de verificación (autenticación), no de utilidad.
- **Qué se hizo:** plantilla nueva `divoox_driver_alta_equipo_2` (es 1421602239836352, en_US 2723038208115289) con las MISMAS dos variables que «activado»: primer nombre y servicios. El envío ya no mete el celular. Creada con `node scripts/whatsapp/enviar-plantilla-a-meta.mjs --enviar`; mientras espera a Meta sale la de «activado» (nunca se queda sin aviso).
- **Prueba:** `whatsappPlantillasSync.test.ts` › C-ALTA-EQUIPO-PLANTILLA (nombre nuevo, sin «código/contraseña/verificar», sin números, y el envío lleva nombre y servicios). Comprobada en rojo.
- **Cómo comprobar:** `node scripts/whatsapp/consultar-plantilla-en-meta.mjs` → `divoox_driver_alta_equipo_2` APPROVED / UTILITY.
- **Qué NO tocar:** no volver a poner «código», «contraseña» ni un número en el cuerpo; no cambiar la cantidad de variables (el envío manda dos). Un texto nuevo va con otro nombre (`_3`).
