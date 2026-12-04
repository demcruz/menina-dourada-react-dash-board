import { tokenExpiry, isExpiringSoon, refreshAccessToken, getValidAccessToken, REFRESH_MARGIN_SECONDS } from './tokenStorage';

const b64u = (obj) => btoa(JSON.stringify(obj)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (exp) => `${b64u({ alg: 'RS256' })}.${b64u({ sub: 'x', exp })}.assinatura`;
const now = () => Math.floor(Date.now() / 1000);

const okResponse = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

beforeEach(() => {
  sessionStorage.clear();
  process.env.REACT_APP_COGNITO_DOMAIN = 'https://auth.exemplo';
  process.env.REACT_APP_COGNITO_CLIENT_ID = 'cliente';
});

describe('tokenStorage', () => {
  it('lê a expiração do token', () => {
    expect(tokenExpiry(jwt(1234))).toBe(1234);
    expect(tokenExpiry('lixo')).toBeNull();
  });

  it('considera vencendo dentro da margem, ou token ilegível', () => {
    expect(isExpiringSoon(jwt(now() + 3600))).toBe(false);
    expect(isExpiringSoon(jwt(now() + REFRESH_MARGIN_SECONDS - 5))).toBe(true);
    expect(isExpiringSoon(null)).toBe(true);
  });

  it('token válido é usado sem renovar', async () => {
    const valido = jwt(now() + 3600);
    sessionStorage.setItem('cognito_access_token', valido);
    const fetchImpl = jest.fn();
    expect(await getValidAccessToken({ fetchImpl })).toBe(valido);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('token vencendo é renovado com o refresh token e salvo', async () => {
    sessionStorage.setItem('cognito_access_token', jwt(now() + 30));
    sessionStorage.setItem('cognito_refresh_token', 'refresh-123');
    const novo = jwt(now() + 3600);
    const fetchImpl = jest.fn(() => okResponse({ access_token: novo, id_token: 'id-novo' }));

    expect(await getValidAccessToken({ fetchImpl })).toBe(novo);
    expect(sessionStorage.getItem('cognito_access_token')).toBe(novo);
    expect(sessionStorage.getItem('cognito_id_token')).toBe('id-novo');
    const [url, opts] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://auth.exemplo/oauth2/token');
    expect(String(opts.body)).toContain('grant_type=refresh_token');
    expect(String(opts.body)).toContain('refresh_token=refresh-123');
  });

  it('várias chamadas ao mesmo tempo fazem uma única renovação', async () => {
    sessionStorage.setItem('cognito_refresh_token', 'r');
    let resolve;
    const fetchImpl = jest.fn(() => new Promise((r) => { resolve = r; }));
    const a = refreshAccessToken({ fetchImpl });
    const b = refreshAccessToken({ fetchImpl });
    resolve({ ok: true, json: () => Promise.resolve({ access_token: 'novo' }) });
    expect(await a).toBe('novo');
    expect(await b).toBe('novo');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refresh recusado (sessão expirada) devolve null', async () => {
    sessionStorage.setItem('cognito_refresh_token', 'r');
    const fetchImpl = jest.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve({ error: 'invalid_grant' }) }));
    expect(await refreshAccessToken({ fetchImpl })).toBeNull();
  });

  it('sem refresh token não chama o Cognito', async () => {
    const fetchImpl = jest.fn();
    expect(await refreshAccessToken({ fetchImpl })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
