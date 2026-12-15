const widgetLabels={
  vote:['Question','Option A','Option B','Votes pour A'],quiz:['Question','Proposition','Bonne réponse'],
  bubble:['Message','Réponse'],versus:['Séparateur','Gauche','Droite'],
  boarding:['Destination','Porte','Heure'],plane:['Départ','Arrivée','Durée'],
  match:['Score','Équipe gauche','Équipe droite'],podium:['Première place','Deuxième place','Troisième place'],
  checklist:['Tâche 1','Tâche 2','Tâche 3'],price:['Prix actuel','Ancien prix','Mention'],
  compare:['Titre','Gauche','Droite','Résultat'],calendar:['Jour','Mois','Légende'],
  slider:['Question','Minimum','Maximum','Position']
}
export const labelsForWidget=item=>widgetLabels[item.key]||[]
