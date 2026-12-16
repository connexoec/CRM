import type { LucideIcon } from 'lucide-react';
import {
  CalendarClock,
  CalendarDays,
  Clapperboard,
  FileBarChart,
  Handshake,
  LayoutDashboard,
  ListTodo,
  Megaphone,
  Palette,
  SearchCheck,
  Server,
  Share2,
  ShieldCheck,
  Timer,
  Users,
} from 'lucide-react';
import type { AccessRule } from '@/lib/permissions';

export interface NavItem extends AccessRule {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Etiqueta de fase para módulos aún no construidos. */
  phase?: string;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

/**
 * Menú. Cada ítem se muestra solo si el usuario tiene `puede_ver` sobre su módulo
 * (o es CEO). La misma regla protege la ruta en App.tsx con <RequireAccess>.
 */
export const navGroups: NavGroup[] = [
  {
    items: [
      { to: '/', label: 'Inicio', icon: LayoutDashboard, end: true },
      { to: '/mi-espacio', label: 'Mi espacio', icon: ListTodo },
      { to: '/diseno', label: 'Diseño gráfico', icon: Palette, modulo: 'DISENO' },
      { to: '/audiovisual', label: 'Audiovisual', icon: Clapperboard, modulo: 'AUDIOVISUAL' },
      { to: '/redes', label: 'Redes sociales', icon: Share2, modulo: 'REDES_SOCIALES' },
      { to: '/marketing', label: 'Marketing', icon: Megaphone, modulo: 'MARKETING' },
      { to: '/rrhh', label: 'RR. HH.', icon: Users, modulo: 'RRHH' },
      { to: '/seo', label: 'SEO', icon: SearchCheck, modulo: 'SEO' },
      { to: '/sistemas', label: 'Sistemas', icon: Server, modulo: 'SISTEMAS' },
      { to: '/calendario', label: 'Calendario', icon: CalendarDays, modulo: 'CALENDARIO' },
      { to: '/mi-jornada', label: 'Mi jornada', icon: Timer, noCeo: true },
    ],
  },
  {
    label: 'Administración',
    items: [
      { to: '/crm', label: 'CRM de ventas', icon: Handshake, modulo: 'VENTAS' },
      { to: '/admin/informes', label: 'Informes', icon: FileBarChart, ceoOnly: true },
      { to: '/admin/jornadas', label: 'Horarios y jornadas', icon: CalendarClock, ceoOnly: true },
      { to: '/admin/permisos', label: 'Equipo y permisos', icon: ShieldCheck, ceoOnly: true },
    ],
  },
];

/** Todos los ítems planos, para migas de pan y guardas de ruta. */
export const allNavItems: NavItem[] = navGroups.flatMap((g) => g.items);
