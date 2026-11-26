import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { InkProvider } from '@/lib/ink/react';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InkProvider textures patterns>
      <App />
    </InkProvider>
  </StrictMode>
);
