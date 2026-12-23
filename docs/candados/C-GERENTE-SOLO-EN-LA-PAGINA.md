## C-GERENTE-SOLO-EN-LA-PAGINA · nadie se postula a Gerente de Zona desde una app ni desde una pantalla con sesión (23 dic 2026, orden de Richard por Gerencia) — todos los países · servidor, web, app Divoox y Divoox Driver

- **Qué se pidió:** el Gerente de Zona es un socio que aporta su capital y se elige por medio de entrevistas. Su formulario vive solo en la página pública `/zone-managers`, a la que se llega desde una campaña. Reemplaza a C-CANDIDATO-GERENTE en lo que toca a la invitación.
- **Qué se hizo:**
  - Servidor: `invitarGerente` sale siempre `null` en el registro (`rutas/cuentas.ts`) y en `GET/PUT /datos/cuentas/lugar` (`lugarEspera.ts`). El campo se queda: las apps instaladas muestran su tarjeta solo si trae algo, así que desaparece ahí sin esperar a la tienda.
  - `POST /datos/cuentas/candidato-gerente` contesta 410 con «Las postulaciones para Gerente de Zona se hacen en divoox.com/zone-managers.», en el idioma de quien lee. No guarda nada ni manda correos.
  - Web: `PuertaCiudad.tsx` ya no invita. Quien espera su ciudad lee «Eres de los primeros en X. Te avisamos apenas lleguemos.» sin que le tape el panel, hasta que toca «Entendido».
  - Camila: a «quiero ser Gerente de Zona» contesta con https://divoox.com/zone-managers en la app, la web y WhatsApp, sin IA; en el correo lo manda su instrucción. No toma datos, no pasa pedidos y nunca lo ofrece (tampoco al hablar de «mi equipo»). Quien tenía una postulación a medias la termina.
  - Docs: `become-zone-manager-your-city` explica que se postula en la página, con las capturas de esa página. La novedad del 15 de diciembre y la ayuda interna dicen lo mismo.
  - Apps: la tarjeta y el formulario salen de `packages/movil` con la próxima versión, en su propia rama.
- **Qué se queda:** la página pública con su formulario, la lista del superadmin con todo lo que ya entró (origen «registro» incluido) y «Demanda por zona».
- **Cómo comprobar (vistas en ROJO con el código de antes, doce pruebas):** `npx vitest run apps/servidor/src/candidatoGerente.test.ts apps/servidor/src/camila/formulario.test.ts apps/panel/src/panel/InvitacionGerenteWeb.test.tsx`.
- **Qué NO tocar:** no quitar el campo `invitarGerente` mientras haya apps instaladas que lo lean; no volver a llenarlo. No borrar las fichas con origen «registro». Quien espera su ciudad nunca se queda sin su mensaje, y ese mensaje nunca dice «no hay servicio» ni «no hay gerente».
