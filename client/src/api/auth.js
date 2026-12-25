export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest(path, { method = "GET", body, token } = {}) {
  const headers = new Headers();
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError("Connection unavailable. Check your internet and try again.", 0);
  }

  if (response.status === 204) {
    return null;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("We couldn't reach Sutra. Check your connection and try again.", response.status);
  }

  if (!response.ok) {
    throw new ApiError(
      payload.error?.message || "Something went wrong. Please try again.",
      response.status,
      payload.error?.details
    );
  }

  return payload;
}

export async function downloadApiFile(path, { token } = {}) {
  let response;
  try {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    response = await fetch(`/api${path}`, { headers, credentials: "include" });
  } catch {
    throw new ApiError("Connection unavailable. Check your internet and try again.", 0);
  }
  if (!response.ok) {
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new ApiError("We couldn't download this file. Check your connection and try again.", response.status);
    }
    throw new ApiError(
      payload.error?.message || "Something went wrong. Please try again.",
      response.status,
      payload.error?.details
    );
  }
  return response.blob();
}
