import axios from 'axios';
import { getValidAccessToken, refreshAccessToken, endSession } from '../auth/tokenStorage';

// Remove trailing slash to avoid double-slash in URLs like baseURL + "/api/..."
const BASE_URL = (process.env.REACT_APP_API_BASE_URL || '').replace(/\/$/, '');

const axiosClient = axios.create({
  baseURL: BASE_URL,
});

axiosClient.interceptors.request.use(async (config) => {
  // Renova o token antes de vencer (as rotas admin exigem token válido no API Gateway)
  const token = await getValidAccessToken();
  if (token) {
    config.headers = {
      ...config.headers,
      Authorization: `Bearer ${token}`,
    };
  }

  // Bust browser cache for admin data endpoints to avoid stale 304 responses
  if (config.method === 'get' || !config.method) {
    config.params = {
      ...config.params,
      _t: Date.now(),
    };
  }

  return config;
});

// 401: tenta renovar uma vez e repete a chamada; sem renovação, volta ao login
axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config;
    if (error?.response?.status === 401 && original && !original.__mdRetried) {
      original.__mdRetried = true;
      const renewed = await refreshAccessToken();
      if (renewed) {
        original.headers = { ...original.headers, Authorization: `Bearer ${renewed}` };
        return axiosClient(original);
      }
      endSession();
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
