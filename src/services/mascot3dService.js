import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { API_BASE_URL, apiClient, USE_MOCK } from './apiClient';
import { getAccessoryModelGroup, mascot3dCharacters } from '../data/mascot3dCatalog';
import { readJSON, writeJSON } from '../utils/storage';
export { getAccessoryModelGroup, mascot3dCharacters };

const designsKey = 'idolcraft-3d-designs';
const draftKey = 'idolcraft-3d-draft';

const modelCache = new Map();
const accessoryModelCache = new Map();

export const getMascot3DCharacter = id => (
  mascot3dCharacters.find(character => character.id === id) || mascot3dCharacters[0]
);

export const getMascot3DCharacterByAsset = asset => (
  mascot3dCharacters.find(character => character.modelAsset === asset || character.modelUrl === asset) || null
);

export const mascot3dModelUrl = asset => {
  if (typeof asset === 'string' && asset.startsWith('/models/')) {
    return `${import.meta.env.BASE_URL}${asset.replace(/^\/+/, '')}`;
  }
  const character = getMascot3DCharacterByAsset(asset);
  const modelUrl = character?.modelUrl;
  if (modelUrl) {
    if (/^(https?:|blob:|data:)/i.test(modelUrl)) return modelUrl;
    return `${import.meta.env.BASE_URL}${modelUrl.replace(/^\/+/, '')}`;
  }
  if (!asset) return '';
  if (/^(https?:|blob:|data:)/i.test(asset)) return asset;
  return new URL(asset, API_BASE_URL).href;
};

export function loadMascot3DModel(asset = mascot3dCharacters[0].modelAsset) {
  const modelUrl = mascot3dModelUrl(asset);
  if (!modelUrl) return Promise.reject(new Error('Mascot chưa có URL mô hình GLB.'));
  let entry = modelCache.get(modelUrl);
  if (!entry) {
    entry = { consumers: 0, loaded: null, promise: null, releaseWhenLoaded: false };
    modelCache.set(modelUrl, entry);
  }
  entry.consumers += 1;
  entry.releaseWhenLoaded = false;
  if (entry.loaded) return Promise.resolve(entry.loaded);
  if (!entry.promise) {
    entry.promise = fetch(modelUrl)
      .then(response => {
        if (!response.ok) {
          throw new Error(`Không thể tải mô hình Mascot 3D (${response.status}).`);
        }
        return response.arrayBuffer();
      })
      .then(data => new Promise((resolve, reject) => {
        new GLTFLoader().parse(data, '', resolve, reject);
      }))
      .then(gltf => {
        entry.loaded = gltf;
        if (entry.releaseWhenLoaded && entry.consumers === 0) disposeMascot3DModel(gltf);
        return gltf;
      })
      .catch(error => {
        entry.promise = null;
        throw error;
      });
  }
  return entry.promise;
}

