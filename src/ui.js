// Petits outils d'interface : icônes et notifications.

/** Icône du jeu de symboles de la page (`#i-nom`). */
export const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;

/** Notification discrète en haut de l'aperçu. type : 'ok' | 'error'. */
export function toast(message, type = 'ok', ms = 3200) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'error' ? 'close' : 'check')}<span></span>`;
  el.querySelector('span').textContent = message;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  }, type === 'error' ? ms * 1.6 : ms);
}
