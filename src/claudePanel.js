// Fenêtre « Montage automatique » : relie MotionLab à Claude Desktop et prépare la demande.
import { STYLES, TYPES } from './autoStyles.js';
import { state } from './state.js';
import { icon, toast } from './ui.js';
import { FORMATS } from './projectsettings.js';
import './claudePanel.css';

const bridge = window.motionLabWindows?.claude;
const saved = () => { try { return JSON.parse(localStorage.getItem('ml.claude') || '{}'); } catch { return {}; } };
const usable = () => state.media.filter((m) => !m.gen && !m.soundId && !m.pending);

export function requestText({ type, style, duree, format, notes }) {
  const t = TYPES.find((x) => x.id === type), s = STYLES.find((x) => x.id === style);
  return ['Monte automatiquement ma vidéo dans MotionLab, avec le connecteur MotionLab, à partir des médias que j’ai déposés dans le projet.',
    `Type de vidéo : ${t ? `${t.nom} (${t.id})` : 'à toi de le reconnaître en regardant et en écoutant les médias'}.`,
    `Style : ${s ? `${s.nom} (${s.id})` : 'choisis celui qui donne le plus envie pour ce sujet'}.`,
    `Durée : ${duree ? `environ ${duree} secondes` : 'entre 10 et 60 secondes, selon le contenu'}. Format : ${format}.`,
    notes?.trim() ? `Mes consignes : ${notes.trim()}` : '',
    'Fais le dérush, le montage, les motion designs personnalisés et les sous-titres si quelqu’un parle, puis vérifie le rendu et corrige-le.'].filter(Boolean).join('\n');
}

const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `le ${new Date(t).toLocaleDateString('fr-FR')}`; };

export async function openClaude() {
  if (!bridge || document.querySelector('.claude-dlg')) return;
  const status = await bridge.status(), last = saved(), count = usable().length;
  const linked = !!status.seen, old = linked && status.connector !== status.version;
  const d = document.createElement('dialog');
  d.className = 'claude-dlg';
  d.setAttribute('aria-labelledby', 'cl-title');
  const option = (list, value, first) => `<option value="">${first}</option>` + list.map((x) => `<option value="${x.id}"${x.id === value ? ' selected' : ''}>${x.nom}</option>`).join('');
  d.innerHTML = `
    <header><h2 id="cl-title">Montage automatique</h2><button class="icon-btn" data-close aria-label="Fermer">${icon('close')}</button></header>
    <p class="cl-lead">Claude regarde et écoute tes médias, choisit les meilleurs moments, puis pose le montage sur ta timeline. Tout reste modifiable.</p>
    <section class="cl-link${linked && !old ? ' ok' : ''}">
      <div><b>${old ? 'Connecteur à mettre à jour' : linked ? 'Relié à Claude Desktop' : 'Relie d’abord Claude Desktop'}</b>
        <span>${old ? 'Il a de nouvelles fonctions : réinstalle-le dans Claude.' : linked ? `Dernier échange ${ago(status.seen)}` : 'Une seule fois. Aucune clé API, ton abonnement Claude suffit.'}</span></div>
      <button data-install class="${linked && !old ? '' : 'btn-primary'}">${linked ? 'Réinstaller' : 'Préparer le connecteur'}</button>
      <ol hidden><li>Dans Claude Desktop, ouvre <b>Réglages</b>, puis <b>Extensions</b>.</li>
        <li>Glisse dans cette page le fichier <b>MotionLab pour Claude.mcpb</b> qui vient de s’afficher.</li>
        <li>Clique sur <b>Installer</b>, puis reviens ici.</li></ol>
    </section>
    <form>
      <label>Type de vidéo<select name="type">${option(TYPES, last.type, 'Claude le reconnaît')}</select></label>
      <label>Style<select name="style">${option(STYLES, last.style, 'Claude choisit')}</select></label>
      <label>Durée<select name="duree">${[['', '10 à 60 s, selon le contenu'], ['15', '15 secondes'], ['30', '30 secondes'], ['45', '45 secondes'], ['60', '60 secondes']].map(([v, n]) => `<option value="${v}"${v === last.duree ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Format<select name="format">${FORMATS.map(([id, name]) => `<option value="${id}"${id === state.aspect ? ' selected' : ''}>${name} ${id}</option>`).join('')}</select></label>
      <label class="wide">Consignes (facultatif)<textarea name="notes" rows="3" maxlength="3000" placeholder="Sujet, nom, prix, lien, ton, ce qu’il faut absolument montrer…"></textarea></label>
    </form>
    <p class="cl-note${count ? '' : ' warn'}">${count ? `${count} média${count > 1 ? 's' : ''} dans le projet. Claude en reçoit des images réduites et le texte des paroles ; tes fichiers restent sur cet ordinateur.` : 'Ajoute d’abord tes vidéos, photos ou sons dans le projet.'}</p>
    <footer><button data-copy ${count ? '' : 'disabled'}>Copier la demande</button><button data-go class="btn-primary" ${count ? '' : 'disabled'}>Ouvrir dans Claude</button></footer>`;
  document.body.append(d);
  d.showModal();
  d.onkeydown = (e) => e.stopPropagation();
  d.onclose = () => d.remove();
  const values = () => { const v = Object.fromEntries(new FormData(d.querySelector('form'))); localStorage.setItem('ml.claude', JSON.stringify({ type: v.type, style: v.style, duree: v.duree })); return v; };
  d.querySelector('form').onsubmit = (e) => e.preventDefault();
  d.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-close')) return d.close();
    try {
      if (b.hasAttribute('data-install')) { await bridge.install(); d.querySelector('ol').hidden = false; }
      if (b.hasAttribute('data-copy')) { await navigator.clipboard.writeText(requestText(values())); toast('Demande copiée. Colle-la dans Claude.'); }
      if (b.hasAttribute('data-go')) { await bridge.ask(requestText(values())); d.close(); toast('Claude s’ouvre avec ta demande : envoie-la pour lancer le montage.', 'ok', 6000); }
    } catch (err) { toast(err.message, 'error'); }
  };
}

const doing = { voir_media: 'Claude regarde tes médias…', ecouter_media: 'Claude écoute tes médias…', monter: 'Claude monte la vidéo…', retoucher: 'Claude retouche le montage…', regarder_montage: 'Claude vérifie le rendu…' };
export function initClaude() {
  if (!bridge) return;
  const button = document.getElementById('claudeBtn');
  button.hidden = false;
  button.onclick = openClaude;
  const pill = document.createElement('div');
  pill.className = 'claude-pill';
  pill.setAttribute('role', 'status');
  pill.hidden = true;
  document.body.append(pill);
  let running = 0;
  bridge.onRequest(async (tool, args) => {
    running++;
    if (doing[tool]) { pill.textContent = doing[tool]; pill.hidden = false; }
    try { return await (await import('./autopilot.js')).runCommand(tool, args); } finally { if (!--running) pill.hidden = true; }
  });
}
