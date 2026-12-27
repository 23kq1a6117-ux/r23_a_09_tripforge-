import { Cache } from './cache';
import { PlanContext } from './context';
import { Env, ToolDef } from './tools';
import { stable, uid } from './util';

export class ToolError extends Error {}

/** The only path agents use to reach external data: cache + logging + live events (MCP-style tool calls). */
export class ToolGateway {
  constructor(private tools: ToolDef[], private env: Env, private cache: Cache) {}

  async call(ctx: PlanContext, agent: string, name: string, args: any, opts: { fresh?: boolean } = {}): Promise<any> {
    const tool = this.tools.find((t) => t.name === name);
    if (!tool) throw new ToolError(`Unknown tool ${name}`);
    const key = `${name}:${stable(args)}`;
    const t0 = Date.now();
    const base = { callId: uid(), agent, tool: name, args, ts: t0 };
    if (!opts.fresh) {
      const hit = await this.cache.get(key);
      if (hit) {
        ctx.toolLog.push({ ...base, status: 'ok', cacheHit: true, ageMs: Date.now() - hit.storedAt, latencyMs: Date.now() - t0, result: hit.value });
        ctx.emit('tool_call', agent, `${name} (cached)`, { tool: name, cacheHit: true });
        return hit.value;
      }
    }
    ctx.emit('tool_call_start', agent, `Calling ${name}...`, { tool: name });
    try {
      const result = await tool.handler(args, this.env);
      await this.cache.set(key, result, tool.ttlMs);
      ctx.toolLog.push({ ...base, status: 'ok', cacheHit: false, ageMs: 0, latencyMs: Date.now() - t0, result });
      ctx.emit('tool_call', agent, `${name} done (${Date.now() - t0} ms)`, { tool: name, cacheHit: false });
      return result;
    } catch (e: any) {
      const msg = String(e?.message || e);
      ctx.toolLog.push({ ...base, status: 'error', error: msg, cacheHit: false, ageMs: 0, latencyMs: Date.now() - t0 });
      ctx.emit('tool_error', agent, `${name} failed: ${msg}`, { tool: name });
      throw new ToolError(msg);
    }
  }
}
