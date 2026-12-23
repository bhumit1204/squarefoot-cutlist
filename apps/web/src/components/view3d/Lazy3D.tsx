import { lazy, Suspense } from 'react';
import type { View3DProps } from './View3D';
import './View3D.css';

const View3D = lazy(() => import('./View3D'));

/** The 3D view. Loads the 3D library the first time one is shown. */
export function Lazy3D(props: View3DProps) {
  return (
    <Suspense fallback={<p className="view-3d__failed" role="status">Loading 3D…</p>}>
      <View3D {...props} />
    </Suspense>
  );
}
