import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAS_DOCUMENTOS } from '@tumbite/compartido';
import {
  BORRAR_CUENTA,
  PRIVACIDAD,
  SOPORTE,
  TERMINOS,
  TERMINOS_REPARTIDORES,
  TERMINOS_RESTAURANTES,
} from './legales';

/**
 * Candado C-LEGALES-TIENDAS: lo que Apple (5.1.1) y Google Play (datos de usuario y borrado
 * de cuenta) revisan. Si alguien recorta un texto y quita una pieza exigida, esto se pone rojo.
 */
const texto = (d: { secciones: { titulo: string; parrafos: string[] }[]; intro?: string }) =>
  [d.intro ?? '', ...d.secciones.flatMap((s) => [s.titulo, ...s.parrafos])].join(' ');

/** C-BITACORA-CORTES: el texto del auditor de tiendas (versión 2, 28 dic 2026), un párrafo por punto. */
const BITACORA_ES = [
  'En Divoox Driver para Android también guardamos, ligada a tu cuenta, una bitácora de cortes: un registro de cuándo la app dejó de enviar tu ubicación y por qué. No lleva tu ubicación. En ella queda:',
  'Tu teléfono y tu app: marca, modelo, versión de Android, versión de la app y qué método de seguimiento usaba.',
  'Tus conexiones: a qué hora te conectaste y te desconectaste, tu última actividad, cómo terminó la conexión y cuántos cortes tuvo.',
  'Cada corte: cuándo empezó y terminó, cuánto duró, por qué pasó, cómo volvió y si tenías un viaje en curso.',
  'Conteos: cuántas veces el teléfono leyó la ubicación (solo el número), cuántos envíos llegaron y cuántos fallaron y por qué, y la hora de la última lectura.',
  'Cómo estaba el teléfono antes y después: pantalla, reposo, tipo de red, nivel de batería, si estaba cargando, ahorro de energía, si la app estaba libre del ahorro de batería o tenía la batería restringida (también al conectarte y al desconectarte), el permiso de ubicación en segundo plano, qué tan seguido usas la app según el teléfono, si el botón flotante estaba a la vista y si diste ese permiso, y si el servicio de la app seguía activo y con prioridad.',
  'Si el sistema cerró la app: la hora, el motivo en un código fijo, el código de salida y qué tan activa estaba la app en ese momento.',
  'La usamos solo para encontrar y corregir fallos y ayudarte. No la compartimos ni la usamos para publicidad. Se borra después de 90 días, y también cuando borras tu cuenta.',
];
const BITACORA_EN = [
  'In Divoox Driver for Android we also store, linked to your account, a log of interruptions: a record of when the app stopped sending your location and why. It does not include your location. It contains:',
  'Your phone and app: brand, model, Android version, app version and which tracking method it was using.',
  'Your sessions: what time you went online and offline, your last activity, how the session ended and how many interruptions it had.',
  'Each interruption: when it started and ended, how long it lasted, why it happened, how it resumed and whether you had a trip in progress.',
  'Counts: how many times the phone read the location (just the number), how many updates arrived, how many failed and why, and the time of the last reading.',
  'How the phone was before and after: screen, idle state, network type, battery level, whether it was charging, power saving, whether the app was exempt from battery optimization or had its battery use restricted (also when you went online and offline), background location permission, how often you use the app according to the phone, whether the floating button was visible and whether you granted that permission, and whether the app’s service was still running and had priority.',
  'If the system closed the app: the time, the reason as a fixed code, the exit code and how active the app was at that moment.',
  'We use it only to find and fix problems and to help you. We don’t share it or use it for advertising. It is deleted after 90 days, and also when you delete your account.',
];

describe('política de privacidad lista para las tiendas', () => {
  for (const idioma of ['es', 'en'] as const) {
    const p = texto(PRIVACIDAD[idioma]);
    it(`(${idioma}) nombra a la empresa y un contacto de privacidad`, () => {
      expect(p).toContain('Windoce, LLC');
      expect(p).toContain('soporte+divoox@windoce.com');
    });
    it(`(${idioma}) dice cuánto tiempo se guardan los datos y cómo borrarlos`, () => {
      expect(PRIVACIDAD[idioma].secciones.some((s) => s.id && /tiempo|long/i.test(s.titulo))).toBe(
        true,
      );
      expect(p).toContain('/delete-account');
      expect(p).toMatch(/30 (días|days)/);
    });
    it(`(${idioma}) explica ubicación, terceros con igual protección y que no se venden datos`, () => {
      expect(p).toMatch(/Stripe/);
      expect(p).toMatch(/igual o mayor|at least as well/);
      expect(p).toMatch(/no vendemos|don’t sell/i);
      expect(p).toMatch(/ubicación|location/i);
    });
  }
});

describe('mensajes de texto (verificación de Twilio y CTIA), C-SMS-LEGAL', () => {
  for (const idioma of ['es', 'en'] as const) {
    // C-SMS-CONSENTIMIENTO (9 nov 2026, Twilio 30513): Privacidad Y Términos llevan la sección
    // completa: casilla aparte y sin marcar, qué se envía, frecuencia, tarifas, STOP/HELP y que el
    // número no se vende ni se comparte para publicidad.
    for (const doc of [PRIVACIDAD, TERMINOS]) {
      const p = texto(doc[idioma]);
      it(`(${idioma}) ${doc[idioma].titulo}: cómo se aceptan, STOP/HELP, tarifas y que el número no se comparte`, () => {
        expect(doc[idioma].secciones.some((s) => s.id === 'sms')).toBe(true);
        expect(p).toMatch(/STOP/);
        expect(p).toMatch(/HELP/);
        expect(p).toMatch(/tarifas de mensajes y datos|Msg & data rates|Message and data rates/);
        expect(p).toMatch(/sin marcar|unchecked by default/);
        expect(p).toMatch(/no es una condición para comprar|not a condition of purchase/);
        expect(p).toMatch(/no compartimos|ni compartimos|do not sell or share|do not share/i);
        expect(p).toContain('sms-consent');
      });
    }
  }
});

describe('página pública para borrar la cuenta (Google Play)', () => {
  for (const idioma of ['es', 'en'] as const) {
    const b = BORRAR_CUENTA[idioma];
    it(`(${idioma}) tiene el botón directo, el pedido por correo y qué se borra y qué se guarda`, () => {
      expect(b.accion?.href).toBe('/panel/settings');
      const t = texto(b);
      expect(t).toContain('Divoox');
      expect(t).toContain('soporte+divoox@windoce.com');
      expect(b.secciones.length).toBeGreaterThanOrEqual(4);
    });
  }
});

describe('términos para cada público, en los dos idiomas', () => {
  it('existen y tienen contenido', () => {
    for (const doc of [TERMINOS, TERMINOS_RESTAURANTES, TERMINOS_REPARTIDORES, SOPORTE])
      for (const idioma of ['es', 'en'] as const)
        expect(doc[idioma].secciones.length).toBeGreaterThanOrEqual(3);
  });
  it('el repartidor queda como contratista independiente', () => {
    expect(texto(TERMINOS_REPARTIDORES.es)).toMatch(/contratista independiente/);
    expect(texto(TERMINOS_REPARTIDORES.en)).toMatch(/independent contractor/);
  });
});

/**
 * C-LEGALES-COHERENTES (18 nov 2026, auditor de tiendas): la política no se contradice entre
 * secciones y dice lo que el código hace de verdad.
 */
describe('la privacidad no se contradice', () => {
  const seccion = (idioma: 'es' | 'en', n: number) =>
    (PRIVACIDAD[idioma].secciones.find((s) => s.titulo.startsWith(`${n}.`))?.parrafos ?? []).join(
      ' ',
    );
  it('la contraseña: hash de una vía en la sección 2 y en la 9, nunca «cifrada»', () => {
    expect(seccion('es', 2)).toContain('hash de una vía');
    expect(seccion('es', 9)).toContain('hash de una vía');
    expect(seccion('es', 2)).not.toContain('la guardamos cifrada');
    expect(seccion('en', 2)).toContain('one-way hash');
    expect(seccion('en', 9)).toContain('one-way hash');
    expect(seccion('en', 2)).not.toContain('stored encrypted');
  });
  it('Flex: lo que se guarda tras borrar la cuenta lo dicen igual la sección 2 y la 6', () => {
    expect(seccion('es', 6)).toMatch(/Divoox Flex[^.]*siete años/);
    expect(seccion('en', 6)).toMatch(/Divoox Flex[^.]*seven years/);
    expect(seccion('es', 6)).toContain('tu posición en vivo en las rutas de Divoox Flex');
    expect(seccion('en', 6)).toContain('your live position on Divoox Flex routes');
  });
  // Tercera auditoría de tiendas (18 nov 2026): lo que la app recoge y la Data safety declara.
  it('sección 2: el chat de soporte con la asistente virtual y los reportes de sus respuestas', () => {
    expect(seccion('es', 2)).toContain('Chat de soporte con nuestra asistente virtual');
    expect(seccion('es', 2)).toContain('reportas una respuesta de la asistente');
    expect(seccion('en', 2)).toContain('Support chat with our virtual assistant');
    expect(seccion('en', 2)).toContain('report one of the assistant’s replies');
  });
  it('sección 2: alergias y dificultad auditiva como datos opcionales que da la persona', () => {
    expect(seccion('es', 2)).toMatch(/opcional[^.]*alergias|alergias[^.]*opcional/);
    expect(seccion('es', 2)).toMatch(/opcional[^.]*dificultad auditiva/);
    expect(seccion('en', 2)).toMatch(/optional[^.]*allerg|allerg[^.]*optional/);
    expect(seccion('en', 2)).toMatch(/optional[^.]*hearing/);
  });
  it('sección 4: la ubicación del conductor sigue con la pantalla apagada o en segundo plano', () => {
    expect(seccion('es', 4)).toContain('con la pantalla apagada o la app en segundo plano');
    expect(seccion('en', 4)).toContain('with the screen off or the app in the background');
  });
  it('sección 5: lo que se escribe en las casillas de dirección va a Google', () => {
    expect(seccion('es', 5)).toContain('lo que escribes en las casillas de dirección');
    expect(seccion('en', 5)).toContain('what you type in address fields');
  });
  it('sección 6: el borrado incluye los códigos de invitación, igual que borrar la cuenta', () => {
    expect(seccion('es', 6)).toContain('tus códigos de invitación');
    expect(seccion('en', 6)).toContain('your invite codes');
  });
  it('Stripe: se borra lo que escribiste para cobrar; de Stripe solo guardamos la referencia', () => {
    expect(seccion('es', 6)).toContain('la referencia de tu cuenta de Stripe');
    expect(seccion('en', 6)).toContain('the reference to your Stripe account');
  });
});

describe('borrar la cuenta lista todo lo que se borra', () => {
  const que = (idioma: 'es' | 'en') =>
    (
      BORRAR_CUENTA[idioma].secciones.find((s) => /Qué se borra|What gets deleted/.test(s.titulo))
        ?.parrafos ?? []
    ).join(' ');
  it('el chat con la asistente virtual, los lugares guardados y los códigos de invitación', () => {
    expect(que('es')).toContain('el chat con nuestra asistente virtual');
    expect(que('es')).toContain('tus lugares guardados');
    expect(que('es')).toContain('tus códigos de invitación');
    expect(que('en')).toContain('the chat with our virtual assistant');
    expect(que('en')).toContain('your saved places');
    expect(que('en')).toContain('your invite codes');
  });
});

