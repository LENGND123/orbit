import axios from 'axios';
import { create } from 'zustand';

export const api = axios.create({ baseURL: '/api/v1', withCredentials: true });
export const authApi = axios.create({ baseURL: '/api/v1/auth', withCredentials: true });
export const useSession = create((set) => ({
  user: null,
  access: null,
  ready: false,
  save: (session) =>
    set({ user: session?.user || null, access: session?.access || null, ready: true }),
}));
let pending;
export function refresh() {
  if (pending) return pending;
  const renew = () => authApi.post('/refresh');
  pending = (navigator.locks ? navigator.locks.request('orbit-session-refresh', renew) : renew())
    .then((response) => {
      useSession.getState().save(response.data.data);
      return response.data.data;
    })
    .catch((error) => {
      useSession.getState().save(null);
      throw error;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}
api.interceptors.request.use((config) => {
  const { access } = useSession.getState();
  if (access) config.headers.Authorization = `Bearer ${access}`;
  return config;
});
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    if (!config || error.response?.status !== 401 || config.retried) throw error;
    config.retried = true;
    await refresh();
    return api(config);
  },
);
