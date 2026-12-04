import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AuthProvider } from '@/hooks/useAuth';
import { SinConexion } from '@/components/layout/SinConexion';
import App from './App';
import './styles/index.css';

// Un build de producción sin conexión a Supabase NO cae en modo demo (parecería un sitio operativo con datos falsos).
// Para publicar la demo a propósito: variable VITE_ALLOW_DEMO=true en el build. En desarrollo (npm run dev) la demo sigue igual.
const sinConexion = import.meta.env.PROD && !isSupabaseConfigured && import.meta.env.VITE_ALLOW_DEMO !== 'true';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {sinConexion ? (
      <SinConexion />
    ) : (
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    )}
  </StrictMode>,
);
