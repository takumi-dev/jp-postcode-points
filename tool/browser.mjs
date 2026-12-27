// Generate a dependency-free classic script from the same public ES module.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { examplePoints } from './fixtures.mjs';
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


// Generate the same practical form in CDN and offline variants.
const template = read('tool/browser.html');
const cdnUrl = 'https://cdn.jsdelivr.net/npm/jp-postcode-points@' + version + '/dist/browser.js';
const integrity = 'sha384-' + createHash('sha384').update(script).digest('base64');
const variants = [
  {file:'browser.html', url:'v' + version + '/jp-postcode-points.js', integrity:'', mode:'オフライン版', note:'同梱のバージョン固定JavaScriptで動作します。', alternate:'browser-cdn.html', alternateLabel:'実際のCDN版を開く'},
  {file:'browser-cdn.html', url:cdnUrl, integrity:'integrity="' + integrity + '" crossorigin="anonymous"', mode:'CDN版', note:'jsDelivrからnpmのバージョン固定JavaScriptを読み込みます。', alternate:'browser.html', alternateLabel:'オフライン版を開く'},
];
for (const v of variants) {
  const values = {SCRIPT_URL:v.url, INTEGRITY:v.integrity, MODE:v.mode, MODE_NOTE:v.note, ALTERNATE:v.alternate, ALTERNATE_LABEL:v.alternateLabel, VERSION:version, POINTS:JSON.stringify(examplePoints).replaceAll('<', '\\u003c')};
  const page = template.replace(/__([A-Z_]+)__/g, (token, key) => {
    if (!(key in values)) throw Error('Unknown template token ' + token);
    return values[key];
  });
  writeFileSync('docs/' + v.file, page);
}
