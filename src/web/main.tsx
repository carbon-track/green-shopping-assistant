import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
const ExtensionGuide = lazy(() => import('./ExtensionGuide'));
const Review = lazy(() => import('./Review'));
createRoot(root).render(<StrictMode>
  <Suspense fallback={null}>
    {location.pathname === '/review' ? <Review /> : location.pathname === '/extension' ? <ExtensionGuide /> : <App />}
  </Suspense>
</StrictMode>);