/**
 * C-PRIVACIDAD-REGALO-LINEAS (19 nov 2026) — todos los países. El auditor de tiendas dio NO APTO a
 * la candidata porque la política no contaba dos usos nuevos de datos: la ubicación del pasajero en
 * un viaje con regalo (antifraude, sin guardar el punto) y lo que comparten las líneas de taxi y
 * mototaxi (el líder ve nombre y teléfono; la emergencia avisa al líder y al segundo contacto con
 * nombre, teléfono y lugar). En ROJO antes de escribir los párrafos.
 */
describe('C-PRIVACIDAD-REGALO-LINEAS · la política cuenta el regalo y las líneas', () => {
  it('(es) ubicación del pasajero en un viaje con regalo, sin guardar el punto', () => {
    const p = texto(PRIVACIDAD.es);
    expect(p).toMatch(/regalo de Divoox.*una vez por minuto.*evitar fraudes/);
    expect(p).toMatch(/No guardamos ese punto/);
    // C-SALDO-CLIENTE: la app también la manda si el viaje se paga con Saldo Divoox (useUbicacionConRegalo).
    expect(p).toMatch(/regalo de Divoox o lo pagas, todo o en parte, con Saldo Divoox, mientras/);
  });
  it('(en) rider location on a ride with a gift, without storing the point', () => {
    const p = texto(PRIVACIDAD.en);
    expect(p).toMatch(/Divoox gift.*once a minute.*prevent fraud with gifts/);
    expect(p).toMatch(/We do not store that point/);
    expect(p).toMatch(/gift or you pay for it, in full or in part, with Divoox Balance, while/);
  });
  it('C-MODELO-GERENTE-ZONA (es y en): sin líneas con jefe; la emergencia va al equipo y al responsable de la zona', () => {
    expect(texto(PRIVACIDAD.es)).not.toMatch(/Líneas de taxi y mototaxi/);
    expect(texto(PRIVACIDAD.en)).not.toMatch(/Taxi and moto-taxi lines/);
    expect(texto(PRIVACIDAD.es)).toMatch(
      /Emergencias.*nuestro equipo y la persona responsable de tu zona.*mensaje de texto/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /Emergencies.*our team and the person in charge of your zone.*text message/,
    );
  });
  it('C-PANICO-PRIVACIDAD (es y en): quienes atienden los pánicos ven los datos y la conversación, también de pasajeros', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(
      /Emergencias \(pasajeros, conductores y repartidores\).*Gerente de Zona y sus Gerentes de Operaciones.*correo y teléfono.*direcciones de origen y destino.*conversación con soporte/,
    );
    expect(en).toMatch(
      /Emergencies \(passengers, drivers and couriers\).*Zone Manager and their Operations Managers.*email and phone number.*pickup and drop-off addresses.*conversation with support/,
    );
    expect(es).toMatch(/ya sea que toques tú el botón de emergencia o tu conductor/);
    expect(en).toMatch(/whether you or your driver tap the emergency button/);
    // Cada «nunca ve» del Gerente lleva su excepción: sin ella, la política y el panel se contradicen.
    for (const idioma of ['es', 'en'] as const) {
      const nunca = PRIVACIDAD[idioma].secciones
        .flatMap((s) => s.parrafos)
        .filter((x) => /Gerente|Manager/.test(x) && /[Nn]unca ve|never sees?\b/.test(x));
      expect(nunca.length).toBeGreaterThanOrEqual(3);
      for (const x of nunca) expect(x).toMatch(/«Emergencias»|“Emergencies”/);
    }
  });
  it('C-EQUIPO-LIDER-REYES (es y en): qué ve el líder de un equipo y qué nunca ve', () => {
    expect(texto(PRIVACIDAD.es)).toMatch(
      /Equipos de conductores con su líder, el Gerente de Zona.*teléfono.*conectado.*pasos de tu registro.*nunca ve tus documentos/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /Driver teams with a leader, the Zone Manager.*phone number.*online.*sign-up steps.*never sees your documents/,
    );
  });
  it('C-WHATSAPP-PEDIDOS (es y en): los avisos por WhatsApp de pedidos, saldo, demanda y bonos', () => {
    expect(texto(PRIVACIDAD.es)).toMatch(
      /te avisamos por WhatsApp los momentos importantes.*foto que tomó el repartidor.*mucha demanda.*meta con bono.*número de entrega/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /WhatsApp updates at the important moments.*photo the courier took.*high demand.*goal with a bonus.*delivery number/,
    );
  });
  it('la fecha de la política es la del cambio', () => {
    // C-PLACA-CON-PERMISO (6 dic 2026): la placa y el título del vehículo en la lista de la IA.
    // C-CAMILA-DEEPSEEK (10 dic 2026): el proveedor del texto del chat puede guardarlo en China.
    // C-BORRADO-RECARGAS (23 dic 2026): la compra de saldo con su comprobante.
    // C-CONEXION-CON-PERMISOS (25 dic 2026): el estado del teléfono y los cortes de ubicación en Driver.
    // C-BITACORA-CORTES (28 dic 2026): la bitácora de cortes de Driver, con el texto del auditor de tiendas.
    expect(PRIVACIDAD.es.actualizado).toContain('31 de diciembre de 2026');
    expect(PRIVACIDAD.en.actualizado).toContain('December 31, 2026');
    // Versión 2 del auditor: ocho párrafos seguidos, justo después de «Datos técnicos», palabra por palabra.
    for (const [idioma, inicio, parrafos] of [
      ['es', 'Datos técnicos:', BITACORA_ES],
      ['en', 'Technical information:', BITACORA_EN],
    ] as const) {
      const todos = PRIVACIDAD[idioma].secciones.flatMap((s) => s.parrafos);
      const desde = todos.findIndex((p) => p.startsWith(inicio));
      expect(desde).toBeGreaterThan(-1);
      expect(todos.slice(desde + 1, desde + 9)).toEqual(parrafos);
    }
    // La versión anterior no se queda al lado de la nueva.
    expect(texto(PRIVACIDAD.es)).not.toContain('para saber por qué la app dejó de funcionar');
    expect(texto(PRIVACIDAD.en)).not.toContain('so we can find out why the app stopped working');
    // C-RECIBO-VIAJE (25 dic 2026): el enlace secreto del recibo de viaje.
    expect(texto(PRIVACIDAD.es)).toMatch(
      /enlace secreto que cualquier persona.*sin cuenta durante 90 días.*nunca un correo ni un teléfono/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /secret link that anyone.*without an account for 90 days.*never an email or a phone number/,
    );
    expect(texto(PRIVACIDAD.es)).toMatch(
      /Divoox Driver para Android guardamos además.*versión de Android.*«todo el tiempo».*ahorro de batería.*cuánto duró el corte.*No lo compartimos.*se borra al borrar tu cuenta/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /Divoox Driver for Android we also store.*Android version.*“all the time,”.*battery optimization.*how long the gap lasted.*We don’t share it.*deleted when you delete your account/,
    );
    // C-CONEXION-CON-PERMISOS: también cuántos cortes lleva el teléfono y la fecha del último (columnas
    // `cortes` y `corte_en` de `dispositivos`).
    expect(texto(PRIVACIDAD.es)).toMatch(/cuántos cortes lleva ese teléfono y la fecha del último/);
    expect(texto(PRIVACIDAD.en)).toMatch(
      /how many gaps that phone has had and the date of the latest one/,
    );
    // C-CAMBIAR-CELULAR (25 dic 2026): lo que guarda `cambios_telefono` (anterior, nuevo, ip, creado_en),
    // para qué, quién lo ve, cuánto tiempo y que se borra con la cuenta (`borrarCuenta.ts`).
    expect(texto(PRIVACIDAD.es)).toMatch(
      /Cambio de número de celular:.*con la opción «Cambiar número».*número anterior.*número nuevo.*fecha y la hora.*dirección IP.*esos cambios a tres por día.*avisamos de ese cambio a tu correo.*Solo lo puede consultar nuestro equipo.*no lo compartimos.*mientras tu cuenta exista.*se borra al borrar tu cuenta.*Mientras tu número no esté confirmado.*«Mis datos»/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /Changing your phone number:.*with the “Change number” option.*previous number.*new number.*date and time.*IP address.*those changes to three per day.*notify you of that change by email.*Only our team can look it up.*we don’t share it.*as long as your account exists.*deleted when you delete your account.*While your number isn’t confirmed.*“My details”/,
    );
    // C-PERMISO-IA-COMERCIO (22 dic 2026): sin permiso, la foto del catálogo no se manda.
    expect(texto(PRIVACIDAD.es)).toMatch(
      /te pedimos permiso: si dices que no, la foto no se manda/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /we ask for your permission: if you say no, the photo isn’t sent/,
    );
    // C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, Richard): ese permiso es solo del iPhone; en Android y en
    // la web no se pide nada. El párrafo no nombra país ni promete «solo en ese momento».
    expect(texto(PRIVACIDAD.es)).toMatch(
      /En Android y en la web no te pedimos nada más: una línea junto al botón te lo recuerda\. En Divoox Merchant para iPhone, antes de mandar la primera foto te pedimos permiso/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /On Android and on the web we don’t ask you for anything else: a line next to the button reminds you\. In Divoox Merchant for iPhone, before the first photo is sent we ask for your permission/,
    );
    // La foto de la carta va por la misma puerta: tampoco promete «solo en ese momento» (el proveedor
    // puede guardarla). Visto en ROJO con el párrafo viejo de «Fotos de la carta».
    expect(texto(PRIVACIDAD.es)).not.toMatch(/solo en ese momento y solo para leer/);
    expect(texto(PRIVACIDAD.en)).not.toMatch(/only at that moment and only to read/);
    expect(texto(PRIVACIDAD.es)).toMatch(
      /se analiza de la misma forma y con las mismas condiciones del proveedor/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(/analyzed the same way and under the same provider terms/);
    expect(texto(PRIVACIDAD.es)).not.toMatch(/en el panel de comercios, en «Productos»/);
    expect(texto(PRIVACIDAD.en)).not.toMatch(/in the business dashboard, under “Products”/);
    // C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026): dónde se quita el permiso.
    expect(texto(PRIVACIDAD.es)).toMatch(/lo quitas cuando quieras: en Divoox Merchant, en «Más»/);
    expect(texto(PRIVACIDAD.en)).toMatch(
      /you can remove it anytime: in Divoox Merchant, under “More”/,
    );
    // C-CARTA-FOTO-PRIVACIDAD (14 dic 2026): la foto de la carta y la traducción al inglés.
    expect(texto(PRIVACIDAD.es)).toMatch(/«Tomar foto de la carta».*traducirse solos al inglés/);
    expect(texto(PRIVACIDAD.en)).toMatch(
      /“Take a photo of the menu”.*translated automatically into English/,
    );
    // C-AVISO-IA-AMIGABLE (12 dic 2026): decir que no al permiso de IA se puede en cualquier dispositivo.
    expect(JSON.stringify(PRIVACIDAD.es)).toContain(
      'en cualquier dispositivo eliges «Prefiero que lo revise una persona»',
    );
    expect(JSON.stringify(PRIVACIDAD.en)).toContain(
      'on any device you choose “I’d rather have a person review it”',
    );
    expect(JSON.stringify(PRIVACIDAD)).not.toMatch(
      /ese permiso es necesario|permission is required to sign up/,
    );
  });
  it('C-CAMILA-IA-SIN-PREGUNTAR: lo que puede quedar en otros países nombra también los datos de la cuenta, sin condición (C-CAMILA-SOPORTE-SIN-PERMISO)', () => {
    expect(texto(PRIVACIDAD.es)).toContain(
      'puede tratar y guardar en países distintos del tuyo, con leyes de protección de datos diferentes, lo que recibe (mensajes, capturas, fotos de verificación y de catálogo y los datos de tu cuenta que explica la sección 2)',
    );
    expect(texto(PRIVACIDAD.en)).toContain(
      'may process and store in countries other than yours, with different data protection laws, what it receives (messages, screenshots, verification and catalog photos and the account details explained in section 2)',
    );
  });
  it('C-CUENTA-UNICA: la política explica una cuenta con varios papeles, tratados por separado', () => {
    expect(texto(PRIVACIDAD.es)).toMatch(
      /Una cuenta, varios papeles.*Los datos de cada papel se tratan por separado.*nunca se mezclan.*sus propios términos/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /One account, several roles.*data of each role is handled separately.*never mixed.*its own terms/,
    );
  });
  it('C-TELEFONO-AL-REGISTRARSE: dice que el código al crear la cuenta es obligatorio y quién lo lleva', () => {
    expect(texto(PRIVACIDAD.en)).toContain(
      'When you sign up, we send a 6-digit code to confirm your phone number. It is required to create a new account where it is available.',
    );
    expect(texto(PRIVACIDAD.es)).toContain(
      'Al registrarte, te enviamos un código de 6 números para confirmar tu número de celular. Es obligatorio para crear una cuenta nueva donde está disponible.',
    );
    for (const doc of [PRIVACIDAD.es, PRIVACIDAD.en])
      for (const proveedor of ['WhatsApp Business Platform', 'SMS Masivo Venezuela', 'LabsMobile'])
        expect(texto(doc)).toContain(proveedor);
  });
  it('C-RASTRO: dice que se guardan la app, la versión, la red aproximada y el avance del registro', () => {
    expect(texto(PRIVACIDAD.es)).toMatch(
      /la app que usas y su versión.*Android, iPhone o un navegador.*país y la ciudad aproximados.*Avance de tu registro.*sin identificar a nadie/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /the app you use and its version.*Android, iPhone or a browser.*approximate country and city.*Sign-up progress.*without identifying anyone/,
    );
  });
});

