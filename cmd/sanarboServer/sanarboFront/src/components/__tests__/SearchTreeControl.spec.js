import { mount, flushPromises, config } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import VectorSource from 'ol/source/Vector';
import SearchTreeControl from '../SearchTreeControl.vue';
import { findTreeToShow } from '../features.js';
import { useFetch } from '../../composables/FetchData.js';

const vuetify = createVuetify({
  components,
  directives,
});
config.global.plugins = [vuetify];

global.ResizeObserver = require('resize-observer-polyfill');

vi.mock('../../composables/FetchData.js', () => ({
  useFetch: vi.fn(),
}));

const tree = (idthing, ispublic) => {
  const feature = new Feature({ geometry: new Point([2538000 + idthing, 1152000]) });
  feature.set('idthing', idthing);
  feature.set('ispublic', ispublic);
  return feature;
};

// like OlMap: all loaded trees, and the trees displayed by the filter "only public trees"
const setupMap = () => {
  const allTrees = new VectorSource();
  allTrees.addFeatures([tree(1, true), tree(2, false)]);
  const displayedTrees = new VectorSource();
  displayedTrees.addFeatures(allTrees.getFeatures().filter((f) => f.get('ispublic')));
  let added = null;
  const findTree = (idthing) => {
    const result = findTreeToShow(allTrees, displayedTrees, idthing, added);
    added = result.added;
    return result.tree;
  };
  return { displayedTrees, findTree };
};

const searchTree = async (findTree, idthing) => {
  const wrapper = mount(SearchTreeControl, { props: { findTree, showSearchTrees: true } });
  await flushPromises();
  await wrapper.find('input').setValue(idthing);
  await wrapper.vm.submitForm();
  await flushPromises();
  return wrapper;
};

describe('SearchTreeControl', () => {
  beforeEach(() => {
    useFetch.mockReset();
    useFetch.mockResolvedValue({ data: ref([]), hasError: ref(false) });
  });

  it('finds a private tree hidden by the filters and shows it', async () => {
    const { displayedTrees, findTree } = setupMap();

    const wrapper = await searchTree(findTree, '2');

    expect(wrapper.emitted('coords-found')).toEqual([[{ coords: [2538002, 1152000], zoom: 12 }]]);
    expect(wrapper.text()).not.toContain('Aucun arbre trouvé');
    expect(displayedTrees.getFeatures().map((f) => f.get('idthing'))).toContain(2);
  });

  it('finds a displayed public tree', async () => {
    const { findTree } = setupMap();

    const wrapper = await searchTree(findTree, '1');

    expect(wrapper.emitted('coords-found')).toEqual([[{ coords: [2538001, 1152000], zoom: 12 }]]);
  });

  it('tells when no loaded tree has this id', async () => {
    const { findTree } = setupMap();

    const wrapper = await searchTree(findTree, '99');

    expect(wrapper.emitted('coords-found')).toBeUndefined();
    expect(wrapper.text()).toContain('Aucun arbre trouvé');
  });
});
