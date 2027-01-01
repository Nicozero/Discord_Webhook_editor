import { readFileSync, writeFileSync } from 'node:fs';

function revisionHash(value) {
  let hash = 14695981039346656037n;
  for (let i = 0; i < value.length; i++) {
    hash ^= BigInt(value.charCodeAt(i));
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return hash.toString(16).padStart(16, '0');
}

const template = readFileSync('src/template.html', 'utf8');
const css = readFileSync('src/styles.css', 'utf8');
const jsFiles = [
  'src/js/00-bootstrap.js',
  'src/js/10-state.js',
  'src/js/20-navigation.js',
  'src/js/30-modals-auth.js',
  'src/js/40-rendering.js',
  'src/js/50-cache-composer.js',
  'src/js/60-files-emoji.js',
  'src/js/70-messaging.js',
  'src/js/80-bot-chat-v2.js',
  'src/js/85-bot-chat.js',
  'src/js/90-gateway-live.js'
];
const js = jsFiles.map(path => readFileSync(path, 'utf8')).join('');
if (!template.includes('<!-- INLINE_STYLES -->') || !template.includes('<!-- INLINE_SCRIPT -->')) {
  throw new Error('Build template placeholders are missing.');
}
if (!template.includes('<!-- BUILD_VERSION -->')) throw new Error('Build version placeholder is missing.');
const buildVersion = '2027.01.02.' + revisionHash(template + '\0' + css + '\0' + js);
const stampedTemplate = template.replaceAll('<!-- BUILD_VERSION -->', buildVersion);
const output = stampedTemplate
  .replace('\n<!-- INLINE_STYLES -->\n', () => css)
  .replace('\n<!-- INLINE_SCRIPT -->\n', () => js);
if (process.argv.includes('--check')) {
  const current = readFileSync('index.html', 'utf8');
  if (current !== output) throw new Error('index.html is out of date. Run npm run build and commit the result.');
  console.log('Standalone index.html matches the source files.');
} else {
  writeFileSync('index.html', output);
  console.log('Built standalone index.html.');
}
