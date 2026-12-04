import axios from './axiosClient';
import { getCachedProducts, setCachedProducts, invalidateProductCache } from '../utils/productCache';
import { LIMITE_UPLOAD_MB } from '../utils/variantMapper';

/**
 * Extrai o objeto File de uma entrada de `files`. Aceita tanto instâncias de
 * `File` diretas quanto as entradas produzidas por `serializeToApi`
 * (`{ file, cor, imagemIndex }`).
 *
 * @param {File|{file?: File}} fileEntry
 * @returns {File|undefined}
 */
const getFileFromEntry = (fileEntry) =>
  fileEntry instanceof File ? fileEntry : fileEntry?.file;

/**
 * Valida que a soma dos tamanhos dos novos arquivos de imagem não excede
 * LIMITE_UPLOAD_MB (Req 5.4). Caso exceda, lança um `Error` com mensagem
 * orientando o Administrador a reduzir as imagens — capturada e exibida pela
 * página que chama `createProduct`/`updateProduct`.
 *
 * Compartilhado por `createProduct` e `updateProduct` para evitar duplicação.
 *
 * @param {Array<File|{file?: File}>} files
 * @throws {Error} quando o total excede LIMITE_UPLOAD_MB.
 */
const assertUploadWithinLimit = (files = []) => {
  const totalSize = (files || []).reduce((sum, fileEntry) => {
    const file = getFileFromEntry(fileEntry);
    return file ? sum + file.size : sum;
  }, 0);

  if (totalSize > LIMITE_UPLOAD_MB * 1024 * 1024) {
    throw new Error(
      `Total de imagens muito grande (${(totalSize / 1024 / 1024).toFixed(1)}MB). ` +
      `Máximo permitido: ${LIMITE_UPLOAD_MB}MB. Reduza o número ou tamanho das imagens.`
    );
  }
};

// API base URL (configurable via REACT_APP_API_BASE_URL).
const rawApiBaseUrl = process.env.REACT_APP_API_BASE_URL;
const API_BASE_URL = rawApiBaseUrl
  ? rawApiBaseUrl.replace(/\/+$/, '')
  : (process.env.NODE_ENV === 'development' ? '' : 'https://api.meninadourada.shop');

const normalizeProductId = (product) => product.id || product.productId || product._id || null;

const normalizeProduct = (product) => {
  if (!product || typeof product !== 'object') {
    return null;
  }

  const id = normalizeProductId(product);
  if (!id) {
    return null;
  }

  return {
    ...product,
    id,
    variacoes: Array.isArray(product.variacoes) ? product.variacoes : []
  };
};

const normalizeProductsResponse = (data) => {
  const content = Array.isArray(data?.content)
    ? data.content.map(normalizeProduct).filter(Boolean)
    : [];

  return {
    ...data,
    content
  };
};

// Função para buscar todos os produtos com paginação (com cache)
export const getProducts = async (page = 0, size = 8) => {
  const cached = getCachedProducts(page, size);
  if (cached) return cached;

  try {
    const response = await axios.get(`${API_BASE_URL}/produtos/all`, {
      params: { page, size }
    });
    const normalized = normalizeProductsResponse(response.data);
    setCachedProducts(page, size, normalized);
    return normalized;
  } catch (error) {
    console.error('Erro ao buscar produtos:', error);
    throw error;
  }
};

/**
 * Cria um novo produto com o novo formato JSON
 * @param {Object} productData - Dados do produto no novo formato:
 *   {
 *     nome, descricao, ativo, ufCadastro, categoria, marca, tags[],
 *     variacoes: [{ sku, cor, tamanho, estoque, custoUnitario, precoVenda, peso, dimensoes, imagens }]
 *   }
 * @param {Array} files - Array de objetos { file, variacaoIndex, imagemIndex }
 */
