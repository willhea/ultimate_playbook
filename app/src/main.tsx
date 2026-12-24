import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Recover } from './components/Recover';
import { Compare } from './components/Compare';
import { compareRoute } from './plays/compare';
import './styles.css';

// The comparison page for defender timing is hidden: only its address opens it.
const comparing = compareRoute(window.location.hash);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Recover>{comparing ? <Compare topic={comparing.topic} slug={comparing.slug} /> : <App />}</Recover>
  </StrictMode>,
);
