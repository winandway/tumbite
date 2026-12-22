// Notas para el revisor de Apple (31 oct 2026). Apple rechazó la versión 1.0 de las tres apps con la
// pauta 2.1 «Information Needed» y pidió, en el campo Notes de «App Review Information»: propósito y
// público, cómo entrar y usar lo principal (con las cuentas de cada tipo), servicios externos,
// diferencias por región, y si el rubro está regulado. Este guion escribe esas notas en las tres
// versiones. Las claves de las cuentas del revisor se leen de ~/.config/tumbite/revisores-tiendas
// (nunca van en el repositorio). C-NOTAS-APPLE-SIN-CLAVES (22 dic 2026): el texto de las notas lleva
// solo el correo; la clave de la cuenta principal va en los campos de acceso de Apple
// (demoAccountName / demoAccountPassword) y el guion se niega a escribir una nota con una clave. Uso: node scripts/tiendas/notas-revision-apple.mjs <cliente|repartidor|restaurante>   (--medir: solo cuenta
// los caracteres de cada nota, sin escribir nada en Apple)
import fs from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { asc } from './asc.mjs';
import { clavesEnTexto, leerCuentasRevision } from './notasApple.mjs';

const cuentas = leerCuentasRevision(
  fs.readFileSync(join(os.homedir(), '.config', 'tumbite', 'revisores-tiendas'), 'utf8'),
);
/** Solo el correo de la cuenta: la clave nunca va en el texto. */
const correo = (rol) => cuentas.get(rol)?.correo ?? '[ACCOUNT PENDING]';
const EN_ACCESO = 'password in Sign-In Information';

const comun = `
DEMO ACCOUNT: ${correo('restaurante')} (${EN_ACCESO}). These notes never include passwords.

EXTERNAL SERVICES: Stripe (card payments and driver payouts), Google Maps Platform (address suggestions and maps on Android), Apple Maps (maps on iPhone), Expo push notification service (order updates), Cloudflare Turnstile (bot protection on sign-in), Checkr (driver background checks in the United States, only when the driver starts it). Our own servers host the accounts, orders and data. The app does not use any AI service to deliver its core features.

REGIONS: The app is the same everywhere. Service areas are in the United States; what changes by country is only the currency, the distance unit and the payment methods available in that market. The review accounts work from any location.

REGULATION: Food and package delivery is not a highly regulated industry. Restaurants are independent businesses that list their own menus. Drivers verify their identity (photo ID and selfie) and, in the U.S., can complete a background check; we do not sell alcohol, tobacco or pharmaceuticals.

ACCOUNT DELETION: Available in every app: account menu > Settings > Delete account. It asks for written confirmation and deletes the account and its personal data.

SCREEN RECORDING: attached to this submission, recorded on a physical iPhone running the latest iOS, starting from launch.

Support: go@windoce.com · Developer: Windoce LLC`;

