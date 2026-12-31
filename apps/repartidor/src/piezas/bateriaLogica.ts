/**
 * C-BATERIA-AL-CONECTAR (6 dic 2026, Gerencia; Guayana) — todos los países, Android. Con el ahorro
 * de batería encendido para Driver, Xiaomi, Tecno, Infinix y Samsung cortan la ubicación con la
 * pantalla apagada: el conductor queda «conectado» sin mandar ubicación y deja de recibir viajes.
 * Como Uber Driver y DoorDash Dasher, al CONECTARSE (no en el alta, que sigue igual) se le pide
 * dejar Divoox Driver «sin restricción».
 *
 * C-BATERIA-POR-MARCA (15 dic 2026, orden de Richard por Gerencia; ficha
 * docs/investigaciones-rea/2026-12-15-desconexiones-conductor.md): no hay forma oficial de saltarse
 * el ahorro de cada fabricante (dontkillmyapp.com); lo que funciona es guiar con los pasos exactos de
 * SU marca y comprobar después. La hoja muestra los pasos de la marca del teléfono, abre la pantalla
 * de batería de Driver y, en las marcas que lo tienen, la de inicio automático. Al volver de los
 * ajustes se comprueba sola: si Driver sigue bajo el ahorro de batería, se le vuelve a pedir. «Ahora
 * no» solo la calla una hora (antes, un día).
 */
export const LLAVE_BATERIA = 'divoox.bateria-ahora-no';
export const AHORA_NO_BATERIA_MS = 60 * 60 * 1000;

// C-BATERIA-EN-VIAJE. «Optimizada» por sí sola no confirma esta restricción.
export function alRevisarRestriccion(
  anterior: { restringida: boolean; pospuesta: boolean },
  lectura: boolean | null,
) {
  const restringida = lectura === true;
  const pospuesta = anterior.pospuesta && lectura !== false;
  return anterior.restringida === restringida && anterior.pospuesta === pospuesta
    ? anterior
    : { restringida, pospuesta };
}

export const RESTRICCION = {
  es: {
    titulo: 'La batería está limitando tu ubicación',
    cuerpo:
      'El teléfono puede dejar de enviar tu ubicación con la pantalla apagada. Cuando estés detenido, revisa la batería de Driver.',
    revisar: 'Revisar batería',
    error:
      'No se pudieron abrir los ajustes. Cuando estés detenido, busca Driver en los ajustes del teléfono.',
  },
  en: {
    titulo: 'Battery settings are limiting location updates',
    cuerpo:
      'Your phone may stop sharing your location when the screen is off. Check Driver’s battery settings when you’re safely parked.',
    revisar: 'Check battery settings',
    error: 'Couldn’t open settings. When safely parked, look for Driver in your phone’s settings.',
  },
};

export function debePedirBateria(o: {
  plataforma: string;
  optimizada: boolean;
  ahoraNoEn: string | null;
  ahora: number;
}): boolean {
  if (o.plataforma !== 'android' || !o.optimizada) return false;
  const antes = o.ahoraNoEn ? Number(o.ahoraNoEn) : NaN;
  return !(Number.isFinite(antes) && o.ahora - antes < AHORA_NO_BATERIA_MS);
}

/**
 * C-BOTONES-SOBRE-LA-BARRA (21 dic 2026, Android de Richard): «Ya lo hice» nunca encierra. En Xiaomi
 * el teléfono puede seguir diciendo que Driver está bajo el ahorro aunque el conductor ya lo cambió
 * en MIUI; antes la hoja volvía una y otra vez y la única salida era «Ahora no», escondida bajo la
 * barra del sistema. Ahora: si ya no está bajo el ahorro, se cierra; la primera vez que sigue igual,
 * «Todavía falta»; si lo vuelve a tocar con ese aviso a la vista y sigue igual, se cierra y se calla
 * una hora, igual que «Ahora no».
 */
