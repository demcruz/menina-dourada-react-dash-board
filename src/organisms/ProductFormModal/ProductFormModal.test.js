// src/organisms/ProductFormModal/ProductFormModal.test.js
//
// Testes unitários (exemplo) do fluxo do formulário ProductFormModal
// (feature: product-color-size-variants). Cobrem:
//  - Presença dos campos gerais e categoria única (Req 1.1, 1.4).
//  - Adicionar cor (Req 2.1, 2.3), adicionar imagem por cor (Req 3.1) e
//    selecionar um tamanho via SizeStockGrid (Req 4.1).
//  - Seleção de imagem: compressão acima do limiar (mock) e pré-visualização
//    (Req 8.1, 8.4).
//
// _Requirements: 1.1, 1.4, 2.1, 2.3, 3.1, 4.1, 8.1, 8.4_
//
// Não há src/setupTests.js neste projeto, portanto importamos o jest-dom
// diretamente. O productService é mockado para evitar rede e URL.createObjectURL
// é stubado (jsdom não implementa canvas/objeto de URL).

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import ProductFormModal from './ProductFormModal';

// ── Mocks de rede (productService) ─────────────────────────────────────────
// O componente importa getProductById/addReview/deleteReview. Nada de rede.
jest.mock('../../api/productService', () => ({
  getProductById: jest.fn().mockResolvedValue(null),
  addReview: jest.fn().mockResolvedValue({}),
  deleteReview: jest.fn().mockResolvedValue({})
}));

// ── Stubs de ambiente do browser (URL, Image, canvas) ──────────────────────
// A compressão no browser usa Image + canvas.toBlob; a pré-visualização usa
// URL.createObjectURL. jsdom não implementa nenhum deles, então mockamos.
//
// Observação importante: o preset de teste do Create React App define
// `resetMocks: true`, que zera a *implementação* de qualquer jest.fn() antes de
// cada teste. Por isso os stubs são (re)estabelecidos em `beforeEach` — se
// fossem criados uma única vez em `beforeAll`, suas implementações seriam
// apagadas e passariam a retornar `undefined`.

// Image que dispara onload de forma assíncrona ao setar src, permitindo que o
// caminho de compressão (Req 8.1) resolva no ambiente de teste.
class MockImage {
  constructor() {
    this.onload = null;
    this.onerror = null;
    // Dimensões acima do limite (1200px) para exercitar o redimensionamento.
    this.width = 2000;
    this.height = 1500;
  }
  set src(value) {
    this._src = value;
    Promise.resolve().then(() => {
      if (typeof this.onload === 'function') this.onload();
    });
  }
  get src() {
    return this._src;
  }
}

beforeEach(() => {
  // Pré-visualização (Req 8.4) e compressão usam createObjectURL.
  global.URL.createObjectURL = jest.fn(() => 'blob:mock-preview-url');
  global.URL.revokeObjectURL = jest.fn();
  global.Image = MockImage;

  // Canvas: getContext + toBlob para o pipeline de compressão.
  HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
    drawImage: jest.fn()
  }));
  HTMLCanvasElement.prototype.toBlob = jest.fn((callback) => {
    callback(new Blob(['compressed'], { type: 'image/jpeg' }));
  });
});

// Cria um File de imagem com um tamanho controlado (em bytes).
function makeImageFile(name, type, sizeBytes) {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes, configurable: true });
  return file;
}

function renderModal(props = {}) {
  const onClose = jest.fn();
  const onSubmit = jest.fn();
  const utils = render(
    <ProductFormModal
      isOpen
      onClose={onClose}
      onSubmit={onSubmit}
      initialData={null}
      isSaving={false}
      {...props}
    />
  );
  return { onClose, onSubmit, ...utils };
}

