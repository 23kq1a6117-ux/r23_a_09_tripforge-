// Compiles ../app-files/src/core/*.ts to CommonJS in ./.out so the tests can run under plain Node (no React Native needed).
const fs = require('fs'), path = require('path');
let ts; try { ts = require('typescript'); } catch (e) { ts = require(process.env.TS_PATH || '/opt/npm-tools/node_modules/typescript'); }
const src = path.join(__dirname, '..', 'app-files', 'src', 'core'), out = path.join(__dirname, '.out');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(src).filter((f) => f.endsWith('.ts'))) {
  const r = ts.transpileModule(fs.readFileSync(path.join(src, f), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  fs.writeFileSync(path.join(out, f.replace(/\.ts$/, '.js')), r.outputText);
}
console.log('core compiled to', out);
