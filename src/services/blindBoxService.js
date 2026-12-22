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
    randomStock: series.randomAvailableStock ?? series.randomStock,
    randomAvailableStock: series.randomAvailableStock ?? series.randomStock,
    fullSetEnabled: Boolean(series.fullSetEnabled),
    fullSetRequiresSecret: Boolean(series.fullSetRequiresSecret),
    fullSetAvailableStock: series.fullSetAvailableStock ?? 0,
    fullSetFigures: (series.fullSetFigures || []).map(figure => ({
      id: String(figure.figureId),
      name: figure.figureName,
      image: figure.imageUrl || '',
      isSecret: Boolean(figure.isSecret),
      quantity: figure.requiredQuantity
    })),
    secretRate: Number(series.secretRate),
    regularFigureCount: Number(series.regularFigureCount || 0),
    active: series.status === 'ACTIVE',
    category: series.category
  };
}

function mapPublicFigure(figure) {
  const secret = Boolean(figure.isSecret);
  return {
    id: String(figure.id),
    name: secret ? 'Secret Edition' : figure.figureName,
    description: secret ? '' : figure.description || '',
    image: secret
      ? figure.imageUrl || '/images/categories/blind-box.png'
      : figure.imageUrl || '',
    price: secret ? null : Number(figure.selectPrice),
    stock: secret ? null : figure.selectStock,
    inStock: secret ? Boolean(figure.inStock) : figure.selectStock > 0,
    secret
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
  listAllPublicBackend: async params => {
    const firstPage = await blindBoxService.listPublicBackend({
      ...params,
      page: 1,
      limit: 100
    });
    if (firstPage.totalPages <= 1) return firstPage;

    const remaining = await Promise.all(Array.from(
      { length: firstPage.totalPages - 1 },
      (_, index) => blindBoxService.listPublicBackend({
        ...params,
        page: index + 2,
        limit: 100
      })
    ));
    return {
      ...firstPage,
      data: [...firstPage.data, ...remaining.flatMap(result => result.data)]
    };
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
  updateFullSetConfiguration: (seriesId, payload) => requestWithApiErrors(
    () => apiClient.put(
      `/blind-boxes/${encodeURIComponent(seriesId)}/full-set-configuration`,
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
