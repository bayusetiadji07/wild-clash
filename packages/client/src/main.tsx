import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import { createRoot } from 'react-dom/client';
import { actions } from './app.ts';
import { audio } from './game/audio.ts';
import { holdLandscape } from './game/screen.ts';
import './styles.css';
import { App } from './ui/App.tsx';

createRoot(document.getElementById('root')!).render(<App />);
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.unlock());
holdLandscape();
void actions.boot(document.getElementById('stage') as HTMLCanvasElement);
