import { useEffect } from 'react';
import { AppLayout } from './components/AppLayout';
import { useCurrentPage, useTitleOf } from './routes';

export function App() {
  const { id, component: CurrentPage } = useCurrentPage();
  const title = useTitleOf()(id);

  useEffect(() => {
    document.title = `${title} | SquareFoot Innovations`;
  }, [title]);

  return (
    <AppLayout page={id}>
      <CurrentPage />
    </AppLayout>
  );
}
