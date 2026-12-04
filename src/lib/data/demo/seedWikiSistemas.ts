/** Guías de Sistemas (área `SISTEMAS` de la wiki). El mismo texto se repite en `supabase/seed.sql`. */

export const WIKI_SIS_REPORTE = `# Cómo reportar errores desde una aplicación

Cada aplicación de Connexo puede avisarle al Hub cuando algo falla. El aviso llega **en tiempo real** a Sistemas y,
si se repite, no crea filas nuevas: **suma ocurrencias** al mismo error.

## 1. Genera el token de la aplicación

En **Aplicaciones → (la aplicación) → Reporte de errores** pulsa **Generar token**. El token se muestra **una sola vez**:
cópialo en ese momento y guárdalo en las variables de entorno de la aplicación, nunca en el código ni en un repositorio.
Si se filtra, vuelve a generarlo: el anterior deja de funcionar al instante.

## 2. Llama a \`sys_reportar_error\`

Desde la aplicación (navegador o servidor) se envía una petición al proyecto de Supabase del Hub:

\`\`\`js
await fetch(\`\${HUB_URL}/rest/v1/rpc/sys_reportar_error\`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', apikey: HUB_KEY, Authorization: \`Bearer \${HUB_KEY}\` },
  body: JSON.stringify({
    p_token: HUB_TOKEN,
    p_nivel: 'ERROR',
    p_mensaje: 'No se pudo registrar la venta',
    p_detalle: error.stack,
    p_origen: 'POST /api/ventas',
    p_version: '2.3.1',
  }),
});
\`\`\`

El ejemplo completo, ya con el token de la aplicación, está en su ficha.

## 3. Qué significa cada campo

| Campo | Para qué sirve |
|---|---|
| \`p_nivel\` | \`AVISO\` (información), \`ERROR\` (algo falló) o \`CRITICO\` (afecta a clientes o a dinero). |
| \`p_mensaje\` | Una línea. **Sin datos personales.** Los números e identificadores se ignoran al agrupar. |
| \`p_detalle\` | La traza (\`error.stack\`). Se guarda la de la última ocurrencia. |
| \`p_origen\` | Dónde ocurrió: ruta, función o pantalla. Junto con el mensaje define qué errores son «el mismo». |

## Buenas prácticas

- Reporta desde los \`catch\` que **no** puede resolver el usuario; no reportes validaciones normales de formularios.
- Nunca envíes contraseñas, tokens, números de tarjeta ni datos de clientes en el mensaje o el detalle.
- Reportar es «dispara y olvida»: la llamada no debe retrasar ni romper la aplicación.
`;

export const WIKI_SIS_CAIDA = `# Qué hacer cuando algo se cae

1. **Confirma y marca el estado.** En **Aplicaciones** cambia el estado a *Caído* (o *Degradado*) y escribe en una línea qué
   pasa. Eso aparece en el Resumen, en el Inicio y avisa al resto del equipo.
2. **Avisa a Dirección General** si la aplicación es de criticidad *Alta* o *Crítica* (Sellers, base de datos, WhatsApp).
3. **Crea la tarea.** Desde el error pulsa **Crear tarea**: queda con prioridad según la gravedad, enlazada al error y a la
   aplicación, y aparece en el Calendario general con su fecha.
4. **Reconoce el error** (*En atención*) para que nadie más lo investigue en paralelo.
5. **Resuelve y deja constancia.** Al resolver escribe qué lo causó y qué se hizo. Si vuelve a aparecer, el error se
   reabre solo como *regresión* y conserva el historial.
6. **Vuelve a *Operativo*.** El motivo se limpia solo y queda registrado desde cuándo está así.

## Ventanas de mantenimiento

Prográmalas desde el Resumen (**Programar mantenimiento**): quedan en el Calendario con la categoría *Sistemas*. Ponlas en
*Toda la empresa* si afectan a ventas o a clientes, para que nadie se entere por una queja.
`;

export const WIKI_SIS_GRAVEDAD = `# Gravedad, estados y avisos

## Gravedad del error

- **Crítico** — afecta a clientes, ventas, pagos o datos. Avisa de inmediato y deja la aplicación «con fallas».
- **Error** — algo falló, pero hay una salida o el impacto es acotado.
- **Aviso** — información útil que no requiere acción urgente (cuotas al 80 %, reintentos, sesiones vencidas).

## Estados

| Estado | Significa |
|---|---|
| Nuevo | Nadie lo ha visto. Los *errores* y *críticos* nuevos cuentan en la insignia del menú. |
| En atención | Alguien lo está investigando. Sigue sumando ocurrencias. |
| Resuelto | Ya no ocurre. Si reaparece, vuelve a *Nuevo* como regresión. |
| Ignorado | Ruido conocido. Exige explicar por qué; no avisa ni cuenta. |

## Cuándo se avisa

- Aparece un error que no existía.
- Un error ya resuelto vuelve a ocurrir (regresión).
- Un error abierto se repite (como máximo un aviso por error cada 5 minutos).

Los errores ignorados nunca avisan. Para recibir también avisos del navegador (aunque tengas otra pestaña abierta) activa
**Avisos del navegador** en la pestaña *Errores*.

## Vencimientos

Dominios, certificados, licencias y claves de integración tienen **fecha de vencimiento**: se muestran en el Calendario
general y generan una alerta a los 30 días (urgente a los 7).
`;