export function despuesDeYaLoHice(o: {
  optimizada: boolean;
  faltaAVista: boolean;
}): 'cerrar' | 'falta' | 'callar' {
  if (!o.optimizada) return 'cerrar';
  return o.faltaAVista ? 'callar' : 'falta';
}

/**
 * C-CONEXION-CON-PERMISOS (25 dic 2026, auditoría de la ubicación; todos los países, Android): no se
 * conecta sin la ubicación en «Permitir todo el tiempo» ni con Driver bajo el ahorro de batería. Sin lo
 * primero Android no deja revivir el servicio; sin lo segundo el teléfono lo cierra con la pantalla
 * apagada. La batería tiene salida (C-BOTONES-SOBRE-LA-BARRA: nunca encierra): si el teléfono sigue
 * diciendo «con ahorro» después de que el conductor insistió, pasa y queda anotado en el servidor.
 */
export type FaltaTelefono = 'ubicacion_fondo' | 'bateria';
export function faltaParaConectar(o: {
  plataforma: string;
  /** El interruptor del servidor (`exigirPermisos`); un servidor viejo no lo manda y vale encendido. */
  exigir: boolean | undefined;
  ubicFondo: boolean;
  bateriaLista: boolean;
}): FaltaTelefono | null {
  if (o.plataforma !== 'android' || o.exigir === false) return null;
  if (!o.ubicFondo) return 'ubicacion_fondo';
  return o.bateriaLista ? null : 'bateria';
}

export type MarcaTelefono =
  'xiaomi' | 'samsung' | 'tecno' | 'infinix' | 'huawei' | 'motorola' | 'otra';

/** La marca a partir de `Device.manufacturer` / `Device.brand` (Redmi y POCO son Xiaomi; Honor, Huawei). */
export function marcaDelTelefono(fabricante: string | null, marca?: string | null): MarcaTelefono {
  const t = `${fabricante ?? ''} ${marca ?? ''}`.toLowerCase();
  if (/xiaomi|redmi|poco/.test(t)) return 'xiaomi';
  if (/samsung/.test(t)) return 'samsung';
  if (/infinix/.test(t)) return 'infinix';
  if (/tecno|itel|transsion/.test(t)) return 'tecno';
  if (/huawei|honor/.test(t)) return 'huawei';
  if (/motorola|moto|lenovo/.test(t)) return 'motorola';
  return 'otra';
}

/**
 * Pantallas de «inicio automático» de cada marca (dontkillmyapp.com y Traccar/AutoStarter). Se
 * prueban en orden; si ninguna existe en ese teléfono, se abre la de batería de Driver.
 */
export const INICIO_AUTOMATICO: Record<MarcaTelefono, { paquete: string; clase: string }[]> = {
  xiaomi: [
    {
      paquete: 'com.miui.securitycenter',
      clase: 'com.miui.permcenter.autostart.AutoStartManagementActivity',
    },
  ],
  samsung: [
    {
      paquete: 'com.samsung.android.lool',
      clase: 'com.samsung.android.sm.battery.ui.BatteryActivity',
    },
    {
      paquete: 'com.samsung.android.sm',
      clase: 'com.samsung.android.sm.battery.ui.BatteryActivity',
    },
  ],
  tecno: [
    { paquete: 'com.transsion.phonemaster', clase: 'com.cyin.himgr.autostart.AutoStartActivity' },
  ],
  infinix: [
    { paquete: 'com.transsion.phonemaster', clase: 'com.cyin.himgr.autostart.AutoStartActivity' },
  ],
  huawei: [
    // Los Honor separados de Huawei (MagicOS). La clase está leída en su `HnSystemManager.apk`: abierta y sin
    // permiso (github.com/jemcik/Gloaming, docs/DECISIONS.md; la misma en PurpleI2P/i2pd-android). Sin probar
    // en un Honor nuestro. No hace falta `<queries>`: se abre directo, sin consultar si está instalada.
    {
      paquete: 'com.hihonor.systemmanager',
      clase: 'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
    },
    {
      paquete: 'com.huawei.systemmanager',
      clase: 'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
    },
    {
      paquete: 'com.huawei.systemmanager',
      clase: 'com.huawei.systemmanager.optimize.process.ProtectActivity',
    },
  ],
  motorola: [],
  otra: [],
};

