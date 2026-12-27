import '@fontsource-variable/inter/opsz.css';
import '@fontsource-variable/jetbrains-mono';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DirectionProvider } from '@/components/foundations/direction/direction';
import { App } from './App';
import { windowName } from './api';
import { Capture } from './Capture';
import './lib/settings';
import './styles.css';

// a file dropped in the wrong place would replace the whole app
window.addEventListener('dragover', (event) => event.dataTransfer?.types.includes('Files') && event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DirectionProvider locale="en-US">{windowName() === 'capture' ? <Capture /> : <App />}</DirectionProvider>
  </StrictMode>,
);
