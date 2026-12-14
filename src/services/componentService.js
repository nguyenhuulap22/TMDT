import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import {
  components,
  componentTypes
} from '../data/mockData';
export const componentService = {
  list: () => USE_MOCK ? mockDelay(components) : apiClient.get('/components'),
  types: () => USE_MOCK ? mockDelay(componentTypes) : apiClient.get('/component-types')
};
