/**
 * C-CAMILA-ANDROID-SIN-PERMISO (27 dic 2026) — todos los países, Driver fuera del iPhone. Las cuentas del chat de
 * ayuda, sin pantalla: a dónde va la conversación, si algo se vio de verdad y cuánto quita el teclado.
 */

/** Aire que queda arriba de lo que se lleva al comienzo. */
const AIRE = 4;
/**
 * Hasta dónde tiene que haberse visto la línea para decir que se vio (criterio del auditor, 27 dic 2026): qué hace el
 * proveedor y con qué. Del aviso, entero. Son palabras de `textosLineaIa`: si cambian allá, cambian aquí.
 */
export const CORTE_LINEA = { es: 'tus mensajes', en: 'your messages' } as const;
/** Lo mínimo que se le guarda a la conversación antes de dejar crecer la casilla. */
export const ALTO_MINIMO_LISTA = 56;

/**
 * Dónde parar la conversación: al final si lo que importa cabe con todo lo que lleva debajo; si no cabe, en su
 * comienzo. `y` es dónde empieza lo que importa, contado desde el principio de la conversación.
 */
export function dondeParar(m: { vista: number; contenido: number; y: number }): number {
  return Math.max(0, Math.min(m.contenido - m.vista, m.y - AIRE));
}

/** Un renglón de verdad, contado desde el principio de su texto. */
export type Renglon = { y: number; alto: number; texto: string };

