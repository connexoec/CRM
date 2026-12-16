import { ChartCard, Meter, RankedBars } from '@/features/marketing/charts';
import { fmtDate, fmtInt, fmtPct, fmtTime, fmtUsd, parseDia, fmtMonthYear } from '@/lib/format';
import { diferencia, type InformeComercial, type InformeJornadas, type InformePersonasSistemas, type InformeTrabajo } from '@/lib/informes';
import { fmtDuracion } from '@/lib/jornada';
import { AREA_HORARIO_LABEL, CANAL_LABEL } from '@/lib/labels';
import { NIVEL_STYLE } from '@/lib/styles';
import { Bloque, Cifra, Cuentas, SinDatos, Tabla } from './piezas';

const activo = (a: number, i: number): number | null => (a + i > 0 ? a / (a + i) : null);
const pct = (p: number | null) => (p == null ? '—' : fmtPct(p, 0));

export function SeccionTrabajo({ d }: { d: InformeTrabajo }) {
  const { actual: a, anterior: b } = d;
  return (
    <Bloque titulo="Trabajo del equipo" enlace="/mi-espacio?tab=equipo" enlaceTexto="Ver el equipo">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cifra etiqueta="Terminadas" valor={fmtInt(a.terminadas)} cambio={diferencia(a.terminadas, b.terminadas, 'cantidad')} />
        <Cifra
          etiqueta="A tiempo"
          valor={pct(a.puntualidad)}
          cambio={diferencia(a.puntualidad, b.puntualidad, 'proporcion')}
          nota={a.conFecha > 0 ? `${a.aTiempo} de ${a.conFecha} con fecha` : 'ninguna tenía fecha'}
        />
        <Cifra etiqueta="Nuevas" valor={fmtInt(a.creadas)} cambio={diferencia(a.creadas, b.creadas, 'cantidad')} bueno="neutro" />
        <Cifra etiqueta="Vencidas hoy" valor={fmtInt(d.vencidasHoy)} nota="siguen abiertas" />
      </div>
      <Tabla
        columnas={['Persona', 'Terminadas', 'A tiempo', 'Abiertas hoy', 'Vencidas hoy']}
        vacio="Todavía no hay personas con tareas."
        filas={d.personas.map((p) => ({
          id: p.id,
          celdas: [p.nombre, p.terminadas, p.conFecha > 0 ? `${p.aTiempo} de ${p.conFecha}` : '—', p.abiertas, p.vencidas > 0 ? <span className="text-danger">{p.vencidas}</span> : 0],
        }))}
      />
      <p className="text-[11.5px] text-ink-muted">
        Cuenta las tareas de los tableros (Diseño, Audiovisual, Sistemas y SEO) y las que tú asignas en Mi espacio. Las personales de cada quien no entran.
        {d.aproximado && ' La fecha en que se terminó cada tarea de los tableros es aproximada: falta una actualización de la base de datos (0015).'}
      </p>
    </Bloque>
  );
}

export function SeccionJornadas({ d }: { d: InformeJornadas }) {
  const { actual: a, anterior: b } = d;
  return (
    <Bloque titulo="Horas y jornadas" enlace="/admin/jornadas?tab=registro" enlaceTexto="Ver el registro">
      {d.vacio ? (
        <SinDatos>No hay horarios ni jornadas en este periodo.</SinDatos>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Cifra
              etiqueta="Trabajado"
              // El total del equipo en horas redondas: con minutos no cabe en la ficha (la tabla sí los lleva).
              valor={a.trabajadoMs >= 36_000_000 ? `${fmtInt(Math.round(a.trabajadoMs / 3_600_000))} h` : fmtDuracion(a.trabajadoMs)}
              nota={a.previstoMs > 0 ? `${fmtPct(a.comparableMs / a.previstoMs, 0)} de ${fmtDuracion(a.previstoMs)} previstas` : 'sin horas previstas todavía'}
            />
            <Cifra etiqueta="Activo en el Hub" valor={pct(activo(a.activoMs, a.inactivoMs))} cambio={diferencia(activo(a.activoMs, a.inactivoMs), activo(b.activoMs, b.inactivoMs), 'proporcion')} />
            <Cifra etiqueta="Llegadas tarde" valor={fmtInt(a.tardes)} cambio={diferencia(a.tardes, b.tardes, 'cantidad')} bueno="baja" />
            <Cifra etiqueta="Días sin registro" valor={fmtInt(a.sinRegistro)} cambio={diferencia(a.sinRegistro, b.sinRegistro, 'cantidad')} bueno="baja" />
          </div>
          <Tabla
            columnas={['Persona', 'Trabajado', 'Previsto', 'Activo', 'Tarde', 'Sin registro']}
            vacio="Nadie marca jornada todavía."
            filas={d.personas.map((p) => ({
              id: p.id,
              celdas: [
                p.nombre,
                fmtDuracion(p.trabajadoMs),
                p.conHorario ? fmtDuracion(p.previstoMs) : 'sin horario',
                pct(activo(p.activoMs, p.inactivoMs)),
                p.tardes,
                p.sinRegistro,
              ],
            }))}
          />
          {d.personas.some((p) => p.porArea.length > 0) && (
            <ul className="space-y-0.5 text-[12.5px] text-ink-secondary">
              {d.personas
                .filter((p) => p.porArea.length > 0)
                .map((p) => (
                  <li key={p.id}>
                    <strong className="font-medium text-ink-primary">{p.nombre}</strong>
                    <span className="text-ink-muted"> · por área: </span>
                    {p.porArea.map((x) => `${AREA_HORARIO_LABEL[x.area]} ${fmtDuracion(x.trabajadoMs)}`).join(' · ')}
                  </li>
                ))}
            </ul>
          )}
          <p className="text-[11.5px] text-ink-muted">
            «Previsto» suma solo los días que ya terminaron; «Trabajado» incluye también lo que va de hoy. «Activo» significa que la persona estaba usando el Hub: lo que haga en otros programas no se ve.
          </p>
        </>
      )}
    </Bloque>
  );
}

