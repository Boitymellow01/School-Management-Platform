const BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export const getToken = () => localStorage.getItem("token");

const authHeader = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {});

// Same 401 handling for every kind of request
function handleUnauthorized(res) {
  if (res.status === 401 && getToken()) {
    localStorage.removeItem("token");
    window.location.href = "/login";
  }
}

async function request(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  handleUnauthorized(res);
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

// Sends FormData (files). No Content-Type header: the browser sets it with the multipart boundary.
async function upload(path, formData) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: authHeader(),
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  handleUnauthorized(res);
  if (!res.ok) throw new Error(data.message || `Upload failed (${res.status})`);
  return data;
}

// Downloads a protected file (needs the token, so a plain <a href> won't work)
async function download(path, filename) {
  const res = await fetch(BASE + path, { headers: authHeader() });
  handleUnauthorized(res);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Download failed (${res.status})`);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  get: (p) => request("GET", p),
  post: (p, b) => request("POST", p, b || {}),
  put: (p, b) => request("PUT", p, b || {}),
  del: (p) => request("DELETE", p),
  upload,
  download,
};