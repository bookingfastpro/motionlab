// Fenêtre « Mes projets » : liste, ouverture, modèles, import/export de fichiers .studio.
import { icon, toast } from './ui.js';
import {
  current, listProjects, openProject, newProject, duplicateProject, renameProject, deleteProject,
  exportProjectFile, importProjectFile, saveNow, usage,
} from './storage.js';
import { fmt } from './timeline.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const date = (t) => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const mb = (b) => (b / 1e6 >= 1000 ? `${(b / 1e9).toFixed(1)} Go` : `${Math.round(b / 1e6)} Mo`);

let onOpened = () => {};
export const setOnOpened = (fn) => { onOpened = fn; };

function card(p) {
  const cur = p.id === current.id;
  return `<div class="proj${cur ? ' current' : ''}" data-id="${p.id}">
    <div class="proj-thumb">${p.thumb ? `<img src="${p.thumb}" alt="" />` : icon('layer-video')}</div>
    <div class="proj-name" title="${esc(p.name)}">${esc(p.name)}${cur ? ' <em>(ouvert)</em>' : ''}</div>
    <div class="hint">Modifié le ${date(p.updatedAt)}</div>
    <div class="hint">${p.clips} clip${p.clips > 1 ? 's' : ''}, ${fmt(p.duration, false)}</div>
    <div class="proj-actions">
      ${p.template ? '<button data-act="use" class="primary">Utiliser</button>' : (cur ? '' : '<button data-act="open" class="primary">Ouvrir</button>')}
      ${p.template ? '<button data-act="edit">Modifier</button>' : ''}
      <span class="spacer"></span>
      <button data-act="rename" class="icon-btn" title="Renommer" aria-label="Renommer">${icon('text')}</button>
      <button data-act="dup" class="icon-btn" title="Dupliquer" aria-label="Dupliquer">${icon('copy')}</button>
      <button data-act="del" class="icon-btn" title="Supprimer" aria-label="Supprimer">${icon('trash')}</button>
    </div>
  </div>`;
}

export async function openProjects() {
  $('projectsModal').hidden = false;
  await renderList();
}

async function renderList() {
  await saveNow().catch(() => {});
  const all = await listProjects();
  const projects = all.filter((p) => !p.template);
  const templates = all.filter((p) => p.template);
  $('projList').innerHTML = projects.map(card).join('') || '<p class="hint">Aucun projet.</p>';
  $('tplList').innerHTML = templates.map(card).join('') ||
    '<p class="hint">Aucun modèle. Un modèle garde la mise en forme d\'un montage (textes, effets, transitions, durées) : clique sur « Utiliser » pour repartir de lui, puis remplace les médias (onglet Base → Remplacer le média).</p>';
  const u = await usage();
  $('storageUse').textContent = u ? `Place utilisée : ${mb(u.used)} sur ${mb(u.quota)} disponibles.` : '';
  for (const el of document.querySelectorAll('.proj')) {
    const id = el.dataset.id;
    const p = all.find((x) => x.id === id);
    el.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = async () => {
        try {
          switch (b.dataset.act) {
            case 'open': case 'edit':
              await openProject(id); onOpened(); $('projectsModal').hidden = true; return;
            case 'use': {
              const nid = await duplicateProject(id, { name: p.name.replace(/^⭐\s*/, '') + ' – nouveau' });
              await openProject(nid); onOpened(); $('projectsModal').hidden = true; return;
            }
            case 'rename': {
              const name = prompt('Nouveau nom :', p.name);
              if (name && name.trim()) { await renameProject(id, name.trim()); if (id === current.id) onOpened(); }
              break;
            }
            case 'dup': await duplicateProject(id, { template: p.template }); break;
            case 'del':
              if (!confirm(`Supprimer « ${p.name} » ? Cette action est définitive.`)) return;
              if (id === current.id) {
                const other = all.find((x) => !x.template && x.id !== id);
                if (other) await openProject(other.id); else await newProject();
                onOpened();
              }
              await deleteProject(id);
              break;
          }
          await renderList();
        } catch (e) {
          toast(`Erreur : ${e.message}`, 'error');
        }
      };
    });
  }
}

$('projClose').onclick = () => { $('projectsModal').hidden = true; };
$('projNew').onclick = async () => {
  await newProject();
  onOpened();
  $('projectsModal').hidden = true;
};
$('projSaveTpl').onclick = async () => {
  const name = prompt('Nom du modèle :', current.name);
  if (!name) return;
  await duplicateProject(current.id, { name: name.trim(), template: true });
  await renderList();
  toast('Modèle enregistré');
};
$('projExport').onclick = async () => {
  const b = $('projExport');
  b.disabled = true; b.textContent = 'Préparation…';
  try {
    const out = await exportProjectFile();
    b.textContent = 'Exporter ce projet (.motionlab)';
    toast(`Projet exporté (${mb(out.size)})`);
  } catch (e) {
    toast(`Export impossible : ${e.message}`, 'error');
    b.textContent = 'Exporter ce projet (.motionlab)';
  } finally {
    b.disabled = false;
  }
};
$('projImport').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    await importProjectFile(f);
    onOpened();
    $('projectsModal').hidden = true;
  } catch (err) {
    toast(`Import impossible : ${err.message}`, 'error');
  }
};
