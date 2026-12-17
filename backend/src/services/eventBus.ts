import { EventEmitter } from 'node:events';

export interface LeaderboardEvent {
  type: 'solve' | 'hint' | 'score_adjust' | 'announcement';
  timestamp: string;
}

class RavenEventBus extends EventEmitter {
  emitUpdate(type: LeaderboardEvent['type']) {
    this.emit('update', {
      type,
      timestamp: new Date().toISOString(),
    } satisfies LeaderboardEvent);
  }
}

export const eventBus = new RavenEventBus();
eventBus.setMaxListeners(500);
