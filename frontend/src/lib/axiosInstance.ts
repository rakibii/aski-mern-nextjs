import axios, { AxiosInstance, AxiosResponse, AxiosError, AxiosRequestConfig } from 'axios';
import { apiBaseUrl } from './apiConfig';

// Augment AxiosRequestConfig to include a custom retry flag
declare module 'axios' {
  export interface AxiosRequestConfig {
    _retry?: boolean;
  }
}

const axiosInstance: AxiosInstance = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
});

// One refresh at a time: requests that fail together while the access token
// is expired wait for the same refresh instead of each rotating the refresh
// token (which signed the person out at random).
let refreshInFlight: Promise<void> | null = null;

const refreshSession = () => {
  if (!refreshInFlight) {
    refreshInFlight = axiosInstance
      // _retry stops a failed refresh from triggering another refresh.
      .post('/user/refresh-token', undefined, { _retry: true })
      .then(() => undefined)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
};

// Response interceptor for auto token refresh
axiosInstance.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig | undefined;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        await refreshSession();
        return axiosInstance(originalRequest);
      } catch (refreshError) {
        if (typeof window !== 'undefined') {
          window.location.href = '/account/login?role=user';
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
