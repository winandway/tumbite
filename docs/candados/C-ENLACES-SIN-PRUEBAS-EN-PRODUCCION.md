## C-ENLACES-SIN-PRUEBAS-EN-PRODUCCION — la compilación de tienda solo declara divoox.com en sus enlaces (30 nov 2026) — todos los países

- **Qué se rompió.** Divoox Merchant 0.1.25 (perfil production) salió con `staging.tumbite.com` en sus App Links de Android y Universal Links del iPhone. La guardia de subida (C-FRANJA-SOLO-EN-PRUEBAS, `comprobar-franja.sh`) la frenó antes de llegar a Google Play.
- **Causa real.** C-ENLACES-ABREN-APP (29 nov) genera `enlaces-apps.json` con los dos dominios y los tres `app.config.js` los pasaban tal cual a cualquier perfil.
- **Qué se hizo.** `packages/compartido/enlacesPerfil.cjs` (`enlacesDelPerfil`) quita el sitio de pruebas salvo en el perfil `pruebas` o cuando la app apunta a él (`EXPO_PUBLIC_API_URL`). Lo usan las tres apps.
- **Candado.** `packages/compartido/src/enlacesProduccion.test.ts`: arma la configuración de cada app con el perfil de tienda y exige que no nombre el sitio de pruebas; con el de pruebas, que sí. Rojo comprobado con el `app.config.js` viejo de Merchant.
- **Qué NO tocar.** No pasar `enlaces-apps.json` directo a un `app.config.js`. Las compilaciones de las tres apps hechas antes de este arreglo llevan el sitio de pruebas: no se suben.
