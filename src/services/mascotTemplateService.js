import { writeJSON } from '../utils/storage';
import { validateMascotTemplate } from '../data/mascotTemplateData';

const storageKey = 'idolcraft-mascot-templates';

function readTemplates() {
  if (typeof window === 'undefined') return [];
  let serialized;
  try {
    serialized = window.localStorage.getItem(storageKey);
  } catch {
    throw new Error('Không thể đọc metadata mẫu mascot từ bộ nhớ thiết bị.');
  }
  if (!serialized) return [];
  let templates;
  try {
    templates = JSON.parse(serialized);
  } catch {
    throw new Error('Metadata mẫu mascot lưu trên thiết bị không đọc được.');
  }
  if (!Array.isArray(templates)) {
    throw new Error('Dữ liệu mẫu mascot lưu trên thiết bị không hợp lệ.');
  }
  return templates;
}

export const mascotTemplateService = {
  list: () => readTemplates(),

  get: id => readTemplates().find(template => template.id === id) || null,

  save: template => {
    validateMascotTemplate(template);
    const templates = readTemplates();
    const next = [template, ...templates.filter(item => item.id !== template.id)];
    if (!writeJSON(storageKey, next)) {
      throw new Error('Không thể lưu metadata mẫu mascot vào bộ nhớ thiết bị.');
    }
    return template;
  },

  remove: id => {
    if (!writeJSON(storageKey, readTemplates().filter(template => template.id !== id))) {
      throw new Error('Không thể xóa metadata mẫu mascot khỏi bộ nhớ thiết bị.');
    }
  }
};
