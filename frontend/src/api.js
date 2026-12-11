import axios from "axios";

// `??` matters here, not `||`: an explicitly empty VITE_API_BASE means "same-origin"
// (production, served from the same AppSail as the API) and must NOT fall back to
// localhost -- "" is falsy, so `||` would silently override it.
export const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8000";

const client = axios.create({ baseURL: API_BASE });

export function setCurrentUserEmail(email) {
  if (email) {
    client.defaults.headers.common["X-User-Email"] = email;
    localStorage.setItem("docedit_user_email", email);
  } else {
    delete client.defaults.headers.common["X-User-Email"];
    localStorage.removeItem("docedit_user_email");
  }
}

export function getStoredUserEmail() {
  return localStorage.getItem("docedit_user_email");
}

export const api = {
  listUsers: () => client.get("/api/users").then((r) => r.data),
  listDocuments: () => client.get("/api/documents").then((r) => r.data),
  getDocument: (id) => client.get(`/api/documents/${id}`).then((r) => r.data),
  createDocument: (title) => client.post("/api/documents", { title }).then((r) => r.data),
  updateDocument: (id, payload) => client.patch(`/api/documents/${id}`, payload).then((r) => r.data),
  deleteDocument: (id) => client.delete(`/api/documents/${id}`).then((r) => r.data),
  shareDocument: (id, email) => client.post(`/api/documents/${id}/share`, { email }).then((r) => r.data),
  unshareDocument: (id, email) => client.delete(`/api/documents/${id}/share/${encodeURIComponent(email)}`).then((r) => r.data),
  uploadDocument: (file) => {
    const form = new FormData();
    form.append("file", file);
    return client.post("/api/documents/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data);
  },
  // A plain <a href> to this URL would skip the X-User-Email header entirely
  // (browser navigation, not an axios request), so the authenticated client
  // fetches the file as a blob and triggers the download itself instead.
  exportDocument: async (id, format = "md") => {
    const res = await client.get(`/api/documents/${id}/export`, {
      params: { format },
      responseType: "blob",
    });
    const disposition = res.headers["content-disposition"] || "";
    const match = disposition.match(/filename="?([^"]+)"?/);
    const filename = match ? match[1] : `document-${id}.${format}`;
    const url = window.URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export function extractErrorMessage(err) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return "Something went wrong. Please try again.";
}
