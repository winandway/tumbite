import { useCallback, useContext, useEffect, useState } from 'react';
import { type Idioma, almacenNavegador, enIdioma, useBorrador } from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { SesionArmazon } from './armazon/Armazon';
import { EsqueletoTabla, EstadoVacio, ListaCasos, Pastilla, TarjetaCaso } from './armazon/Piezas';
import { Area, errorEnPalabras } from './CasosFormularios';
import { usePermisos } from './permisosPanel';
import { fechaSuper } from './horario';
import { MedidaDeLaIa } from './CasosBorrador';
import { type MedidaIa, type Solucion, frasesEnPalabras, temaEnPalabras } from './casosTipos';
import './casos.css';

const T = {
  es: {
    detalle:
      'Cada caso cerrado suma a su tema. Camila usa lo que está encendido para contestar el siguiente igual.',
    cargando: 'Cargando lo aprendido',
    vacio: 'Todavía no hay nada aprendido. Aparece aquí al cerrar el primer caso.',
    veces: (n: number) => (n === 1 ? 'Pasó una vez' : `Pasó ${n} veces`),
    ultima: (f: string) => `última vez: ${f}`,
    problema: 'Problema',
    causa: 'Causa',
    solucion: 'Solución',
    frases: 'Cómo lo suelen decir',
    masFrases: 'Agregar otras formas de decirlo, separadas por comas (opcional)',
    alCorregir: 'Al guardar una corrección, la solución queda encendida.',
    subio: 'Subió a la fila',
    apagada: 'Apagada: Camila no la usa',
    raiz: 'Arreglado de raíz',
    corregir: (x: string) => `Corregir «${x}»`,
    apagar: (x: string) => `Apagar «${x}»`,
    encender: (x: string) => `Encender «${x}»`,
    arreglado: (x: string) => `Marcar arreglado de raíz «${x}»`,
    guardar: (x: string) => `Guardar «${x}»`,
    cancelar: 'Cancelar',
    hecho: 'Listo. Lo aprendido quedó al día.',
  },
  en: {
    detalle:
      'Every closed case adds to its topic. Camila uses what’s turned on to answer the next similar one.',
    cargando: 'Loading what we learned',
    vacio: 'Nothing learned yet. It shows up here when the first case is closed.',
    veces: (n: number) => (n === 1 ? 'Happened once' : `Happened ${n} times`),
    ultima: (f: string) => `last time: ${f}`,
    problema: 'Problem',
    causa: 'Cause',
    solucion: 'Solution',
    frases: 'How people usually say it',
    masFrases: 'Add other ways to say it, separated by commas (optional)',
    alCorregir: 'Saving a correction leaves the solution turned on.',
    subio: 'Sent to the work queue',
    apagada: 'Off: Camila doesn’t use it',
    raiz: 'Fixed at the root',
    corregir: (x: string) => `Edit “${x}”`,
    apagar: (x: string) => `Turn off “${x}”`,
    encender: (x: string) => `Turn on “${x}”`,
    arreglado: (x: string) => `Mark “${x}” as fixed at the root`,
    guardar: (x: string) => `Save “${x}”`,
    cancelar: 'Cancel',
    hecho: 'Done. What we learned is up to date.',
  },
};

