"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolGateway = exports.ToolError = void 0;
const util_1 = require("./util");
class ToolError extends Error {
}
exports.ToolError = ToolError;
/** The only path agents use to reach external data: cache + logging + live events (MCP-style tool calls). */
class ToolGateway {
    constructor(tools, env, cache) {
        this.tools = tools;
        this.env = env;
        this.cache = cache;
    }
    async call(ctx, agent, name, args, opts = {}) {
        const tool = this.tools.find((t) => t.name === name);
        if (!tool)
            throw new ToolError(`Unknown tool ${name}`);
        const key = `${name}:${(0, util_1.stable)(args)}`;
        const t0 = Date.now();
        const base = { callId: (0, util_1.uid)(), agent, tool: name, args, ts: t0 };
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
        }
        catch (e) {
            const msg = String(e?.message || e);
            ctx.toolLog.push({ ...base, status: 'error', error: msg, cacheHit: false, ageMs: 0, latencyMs: Date.now() - t0 });
            ctx.emit('tool_error', agent, `${name} failed: ${msg}`, { tool: name });
            throw new ToolError(msg);
        }
    }
}
exports.ToolGateway = ToolGateway;