export function SeccionComercial({ d }: { d: InformeComercial }) {
  const { actual: a, anterior: b, pauta, pautaAnterior: previa, presupuesto } = d;
  const nivel = NIVEL_STYLE[presupuesto.nivel];
  const mes = fmtMonthYear(parseDia(presupuesto.mes)).toLowerCase();
  return (
    <Bloque titulo="Ventas y Marketing" enlace="/crm" enlaceTexto="Abrir el CRM">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cifra etiqueta="Facturado" valor={fmtUsd(a.facturado)} cambio={diferencia(a.facturado, b.facturado, 'dinero')} />
        <Cifra
          etiqueta="Planes vendidos"
          valor={fmtInt(a.planes)}
          cambio={diferencia(a.planes, b.planes, 'cantidad')}
          nota={a.planes > 0 ? `${a.anuales} ${a.anuales === 1 ? 'anual' : 'anuales'}` : undefined}
        />
        <Cifra etiqueta="Prospectos nuevos" valor={fmtInt(a.prospectos)} cambio={diferencia(a.prospectos, b.prospectos, 'cantidad')} />
        <Cifra etiqueta="Prospectos ganados" valor={fmtInt(a.ganados)} cambio={diferencia(a.ganados, b.ganados, 'cantidad')} nota={`${a.perdidos} ${a.perdidos === 1 ? 'perdido' : 'perdidos'}`} />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-1">
        <ChartCard
          titulo="Quiénes vendieron más"
          subtitulo="Por lo facturado en el periodo"
          className="informe-junto min-w-0"
          tabla={{ columnas: ['Vendedor', 'Planes', 'Facturado'], filas: d.vendedores.map((v) => [v.nombre, v.planes, fmtUsd(v.facturado)]) }}
        >
          {d.vendedores.length === 0 ? (
            <p className="py-3 text-[13px] text-ink-muted">Sin ventas en este periodo.</p>
          ) : (
            <RankedBars
              etiqueta="Facturado por vendedor"
              formato={(n) => fmtUsd(n)}
              items={d.vendedores.map((v) => ({ id: v.id, nombre: v.nombre, valor: v.facturado, color: 'rgb(var(--c-accent))', detalle: `${v.planes} ${v.planes === 1 ? 'plan' : 'planes'}` }))}
            />
          )}
        </ChartCard>

        <div className="min-w-0 space-y-3">
          <Tabla
            titulo="Pauta del periodo"
            columnas={['Canal', 'Gasto', 'Contactos', 'Conversiones']}
            vacio="No se cargaron resultados de pauta en este periodo."
            filas={[
              ...d.canales.map((c) => ({ id: c.canal, celdas: [CANAL_LABEL[c.canal], fmtUsd(c.gasto), fmtInt(c.leads), fmtInt(c.conversiones)] })),
              ...(d.canales.length > 1 ? [{ id: 'total', celdas: [<strong className="font-semibold text-ink-primary">Total</strong>, fmtUsd(pauta.gasto), fmtInt(pauta.leads), fmtInt(pauta.conversiones)] }] : []),
            ]}
          />
          <Cuentas
            titulo="Frente al periodo anterior"
            filas={[
              { etiqueta: 'Gasto en pauta', valor: fmtUsd(pauta.gasto), cambio: diferencia(pauta.gasto, previa.gasto, 'dinero'), bueno: 'neutro' },
              { etiqueta: 'Contactos de la pauta', valor: fmtInt(pauta.leads), cambio: diferencia(pauta.leads, previa.leads, 'cantidad') },
              { etiqueta: 'Días de resultados por cargar', valor: fmtInt(d.diasSinCargar) },
            ]}
          />
        </div>
      </div>

      <div className="glass-panel informe-junto rounded-lg p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="card-title">Presupuesto de {mes}</h3>
          <p className="text-[12.5px] text-ink-secondary">
            {presupuesto.asignado > 0 ? (
              <>
                <span className="num text-ink-primary">{fmtUsd(presupuesto.gastado)}</span> de <span className="num text-ink-primary">{fmtUsd(presupuesto.asignado)}</span> ·{' '}
              </>
            ) : (
              presupuesto.gastado > 0 && (
                <>
                  <span className="num text-ink-primary">{fmtUsd(presupuesto.gastado)}</span> gastados ·{' '}
                </>
              )
            )}
            <span className={nivel.text}>{nivel.label}</span>
          </p>
        </div>
        {presupuesto.asignado > 0 && (
          <div className="mt-3">
            <Meter ratio={presupuesto.gastado / presupuesto.asignado} nivel={presupuesto.nivel} etiqueta={`Gasto frente al presupuesto de ${mes}`} />
          </div>
        )}
      </div>
      <p className="text-[11.5px] text-ink-muted">
        Las ventas son las de Connexo Sellers{d.leidoDeSellers ? `, leídas el ${fmtDate(d.leidoDeSellers)} a las ${fmtTime(d.leidoDeSellers)}` : ' (todavía sin ninguna lectura)'}. La pauta es la que se
        carga a mano en Marketing.
      </p>
    </Bloque>
  );
}

