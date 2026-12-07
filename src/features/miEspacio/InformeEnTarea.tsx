import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Send } from 'lucide-react';
import { Button, ConfirmModal, Spinner, Textarea } from '@/components/ui';
import { TextoDelInforme } from '@/features/informes/pedidoParts';
import { useGuardarInforme, useInformesEscritos, usePedidosDisponibles } from '@/hooks/usePedidos';
import { fmtDate, fmtTime } from '@/lib/format';
import {
  ENLACES_MAX,
  HECHO_MAX,
  NECESITO_MAX,
  PENDIENTE_MAX,
  enlaceValido,
  fmtPeriodoCubierto,
  limpiarEnlaces,
  validarContenido,
} from '@/lib/pedidos';
import { notify } from '@/store/uiStore';
import type { ContenidoInforme, InformeEscrito, UserTask } from '@/types/domain';

const cuando = (iso: string) => `${fmtDate(iso)} a las ${fmtTime(iso)}`;

interface InformeEnTareaProps {
  tarea: UserTask;
  /** La tarea es de quien está mirando: es quien escribe. */
  soyReceptor: boolean;
  esCeo: boolean;
}

/**
 * El informe dentro de la tarea. Quien lo recibió lo escribe, guarda borrador y lo envía; después queda en solo lectura. Dirección General lo ve
 * desde que se envía. Nadie más que Dirección lo puede imprimir ni descargar desde el Hub.
 */
