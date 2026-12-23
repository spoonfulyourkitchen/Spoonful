import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..', 'public', 'app');
const shell = path.join(appDir, 'index.html');

if (!fs.existsSync(shell)) {
  console.error('public/app/index.html fehlt – erst den Web-Build kopieren.');
  process.exit(1);
}

const routes = [
  'auth',
  'library',
  'my-recipes',
  'assistant',
  'tracker',
  'shopping-tab',
  'household',
  'dashboard',
  'shopping',
  'theme',
  'settings',
  'admin',
  'recipe',
  'recipe-form',
  'cooking',
  'legal/datenschutz',
  'legal/cookies',
  'legal/agb',
  'legal/impressum',
];

const html = fs.readFileSync(shell);
for (const route of routes) {
  const dir = path.join(appDir, route);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}
console.log(`App-Einstiege geschrieben: ${routes.length}`);
