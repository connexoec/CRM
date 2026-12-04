// Contenido inicial de la guía de Marketing (demo). Es el mismo texto que supabase/seed.sql.

export const WIKI_MKT_APROBACION = `# Cómo se aprueba una campaña

Todo gasto en pauta pasa por **Dirección General**. El flujo es corto y siempre deja registro de quién decidió y cuándo.

## El camino

1. **Borrador** — Marketing define canal, objetivo, presupuesto, fechas y el código UTM.
2. **Por aprobar** — se envía a Dirección General. Mientras espera, el presupuesto no se puede cambiar.
3. **Aprobada** o **Rechazada** — decide Dirección General. Un rechazo siempre lleva una nota con el motivo.
4. **Activa** — Marketing la lanza y empieza a registrar el gasto y los resultados de cada día.
5. **Pausada** (si hace falta) y, al final, **Finalizada**: queda congelada y su historial se conserva.

## Reglas que conviene saber

| Regla | Por qué |
|---|---|
| El presupuesto de una campaña enviada solo lo cambia Dirección General | Lo aprobado no se modifica sin que nadie se entere |
| Canal, objetivo y código UTM quedan fijos tras el envío | Los enlaces y el gasto no deben desalinearse |
| Solo se registra gasto en campañas activas, pausadas o finalizadas | No hay gasto sin presupuesto aprobado |
| Solo se eliminan borradores y rechazadas | El gasto registrado no se borra |
| Dirección General fija el tope mensual de cada canal | Es el techo contra el que se comparan las propuestas |

## Antes de enviar

- Revisa el cuadro **Impacto en el presupuesto del canal**: si el mes ya está comprometido, la propuesta llegará marcada como excedida.
- Escribe en la descripción el público, el mensaje y el resultado esperado (postulantes, prospectos, CPA objetivo).
- Si la rechazan, corrige y reenvía: vuelve a **Borrador** con la nota a la vista.
`;

export const WIKI_MKT_UTM = `# Guía de enlaces UTM

Un enlace UTM es una URL con parámetros que dicen **de dónde llegó** cada visita. Sin ellos todo el tráfico se mezcla y no se puede calcular el costo por postulante ni por cliente.

## Convención

- Todo en **minúsculas**, sin espacios ni tildes: solo letras, números, guion y guion bajo.
- \`utm_campaign\` es el código de la campaña (por ejemplo \`reclutamiento-vendedores-2026-12\`): se propone solo al crear la campaña y es único.
- Un enlace distinto por cada **pieza** (anuncio, publicación, bio): se diferencian con \`utm_content\`.

## Origen y medio por canal

| Canal | utm_source | utm_medium |
|---|---|---|
| Meta Ads | \`meta\` | \`paid_social\` |
| TikTok Ads | \`tiktok\` | \`paid_social\` |
| Google Ads | \`google\` | \`cpc\` |
| Bio y publicaciones orgánicas | \`instagram\`, \`tiktok\`… | \`social\` |
| Correo | \`correo\` | \`email\` |

## Ejemplo

\`https://www.connexoapp.com/red?utm_source=meta&utm_medium=paid_social&utm_campaign=reclutamiento-vendedores-2026-12&utm_content=carrusel-ingresos\`

## Errores frecuentes

- Mayúsculas distintas: \`Meta\` y \`meta\` se contarían como orígenes diferentes. El generador lo evita.
- Reutilizar el mismo \`utm_content\` en dos piezas: no se sabrá cuál funcionó.
- Cambiar el código de una campaña ya publicada: se pierde la atribución. Crea una campaña nueva.
`;

export const WIKI_MKT_METRICAS = `# Métricas y cómo leerlas

| Métrica | Fórmula | Para qué sirve |
|---|---|---|
| CTR | clics ÷ impresiones | ¿El anuncio llama la atención? |
| CPC | gasto ÷ clics | Costo de traer una visita |
| Costo por lead | gasto ÷ leads | Costo de un postulante o de un prospecto |
| CPA | gasto ÷ adquisiciones | Costo de un vendedor activado o de un cliente |
| ROAS | ingresos atribuidos ÷ gasto | Dólares que vuelven por cada dólar invertido |
| Clic → lead | leads ÷ clics | ¿La página convence? |
| Lead → adquisición | adquisiciones ÷ leads | ¿El seguimiento cierra? |

## Qué cuenta como lead y como adquisición

- **Objetivo vendedores:** lead = postulante; adquisición = vendedor activado.
- **Objetivo prospectos:** lead = prospecto que dejó sus datos; adquisición = cliente que pagó.

Por eso los totales que mezclan ambos objetivos son orientativos: para comparar, filtra por objetivo.

## Cómo leerlas

- Mira el **CPA** antes que el CTR: un anuncio muy clicado que no trae adquisiciones sale caro.
- Un ROAS de 1,0× significa que la campaña solo recupera lo gastado.
- Con pocos días o pocas adquisiciones las razones saltan mucho: espera datos antes de decidir.
- El ritmo de gasto compara lo gastado con el tiempo transcurrido: si va muy por delante, el presupuesto se agotará antes de la fecha de fin.

## Quién registra qué

Hasta que el CRM esté conectado (Fase 4), Marketing copia cada día del administrador de anuncios: gasto, impresiones, clics, leads, adquisiciones e ingresos.
`;
