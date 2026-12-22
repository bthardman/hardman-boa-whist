// Vite plugin: after a build, writes dist/sw.js with the list of files to keep on the device.
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

/** Not needed to run the app: hosting settings, licences, older font formats, and pictures only used when installing. */
const SKIP = /^\/(_headers|sw\.js|fonts\/.*\.(txt|woff)|logo\/logo\.png|icons\/.*-512\.png)$/;

export function saveAppForOffline() {
  let outDir;
  return {
    name: 'save-app-for-offline',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = fs
        .readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
        .map((file) => ['/' + path.relative(outDir, file).split(path.sep).join('/'), file])
        .filter(([url]) => !SKIP.test(url))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        // "/" rather than "/index.html": Cloudflare redirects the latter, and browsers refuse saved redirects.
        .map(([url, file]) => [url === '/index.html' ? '/' : url, createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 10)]);
      const template = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
      fs.writeFileSync(path.join(outDir, 'sw.js'), template.replace('__FILES__', () => JSON.stringify(files)));
    }
  };
}
