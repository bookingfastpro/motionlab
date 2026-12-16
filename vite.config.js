// Configuration Vite : ajoute un identifiant de version (commit + date de compilation), affiché dans le
// diagnostic de l'app (5 appuis sur le minuteur) pour savoir quelle version tourne sur l'iPhone.
import { defineConfig } from 'vite';
import { desktopExport } from './scripts/desktopExport.mjs';
import { execSync } from 'node:child_process';

let rev = (process.env.CM_COMMIT || '').slice(0, 7);
if (!rev) {
  try { rev = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { rev = 'local'; }
}
const built = new Date().toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  plugins: [desktopExport()],
  optimizeDeps: { include: ['mediabunny'] },
  server: { watch: { ignored: ['**/mobile/dist/**','**/windows/release/**'] } },
  define: { __BUILD__: JSON.stringify(`${rev} · ${built} UTC`) },
});
