import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { CifrasTab } from '@/features/informes/CifrasTab';
import { PedidosTab } from '@/features/informes/PedidosTab';
import { useAhora } from '@/hooks/useJornada';
import { useMiEspacio } from '@/hooks/useMiEspacio';
import { useInformesEscritos, usePedidosDisponibles } from '@/hooks/usePedidos';
import { diaEc } from '@/lib/informes';
import { agruparPedidos } from '@/lib/pedidos';

type Pestana = 'cifras' | 'pedidos';

/** Informes de Dirección General: las cifras del Hub y lo que se le pide a cada área. Solo Dirección General. */
export default function Informes() {
  const [params, setParams] = useSearchParams();
  const pestana: Pestana = params.get('tab') === 'pedidos' ? 'pedidos' : 'cifras';

  const hoy = diaEc(useAhora(60_000));
  const mias = useMiEspacio();
  const disponible = usePedidosDisponibles();
  const informes = useInformesEscritos(disponible.data === true);
  const porRevisar = useMemo(
    () => (informes.data ? agruparPedidos(mias.tareas, informes.data, hoy).reduce((s, l) => s + l.porRevisar, 0) : 0),
    [mias.tareas, informes.data, hoy],
  );

  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="print:hidden">
        <PageHeader
          eyebrow="Dirección General"
          title="Informes"
          description="Las cifras de la semana o del mes, y los informes y órdenes que pides a cada área."
        />
        <Tabs
          className="mb-4"
          value={pestana}
          onChange={(v) => setParams(v === 'pedidos' ? { tab: 'pedidos' } : {}, { replace: true })}
          items={[
            { value: 'cifras', label: 'Cifras del Hub' },
            { value: 'pedidos', label: 'Pedidos', count: porRevisar > 0 ? porRevisar : undefined },
          ]}
        />
      </div>

      {pestana === 'pedidos' ? <PedidosTab /> : <CifrasTab />}
    </div>
  );
}
