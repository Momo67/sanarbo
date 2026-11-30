export const getValidationColor = (idvalidation) => {
  let color = '';
  switch (idvalidation) {
    case 1:   //Existant
      color = '#00FF00';
      break;
    case 5:   //En attente de soins
      color = '#FF00FF';
      break;
    case 6:   //En attente d'abattage
      color = '#FFE600';
      break;
    case 7:   //En attente de remplacement
      color = '#00FFFF';
      break;
    case 8:   //En attente de tomographie
      color = '#0000FF';
      break;
    case 9:   //A surveiller
      color = '#FF0000';
      break;
    case 10:  //En demande d'abattage
      color = '#FF7D00';
      break;
    case 11:  //En attente de projet
      color = '#009696';
      break;
    default:
      color = 'white';
      break;
  };
  return color;
};

// findTreeToShow returns the feature of the tree with this Goeland id among all loaded trees, or null.
// When the current filters hide it (private tree, other status), it is added to the displayed trees and
// returned as `added`. `previouslyAdded` is the tree added by the previous call: it is removed first, so
// only the last zoomed tree is shown on top of the filters.
export const findTreeToShow = (allTrees, displayedTrees, idthing, previouslyAdded = null) => {
  if (previouslyAdded && displayedTrees.hasFeature(previouslyAdded)) {
    displayedTrees.removeFeature(previouslyAdded);
  }
  const id = parseInt(idthing, 10);
  const tree = allTrees.getFeatures().find((feature) => feature.get('idthing') === id) ?? null;
  if (!tree || displayedTrees.hasFeature(tree)) {
    return { tree, added: null };
  }
  displayedTrees.addFeature(tree);
  return { tree, added: tree };
};
