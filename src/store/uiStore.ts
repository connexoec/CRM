import { create } from 'zustand';

export type Theme = 'dark' | 'light';
export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: NotificationType;
}

interface UIState {
  theme: Theme;
  sidebarOpen: boolean;
  /** El buscador global (Ctrl + K) está abierto. */
  paletaAbierta: boolean;
  toasts: Toast[];
  setPaletaAbierta: (abierta: boolean) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  toast: (message: string, type?: NotificationType) => void;
  dismissToast: (id: string) => void;
}

const THEME_KEY = 'connexo-hub:theme';

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

const stored = (localStorage.getItem(THEME_KEY) as Theme | null) ?? 'dark';
applyTheme(stored);

export const useUIStore = create<UIState>((set, get) => ({
  theme: stored,
  sidebarOpen: false,
  paletaAbierta: false,
  toasts: [],

  setPaletaAbierta: (abierta) => set({ paletaAbierta: abierta }),
  setTheme: (theme) => {
    applyTheme(theme);
    localStorage.setItem(THEME_KEY, theme);
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  toast: (message, type = 'info') => {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

/** Atajo para avisar desde fuera de componentes (mutaciones). */
export const notify = (message: string, type: NotificationType = 'info') =>
  useUIStore.getState().toast(message, type);