export const createProduct = async (productData, files = []) => {
  try {
    // Bloqueia o envio quando a soma dos arquivos excede LIMITE_UPLOAD_MB (Req 5.4).
    assertUploadWithinLimit(files);

    const formData = new FormData();

    // Adiciona o objeto JSON do produto (dados gerais + variacoes).
    formData.append('productData', JSON.stringify(productData));

    // Adiciona os novos arquivos de imagem (aceita File direto ou { file }).
    files.forEach((fileEntry) => {
      const file = getFileFromEntry(fileEntry);
      if (file) {
        formData.append('files', file);
      }
    });

    const response = await axios.post(`${API_BASE_URL}/produtos`, formData, {
      headers: {
        // Content-Type será automaticamente definido como multipart/form-data
      }
    });
    invalidateProductCache();
    return response.data;
  } catch (error) {
    console.error('Erro ao criar produto:', error);
    throw error;
  }
};

// Função para buscar um produto por ID
export const getProductById = async (productId) => {
  try {
    const response = await axios.get(`${API_BASE_URL}/produtos/${productId}`);
    return normalizeProduct(response.data);
  } catch (error) {
    console.error(`Erro ao buscar produto com ID ${productId}:`, error);
    throw error;
  }
};

/**
 * Atualiza um produto existente com o novo formato JSON
 * @param {string} productId - ID do produto
 * @param {Object} updatedProductData - Dados atualizados no novo formato
 * @param {Array} files - Array de novos arquivos de imagem (opcional)
 */
export const updateProduct = async (productId, updatedProductData, files = []) => {
  try {
    // Ensure ativo is always an explicit boolean — never omitted or coerced
    const payload = {
      ...updatedProductData,
      ativo: updatedProductData.ativo === true || updatedProductData.ativo === false
        ? updatedProductData.ativo
        : false
    };

    // Se há novos arquivos, usa FormData
    if (files && files.length > 0) {
      // Mesmo bloqueio de limite total aplicado na criação (Req 5.4).
      assertUploadWithinLimit(files);

      const formData = new FormData();
      formData.append('productData', JSON.stringify(payload));

      files.forEach((fileEntry) => {
        const file = getFileFromEntry(fileEntry);
        if (file) {
          formData.append('files', file);
        }
      });

      const response = await axios.put(`${API_BASE_URL}/produtos/${productId}`, formData, {
        headers: {
          // Content-Type será automaticamente definido como multipart/form-data
        }
      });
      invalidateProductCache();
      return response.data;
    }

    // Sem novos arquivos, envia JSON direto
    const response = await axios.put(`${API_BASE_URL}/produtos/${productId}`, payload, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
    invalidateProductCache();
    return response.data;
  } catch (error) {
    console.error(`Erro ao atualizar produto com ID ${productId}:`, error);
    throw error;
  }
};

// Função para deletar um produto
export const deleteProduct = async (productId) => {
  try {
    await axios.delete(`${API_BASE_URL}/produtos/${productId}`);
    invalidateProductCache();
    return true;
  } catch (error) {
    console.error(`Erro ao deletar produto com ID ${productId}:`, error);
    throw error;
  }
};

// Reviews
export const addReview = async (productId, reviewData) => {
  try {
    const response = await axios.post(`${API_BASE_URL}/produtos/${productId}/reviews`, reviewData, {
      headers: { 'Content-Type': 'application/json' }
    });
    return response.data;
  } catch (error) {
    console.error(`Erro ao adicionar review ao produto ${productId}:`, error);
    throw error;
  }
};

export const deleteReview = async (productId, reviewId) => {
  try {
    await axios.delete(`${API_BASE_URL}/produtos/${productId}/reviews/${reviewId}`);
    return true;
  } catch (error) {
    console.error(`Erro ao excluir review ${reviewId} do produto ${productId}:`, error);
    throw error;
  }
};

// Funções para upload/delete de imagens avulsas (S3)
export const uploadImageToS3 = async (file) => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axios.post(`${API_BASE_URL}/images/upload`, formData, {
      headers: {}
    });
    return response.data;
  } catch (error) {
    console.error('Erro ao fazer upload da imagem para o S3:', error);
    throw error;
  }
};

export const deleteImageFromS3 = async (imageUrl) => {
  try {
    await axios.delete(`${API_BASE_URL}/images/delete`, {
      params: { imageUrl: imageUrl }
    });
    return true;
  } catch (error) {
    console.error(`Erro ao deletar imagem do S3 com URL ${imageUrl}:`, error);
    throw error;
  }
};
