import struct, sys, zlib
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
sig, flavor, length, numTables = struct.unpack('>4sIIH', d[:14])
assert sig == b'wOFF'
tablas = []
for i in range(numTables):
    tag, off, clen, olen, csum = struct.unpack('>4sIIII', d[44 + i * 20: 64 + i * 20])
    datos = d[off:off + clen]
    if clen < olen:
        datos = zlib.decompress(datos)
    assert len(datos) == olen
    tablas.append((tag, csum, datos))
# Cada glifo con largo par (múltiplo de 4): el recorte de fontkit usa loca corta y no rellena.
T = {t[0]: i for i, t in enumerate(tablas)}
head = bytearray(tablas[T[b'head']][2]); fmt = struct.unpack('>h', head[50:52])[0]
maxp = tablas[T[b'maxp']][2]; ng = struct.unpack('>H', maxp[4:6])[0]
loca = tablas[T[b'loca']][2]; glyf = tablas[T[b'glyf']][2]
offs = [struct.unpack('>H', loca[i*2:i*2+2])[0]*2 for i in range(ng+1)] if fmt == 0 else [struct.unpack('>I', loca[i*4:i*4+4])[0] for i in range(ng+1)]
nuevo = b''; nl = []
for i in range(ng):
    nl.append(len(nuevo)); g = glyf[offs[i]:offs[i+1]]
    nuevo += g + b'\0' * ((4 - len(g) % 4) % 4)
nl.append(len(nuevo))
head[50:52] = struct.pack('>h', 1); head[8:12] = b'\0\0\0\0'
tablas[T[b'head']] = (b'head', 0, bytes(head))
tablas[T[b'glyf']] = (b'glyf', 0, nuevo)
tablas[T[b'loca']] = (b'loca', 0, b''.join(struct.pack('>I', o) for o in nl))
tablas.sort(key=lambda t: t[0])
n = len(tablas)
pot = 1
e = 0
while pot * 2 <= n:
    pot *= 2; e += 1
cab = struct.pack('>IHHHH', flavor, n, pot * 16, e, n * 16 - pot * 16)
pos = 12 + 16 * n
dir_ = b''; cuerpo = b''
for tag, csum, datos in tablas:
    dir_ += struct.pack('>4sIII', tag, csum, pos + len(cuerpo), len(datos))
    cuerpo += datos + b'\0' * ((4 - len(datos) % 4) % 4)
open(dst, 'wb').write(cab + dir_ + cuerpo)
print(dst, len(cab + dir_ + cuerpo))
