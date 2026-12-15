import json, math
f = json.load(open('filas.json'))
exec(open('calcular.py').read().split("filas = []")[0])  # tarifa, comision, noche
m = lambda cts: f"${cts/100:,.2f}"
ORDEN = ["Carreras cortas","Vía El Zulia","Vía Mérida","Vía Panamericana","Vía Táchira"]
NOTA_VIA = {"Carreras cortas": "Dentro de El Vigía"}
def tabla(via):
    filas = [x for x in f if x['via']==via]
    tr = []
    for x in filas:
        marca = '<span class="pto" title="Precio de los conductores"></span>' if x['origen']=='conductores' else ''
        tr.append(f"<tr><td class='lug'>{marca}{x['lugar']}</td><td class='antes'>{m(x['antes_cliente'])}</td>"
                  f"<td class='cli'>{m(x['dia_cliente'])}</td><td class='con'>{m(x['dia'])}</td>"
                  f"<td class='cli n'>{m(x['noche_cliente'])}</td><td class='con n'>{m(x['noche'])}</td></tr>")
    return f"""<section class="via"><table><colgroup><col class="c1"><col class="c2"><col><col><col><col></colgroup>
<thead><tr class="t"><th colspan="6">{via}<span>{NOTA_VIA.get(via,'Saliendo desde El Vigía')}</span></th></tr>
<tr class="g"><th rowspan="2" class="lug">Lugar</th><th rowspan="2">Antes</th><th colspan="2">De día</th><th colspan="2" class="n">De noche</th></tr>
<tr class="s"><th>Paga el cliente</th><th>Recibe el conductor</th><th class="n">Paga el cliente</th><th class="n">Recibe el conductor</th></tr></thead>
<tbody>{''.join(tr)}</tbody></table></section>"""
kms = [(1,"Hasta 2 km"),(2.5,"2,5 km"),(3,"3 km"),(4,"4 km"),(5,"5 km"),(6,"6 km"),(8,"8 km"),(10,"10 km")]
regla = []
for k, et in kms:
    p = tarifa(k); n = noche(p)
    regla.append(f"<tr><td class='lug'>{et}</td><td class='cli'>{m(p+comision(p))}</td><td class='con'>{m(p)}</td><td class='cli n'>{m(n+comision(n))}</td><td class='con n'>{m(n)}</td></tr>")
