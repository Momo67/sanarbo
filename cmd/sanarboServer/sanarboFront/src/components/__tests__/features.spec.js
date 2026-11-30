import { describe, it, expect } from 'vitest';
import VectorSource from 'ol/source/Vector.js';
import Feature from 'ol/Feature.js';
import Point from 'ol/geom/Point.js';
import { findTreeToShow } from '../features.js';

const tree = (idthing, ispublic) => {
  const feature = new Feature(new Point([2538000 + idthing, 1152000]));
  feature.set('idthing', idthing);
  feature.set('ispublic', ispublic);
  return feature;
};

// allTrees holds every loaded tree, displayedTrees only the public ones, like the default map filter
const sources = () => {
  const publicTree = tree(101, true);
  const privateTree = tree(102, false);
  const otherPrivateTree = tree(103, false);
  const allTrees = new VectorSource({ features: [publicTree, privateTree, otherPrivateTree] });
  const displayedTrees = new VectorSource({ features: [publicTree] });
  return { allTrees, displayedTrees, publicTree, privateTree, otherPrivateTree };
};

describe('findTreeToShow', () => {
  it('finds a displayed tree and leaves the displayed trees unchanged', () => {
    const { allTrees, displayedTrees, publicTree } = sources();

    expect(findTreeToShow(allTrees, displayedTrees, 101)).toEqual({ tree: publicTree, added: null });
    expect(displayedTrees.getFeatures()).toEqual([publicTree]);
  });

  it('finds a tree hidden by the filters and displays it', () => {
    const { allTrees, displayedTrees, privateTree } = sources();

    expect(findTreeToShow(allTrees, displayedTrees, 102)).toEqual({ tree: privateTree, added: privateTree });
    expect(displayedTrees.hasFeature(privateTree)).toBe(true);
  });

  it('accepts the id as a string', () => {
    const { allTrees, displayedTrees, privateTree } = sources();

    expect(findTreeToShow(allTrees, displayedTrees, '102').tree).toBe(privateTree);
  });

  it('returns no tree for an unknown id', () => {
    const { allTrees, displayedTrees, publicTree } = sources();

    expect(findTreeToShow(allTrees, displayedTrees, 999)).toEqual({ tree: null, added: null });
    expect(displayedTrees.getFeatures()).toEqual([publicTree]);
  });

  it('hides the private tree of the previous zoom when zooming on a public tree', () => {
    const { allTrees, displayedTrees, publicTree } = sources();
    const first = findTreeToShow(allTrees, displayedTrees, 102);

    const second = findTreeToShow(allTrees, displayedTrees, 101, first.added);

    expect(second).toEqual({ tree: publicTree, added: null });
    expect(displayedTrees.getFeatures()).toEqual([publicTree]);
  });

  it('shows only the last private tree when zooming from one private tree to another', () => {
    const { allTrees, displayedTrees, privateTree, otherPrivateTree } = sources();
    const first = findTreeToShow(allTrees, displayedTrees, 102);

    const second = findTreeToShow(allTrees, displayedTrees, 103, first.added);

    expect(second.added).toBe(otherPrivateTree);
    expect(displayedTrees.hasFeature(privateTree)).toBe(false);
    expect(displayedTrees.hasFeature(otherPrivateTree)).toBe(true);
  });

  it('keeps the private tree when zooming on it again', () => {
    const { allTrees, displayedTrees, privateTree } = sources();
    const first = findTreeToShow(allTrees, displayedTrees, 102);

    const second = findTreeToShow(allTrees, displayedTrees, 102, first.added);

    expect(second).toEqual({ tree: privateTree, added: privateTree });
    expect(displayedTrees.hasFeature(privateTree)).toBe(true);
  });
});
