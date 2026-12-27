import { EmitFn, PlanEvent, Settings, TripRequest, ToolLogEntry } from './types';
import type { ToolGateway } from './gateway';

export class SharedMemory {
  private data: Record<string, any> = {};
  history: { t: number; agent: string; key: string }[] = [];
  write(agent: string, key: string, value: any) { this.data[key] = value; this.history.push({ t: Date.now(), agent, key }); }
  read<T = any>(key: string): T | undefined { return this.data[key]; }
}

export interface PlanContext {
  planId: string; request: TripRequest; settings: Settings; memory: SharedMemory; toolLog: ToolLogEntry[]; gateway: ToolGateway;
  fxPerInr: number;     // units of the request currency per 1 INR
  fresh: boolean;       // true = bypass the cache for flights and hotels (refresh live prices)
  emit: (type: string, agent: string, message: string, data?: any) => void;
}
export const makeEmit = (fn?: EmitFn) => (type: string, agent: string, message: string, data?: any) => { const ev: PlanEvent = { ts: Date.now(), type, agent, message, data }; fn && fn(ev); };
