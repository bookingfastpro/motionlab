// Explication d'une ligne et mots de recherche de chaque outil (les mots que l'on tape, pas nos noms internes).
const INFO={
  'Médias':['Ajouter des vidéos et des photos','importer galerie pellicule film image'],
  'Modèles':['Des montages animés prêts à remplir','template mise en page'],
  'Texte':['Écrire un titre sur la vidéo','titre écrire police mot'],
  'Éléments':['Titres animés, barres, compteurs, formes','sticker forme animation autocollant'],
  'Sous-titres':['Écrire automatiquement ce qui est dit','légende transcription parole srt automatique'],
  'Son':['Musique, bruitages, fichiers ou micro','musique bruitage voix micro chanson'],
  'Réglages':['Format du projet et pistes','format taille vertical horizontal piste'],
  'Marqueur':['Poser un repère au curseur','repère note'],
  'Couper au curseur':['Séparer le plan en deux','split diviser séparer couper ciseaux'],
  'Garder la fin':['Retirer ce qui est avant le curseur','rogner début raccourcir'],
  'Garder le début':['Retirer ce qui est après le curseur','rogner fin raccourcir'],
  'Figer':['Arrêter l’image 3 secondes au curseur','arrêt image pause freeze photo'],
  'Vitesse normale':['Accélérer ou ralentir tout le plan','accélérer ralentir rapide lent timelapse'],
  'Courbe':['Faire varier la vitesse pendant le plan','ramping accélération ralenti vitesse'],
  'Ralenti':['Ralenti fluide avec images calculées','slow motion fluide lent'],
  'Ajuster':['Luminosité, contraste, netteté, flou, miroir','lumière sombre clair flou retourner pivoter fond remplir miroir recadrer'],
  'Couleur':['Teinte, saturation, ambiance','température chaud froid saturation étalonnage'],
  'Filtres':['Un style en un geste','effet look instagram'],
  'LUT':['Rendus de cinéma','cinéma étalonnage film'],
  'Volume':['Niveau, fondus et baisse sous la voix','son fort bas muet fondu musique ducking baisser'],
  'Voix':['Retirer le bruit et éclaircir la voix','bruit vent souffle isoler parole nettoyer'],
  'Séparer le son':['Mettre le son sur sa propre piste','extraire détacher audio'],
  'Transcrire':['Créer des sous-titres depuis la voix','légende parole sous-titres'],
  'Dérush':['Retirer les silences automatiquement','silence blanc couper automatique'],
  'Rythme':['Changer de plan sur les temps forts','musique beat tempo synchroniser caler'],
  'Position':['Placer, agrandir, tourner, transparence','taille zoom déplacer rotation opacité agrandir'],
  'Images clés':['Animer un déplacement ou un zoom','keyframe mouvement zoom trajectoire animer'],
  'Masque':['Découper en cercle ou en carré','rond cercle forme découper'],
  'Fusion':['Mélanger avec le plan du dessous','superposer mélange transparence double exposition'],
  'Fond vert':['Rendre une couleur transparente','incrustation chroma retirer fond'],
  'Qualité':['Correction auto, détails, stabilisation','améliorer stabiliser trembler antibruit net automatique'],
  'Animer':['Entrée, sortie et mouvement continu','apparition disparition rebond animation'],
  'Effets +':['Mouvements de caméra et superpositions','effet zoom secousse glitch lumière'],
  'IA':['Suivre un visage, retirer le fond','détourer personne visage fond suivi recadrer'],
  'Transition':['Passage depuis le plan précédent','fondu enchaîné passage'],
  'Remplacer':['Changer la vidéo, garder les réglages','changer échanger média autre vidéo'],
  'Durée':['Temps d’affichage de la photo ou du titre','temps secondes allonger raccourcir photo'],
  'Déplacer avant':['Passer avant le bloc précédent','ordre gauche réorganiser'],
  'Déplacer après':['Passer après le bloc suivant','ordre droite réorganiser'],
  'Copier les réglages':['Garder les couleurs et effets de ce plan','style look presse-papiers'],
  'Coller les réglages':['Appliquer les réglages copiés ici','style look'],
  'Même style partout':['Appliquer ces réglages à tous les plans','tous uniformiser look style appliquer'],
  'Dupliquer':['Créer une copie juste après','copier double'],
  'Supprimer':['Retirer ce bloc du montage','effacer enlever poubelle'],
  'Modifier':['Changer le texte','écrire corriger mot'],
  'Style':['Police, couleurs, contour','police couleur contour ombre'],
  'Voix off':['Faire lire le texte par une voix','lecture synthèse parler narrateur'],
}
export const toolInfo=label=>({hint:INFO[label]?.[0]||'',words:INFO[label]?.[1]||''})
export const plain=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,' ')
/** Outils correspondant à la recherche : le nom d'abord, puis les mots voisins. */
export function searchTools(tools,query){
  const terms=plain(query).split(/\s+/).filter(x=>x.length>1)
  if(!terms.length)return tools
  const score=tool=>{
    const {hint,words}=toolInfo(tool.label),name=plain(tool.label),other=plain(hint+' '+words).split(/[^a-z0-9]+/)
    let n=0
    for(const t of terms){
      // « ralentir » trouve « ralenti », « flouter » trouve « flou »
      const near=w=>w.startsWith(t)||w.length>3&&t.startsWith(w)
      if(name.startsWith(t))n+=6
      else if(name.split(/[^a-z0-9]+/).some(near))n+=4
      else if(other.some(near))n+=2
    }
    return n
  }
  const seen=new Set()
  return tools.map((tool,i)=>({tool,i,n:score(tool)})).filter(x=>x.n&&!seen.has(x.tool.label)&&seen.add(x.tool.label))
    .sort((a,b)=>b.n-a.n||a.i-b.i).map(x=>x.tool)
}
