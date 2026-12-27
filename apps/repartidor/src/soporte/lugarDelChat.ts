/**
 * C-CAMILA-ANDROID-SIN-PERMISO (27 dic 2026) — todos los países, Driver fuera del iPhone. Las cuentas del chat de
 * ayuda, sin pantalla: a dónde va la conversación, si algo se vio de verdad y cuánto quita el teclado.
 */

/** Aire que queda arriba de lo que se lleva al comienzo. */
const AIRE = 4;
/**
 * Cuántos renglones del comienzo tienen que haber estado enteros a la vista para decir que el aviso o la línea se
 * vieron. Es lo único que hay que cambiar si el auditor pide más de uno.
 */
export const RENGLONES_PARA_VISTO = 1;
/** Lo mínimo que se le guarda a la conversación antes de dejar crecer la casilla. */
export const ALTO_MINIMO_LISTA = 56;

/**
 * Dónde parar la conversación: al final si lo que importa cabe con todo lo que lleva debajo; si no cabe, en su
 * comienzo. `y` es dónde empieza lo que importa, contado desde el principio de la conversación.
 */
export function dondeParar(m: { vista: number; contenido: number; y: number }): number {
  return Math.max(0, Math.min(m.contenido - m.vista, m.y - AIRE));
}

/** ¿Se ve entero el comienzo (`renglon` de alto) de algo que empieza en `y`? */
export function seVeElComienzo(m: {
  vista: number;
  desde: number;
  y: number | undefined;
  renglon: number;
}): boolean {
  return m.y !== undefined && m.y >= m.desde - 1 && m.y + m.renglon <= m.desde + m.vista + 1;
}

/**
 * La marca que viaja con el mensaje dice lo que la persona tuvo a la vista en esta apertura, no lo que la
 * pantalla intentó mostrar. La del aviso exige las dos cosas: el aviso solo no dice qué recibe el proveedor, eso
 * está en la línea.
 */
export function marcaDeLoVisto<T>(m: {
  conLinea: boolean;
  conAviso: boolean;
  avisoVisto: boolean;
  lineaVista: boolean;
  marcaAviso: T;
  marcaLinea: T;
}): T | null {
  if (!m.conLinea) return null;
  if (!m.lineaVista) return null;
  return m.conAviso && m.avisoVisto ? m.marcaAviso : m.marcaLinea;
}

/** Lo que el teclado le quita al chat: su alto menos la barra de pestañas, que ya queda debajo de él. */
export function loQueTapaElTeclado(teclado: number, debajo: number): number {
  return teclado > 0 ? Math.max(0, teclado - debajo) : 0;
}

/** Hasta dónde crece la casilla: 120 como siempre, y menos si no dejaría sitio a la conversación. */
export function topeDeLaCasilla(altoUtil: number): number {
  if (altoUtil <= 0) return 120;
  return Math.round(Math.max(64, Math.min(120, altoUtil - ALTO_MINIMO_LISTA)));
}

/** Lo que la conversación lleva a la vista. `pie`: el aviso si está pendiente y, si no, la línea. */
export type Ancla = 'pie' | 'linea' | 'extras' | 'mensaje';

/** Lo que mide un renglón del aviso y de la línea, sin la letra grande del teléfono. */
export const RENGLON = { aviso: 20, linea: 17 } as const;

/** Lleva la cuenta de qué se ve en la conversación y la coloca. No conoce la pantalla: se la mueven por `mover`. */
export class GuiaDelChat {
  private vista = 0;
  private contenido = 0;
  private desde = 0;
  private lugares = new Map<string, number>();
  private ancla: Ancla = 'pie';
  // La persona deslizó con el dedo: no se le mueve la vista hasta que llegue algo o vuelva a escribir.
  private suelto = false;
  private visto = { aviso: false, linea: false };
  private conocidos: Set<string> | null = null;
  private ahora = { conLinea: false, conAviso: false, ultimo: undefined as string | undefined };