/** El país con su nombre; si el navegador no lo conoce, su código. */
function pais(codigo: string, idioma: Idioma) {
  try {
    return new Intl.DisplayNames([idioma], { type: 'region' }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}

export function DatosSolucion({ s, idioma }: { s: Solucion; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  return (
    <>
      {(
        [
          [t.problema, s.problema],
          [t.causa, s.causa],
          [t.solucion, s.solucion],
          [t.frases, frasesEnPalabras(s.frases)],
        ] as const
      ).map(([rotulo, valor]) =>
        valor ? (
          <div key={rotulo} className="casos-parte">
            <span>{rotulo}</span>
            <p>{valor}</p>
          </div>
        ) : null,
      )}
    </>
  );
}

function Corregir({
  s,
  idioma,
  guardar,
  alCancelar,
}: {
  s: Solucion;
  idioma: Idioma;
  guardar: (cambios: Record<string, string>) => Promise<boolean>;
  alCancelar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const cuenta = useContext(SesionArmazon).usuario?.id;
  const b = useBorrador({
    formulario: `caso-solucion-${s.id}`,
    cuenta,
    inicial: { causa: s.causa, solucion: s.solucion, frases: '' },
    almacen: almacenNavegador,
  });
  const [enviando, setEnviando] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setEnviando(true);
        // Solo viaja lo que cambió: las frases se SUMAN a las que ya hay, no las reemplazan.
        const { causa, solucion, frases } = b.valores;
        void guardar({
          ...(causa.trim() !== s.causa ? { causa: causa.trim() } : {}),
          ...(solucion.trim() !== s.solucion ? { solucion: solucion.trim() } : {}),
          ...(frases.trim() ? { frases: frases.trim() } : {}),
        }).then(async (bien) => {
          setEnviando(false);
          if (!bien) return;
          await b.limpiar();
          alCancelar();
        });
      }}
    >
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <Area
        etiqueta={t.causa}
        valor={b.valores.causa}
        alCambiar={(x) => b.cambiar('causa', x)}
        max={600}
      />
      <Area
        etiqueta={t.solucion}
        valor={b.valores.solucion}
        alCambiar={(x) => b.cambiar('solucion', x)}
        max={900}
      />
      <Area
        etiqueta={t.masFrases}
        ayuda={t.alCorregir}
        valor={b.valores.frases}
        alCambiar={(x) => b.cambiar('frases', x)}
        max={400}
        filas={2}
      />
      <div className="fila-botones">
        <button type="submit" className="boton chico" disabled={enviando}>
          {t.guardar(temaEnPalabras(s.tema))}
        </button>
        <button type="button" className="boton secundario chico" onClick={alCancelar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

/** C-CASOS-SOPORTE-APRENDE: «Lo aprendido», un tema por tarjeta con sus botones dentro. */
export function LoAprendido({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('tickets.plantillas');
  const [lista, setLista] = useState<Solucion[] | null>(null);
  const [ia, setIa] = useState<MedidaIa | null>(null);
  const [error, setError] = useState('');
  const [fallo, setFallo] = useState<{ id: string; texto: string } | null>(null);
  const [aviso, setAviso] = useState('');
  const [editando, setEditando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const leer = useCallback(() => {
    pedir<{ soluciones: Solucion[]; ia?: MedidaIa }>('GET', '/datos/admin/casos-soporte/soluciones')
      .then((r) => {
        setLista(r.soluciones);
        setIa(r.ia ?? null);
        setError('');
      })
      .catch((x: unknown) => setError(errorEnPalabras(x)));
  }, []);
  useEffect(() => leer(), [leer]);
  async function hacer(id: string, cuerpo: Record<string, string>) {
    setOcupado(true);
    setFallo(null);
    setAviso('');
    try {
      await pedir(
        'POST',
        `/datos/admin/casos-soporte/soluciones/${encodeURIComponent(id)}`,
        cuerpo,
      );
      setAviso(t.hecho);
      leer();
      return true;
    } catch (x) {
      setFallo({ id, texto: errorEnPalabras(x) });
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div data-testid="casos-aprendido">
      <p className="casos-suave">{t.detalle}</p>
      {ia ? <MedidaDeLaIa ia={ia} idioma={idioma} puede={puede} alCambiar={setIa} /> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {aviso ? (
        <p className="exito-general" role="status">
          {aviso}
        </p>
      ) : null}
      {lista === null ? (
        error ? null : (
          <EsqueletoTabla filas={4} etiqueta={t.cargando} />
        )
      ) : lista.length === 0 ? (
        <EstadoVacio titulo={t.vacio} />
      ) : (
        <ListaCasos>
          {lista.map((s) => (
            <TarjetaCaso
              key={s.id}
              quien={temaEnPalabras(s.tema)}
              ciudad={pais(s.pais, idioma)}
              testId={`solucion-${s.id}`}
              detalle={[
                t.veces(s.veces),
                s.ultima_vez ? t.ultima(fechaSuper(s.ultima_vez, idioma)) : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              acciones={
                puede && editando !== s.id ? (
                  <>
                    <button
                      type="button"
                      className="boton secundario chico"
                      onClick={() => setEditando(s.id)}
                    >
                      {t.corregir(temaEnPalabras(s.tema))}
                    </button>
                    <button
                      type="button"
                      className="boton secundario chico"
                      disabled={ocupado}
                      onClick={() =>
                        void hacer(s.id, {
                          accion: s.estado === 'apagada' ? 'encender' : 'apagar',
                        })
                      }
                    >
                      {s.estado === 'apagada'
                        ? t.encender(temaEnPalabras(s.tema))
                        : t.apagar(temaEnPalabras(s.tema))}
                    </button>
                    {s.arreglado_en ? null : (
                      <button
                        type="button"
                        className="boton secundario chico"
                        disabled={ocupado}
                        onClick={() => void hacer(s.id, { accion: 'arreglado' })}
                      >
                        {t.arreglado(temaEnPalabras(s.tema))}
                      </button>
                    )}
                  </>
                ) : undefined
              }
            >
              {s.subio_en || s.arreglado_en || s.estado === 'apagada' ? (
                <span className="casos-marcas">
                  {s.arreglado_en ? <Pastilla tono="exito">{t.raiz}</Pastilla> : null}
                  {s.subio_en && !s.arreglado_en ? (
                    <Pastilla tono="espera">{t.subio}</Pastilla>
                  ) : null}
                  {s.estado === 'apagada' ? <Pastilla>{t.apagada}</Pastilla> : null}
                </span>
              ) : null}
              {editando === s.id ? (
                <Corregir
                  s={s}
                  idioma={idioma}
                  guardar={(c) => hacer(s.id, { accion: 'corregir', ...c })}
                  alCancelar={() => setEditando(null)}
                />
              ) : (
                <DatosSolucion s={s} idioma={idioma} />
              )}
              {fallo?.id === s.id ? (
                <p className="error-general" role="alert">
                  {fallo.texto}
                </p>
              ) : null}
            </TarjetaCaso>
          ))}
        </ListaCasos>
      )}
    </div>
  );
}
