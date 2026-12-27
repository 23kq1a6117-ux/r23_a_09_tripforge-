// Offline sanity checks for the React Native files (no RN installed here): TSX syntax + every relative import resolves + imported names exist.
const ts = require('/opt/npm-tools/node_modules/typescript'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'app-files'); let bad = 0;
const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) && files.push(p); } })(root);
const exportsOf = (file) => { const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2020, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS); const names = new Set(); let star = [];
  src.forEachChild((n) => { const mod = n.modifiers && n.modifiers.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isExportDeclaration(n)) { if (!n.exportClause && n.moduleSpecifier) star.push(n.moduleSpecifier.text); else if (n.exportClause) n.exportClause.elements.forEach((e) => names.add(e.name.text)); }
    else if (mod) { if (ts.isVariableStatement(n)) n.declarationList.declarations.forEach((d) => names.add(d.name.text)); else if (n.name) names.add(n.name.text); if (n.modifiers.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) names.add('default'); } });
  return { names, star }; };
const resolve = (from, spec) => { const b = path.resolve(path.dirname(from), spec); return ['.ts', '.tsx', '/index.ts', ''].map((e) => b + e).find((p) => fs.existsSync(p) && fs.statSync(p).isFile()); };
const allNames = (file, seen = new Set()) => { if (seen.has(file)) return new Set(); seen.add(file); const { names, star } = exportsOf(file); star.forEach((s) => { const r = resolve(file, s); if (r) allNames(r, seen).forEach((n) => names.add(n)); }); return names; };
for (const f of files) {
  const out = ts.transpileModule(fs.readFileSync(f, 'utf8'), { reportDiagnostics: true, fileName: f, compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS } });
  for (const d of out.diagnostics || []) { bad++; console.log('SYNTAX', path.relative(root, f), ts.flattenDiagnosticMessageText(d.messageText, '\n')); }
  const src = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.ES2020, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  src.forEachChild((n) => { if (!ts.isImportDeclaration(n) || !n.moduleSpecifier.text.startsWith('.')) return;
    const r = resolve(f, n.moduleSpecifier.text); if (!r) { bad++; console.log('MISSING FILE', path.relative(root, f), n.moduleSpecifier.text); return; }
    const have = allNames(r), c = n.importClause; if (!c) return;
    if (c.name && !have.has('default')) { bad++; console.log('NO DEFAULT EXPORT', path.relative(root, f), n.moduleSpecifier.text); }
    if (c.namedBindings && ts.isNamedImports(c.namedBindings)) c.namedBindings.elements.forEach((e) => { const nm = (e.propertyName || e.name).text; if (!have.has(nm)) { bad++; console.log('MISSING EXPORT', path.relative(root, f), nm, 'from', n.moduleSpecifier.text); } }); });
}
console.log(`${files.length} files checked, ${bad} problem(s)`); process.exit(bad ? 1 : 0);