describe('C-PROMO-CONDICIONES: las condiciones de la promoción del primer viaje', () => {
  it('existen en los dos idiomas, con el tope de viajes, lo que cubre y hasta cuándo', async () => {
    const { CONDICIONES_PROMO } = await import('./legales');
    for (const idioma of ['es', 'en'] as const) {
      const d = CONDICIONES_PROMO[idioma];
      const texto = JSON.stringify(d);
      expect(d.secciones.length).toBeGreaterThanOrEqual(6);
      expect(texto).toContain('125');
      expect(texto).toMatch(/2 dólares|2 US dollars/);
      expect(texto).toMatch(/31 de diciembre de 2026|December 31, 2026/);
      expect(d.idiomaQueRige).toBeTruthy();
    }
  });

  it('no nombra ciudades: la app dice dónde está vigente (C-SIN-LISTA-DE-CIUDADES)', async () => {
    const { CONDICIONES_PROMO } = await import('./legales');
    expect(JSON.stringify(CONDICIONES_PROMO)).not.toMatch(/Vigía|Tucaní|Mérida|Miami|Novi/);
  });
});

describe('C-POLITICA-VERDAD-IA: la política dice lo que la app hace con las fotos de verificación', () => {
  it('dice que las fotos van a la IA de Google con permiso, y quién ve la foto de perfil del conductor', async () => {
    const { PRIVACIDAD } = await import('./legales');
    const es = JSON.stringify(PRIVACIDAD.es);
    const en = JSON.stringify(PRIVACIDAD.en);
    expect(es).toContain('analizan las fotos de tu verificación');
    // C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard): la revisión automática es parte de la
    // verificación, sin casilla aparte; la hacen sistemas automáticos y proveedores por cuenta de Divoox.
    expect(es).toContain(
      'se revisan con sistemas automáticos, incluido un servicio de inteligencia artificial, y con proveedores de servicios que actúan por cuenta de Divoox',
    );
    expect(es).toContain('Esta revisión automática forma parte de la verificación');
    expect(es).toContain('en cualquier dispositivo eliges «Prefiero que lo revise una persona»');
    expect(es).not.toContain('Sin ese permiso, tus fotos no se envían');
    expect(TERMINOS_REPARTIDORES.es.actualizado).toContain('27 de diciembre de 2026');
    expect(JSON.stringify(TERMINOS_REPARTIDORES.es)).toContain(
      'se revisan con sistemas automáticos y con proveedores de servicios que actúan por cuenta de Divoox',
    );
    expect(es).toContain('los pasajeros de tus viajes, junto con tu nombre de pila');
    expect(en).toContain('they analyze your verification photos');
    expect(en).toContain(
      'they are reviewed with automated systems, including an artificial intelligence service, and with service providers acting on behalf of Divoox',
    );
    expect(en).toContain('This automated review is part of verification');
    expect(en).toContain('on any device you choose “I’d rather have a person review it”');
    expect(en).not.toContain('Without that permission, your photos are not sent');
    expect(JSON.stringify(TERMINOS_REPARTIDORES.en)).toContain(
      'are reviewed with automated systems and with service providers acting on behalf of Divoox',
    );
    expect(en).toContain('the riders on your trips see it, together with your first name');
    // B1 del sexto dictamen: la captura adjunta al chat de soporte también la lee Gemini.
    expect(es).toContain('y la captura de pantalla que adjuntes');
    expect(es).toContain('la lee la asistente virtual para entender el problema');
    expect(en).toContain('and any screenshot you attach');
    expect(en).toContain('the virtual assistant reads it to understand the problem');
    // C-CAMILA-ANDROID-SIN-PERMISO (Richard, 26 dic 2026): el permiso de la captura es solo de la app
    // para iPhone; en Driver para Android y en la web no se pide.
    expect(es).toContain('(en el chat propio de la app para iPhone, solo si diste tu permiso)');
    expect(en).toContain('(in the iPhone app’s own chat, only if you gave your permission)');
    expect(es).not.toContain('en el chat propio de las apps, solo si diste tu permiso');
    expect(en).not.toContain('in the apps’ own chat, only if you gave your permission');
    // C-PERMISO-IA-CHAT (Apple 5.1.2(i)): el chat pide permiso explícito antes del primer mensaje;
    // sin permiso nada va a la IA, y se puede retirar.
    // C-CHAT-WEB-SIN-MURO (23 nov 2026): la web informa con una línea; las apps piden permiso.
    expect(es).toContain(
      'En el chat de nuestra web y en el de Divoox Driver para Android, una línea junto a la casilla te avisa antes de enviar que un proveedor externo procesa lo que envías, y esta política explica que lo hace con inteligencia artificial',
    );
    expect(es).toContain(
      'En iPhone y iPad, en el chat de las apps te pedimos tu permiso explícito antes',
    );
    // C-CAMILA-ANDROID-SIN-PERMISO: Android con la línea, el «no» de antes y el permiso de las fotos.
    expect(es).toContain(
      'Las versiones de Divoox Driver para Android que no muestran la línea siguen esa misma regla',
    );
    expect(es).toContain(
      'ese «no» sigue valiendo en iPhone y iPad y en las versiones de Android sin la línea; en Divoox Driver para Android, lo que envías con la línea a la vista se procesa como explicamos aquí, y lo que escribiste antes sin ella no se envía a ese servicio',
    );
    expect(es).toContain('es solo para revisar las fotos de tus documentos');
    // Ningún chat tiene ya un botón de pedir una persona: la política no lo nombra.
    expect(es).not.toMatch(/Prefiero que me atienda una persona/);
    expect(es).toContain('nada de lo que escribas en ese chat se envía a ese servicio');
    expect(es).toContain(
      'En iPhone y iPad puedes dar o retirar el permiso de la app cuando quieras',
    );
    // C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026): por WhatsApp, por correo y en la web, sin permiso y con la cuenta.
    expect(es).toContain(
      'Por WhatsApp, por correo y en el chat de nuestra web eso se hace para poder atenderte, sin pedirte un permiso aparte; también en el chat de Divoox Driver para Android, con una línea que te lo dice antes de enviar. En iPhone y iPad, el chat de las apps lo hace solo si diste tu permiso ahí',
    );
    expect(es).toContain('solo si nos escribes desde el celular que confirmaste en ella');
    expect(es).toContain(
      'con tu sesión abierta o después de confirmar tu correo en el chat con el código que te enviamos',
    );
    expect(en).toContain(
      'when you are signed in or after you confirm your email in the chat with the code we send you',
    );
    expect(es).toContain(
      'Usamos proveedores externos de inteligencia artificial que procesan estos datos automáticamente por cuenta de Divoox. Pueden operar y guardar datos en países distintos del tuyo, con leyes de protección de datos diferentes, y podemos cambiar de proveedor. El proveedor que procesa esos mensajes, capturas y datos de tu cuenta puede usarlos para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor.',
    );
    expect(en).toContain(
      'We use outside artificial intelligence providers that process this data automatically on behalf of Divoox. They may operate and store data in countries other than yours, with different data protection laws, and we may change providers. The provider that processes those messages, screenshots, and account details may use them to improve its service, under its own terms, and we review those terms before turning on a provider.',
    );
    // Quien pide que no se usen sus datos con IA: lo escribe, tiene su caso y lo atienden personas. Sin casilla.
    // En la sección 2 y donde se explica cómo retirar un consentimiento.
    expect(es.match(/queda marcada para que solo te respondan personas/g)).toHaveLength(2);
    expect(en.match(/is marked so only people answer you/g)).toHaveLength(2);
    expect(es).toContain(
      'Ni en el chat de la web ni en el de Divoox Driver para Android hay una casilla o una pantalla de permiso que aceptar antes de escribir',
    );
    expect(en).toContain(
      'Neither the website chat nor the one in Divoox Driver for Android has a checkbox or permission screen to accept before you write',
    );
    // El análisis de fondo también se dice.
    expect(es).toContain('revisamos conversaciones de ayuda ya terminadas');
    expect(en).toContain('we review help conversations that have already ended');
    expect(es).not.toMatch(
      /solo lo que escribes en ese momento|solo el mensaje que escribes en ese momento|solo si diste tu permiso en la app o si/,
    );
    expect(en).toContain(
      'In the chat on our website and in Divoox Driver for Android, a line next to the chat box tells you before you send that an outside provider processes what you send, and this policy explains that it does so with artificial intelligence',
    );
    expect(en).toContain(
      'On iPhone and iPad, in the apps’ chat we ask for your explicit permission first',
    );
    expect(en).toContain(
      'Versions of Divoox Driver for Android that do not show the line follow that same rule',
    );
    expect(en).toContain(
      'that “no” still applies on iPhone and iPad and in Android versions without the line; in Divoox Driver for Android, what you send with the line in view is processed as explained here, and what you wrote before without it is not sent to that service',
    );
    expect(en).toContain('is only for reviewing the photos of your documents');
    expect(en).not.toMatch(/I’d rather talk to a person/);
    expect(en).toContain('nothing you write in that chat is sent to that service');
    expect(en).toContain(
      'On iPhone and iPad you can give or withdraw the app permission at any time',
    );
    expect(en).toContain(
      'On WhatsApp, by email, and in the chat on our website, this is done so we can help you, without asking you for a separate permission; the same goes for the chat in Divoox Driver for Android, with a line that tells you before you send. On iPhone and iPad, the apps’ chat does this only if you gave your permission there',
    );
    expect(en).toContain('only if you write from the phone you confirmed on it');
    expect(en).not.toMatch(
      /only what you write at that moment|only the message you write at that moment|only if you gave your permission in the app or if/,
    );
    expect(es).not.toMatch(/solo la ve nuestro equipo/);
    expect(en).not.toMatch(/only our team sees it/);
    // «Papeles del conductor» remite a la IA (séptima vuelta del auditor).
    expect(es).toContain('Estas fotos también pasan por la revisión automática');
    expect(en).toContain('These photos also go through the automated review');
    // Las frases viejas contradecían a la app.
    expect(es).not.toMatch(/no tus datos de pago ni tus documentos/);
    expect(en).not.toMatch(/not your payment details or documents/);
    expect(en).not.toMatch(
      /stored privately, only the Divoox team can see them, and they’re deleted/,
    );
  });
});