const notas = {
  // Divoox (cliente). C-IPHONE-SOLO-VIAJES (11 dic 2026, dictamen del auditor de tiendas): la app de
  // iPhone es solo de viajes en Moto y en Carro. NO lleva el bloque común (habla de restaurantes y de
  // las tres apps). Sin entrega de práctica ni restaurante de revisión: el revisor ve lo mismo que
  // cualquier persona. Solo se envía con el APTO del auditor y el sí de Richard, vía Gerencia.
  // Texto del dictamen del auditor del 11 dic (tarde): dice que la compilación de iPhone lleva solo
  // viajes y cómo se paga de verdad un viaje en Venezuela. No se ejecuta sin su APTO.
  6829108108: `PURPOSE AND AUDIENCE: Divoox is a ride app for adults. People request a motorcycle taxi ride (Moto) or a car ride (Car) with an independent driver, see the price before requesting, and follow the driver on the map. The iOS build includes ride services only (Moto and Car).

DEMO ACCOUNT: ${correo('cliente')} (${EN_ACCESO}). It was created through the normal sign-up and has no special settings; every account sees the same app.

HOW TO USE IT: 1) Sign in with the demo account (or create your own). 2) Home shows Moto and Car; tap either one. 3) Rides currently operate in cities in Venezuela. From other locations the ride screen says we do not serve that address yet, exactly as it would for any user there. To see the full flow, tap the pickup field, type "Valencia, Venezuela" and choose a suggestion, then type any destination in Valencia: the app shows the route, the price and the payment methods. 4) Please do not tap "Request": rides are live and a real driver would be dispatched. Everything before that button can be reviewed. 5) "Rides" lists past and recurring rides, "Wallet" shows the Divoox balance and promotional credit, and "Account" has saved cards, help, settings and account deletion.

ABOUT THIS BUILD: this binary shares code libraries with the Divoox Driver and Divoox Merchant apps. Only ride features are reachable in it; no screen, link, notification or server setting opens any other service.

PAYMENTS: no in-app purchases. Rides are physical services used outside the app. In Venezuela they are paid in cash, by Pago Movil (local bank transfer) or with the Divoox balance; saved cards are used where card payment is available, through Stripe. "Have a promo code?" applies a Divoox promotional discount to a ride; nothing digital is sold.

PERMISSIONS: location while using the app (to set the pickup point and show the driver on the map); camera and photos only when the user attaches a picture for support or adds a photo of their pickup spot; notifications for ride updates.

PICKUP SPOT PHOTOS (optional): only the assigned driver sees them, and only while heading to the pickup. The user can delete them anytime.

REGIONS: the app is the same everywhere and for every account. What changes by country is only the currency, the distance unit and the payment methods of that market.

ACCOUNT DELETION (inside the app): Account > three-dot menu > "Delete my account". It asks for written confirmation and deletes the account and its personal data (web: https://divoox.com/delete-account).

SCREEN RECORDING: attached, recorded on a physical iPhone running the latest iOS, starting from launch.

Support: go@windoce.com. Developer: Windoce LLC`,
  // Divoox Driver
  // Divoox Driver. Texto del dictamen del auditor de tiendas del 20 nov 2026 (bloqueo B6): las notas
  // del 31 oct afirmaban cosas que ya no son ciertas («no usa ningún servicio de IA», «solo EE. UU.»,
  // la ruta de borrado). NO lleva el bloque común. Solo se envía con el APTO del auditor, vía Gerencia.
  6829108327: `PURPOSE AND AUDIENCE: Divoox Driver is for independent drivers (adults with a vehicle) who take delivery orders and rides from the Divoox marketplace and earn money on their own schedule. It is the driver side of the Divoox customer app, with a different purpose and audience.

DEMO ACCOUNTS (both work in production from any location):
1) Standard driver account, ${correo('repartidor')} (${EN_ACCESO}): slide "Slide to go online" all the way to the right (a tap does not connect), accept the practice delivery and complete it with the photo and the slide. Profile > "Your documents" shows the standard document upload.
2) Driver account #2, ${correo('repartidor2')} (password sent in the App Review thread): it belongs to a region that gives new drivers a grace period to upload documents, so it shows the new onboarding below. Everything new in this build can be reviewed with these two accounts.

NEW IN THIS BUILD
a) Document assistant with grace period (account #2: home card "Your documents" or Profile > "Your documents"). One screen per photo (ID front and back, license front and back, insurance, face) with a frame guide. All verification photos are taken LIVE with the in-app camera; the app never offers the photo library or files for them and the server rejects any photo not marked as taken by the camera. This is by design: the document must be the real one and the face the real person. If camera access is denied the screen explains how to turn it on, and "Save and continue later" leaves the assistant at any step. After the minimum required photos the driver sees "You can start working" and has a number of days to upload the rest; reminders arrive by push notification and email.
b) "Review your details" screen before an account is created: shows what was typed; nothing is sent until "Create my account".
c) "How passengers see you" (Profile): the driver's public profile (first name, face photo, vehicle, plate, verified badge, languages and an optional 120-character note filtered for offensive words). Passengers see it during their trip.
d) "My team and invitations" (Profile): a driver joins their zone's team by entering the Zone Manager's code; the Zone Manager sees the name, phone and sign-up steps of the people on their own team only, never their documents or photos.
e) Support chat (menu > Help), AI WITH EXPLICIT PERMISSION: before the first message it asks permission and says that messages and screenshots are processed by an outside artificial intelligence provider that may store them outside your country, including in China. The provider is DeepSeek. "No": nothing goes to the AI; a person replies. Changeable in Profile. Replies are reportable.
g) Rides: the assigned driver sees the rider’s entrance photo until pickup.
f) THIRD-PARTY AI, WITH EXPLICIT PERMISSION: before the first verification photo the app shows "How we check your documents". It explains that the ID, license, insurance and face photos and the help messages are analyzed by an outside artificial intelligence provider (DeepSeek), which may process and store them outside your country, including in China. On iPhone the driver can choose review by a person only; then no photo is sent. An identity may be approved automatically only when every photo passes and the face matches the ID; our team can review and reverse it. A machine never rejects anyone: rejections are made by a person on our team.

ACCOUNT DELETION (inside the app): Profile > the three-dot menu > "Delete my account" > type DELETE. It deletes the account and its personal data, including ID, license, insurance and face photos, verification results and the AI permission (web: https://divoox.com/delete-account).

PAYMENTS: no in-app purchases. Riders pay for physical services (delivery, rides) by card through Stripe, in cash or by local mobile payment, outside In-App Purchase.

PERMISSIONS: camera (order photos, code scanning, verification photos); location while online or on a job, even with the screen off, only during an active job; notifications.

REGIONS: the app is the same everywhere. Currency, payment methods and some onboarding steps (such as the document deadline) depend on the account's region; the app does not list regions.

Support: go@windoce.com. Developer: Windoce LLC`,
  // Divoox Merchant
  6829108322: `PURPOSE AND AUDIENCE: Divoox Merchant is for merchants (restaurants, grocery and other stores) and their staff who sell on the Divoox marketplace. It lets them receive and manage delivery orders from a phone or tablet, like DoorDash Merchant or Uber Eats Manager.

HOW TO USE IT: 1) Sign in with the restaurant demo account below. 2) The Orders tab shows new orders; the restaurant accepts them and marks them ready for the driver. 3) My menu lets the restaurant edit dishes, prices and availability. 4) Hours sets opening hours and pauses; Reviews shows customer ratings; Stats shows sales by hour. 5) More opens the restaurant profile, earnings, team and settings. Restaurants do not pay inside the app; their earnings are paid out with Stripe.
${comun}`,
};

