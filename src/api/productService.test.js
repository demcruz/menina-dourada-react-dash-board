// Testes de `productService` (createProduct / updateProduct):
//   - Task 11.2 → Property 11: Limite de tamanho total de upload (Req 5.4)
//   - Task 11.3 → Integração do envio multipart (Req 5.1, 5.3, 6.2, 6.3)
//
// axiosClient é mockado para interceptar post/put/get e capturar o FormData.

import fc from 'fast-check';

// Mock do cliente axios (default export = instância com post/put/get).
jest.mock('./axiosClient', () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    put: jest.fn(),
    get: jest.fn(),
  },
}));

import axiosClient from './axiosClient';
import { createProduct, updateProduct, getProductById } from './productService';
import {
  serializeToApi,
  deserializeFromApi,
  createColorVariation,
  createImagem,
  LIMITE_UPLOAD_MB,
} from '../utils/variantMapper';

const LIMITE_BYTES = LIMITE_UPLOAD_MB * 1024 * 1024;

beforeEach(() => {
  axiosClient.post.mockReset();
  axiosClient.put.mockReset();
  axiosClient.get.mockReset();
});

// ---------------------------------------------------------------------------
// Task 11.2 — Property 11
// ---------------------------------------------------------------------------

describe('Task 11.2 - Property 11: Limite de tamanho total de upload', () => {
  // Entrada de arquivo "fake" no formato produzido por serializeToApi:
  // { file: { size, name, type }, cor, imagemIndex }. `file` é um objeto leve
  // com `size` numérico (não é instanceof File), então productService usa `.file`.
  const fileEntryArb = fc
    .record({
      size: fc.integer({ min: 0, max: 3 * 1024 * 1024 }), // até 3MB por arquivo
      name: fc.string(),
    })
    .map((f, i) => ({
      file: { size: f.size, name: f.name || 'img.jpg', type: 'image/jpeg' },
      cor: 'Azul',
      imagemIndex: 0,
    }));

  const entriesArb = fc.array(fileEntryArb, { maxLength: 6 });

  // Feature: product-color-size-variants, Property 11: Limite de tamanho total de upload
  it('impede o envio se e somente se a soma dos tamanhos excede LIMITE_UPLOAD_MB', async () => {
    await fc.assert(
      fc.asyncProperty(entriesArb, async (entries) => {
        const total = entries.reduce((sum, e) => sum + e.file.size, 0);
        const excedeLimite = total > LIMITE_BYTES;

        axiosClient.post.mockReset();
        axiosClient.put.mockReset();
        axiosClient.post.mockResolvedValue({ data: { id: 'p1' } });
        axiosClient.put.mockResolvedValue({ data: { id: 'p1' } });

        const productData = { nome: 'Produto Teste', variacoes: [] };

        if (excedeLimite) {
          // createProduct rejeita e NÃO chama axios.post.
          await expect(createProduct(productData, entries)).rejects.toThrow(
            /Máximo permitido/
          );
          expect(axiosClient.post).not.toHaveBeenCalled();

          // updateProduct (com arquivos) rejeita e NÃO chama axios.put.
          await expect(
            updateProduct('p1', productData, entries)
          ).rejects.toThrow(/Máximo permitido/);
          expect(axiosClient.put).not.toHaveBeenCalled();
        } else {
          // Dentro do limite: procede e chama axios sem lançar pelo limite.
          await expect(
            createProduct(productData, entries)
          ).resolves.toBeDefined();
          expect(axiosClient.post).toHaveBeenCalledTimes(1);

          await expect(
            updateProduct('p1', productData, entries)
          ).resolves.toBeDefined();
          expect(axiosClient.put).toHaveBeenCalledTimes(1);
        }
      }),
      { numRuns: 100 }
    );
  });
});

// ---------------------------------------------------------------------------
// Task 11.3 — Testes de integração do envio multipart
// ---------------------------------------------------------------------------

