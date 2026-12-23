import { useEffect } from 'react';
import { AppLayout } from './components/AppLayout';
import { useCurrentPage } from './routes';
import { useSession } from './state/SessionContext';

export function App() {
  const { isOwner } = useSession();
  const { id, title, component: CurrentPage } = useCurrentPage(isOwner);

  useEffect(() => {
    document.title = `${title} | SquareFoot Innovations`;
  }, [title]);

  return (
    <AppLayout page={id}>
      <CurrentPage />
    </AppLayout>
  );
}