export function InformeEnTarea({ tarea, soyReceptor, esCeo }: InformeEnTareaProps) {
  const disponible = usePedidosDisponibles();
  const informes = useInformesEscritos(disponible.data === true, true);
  const informe = informes.data?.find((i) => i.task_id === tarea.id) ?? null;
  const periodo = tarea.cubre_desde && tarea.cubre_hasta ? fmtPeriodoCubierto(tarea.cubre_desde, tarea.cubre_hasta) : null;

  const cuerpo = () => {
    if (disponible.isLoading || (disponible.data && !informes.isFetchedAfterMount)) {
      return (
        <div className="grid place-items-center py-6 text-ink-muted">
          <Spinner className="h-5 w-5" />
        </div>
      );
    }
    if (!disponible.data || informes.isError) return <p className="text-[13px] text-ink-muted">No se pudo leer el informe. Recarga la página para intentarlo de nuevo.</p>;

    if (soyReceptor && !informe?.enviado_en) {
      // `key`: si Dirección lo devuelve con la ventana abierta, el formulario arranca otra vez con lo guardado.
      return <Formulario key={informe?.devuelto_en ?? 'nuevo'} tarea={tarea} informe={informe} />;
    }

    if (!informe) return <p className="text-[13px] text-ink-muted">Todavía no lo ha enviado.</p>;

    return (
      <div className="space-y-3">
        <p className="text-xs text-ink-muted">
          {informe.aprobado_en
            ? `Aprobado el ${cuando(informe.aprobado_en)}.`
            : informe.enviado_en
              ? `Enviado el ${cuando(informe.enviado_en)}.${soyReceptor ? ' Si hace falta un cambio, Dirección General te lo devuelve.' : ''}`
              : 'Devuelto: todavía no lo vuelve a enviar.'}
        </p>
        <TextoDelInforme informe={informe} />
        {esCeo && !soyReceptor && (
          <Link to={`/admin/informes?tab=pedidos&informe=${tarea.id}`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent-text hover:underline">
            Revisarlo en Informes <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
    );
  };

  return (
    <section className={`space-y-3 ${esCeo ? '' : 'print:hidden'}`}>
      <div>
        <p className="eyebrow">Informe</p>
        {periodo && <p className="mt-1 text-[13px] text-ink-secondary">Cuenta lo que pasó: {periodo.replace(/^D/, 'd').replace(/^E/, 'e')}.</p>}
      </div>
      {cuerpo()}
    </section>
  );
}

const aTexto = (i: InformeEscrito | null) => ({
  hecho: i?.hecho ?? '',
  pendiente: i?.pendiente ?? '',
  necesito: i?.necesito ?? '',
  enlaces: (i?.enlaces ?? []).join('\n'),
});

type Escrito = ReturnType<typeof aTexto>;

const aContenido = (e: Escrito): ContenidoInforme => ({ ...e, enlaces: limpiarEnlaces(e.enlaces.split('\n')) });

const igual = (a: Escrito, b: Escrito) => a.hecho === b.hecho && a.pendiente === b.pendiente && a.necesito === b.necesito && a.enlaces === b.enlaces;

function Formulario({ tarea, informe }: { tarea: UserTask; informe: InformeEscrito | null }) {
  const guardar = useGuardarInforme();
  const [texto, setTexto] = useState<Escrito>(() => aTexto(informe));
  const [guardado, setGuardado] = useState<Escrito>(() => aTexto(informe));
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const sucio = !igual(texto, guardado);

  const set = (campo: keyof Escrito) => (e: React.ChangeEvent<HTMLTextAreaElement>) => setTexto((t) => ({ ...t, [campo]: e.target.value }));

  // Al cerrar sin guardar, el borrador se guarda solo: nadie pierde lo que escribió.
  const pendiente = useRef<{ texto: Escrito; sucio: boolean; enviado: boolean }>({ texto, sucio, enviado: false });
  pendiente.current.texto = texto;
  pendiente.current.sucio = sucio;
  useEffect(
    () => () => {
      const p = pendiente.current;
      if (p.enviado || !p.sucio) return;
      const contenido = aContenido(p.texto);
      contenido.enlaces = contenido.enlaces.filter(enlaceValido).slice(0, ENLACES_MAX);
      guardar
        .mutateAsync({ taskId: tarea.id, contenido, enviar: false })
        .then(() => notify('Borrador del informe guardado.', 'success'))
        .catch(() => {
          /* el aviso de error ya lo muestra el hook */
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const validar = (enviar: boolean) => {
    const problema = validarContenido(aContenido(texto), enviar);
    setError(problema);
    return !problema;
  };

  const borrador = () => {
    if (!validar(false)) return;
    const copia = texto;
    guardar.mutate(
      { taskId: tarea.id, contenido: aContenido(copia), enviar: false },
      {
        onSuccess: () => {
          setGuardado(copia);
          notify('Borrador guardado. Todavía no se lo envías a Dirección.', 'success');
        },
      },
    );
  };

  const enviar = () => {
    pendiente.current.enviado = true;
    guardar.mutate(
      { taskId: tarea.id, contenido: aContenido(texto), enviar: true },
      {
        onSuccess: () => notify('Informe enviado a Dirección General.', 'success'),
        onError: () => {
          pendiente.current.enviado = false;
        },
      },
    );
    setConfirmar(false);
  };

  return (
    <div className="space-y-3">
      {informe?.devuelto_en && (
        <p role="status" className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-[12.5px] text-ink-primary">
          Dirección General te lo devolvió. Mira su nota en los comentarios, corrígelo y vuelve a enviarlo.
        </p>
      )}
      <Textarea id="inf-hecho" label="¿Qué se hizo?" rows={6} maxLength={HECHO_MAX} value={texto.hecho} onChange={set('hecho')} />
      <Textarea id="inf-pendiente" label="¿Qué quedó pendiente?" rows={3} maxLength={PENDIENTE_MAX} value={texto.pendiente} onChange={set('pendiente')} />
      <Textarea id="inf-necesito" label="¿Qué necesitas?" rows={3} maxLength={NECESITO_MAX} value={texto.necesito} onChange={set('necesito')} />
      <Textarea id="inf-enlaces" label="Enlaces (uno por línea)" rows={2} placeholder="https://…" value={texto.enlaces} onChange={set('enlaces')} />
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-[11.5px] text-ink-muted">{sucio ? 'Cambios sin guardar' : informe ? 'Borrador guardado' : ''}</span>
        <Button variant="secondary" size="sm" onClick={borrador} disabled={guardar.isPending || !sucio}>
          Guardar borrador
        </Button>
        <Button size="sm" loading={guardar.isPending} onClick={() => validar(true) && setConfirmar(true)}>
          <Send className="h-3.5 w-3.5" /> Enviar informe
        </Button>
      </div>
      <ConfirmModal
        open={confirmar}
        title="Enviar el informe"
        message="Se lo envías a Dirección General. Después ya no lo podrás cambiar, a menos que te lo devuelvan."
        confirmLabel="Enviar"
        variant="primary"
        onClose={() => setConfirmar(false)}
        onConfirm={enviar}
      />
    </div>
  );
}
