/**
 * C-CAMILA-FLEX (22 dic 2026, Gerencia por orden de Richard: «que haya una IA o Camila responda el
 * correo de él… cada vez que ellos hagan preguntas») — todos los países.
 *
 * Las empresas de Divoox Flex (importadoras, tiendas, empresas de envíos) le escriben a soporte por
 * correo. Camila:
 * 1. reconoce a la empresa leyendo las tablas de Flex (`empresaFlexDe`): la cuenta de quien escribe, los
 *    correos de los miembros y el correo de la empresa. Ningún correo de cliente va en el código ni en
 *    una lista puesta a mano;
 * 2. sabe cómo funciona Flex (este bloque va a sus instrucciones cuando la conversación es de Flex);
 * 3. contesta en el idioma del correo, también en chino (C-CAMILA-CHINO);
 * 4. lo que no puede resolver se vuelve un caso marcado «<Empresa> / Flex» para el equipo.
 * Nunca da precios ni habla de cobros: eso lo conversa el equipo con cada empresa.
 */
import type { Persona } from './memoria';

/**
 * Palabras que solo usa una empresa de Flex, en español, inglés y chino. Nada que diga también un
 * cliente o un conductor («etiqueta», «bloque», «paquete»): esas solo cuentan con la empresa conocida.
 */
const TEMA_FLEX =
  /(\bflex\b|manifiesto|\bmanifest\b|embarques?\b|importador|importaci[oó]n|\bimporter\b|\bwaybill\b|pre-?alerta|centro de (distribuci[oó]n|acopio)|清单|标签|包裹|发货|运单|进口|集装箱)/i;

export const esTemaFlex = (texto: string) => TEMA_FLEX.test(texto);

/**
 * La columna de `empresas` con el correo de la empresa (el de avisos y soporte, que puede no ser el de
 * ninguna cuenta: Somos China escribe desde el suyo). La pone el alta de la empresa (C-FLEX-ALTA-POR-
 * EQUIPO). Se mira que exista antes de usarla: así esta pieza no depende del orden en que lleguen las
 * ramas a producción.
 */
export const COLUMNA_CORREO_EMPRESA = 'correo';

let columnaLista: boolean | null = null;
async function hayCorreoDeEmpresa(db: D1Database): Promise<boolean> {
  if (columnaLista !== null) return columnaLista;
  const { results } = await db.prepare('PRAGMA table_info(empresas)').all<{ name: string }>();
  // Solo se guarda el «sí»: si la columna llega con una publicación nueva, se vuelve a mirar.
  const hay = results.some((c) => c.name === COLUMNA_CORREO_EMPRESA);
  if (hay) columnaLista = true;
  return hay;
}

/** Para las pruebas: olvida lo que se miró de la tabla. */
export const olvidarColumnaEmpresa = () => {
  columnaLista = null;
};

/**
 * El nombre de la empresa Flex de quien escribe, o null. Sale SIEMPRE de las tablas de Flex, nunca de
 * una lista puesta a mano (Gerencia, 22 dic 2026: «así vale para Somos China y para todas las que
 * vengan»):
 * 1. la cuenta de quien escribe, si es miembro activo de una empresa (y es su cuenta confirmada);
 * 2. el correo desde el que escribe, si es el de la cuenta de un miembro activo;
 * 3. el correo desde el que escribe, si es el correo de la empresa.
 * Solo lee (tres lecturas como mucho, por índice). Un fallo de la base no frena la respuesta, pero
 * queda en el registro (nunca en silencio).
 */
