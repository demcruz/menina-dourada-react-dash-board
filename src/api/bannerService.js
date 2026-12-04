import axiosClient from './axiosClient';

const BASE = (process.env.REACT_APP_API_BASE_URL || '').replace(/\/$/, ''); // eslint-disable-line no-unused-vars

// ── Admin (autenticado via axiosClient com token Cognito) ──────────────────

/** Lista todos os banners cadastrados */
export const listBanners = () =>
  axiosClient.get('/api/admin/banners').then(r => r.data?.items || []);

/** Cria novo banner (sem imagens — imagens sobem separado via uploadBannerImage) */
export const createBanner = (payload) =>
  axiosClient.post('/api/admin/banners', payload).then(r => r.data);

/** Edita banner existente */
export const updateBanner = (id, payload) =>
  axiosClient.put(`/api/admin/banners/${id}`, payload).then(r => r.data);

/** Remove banner (só DynamoDB, imagens S3 ficam para limpeza futura) */
export const deleteBanner = (id) =>
  axiosClient.delete(`/api/admin/banners/${id}`).then(r => r.data);

/**
 * Faz upload de uma imagem de banner para S3.
 * Reutiliza o mesmo endpoint /images/upload já usado em productService.js.
 * Retorna { url } com a URL pública CDN da imagem.
 */
export const uploadBannerImage = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  // Passa o prefixo para o backend salvar em /banners/ no S3
  formData.append('prefix', 'banners');
  const response = await axiosClient.post('/images/upload', formData);
  return response.data; // { url: "https://cdn.meninadourada.shop/banners/..." }
};
