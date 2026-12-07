import { useEffect } from 'react';

/** Mientras se imprime: tema claro y `titulo` como título del documento (es el nombre que el navegador propone para el PDF). */
export function useImpresion(titulo: string) {
  useEffect(() => {
    let previo: { tema: string; titulo: string } | null = null;
    const antes = () => {
      previo ??= { tema: document.documentElement.getAttribute('data-theme') ?? 'dark', titulo: document.title };
      document.documentElement.setAttribute('data-theme', 'light');
      document.title = titulo;
    };
    const despues = () => {
      if (!previo) return;
      document.documentElement.setAttribute('data-theme', previo.tema);
      document.title = previo.titulo;
      previo = null;
    };
    window.addEventListener('beforeprint', antes);
    window.addEventListener('afterprint', despues);
    return () => {
      despues();
      window.removeEventListener('beforeprint', antes);
      window.removeEventListener('afterprint', despues);
    };
  }, [titulo]);
}
