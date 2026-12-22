import { useEffect } from 'react';
import { AppLayout } from './components/AppLayout';
import { useCurrentPage } from './routes';

export function App() {
  const { id, title, component: CurrentPage } = useCurrentPage();

  useEffect(() => {
    document.title = `${title} | SquareFoot Innovations`;
  }, [title]);

  return (
    <AppLayout page={id}>
      <CurrentPage />
    </AppLayout>
  );
}
