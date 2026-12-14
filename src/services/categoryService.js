import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import {
  categories
} from '../data/mockData';
export const categoryService = {
  list: () => USE_MOCK ? mockDelay(categories) : apiClient.get('/categories')
};
