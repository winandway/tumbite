/**
 * C-CAMILA-FLEX (22 dic 2026, Gerencia por orden de Richard: «que haya una IA o Camila responda el
 * correo de él… cada vez que ellos hagan preguntas») — todos los países.
 *
 * Las empresas de Divoox Flex (importadoras, tiendas, empresas de envíos) le escriben a soporte por
 * correo. Camila:
 * 1. reconoce a la empresa: por la cuenta de quien escribe (miembro de una empresa) o, si escribe desde
 *    el correo de la empresa sin cuenta, por la lista `camila_correos_empresa` de `config` (un JSON
 *    `{ "correo": "Nombre de la empresa" }` que pone el equipo; ningún correo de cliente va en el código);
 * 2. sabe cómo funciona Flex (este bloque va a sus instrucciones cuando la conversación es de Flex);
 * 3. contesta en el idioma del correo, también en chino (C-CAMILA-CHINO);
 * 4. lo que no puede resolver se vuelve un caso marcado «<Empresa> / Flex» para el equipo.
 * Nunca da precios ni habla de cobros: eso lo conversa el equipo con cada empresa.
 */
import type { Persona } from './memoria';

/** Palabras de una conversación de Flex, en español, inglés y chino. */
const TEMA_FLEX =
  /(\bflex\b|manifiesto|\bmanifest\b|etiquetas?\b|\blabels?\b|embarques?\b|\bshipments?\b|importador|importaci[oó]n|\bimport(er|ing)?\b|contenedor|\bcontainer\b|centro de (distribuci[oó]n|acopio)|\bhub\b|\bbloques?\b|\bblocks?\b|\bwaybill\b|gu[ií]as? de env[ií]o|pre-?alerta|清单|标签|包裹|发货|物流|追踪|跟踪|仓库|进口|运单|集装箱|货)/i;

export const esTemaFlex = (texto: string) => TEMA_FLEX.test(texto);

export const CLAVE_CORREOS_EMPRESA = 'camila_correos_empresa';

/**
 * El nombre de la empresa Flex de quien escribe, o null. Dos lecturas como mucho; no escribe nada.
 * Un fallo de la base no frena la respuesta, pero queda en el registro (nunca en silencio).
 */
export async function empresaFlexDe(
  db: D1Database,
  persona: Pick<Persona, 'usuario_id' | 'correo'>,
  sinCuenta = false,
): Promise<string | null> {
  try {
    if (persona.usuario_id && !sinCuenta) {
      const f = await db
        .prepare(
          `SELECT e.nombre FROM empresa_miembros m JOIN empresas e ON e.id = m.empresa_id
            WHERE m.usuario_id = ? AND m.estado = 'activo' AND e.estado != 'cerrada'
            ORDER BY (m.rol = 'dueno') DESC, m.desde LIMIT 1`,
        )
        .bind(persona.usuario_id)
        .first<{ nombre: string }>();
      if (f?.nombre) return f.nombre.slice(0, 80);
    }
    const correo = (persona.correo ?? '').trim().toLowerCase();
    if (!correo) return null;
    const c = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_CORREOS_EMPRESA)
      .first<{ valor: string }>();
    if (!c?.valor) return null;
    const lista = JSON.parse(c.valor) as Record<string, unknown>;
    for (const [k, v] of Object.entries(lista))
      if (k.trim().toLowerCase() === correo && typeof v === 'string' && v.trim())
        return v.trim().slice(0, 80);
    return null;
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
- El panel de empresas está en https://flex.divoox.com/panel/business. Se entra con la cuenta de Divoox de siempre; si alguien olvida la clave, la recupera por WhatsApp en la pantalla de entrar. El dueño de la empresa acepta la empresa una sola vez desde la invitación.
- El software es de la empresa sin costo. Nunca des precios, tarifas, comisiones ni montos de Flex, ni hables de cobros: si preguntan, di que eso lo conversa el equipo de Divoox con su empresa y usa abrir_caso.
- Los pasos, en orden: 1) entrar y aceptar la empresa; 2) completar el perfil; 3) crear los centros (el de origen, por ejemplo en Shenzhen o Yiwu, y el de destino, por ejemplo Valencia); 4) crear envíos uno a uno («New shipment») o importar una lista de Excel o CSV; 5) subir la foto del producto; 6) imprimir las etiquetas térmicas de 4×6 pulgadas con su código; 7) armar el manifiesto, la lista de carga del embarque, antes de que salga; 8) seguir las etapas del envío; 9) recibir los paquetes en el centro escaneando cada etiqueta y cerrar la recepción; 10) pedir la ubicación a quienes reciben: les llega un enlace para marcar su punto exacto en el mapa; 11) armar las rutas y abrir los bloques para que los conductores de Divoox los tomen; 12) seguir cada entrega: quien recibe la ve en https://divoox.com/track.
- En el panel, los botones se ven en inglés o en español según el idioma elegido. Si la persona escribe en chino, nombra los botones tal como salen en inglés, entre comillas, y explica en chino.
- Manuales de arranque con capturas: español https://divoox.com/docs/presentaciones/divoox-flex-manual-de-arranque-es.pdf · inglés https://divoox.com/docs/presentaciones/divoox-flex-getting-started-en.pdf · chino https://divoox.com/docs/presentaciones/divoox-flex-manual-zh.pdf. Da el del idioma de la persona cuando ayude.
- Si algo no funciona en el panel o no sabes la respuesta exacta, no inventes pasos: usa reportar_fallo o abrir_caso, y di que el equipo lo revisa y le contesta en este mismo correo.`;
