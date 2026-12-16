import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProtectedRoute, RequireAccess } from '@/components/layout/RouteGuards';
import { ToastHost } from '@/components/ui';
import Login from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';

// Pantallas pesadas (markdown, calendario, tablero): se descargan al entrar en ellas.
const Diseno = lazy(() => import('@/pages/Diseno'));
const Audiovisual = lazy(() => import('@/pages/Audiovisual'));
const Redes = lazy(() => import('@/pages/Redes'));
const Calendario = lazy(() => import('@/pages/Calendario'));
const Marketing = lazy(() => import('@/pages/Marketing'));
const RRHH = lazy(() => import('@/pages/RRHH'));
const CRM = lazy(() => import('@/pages/CRM'));
const Sistemas = lazy(() => import('@/pages/Sistemas'));
const Seo = lazy(() => import('@/pages/Seo'));
const Permisos = lazy(() => import('@/pages/Permisos'));
const MiJornada = lazy(() => import('@/pages/MiJornada'));
const MiEspacio = lazy(() => import('@/pages/MiEspacio'));
const Jornadas = lazy(() => import('@/pages/Jornadas'));
const Informes = lazy(() => import('@/pages/Informes'));

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route
            path="diseno"
            element={
              <RequireAccess rule={{ modulo: 'DISENO' }}>
                <Diseno />
              </RequireAccess>
            }
          />
          <Route
            path="audiovisual"
            element={
              <RequireAccess rule={{ modulo: 'AUDIOVISUAL' }}>
                <Audiovisual />
              </RequireAccess>
            }
          />
          <Route
            path="redes"
            element={
              <RequireAccess rule={{ modulo: 'REDES_SOCIALES' }}>
                <Redes />
              </RequireAccess>
            }
          />
          <Route
            path="calendario"
            element={
              <RequireAccess rule={{ modulo: 'CALENDARIO' }}>
                <Calendario />
              </RequireAccess>
            }
          />
          <Route
            path="marketing"
            element={
              <RequireAccess rule={{ modulo: 'MARKETING' }}>
                <Marketing />
              </RequireAccess>
            }
          />
          <Route
            path="rrhh"
            element={
              <RequireAccess rule={{ modulo: 'RRHH' }}>
                <RRHH />
              </RequireAccess>
            }
          />
          <Route path="mi-espacio" element={<MiEspacio />} />
          <Route
            path="mi-jornada"
            element={
              <RequireAccess rule={{ noCeo: true }}>
                <MiJornada />
              </RequireAccess>
            }
          />
          <Route
            path="admin/informes"
            element={
              <RequireAccess rule={{ ceoOnly: true }}>
                <Informes />
              </RequireAccess>
            }
          />
          <Route
            path="admin/jornadas"
            element={
              <RequireAccess rule={{ ceoOnly: true }}>
                <Jornadas />
              </RequireAccess>
            }
          />
          <Route
            path="admin/permisos"
            element={
              <RequireAccess rule={{ ceoOnly: true }}>
                <Permisos />
              </RequireAccess>
            }
          />

          <Route
            path="crm"
            element={
              <RequireAccess rule={{ modulo: 'VENTAS' }}>
                <CRM />
              </RequireAccess>
            }
          />
          <Route
            path="sistemas"
            element={
              <RequireAccess rule={{ modulo: 'SISTEMAS' }}>
                <Sistemas />
              </RequireAccess>
            }
          />
          <Route
            path="seo"
            element={
              <RequireAccess rule={{ modulo: 'SEO' }}>
                <Seo />
              </RequireAccess>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastHost />
    </>
  );
}
