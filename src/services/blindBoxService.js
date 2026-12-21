import { apiClient, toApiError } from './apiClient';
import {
  adminFigurePayload,
  adminSeriesPayload,
  mapAdminSeries,
  mapAdminSeriesDetail
} from './blindBoxAdminAdapter';

function mapPublicSeries(series) {
  return {
    id: String(series.id),
    seriesId: String(series.id),
    name: series.seriesName,
    subtitle: series.subtitle || '',
    description: series.description || '',
    boxImage: series.boxImageUrl || '',
    randomPrice: Number(series.randomPrice),
    fullSetPrice: Number(series.fullSetPrice),
    randomStock: series.randomStock,
    secretRate: Number(series.secretRate),
    active: series.status === 'ACTIVE',
    category: series.category
  };
}

function mapPublicFigure(figure) {
  return {
    id: String(figure.id),
    name: figure.figureName,
    description: figure.description || '',
    image: figure.imageUrl || '',
    price: Number(figure.selectPrice),
    stock: figure.selectStock,
    secret: Boolean(figure.isSecret)
  };
}

async function requestWithApiErrors(request) {
  try {
    return await request();
  } catch (error) {
    throw toApiError(error);
  }
}

export const blindBoxService = {
  listPublicBackend: async params => {
    try {
      const response = await apiClient.get('/blind-boxes', { params });
      return {
        ...response.data,
        data: (response.data.series || []).map(mapPublicSeries)
      };
    } catch (error) {
      throw toApiError(error);
    }
  },
  getPublicBackend: async id => {
    try {
      const response = await apiClient.get(`/blind-boxes/${encodeURIComponent(id)}`);
      const series = mapPublicSeries(response.data.series);
      return {
        data: {
          ...series,
          characters: (response.data.figures || []).map(mapPublicFigure)
        }
      };
    } catch (error) {
      throw toApiError(error);
    }
  },
  list: () => blindBoxService.listPublicBackend(),
  listAdmin: async () => requestWithApiErrors(async () => {
    const series = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const response = await apiClient.get('/blind-boxes/admin', {
        params: { page, limit: 100 }
      });
      series.push(...(response.data.series || []));
      totalPages = response.data.totalPages || 1;
      page += 1;
    }

    return { data: series.map(mapAdminSeries) };
  }),
  getAdmin: async id => requestWithApiErrors(async () => {
    const response = await apiClient.get(`/blind-boxes/admin/${encodeURIComponent(id)}`);
    return {
      data: mapAdminSeriesDetail(response.data.series, response.data.figures || [])
    };
  }),
  createSeries: payload => requestWithApiErrors(
    () => apiClient.post('/blind-boxes', payload)
  ),
  updateSeries: (id, payload) => requestWithApiErrors(
    () => apiClient.patch(`/blind-boxes/${encodeURIComponent(id)}`, payload)
  ),
  deleteSeries: id => requestWithApiErrors(
    () => apiClient.delete(`/blind-boxes/${encodeURIComponent(id)}`)
  ),
  createFigure: (seriesId, payload) => requestWithApiErrors(
    () => apiClient.post(`/blind-boxes/${encodeURIComponent(seriesId)}/figures`, payload)
  ),
  updateFigure: (seriesId, figureId, payload) => requestWithApiErrors(
    () => apiClient.patch(
      `/blind-boxes/${encodeURIComponent(seriesId)}/figures/${encodeURIComponent(figureId)}`,
      payload
    )
  ),
  deleteFigure: (seriesId, figureId) => requestWithApiErrors(
    () => apiClient.delete(
      `/blind-boxes/${encodeURIComponent(seriesId)}/figures/${encodeURIComponent(figureId)}`
    )
  ),
  get: id => blindBoxService.getPublicBackend(id),
  save: async collection => {
    let seriesId = collection.id ? String(collection.id) : null;
    try {
      const seriesPayload = adminSeriesPayload(collection);
      const response = seriesId
        ? await blindBoxService.updateSeries(seriesId, seriesPayload)
        : await blindBoxService.createSeries(seriesPayload);
      seriesId = String(response.data.series.id);

      const initialIds = new Set((collection.initialFigureIds || []).map(String));
      const retainedIds = new Set(
        collection.characters
          .filter(character => character.backendId)
          .map(character => String(character.backendId))
      );

      for (let index = 0; index < collection.characters.length; index += 1) {
        const character = collection.characters[index];
        const payload = adminFigurePayload(character, index);
        if (character.backendId) {
          await blindBoxService.updateFigure(seriesId, character.backendId, payload);
        } else {
          await blindBoxService.createFigure(seriesId, payload);
        }
      }

      for (const figureId of initialIds) {
        if (!retainedIds.has(figureId)) {
          try {
            await blindBoxService.deleteFigure(seriesId, figureId);
          } catch (error) {
            error.operation = 'delete-figure';
            throw error;
          }
        }
      }

      return (await blindBoxService.getAdmin(seriesId)).data;
    } catch (error) {
      if (seriesId) error.seriesId = seriesId;
      throw error;
    }
  },
  remove: id => blindBoxService.deleteSeries(id),
};
