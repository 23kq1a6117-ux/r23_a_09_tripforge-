"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeEmit = exports.SharedMemory = void 0;
class SharedMemory {
    constructor() {
        this.data = {};
        this.history = [];
    }
    write(agent, key, value) { this.data[key] = value; this.history.push({ t: Date.now(), agent, key }); }
    read(key) { return this.data[key]; }
}
exports.SharedMemory = SharedMemory;
const makeEmit = (fn) => (type, agent, message, data) => { const ev = { ts: Date.now(), type, agent, message, data }; fn && fn(ev); };
exports.makeEmit = makeEmit;