describe('ProductFormModal — fluxo do formulário', () => {
  // ─────────────────────────────────────────────────────────────────────────
  // Campos gerais e categoria única (Req 1.1, 1.4)
  // ─────────────────────────────────────────────────────────────────────────
  describe('campos gerais e categoria única (Req 1.1, 1.4)', () => {
    test('exibe os campos gerais: nome, descrição, categoria, marca e tags', () => {
      renderModal();

      expect(screen.getByLabelText('Nome do Produto')).toBeInTheDocument();
      expect(screen.getByLabelText('Descrição')).toBeInTheDocument();
      expect(screen.getByLabelText('Categoria')).toBeInTheDocument();
      expect(screen.getByLabelText('Marca')).toBeInTheDocument();
      expect(screen.getByLabelText('Tags (separadas por vírgula)')).toBeInTheDocument();
    });

    test('a categoria é um único select (uma categoria por produto)', () => {
      renderModal();

      // getByLabelText lança se houver mais de um controle "Categoria",
      // garantindo que existe exatamente uma seleção de categoria (Req 1.4).
      const categoria = screen.getByLabelText('Categoria');
      expect(categoria.tagName).toBe('SELECT');
      // Não é um select múltiplo — exatamente uma categoria por produto.
      expect(categoria).not.toHaveAttribute('multiple');
      // Possui opções de categoria selecionáveis.
      expect(categoria.querySelectorAll('option').length).toBeGreaterThan(1);
    });

    test('os campos gerais aceitam entrada do administrador', () => {
      renderModal();

      const nome = screen.getByLabelText('Nome do Produto');
      fireEvent.change(nome, { target: { value: 'Maiô Manga Longa' } });
      expect(nome).toHaveValue('Maiô Manga Longa');

      const tags = screen.getByLabelText('Tags (separadas por vírgula)');
      fireEvent.change(tags, { target: { value: 'verao, praia' } });
      expect(tags).toHaveValue('verao, praia');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Adicionar cor (Req 2.1, 2.3)
  // ─────────────────────────────────────────────────────────────────────────
  describe('adicionar cor (Req 2.1, 2.3)', () => {
    test('começa com uma cor e adicionar cria uma nova cor com campos próprios', () => {
      const { container } = renderModal();

      // Começa com exatamente uma cor: aba "Cores (1)" e a aba "Cor 1".
      expect(screen.getByRole('button', { name: /^Cores \(1\)/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cor 1' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cor 2' })).not.toBeInTheDocument();

      // Botão de adicionar cor (apenas ícone, sem nome acessível) — localizado
      // pela classe do controle de adição.
      const addColorBtn = container.querySelector('.variacao-tab.add-variacao');
      expect(addColorBtn).toBeTruthy();
      fireEvent.click(addColorBtn);

      // Nova cor criada: contador atualizado e nova aba de cor visível.
      expect(screen.getByRole('button', { name: /^Cores \(2\)/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cor 2' })).toBeInTheDocument();

      // A nova cor tem seus próprios campos independentes (cor, tamanhos,
      // imagens): há um campo de nome de cor e uma grade de tamanhos.
      expect(screen.getByLabelText('Cor')).toBeInTheDocument();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Adicionar imagem dentro de uma cor (Req 3.1)
  // ─────────────────────────────────────────────────────────────────────────
  describe('adicionar imagem por cor (Req 3.1)', () => {
    test('adicionar imagem cria um novo grupo de upload de imagem', () => {
      renderModal();

      // A cor inicia com um único grupo de imagem (input "Imagem").
      expect(screen.getAllByLabelText('Imagem')).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: /adicionar imagem/i }));

      // Agora há dois grupos de upload de imagem para a cor atual.
      expect(screen.getAllByLabelText('Imagem')).toHaveLength(2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Selecionar tamanho via SizeStockGrid (Req 4.1)
  // ─────────────────────────────────────────────────────────────────────────
  describe('selecionar tamanho via SizeStockGrid (Req 4.1)', () => {
    test('selecionar um chip de tamanho marca o tamanho e exibe o campo de estoque', () => {
      renderModal();

      const chipM = screen.getByRole('button', { name: 'M' });
      expect(chipM).toHaveAttribute('aria-pressed', 'false');
      // Antes da seleção não há campo de estoque para 'M'.
      expect(screen.queryByLabelText('M')).not.toBeInTheDocument();

      fireEvent.click(chipM);

      // O tamanho passa a estar selecionado...
      expect(screen.getByRole('button', { name: 'M' })).toHaveAttribute('aria-pressed', 'true');
      // ...e um campo de estoque correspondente ao Item_de_Estoque aparece.
      const estoqueM = screen.getByLabelText('M');
      expect(estoqueM).toBeInTheDocument();
      expect(estoqueM).toHaveAttribute('type', 'number');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Seleção de imagem: compressão (mock) e preview (Req 8.1, 8.4)
  // ─────────────────────────────────────────────────────────────────────────
  describe('seleção de imagem: preview e compressão (Req 8.1, 8.4)', () => {
    test('selecionar uma imagem pequena exibe a pré-visualização sem comprimir (Req 8.4)', async () => {
      renderModal();

      const fileInput = screen.getByLabelText('Imagem');
      // Arquivo abaixo do limiar de compressão (< 1.5MB).
      const smallFile = makeImageFile('foto.png', 'image/png', 500 * 1024);
      fireEvent.change(fileInput, { target: { files: [smallFile] } });

      // A pré-visualização da imagem é exibida (Req 8.4) como Data URL — nunca
      // blob: (bloqueado pela CSP do dashboard: img-src permite data:, não blob:).
      const preview = await screen.findByAltText('Preview');
      expect(preview).toBeInTheDocument();
      expect(preview.getAttribute('src')).toMatch(/^data:/);
      // Arquivo abaixo do limiar: nenhuma compressão via canvas.
      expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled();
    });

    test('selecionar uma imagem acima do limiar comprime antes de anexar e exibe preview (Req 8.1, 8.4)', async () => {
      renderModal();

      const fileInput = screen.getByLabelText('Imagem');
      // Arquivo acima do limiar de compressão (> 1.5MB) e dentro do máximo bruto.
      const largeFile = makeImageFile('grande.png', 'image/png', 3 * 1024 * 1024);
      fireEvent.change(fileInput, { target: { files: [largeFile] } });

      // A compressão foi executada (canvas.toBlob) antes de anexar (Req 8.1)...
      await waitFor(() => expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalled());
      // ...e a pré-visualização da imagem comprimida aparece (Req 8.4).
      expect(await screen.findByAltText('Preview')).toBeInTheDocument();
    });

    test('rejeita arquivo que não é imagem sem exibir preview (Req 8.2 defensivo)', () => {
      const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
      renderModal();

      const fileInput = screen.getByLabelText('Imagem');
      const pdf = makeImageFile('documento.pdf', 'application/pdf', 100 * 1024);
      fireEvent.change(fileInput, { target: { files: [pdf] } });

      // Arquivo inválido é rejeitado com aviso e nenhuma preview é criada.
      expect(alertSpy).toHaveBeenCalled();
      expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
      alertSpy.mockRestore();
    });
  });
});