describe('Task 11.3 - Integração multipart (Req 5.1, 5.3, 6.2, 6.3)', () => {
  const dadosGerais = {
    nome: 'Maiô manga longa',
    descricao: 'Maiô manga longa com proteção UV para toda a família.'.padEnd(
      60,
      '.'
    ),
    categoria: 'moda-praia',
    categoriaLabel: 'Moda Praia',
    marca: 'Menina Dourada',
    tags: ['verao', 'protecao-uv'],
  };

  it('createProduct envia productData (JSON com variacoes) e apenas os arquivos NOVOS', async () => {
    axiosClient.post.mockResolvedValue({ data: { id: 'p1' } });

    const novoArquivo = new File(['conteudo'], 'azul-nova.jpg', {
      type: 'image/jpeg',
    });

    // Uma cor com uma imagem existente (url/path) + uma imagem nova (file).
    const colorVariations = [
      createColorVariation({
        cor: 'Azul',
        precoVenda: 129.9,
        custoUnitario: 50,
        tamanhos: ['P', 'M'],
        estoquePorTamanho: { P: 10, M: 4 },
        imagens: [
          createImagem({
            url: 'https://cdn.meninadourada.shop/azul-existente.jpg',
            path: 'produtos/azul-existente.jpg',
            altText: 'Maiô azul vista frontal',
            isPrincipal: true,
            order: 0,
          }),
          createImagem({
            file: novoArquivo,
            altText: 'Maiô azul vista lateral',
            isPrincipal: false,
            order: 1,
          }),
        ],
      }),
    ];

    const { variacoes, files } = serializeToApi(colorVariations, dadosGerais);
    const productData = { ...dadosGerais, ativo: true, variacoes };

    await createProduct(productData, files);

    expect(axiosClient.post).toHaveBeenCalledTimes(1);
    const [, sentFormData] = axiosClient.post.mock.calls[0];

    // Parte 'productData' presente, parseável e contendo variacoes.
    const rawProductData = sentFormData.get('productData');
    expect(typeof rawProductData).toBe('string');
    const parsed = JSON.parse(rawProductData);
    expect(Array.isArray(parsed.variacoes)).toBe(true);
    expect(parsed.variacoes.length).toBe(2); // Azul P e Azul M

    // A imagem EXISTENTE viaja dentro do productData (não é reenviada).
    const urls = parsed.variacoes.flatMap((v) =>
      v.imagens.map((img) => img.url)
    );
    expect(urls).toContain('https://cdn.meninadourada.shop/azul-existente.jpg');

    // Parte 'files': o arquivo novo é enviado uma vez por variação (tamanho)
    // da cor, pois cada variação carrega o slot da imagem nova (casamento por
    // ordem no backend). Azul tem 2 tamanhos (P, M) => 2 envios do mesmo arquivo.
    const sentFiles = sentFormData.getAll('files');
    expect(sentFiles.length).toBe(2);
    sentFiles.forEach((f) => expect(f).toBe(novoArquivo));
  });

  it('ciclo criar → recarregar → editar preserva cores/tamanhos/estoque/imagens e updateProduct envia o FormData esperado', async () => {
    // --- Estado original (UI) ---------------------------------------------
    const original = [
      createColorVariation({
        cor: 'Azul',
        precoVenda: 100,
        custoUnitario: 40,
        tamanhos: ['P', 'M', 'G'],
        estoquePorTamanho: { P: 10, M: 5, G: 0 },
        imagens: [
          createImagem({
            url: 'https://cdn/azul-1.jpg',
            path: 'produtos/azul-1.jpg',
            altText: 'Maiô azul frente',
            isPrincipal: true,
            order: 0,
          }),
          createImagem({
            url: 'https://cdn/azul-2.jpg',
            path: 'produtos/azul-2.jpg',
            altText: 'Maiô azul costas',
            isPrincipal: false,
            order: 1,
          }),
        ],
      }),
      createColorVariation({
        cor: 'Vermelho',
        precoVenda: 100,
        custoUnitario: 40,
        tamanhos: ['P', 'M'],
        estoquePorTamanho: { P: 3, M: 0 },
        imagens: [
          createImagem({
            url: 'https://cdn/verm-1.jpg',
            path: 'produtos/verm-1.jpg',
            altText: 'Maiô vermelho frente',
            isPrincipal: true,
            order: 0,
          }),
        ],
      }),
    ];

    // --- Criar -------------------------------------------------------------
    axiosClient.post.mockResolvedValue({ data: { id: 'p1' } });
    const { variacoes: variacoesCriadas, files: filesCriar } = serializeToApi(
      original,
      dadosGerais
    );
    expect(filesCriar.length).toBe(0); // nenhuma imagem nova no estado inicial

    await createProduct(
      { ...dadosGerais, ativo: true, variacoes: variacoesCriadas },
      filesCriar
    );
    expect(axiosClient.post).toHaveBeenCalledTimes(1);

    // --- Recarregar (getProductById) --------------------------------------
    axiosClient.get.mockResolvedValue({
      data: { id: 'p1', ...dadosGerais, ativo: true, variacoes: variacoesCriadas },
    });
    const recarregado = await getProductById('p1');
    expect(recarregado.id).toBe('p1');

    // --- Round trip: API -> UI -------------------------------------------
    const uiRecarregada = deserializeFromApi(recarregado.variacoes);

    // Cores preservadas (ordem de primeira ocorrência).
    expect(uiRecarregada.map((c) => c.cor)).toEqual(['Azul', 'Vermelho']);

    const azul = uiRecarregada.find((c) => c.cor === 'Azul');
    const vermelho = uiRecarregada.find((c) => c.cor === 'Vermelho');

    // Tamanhos + estoque por tamanho preservados.
    expect(azul.tamanhos).toEqual(['P', 'M', 'G']);
    expect(azul.estoquePorTamanho).toEqual({ P: 10, M: 5, G: 0 });
    expect(vermelho.tamanhos).toEqual(['P', 'M']);
    expect(vermelho.estoquePorTamanho).toEqual({ P: 3, M: 0 });

    // Imagens preservadas (url / altText / isPrincipal / order).
    expect(
      azul.imagens.map((i) => ({
        url: i.url,
        altText: i.altText,
        isPrincipal: i.isPrincipal,
        order: i.order,
      }))
    ).toEqual([
      {
        url: 'https://cdn/azul-1.jpg',
        altText: 'Maiô azul frente',
        isPrincipal: true,
        order: 0,
      },
      {
        url: 'https://cdn/azul-2.jpg',
        altText: 'Maiô azul costas',
        isPrincipal: false,
        order: 1,
      },
    ]);
    expect(vermelho.imagens[0].url).toBe('https://cdn/verm-1.jpg');
    expect(vermelho.imagens[0].isPrincipal).toBe(true);

    // Ida e volta completa preserva exatamente as variações enviadas.
    const { variacoes: variacoesReserializadas } = serializeToApi(
      uiRecarregada,
      dadosGerais
    );
    expect(variacoesReserializadas).toEqual(variacoesCriadas);

    // --- Editar: adiciona uma imagem nova à cor Azul ----------------------
    const arquivoEdicao = new File(['nova'], 'azul-3.jpg', {
      type: 'image/jpeg',
    });
    azul.imagens.push(
      createImagem({
        file: arquivoEdicao,
        altText: 'Maiô azul detalhe',
        isPrincipal: false,
        order: 2,
      })
    );

    const { variacoes: variacoesEdit, files: filesEdit } = serializeToApi(
      uiRecarregada,
      dadosGerais
    );
    expect(filesEdit.length).toBe(3); // 1 imagem nova × 3 tamanhos da cor Azul (P, M, G)

    axiosClient.put.mockResolvedValue({ data: { id: 'p1' } });
    await updateProduct(
      'p1',
      { ...dadosGerais, ativo: true, variacoes: variacoesEdit },
      filesEdit
    );

    // updateProduct usou o caminho multipart (FormData) com os novos arquivos.
    expect(axiosClient.put).toHaveBeenCalledTimes(1);
    const [, putFormData] = axiosClient.put.mock.calls[0];

    const putProductData = JSON.parse(putFormData.get('productData'));
    expect(Array.isArray(putProductData.variacoes)).toBe(true);
    // Azul continua com 3 tamanhos; cada variação Azul agora tem 3 imagens.
    const azulVar = putProductData.variacoes.filter((v) => v.cor === 'Azul');
    expect(azulVar.length).toBe(3);
    azulVar.forEach((v) => expect(v.imagens.length).toBe(3));

    // O arquivo novo é enviado uma vez por variação (tamanho) da cor Azul: 3.
    const putFiles = putFormData.getAll('files');
    expect(putFiles.length).toBe(3);
    putFiles.forEach((f) => expect(f).toBe(arquivoEdicao));
  });
});
