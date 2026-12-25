// Côté MotionLab : reçoit les demandes du connecteur Claude par un canal local protégé par une clé,
// et fabrique le fichier d'installation du connecteur (.mcpb, une archive zip).
import { createServer } from 'node:net';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { deflateRawSync, crc32 } from 'node:zlib';
import { join } from 'node:path';
import { TOOLS, CONNECTOR } from './tools.mjs';

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Ouvre le canal. `run(tool, args)` exécute la commande dans l'éditeur. */
export async function openBridge({ dir, app, args, run, onCall = () => {} }) {
  const token = randomBytes(32).toString('hex'), name = 'motionlab-' + randomBytes(8).toString('hex');
  const pipe = process.platform === 'win32' ? '\\\\.\\pipe\\' + name : join(dir, 'claude.sock');
  if (process.platform !== 'win32') await rm(pipe, { force: true });
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    let data = '', done = false;
    socket.setEncoding('utf8');
    socket.setTimeout(10000, () => { if (!done) socket.destroy(); });
    socket.on('error', () => {});
    socket.on('data', async (part) => {
      if (done) return;
      data += part;
      if (data.length > 8e6) return socket.destroy();
      if (!data.includes('\n')) return;
      done = true;
      let reply;
      try {
        const m = JSON.parse(data);
        if (!same(m.token, token)) return socket.destroy();
        if (!TOOLS.some((t) => t.name === m.tool)) throw Error('Commande inconnue');
        onCall(String(m.version || ''));
        reply = await run(m.tool, m.args && typeof m.args === 'object' ? m.args : {});
      } catch (e) { reply = { erreur: e.message }; }
      socket.end(JSON.stringify(reply));
    });
  });
  await new Promise((ok, ko) => { server.once('error', ko); server.listen(pipe, ok); });
  await writeFile(join(dir, 'claude-bridge.json'), JSON.stringify({ pipe, token, app, args }), { mode: 0o600 });
  return { close: () => server.close(), pipe };
}

/** Archive zip minimale : [[nom, contenu]]. */
export function zip(files) {
  const parts = [], index = [];
  let offset = 0;
  for (const [name, content] of files) {
    const raw = Buffer.from(content), packed = deflateRawSync(raw), title = Buffer.from(name), head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(0x800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0x21, 8);
    head.writeUInt32LE(crc32(raw), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(raw.length, 18); head.writeUInt16LE(title.length, 22);
    parts.push(Buffer.from('504b0304', 'hex'), head, title, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from('504b01021400', 'hex'), head, tail.subarray(0, 14), title);
    offset += 30 + title.length + packed.length;
  }
  const directory = Buffer.concat(index), last = Buffer.alloc(22);
  last.writeUInt32LE(0x06054b50, 0); last.writeUInt16LE(files.length, 8); last.writeUInt16LE(files.length, 10); last.writeUInt32LE(directory.length, 12); last.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, last]);
}

export async function connectorFile({ version = CONNECTOR, bridge, icon }) {
  const read = (f) => readFile(join(import.meta.dirname, f));
  const manifest = {
    manifest_version: '0.3', name: 'motionlab', display_name: 'MotionLab', version,
    description: 'Claude monte tes vidéos directement sur la timeline de MotionLab.',
    long_description: 'Dépose tes médias dans MotionLab et demande à Claude de monter la vidéo : dérush, rythme, motion design, sous-titres et musique. Claude reçoit des images réduites de tes médias et le texte des paroles. Tes fichiers restent sur ton ordinateur.',
    author: { name: 'MotionLab' }, icon: 'icon.png',
    server: { type: 'node', entry_point: 'server.mjs', mcp_config: { command: 'node', args: ['${__dirname}/server.mjs'], env: { MOTIONLAB_BRIDGE: bridge, MOTIONLAB_VERSION: version } } },
    tools: TOOLS.map(({ name, description }) => ({ name, description })),
    compatibility: { platforms: ['win32', 'darwin'], runtimes: { node: '>=18.0.0' } },
  };
  return zip([['manifest.json', JSON.stringify(manifest, null, 2)], ['server.mjs', await read('server.mjs')], ['tools.mjs', await read('tools.mjs')], ['icon.png', await readFile(icon)]]);
}
