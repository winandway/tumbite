## C-TOPES-PAIS: topes por país y moneda; un país incompleto no se enciende (19 oct 2026)

- **Qué se rompía:** cinco cifras eran únicas para todos los países, en dólares: bono de la oferta abierta (100), precio máximo de una opción (10000), propina máxima (50000) y propina posterior (100 a 10000), monto de cupones (cupones sin ciudad valían en cualquier país) y el tope del reembolso automático por queja. En pesos no servían.
- **Cómo quedó:** `ConfigPais.topes` (`internacional/paises.ts`) y `topesDePais` / `topesDeZona` (`internacional/tarifas.ts`). **Estados Unidos lee las mismas cifras de siempre** (`TOPES_EEUU`; el tope de quejas, el que fija soporte). Otro país usa los suyos, en su moneda. Se aplican en: el despacho (bono), las opciones del menú, la propina al pedir, la propina posterior, la creación y validación de cupones (sin ciudad = solo EE. UU.) y las quejas.
- **País incompleto:** sin tarifas o sin topes no se enciende ningún método de pago ni recarga (409 con el campo que falta), no se activa una ciudad de ese país y no recibe pedidos. Un intento rechazado no guarda nada a medias.
- **Superadmin:** Dinero → país → «Tarifas del país» y «Topes del país» (`TarifasTopesPais.tsx`), en la moneda del país, con el aviso de qué falta y borrador de lo escrito. EE. UU. no se edita ahí.
- **App del cliente:** la propina posterior (con tarjeta) solo se ofrece en pedidos pagados con tarjeta.
- **Cifras:** ninguna para Colombia o Venezuela; las fija Richard. Las de las pruebas son ficticias y viven solo en `apps/servidor/src/pruebas/paisPrueba.ts`.
- **Pruebas:** `topesPais.test.ts` (EE. UU. idéntico; país incompleto; país con topes), `TarifasTopesPais.test.tsx`, y las de tarifas y moneda ajustadas. Rojo comprobado quitando cada parte.
