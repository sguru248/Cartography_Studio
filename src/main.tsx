import { createRoot } from 'react-dom/client';
import '@fontsource/libre-caslon-display/latin.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import './ui/styles.css';
import { App } from './ui/App';
import { store } from './ui/store';

if ((window as any).__test) (window as any).store = store;
createRoot(document.getElementById('root')!).render(<App />);
