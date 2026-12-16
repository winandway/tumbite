## C-STRIPE-AVISO-EN-VUELTA · nunca se borra el aviso de Stripe de una vista previa que sigue probando (16 dic 2026, sesión DevEx por orden de Gerencia: medir la vista previa en rojo) — todos los países · vistas previas por rama

- **Qué se rompió:** la vista previa del tren del semáforo (corrida 49744885822) cayó en «el aviso real de Stripe deja el pedido pagado». A las 08:08 UTC otra vista previa, al abrirse, borró su aviso de Stripe de prueba (`we_1UnCqx…`) porque su rama ya había entrado a main, mientras ella seguía probando.
- **Causa real:** la poda prometía «nunca en plena vuelta», pero solo lo cumplía para las ramas abiertas. Si la rama ya estaba entera en main, se había borrado o Stripe estaba apretado, borraba el aviso aunque tuviera minutos.
- **Qué se hizo:** `planPodaAvisos` nunca suelta un aviso creado hace menos de una vuelta (`VUELTA_S`, una hora), sea cual sea su rama. Se suelta en la poda siguiente.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/vistaPreviaAvisos.test.ts -t "C-STRIPE-AVISO-EN-VUELTA"`.
- **Qué NO tocar:** no quitar esa guarda para «hacer lugar»: con Stripe lleno, la alarma avisa y se cierran vistas previas viejas, nunca una en marcha.
