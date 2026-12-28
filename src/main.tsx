import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { InkProvider } from '@/lib/ink/react/provider';
import { initCounter } from '@/lib/counter';
import { loadWebFonts } from '@/lib/loadFonts';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InkProvider textures patterns>
      <App />
    </InkProvider>
  </StrictMode>
);

loadWebFonts();
initCounter();