/** Los renglones que hay que ver: hasta el que termina el corte; sin corte, o si no aparece, todos. */
export function renglonesHasta(renglones: Renglon[], corte?: string): Renglon[] {
  if (!corte) return renglones;
  const junto = (t: string) => t.replace(/\s+/g, '');
  const donde = junto(renglones.map((l) => l.texto).join('')).indexOf(junto(corte));
  if (donde < 0) return renglones;
  const fin = donde + junto(corte).length;
  let van = 0;
  const cuantos = renglones.findIndex((l) => (van += junto(l.texto).length) >= fin) + 1;
  return renglones.slice(0, cuantos);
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
export function topeDeLaCasilla(m: {
  altoLibre: number;
  justo: boolean;
  vacia: boolean;
  renglon: number;
}): number {
  if (m.altoLibre <= 0) return 120;
  // Vacía y sin sitio: un renglón. El texto de ayuda en tres renglones se comía el de la línea.
  if (m.justo && m.vacia) return m.renglon;
  return Math.round(Math.max(m.renglon, Math.min(120, m.altoLibre - ALTO_MINIMO_LISTA)));
}

/** Falta sitio: pantalla baja o teclado abierto. Solo entonces se achican las orillas y la casilla vacía. */
export function vaJusto(alto: number, tapa: number): boolean {
  return alto > 0 && alto - tapa < 380;
}

/** Lo que la conversación lleva a la vista. `pie`: el aviso si está pendiente y, si no, la línea. */
export type Ancla = 'pie' | 'linea' | 'extras' | 'mensaje';

/** Lo que mide un renglón del aviso y de la línea, sin la letra grande del teléfono. */
export const RENGLON = { aviso: 20, linea: 17 } as const;

/** Un texto que hay que ver, y lo que ya se vio de él. Se suma: no hace falta verlo todo a la vez. */
class Lectura {
  completa = false;
  private y: number | undefined;
  private alto = 0;
  private renglones: Renglon[] = [];
  private medidos = false;
  private vistos = new Set<number>();

  constructor(private readonly altoRenglon: number) {}

  /** Dónde va y cuánto mide el bloque. Sin renglones medidos (la web no los da) se exige el bloque entero, por partes. */
  lugar(y: number, alto: number) {
    this.y = y;
    if (this.medidos || alto === this.alto) return;
    this.alto = alto;
    const cuantos = alto > 0 ? Math.ceil(alto / this.altoRenglon) : 0;
    this.cambiar(
      Array.from({ length: cuantos }, (_, n) => ({
        y: (n * alto) / cuantos,
        alto: alto / cuantos,
        texto: '',
      })),
    );
  }
  medir(renglones: Renglon[]) {
    if (renglones.length === 0) return;
    this.medidos = true;
    this.cambiar(renglones);
  }
  quitar() {
    this.y = undefined;
  }
  private cambiar(nuevos: Renglon[]) {
    const iguales =
      nuevos.length === this.renglones.length &&
      nuevos.every((l, n) => l.texto === this.renglones.at(n)?.texto);
    // Otros renglones (giró el teléfono, cambió la letra): lo contado a medias ya no corresponde.
    if (!iguales) this.vistos.clear();
    this.renglones = nuevos;
  }

  private aLaVista(l: Renglon, desde: number, vista: number) {
    return (
      this.y !== undefined &&
      this.y + l.y >= desde - 1 &&
      this.y + l.y + l.alto <= desde + vista + 1
    );
  }
  mirar(desde: number, vista: number) {
    if (this.y === undefined || this.renglones.length === 0) return;
    this.renglones.forEach((l, n) => {
      if (this.aLaVista(l, desde, vista)) this.vistos.add(n);
    });
    if (this.vistos.size === this.renglones.length) this.completa = true;
  }
  /** ¿Se ve ahora mismo todo lo que cuenta? */
  seVeToda(desde: number, vista: number) {
    return this.renglones.length > 0 && this.renglones.every((l) => this.aLaVista(l, desde, vista));
  }
  get empezada() {
    return this.completa || this.vistos.size > 0;
  }
}

/** Cuánto tiene que quedarse quieta la conversación después de moverse sola para contar lo que se ve. */
const QUIETA_MS = 120;
/** Cuántas veces se vuelve a colocar sin medidas nuevas (unos tres segundos), para no insistir sin fin. */
const INTENTOS = 25;

/** Lleva la cuenta de qué se ve en la conversación y la coloca. No conoce la pantalla: se la mueven por `mover`. */
export class GuiaDelChat {
  private vista = 0;
  private contenido = 0;
  private desde = 0;
  private lugares = new Map<string, number>();
  private ancla: Ancla = 'pie';
  // La persona deslizó con el dedo: no se le mueve la vista hasta que llegue algo o vuelva a escribir.
  private suelto = false;
  // Algo que llegó pudo sacar la línea: la próxima tecla la trae, una sola vez.
  private porVolver = false;
  private conocidos: Set<string> | null = null;
  private ahora = { conLinea: false, conAviso: false, ultimo: undefined as string | undefined };

  private mover: (y: number, animado: boolean) => void = () => undefined;

  // Las medidas llegan de a una: hasta que se queda quieta, unas son de antes y otras de ahora, y no se cuenta nada.
  private quieta = false;
  private vuelta = 0;
  // Dónde tiene que quedar, hasta que el teléfono avise que quedó ahí. Android ejecuta la orden de deslizar antes de
  // acomodar lo que se acaba de pintar: la recorta al alto viejo y, si no se movió, ni avisa.
  private destino: number | null = null;
  private intentos = 0;

  private readonly aviso: Lectura;
  private readonly linea: Lectura;

  /** `letra`: cuánto la agranda el teléfono, con el tope de la app. */
  constructor(
    letra: number,
    private readonly luego: (hacer: () => void) => void = (hacer) => {
      setTimeout(hacer, QUIETA_MS);
    },
  ) {
    this.aviso = new Lectura(RENGLON.aviso * letra);
    this.linea = new Lectura(RENGLON.linea * letra);
  }

  conectar(mover: (y: number, animado: boolean) => void) {
    this.mover = mover;
  }

  /** Lo que la pantalla está mostrando en este momento. */
  mostrando(m: { conLinea: boolean; conAviso: boolean; ultimo: string | undefined }) {
    this.ahora = m;
    if (!m.conAviso) {
      this.lugares.delete('aviso');
      this.aviso.quitar();
    }
  }
  midioVista(alto: number) {
    this.vista = alto;
    this.acomodar();
  }
  midioContenido(alto: number) {
    this.contenido = alto;
    this.acomodar();
  }
  midioLugar(clave: string, y: number, alto = 0) {
    this.lugares.set(clave, y);
    if (clave === 'aviso') this.aviso.lugar(y, alto);
    if (clave === 'linea') this.linea.lugar(y, alto);
    this.acomodar();
  }
  /** Los renglones reales, con la letra y el idioma del teléfono. */
  midioRenglones(clave: 'aviso' | 'linea', renglones: Renglon[], corte?: string) {
    (clave === 'aviso' ? this.aviso : this.linea).medir(renglonesHasta(renglones, corte));
    this.esperarQuieta();
  }
  deslizo(desde: number) {
    this.desde = desde;
    if (this.destino !== null && Math.abs(desde - this.destino) <= 1) this.destino = null;
    if (this.quieta) this.mirar();
  }
  soltar() {
    this.suelto = true;
    this.porVolver = false;
    this.destino = null;
  }
  ir(ancla: Ancla) {
    this.ancla = ancla;
    this.suelto = false;
    this.colocar();
  }

  /**
   * La persona va a enviar (tocó la casilla, escribe o ya tiene su captura): la línea tiene que estar a la vista,
   * también si un mensaje que llegó la sacó. Si del aviso no se ha visto nada, primero el aviso. Si ya se ve
   * lo que cuenta, no se mueve nada.
   */
  vaAEnviar() {
    // Del aviso todavía no se vio nada: primero él, y la línea con la tecla siguiente.
    this.porVolver = this.ahora.conAviso && !this.aviso.empezada;
    if (this.porVolver) return this.ir('pie');
    if (!this.linea.seVeToda(this.desde, this.vista)) return this.ir('linea');
    this.ancla = 'linea';
    this.suelto = false;
    // Ya se ve: lo que faltara por colocar no la mueve.
    this.destino = null;
  }

  /**
   * Una tecla. La vista vuelve a la línea con la primera letra de un mensaje vacío, o con la primera después de que un
   * mensaje nuevo la sacara; con las demás no se mueve: quien relee arriba mientras escribe se queda ahí.
   */
  escribe(estabaVacia: boolean) {
    if (estabaVacia || this.porVolver) this.vaAEnviar();
  }

  /** Un mensaje nuevo se ve al llegar. Los que ya estaban al abrir no son nuevos: ahí manda la línea. */
  llegaron(m: { cargados: string[] | null; pendiente: boolean }) {
    if (m.cargados === null && !m.pendiente) return;
    const { ultimo } = this.ahora;
    const alAbrir = this.conocidos === null && !m.pendiente;
    const nuevo = !alAbrir && ultimo !== undefined && !this.conocidos?.has(ultimo);
    this.conocidos ??= new Set();
    for (const id of m.cargados ?? []) this.conocidos.add(id);
    if (!nuevo) return;
    this.ir('mensaje');
    this.porVolver = true;
  }

  /** La marca del próximo envío, según lo que se vio desde que abrió el chat. */
  marca<T>(marcaAviso: T, marcaLinea: T): T | null {
    return marcaDeLoVisto({
      conLinea: this.ahora.conLinea,
      conAviso: this.ahora.conAviso,
      avisoVisto: this.aviso.completa,
      lineaVista: this.linea.completa,
      marcaAviso,
      marcaLinea,
    });
  }

  private acomodar() {
    this.esperarQuieta();
    this.colocar();
  }
  private esperarQuieta() {
    this.quieta = false;
    const vuelta = ++this.vuelta;
    this.luego(() => {
      if (vuelta !== this.vuelta) return;
      this.quieta = true;
      this.mirar();
      // No llegó a su sitio: se coloca otra vez, hasta que llegue o la persona deslice.
      if (this.destino !== null && this.intentos++ < INTENTOS) this.mandar(this.destino);
    });
  }
  /**
   * Siempre de una vez, sin animación: con ella el teléfono avisa de cada posición por la que pasa y lo que solo
   * cruzó la pantalla contaría como visto.
   */
  private colocar() {
    if (this.suelto || this.vista <= 0) return;
    const linea = this.lugares.get('linea') ?? this.contenido;
    const y =
      this.ancla === 'linea'
        ? linea
        : this.ancla === 'pie'
          ? ((this.ahora.conAviso ? this.lugares.get('aviso') : undefined) ?? linea)
          : this.lugares.get(this.ancla === 'extras' ? 'extras' : `m:${this.ahora.ultimo}`);
    if (y === undefined) return;
    this.intentos = 0;
    this.mandar(dondeParar({ vista: this.vista, contenido: this.contenido, y }));
  }
  private mandar(y: number) {
    this.destino = Math.abs(y - this.desde) <= 1 ? null : y;
    this.esperarQuieta();
    this.mover(y, false);
  }
  private mirar() {
    if (this.ahora.conAviso) this.aviso.mirar(this.desde, this.vista);
    if (this.ahora.conLinea) this.linea.mirar(this.desde, this.vista);
  }
}