// C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026, orden de Richard): la política dice lo que hace cada canal.
describe('C-CAMILA-IA-SIN-PREGUNTAR: la ayuda por WhatsApp, web y correo se procesa con un proveedor de IA', () => {
  const todo = (d: (typeof PRIVACIDAD)['es']) => d.secciones.flatMap((x) => x.parrafos).join(' ');
  it('en español: cada canal, los casos de las apps, el «no» y cómo pedir una persona', () => {
    const es = todo(PRIVACIDAD.es);
    expect(es).toContain('por el chat de nuestra web, por WhatsApp o por correo');
    expect(es).toContain('un servicio de inteligencia artificial de un proveedor externo');
    expect(es).toContain('Por WhatsApp y por correo no hay esa línea ni una pregunta');
    expect(es).toContain('ni aceptar en la web ni la línea de Android cuentan como permiso ahí');
    expect(es).toContain('tampoco cuando después nos escribes por otro medio');
    expect(es).toContain('Los casos que abres en las apps con un formulario, fuera del chat');
    expect(es).toContain('puedes escribir «quiero hablar con una persona»');
    // C-CAMILA-SOPORTE-SIN-PERMISO: lo que se elige en la app vale en las apps; en lo demás no hay permiso.
    expect(es).toContain(
      'Lo que elijas en la app sobre la ayuda vale dentro de las apps en iPhone y iPad y en las versiones de Android sin la línea: por WhatsApp, por correo y en el chat de la web, los mensajes de ayuda se procesan con ese servicio para responderte, también si en la app dijiste que no',
    );
    expect(es).toContain('sin pedirte un permiso aparte, también si dijiste que no en una app');
    expect(es).toContain('no podemos enviar a ese servicio, solo el número y el estado');
    // Con qué se reconoce a la persona, y lo que contesta nuestro sistema sin enviarlo.
    expect(es).toContain(
      'por correo, desde tu correo confirmado; y en la web, con tu sesión abierta',
    );
    expect(es).toContain('te los contesta nuestro sistema y no los enviamos a ese servicio');
    expect(es.match(/el estado de tu cuenta y (lo que|de tu vehículo)/g)).toHaveLength(2);
    expect(es.match(/tu regalo de arranque/g)?.length).toBeGreaterThanOrEqual(2);
    expect(es).not.toMatch(/tampoco se envía lo que nos escribas|si dijiste que no con tu cuenta/i);
    expect(es).toContain(
      'del chat de la web, de WhatsApp, del correo y de Divoox Driver para Android',
    );
    expect(es).not.toContain('solo si diste tu permiso en el chat, ayuda a preparar');
    // La sección de WhatsApp dice lo mismo que la 2, y nombra las fotos que sí se guardan y se revisan.
    expect(es).not.toMatch(/solo si diste ese permiso|no lo descargamos/);
    expect(es).toContain('para responderte, sin pedirte un permiso aparte');
    expect(es).toContain('salvo las fotos de tu registro de conductor que te pedimos ahí');
    expect(es).toContain('las guardamos con los documentos de tu cuenta');
    expect(es).toContain('el chat de esa página es el de la web');
    expect(es).toContain('en la app de iPhone y iPad, en cambio, ese chat sigue la regla');
    // Qué más recibe el proveedor, y que pedir una persona no apaga a la asistente.
    expect(es).toContain(
      'también puede recibir los datos de tu cuenta (tu nombre, tu país y tu ciudad',
    );
    expect(es).toContain('nuestra asistente virtual puede seguir contestando lo que escribas');
    // La segunda revisión la hace otro proveedor: se dice, sin su marca.
    expect(es).toContain(
      'Otro proveedor de inteligencia artificial que actúa por cuenta de Divoox revisa conversaciones de ayuda que esperan respuesta, puede consultar los datos de tu cuenta necesarios y ayuda a preparar la respuesta; de lo escrito dentro de las apps, solo lo que tenga tu permiso o lo que enviaste con esa línea a la vista.',
    );
    // Desde cuándo vale el pedido de limitar la IA: desde el mensaje si se reconoce; si no, cuando el equipo lo marca.
    expect(es).not.toContain('vale desde ese mismo mensaje');
    expect(es).toContain(
      'vale desde ese mensaje cuando lo reconocemos en lo que escribiste; si lo dices en una nota de voz, vale desde que la pasamos a texto y lo reconocemos ahí, cuando ese audio ya se envió al proveedor que lo pasa a texto; si llega de otra forma que no reconocemos, vale desde que nuestro equipo lo revisa y lo marca.',
    );
    expect(es).not.toMatch(/deepseek|gemini|openai|claude|anthropic/i);
  });
  it('en inglés, lo mismo', () => {
    const en = todo(PRIVACIDAD.en);
    expect(en).toContain('in the chat on our website, on WhatsApp, or by email');
    expect(en).toContain('On WhatsApp and by email there is no such line and no question');
    expect(en).toContain(
      'neither agreeing on the website nor the Android line counts as permission there',
    );
    expect(en).toContain('not even when you later write to us another way');
    expect(en).toContain('The cases you open in the apps with a form, outside the chat');
    expect(en).toContain('you can write “I want to talk to a person”');
    expect(en).toContain(
      'What you choose in the app about help applies inside the apps on iPhone and iPad and in Android versions without the line: on WhatsApp, by email, and in the website chat, help messages are processed with that service to answer you, even if you said no in the app',
    );
    expect(en).toContain(
      'without asking you for a separate permission, even if you said no in an app',
    );
    expect(en).toContain('we cannot send to that service, only the number and the status');
    expect(en).toContain(
      'by email, from your confirmed email; and on the website, when you are signed in',
    );
    expect(en).toContain('are answered by our own system, and we do not send them to that service');
    expect(en.match(/your starter gift/g)?.length).toBeGreaterThanOrEqual(2);
    expect(en).not.toMatch(/is not sent either|if you said no with your account/i);
    expect(en).toContain(
      'in the website chat, on WhatsApp, by email, and in Divoox Driver for Android',
    );
    expect(en).not.toContain('only if you gave your permission in the chat, it helps prepare');
    expect(en).not.toMatch(/only if you gave that permission|we do not download it/);
    expect(en).toContain('to answer you, without asking you for a separate permission');
    expect(en).toContain('except the photos for your driver sign-up that we ask you for there');
    expect(en).toContain('we keep them with your account’s documents');
    expect(en).toContain('the chat on that page is the website chat');
    expect(en).toContain(
      'Another artificial intelligence provider acting on behalf of Divoox reviews help conversations that are waiting for a reply, may check the account details needed, and helps prepare the reply; of what is written inside the apps, only what has your permission or what you sent with that line in view.',
    );
    expect(en).not.toContain('from that very message');
    expect(en).toContain(
      'applies from that message when we recognize it in what you wrote; if you say it in a voice note, it applies once we turn it into text and recognize it there, when that audio has already been sent to the provider that turns it into text; if it arrives in another form we do not recognize, it applies once our team reviews it and marks it.',
    );
    expect(en).toContain('in the iPhone and iPad app, however, that chat follows the rule');
    expect(en).toContain('may also receive your account details (your name, your country and city');
    expect(en).toContain('our virtual assistant may keep answering what you write');
    expect(en).toContain(
      'Another artificial intelligence provider acting on behalf of Divoox reviews help conversations',
    );
    expect(en).not.toMatch(/deepseek|gemini|openai|claude|anthropic/i);
  });
});

// C-PRIVACIDAD-EVENTOS-DRIVER (24 nov 2026): Driver manda eventos de uso (cámara abierta, foto
// tomada, subida fallida) ligados a la cuenta; Play exige declararlos y la política tiene que decirlo.
describe('eventos de uso de Driver para soporte y diagnóstico', () => {
  it('la política lo dice en español y en inglés', () => {
    const es = PRIVACIDAD.es.secciones.flatMap((s) => s.parrafos).join(' ');
    const en = PRIVACIDAD.en.secciones.flatMap((s) => s.parrafos).join(' ');
    expect(es).toMatch(/Uso de Divoox Driver para soporte y diagnóstico/);
    expect(es).toMatch(
      /abriste el asistente o la cámara.*tomaste una foto.*no se pudo tomar o subir/,
    );
    expect(es).toMatch(/ligados a tu cuenta/);
    expect(en).toMatch(/Use of Divoox Driver for support and diagnostics/);
    expect(en).toMatch(
      /opened the assistant or the camera.*took a photo.*could not be taken or uploaded/,
    );
    expect(en).toMatch(/linked to your account/);
  });
});

// C-PRIVACIDAD-INTENTOS (24 nov 2026, dictamen vigésimo primero): la política dice que se guardan los
// intentos fallidos de entrar y de registrarse, para qué y por cuánto (30 días, lo que borra el servidor).
describe('intentos fallidos de entrar y de crear cuenta', () => {
  it('la política lo dice en español y en inglés, con el plazo que cumple el servidor', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const es = PRIVACIDAD.es.secciones.flatMap((s) => s.parrafos).join(' ');
    const en = PRIVACIDAD.en.secciones.flatMap((s) => s.parrafos).join(' ');
    expect(es).toMatch(
      /Intentos fallidos de entrar o de crear cuenta.*Se borra solo a los 30 días/,
    );
    expect(en).toMatch(
      /Failed attempts to sign in or create an account.*deleted automatically after 30 days/,
    );
    const servidor = readFileSync(
      resolve(__dirname, '../../../servidor/src/accesoIntentos.ts'),
      'utf8',
    );
    expect(servidor).toContain(
      "DELETE FROM intentos_acceso WHERE creado_en < datetime('now', '-30 days')",
    );
  });
});