type Textos = {
  titulo: string;
  cuerpo: string;
  todaviaFalta: string;
  pasos: Record<MarcaTelefono, readonly string[]>;
  bateria: string;
  inicio: string;
  listo: string;
  ahoraNo: string;
  /** C-CONEXION-CON-PERMISOS: la hoja cuando es condición para conectarse. */
  cuerpoObligatorio: string;
  despues: string;
};

export const TEXTOS_BATERIA: { es: Textos; en: Textos } = {
  es: {
    titulo: 'Que tu teléfono no apague Divoox Driver',
    cuerpo:
      'Tu teléfono ahorra batería cerrando Driver con la pantalla apagada. Así deja de enviar tu ubicación y no te llegan viajes. Haz estos pasos una sola vez:',
    todaviaFalta:
      'Todavía falta: Driver sigue con el ahorro de batería. Toca «Batería de Driver» y elige «Sin restricciones».',
    pasos: {
      xiaomi: [
        'Toca «Batería de Driver» y en «Ahorro de batería» elige «Sin restricciones».',
        'Toca «Inicio automático» y actívalo para Divoox Driver.',
        'Toca «Batería de Driver», entra en «Otros permisos» y activa «Mostrar en pantalla de bloqueo»: así ves la oferta con el teléfono bloqueado.',
        'Abre las apps recientes, mantén presionada Divoox Driver y toca el candado.',
      ],
      samsung: [
        'Toca «Batería de Driver» y elige «Sin restricciones».',
        'Toca «Ahorro de Samsung» y en «Límites de uso en segundo plano» saca Driver de «Apps en suspensión» y de «Apps en suspensión profunda».',
        'En esa misma pantalla, agrega Driver a «Apps que nunca se suspenden».',
      ],
      tecno: [
        'Toca «Batería de Driver» y elige «Sin restricciones» (o apaga «Administración de energía»).',
        'Toca «Inicio automático» (Phone Master) y permite Divoox Driver.',
        'Abre las apps recientes, desliza Divoox Driver hacia abajo y toca el candado.',
      ],
      infinix: [
        'Toca «Batería de Driver» y elige «Sin restricciones» (o apaga «Administración de energía»).',
        'Toca «Inicio automático» (Phone Master) y permite Divoox Driver.',
        'Abre las apps recientes, desliza Divoox Driver hacia abajo y toca el candado.',
      ],
      huawei: [
        'Toca «Inicio automático» y apaga «Gestionar automáticamente» para Divoox Driver; deja encendidos «Inicio automático», «Inicio secundario» y «Ejecutar en segundo plano».',
        'Toca «Batería de Driver» y elige «No optimizar» o «Sin restricciones».',
        'Abre las apps recientes, desliza Divoox Driver hacia abajo y toca el candado.',
      ],
      motorola: [
        'Toca «Batería de Driver» y elige «Sin restricciones».',
        'En esa misma pantalla, en «Datos móviles», activa «Datos en segundo plano».',
      ],
      otra: [
        'Toca «Batería de Driver» y elige «Sin restricciones» o «No optimizar».',
        'Si tu teléfono tiene «Inicio automático», actívalo para Divoox Driver.',
      ],
    },
    bateria: 'Batería de Driver',
    inicio: 'Inicio automático',
    listo: 'Ya lo hice',
    ahoraNo: 'Ahora no',
    cuerpoObligatorio:
      'Para conectarte, Divoox Driver tiene que trabajar sin el ahorro de batería. Si no, tu teléfono lo cierra con la pantalla apagada, deja de enviar tu ubicación y no te llegan viajes. Haz estos pasos una sola vez y toca «Ya lo hice»:',
    despues: 'Después',
  },
  en: {
    titulo: 'Keep your phone from closing Divoox Driver',
    cuerpo:
      'Your phone saves battery by closing Driver when the screen is off. Then it stops sending your location and you don’t get requests. Do these steps once:',
    todaviaFalta:
      'Still missing: Driver is still under battery optimization. Tap “Driver battery” and choose “Unrestricted.”',
    pasos: {
      xiaomi: [
        'Tap “Driver battery” and under “Battery saver” choose “No restrictions.”',
        'Tap “Autostart” and turn it on for Divoox Driver.',
        'Tap “Driver battery,” open “Other permissions,” and turn on “Show on Lock screen” so you see the offer while your phone is locked.',
        'Open recent apps, press and hold Divoox Driver, and tap the lock.',
      ],
      samsung: [
        'Tap “Driver battery” and choose “Unrestricted.”',
        'Tap “Samsung battery” and under “Background usage limits” remove Driver from “Sleeping apps” and “Deep sleeping apps.”',
        'On the same screen, add Driver to “Never sleeping apps.”',
      ],
      tecno: [
        'Tap “Driver battery” and choose “Unrestricted” (or turn off “Power management”).',
        'Tap “Autostart” (Phone Master) and allow Divoox Driver.',
        'Open recent apps, swipe Divoox Driver down, and tap the lock.',
      ],
      infinix: [
        'Tap “Driver battery” and choose “Unrestricted” (or turn off “Power management”).',
        'Tap “Autostart” (Phone Master) and allow Divoox Driver.',
        'Open recent apps, swipe Divoox Driver down, and tap the lock.',
      ],
      huawei: [
        'Tap “Autostart” and turn off “Manage automatically” for Divoox Driver; keep “Auto-launch,” “Secondary launch,” and “Run in background” on.',
        'Tap “Driver battery” and choose “Don’t optimize” or “Unrestricted.”',
        'Open recent apps, swipe Divoox Driver down, and tap the lock.',
      ],
      motorola: [
        'Tap “Driver battery” and choose “Unrestricted.”',
        'On the same screen, under “Mobile data,” turn on “Background data.”',
      ],
      otra: [
        'Tap “Driver battery” and choose “Unrestricted” or “Don’t optimize.”',
        'If your phone has “Autostart,” turn it on for Divoox Driver.',
      ],
    },
    bateria: 'Driver battery',
    inicio: 'Autostart',
    listo: 'I did it',
    ahoraNo: 'Not now',
    cuerpoObligatorio:
      'To go online, Divoox Driver has to run without battery saving. Otherwise your phone closes it when the screen is off, it stops sending your location, and you don’t get requests. Do these steps once and tap “I did it”:',
    despues: 'Later',
  },
};

/** El nombre del botón de inicio automático en Samsung no es «inicio automático». */
export function textoBotonInicio(marca: MarcaTelefono, idioma: 'es' | 'en'): string | null {
  if (!inicioAutomatico(marca).length) return null;
  if (marca === 'samsung') return idioma === 'en' ? 'Samsung battery' : 'Ahorro de Samsung';
  return (idioma === 'en' ? TEXTOS_BATERIA.en : TEXTOS_BATERIA.es).inicio;
}

/** Las pantallas de inicio automático de una marca (lista vacía si no tiene). */
export function inicioAutomatico(marca: MarcaTelefono): { paquete: string; clase: string }[] {
  return new Map(Object.entries(INICIO_AUTOMATICO)).get(marca) ?? [];
}

/** Los pasos de la marca, en el idioma pedido. */
export function pasosBateria(idioma: 'es' | 'en', marca: MarcaTelefono): readonly string[] {
  const t = idioma === 'en' ? TEXTOS_BATERIA.en : TEXTOS_BATERIA.es;
  return new Map(Object.entries(t.pasos)).get(marca) ?? t.pasos.otra;
}
