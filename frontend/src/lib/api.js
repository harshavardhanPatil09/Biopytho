import axios from "axios";

const envApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");
if (import.meta.env.PROD && !envApiUrl) {
  throw new Error("VITE_API_URL must be configured for production builds.");
}

const resolvedBaseUrl = envApiUrl || "http://localhost:8000/api";
const isNgrokOrigin = /ngrok(-free)?\.(app|dev|io)/i.test(resolvedBaseUrl);

const api = axios.create({
  baseURL: resolvedBaseUrl,
  timeout: 30000,
  headers: isNgrokOrigin ? { "ngrok-skip-browser-warning": "true" } : undefined,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("biophyto_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    const isAuthRoute = url.includes("/auth/login") || url.includes("/auth/register");
    if (status === 401 && !isAuthRoute) {
      localStorage.removeItem("biophyto_token");
      window.dispatchEvent(new CustomEvent("biophyto:unauthorized"));
    }
    return Promise.reject(error);
  }
);

// Auth endpoints
export const authAPI = {
  login: (username, password) => api.post("/auth/login", { username, password }),
  register: (username, password) => api.post("/auth/register", { username, password }),
  me: () => api.get("/auth/me"),
};

// Batch endpoints
export const batchAPI = {
  list: () => api.get("/batches"),
  create: (data) => api.post("/batches", data),
  update: (id, data) => api.put(`/batches/${id}`, data),
  get: (id) => api.get(`/batches/${id}`),
  delete: (id) => api.delete(`/batches/${id}`),
  uploadExcel: (batchId, file) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post(`/batches/${batchId}/upload-excel`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  addChemical: (data) => api.post("/batches/chemical", data),
  getChemical: (batchId) => api.get(`/batches/${batchId}/chemical`),
  getTrials: (batchId) => api.get(`/batches/${batchId}/trials`),
  addTrial: (data) => api.post("/batches/trials", data),
  updateTrial: (trialId, data) => api.put(`/batches/trials/${trialId}`, data),
  deleteTrial: (trialId) => api.delete(`/batches/trials/${trialId}`),
};

// Analysis endpoints
export const analysisAPI = {
  calculateGI: (batchId) => api.post(`/analysis/${batchId}/calculate-gi`),
  checkCompliance: (batchId) => api.get(`/analysis/${batchId}/compliance`),
  getCertificate: async (batchId) => {
    const response = await api.get(`/analysis/${batchId}/certificate`, { responseType: "blob" });
    return response.data;
  },
  listReports: () => api.get("/analysis/reports"),
  predictFuture: (batchId, futureDays) =>
    api.post(`/analysis/${batchId}/predict-future`, futureDays ? { future_days: futureDays } : {}),
  predictOptimalTreatment: (batchId, targetGI) =>
    api.post(`/analysis/${batchId}/predict-optimal-treatment`, { target_gi: targetGI }),
  forecastGrowth: (batchId, daysAhead) =>
    api.get(`/analysis/${batchId}/forecast-growth?days_ahead=${daysAhead}`),
  forecastToxicity: (batchId, daysAhead) =>
    api.get(`/analysis/${batchId}/forecast-toxicity?days_ahead=${daysAhead}`),
};

export default api;
