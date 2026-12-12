'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { rollup } = require('rollup');
const { parseAst } = require('rollup/parseAst');
const files = require('./runtime-files.json');
const rendererEntries = require('./renderer-entries.json');

const project = path.resolve(__dirname, '..');
const source = path.join(project, 'src');
const output = path.join(project, 'app');
const names = new Map(Object.entries(files).map(([name, file]) => [file, name]));
const read = file => fs.readFileSync(path.join(source, file), 'utf8');

function dependency(file, request) {
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), request));
  if (target === '../package.json') return target;
  const name = names.get(target) || (target.startsWith('assets/') && target);
  if (!name || !fs.existsSync(path.join(source, target))) {
    throw new Error(`Unpublished dependency in ${file}: ${request}`);
  }
  return name;
}

function compileModule(file, visit = () => {}) {
  const code = read(file);
  const edits = [];
  function scan(node) {
    if (!node || typeof node !== 'object') return;
    let literal = null;
    if (node.type === 'CallExpression') {
      const callee = node.callee;
      const direct = callee.type === 'Identifier' && callee.name === 'require';
      const resolve = callee.type === 'MemberExpression' && callee.object.name === 'require' &&
        !callee.computed && callee.property.name === 'resolve';
      if (direct || resolve) literal = node.arguments[0];
    } else if (node.type === 'ImportDeclaration') {
      literal = node.source;
    }
    if (literal?.type === 'Literal' && typeof literal.value === 'string' && /^\.{1,2}\//.test(literal.value)) {
      const name = dependency(file, literal.value);
      visit(name);
      edits.push([literal.start + 1, literal.end - 1, name.startsWith('.') ? name : './' + name]);
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.forEach(scan);
      else if (child?.type) scan(child);
    }
  }
  scan(parseAst(code, { allowReturnOutsideFunction: true }));
  let linked = code;
  for (const [start, end, name] of edits.reverse()) {
    linked = linked.slice(0, start) + name + linked.slice(end);
  }
  return linked;
}

function expandTemplate(file, ancestors = []) {
  if (ancestors.includes(file)) throw new Error('Recursive template include: ' + file);
  return read(file).replace(/\{\{include ([\w./-]+)\}\}/g, (_match, child) => {
    return expandTemplate(child, [...ancestors, file]).trimEnd();
  });
}

// Both platforms publish the same domain rules. Only randomUUID needs a browser adapter.
function mobileGuard() {
  const modules = new Map();
  function include(name, file = files[name]) {
    if (modules.has(name)) return;
    modules.set(name, '');
    modules.set(name, compileModule(file, child => include(child)));
  }
  include('validate-offline.cjs', 'mobile/validate-offline.cjs');
  let bundle = "(function(root) {\n'use strict';\nconst factories = Object.create(null);\n";
  for (const [name, code] of modules) {
    bundle += `factories[${JSON.stringify(name)}] = function(module, exports, require) {\n${code}\n};\n`;
  }
  return bundle + `
const cache = new Map();
function load(request) {
  if (request === 'node:crypto') return { randomUUID: () => root.crypto.randomUUID() };
  const name = request.replace(/^\\.\\//, '');
  if (cache.has(name)) return cache.get(name).exports;
  if (!factories[name]) throw new Error('Unsupported offline dependency: ' + name);
  const record = { exports: {} };
  cache.set(name, record);
  factories[name](record, record.exports, load);
  return record.exports;
}
root.LocalGuard700 = load('validate-offline.cjs');
if (typeof module === 'object') module.exports = root.LocalGuard700;
})(globalThis);
`;
}

async function assemble() {
  const compiled = new Map();
  for (const [name, file] of Object.entries(files)) {
    compiled.set(name, /\.(?:js|cjs)$/.test(file) ? compileModule(file) : read(file));
  }
  for (const [name, entry] of Object.entries(rendererEntries)) {
    const bundle = await rollup({
      input: path.join(source, entry),
      treeshake: false,
      onwarn(warning, warn) {
        // Feature modules reference each other's event handlers, invoked after installation.
        if (warning.code !== 'CIRCULAR_DEPENDENCY') warn(warning);
      }
    });
    try {
      const result = await bundle.generate({ format: 'iife', indent: false });
      compiled.set(name, result.output[0].code);
    } finally { await bundle.close(); }
  }
  compiled.set('index.html', expandTemplate('renderer/index.template.html'));
  compiled.set('local-guard-700.js', mobileGuard());

  // Resolve every startup resource before updating the runnable tree.
  for (const [, name] of compiled.get('index.html').matchAll(/<(?:script\s+src|link\s+[^>]*?href)="([\w./-]+)"/g)) {
    if (!compiled.has(name) && !fs.existsSync(path.join(source, name))) throw new Error('Missing startup asset: ' + name);
  }
  const staging = fs.mkdtempSync(path.join(project, '.app-build-'));
  const next = path.join(staging, 'next');
  const previous = path.join(staging, 'previous');
  let keepStaging = false;
  try {
    fs.mkdirSync(next);
    fs.cpSync(path.join(source, 'assets'), path.join(next, 'assets'), { recursive: true });
    for (const [name, code] of compiled) {
      const target = path.join(next, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, code);
    }
    if (fs.existsSync(output)) fs.renameSync(output, previous);
    try {
      fs.renameSync(next, output);
    } catch (error) {
      if (fs.existsSync(previous)) {
        try { fs.renameSync(previous, output); }
        catch (restoreError) {
          keepStaging = true;
          throw new AggregateError([error, restoreError], `Previous app preserved at ${previous}`);
        }
      }
      throw error;
    }
  } finally {
    if (!keepStaging) fs.rmSync(staging, { recursive: true, force: true });
  }

}

module.exports = { assemble };
if (require.main === module) assemble().catch(error => { console.error(error); process.exitCode = 1; });