// Se escribe SOLO la app que se nombra (11 dic 2026, auditor de tiendas): antes el guion escribía las
// tres de una vez y un envío del cliente pisaba las notas de Driver y de Merchant. Sin nombre, nada.
const IDS = { cliente: '6829108108', repartidor: '6829108327', restaurante: '6829108322' };
// La cuenta que va en los campos de acceso de Apple, por app (su clave nunca toca el texto).
const ROL_DE_APP = new Map([
  ['6829108108', 'cliente'],
  ['6829108327', 'repartidor'],
  ['6829108322', 'restaurante'],
]);
const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const desconocida = pedidas.find((a) => !Object.keys(IDS).includes(a));
if (desconocida || !pedidas.length) {
  console.error(
    desconocida
      ? `App desconocida: ${desconocida}.`
      : 'Falta decir de qué app son las notas: cliente, repartidor o restaurante. No se escribe nada.',
  );
  process.exit(2);
}
const elegidas = Object.entries(notas).filter(([id]) =>
  pedidas.some((a) => new Map(Object.entries(IDS)).get(a) === id),
);

// C-NOTAS-APPLE-SIN-CLAVES: ninguna nota sale con una clave escrita, ni siquiera al medir.
for (const [app, texto] of elegidas) {
  const conClave = clavesEnTexto(texto, cuentas);
  if (conClave.length)
    throw new Error(`Las notas de ${app} llevan escrita la clave de: ${conClave.join(', ')}`);
}

// --medir: solo dice cuántos caracteres tiene cada nota (tope de Apple: 4000). NO escribe nada en Apple.
if (process.argv.includes('--medir')) {
  for (const [app, texto] of elegidas) console.log(`${app}: ${texto.length} caracteres`);
  process.exit(0);
}
for (const [app, texto] of elegidas) {
  if (texto.length > 4000)
    throw new Error(`Notas de ${app} con ${texto.length} caracteres (máximo 4000)`);
  const v = await asc(
    'GET',
    `/v1/apps/${app}/appStoreVersions?limit=1&include=appStoreReviewDetail`,
  );
  const det = v.included?.[0];
  const principal = cuentas.get(ROL_DE_APP.get(app));
  if (!principal?.clave)
    throw new Error(`Falta la cuenta de revisión de ${app} en revisores-tiendas`);
  await asc('PATCH', `/v1/appStoreReviewDetails/${det.id}`, {
    data: {
      type: 'appStoreReviewDetails',
      id: det.id,
      attributes: {
        notes: texto,
        demoAccountRequired: true,
        demoAccountName: principal.correo,
        demoAccountPassword: principal.clave,
      },
    },
  });
  console.log(`${app}: notas puestas (${texto.length} caracteres)`);
}
