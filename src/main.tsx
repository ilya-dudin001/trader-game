import React from 'react';
import { createRoot } from 'react-dom/client';
import { game } from './game/engine';
import { App } from './ui/App';
import './styles.css';

function start() {
  game.advance();
  setInterval(() => game.advance(), 1000);
  // На iPhone вкладка «засыпает» в фоне: при возвращении догоняем время и сохраняемся при уходе.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.save();
    else game.advance();
  });
  window.addEventListener('pagehide', () => game.save());
  createRoot(document.getElementById('root')!).render(<App />);
}

start();
