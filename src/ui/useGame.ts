import { useSyncExternalStore } from 'react';
import { game } from '../game/engine';

/** Подписка компонента на изменения игры. */
export function useGame() {
  useSyncExternalStore(game.subscribe, game.getVersion);
  return game.state;
}
