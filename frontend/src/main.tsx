import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@shradsoft/ui/styles.css';
import './theme.css';
import './legacy.css';
import './add.css';
import './shelf.css';
import './filters.css';
import './detail.css';
import './wishlist.css';
import './stats.css';
import './activity.css';
import './consoles.css';
import './models.css';
import './states.css';
import './photoImport.css';
import './rawgLink.css';
import './fab.css';
import './settings.css';
import './igdb.css';
import './motion.css';
import './obsidian.css';
import './navigation.css';
import './access.css';
import './library.css';
import './game.css';
import './hardware.css';
import './virtual.css';
import './a11y.css';
import './offline.css';
import { UpdatePrompt } from './components/UpdatePrompt';

createRoot(document.getElementById('root')!).render(
  <>
    <StrictMode><App /></StrictMode>
    <UpdatePrompt />
  </>,
);
