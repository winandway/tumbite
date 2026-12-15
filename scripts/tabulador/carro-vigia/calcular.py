import json, math
exec(open('datos.py').read())
BASE, KM, MIN, MINIMO, NOCHE, COM = 0.80, 0.45, 0.05, 2.17, 0.30, 0.15
VEL = 24  # km/h, la velocidad de la tarifa de la ciudad
c = lambda x: int(math.floor(x*100 + 0.5))           # a centavos
def tarifa(km, minutos=None):
    if minutos is None: minutos = km / VEL * 60
    return max(c(MINIMO), c(BASE + KM*km + MIN*minutos))
def comision(p): return int(math.floor(p*COM + 0.5))
def noche(p): return p + int(math.floor(p*NOCHE))
def bonito(p):  # centavos -> redondeo amable para los que no se escribieron
    if p < 1000: return max(c(MINIMO), int(round(p/10.0))*10)
    return int(round(p/50.0))*50
POR_REGLA = {"Centro", "Av. 15"}
filas = []
for via, lugares in VIAS.items():
    for (nm, km, hoy, dia, nch) in lugares:
        hoy_c = c(hoy)
        if dia is not None and nm not in POR_REGLA:
            d = c(dia); origen = "conductores"
        else:
            kmc = (hoy-1.5)/0.6 if hoy > 3.5 else min(km or 3.33, 3.33)
            if nm in POR_REGLA: kmc = km
            d = tarifa(kmc)
            if nm not in POR_REGLA: d = min(bonito(d), hoy_c)
            origen = "regla" if nm in POR_REGLA else "tarifa"
        n = noche(d)
        filas.append(dict(via=via, lugar=nm, km=km, hoy=hoy_c, antes_cliente=hoy_c+comision(hoy_c),
            dia=d, dia_cliente=d+comision(d), noche=n, noche_cliente=n+comision(n),
            escrito_dia=c(dia) if dia else None, escrito_noche=c(nch) if nch else None, origen=origen))
json.dump(filas, open('filas.json','w'), ensure_ascii=False, indent=1)
# Traki -> Junior Mall: 2,19 km y 336 s por calles (cotización real de producción, 13 dic)
tj = tarifa(2.19, 336/60)
print("TJ conductor", tj, "cliente", tj+comision(tj), "noche", noche(tj), noche(tj)+comision(noche(tj)))
print("TJ hoy: 350 ->", 350+comision(350), "comision", comision(350), "nueva", comision(tj))
for f in filas:
    flag=''
    if f['escrito_noche'] and f['escrito_noche']>f['noche']: flag='NOCHE-PIDIO-MAS %.2f'%(f['escrito_noche']/100)
    if f['dia']>f['hoy']: flag+=' SUBE'
    print(f"{f['via'][:10]:10} {f['lugar'][:22]:22} hoy {f['hoy']/100:6.2f} antesCli {f['antes_cliente']/100:6.2f} | dia {f['dia']/100:6.2f}->{f['dia_cliente']/100:6.2f} | noche {f['noche']/100:6.2f}->{f['noche_cliente']/100:6.2f} {f['origen']} {flag}")
# regla por km
for k in [0.5,1,1.5,2,2.5,3,4,5,6,8,10]:
    p=tarifa(k); n=noche(p); print(k, p, p+comision(p), n, n+comision(n))
