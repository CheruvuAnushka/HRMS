import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Master-data cache for static organizational lookups (30s TTL)
const CACHEABLE_GET_PREFIXES = [
  '/org/companies',
  '/org/offices',
  '/roles',
  '/leave/types',
  '/travel-expense/expense-types',
];

const masterDataCache = new Map<string, { data: any; expiresAt: number }>();
const inFlightRequests = new Map<string, Promise<any>>();

export function invalidateMasterDataCache() {
  masterDataCache.clear();
}

const originalGet = api.get.bind(api);
(api as any).get = function (url: string, config?: any) {
  const isCacheable =
    CACHEABLE_GET_PREFIXES.some(prefix => url === prefix || url.startsWith(prefix + '?')) &&
    (!config?.params || Object.keys(config.params).length === 0);

  if (!isCacheable) {
    return originalGet(url, config);
  }

  const cacheKey = url;
  const now = Date.now();
  const cached = masterDataCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return Promise.resolve({ ...cached.data });
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const promise = originalGet(url, config)
    .then(response => {
      masterDataCache.set(cacheKey, { data: response, expiresAt: Date.now() + 30000 });
      inFlightRequests.delete(cacheKey);
      return response;
    })
    .catch(err => {
      inFlightRequests.delete(cacheKey);
      return Promise.reject(err);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
};

// Request interceptor - attach access token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response interceptor - handle token refresh and cache invalidation
api.interceptors.response.use(
  (response) => {
    const method = response.config?.method?.toLowerCase();
    if (method && ['post', 'put', 'patch', 'delete'].includes(method)) {
      invalidateMasterDataCache();
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise(function (resolve, reject) {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const { data } = await axios.post('/api/auth/refresh', { refreshToken });
          const newAccessToken = data.data.accessToken;
          const newRefreshToken = data.data.refreshToken;
          
          localStorage.setItem('accessToken', newAccessToken);
          localStorage.setItem('refreshToken', newRefreshToken);
          
          api.defaults.headers.common['Authorization'] = `Bearer ${newAccessToken}`;
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          
          processQueue(null, newAccessToken);
          
          return api(originalRequest);
        } catch (refreshError: any) {
          processQueue(refreshError, null);
          
          // Only log out if it's a true auth failure (400 or 401), NOT a network error
          if (refreshError.response && (refreshError.response.status === 401 || refreshError.response.status === 400)) {
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
            window.location.href = '/login';
          }
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      } else {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
