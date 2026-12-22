const widgetLabels={
  vote:['Question','Option A','Option B','Votes pour A'],quiz:['Question','Proposition','Bonne réponse'],
  bubble:['Message','Réponse'],versus:['Séparateur','Gauche','Droite'],
  boarding:['Destination','Porte','Heure'],plane:['Départ','Arrivée','Durée'],
  match:['Score','Équipe gauche','Équipe droite'],podium:['Première place','Deuxième place','Troisième place'],
  checklist:['Tâche 1','Tâche 2','Tâche 3'],price:['Prix actuel','Ancien prix','Mention'],
  compare:['Titre','Gauche','Droite','Résultat'],calendar:['Jour','Mois','Légende'],
  slider:['Question','Minimum','Maximum','Position'],
  kFollow:['Avant le clic','Après le clic'],kComment:['Commentaire','Auteur'],kSearch:['Recherche','Suggestion'],
  kDonut:['Titre','Détail','','Pourcentage'],kWave:['Titre','Détail','','Pourcentage'],kStars:['Note','Détail','','Étoiles pleines'],
  kSteps:['Étape','Détail','','Avancement'],kFlip:['Heures, minutes, secondes','Légende'],kCalendar:['Jour','Mois'],
  kClap:['Scène','Prise'],kChat:['Message','Réponse'],kPin:['Lieu','Détail'],kPlayer:['Morceau','Artiste']
}
export const labelsForWidget=item=>widgetLabels[item.key]||[]