export async function empresaFlexDe(
  db: D1Database,
  persona: Pick<Persona, 'usuario_id' | 'correo'>,
  sinCuenta = false,
): Promise<string | null> {
  const ACTIVA = `m.estado = 'activo' AND e.estado != 'cerrada'`;
  try {
    if (persona.usuario_id && !sinCuenta) {
      const f = await db
        .prepare(
          `SELECT e.nombre FROM empresa_miembros m JOIN empresas e ON e.id = m.empresa_id
            WHERE m.usuario_id = ? AND ${ACTIVA}
            ORDER BY (m.rol = 'dueno') DESC, m.desde LIMIT 1`,
        )
        .bind(persona.usuario_id)
        .first<{ nombre: string }>();
      if (f?.nombre) return f.nombre.slice(0, 80);
    }
    const correo = (persona.correo ?? '').trim().toLowerCase();
    if (!correo) return null;
    const miembro = await db
      .prepare(
        `SELECT e.nombre FROM usuarios u
           JOIN empresa_miembros m ON m.usuario_id = u.id
           JOIN empresas e ON e.id = m.empresa_id
          WHERE u.correo = ? AND ${ACTIVA}
          ORDER BY (m.rol = 'dueno') DESC, m.desde LIMIT 1`,
      )
      .bind(correo)
      .first<{ nombre: string }>();
    if (miembro?.nombre) return miembro.nombre.slice(0, 80);
    if (!(await hayCorreoDeEmpresa(db))) return null;
    const empresa = await db
      .prepare(
        `SELECT nombre FROM empresas WHERE ${COLUMNA_CORREO_EMPRESA} = ? COLLATE NOCASE
            AND estado != 'cerrada' ORDER BY creado_en LIMIT 1`,
      )
      .bind(correo)
      .first<{ nombre: string }>();
    return empresa?.nombre ? empresa.nombre.slice(0, 80) : null;
  } catch (e) {
    console.error('camila: no se pudo leer la empresa Flex', e);
    return null;
  }
}

/** La marca del caso para el equipo: «Somos China / Flex» o, sin empresa conocida, «Flex». */
export const marcaFlex = (empresa: string | null) => (empresa ? `${empresa} / Flex` : 'Flex');

/** Lo que Camila sabe de Divoox Flex. Va a sus instrucciones solo en una conversación de Flex. */
export const CONOCIMIENTO_FLEX = `
Divoox Flex (logística para empresas). Hablas con una empresa que manda paquetes con Divoox (por ejemplo, una importadora que trae mercancía de China a Venezuela). Lo que sabes:
- El panel de empresas está en https://divoox.com/panel/business. Se entra con la cuenta de Divoox de siempre; si alguien olvida la clave, la recupera por WhatsApp en la pantalla de entrar. El dueño de la empresa acepta la empresa una sola vez desde la invitación.
- El software es de la empresa sin costo. Nunca des precios, tarifas, comisiones ni montos de Flex, ni hables de cobros: si preguntan, di que eso lo conversa el equipo de Divoox con su empresa y usa abrir_caso.
- Los pasos, en orden: 1) entrar y aceptar la empresa; 2) completar el perfil; 3) crear los centros (el de origen, por ejemplo en Shenzhen o Yiwu, y el de destino, por ejemplo Valencia); 4) crear envíos uno a uno («New shipment») o importar una lista de Excel o CSV; 5) subir la foto del producto; 6) imprimir las etiquetas térmicas de 4×6 pulgadas con su código; 7) armar el manifiesto, la lista de carga del embarque, antes de que salga; 8) seguir las etapas del envío; 9) recibir los paquetes en el centro escaneando cada etiqueta y cerrar la recepción; 10) pedir la ubicación a quienes reciben: les llega un enlace para marcar su punto exacto en el mapa; 11) armar las rutas y abrir los bloques para que los conductores de Divoox los tomen; 12) seguir cada entrega: quien recibe la ve en https://divoox.com/track.
- Cómo se imprimen las etiquetas: en el panel de empresas, entra a «Paquetes» («Packages»), marca los paquetes (o «Seleccionar todos los paquetes de esta página») y toca «Imprimir etiquetas» («Print labels»). Se abre la hoja de etiquetas de 4×6 pulgadas, una por paquete, con su código y su QR: imprímela en la impresora térmica o toca «Descargar PDF» («Download PDF»). Para un solo paquete, abre «Acciones del paquete» y toca «Ver etiqueta» («View label»). Cada etiqueta va pegada en su paquete: el conductor la escanea al cargarlo y al entregarlo.
- En el panel, los botones se ven en inglés o en español según el idioma elegido. Si la persona escribe en chino, nombra los botones tal como salen en inglés, entre comillas, y explica en chino.
- Manuales de arranque con capturas: español https://divoox.com/docs/presentaciones/divoox-flex-manual-de-arranque-es.pdf · inglés https://divoox.com/docs/presentaciones/divoox-flex-getting-started-en.pdf · chino https://divoox.com/docs/presentaciones/divoox-flex-manual-zh.pdf. Da el del idioma de la persona cuando ayude.
- Si algo no funciona en el panel o no sabes la respuesta exacta, no inventes pasos: usa reportar_fallo o abrir_caso, y di que el equipo lo revisa y le contesta en este mismo correo.`;
