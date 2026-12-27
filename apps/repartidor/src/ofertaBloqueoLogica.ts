/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi): reglas puras de la oferta encima del bloqueo.
 * Sin react-native, para probarlas.
 */

/** La hoja que pide el permiso sale como mucho una vez cada siete días si dice «Ahora no». */
export const DIAS_ENTRE_PEDIDOS_PANTALLA = 7;
export const LLAVE_PEDIDO_PANTALLA = 'divoox-pedido-pantalla-completa';

export function debePedirPantallaCompleta(o: {
  plataforma: string;
  conModulo: boolean;
  puede: boolean;
  conectado: boolean;
  ahoraNoEn: string | null;
  ahora: number;
}): boolean {
  if (o.plataforma !== 'android' || !o.conModulo || o.puede || !o.conectado) return false;
  const antes = Number(o.ahoraNoEn);
  if (o.ahoraNoEn && Number.isFinite(antes))
    return o.ahora - antes >= DIAS_ENTRE_PEDIDOS_PANTALLA * 24 * 3600 * 1000;
  return true;
}

/**
 * Al cerrarse la oferta con Driver encima del bloqueo: si quedó con un viaje (aceptó), se pide
 * desbloquear para seguir; si no (rechazó, venció, la tomó otro), vuelve el bloqueo. Si la oferta que lo
 * abrió todavía no se vio, se espera: Driver arranca sin ella y la trae unos segundos después.
 */
export function pasoAlCerrarOferta(o: {
  sobreBloqueo: boolean;
  hayOferta: boolean;
  conViaje: boolean;
  /** ¿Ya salió en pantalla la oferta que lo abrió? */
  vista: boolean;
}): 'nada' | 'desbloquear' | 'soltar' | 'esperar' {
  if (!o.sobreBloqueo || o.hayOferta) return 'nada';
  if (o.conViaje) return 'desbloquear';
  return o.vista ? 'soltar' : 'esperar';
}

/**
 * Lo más que Driver se queda encima del bloqueo sin que cargue la oferta que lo abrió. En el emulador
 * tardó unos 3 s; con la red lenta de Venezuela, varias veces más. Menos que lo que dura la oferta (35 s).
 */
export const TOPE_SIN_OFERTA_MS = 20_000;

/**
 * ¿Esta carga dice de verdad qué ofertas hay AHORA? Solo si empezó con la app a la vista, si la app no se
 * fue y volvió mientras tanto (sería la respuesta de antes) y si las ofertas se pudieron leer.
 */
export function cargaDiceQueOfertasHay(o: {
  aLaVista: boolean;
  mismaVuelta: boolean;
  ofertasLeidas: boolean;
}) {
  return o.aLaVista && o.mismaVuelta && o.ofertasLeidas;
}

type RelojGuardia = {
  programar(fn: () => void, ms: number): unknown;
  cancelar(id: unknown): void;
};

/** Lleva la cuenta de si la oferta ya se vio y suelta el bloqueo a su hora (27 dic 2026). */
export function crearGuardiaBloqueo(
  m: { sobreBloqueo(): boolean; soltar(): void; pedirDesbloqueo(): void },
  reloj: RelojGuardia = {
    programar: (fn, ms) => setTimeout(fn, ms),
    cancelar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  },
) {
  let vista = false;
  let tope: { id: unknown } | null = null;
  let ultimo = { hayOferta: false, conViaje: false };
  const sinTope = () => {
    if (tope) reloj.cancelar(tope.id);
    tope = null;
  };
  function revisar(o: { hayOferta: boolean; conViaje: boolean }) {
    ultimo = o;
    const paso = pasoAlCerrarOferta({ ...o, sobreBloqueo: m.sobreBloqueo(), vista });
    if (paso === 'esperar') {
      tope ??= {
        id: reloj.programar(() => {
          tope = null;
          vista = true;
          revisar(ultimo);
        }, TOPE_SIN_OFERTA_MS),
      };
      return;
    }
    sinTope();
    vista = o.hayOferta;
    if (paso === 'desbloquear') m.pedirDesbloqueo();
    else if (paso === 'soltar') m.soltar();
  }
  return {
    revisar,
    /** El servidor respondió bien que no hay ninguna: no se espera al tope. */
    sinOferta() {
      if (!tope) return;
      vista = true;
      revisar(ultimo);
    },
    /** Volvió al frente: si lo abrió un aviso y no hay oferta, empieza a contar el tope. */
    alVolver() {
      if (!ultimo.hayOferta && !ultimo.conViaje) revisar(ultimo);
    },
    /** Se va la pantalla: nunca deja a Driver encima del bloqueo esperando. */
    fin() {
      if (!tope) return;
      sinTope();
      m.soltar();
    },
  };
}

/**
 * Avisos que sobran con la app a la vista: los del viaje («Esta carrera ya no es tuya, no vayas»): la
 * pantalla del viaje ya dice lo que pasa. Se quedaba pegado en la pantalla bloqueada (visto el 21 dic
 * 2026 en Novi). El de una oferta NO se quita aquí: sigue sonando hasta que suena la alarma propia o el
 * servidor dice que ya no hay ninguna (27 dic 2026, la oferta salía muda).
 */
export function avisoSobraConAppAbierta(datos: Record<string, unknown> | null | undefined) {
  return datos?.tipo === 'viaje';
}

export const TEXTOS_PANTALLA_COMPLETA = {
  es: {
    titulo: 'Ve las ofertas con el celular bloqueado',
    cuerpo:
      'Activa «Notificaciones a pantalla completa» para Divoox Driver. Así, cuando llegue una oferta, se abre sola encima del bloqueo, como una llamada, y la puedes aceptar a tiempo.',
    activar: 'Activar',
    ahoraNo: 'Ahora no',
  },
  en: {
    titulo: 'See offers while your phone is locked',
    cuerpo:
      'Turn on “Full-screen notifications” for Divoox Driver. When an offer arrives, it opens on top of the lock screen, like a call, so you can accept it in time.',
    activar: 'Turn on',
    ahoraNo: 'Not now',
  },
} as const;
