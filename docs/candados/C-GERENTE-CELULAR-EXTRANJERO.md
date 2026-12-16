## C-GERENTE-CELULAR-EXTRANJERO · el código del Gerente le llega aunque su WhatsApp sea de otro país (8 dic 2026) — todos los países

- **Qué faltaba:** el Gerente de Valencia usa un WhatsApp de España (+34). La entrada del panel del Gerente pasaba por la lista de prefijos de WhatsApp (`WHATSAPP_PREFIJOS`, por defecto +1 y +58), que frena por costo los códigos del público. Con un número de fuera, el código no salía y la entrada respondía «No pudimos mandarte el código».
- **Qué se hizo:** `canalesPara` (telefonoVuelta.ts) recibe `{ equipo: true }` para la gente que Divoox nombró; la entrada del Gerente (`abrirConCodigo` en rutas/agentes.ts) lo usa y manda al número en E.164. El tope diario de gasto de WhatsApp y la avería siguen mandando. El público sigue con su lista de prefijos.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/rutas/agentesCodigoWhatsapp.test.ts` (caso C-GERENTE-CELULAR-EXTRANJERO; en rojo sin el arreglo: no se mandaba nada al +34).
- **Qué NO tocar:** no se quita la lista de prefijos del público ni se usa `{ equipo: true }` en altas, recuperación o registro: solo en la entrada de personas nombradas por el equipo.
