import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import ExtensionGuide from './ExtensionGuide';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
const Review = lazy(() => import('./Review'));
// The catalog and air-cleaner test bench is only bundled in local preview builds.
const Checker = import.meta.env.MODE === 'review' ? lazy(() => import('./App')) : null;
const localCheck = location.pathname === '/check' && location.origin === 'http://127.0.0.1:8791';
createRoot(root).render(<StrictMode>
  <Suspense fallback={null}>
    {location.pathname === '/review' ? <Review /> : Checker && localCheck ? <Checker /> : <ExtensionGuide />}
  </Suspense>
</StrictMode>);