function disposeCachedModel(cache, gltf) {
  const entry = Array.from(cache.values()).find(value => value.loaded === gltf);
  if (entry) {
    entry.loaded = null;
    entry.promise = null;
    entry.releaseWhenLoaded = false;
  }
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  gltf?.scene?.traverse(object => {
    if (!object.isMesh) return;
    if (object.geometry) geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    objectMaterials.filter(Boolean).forEach(material => {
      materials.add(material);
      Object.values(material).forEach(value => {
        if (value?.isTexture) textures.add(value);
      });
    });
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
  textures.forEach(texture => texture.dispose());
}

export function disposeMascot3DModel(gltf) {
  disposeCachedModel(modelCache, gltf);
}

export function releaseMascot3DModel(asset = mascot3dCharacters[0].modelAsset) {
  const modelUrl = mascot3dModelUrl(asset);
  if (!modelUrl) return;
  const entry = modelCache.get(modelUrl);
  if (!entry) return;
  entry.consumers = Math.max(0, entry.consumers - 1);
  if (entry.consumers > 0) return;
  if (entry.loaded) {
    disposeMascot3DModel(entry.loaded);
    return;
  }
  entry.releaseWhenLoaded = true;
}

function mascot3dAccessoryUrl(modelPath) {
  if (/^(https?:|blob:|data:)/i.test(modelPath)) return modelPath;
  if (modelPath.startsWith('/models/')) {
    return `${import.meta.env.BASE_URL}${modelPath.replace(/^\/+/, '')}`;
  }
  return new URL(modelPath, API_BASE_URL).href;
}

export function loadMascot3DAccessory(modelPath) {
  if (!modelPath) return Promise.reject(new Error('Sản phẩm chưa có tệp mô hình 3D.'));
  let entry = accessoryModelCache.get(modelPath);
  if (!entry) {
    entry = { consumers: 0, loaded: null, promise: null, releaseWhenLoaded: false };
    accessoryModelCache.set(modelPath, entry);
  }
  entry.consumers += 1;
  entry.releaseWhenLoaded = false;
  if (entry.loaded) return Promise.resolve(entry.loaded);
  if (!entry.promise) {
    entry.promise = fetch(mascot3dAccessoryUrl(modelPath))
      .then(response => {
        if (!response.ok) {
          throw new Error(`Không thể tải mô hình phụ kiện (${response.status}).`);
        }
        return response.arrayBuffer();
      })
      .then(data => new Promise((resolve, reject) => {
        new GLTFLoader().parse(data, '', resolve, reject);
      }))
      .then(gltf => {
        entry.loaded = gltf;
        if (entry.releaseWhenLoaded && entry.consumers === 0) {
          disposeCachedModel(accessoryModelCache, gltf);
        }
        return gltf;
      })
      .catch(error => {
        entry.promise = null;
        throw error;
      });
  }
  return entry.promise;
}

export function releaseMascot3DAccessory(modelPath) {
  const entry = accessoryModelCache.get(modelPath);
  if (!entry) return;
  entry.consumers = Math.max(0, entry.consumers - 1);
  if (entry.consumers > 0) return;
  if (entry.loaded) {
    disposeCachedModel(accessoryModelCache, entry.loaded);
    return;
  }
  entry.releaseWhenLoaded = true;
}

export const mascot3dDesignService = {
  list() {
    return readJSON(designsKey, []);
  },
  get(id) {
    return this.list().find(design => design.id === id) || null;
  },
  readDraft() {
    return readJSON(draftKey, null);
  },
  saveDraft(design) {
    if (!writeJSON(draftKey, design)) {
      throw new Error('Không thể tự lưu bản nháp 3D trên thiết bị.');
    }
  },
  save(design) {
    const savedDesign = {
      ...design,
      id: design.id || `d3-${Date.now()}`,
      createdAt: design.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const designs = this.list();
    if (!writeJSON(designsKey, [savedDesign, ...designs.filter(item => item.id !== savedDesign.id)])) {
      throw new Error('Không thể lưu thiết kế 3D vào bộ nhớ thiết bị.');
    }
    return savedDesign;
  },
  remove(id) {
    const designs = this.list();
    if (!writeJSON(designsKey, designs.filter(design => design.id !== id))) {
      throw new Error('Không thể xóa thiết kế 3D khỏi bộ nhớ thiết bị.');
    }
  },
  async listRemote() {
    if (USE_MOCK) return this.list();
    const response = await apiClient.get('/designs');
    const designs = Array.isArray(response.data) ? response.data : response.data?.items;
    if (!Array.isArray(designs)) throw new Error('Backend trả về danh sách thiết kế không hợp lệ.');
    return designs;
  },
  async getRemote(id) {
    if (USE_MOCK) return this.get(id);
    const response = await apiClient.get(`/designs/${encodeURIComponent(id)}`);
    return response.data;
  },
  async saveRemote(design) {
    if (USE_MOCK) return this.save(design);
    const response = design.id
      ? await apiClient.put(`/designs/${encodeURIComponent(design.id)}`, design)
      : await apiClient.post('/designs', design);
    return response.data;
  },
  async removeRemote(id) {
    if (USE_MOCK) return this.remove(id);
    await apiClient.delete(`/designs/${encodeURIComponent(id)}`);
  }
};
