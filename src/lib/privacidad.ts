/**
 * Aviso de privacidad del equipo (lo que se acepta al primer ingreso).
 *
 * `PRIVACIDAD_VERSION` es la fecha del texto (`AAAA-MM-DD`). Cada persona acepta UNA versión: si cambias el texto de
 * abajo de forma que importe —qué datos se tratan, para qué, quién los ve—, sube la versión y a todo el equipo se le
 * pedirá aceptar de nuevo al entrar. Un cambio de redacción sin efecto no necesita subirla.
 *
 * ⚠️ Es un texto base escrito por el equipo técnico a partir de lo que el Hub realmente hace. Revísalo con quien lleve
 * lo legal de Connexo (LOPDP de Ecuador: base legal, plazos de conservación, datos del responsable) antes de darlo por
 * definitivo. Todo lo que dice aquí debe seguir siendo cierto: si el Hub deja de hacer algo o empieza a hacer algo
 * nuevo, cambia el texto y sube la versión.
 */
export const PRIVACIDAD_VERSION = '2026-12-04';

/** Política pública de Connexo (clientes y negocios). El aviso del equipo la complementa; no la reemplaza. */
export const POLITICA_PUBLICA_URL = 'https://www.connexoapp.com/privacidad/';

export const AVISO_PRIVACIDAD_EQUIPO = `Este aviso explica qué datos tuyos trata **Connexo** cuando usas el Hub, para qué los usa y quién los ve. Complementa la [Política de Privacidad de Connexo](${POLITICA_PUBLICA_URL}), que sigue vigente para los datos de clientes y negocios. Se rige por la Ley Orgánica de Protección de Datos Personales de Ecuador.

## Qué datos tratamos

- **Tu cuenta:** nombre, correo y rol dentro de Connexo.
- **Tu horario:** los días y las horas que declaras cada mes, y la zona horaria en la que están escritas.
- **Tu jornada:** la hora a la que abres tu día de trabajo en el Hub y la hora a la que lo cierras. La primera vez que entras cada día cuenta como entrada, salvo que ese día sea libre en tu horario; después puedes cerrar y volver a abrir tu jornada cuando lo necesites.
- **Tu actividad durante la jornada:** mientras tu jornada está abierta, el Hub anota si estás **activo** (usando el Hub) o **inactivo** (con el Hub abierto pero sin tocarlo durante unos minutos), y los momentos en que se pierde la conexión.

## Qué no tratamos

No registramos lo que escribes, las teclas que pulsas, capturas de pantalla, otras aplicaciones o sitios que visites, tu ubicación ni tu dispositivo con este fin. **Cuando cierras tu jornada, el Hub deja de anotar tu actividad.** Estar «activo» solo significa que estás usando el Hub: si trabajas en otra aplicación, el Hub no lo ve.

## Para qué lo usamos

- Coordinar al equipo entre zonas horarias y saber cuándo contar con cada persona.
- Llevar el registro de asistencia y de las horas de trabajo.
- Organizar mejor el trabajo y los turnos.

No tomamos decisiones automáticas sobre ti con estos datos, y no los vendemos.

## Quién los ve

- **Tú** ves tu propio horario, tus jornadas y tu actividad.
- **Dirección General** ve el horario, las jornadas y la actividad de todo el equipo, y recibe un aviso cuando abres o cierras tu jornada.
- No se comparten con otras áreas ni con terceros, salvo con los proveedores que alojan el Hub (Supabase y Vercel) y con las autoridades cuando la ley lo exija.

## Cómo funciona tu horario

Armas tu horario una vez al mes. Después de guardarlo no se puede editar, salvo **un cambio por mes**. Si el mes siguiente continúas igual, no tienes que hacer nada: tu horario sigue como estaba. Si necesitas un cambio extra por una emergencia, Dirección General puede concederlo.

## Cuánto tiempo los conservamos

Mientras dure tu relación con Connexo y el tiempo adicional que la ley exija.

## Tus derechos

Puedes pedir en cualquier momento el **acceso, la rectificación, la actualización, la eliminación, la oposición, la portabilidad o la suspensión** del tratamiento de tus datos. Escríbenos por WhatsApp al **+593 99 430 7367** indicando tu nombre; respondemos en un máximo de 15 días. Si consideras que no atendimos tu solicitud, puedes acudir a la Superintendencia de Protección de Datos Personales de Ecuador.

## Tu aceptación

Al aceptar confirmas que leíste este aviso. Guardamos la fecha y la versión que aceptaste. Si el aviso cambia en algo que te afecte, te lo volveremos a pedir.`;
