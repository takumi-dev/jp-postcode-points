// Generate a dependency-free classic script from the same public ES module.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const read = (path) => readFileSync(path, 'utf8');
const { version } = JSON.parse(read('package.json'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Unsupported release version');
const names = [];
const code = read('dist/index.js').replace(/^export (const|function|class) ([a-zA-Z_]\w*)/gm, (_, kind, name) => {
  names.push(name);
  return kind + ' ' + name;
});
if (/^(?:import|export)\s/m.test(code)) throw Error('Unsupported module syntax');
if (/<\/script/i.test(code) || new Set(names).size !== names.length) throw Error('Unsafe script or duplicate export');
const header = '/*! jp-postcode-points v' + version + '\n' + (read('LICENSE') + '\n' + read('NOTICE.md')).replaceAll('*/', '* /') + ' */\n';
const script = header + '(() => {\n  "use strict";\n' + code + '\n  globalThis.JpPostcodePoints = Object.freeze({' + names.join(', ') + '});\n})();\n';
writeFileSync('dist/browser.js', script);
writeFileSync('dist/browser.d.ts', "declare global { var JpPostcodePoints: typeof import('./index.js'); }\nexport {};\n");
mkdirSync('docs/v' + version, { recursive: true });
writeFileSync('docs/v' + version + '/jp-postcode-points.js', script);
