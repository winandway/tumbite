/** C-COPIA-A-SU-HORA (F0-9): los mensajes de la copia de la base, con su inglés (C-INGLES-PRINCIPAL). */
export const MENSAJES_EN_COPIA_BASE: [string, string][] = [
  [
    'Ya hay una copia en curso. Pídela otra vez en un minuto.',
    'A backup is already running. Ask for it again in a minute.',
  ],
  ['Esa copia no está completa.', 'That backup is not complete.'],
  // La copia y la vuelta no corren juntas; la vuelta lleva su avance en la base (revisión del 16 dic).
  [
    'Se está restaurando la base. Pide la copia cuando termine.',
    'The database is being restored. Ask for the backup when it finishes.',
  ],
  [
    'Falta la copia (AAAA-MM-DD o AAAA-MM-DD-HHMMSS).',
    'The backup is missing (YYYY-MM-DD or YYYY-MM-DD-HHMMSS).',
  ],
  [
    'El plan de la vuelta anterior no se puede leer (vueltas/plan.json): revísalo antes de restaurar.',
    'The previous restore plan can’t be read (vueltas/plan.json): check it before restoring.',
  ],
  [
    'La marca de la vuelta en la base no se puede leer.',
    'The restore marker in the database can’t be read.',
  ],
  [
    'La marca de esa copia no se puede leer: no se restaura.',
    'That backup’s marker can’t be read: it won’t be restored.',
  ],
  ['No hay ninguna copia con ese nombre.', 'There’s no backup with that name.'],
  [
    'Hay una copia de la base en curso: la restauración espera a que termine. Pídela otra vez en unos minutos.',
    'A database backup is running: the restore waits until it finishes. Ask for it again in a few minutes.',
  ],
  [
    'No se sabe en qué quedó esta restauración (empezó otra o se cortó): pídela otra vez desde cero.',
    'It’s unclear where this restore left off (another one started or it was cut off): ask for it again from the start.',
  ],
  [
    'Otra llamada siguió esta restauración al mismo tiempo. Pide el paso siguiente otra vez.',
    'Another call continued this restore at the same time. Ask for the next step again.',
  ],
];

/** Los de la copia que llevan números (C-INGLES-PRINCIPAL). */
export const MENSAJES_EN_PATRONES_COPIA_BASE: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^Esa copia no cuadra: tiene (\d+) archivos y su marca dice (\d+)\.$/,
    (m) => `That backup doesn’t add up: it has ${m[1]} files and its marker says ${m[2]}.`,
  ],
];
