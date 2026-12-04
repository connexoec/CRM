// GENERADO por ventas_gen.py — no editar a mano (mismo texto que supabase/seed.sql).

export const WIKI_VENTAS_PUENTE = `# Cómo funciona el puente con Connexo Sellers

**Connexo Sellers** es donde los vendedores registran sus ventas y donde se pagan las comisiones. El CRM **no compite con Sellers: lo lee**. Así nadie captura nada dos veces.

## Qué se copia (y qué no)

| Dato | Sentido | Para qué |
|---|---|---|
| **Vendedores** y distribuidores | Sellers → CRM | Saber a quién asignar leads, su jerarquía, su saldo y si están certificados. |
| **Ventas** | Sellers → CRM | Ver ventas, comisiones y el avance de cada vendedor. |
| **Clientes** | Se arman a partir de las ventas | Una sola ficha por persona aunque compre varias veces. |
| **Pagos** (comisiones, bonos, facturas) | Sellers → CRM | Ver cuánto se ganó y cuánto se pagó por periodo. |

**Nunca** se copian contraseñas, fotos ni datos de acceso de Sellers.

## Cómo se sincroniza

- Una función del servidor lee Sellers cada pocos minutos y el CRM se actualiza solo. También puedes pulsar **Sincronizar ahora** en la pestaña *Puente*.
- Repetir la sincronización **no duplica nada**: cada venta, vendedor y pago tiene el mismo identificador que en Sellers.
- Si Sellers corrige o borra una venta reciente, el CRM la **actualiza o la marca como anulada**; nunca la borra, para no perder el rastro.
- Lo que el equipo escribe en el CRM (pausar a un vendedor, notas, rubro de un cliente) **no se pisa** al sincronizar.
- Cada corrida queda en el **historial** del puente. Si una falla, el CRM lo avisa en el Inicio.

## Cómo se une cada venta con su cliente

El CRM reconoce al cliente por **teléfono** (aunque venga como 0991234567 o +593 99 123 4567), si no hay, por **correo**, y como último recurso por **nombre y vendedor**. Así las compras repetidas de la misma persona quedan en una sola ficha.

## Modo del puente

- **Solo lectura** (por defecto): el CRM únicamente lee Sellers.
- **Lectura y avisos**: además, el CRM puede dejar en una *cola de salida* avisos para Sellers, como «te asignaron este lead» o «crea el pago de este periodo». Cada envío se puede cancelar mientras está pendiente. Solo Dirección General lo activa.

## Si algo no cuadra

Los números de Sellers mandan. Si el CRM y Sellers difieren, revisa el historial del puente: ahí aparece el error o la venta omitida (por ejemplo, de un vendedor que Sellers aún no entrega).`;

export const WIKI_VENTAS_LEADS = `# Leads: de prospecto a venta

Un **lead** es una persona que podría comprar Connexo. Avanza por cinco etapas:

| # | Etapa | Qué significa |
|---|---|---|
| 1 | **Nuevo** | Llegó y espera el primer contacto. |
| 2 | **Contactado** | Ya hablaron con la persona; falta saber si le sirve. |
| 3 | **Calificado** | Tiene interés real y encaja con un plan. |
| 4 | **En prueba** | Está probando CONNECTA (7 días gratis). |
| 5 | **Cierre** | Negociando el plan. |

## Reglas que el sistema hace cumplir

- Todo lead necesita **teléfono o correo**.
- Para pasar de *Nuevo* a cualquier otra etapa hace falta **un vendedor asignado** que esté certificado, activo en Sellers, no pausado y no descartado por RR.HH.
- Se puede retroceder para corregir; no se puede quitar el vendedor a un lead que ya fue contactado (se reasigna a otro).
- Una llamada, un WhatsApp o un correo registrados cuentan como **primer contacto**; una nota no.

## Cómo se gana un lead

**Un lead se gana solo cuando existe la venta en Connexo Sellers.** No se marca «ganado» a mano sin respaldo:

1. El vendedor registra la venta en Sellers.
2. En la siguiente sincronización el CRM busca un lead abierto con el **mismo teléfono o correo** (creado hasta 180 días antes de la venta) y lo da por ganado.
3. Si hay dos candidatos gana el del **mismo vendedor** y, si no, el más reciente.
4. También puedes enlazar la venta a mano desde el lead (*Vincular venta*).

Una **prueba CONNECTA** mueve el lead a *En prueba*, pero no lo gana: espera la venta de un plan de pago. Si Sellers **anula** una venta ganada, el lead vuelve a *Cierre*, abierto.

Un lead ganado queda congelado: es el rastro de la venta.

## Cuando se pierde

Perder exige un **motivo** (precio, dejó de responder, no es el momento…). «Otro motivo» pide una breve explicación. Un lead perdido no se edita, pero se puede **reabrir** y conserva su etapa. Los motivos alimentan el análisis de por qué no cerramos.

## Duplicados

Si alguien que ya es un lead abierto vuelve a escribir (mismo teléfono o correo), **no se crea otro**: queda anotado como «Volvió a escribir» en el lead existente.`;

export const WIKI_VENTAS_REPARTO = `# Reparto de leads, comisiones y avisos

## Reparto de leads

Dirección General elige cómo se reparten los leads nuevos, en la pestaña *Puente → Reglas*:

- **Manual**: los leads esperan «Sin asignar» hasta que alguien los reparta.
- **Rotativo**: uno a cada vendedor, por turnos.
- **Equilibrado**: va a quien tiene menos leads abiertos.
- **Por rendimiento**: va a quien mejor cierra en los últimos 90 días.

Además se puede fijar un **cupo máximo** de leads abiertos por vendedor y exigir que el lead y el vendedor sean de la **misma sede**. Solo reciben leads quienes están **certificados, activos en Sellers y sin pausa**. Pausa a un vendedor (vacaciones, licencia) desde su ficha y dejará de recibir.

El botón **Repartir pendientes** asigna de una vez todos los leads sin vendedor con las reglas vigentes.

## Comisiones

Las comisiones **se calculan y se pagan en Connexo Sellers**. El CRM las muestra por periodo: lo que se **ganó** (suma de las ventas vigentes), lo que ya se **pagó** y lo que **falta**. No es una nómina: sirve para conversar con cada vendedor y detectar diferencias.

Las ventas anuladas no suman. Una prueba gratuita vale cero.

## Fuentes de ingesta (webhooks y formularios)

Dirección General crea **fuentes**: un webhook (por ejemplo, el formulario de anuncios de Meta) o un formulario de la web. Cada fuente tiene un **token secreto** que se muestra **una sola vez**; si se pierde, se genera uno nuevo y el anterior deja de funcionar. En la base solo se guarda su huella, no el token.

Cada prospecto que llega entra con el origen y la campaña de la fuente, se **deduplica** y, si hay reparto automático, **llega ya asignado**.

## Avisos hacia Sellers (opcional)

Con el puente en *Lectura y avisos* el CRM deja en la cola de salida: el aviso a un vendedor cuando se le asigna un lead y la solicitud de crear un pago de comisiones o un bono. Cada pendiente se puede **cancelar**. Solo Dirección General crea pagos, y el CRM no crea uno si Sellers ya tiene un pago del mismo concepto para ese vendedor y periodo.

## Quién puede qué

- **Ventas**: crea y edita leads y clientes, los reparte y registra llamadas y notas.
- **Eliminar** leads abiertos o clientes sin ventas queda para Dirección General (un lead ganado o un cliente con ventas nunca se borran).
- **Marketing y Sistemas** ven el CRM sin modificarlo.
- **Reglas, fuentes y avisos**: solo Dirección General.`;
