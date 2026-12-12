// Réglages du projet (format de la vidéo, couleur du fond), affichés dans la fenêtre ⚙ et dans l'onglet Réglages.
import { state } from './state.js';

export const FORMATS = [
  ['9:16', 'Vertical', 'TikTok, Reels, Shorts', 9, 16],
  ['16:9', 'Horizontal', 'YouTube, télé', 16, 9],
  ['1:1', 'Carré', 'Publications', 1, 1],
  ['4:5', 'Portrait', 'Instagram', 4, 5],
];
const SWATCHES = ['#000000', '#ffffff', '#17161d', '#1e3a5f', '#ffd54a'];

/** HTML des réglages du projet (les clics sont gérés par délégation dans main.js). */
export function settingsHtml() {
  return `
    <div class="ps-label">Format de la vidéo</div>
    <div class="format-grid">${FORMATS.map(([id, name, use, w, h]) => {
      const k = 30 / Math.max(w, h);
      return `<button class="format-card${state.aspect === id ? ' on' : ''}" data-aspect="${id}" aria-pressed="${state.aspect === id}">
        <span class="fc-shape"><i style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"></i></span>
        <span class="fc-text"><b>${name}</b><small>${id} · ${use}</small></span></button>`;
    }).join('')}</div>
    <div class="ps-label">Couleur du fond</div>
    <div class="bg-row">
      ${SWATCHES.map((c) => `<button class="swatch${state.background.toLowerCase() === c ? ' on' : ''}" data-bg="${c}" style="--sw:${c}" title="${c}"></button>`).join('')}
      <label class="swatch custom" title="Autre couleur"><input type="color" class="bg-input" value="${state.background}" /></label>
    </div>
    <p class="hint">Le fond se voit quand l'image ne remplit pas tout le cadre.</p>`;
}
