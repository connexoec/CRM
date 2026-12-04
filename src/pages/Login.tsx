import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Lock, Mail, Palette, Share2, ArrowRight } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { repo } from '@/lib/data';
import { ROL_LABEL } from '@/lib/labels';
import { Avatar, Button, Input } from '@/components/ui';

const PILLARS = [
  { icon: Palette, title: 'Diseño', text: 'Requerimientos visuales en un tablero: del brief a la pieza aprobada, con su wiki de marca.' },
  { icon: Share2, title: 'Redes', text: 'Parrilla editorial por canal. Una publicación puede pedirle su pieza a Diseño con un clic.' },
  { icon: CalendarDays, title: 'Calendario', text: 'Entregas, publicaciones y capacitaciones en una sola agenda, con privacidad por evento.' },
];

export default function Login() {
  const { loading, profile, mode, signIn, signInAs } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { data: demoUsers = [] } = useQuery({
    queryKey: ['demo-users'],
    queryFn: () => repo.demoUsers?.() ?? [],
    enabled: mode === 'demo',
  });

  if (!loading && profile) {
    const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;
    return <Navigate to={from ?? '/'} replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (error) setError(error.toLowerCase().includes('invalid') ? 'Correo o contraseña incorrectos.' : error);
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Panel de marca (solo escritorio) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface-base/60 p-12 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[36%] h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(closest-side, rgb(var(--c-accent) / 0.22), rgb(var(--c-accent) / 0.05) 55%, transparent 75%)',
          }}
        />

        <div className="relative flex items-center gap-3">
          <span className="font-heading text-lg font-semibold tracking-[0.25em] text-ink-primary">CONNEXO</span>
          <span className="h-4 w-px bg-line-strong" />
          <span className="eyebrow">Hub operativo</span>
        </div>

        <div className="relative flex flex-col items-center text-center">
          <img
            src="/connexo-mark.png"
            alt="Connexo"
            className="h-32 w-auto select-none object-contain [filter:drop-shadow(0_0_36px_rgb(var(--c-accent)/0.4))]"
            draggable={false}
          />
          <h2 className="mt-10 max-w-md text-balance font-heading text-[34px] font-semibold leading-tight text-ink-primary">
            Un solo lugar para operar Connexo.
          </h2>
          <p className="mt-4 max-w-md text-balance text-[15px] leading-relaxed text-ink-secondary">
            Diseño, redes y calendario del equipo núcleo, sin saltar entre herramientas de terceros. Tus datos, en tu propia
            base.
          </p>
        </div>

        <ul className="relative grid grid-cols-3 gap-6 border-t border-line pt-8">
          {PILLARS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
              <p className="mt-3 text-[13px] font-semibold text-ink-primary">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{text}</p>
            </li>
          ))}
        </ul>
      </aside>

      {/* Acceso */}
      <main className="relative flex min-h-screen flex-col px-5">
        <div className="grid flex-1 place-items-center py-12">
          <div className="w-full max-w-[400px]">
            {/* Marca compacta (móvil) */}
            <div className="mb-8 flex flex-col items-center text-center lg:hidden">
              <img
                src="/connexo-mark.png"
                alt="Connexo"
                className="h-14 w-auto select-none object-contain [filter:drop-shadow(0_0_20px_rgb(var(--c-accent)/0.45))]"
                draggable={false}
              />
              <p className="mt-3 font-heading text-xl font-semibold tracking-[0.25em] text-ink-primary">CONNEXO</p>
              <p className="eyebrow mt-2">Hub operativo</p>
            </div>

            <p className="eyebrow mb-2 hidden text-accent-text/80 lg:block">Acceso</p>
            <h1 className="font-heading text-[28px] font-semibold leading-tight text-ink-primary">
              {mode === 'demo' ? 'Entra como…' : 'Inicia sesión'}
            </h1>

            {mode === 'demo' ? (
              <>
                <p className="mt-2 text-sm text-ink-secondary">
                  Modo demo: elige un perfil para ver el Hub tal como lo ve cada rol. Los datos son de ejemplo.
                </p>
                <ul className="glass-panel panel-ember mt-6 divide-hair rounded-lg">
                  {demoUsers.map((u) => (
                    <li key={u.id}>
                      <button
                        onClick={() => void signInAs(u.id)}
                        className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.05]"
                      >
                        <Avatar name={u.nombre} size="md" />
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-[13.5px] font-medium text-ink-primary">{u.nombre}</span>
                          <span className="block truncate text-xs text-ink-muted">{ROL_LABEL[u.rol_principal]}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-text" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <form onSubmit={onSubmit} className="glass-panel panel-ember mt-6 space-y-4 rounded-lg p-6">
                <Input
                  id="email"
                  type="email"
                  label="Correo"
                  autoComplete="email"
                  required
                  icon={<Mail className="h-4 w-4" />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@connexoapp.com"
                />
                <Input
                  id="password"
                  type="password"
                  label="Contraseña"
                  autoComplete="current-password"
                  required
                  icon={<Lock className="h-4 w-4" />}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                {error && (
                  <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>
                )}
                <Button type="submit" size="lg" loading={submitting} className="w-full">
                  Entrar
                </Button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