cabecera = """<header><img src="logo.svg" alt="Divoox"><div class="tit"><h1>Nueva lista de precios</h1>
<p>Carros · El Vigía · Diciembre de 2026</p></div></header>"""
html = f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Divoox · Nueva lista de precios · Carros · El Vigía</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&family=Montserrat:wght@400;500;600&display=swap" rel="stylesheet">
<style>
@page {{ size: Letter portrait; margin: 14mm 14mm 16mm; }}
* {{ box-sizing: border-box; }}
body {{ font-family: Montserrat, sans-serif; color:#101010; font-size:9.6pt; margin:0; }}
header {{ display:flex; align-items:center; justify-content:space-between; border-bottom:2px solid #101010; padding-bottom:10px; margin-bottom:14px; }}
header img {{ height:34px; }}
.tit {{ text-align:right; }}
h1 {{ font-family:Poppins; font-weight:700; font-size:19pt; margin:0; letter-spacing:-.2px; }}
.tit p {{ margin:2px 0 0; color:#666B73; font-size:9.5pt; }}
.intro {{ border:1px solid #2a2a2a; border-radius:8px; padding:11px 14px; margin-bottom:14px; line-height:1.45; }}
.intro b {{ font-family:Poppins; font-weight:600; }}
.intro ul {{ margin:6px 0 0; padding-left:18px; }}
.intro li {{ margin:2px 0; }}
.cifra {{ display:flex; gap:10px; margin:0 0 14px; }}
.cifra div {{ flex:1; border:1px solid #2a2a2a; border-radius:8px; padding:9px 12px; }}
.cifra small {{ display:block; color:#666B73; font-size:8pt; }}
.cifra strong {{ font-family:Poppins; font-size:15pt; }}
.cifra .rojo {{ color:#F20D20; }}
section.via {{ margin-bottom:14px; break-inside:auto; }}
table {{ width:100%; border-collapse:collapse; table-layout:fixed; }}
col.c1 {{ width:27%; }} col.c2 {{ width:11%; }}
thead {{ display:table-header-group; }}
tr {{ break-inside:avoid; }}
th, td {{ border:1px solid #d5d7da; padding:3.6px 7px; text-align:right; }}
tr.t th {{ background:#101010; color:#fff; text-align:left; font-family:Poppins; font-weight:600; font-size:11pt; border-color:#101010; padding:6px 9px; }}
tr.t th span {{ float:right; font-family:Montserrat; font-weight:500; font-size:8.5pt; color:#cfd1d4; padding-top:2px; }}
tr.g th, tr.s th {{ background:#f3f4f5; font-family:Poppins; font-weight:600; font-size:8.2pt; text-align:center; }}
tr.s th {{ font-weight:500; font-size:7.6pt; color:#444; }}
th.n, td.n {{ background:#f7f7f8; }}
tr.g th.n, tr.s th.n {{ background:#e9eaec; }}
td.lug, th.lug {{ text-align:left; }}
td.lug {{ font-weight:500; }}
td.antes {{ color:#666B73; text-decoration:line-through; text-decoration-color:#b8bbc0; }}
td.cli {{ font-weight:600; font-family:Poppins; }}
td.con {{ color:#444; }}
.pto {{ display:inline-block; width:6px; height:6px; border-radius:50%; background:#F20D20; margin:0 6px 1px 0; vertical-align:middle; }}
.ley {{ color:#666B73; font-size:8.3pt; margin:-6px 0 12px; }}
.salto {{ break-before:page; }}
h2 {{ font-family:Poppins; font-size:14pt; margin:0 0 6px; }}
.caja {{ border:1px solid #2a2a2a; border-radius:8px; padding:11px 14px; margin-bottom:12px; line-height:1.45; }}
.caja p {{ margin:0 0 6px; }} .caja ul {{ margin:4px 0 0; padding-left:18px; }} .caja li {{ margin:3px 0; }}
footer {{ margin-top:14px; color:#666B73; font-size:8pt; border-top:1px solid #d5d7da; padding-top:6px; }}
</style></head><body>
{cabecera}
<div class="intro"><b>Cómo leer esta lista.</b> Los precios son en dólares, saliendo desde el casco urbano de El Vigía, de ida o de regreso.
<ul><li><b>Paga el cliente</b>: el total que ve en la app, con la tarifa de servicio de Divoox incluida. No hay nada más que sumar.</li>
<li><b>Recibe el conductor</b>: lo que queda para el conductor de ese viaje, completo.</li>
<li><b>De noche</b>: de 10 de la noche a 6 de la mañana, con un recargo único del 30 %.</li>
<li><b>Antes</b>: lo que pagaba el cliente con la lista anterior, de día o de noche.</li>
<li><span class="pto"></span>Precio escrito por los conductores de El Vigía en la consulta de diciembre. Los demás salen de la tarifa nueva de la ciudad.</li></ul></div>
<div class="cifra"><div><small>Viaje corto en la ciudad (hasta 2 km)</small><strong>$2.50</strong> <small>antes $4.03 · de noche $3.24</small></div>
<div><small>Del Traki El Vigía al Junior Mall</small><strong class="rojo">$2.50</strong> <small>antes $4.03 · el conductor recibe $2.17</small></div>
<div><small>Carreras cortas de la lista</small><strong>hasta −44 %</strong> <small>frente a la lista anterior</small></div></div>
{''.join(tabla(v) for v in ORDEN)}
<section class="salto">{cabecera}
<h2>Carreras cortas por kilómetro</h2>
<p class="ley" style="margin:0 0 10px">Para los viajes dentro de la ciudad que no están en la lista, el precio sale de la distancia por calles. Si el destino está en la lista, manda la lista.</p>
<table><colgroup><col class="c1"><col><col><col><col></colgroup><thead><tr class="g"><th rowspan="2" class="lug">Distancia del viaje</th><th colspan="2">De día</th><th colspan="2" class="n">De noche</th></tr>
<tr class="s"><th>Paga el cliente</th><th>Recibe el conductor</th><th class="n">Paga el cliente</th><th class="n">Recibe el conductor</th></tr></thead>
<tbody>{''.join(regla)}</tbody></table>
<div class="caja" style="margin-top:14px"><p><b>La regla en pocas palabras</b></p><ul>
<li>Ningún viaje en carro cuesta menos de <b>$2.50</b> para el cliente: el conductor recibe <b>$2.17</b>.</li>
<li>A partir de unos 2,5 km, cada kilómetro suma unos <b>66 centavos</b> al precio del cliente.</li>
<li>De noche, de 10 pm a 6 am, todo lleva el mismo recargo del <b>30 %</b>.</li>
<li>La app muestra el precio exacto antes de pedir el viaje. Ese es el precio final.</li></ul></div>
<div class="caja"><p><b>Qué cambió con lo que escribieron los conductores</b></p><ul>
<li>Se respetó el precio de día que escribió cada conductor. Lo recibe completo.</li>
<li><b>Centro</b> y <b>Av. 15</b> quedan con el precio de la carrera corta ($2.50), porque están a menos de un kilómetro y medio del casco.</li>
<li>La noche lleva un solo recargo para toda la ciudad. En la consulta, los números de noche iban de un 7 % a un 80 % más para viajes parecidos. Con el 30 %, seis de cada diez conductores reciben lo que pidieron o más.</li>
<li><b>Guayabones</b>, <b>Los Naranjos</b> y <b>Santa Cruz Zulia</b> suben un poco, como pidieron los conductores.</li></ul></div>
<footer>Divoox · Windoce LLC · Lista para El Vigía, estado Mérida. Los precios pueden cambiar con aviso previo en la app.</footer>
</section></body></html>"""
open('lista.html','w').write(html)
