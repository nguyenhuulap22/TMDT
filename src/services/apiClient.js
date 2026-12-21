import axios from 'axios';
import { isAuthenticationSessionError, AUTH_SESSION_EXPIRED_EVENT } from './authSession';
import { readJSON, removeStored } from '../utils/storage';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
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

apiClient.interceptors.response.use(undefined, error => {
  if (isAuthenticationSessionError(error)) {
    removeStored(API_SESSION_KEY);
    removeStored(API_SESSION_KEY, 'session');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
    }
  }
  return Promise.reject(error);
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
