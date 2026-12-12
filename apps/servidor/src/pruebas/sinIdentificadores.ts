// C-PRUEBAS-SIN-AZAR (12 dic 2026): varias pruebas comprueban que un dato reservado (un PIN, un código,
// un teléfono) NO viaja en una respuesta buscando sus cifras en todo el texto. Las respuestas llevan
// identificadores al azar (UUID) y, de vez en cuando, uno trae justo esas cifras: el 12 dic un
// identificador terminó en «…018642» y la prueba del PIN 8642 salió en rojo sin que nada estuviera mal.
// Aquí el texto sale sin los identificadores al azar, que nunca son el dato que se busca.
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** El valor como texto JSON, con cada identificador al azar cambiado por «id». */
export const sinIdentificadores = (valor: unknown): string =>
  JSON.stringify(valor).replace(UUID, 'id');