  private mover: (y: number, animado: boolean) => void = () => undefined;

  /** `letra`: cuánto la agranda el teléfono, con el tope de la app. */
  constructor(private readonly letra: number) {}

  conectar(mover: (y: number, animado: boolean) => void) {
    this.mover = mover;
  }

  /** Lo que la pantalla está mostrando en este momento. */
  mostrando(m: { conLinea: boolean; conAviso: boolean; ultimo: string | undefined }) {
    this.ahora = m;
    if (!m.conAviso) this.lugares.delete('aviso');
  }
  midioVista(alto: number) {
    this.vista = alto;
    this.acomodar();
  }
  midioContenido(alto: number) {
    this.contenido = alto;
    this.acomodar();
  }
  midioLugar(clave: string, y: number) {
    this.lugares.set(clave, y);
    this.acomodar();
  }
  deslizo(desde: number) {
    this.desde = desde;
    this.mirar();
  }
  soltar() {
    this.suelto = true;
  }
  ir(ancla: Ancla, animado = false) {
    this.ancla = ancla;
    this.suelto = false;
    this.colocar(animado);
  }

  /**
   * La persona va a enviar (tocó la casilla, escribe o ya tiene su captura): la línea tiene que estar a la vista,
   * también si un mensaje que llegó la sacó. Si el aviso todavía no se vio, primero el aviso. Si ya se ve, no se
   * mueve nada.
   */
  vaAEnviar() {
    if (this.ahora.conAviso && !this.visto.aviso) return this.ir('pie');
    if (!this.seVe('linea', RENGLON.linea)) return this.ir('linea');
    this.ancla = 'linea';
    this.suelto = false;
  }

  /** Un mensaje nuevo se ve al llegar. Los que ya estaban al abrir no son nuevos: ahí manda la línea. */
  llegaron(m: { cargados: string[] | null; pendiente: boolean }) {
    if (m.cargados === null && !m.pendiente) return;
    const { ultimo } = this.ahora;
    const alAbrir = this.conocidos === null && !m.pendiente;
    const nuevo = !alAbrir && ultimo !== undefined && !this.conocidos?.has(ultimo);
    this.conocidos ??= new Set();
    for (const id of m.cargados ?? []) this.conocidos.add(id);
    if (nuevo) this.ir('mensaje', true);
  }

  /** La marca del próximo envío, según lo que se vio desde que abrió el chat. */
  marca<T>(marcaAviso: T, marcaLinea: T): T | null {
    return marcaDeLoVisto({
      conLinea: this.ahora.conLinea,
      conAviso: this.ahora.conAviso,
      avisoVisto: this.visto.aviso,
      lineaVista: this.visto.linea,
      marcaAviso,
      marcaLinea,
    });
  }

  private acomodar() {
    this.colocar();
    this.mirar();
  }
  private colocar(animado = false) {
    if (this.suelto || this.vista <= 0) return;
    const linea = this.lugares.get('linea') ?? this.contenido;
    const y =
      this.ancla === 'linea'
        ? linea
        : this.ancla === 'pie'
          ? ((this.ahora.conAviso ? this.lugares.get('aviso') : undefined) ?? linea)
          : this.lugares.get(this.ancla === 'extras' ? 'extras' : `m:${this.ahora.ultimo}`);
    if (y === undefined) return;
    this.mover(dondeParar({ vista: this.vista, contenido: this.contenido, y }), animado);
  }
  private seVe(clave: 'aviso' | 'linea', renglon: number) {
    return seVeElComienzo({
      vista: this.vista,
      desde: this.desde,
      y: this.lugares.get(clave),
      renglon: renglon * this.letra * RENGLONES_PARA_VISTO,
    });
  }
  private mirar() {
    if (this.ahora.conAviso && this.seVe('aviso', RENGLON.aviso)) this.visto.aviso = true;
    if (this.ahora.conLinea && this.seVe('linea', RENGLON.linea)) this.visto.linea = true;
  }
}
