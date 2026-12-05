import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ConfirmDialog } from './ui/Confirm';
import './ui/styles.css';
import { useGame } from './store';
import { installAudio } from './audio';
import { loadLocalBalance } from './dev/balance';
import { useOnline } from './online/session';
import { useCampaign } from './campaign/campaign';
import { useTutorial } from './tutorial/tutorial';
import { LESSONS, at } from './tutorial/lessons';

loadLocalBalance();

// Debug/automation hook (dev only).
if (import.meta.env.DEV) Object.assign(window as object, { __game: useGame, __online: useOnline, __tutorial: { useTutorial, LESSONS, at }, __campaign: { useCampaign } });
// dev only: render a Track offline (scripts and listening checks)
if (import.meta.env.DEV) void import('./audio/music').then((m) => import('./audio/tracks').then((t) => Object.assign(window as object, { __music: { renderTrack: m.renderTrack, TRACKS: t.TRACKS } })));

installAudio();

// the confirm question sits above every screen
createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <ConfirmDialog />
  </>,
);
