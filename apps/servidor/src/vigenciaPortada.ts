// C-PORTADA-LANZAMIENTOS: la portada puede haberse compilado días antes.
// Cada tarjeta lleva su fecha local. No cortar en el primer </li> (hay servicios anidados).
export function vigenciaPortada(html: string, ahora = new Date()) {
  const inicio = html.indexOf('<section id="launches"');
  if (inicio < 0) return html;
  const contenido = html.indexOf('>', inicio) + 1;
  const lista = '<ul class="lz-lista">';
  const desde = html.indexOf(lista, contenido);
  const hasta = html.indexOf('</ul><div class="lz-gerente">', desde);
  if (desde < 0 || hasta < 0) return html;
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(ahora);
  const tarjetas = html.slice(desde + lista.length, hasta).split(/(?=<li class="lz-ciudad")/);
  const vigentes = tarjetas.filter((t) => {
    const fecha = /data-lz-fecha="(\d{4}-\d{2}-\d{2})"/.exec(t)?.[1];
    return fecha && fecha >= hoy;
  });
  if (!vigentes.length)
    return (
      html.slice(0, contenido) +
      html.slice(hasta + '</ul>'.length).replace('<h3>', '<h3 id="lanzamientos-titulo">')
    );
  return html.slice(0, desde + lista.length) + vigentes.join('') + html.slice(hasta);
}
