import axios from 'axios';
import { readJSON } from '../utils/storage';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
export const API_SESSION_KEY = 'idolmate-api-session';
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use(config => {
  const session = readJSON(API_SESSION_KEY, null)
    || readJSON(API_SESSION_KEY, null, 'session');
  if (session?.token) config.headers.Authorization = `Bearer ${session.token}`;
  return config;
});

export function toApiError(error) {
  return Object.assign(
    new Error(error?.response?.data?.error || error?.message || 'Yêu cầu Backend thất bại.'),
    {
      status: error?.response?.status,
      details: error?.response?.data?.details
    }
  );
}

export const mockDelay = (data) => new Promise(resolve => setTimeout(() => resolve({
  data
}), 180));