// C-BORRAR-CUENTA-PAPELES (25 nov 2026, auditor de tiendas): /delete-account dice que borrar la
// cuenta borra todos los papeles y que el dueño de un restaurante activo pasa antes por soporte
// (así lo hace apps/servidor/src/borrarCuenta.ts). En ROJO antes del cambio.
describe('C-BORRAR-CUENTA-PAPELES', () => {
  it('la página de borrar cuenta lo dice en español y en inglés', async () => {
    const { BORRAR_CUENTA } = await import('./legales');
    const es = JSON.stringify(BORRAR_CUENTA.es);
    const en = JSON.stringify(BORRAR_CUENTA.en);
    expect(es).toContain('se borran a la vez todos tus papeles');
    expect(es).toContain('dueño de un restaurante activo');
    expect(en).toContain('removes all your roles');
    expect(en).toContain('own an active restaurant');
  });
});

/**
 * C-PRIVACIDAD-REGRESO (25 nov 2026, Gerencia): la política nombra la ciudad base del conductor y
 * «Voy de regreso»: qué se guarda, para qué y que se borra con la cuenta, con la fecha al día.
 */
describe('C-PRIVACIDAD-REGRESO: ciudad base y regreso en la política', () => {
  it('lo cuenta en los dos idiomas, con su borrado y la fecha al día', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(/ciudad base/);
    expect(es).toMatch(/«Voy de regreso»/);
    expect(es).toMatch(/regreso a tu ciudad base/);
    expect(en).toMatch(/home city/);
    expect(en).toMatch(/“Heading home”/);
    expect(en).toMatch(/heading-home setting/);
    expect(PRIVACIDAD.es.actualizado).toBe('Actualizado: 31 de diciembre de 2026');
    expect(PRIVACIDAD.en.actualizado).toBe('Last updated: December 31, 2026');
  });
});

/**
 * C-FLEX-MODERACION (22 dic 2026, auditor de tiendas): la política cuenta el chat y la llamada por la
 * app del paquete de Flex, y que bloquear también corta esa llamada, en los dos idiomas.
 */
describe('C-FLEX-MODERACION · el chat del paquete en la política', () => {
  it('lo cuenta en los dos idiomas, con LiveKit y el bloqueo', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(/paquete de Divoox Flex va en camino hacia ti.*llamar por la app/);
    expect(es).toMatch(/si es del chat de un paquete, tampoco podrán llamarse por la app/);
    expect(es).toMatch(/LiveKit \(.*quien recibe un paquete de Divoox Flex/);
    expect(en).toMatch(/Divoox Flex package is on its way to you.*call the driver/);
    expect(en).toMatch(/in a package chat, neither of you can call the other/);
    expect(en).toMatch(/LiveKit \(.*person receiving a Divoox Flex package/);
    // El revisor del módulo web (22 dic): el conductor sí ve el teléfono de quien recibe en Mi ruta;
    // lo que no muestra números es el chat y la llamada por la app. Nunca «ninguno vea el número».
    expect(es).toMatch(
      /El chat y la llamada por la app no muestran el número de ninguno de los dos/,
    );
    expect(es).toMatch(
      /el conductor puede ver en su app, mientras hace la ruta, el teléfono de quien recibe/,
    );
    expect(en).toMatch(/The in-app chat and call don’t show either person’s number/);
    expect(en).toMatch(
      /the driver can see in their app, while running the route, the recipient’s phone/,
    );
    expect(es).not.toMatch(/sin que ninguno vea el número del otro/);
    expect(en).not.toMatch(/without either of you seeing the other’s number/);
  });
});

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026): la política cuenta el chat de Camiones, entre quien publica una
 * carga y el conductor que le contestó, y que también se puede reportar y bloquear.
 */
describe('C-CAMIONES-CLASIFICADOS · el chat de Camiones en la política', () => {
  it('lo cuenta en los dos idiomas, con reportar y bloquear', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(/publicas una carga en Camiones.*antes de contratar/);
    expect(es).toMatch(/en Camiones, tampoco verás su camión ni sus precios, ni él tus cargas/);
    expect(en).toMatch(/post a load in Trucks.*before you book/);
    expect(en).toMatch(/in Trucks, you also won’t see their truck or prices, nor they your loads/);
  });

  it('cuenta la llamada por la app entre los dos, su registro, LiveKit y el bloqueo', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(
      /En Camiones, quien contrata un camión y su conductor pueden llamarse igual/,
    );
    expect(es).toMatch(/guardamos ese mismo registro con el flete; si uno bloquea al otro/);
    expect(es).toMatch(/LiveKit \([^)]*quien contrata un camión y su conductor, sin grabarlo\)/);
    expect(en).toMatch(
      /In Trucks, the person who books a truck and its driver can call each other/,
    );
    expect(en).toMatch(/keep that same record with the haul; if one blocks the other/);
    expect(en).toMatch(/LiveKit \([^)]*books a truck and its driver, without recording it\)/);
  });

  it('cuenta qué se guarda de una carga publicada y quién la ve antes de contratar', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(/cuando publicas una carga, guardamos qué vas a llevar, los lugares de/);
    expect(es).toMatch(
      /el peso aproximado, el tipo de carga, quién la carga y descarga, los pisos/,
    );
    expect(es).toMatch(/Antes de que contrates, la pueden ver .* los conductores de camión de esa/);
    expect(es).toContain('tal como los escribiste, no tu apellido, tu teléfono ni tu correo');
    expect(es).toContain(
      'A los conductores avisados que confirmaron su correo también les puede llegar por correo, sin tu nombre. En Divoox Driver ven esos datos con tu nombre de pila',
    );
    expect(es).toContain(
      'borramos de tu carga lo que ibas a llevar y los lugares. El resto del registro',
    );
    expect(es).toContain(
      '(las ciudades, el día, el peso y los demás datos de la carga y, si contrataste, el precio y la comisión) se conserva sin tu nombre. Los avisos',
    );
    expect(es).toMatch(/se borran a los 30 días, y los correos ya enviados quedan en su buzón/);
    expect(en).toContain(
      'Notified drivers who confirmed their email may also get it by email, without your name. In Divoox Driver they see those details with your first name',
    );
    expect(en).toContain('we delete from your load what you were moving and the places. The rest');
    expect(en).toContain(
      '(the cities, the day, the weight and other load details and, if you hired, the price and the commission) is kept without your name. Notif',
    );
    expect(en).toMatch(/are deleted after 30 days, and emails already sent stay in their inbox/);
    expect(en).toMatch(/when you post a load, we store what you need to move, the pickup and/);
    expect(en).toMatch(/the approximate weight, the type of load, who loads and unloads it, the/);
    expect(en).toMatch(/Before you hire anyone, truck drivers in that city.* can see it/);
    expect(en).toContain('as you typed them, not your last name, phone number, or email');
  });

  it('cuenta las fotos del aviso y los documentos del viaje, con los plazos de verdad', () => {
    const { entregado, cancelado, maximo } = DIAS_DOCUMENTOS;
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toContain('las puede ver cualquier persona que abra Camiones');
    expect(es).toContain(
      `${entregado} días después de la entrega, ${cancelado} días después de una`,
    );
    expect(es).toContain(`a los ${maximo} días de subirlos`);
    expect(en).toContain('can be seen by anyone who opens Trucks');
    expect(en).toContain(
      `${entregado} days after delivery, ${cancelado} days after a cancellation`,
    );
    expect(en).toContain(`${maximo} days after you upload them`);
  });

  it('cuenta quién ve los permisos del camión y lo que ve el cliente al contratar', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toContain('esos documentos solo los ve el equipo de Divoox');
    expect(es).toContain('ve tu nombre y apellido, el modelo y la placa de tu camión');
    expect(en).toContain('only the Divoox team, which reviews them, sees those documents');
    expect(en).toContain('your first and last name and your truck’s model and plate');
  });
});

/**
 * C-FLEX-NUMERO-VERAZ (22 dic 2026): la lista «con quién compartimos» también dice que el conductor de
 * un paquete de Divoox Flex ve, mientras hace la ruta, el teléfono de quien recibe. Antes solo lo decía
 * la sección del chat. Comprobado en ROJO con la lista como estaba.
 */
describe('C-FLEX-NUMERO-VERAZ · con quién compartimos dice el teléfono de quien recibe el paquete', () => {
  it('en los dos idiomas', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(
      /En un paquete de Divoox Flex, el conductor ve además, mientras hace la ruta, el teléfono de quien recibe/,
    );
    expect(en).toMatch(
      /For a Divoox Flex package, the driver also sees, while running the route, the recipient’s phone number/,
    );
  });
});

describe('C-LICENCIA-REVERSO-OPCIONAL: la política dice la fecha de nacimiento y la salud del reverso', () => {
  it('en los dos idiomas', () => {
    const es = JSON.stringify(PRIVACIDAD.es);
    const en = JSON.stringify(PRIVACIDAD.en);
    expect(es).toContain('(nombre, número, vencimiento y fecha de nacimiento)');
    expect(es).toContain('guardamos la fecha de nacimiento que se lee en tu documento');
    expect(es).toContain(
      'trae datos de salud (grupo sanguíneo, alergias y un teléfono de emergencia)',
    );
    expect(en).toContain('(name, number, expiration date, and date of birth)');
    expect(en).toContain('we store the date of birth read from your document');
    expect(en).toContain(
      'shows health details (blood type, allergies, and an emergency phone number)',
    );
  });
});