export function SeccionPersonasSistemas({ d }: { d: InformePersonasSistemas }) {
  const r = d.rrhh;
  const s = d.sistemas;
  return (
    <Bloque titulo="RR. HH. y Sistemas">
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <Cuentas
          titulo="RR. HH."
          filas={[
            { etiqueta: 'Postulantes nuevos', valor: r.actual.postulantes, cambio: diferencia(r.actual.postulantes, r.anterior.postulantes, 'cantidad') },
            { etiqueta: 'Vendedores activados', valor: r.actual.activados, cambio: diferencia(r.actual.activados, r.anterior.activados, 'cantidad') },
            { etiqueta: 'Descartados', valor: r.actual.descartados, cambio: diferencia(r.actual.descartados, r.anterior.descartados, 'cantidad'), bueno: 'neutro' },
            { etiqueta: 'Bajas de vendedores', valor: r.actual.bajas, cambio: diferencia(r.actual.bajas, r.anterior.bajas, 'cantidad'), bueno: 'baja' },
            { etiqueta: 'En proceso hoy', valor: r.enProceso },
            { etiqueta: 'Estancados hoy', valor: r.estancados },
            { etiqueta: 'Vendedores activos hoy', valor: r.activos },
          ]}
        />
        <Cuentas
          titulo="Sistemas"
          filas={[
            { etiqueta: 'Errores graves nuevos', valor: s.actual.erroresNuevos, cambio: diferencia(s.actual.erroresNuevos, s.anterior.erroresNuevos, 'cantidad'), bueno: 'baja' },
            { etiqueta: 'Errores graves resueltos', valor: s.actual.erroresResueltos, cambio: diferencia(s.actual.erroresResueltos, s.anterior.erroresResueltos, 'cantidad') },
            { etiqueta: 'Tareas terminadas', valor: s.actual.tareasHechas, cambio: diferencia(s.actual.tareasHechas, s.anterior.tareasHechas, 'cantidad') },
            { etiqueta: 'Solicitudes recibidas', valor: s.actual.solicitudesRecibidas, cambio: diferencia(s.actual.solicitudesRecibidas, s.anterior.solicitudesRecibidas, 'cantidad'), bueno: 'neutro' },
            { etiqueta: 'Solicitudes resueltas', valor: s.actual.solicitudesHechas, cambio: diferencia(s.actual.solicitudesHechas, s.anterior.solicitudesHechas, 'cantidad') },
            { etiqueta: 'Errores graves sin atender hoy', valor: s.sinAtender },
            { etiqueta: 'Solicitudes abiertas hoy', valor: s.solicitudesAbiertas },
          ]}
        />
      </div>
    </Bloque>
  );
}
