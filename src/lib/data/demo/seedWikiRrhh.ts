// GENERADO por rrhh_gen.py — no editar a mano (mismo texto que supabase/seed.sql).

export const WIKI_RRHH_PIPELINE = `# Cómo funciona el pipeline de vendedores

Cada persona que quiere vender Connexo recorre **seis etapas, una a la vez**:

| # | Etapa | Qué ocurre |
|---|---|---|
| 1 | **Postulante** | Dejó sus datos. RR.HH. lo contacta y confirma su interés. |
| 2 | **Documentación y RUC** | Entrega cédula y contrato; se registra y valida su RUC. |
| 3 | **Capacitación inicial** | Completa los materiales y la jornada de formación. |
| 4 | **Etapa práctica** | Practica acompañado por su líder de equipo. |
| 5 | **Primera venta** | Concretó su primera venta; falta cerrar el onboarding. |
| 6 | **Vendedor activo** | Ya vende por su cuenta. |

## Para avanzar hay que cumplir la etapa

Cada etapa tiene su **lista**: verificaciones que revisa el líder de equipo y materiales de formación. Todo lo marcado como *obligatorio* hay que completarlo para pasar a la siguiente etapa; el Hub no deja avanzar con algo pendiente y te dice qué falta. Lo opcional no bloquea.

- **No se salta ninguna etapa.** Se avanza de una en una.
- **Retroceder una etapa** está permitido (por ejemplo, si faltaba un documento) y no pide nada; lo ya marcado se conserva.
- Al salir de *Documentación y RUC* el candidato **debe tener RUC registrado**.

## Cuando alguien sale del proceso

- **Descartar**: antes de ser vendedor activo. Se elige un motivo (no responde, documentos, perfil…).
- **Baja**: ya siendo vendedor activo (baja actividad, otro trabajo, incumplimiento…).
- Un candidato que salió no se edita, pero puede **reabrirse** y vuelve a la etapa en la que estaba.

El motivo es obligatorio porque alimenta los indicadores de retención.

## Notas y bitácora

Cada candidato tiene una bitácora: los cambios de etapa los registra el sistema solo y las **notas** las escribe el equipo (una llamada, un acuerdo, un pendiente). La bitácora no se edita ni se borra.

## Quién puede qué

- **RR.HH.** crea candidatos, los mueve, marca las listas y escribe notas.
- **Eliminar** candidatos o elementos de la lista queda para Dirección General.
- Quien solo tiene permiso de *ver* consulta el tablero y los indicadores, sin modificarlos.
`;

export const WIKI_RRHH_RUC = `# Validar el RUC

El RUC es el registro tributario del vendedor. Tiene **13 dígitos**.

## Qué comprueba el Hub

Al guardarlo, el Hub verifica el **formato**:

1. Son exactamente 13 dígitos, sin letras ni guiones.
2. Los dos primeros corresponden a una provincia (01 a 24) o a 30 (exterior).
3. Los tres últimos no son 000 (el primer establecimiento termina en 001).
4. En **persona natural** (el tercer dígito es 0 a 5), los diez primeros son una cédula con **dígito verificador** correcto.
5. En sociedades (tercer dígito 6 o 9) solo se revisa el formato.

Un RUC que no pasa estas pruebas **no se guarda**: así se evitan errores de digitación.

## Qué NO comprueba

El Hub **no consulta al SRI**. Que el RUC exista, esté activo y corresponda a la persona se confirma en el portal del SRI. Por eso la etapa *Documentación y RUC* incluye la verificación «RUC consultado en el SRI y activo»: márcala solo después de revisarlo.

## Pasos recomendados

1. Pide la cédula y el RUC por separado y compara que los diez primeros dígitos coincidan.
2. Escribe el RUC en la ficha del candidato. Si el Hub lo rechaza, revisa la digitación antes de pedirle otro número.
3. Consulta el RUC en el portal del SRI y marca la verificación.
4. Registra cualquier observación como nota en la bitácora.

## Errores frecuentes

- Falta un dígito o se omitió el 001 final.
- La cédula tiene un número cambiado: el dígito verificador lo detecta.
- RUC de una sociedad en lugar del personal: confirma a nombre de quién emitirá las facturas.

> Los datos personales (cédula, RUC, teléfono) son sensibles: no los compartas por canales abiertos ni los copies fuera del Hub.
`;

export const WIKI_RRHH_INDICADORES = `# Alertas, indicadores y retención

## Postulantes estancados

Un candidato **se considera estancado** cuando lleva en su etapa más días de los esperados:

| Etapa | Días antes de alertar |
|---|---|
| Postulante | 3 |
| Documentación y RUC | 7 |
| Capacitación inicial | 14 |
| Etapa práctica | 21 |
| Primera venta | 30 |

Los estancados aparecen en **Requiere atención** (Resumen e Inicio) y en el tablero con la marca de los días acumulados. La forma de salir de la alerta es avanzarlo, dejar una nota o, si ya no hay interés, descartarlo.

## Indicadores del Resumen

- **En proceso**: postulantes que aún no son vendedores activos.
- **Vendedores activos**: los que ya venden por su cuenta.
- **Conversión a vendedor**: de los que ingresaron en el periodo elegido, cuántos llegaron a *Vendedor activo*. Incluye a quienes siguen en proceso, así que sube con el tiempo.
- **Días hasta activarse**: mediana entre el ingreso y la activación.
- **Retención a 30 / 60 / 90 días**: de los vendedores que se activaron hace al menos ese tiempo, qué parte **no se había dado de baja** al cumplirse esos días.
- **Tiempo por etapa**: promedio de días que tardan en completar cada etapa; sirve para ver dónde se atasca el proceso.

## Origen de los postulantes

Cada candidato guarda de dónde llegó. Para las campañas de pauta se anota el **código UTM** de la campaña: así Marketing puede ver, en la ficha de cada campaña, cuántos postulantes llegaron y cuántos terminaron activos, y calcular el costo real por vendedor activo.

## Cómo leerlos

- Con pocos candidatos los porcentajes saltan mucho: espera datos antes de decidir.
- Un origen con muchos postulantes pero pocos activos no es un buen origen: mira el porcentaje de activación, no solo el volumen.
- Los motivos de baja repetidos (por ejemplo, «sin actividad de ventas») señalan qué reforzar en la capacitación o en la etapa práctica.
`;

