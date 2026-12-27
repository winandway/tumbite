## C-AVISO-CON-GRUPO · Un aviso que debe sonar no llega mudo por haber otro en la bandeja (27 dic 2026) — todos los países · Android, Divoox y Driver

- **Qué se rompió:** en el emulador, con «Llamada perdida» en la bandeja, la llamada siguiente llegó sin sonar. Android lo marcó con el motivo 2048.
- **Causa (leída en el código de Android):** la primera edición de Android 16 junta por su cuenta los avisos sueltos de una app y calla el nuevo ANTES de decidir si suena (`addAutogroupKeyLocked`). Le pasa a cualquier aviso sin grupo: estados del viaje, dinero, pánico, chat, llamada. Ediciones siguientes y Android 15: leído que no.
- **Por qué va en la app:** ni Expo Push ni Firebase tienen un campo de grupo para Android.
- **Qué se hizo:** parche a `expo-notifications` (`scripts/parches/expoNotificationsGrupo.cjs`), solo desde Android 16. Con la app detrás o cerrada, el aviso lo arma el mismo constructor de Firebase, se le pone su grupo y se publica; a Firebase se le dice que no pinte otro. Si algo falla antes de publicarlo, lo pinta Firebase como siempre. Los avisos que pone la propia app también llevan grupo.
- **Un grupo por aviso, sacado de su etiqueta:** «Llamada perdida» sigue reemplazando a la que suena (C-LLAMADA-SUENA).
- **Expo trae la librería ya compilada:** sin `buildFromSource` en el `package.json` de la app, el parche no entra en el APK. El plugin `plugins/avisos-con-grupo-android.js` corta la compilación si falta.
- **Merchant:** no lo lleva; lo decide Gerencia. Para encenderlo: el plugin en su `app.json` y `buildFromSource` en su `package.json`.
- **Cómo comprobar:** `npx vitest run packages/compartido/src/avisosConGrupo.test.ts`. Un APK: la cadena `DIVOOX-AVISO-CON-GRUPO` en sus `classes*.dex`.
- **SIN MEDIR:** no se ha corrido la prueba, compilado ni probado en Android. Falta, en la primera edición de Android 16 y con otro aviso en la bandeja: que suene, que no salga dos veces, que al tocarlo abra lo mismo, y que «Llamada perdida» la calle; con la app detrás, cerrada y en reposo.
- **Qué NO tocar:** no publicar un aviso sin `setGroup`; no marcar `gcm.n.noui` antes de publicarlo (se perdería); no decidir por el nombre de la compilación de Android. Al subir de versión `expo-notifications`, el parche falla en voz alta si cambió su ancla.
