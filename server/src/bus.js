// In-process event bus (auth / library / streaming -> WebSocket broadcasts).
import { EventEmitter } from 'node:events';
export const bus = new EventEmitter();
bus.setMaxListeners(50);
