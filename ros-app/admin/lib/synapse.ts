import "server-only";

// Synapse Admin API. Körs bara på servern, token når aldrig webbläsaren.
const base = () => {
  const url = process.env.SYNAPSE_URL;
  if (!url) throw new Error("SYNAPSE_URL saknas");
  return url.replace(/\/$/, "");
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = process.env.SYNAPSE_ADMIN_TOKEN;
  if (!token) throw new Error("SYNAPSE_ADMIN_TOKEN saknas");
  const res = await fetch(`${base()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Synapse ${res.status}: ${text.slice(0, 200)}`);
  }
  return (res.status === 204 ? {} : await res.json()) as T;
}

export type InviteToken = {
  token: string;
  uses_allowed: number | null;
  pending: number;
  completed: number;
  expiry_time: number | null;
};

export type User = {
  name: string;
  displayname: string | null;
  admin: boolean;
  deactivated: boolean;
  creation_ts: number;
};

export const listTokens = () =>
  call<{ registration_tokens: InviteToken[] }>("/_synapse/admin/v1/registration_tokens").then(
    (r) => r.registration_tokens
  );

export const createToken = (usesAllowed: number, expiryDays: number) =>
  call<InviteToken>("/_synapse/admin/v1/registration_tokens/new", {
    method: "POST",
    body: JSON.stringify({
      uses_allowed: usesAllowed,
      expiry_time: Date.now() + expiryDays * 24 * 60 * 60 * 1000,
    }),
  });

export const deleteToken = (token: string) =>
  call(`/_synapse/admin/v1/registration_tokens/${encodeURIComponent(token)}`, { method: "DELETE" });

export const listUsers = () =>
  call<{ users: User[]; total: number }>("/_synapse/admin/v2/users?from=0&limit=200&guests=false&deactivated=true");

export const deactivateUser = (userId: string) =>
  call(`/_synapse/admin/v1/deactivate/${encodeURIComponent(userId)}`, {
    method: "POST",
    body: JSON.stringify({ erase: false }),
  });