// C-CATALOGO-FOTO (30 nov 2026, dictamen del auditor de tiendas): «Leer la foto» de Divoox Merchant
// manda la foto del producto o de la lista de precios a Gemini; Play exige que la política lo diga.
describe('fotos del catálogo leídas con inteligencia artificial', () => {
  it('la política lo dice en español y en inglés, también en la lista de proveedores', () => {
    const es = PRIVACIDAD.es.secciones.flatMap((s) => s.parrafos).join(' ');
    const en = PRIVACIDAD.en.secciones.flatMap((s) => s.parrafos).join(' ');
    // C-IA-SIN-MARCA (1 dic 2026, Richard): el proveedor se nombra por lo que es, sin su marca.
    expect(es).toMatch(/Fotos del catálogo de una tienda.*«Leer la foto».*proveedor externo/);
    expect(es).toMatch(
      /proveedores de inteligencia artificial que actúan por cuenta de Divoox \(revisan conversaciones de ayuda.*para mejorar la atención; ayudan a preparar.*leen las fotos de productos y de listas de precios/,
    );
    expect(en).toMatch(/Store catalog photos.*“Read the photo”.*outside provider/);
    expect(en).toMatch(
      /artificial intelligence providers acting on behalf of Divoox \(they review help conversations.*to improve our support; they help prepare.*read the product and price list photos/,
    );
  });
});

describe('C-CLIENTES-GERENTE-OFICIAL: la política dice que el Gerente oficial ve a los clientes nuevos', () => {
  it('en los dos idiomas, con lo que no ve', () => {
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(/Clientes en una ciudad con Gerente de Zona oficial/);
    expect(es).toMatch(/si confirmaste tu número de celular y si ya hiciste tu primer viaje/);
    expect(es).toMatch(/Nunca ve tu teléfono, tu correo, tus direcciones, tus pagos, tu saldo/);
    expect(en).toMatch(/Customers in a city with an official Zone Manager/);
    expect(en).toMatch(
      /whether you have confirmed your phone number and whether you have taken your first trip/,
    );
    expect(en).toMatch(/They never see your phone number, email, addresses, payments, balance/);
  });
  it('el líder del equipo ve cuándo estuvo en línea el conductor', () => {
    expect(texto(PRIVACIDAD.es)).toMatch(/cuándo fue la última vez que tu app estuvo en línea/);
    expect(texto(PRIVACIDAD.en)).toMatch(/when your app was last online/);
  });
});

describe('C-CANCELAR-VIAJE: los términos del cliente dicen el cargo por cancelar un viaje', () => {
  it('en los dos idiomas, con la deuda que se suma al próximo viaje', () => {
    const es = texto(TERMINOS.es);
    const en = texto(TERMINOS.en);
    expect(es).toMatch(/Viajes: puedes cancelar sin costo hasta que un conductor acepte el viaje/);
    expect(es).toMatch(/la distancia que el conductor ya había recorrido para ir a buscarte/);
    expect(es).toMatch(/queda como deuda a tu nombre y se suma a tu próximo viaje/);
    expect(en).toMatch(/Rides: you can cancel at no cost until a driver accepts the ride/);
    expect(en).toMatch(/based on the distance the driver had already traveled to pick you up/);
    expect(en).toMatch(/stays as a debt in your name and is added to your next ride/);
  });
  it('la fecha de los términos es la del cambio', () => {
    expect(TERMINOS.es.actualizado).toBe('Actualizado: 27 de diciembre de 2026');
    expect(TERMINOS.en.actualizado).toBe('Last updated: December 27, 2026');
  });
});

/**
 * C-PLACA-CON-PERMISO (6 dic 2026, auditor de tiendas): la foto de la placa y el título o registro
 * del vehículo están en la lista de lo que analiza la revisión automática. C-LECTURA-SIN-CASILLA
 * (12 dic 2026): ya no depende de una casilla; queda fuera quien eligió revisión solo por una persona.
 */
describe('C-PLACA-CON-PERMISO: la placa y el título en la política', () => {
  it('lo nombra en los dos idiomas, dentro de la revisión automática', () => {
    expect(texto(PRIVACIDAD.es)).toMatch(
      /foto de la placa y del título o registro de tu vehículo\. Esas fotos las subes para verificarte.*lee el número de la placa.*Prefiero que lo revise una persona.*tus fotos no se envían/,
    );
    expect(texto(PRIVACIDAD.en)).toMatch(
      /license plate and of its title or registration\. You upload those photos to get verified.*reads the plate number.*I’d rather have a person review it.*your photos are not sent/,
    );
  });
});

/**
 * C-COMISION-10-13 (7 dic 2026, orden de Richard) — todos los países. Un solo modelo para todos los
 * comercios: 10 % los tres primeros meses desde la aprobación y 13 % desde el cuarto mes, con los
 * 3 puntos de más para publicidad; el cambio es automático y hay aviso de 30 días si cambian las
 * comisiones. Sin los planes viejos (Inicial, Crece, Élite).
 */
describe('C-COMISION-10-13 · los términos para restaurantes', () => {
  it('(es) 10 %, 13 %, tres meses desde la aprobación, publicidad, prioridad, banner, automático y aviso de 30 días', () => {
    const t = texto(TERMINOS_RESTAURANTES.es);
    expect(t).toMatch(/10 % de comisión/);
    expect(t).toMatch(/13 % de comisión/);
    expect(t).toMatch(/tres primeros meses.*desde el día en que tu comercio queda aprobado/);
    // Ajuste de Richard (7 dic 2026): el 3 % paga publicidad, prioridad en la app y un banner.
    expect(t).toMatch(
      /3 puntos adicionales.*publicidad.*prioridad en el posicionamiento.*banner de tu negocio/,
    );
    expect(t).toMatch(/lo hace el sistema solo/);
    expect(t).toMatch(/30 días de anticipación/);
    expect(t).not.toMatch(/Inicial|Crece|Élite|7,5 %|12,5 %/);
  });
  it('(en) 10%, 13%, three months from approval, advertising, priority, banner, automatic and 30-day notice', () => {
    const t = texto(TERMINOS_RESTAURANTES.en);
    expect(t).toMatch(/10% commission/);
    expect(t).toMatch(/13% commission/);
    expect(t).toMatch(/first three months.*start on the day your business is approved/);
    expect(t).toMatch(
      /3 additional points.*advertising.*priority placement.*banner for your business/,
    );
    expect(t).toMatch(/automatically/);
    expect(t).toMatch(/30 days in advance/);
    expect(t).not.toMatch(/Starter|Growth|Elite|7\.5%|12\.5%/);
  });
  it('la fecha de los términos para restaurantes es la del cambio (C-COMISION-ZONA-FIJA, 9 dic)', () => {
    expect(TERMINOS_RESTAURANTES.es.actualizado).toContain('9 de diciembre de 2026');
    expect(TERMINOS_RESTAURANTES.en.actualizado).toContain('December 9, 2026');
  });
  it('C-COMISION-ZONA-FIJA: los términos dicen que en algunas ciudades la comisión es una sola desde el primer día', () => {
    expect(texto(TERMINOS_RESTAURANTES.es)).toMatch(
      /En algunas ciudades la comisión es una sola desde el primer día.*«Tu comisión»/,
    );
    expect(texto(TERMINOS_RESTAURANTES.en)).toMatch(
      /In some cities there is a single commission from day one.*“Your commission”/,
    );
  });
});

// C-CARGA (8 dic 2026, auditor de tiendas): la política nombra Carga y mudanzas (vehículo y ayudantes)
// y cuenta qué se guarda al tocar «Avísame cuando llegue», en los dos idiomas.
describe('C-CARGA · la política cuenta Carga y los avisos', () => {
  it('en español y en inglés', () => {
    const es = JSON.stringify(PRIVACIDAD.es);
    const en = JSON.stringify(PRIVACIDAD.en);
    expect(es).toContain('Carga y mudanzas');
    expect(es).toContain('cuántos ayudantes pediste');
    expect(es).toContain('«Avísame cuando llegue»');
    expect(en).toContain('Cargo and moving');
    expect(en).toContain('how many helpers you requested');
    expect(en).toContain('“Notify me when it arrives”');
  });
});

describe('C-RETIRO-PAGO-MOVIL · la política cuenta el retiro con el Gerente', () => {
  it('lo nombra en los dos idiomas, con lo que ve el Gerente y su borrado', () => {
    const es = JSON.stringify(PRIVACIDAD.es);
    const en = JSON.stringify(PRIVACIDAD.en);
    expect(es).toMatch(
      /Retiros por pago móvil con tu Gerente de Zona.*cédula o RIF del titular.*captura del comprobante.*Cuando borras tu cuenta se borran/,
    );
    expect(en).toMatch(
      /Mobile payment withdrawals with your Zone Manager.*account holder’s ID number.*screenshot of the payment receipt.*When you delete your account/,
    );
    expect(es).toMatch(/foto de tu vehículo muestre de verdad un vehículo/);
    expect(en).toMatch(/photo of your vehicle really shows a vehicle/);
  });
});

// C-PRIVACIDAD-REFRIGERADO-ONE (14 dic 2026, auditor de tiendas, autorizado por Gerencia): la política
// cuenta los papeles del camión refrigerado y Divoox One, y cada frase sigue diciendo lo que hace el
// código: si el código cambia (la IA mira los papeles de frío, el audio se guarda, cambia el botón), esto
// se pone rojo y la política se corrige en el mismo cambio. Nunca nombra al proveedor de IA.
describe('C-PRIVACIDAD-REFRIGERADO-ONE · camión refrigerado y Divoox One', () => {
  const raiz = join(__dirname, '..', '..', '..', '..');
  const codigo = (ruta: string) => readFileSync(join(raiz, ruta), 'utf8');
  const es = JSON.stringify(PRIVACIDAD.es);
  const en = JSON.stringify(PRIVACIDAD.en);

  it('los papeles del camión refrigerado y lo que guarda la carga refrigerada, en los dos idiomas', () => {
    expect(es).toContain('foto de su equipo de frío');
    expect(es).toContain('permiso sanitario del vehículo');
    expect(es).toContain('no pasan por la revisión automática');
    expect(es).toContain('la temperatura y el tipo de mercancía');
    expect(en).toContain('photo of its cooling unit');
    expect(en).toContain('vehicle health permit');
    expect(en).toContain('do not go through the automated review');
    expect(en).toContain('the temperature and the type of goods');
  });

  it('Divoox One: micrófono al tocarlo, sin audio, proveedor externo y «Confirmar viaje»', () => {
    expect(es).toContain('El micrófono se usa solo cuando lo tocas');
    expect(es).toContain('Divoox no recibe ni guarda el audio');
    expect(es).toContain('un proveedor externo de inteligencia artificial');
    expect(es).toContain('«Confirmar viaje»');
    expect(en).toContain('The microphone is used only when you tap it');
    expect(en).toContain('Divoox does not receive or store the audio');
    expect(en).toContain('an external artificial intelligence provider');
    expect(en).toContain('“Confirm ride.”');
    for (const t of [es, en]) expect(t).not.toMatch(/deepseek|gemini|openai|anthropic|claude/i);
  });

  it('el código hace lo que dice la política', () => {
    // El audio no se guarda y el permiso se pide al tocar el micrófono.
    const voz = codigo('apps/cliente/src/one/useNotaDeVoz.ts');
    expect(voz).toContain('recordingOptions: { persist: false }');
    expect(voz).toMatch(
      /const empezar = useCallback\(async \(\) => \{[\s\S]*requestPermissionsAsync/,
    );
    // El botón de la app se llama como dice la política.
    const textos = codigo('apps/cliente/src/one/textos.ts');
    expect(textos).toContain("confirmar: 'Confirmar viaje'");
    expect(textos).toContain('Confirm ride');
    // Lo que se guarda de cada mensaje: el canal y el resultado, nunca el texto.
    const esquema = codigo('schema.sql');
    const frases = esquema.slice(esquema.indexOf('CREATE TABLE IF NOT EXISTS one_frases'));
    expect(frases.slice(0, frases.indexOf(');'))).not.toMatch(/^\s*(texto|mensaje|frase)\s/m);
    // Los papeles de frío no pasan por la IA: la foto no se mira y no hay lectura de placa para ellos.
    const ia = codigo('apps/servidor/src/verificacionIa.ts');
    expect(ia).not.toMatch(/foto_equipo_frio|permiso_sanitario/);
    const kyc = codigo('apps/servidor/src/kycAutoRegla.ts');
    expect(kyc).not.toMatch(/foto_equipo_frio|permiso_sanitario/);
    // Se borran con la cuenta (las propuestas y las frases de Divoox One).
    const borrar = codigo('apps/servidor/src/borrarCuenta.ts');
    expect(borrar).toContain('DELETE FROM one_frases WHERE usuario_id = ?');
    expect(borrar).toContain('DELETE FROM one_propuestas WHERE usuario_id = ?');
  });
});

describe('C-TERMINOS-PUNTOS-ESPERA · reglas oficiales de los puntos por esperar', () => {
  const raiz = join(__dirname, '..', '..', '..', '..');
  const codigo = (r: string) => readFileSync(join(raiz, r), 'utf8');
  const seccion = (d: typeof TERMINOS.es, id: string) =>
    (d.secciones.find((s) => s.id === id)?.parrafos ?? []).join(' ');

  it('los términos del cliente traen la sección en los dos idiomas, con la regla de fábrica', () => {
    const es = seccion(TERMINOS.es, 'puntos-espera');
    const en = seccion(TERMINOS.en, 'wait-points');
    expect(es).toContain('sin sorteo ni azar');
    expect(en).toContain('with no drawing or element of chance');
    expect(es).toContain(
      'los primeros 2 minutos no suman, después 1 punto por cada minuto completo, hasta 10 puntos por viaje, y 10 puntos valen 1 dólar (USD)',
    );
    expect(en).toContain(
      'the first 2 minutes don’t earn points, then 1 point for each full minute, up to 10 points per ride, and 10 points are worth 1 US dollar (USD)',
    );
    expect(es).toContain('Los puntos se suman a tu cuenta cuando el viaje termina.');
    expect(en).toContain('Points are added to your account when the ride is completed.');
    expect(es).toContain('el conductor recibe siempre su viaje completo');
    expect(en).toContain('your driver always gets the full fare');
    expect(es).toContain('los puntos vuelven enteros a tu cuenta');
    expect(en).toContain('the points go back to your account in full');
    expect(es).toContain('no se cambian por efectivo ni se pasan a otra cuenta');
    expect(en).toContain('can’t be exchanged for cash or moved to another account');
    expect(es).toContain('Los puntos no vencen mientras tu cuenta esté activa.');
    expect(en).toContain('Points don’t expire while your account is active.');
    expect(es).toContain('Si borras tu cuenta, los puntos que no usaste se pierden');
    expect(en).toContain('If you delete your account, any unused points are lost');
    expect(TERMINOS.es.actualizado).toBe('Actualizado: 27 de diciembre de 2026');
    expect(TERMINOS.en.actualizado).toBe('Last updated: December 27, 2026');
  });

  it('la política de privacidad dice qué se guarda de los puntos', () => {
    const es = PRIVACIDAD.es.secciones.flatMap((s) => s.parrafos).join(' ');
    const en = PRIVACIDAD.en.secciones.flatMap((s) => s.parrafos).join(' ');
    expect(es).toContain('Puntos por esperar (en la app Divoox, donde está disponible)');
    expect(en).toContain('Wait points (in the Divoox app, where available)');
  });

  it('el código sigue haciendo lo que dicen los términos', () => {
    const regla = codigo('packages/compartido/src/esperaPuntos.ts');
    expect(regla).toMatch(
      /REGLA_ESPERA_PUNTOS: ReglaEsperaPuntos = \{\s*activa: true,\s*minutosSinPuntos: 2,\s*puntosPorMinuto: 1,\s*puntosUnidad: 10,\s*centavosUnidad: 100,\s*tope: 10,\s*\}/,
    );
    expect(regla).toContain("MONEDA_PUNTOS_ESPERA = 'USD'");
    const srv = codigo('apps/servidor/src/esperaPuntos.ts');
    // Se ganan solo al terminar, viajes de personas para ahora; la espera llega hasta la primera aceptación.
    expect(srv).toContain("v.estado = 'terminado'");
    expect(srv).toContain('v.programado_para IS NULL');
    expect(srv).toContain("o.tipo_operacion = 'viaje_pasajero'");
    expect(srv).toContain('SELECT MIN(a.inicio) FROM asignaciones_operacion a');
    // Lo usado vuelve si el viaje no se hizo (cancelado, sin conductor o no se presentó).
    expect(srv).toContain("v.estado IN ('cancelado', 'no_show', 'sin_conductor')");
    // Lo ganado se respeta con la promoción apagada.
    expect(srv).toContain('se usan aunque la promoción de su ciudad');
    // Un cambio de regla no toca un viaje que ya buscaba conductor.
    expect(srv).toContain('INSERT OR IGNORE INTO espera_puntos_regla_viaje');
    // Sin vencimiento en el código; al borrar la cuenta el libro queda como contabilidad sin persona.
    expect(srv).not.toMatch(/vence|expir/i);
    expect(codigo('apps/servidor/src/borradoEsquema.ts')).toContain("espera_puntos: 'dinero'");
  });
});

/**
 * Candado C-PRIVACIDAD-MODELO-TELEFONO (16 dic 2026, auditor de tiendas): las apps mandan la marca y
 * el modelo del teléfono al registrar los avisos; la política lo tiene que decir (Google Play, datos
 * de usuario). Si la app deja de mandarlo, la frase puede salir.
 */
describe('privacidad dice la marca y el modelo del teléfono que mandan las apps', () => {
  const avisos = readFileSync(join(__dirname, '../../../../packages/movil/src/avisos.ts'), 'utf8');
  it('las apps los mandan', () => {
    expect(avisos).toContain('Device.manufacturer');
    expect(avisos).toContain('Device.modelName');
  });
  it('en español y en inglés', () => {
    expect(texto(PRIVACIDAD.es)).toContain('la marca y el modelo de tu teléfono');
    expect(texto(PRIVACIDAD.en)).toContain('your phone’s make and model');
  });
});

/**
 * Candado C-PRIVACIDAD-EMERGENCIA-POSTULACION (16 dic 2026, auditor de tiendas, Google Play datos de
 * usuario): la política dice qué se guarda del formulario de Gerente de Zona.
 */
describe('privacidad: la postulación a Gerente de Zona', () => {
  it('el formulario de Gerente de Zona está en la política, en los dos idiomas', () => {
    expect(texto(PRIVACIDAD.es)).toContain('Postulación a Gerente de Zona (opcional)');
    expect(texto(PRIVACIDAD.en)).toContain('Zone Manager application (optional)');
  });
});

/**
 * Candado C-PRIVACIDAD-LLAMADA-APP (16 dic 2026, auditor de tiendas, Google Play datos de usuario):
 * la llamada por la app usa el micrófono y manda el audio a LiveKit; la política lo dice en los dos
 * idiomas. Mientras el servidor no pida grabación, «no se graba» es cierto: si alguien la pide,
 * esta prueba se pone roja y hay que cambiar el texto y la declaración de datos antes de publicar.
 */
describe('privacidad: la llamada por la app, el micrófono y LiveKit', () => {
  const ruta = readFileSync(
    join(__dirname, '../../../servidor/src/rutas/llamadaApp.ts'),
    'utf8',
  ).toLowerCase();
  it('el servidor no pide grabar la llamada', () => {
    expect(ruta).not.toMatch(/egress|roomrecord|recording|canrecord|grabar/);
  });
  it('en español: micrófono, audio sin grabar y LiveKit como proveedor', () => {
    const p = texto(PRIVACIDAD.es);
    expect(p).toContain('Llamada por la app');
    expect(p).toContain('«Llamar por la app»');
    expect(p).toContain('Divoox no graba ni guarda el audio');
    expect(p).toContain('LiveKit (el audio de la llamada por la app');
  });
  it('en inglés: micrófono, audio sin grabar y LiveKit como proveedor', () => {
    const p = texto(PRIVACIDAD.en);
    expect(p).toContain('In-app call');
    expect(p).toContain('“Call in the app”');
    expect(p).toContain('Divoox does not record or store the audio');
    expect(p).toContain('LiveKit (the audio of the in-app call');
  });
});

/**
 * Candado C-PRIVACIDAD-LLAMADA-NUMERO (21 dic 2026, orden de Richard): «Llamar a su número» muestra el
 * celular del otro del viaje; la política lo dice en los dos idiomas (a quién, cuándo deja de verse y
 * que la llamada la cobra el operador). Google Play pide declararlo; Apple, el permiso (5.1.2).
 */
describe('privacidad: «Llamar a su número» muestra el celular al otro del viaje', () => {
  it('en español', () => {
    const p = texto(PRIVACIDAD.es);
    expect(p).toContain('Llamar a su número');
    expect(p).toContain('solo se le muestra a la otra persona de ese viaje');
    expect(p).toContain('deja de verse en la app');
    expect(p).toContain('tu operador puede cobrarla');
    expect(p).toContain('las rige su propia política de privacidad');
  });
  it('en inglés', () => {
    const p = texto(PRIVACIDAD.en);
    expect(p).toContain('Call their number');
    expect(p).toContain('shown only to the other person on that ride');
    expect(p).toContain('it is no longer shown in the app');
    expect(p).toContain('your carrier may charge for it');
    expect(p).toContain('governed by its own privacy policy');
  });
});

describe('C-PRIVACIDAD-FLEET-PARTNER: la política cuenta qué ve el Fleet Partner de su flota', () => {
  const seccion = (d: typeof PRIVACIDAD.es, n: string) =>
    texto({ secciones: d.secciones.filter((x) => x.titulo.startsWith(`${n}.`)) });
  it('(es) sección 4: qué ve, que recibe una parte de la comisión sin cifras y qué pasa al borrar la cuenta', () => {
    const t = seccion(PRIVACIDAD.es, '4');
    expect(t).toMatch(
      /Fleet Partner y su flota.*tu nombre.*desde cuándo.*tipo de tu vehículo.*aprobada o en verificación/,
    );
    expect(t).toMatch(/recibe una parte de la comisión/);
    expect(t).toMatch(/Si borras tu cuenta, sales de su flota/);
    expect(t).toMatch(/Si eres Fleet Partner y borras tu cuenta, tu flota queda sin cuenta/);
    expect(t).toMatch(/Los pasajeros no ven a tu Fleet Partner/);
    expect(seccion(PRIVACIDAD.es, '5')).toMatch(/Con tu Fleet Partner/);
  });
  it('(en) section 4: what it sees, a share of the commission with no figures, and what deleting does', () => {
    const t = seccion(PRIVACIDAD.en, '4');
    expect(t).toMatch(
      /Fleet Partner and its fleet.*your name.*since when.*vehicle type.*approved or under review/,
    );
    expect(t).toMatch(/receives a share of the commission/);
    expect(t).toMatch(/If you delete your account, you leave its fleet/);
    expect(t).toMatch(
      /If you are a Fleet Partner and delete your account, your fleet is left without an account/,
    );
    expect(t).toMatch(/Passengers do not see your Fleet Partner/);
    expect(seccion(PRIVACIDAD.en, '5')).toMatch(/Your Fleet Partner/);
  });
  it('sin cifras de la comisión en ese párrafo (la parte exacta no se publica)', () => {
    for (const d of [PRIVACIDAD.es, PRIVACIDAD.en]) {
      const p = d.secciones
        .flatMap((x) => x.parrafos)
        .filter((x) => /Fleet Partner/.test(x))
        .join(' ');
      expect(p).not.toMatch(/\d\s?%|por ciento|percent/i);
    }
  });
});

describe('C-PRIVACIDAD-AMBULANCIA: la política cuenta qué recibe el dueño de una ambulancia y qué guardamos', () => {
  const seccion = (d: typeof PRIVACIDAD.es, n: string) =>
    texto({ secciones: d.secciones.filter((x) => x.titulo.startsWith(`${n}.`)) });
  it('(es) secciones 2, 4 y 5: lo que registra el dueño, lo que se envía y que Divoox no cobra', () => {
    expect(seccion(PRIVACIDAD.es, '2')).toMatch(
      /Ambulancia \(donde está disponible\).*placa.*fotos.*permiso sanitario.*seguro.*celular de contacto.*clientes de tu zona.*Todo se borra cuando borras tu cuenta/,
    );
    expect(seccion(PRIVACIDAD.es, '4')).toMatch(
      /Ambulancia \(clientes.*tu ubicación en ese momento.*tu celular.*dueño de esa ambulancia.*Divoox no despacha ambulancias/,
    );
    const s5 = seccion(PRIVACIDAD.es, '5');
    expect(s5).toMatch(
      /proveedor independiente y no Divoox, tu celular y tu ubicación para que te llame.*Divoox no cobra ni fija el precio.*Se borra con tu cuenta/,
    );
    expect(s5).toMatch(
      /Si eres dueño de una ambulancia.*clientes de tu zona.*placa, fotos, permiso sanitario, seguro y celular/,
    );
  });
  it('(en) sections 2, 4 and 5: what the owner registers, what is sent, and that Divoox does not charge', () => {
    expect(seccion(PRIVACIDAD.en, '2')).toMatch(
      /Ambulance \(where available\).*license plate.*photos.*health permit.*insurance.*contact phone number.*Customers in your zone.*deleted when you delete your account/,
    );
    expect(seccion(PRIVACIDAD.en, '4')).toMatch(
      /Ambulance \(customers.*your location at that moment.*your phone number.*owner of that ambulance.*Divoox does not dispatch ambulances.*911/,
    );
    const s5 = seccion(PRIVACIDAD.en, '5');
    expect(s5).toMatch(
      /independent provider and not Divoox, so they can call you.*does not charge for it or set the price.*deleted with your account/,
    );
    expect(s5).toMatch(
      /If you own an ambulance.*customers in your zone.*license plate, photos, health permit, insurance, and phone number/,
    );
  });
});

/**
 * C-BORRADO-RECARGAS (23 dic 2026, dictamen del auditor de tiendas para Driver 0.1.174) — todos los
 * países con pago móvil. La política cuenta la compra de saldo con su comprobante: quién lo ve, que la
 * lectura se hace en el teléfono, el borrador de 30 minutos y que al borrar la cuenta se van las
 * imágenes y el banco. El líder ya no «nunca ve tus fotos» salvo el retiro. Igual la página de borrar.
 */
describe('C-BORRADO-RECARGAS: la compra de saldo en la política y en borrar cuenta', () => {
  it('lo cuenta en los dos idiomas', async () => {
    const { BORRAR_CUENTA } = await import('./legales');
    const es = texto(PRIVACIDAD.es);
    const en = texto(PRIVACIDAD.en);
    expect(es).toMatch(
      /Las únicas excepciones son los datos que le das para un retiro o una compra de saldo/,
    );
    expect(es).not.toMatch(/La única excepción son los datos que tú le das para un retiro/);
    expect(es).toMatch(/Compra de saldo por pago móvil.*captura o foto del comprobante/);
    expect(es).toMatch(/esa lectura se hace en tu teléfono/);
    expect(es).toMatch(
      /quien atiende las recargas en tu ciudad.*los Gerentes de Operaciones que le ayudan y nuestro equipo/,
    );
    // El llavero no vence solo: el borrador se borra al vencer con la app abierta o al volver a abrirla.
    expect(es).toMatch(
      /Ese borrador sirve por 30 minutos: se borra al vencer \(o, si la app está cerrada, la próxima vez que la abras\)/,
    );
    expect(es).not.toMatch(/por un máximo de 30 minutos/);
    expect(es).toMatch(/las imágenes de los comprobantes y el banco de tus compras de saldo/);
    expect(en).toMatch(
      /The only exceptions are the information you give them for a mobile payment withdrawal or a balance top-up/,
    );
    expect(en).toMatch(
      /Balance top-ups by mobile payment.*screenshot or photo of your payment receipt/,
    );
    expect(en).toMatch(/that reading happens on your phone/);
    expect(en).toMatch(
      /the person who handles top-ups in your city.*the Operations Managers who help them, and our team/,
    );
    expect(en).toMatch(
      /That draft is good for 30 minutes: it is erased when it expires \(or, if the app is closed, the next time you open it\)/,
    );
    expect(en).not.toMatch(/for up to 30 minutes/);
    // Comprobado en el código: MINUTOS_ESCALAR = 60 avisa a los admins, que pueden ver y aprobar.
    // HORA_ABRE = 7 y HORA_CIERRA = 22: fuera de ese horario el aviso espera.
    expect(es).toMatch(
      /si nadie la confirma en una hora \(entre las 7 de la mañana y las 10 de la noche, hora de tu ciudad\), le avisamos a nuestro equipo/,
    );
    expect(es).toMatch(
      /los datos contables \(el monto, la moneda, la tasa, la fecha y el número de referencia\) y si se aprobó o no/,
    );
    expect(en).toMatch(
      /if no one confirms it within an hour \(between 7 a\.m\. and 10 p\.m\., your city’s time\), we alert our team/,
    );
    expect(en).toMatch(
      /the accounting data \(the amount, currency, rate, date, and reference number\) and whether it was approved remain/,
    );
    // borrarCuenta responde 409 con una recarga pendiente.
    expect(es).toMatch(/Mientras una compra de saldo espera respuesta no puedes borrar tu cuenta/);
    expect(en).toMatch(/While a top-up is waiting for an answer you cannot delete your account/);
    expect(en).toMatch(/the receipt images and the bank of your balance top-ups/);
    expect(JSON.stringify(BORRAR_CUENTA.es)).toContain(
      'las imágenes de los comprobantes y el banco de tus compras de saldo',
    );
    expect(JSON.stringify(BORRAR_CUENTA.en)).toContain(
      'the receipt images and the bank of your balance top-ups',
    );
    expect(BORRAR_CUENTA.es.actualizado).toBe('Actualizado: 23 de diciembre de 2026');
    expect(BORRAR_CUENTA.en.actualizado).toBe('Last updated: December 23, 2026');
  });

  it('C-CAMILA-ESCUCHA: la política dice que los audios se pasan a texto con un proveedor de IA, sin nombrarlo', () => {
    const es = JSON.stringify(PRIVACIDAD.es);
    const en = JSON.stringify(PRIVACIDAD.en);
    expect(es).toContain('Notas de voz y audios por WhatsApp');
    expect(es).toContain('No guardamos el archivo de audio');
    expect(en).toContain('Voice notes and audio on WhatsApp');
    expect(en).toContain('We do not keep the audio file');
    // Y ya no dice lo contrario en otra frase.
    expect(es).not.toMatch(/los audios que mandes por WhatsApp no se envían/);
    expect(es).not.toContain('un video, un audio o un documento');
    expect(es).toContain('Las notas de voz y los audios los pasamos a texto');
    expect(en).not.toContain('a video, an audio message, or a document');
    expect(en).toContain('We turn voice notes and audio messages into text');
    expect(en).not.toMatch(/voice messages you send on WhatsApp are not sent/);
  });
});

/**
 * C-WEB-EMERGENCIA-PRIMERO (27 dic 2026, Richard): en peligro, primero el número de emergencias del
 * país; después, Divoox. Sin prometer tiempos ni ayuda.
 */
describe('C-WEB-EMERGENCIA-PRIMERO: los términos dicen primero emergencias', () => {
  const parrafo = (d: { secciones: { parrafos: string[] }[] }, con: RegExp) =>
    d.secciones.flatMap((s) => s.parrafos).filter((p) => con.test(p));
  it.each([
    ['clientes', TERMINOS],
    ['conductores y repartidores', TERMINOS_REPARTIDORES],
  ])(
    '%s: el orden y que Divoox no es un servicio de emergencias, en los dos idiomas',
    (_n, doc) => {
      const es = parrafo(doc.es, /no es un servicio de emergencias/);
      const en = parrafo(doc.en, /not an emergency service/);
      expect(es).toHaveLength(1);
      expect(en).toHaveLength(1);
      expect(es[0]).toMatch(
        /llama primero al número de emergencias de tu país.*[Dd]espués.*avísanos/s,
      );
      expect(es[0]).toMatch(/ni reemplaza a la policía, los bomberos o una ambulancia/);
      expect(en[0]).toMatch(/call your country’s emergency number first.*[Tt]hen.*let us know/s);
      expect(en[0]).toMatch(/doesn’t replace the police, the fire department, or an ambulance/);
      for (const p of [...es, ...en])
        expect(p).not.toMatch(
          /minuto|minute|de inmediato|immediately|garantiza|guarantee|\b911\b/i,
        );
      expect(doc.es.actualizado).toBe('Actualizado: 27 de diciembre de 2026');
      expect(doc.en.actualizado).toBe('Last updated: December 27, 2026');
    },
  );
});

describe('C-PRIVACIDAD-MENORES (30 dic 2026)', () => {
  it('la política dice qué se guarda de un menor, que ya no se crean viajes nuevos y qué pasa al borrar', () => {
    const parrafos = (i: 'es' | 'en', n: number) =>
      PRIVACIDAD[i].secciones.find((x) => x.titulo.startsWith(`${n}. `))?.parrafos.join(' ') ?? '';
    expect(parrafos('es', 2)).toMatch(
      /ya no ofrece viajes para un menor que va solo.*PIN de 4 números/,
    );
    expect(parrafos('en', 2)).toMatch(
      /no longer offers rides for a minor traveling alone.*4-digit PIN/,
    );
    expect(parrafos('es', 6)).toContain(
      'Datos de un menor en tus viajes fijos: los guardamos mientras',
    );
    expect(parrafos('en', 6)).toContain(
      'A minor’s information in your regular rides: we keep it while',
    );
    expect(parrafos('es', 10)).toContain('ver, corregir o pedir que borremos');
    expect(parrafos('en', 10)).toContain('view, correct, or ask us to delete');
    // Lo de antes dejó de ser cierto: un adulto sí nos dio el nombre de menores de 13.
    expect(parrafos('es', 10)).not.toContain('no recogemos sus datos a sabiendas');
    expect(parrafos('en', 10)).not.toContain('don’t knowingly collect their data');
  });
});
