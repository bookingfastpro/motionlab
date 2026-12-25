// Connecteur MCP lancé par Claude Desktop. Il relaie les demandes à MotionLab, sur cet ordinateur uniquement.
import { createInterface } from 'node:readline';
import { connect } from 'node:net';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { TOOLS, INSTRUCTIONS, PROMPT } from './tools.mjs';

const VERSION = process.env.MOTIONLAB_VERSION || '0';
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const info = async () => JSON.parse(await readFile(process.env.MOTIONLAB_BRIDGE, 'utf8'));

function ask({ pipe, token }, tool, args) {
  return new Promise((resolve, reject) => {
    const socket = connect(pipe);
    let data = '', open = false;
    socket.setEncoding('utf8');
    socket.on('connect', () => { open = true; socket.write(JSON.stringify({ token, tool, args, version: VERSION }) + '\n'); });
    socket.on('data', (part) => { data += part; });
    socket.on('error', (e) => reject(Object.assign(e, { offline: !open })));
    socket.on('close', () => { try { resolve(JSON.parse(data)); } catch { reject(Error('MotionLab s’est fermé pendant la demande.')); } });
  });
}

async function call(tool, args) {
  let target;
  try { target = await info(); } catch { throw Error('Ouvre MotionLab une première fois, puis réessaie.'); }
  try { return await ask(target, tool, args); } catch (e) { if (!e.offline) throw e; }
  // MotionLab est fermé : on l'ouvre
  if (!target.app || !existsSync(target.app)) throw Error('MotionLab est fermé. Demande à l’utilisateur de l’ouvrir, puis réessaie.');
  spawn(target.app, target.args || [], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  for (let i = 0; i < 40; i++) {
    await wait(750);
    try { return await ask(await info(), tool, args); } catch (e) { if (!e.offline && !(e instanceof SyntaxError)) throw e; }
  }
  throw Error('MotionLab ne répond pas. Demande à l’utilisateur de l’ouvrir, puis réessaie.');
}

async function answer({ method, params = {} }) {
  switch (method) {
    case 'initialize': return {
      protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
      capabilities: { tools: {}, prompts: {} }, serverInfo: { name: 'motionlab', title: 'MotionLab', version: VERSION }, instructions: INSTRUCTIONS };
    case 'ping': return {};
    case 'tools/list': return { tools: TOOLS };
    case 'prompts/list': return { prompts: [{ name: 'monter_ma_video', title: 'Monter ma vidéo', description: 'Montage automatique des médias du projet', arguments: [{ name: 'consignes', description: 'Sujet, durée, ton…', required: false }] }] };
    case 'prompts/get': return { messages: [{ role: 'user', content: { type: 'text', text: PROMPT + (params.arguments?.consignes ? `\n\nMes consignes : ${params.arguments.consignes}` : '') } }] };
    case 'tools/call': {
      if (!TOOLS.some((t) => t.name === params.name)) throw Object.assign(Error('Outil inconnu'), { code: -32602 });
      try {
        const r = await call(params.name, params.arguments || {});
        return { isError: !!r.erreur, content: [{ type: 'text', text: r.erreur || r.texte }, ...(r.images || []).map((data) => ({ type: 'image', data, mimeType: 'image/jpeg' }))] };
      } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; }
    }
    default: throw Object.assign(Error('Méthode inconnue'), { code: -32601 });
  }
}

const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
let pending = 0, closed = false;
const leave = () => { if (closed && !pending) process.exit(0); };
createInterface({ input: process.stdin }).on('line', async (line) => {
  let m;
  try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'JSON invalide' } }); }
  if (m?.id == null || !m.method) return; // notification
  pending++;
  try { send({ id: m.id, result: await answer(m) }); } catch (e) { send({ id: m.id, error: { code: e.code || -32603, message: e.message } }); }
  pending--; leave();
}).on('close', () => { closed = true; leave(); });
