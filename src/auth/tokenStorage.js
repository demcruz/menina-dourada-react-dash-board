/**
 * Tokens do Cognito do dashboard (sessionStorage) e renovação automática.
 *
 * O access token vale 60 minutos. As rotas admin da API exigem um token válido
 * (autorizador JWT no API Gateway), então o token é renovado com o refresh token
 * antes de vencer, sem a pessoa precisar entrar de novo.
 */
const ACCESS_KEY = 'cognito_access_token';
const ID_KEY = 'cognito_id_token';
const REFRESH_KEY = 'cognito_refresh_token';

// Renova quando faltar menos que isso para vencer (cobre relógio e latência)
export const REFRESH_MARGIN_SECONDS = 120;

export const getStoredAccessToken = () => {
  try {
    return sessionStorage.getItem(ACCESS_KEY);
  } catch (error) {
    return null;
  }
};

const getStoredRefreshToken = () => {
  try {
    return sessionStorage.getItem(REFRESH_KEY);
  } catch (error) {
    return null;
  }
};

/** Momento de expiração (segundos Unix) lido do próprio token, ou null. */
export function tokenExpiry(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const exp = JSON.parse(atob(padded)).exp;
    return Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

export function isExpiringSoon(token, nowSeconds = Math.floor(Date.now() / 1000)) {
  const exp = token ? tokenExpiry(token) : null;
  if (!exp) return true;
  return exp - nowSeconds <= REFRESH_MARGIN_SECONDS;
}

let inFlight = null;

/**
 * Troca o refresh token por um access token novo (uma renovação por vez).
 * @returns {Promise<string|null>} access token novo, ou null se não deu para renovar
 */
export function refreshAccessToken({ fetchImpl = fetch } = {}) {
  if (inFlight) return inFlight;
  const domain = process.env.REACT_APP_COGNITO_DOMAIN;
  const clientId = process.env.REACT_APP_COGNITO_CLIENT_ID;
  const refreshToken = getStoredRefreshToken();
  if (!domain || !clientId || !refreshToken) return Promise.resolve(null);

  inFlight = (async () => {
    try {
      const res = await fetchImpl(`${domain}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.access_token) return null;
      sessionStorage.setItem(ACCESS_KEY, data.access_token);
      if (data.id_token) sessionStorage.setItem(ID_KEY, data.id_token);
      // O Cognito não devolve refresh token novo neste fluxo: o atual continua valendo
      return data.access_token;
    } catch {
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Token pronto para usar: o atual, ou um renovado se estiver para vencer. */
export async function getValidAccessToken(options) {
  const current = getStoredAccessToken();
  if (current && !isExpiringSoon(current)) return current;
  const renewed = await refreshAccessToken(options);
  return renewed || current; // sem renovação, envia o atual e a API decide
}

/** Sessão acabou de vez: limpa os tokens e volta para o login. */
export function endSession() {
  try {
    [ACCESS_KEY, ID_KEY, REFRESH_KEY].forEach((k) => sessionStorage.removeItem(k));
  } catch { /* sem armazenamento */ }
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    window.location.assign('/login?sessao=expirada');
  }
}
