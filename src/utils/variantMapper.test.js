// src/utils/variantMapper.test.js
//
// Smoke tests da fundação do módulo variantMapper: valida as constantes
// centralizadas, as factories do modelo de UI e confirma que o framework de
// teste (Jest) com fast-check está corretamente configurado (single-run).

import fc from 'fast-check';
import {
  NOME_MIN,
  DESCRICAO_MIN,
  ALT_TEXT_MIN,
  LIMITE_UPLOAD_MB,
  MAX_RAW_MB,
  TAMANHOS_SUGERIDOS,
  createImagem,
  createColorVariation,
  addColor,
  removeColor,
  isDuplicateColor,
  setPrincipal,
  removeImage,
  addImage,
  reorder,
  validateImageFile,
  MSG_TIPO_INVALIDO,
  serializeToApi,
  deserializeFromApi,
  validateProduct,
  generateSku
} from './variantMapper';

/** Cria um objeto tipo-File mínimo para os testes de validação de arquivo. */
const makeFile = ({ type = 'image/jpeg', size = 1024 } = {}) => ({ type, size, name: 'foto.jpg' });

/** Conta quantas imagens estão marcadas como principal. */
const countPrincipal = (imagens) => imagens.filter((img) => img.isPrincipal).length;

describe('variantMapper — constantes de suporte', () => {
  it('define os limites de validação esperados', () => {
    expect(NOME_MIN).toBe(3);
    expect(DESCRICAO_MIN).toBe(50);
    expect(ALT_TEXT_MIN).toBe(10);
    expect(LIMITE_UPLOAD_MB).toBe(8);
    expect(MAX_RAW_MB).toBe(10);
  });

  it('expõe uma lista não vazia de tamanhos sugeridos', () => {
    expect(Array.isArray(TAMANHOS_SUGERIDOS)).toBe(true);
    expect(TAMANHOS_SUGERIDOS.length).toBeGreaterThan(0);
    expect(TAMANHOS_SUGERIDOS).toEqual(expect.arrayContaining(['P', 'M', 'G']));
  });
});

describe('variantMapper — factories do modelo de UI', () => {
  it('createImagem retorna o objeto default', () => {
    expect(createImagem()).toEqual({
      id: null,
      url: null,
      path: null,
      altText: '',
      isPrincipal: false,
      order: 0,
      file: null,
      filePreviewUrl: null
    });
  });

  it('createImagem aplica overrides', () => {
    const img = createImagem({ altText: 'foto azul', isPrincipal: true, order: 2 });
    expect(img.altText).toBe('foto azul');
    expect(img.isPrincipal).toBe(true);
    expect(img.order).toBe(2);
  });

  it('createColorVariation retorna uma cor com uma imagem principal default', () => {
    const cv = createColorVariation();
    expect(cv.cor).toBe('');
    expect(cv.tamanhos).toEqual([]);
    expect(cv.estoquePorTamanho).toEqual({});
    expect(cv.imagens).toHaveLength(1);
    expect(cv.imagens[0].isPrincipal).toBe(true);
  });

  it('createColorVariation aplica overrides', () => {
    const cv = createColorVariation({ cor: 'Azul', tamanhos: ['P', 'M'] });
    expect(cv.cor).toBe('Azul');
    expect(cv.tamanhos).toEqual(['P', 'M']);
  });
});

describe('variantMapper — fast-check configurado', () => {
  it('createImagem preserva overrides arbitrários de altText', () => {
    fc.assert(
      fc.property(fc.string(), (altText) => {
        const img = createImagem({ altText });
        expect(img.altText).toBe(altText);
        // A factory nunca deve deixar campos estruturais indefinidos
        expect(img).toHaveProperty('isPrincipal');
        expect(img).toHaveProperty('order');
      }),
      { numRuns: 100 }
    );
  });
});

describe('variantMapper — reducer de cores (Tarefa 6.1)', () => {
  describe('isDuplicateColor', () => {
    it('detecta cor existente ignorando caixa e espaços', () => {
      const list = [createColorVariation({ cor: 'Azul' })];
      expect(isDuplicateColor(list, 'azul')).toBe(true);
      expect(isDuplicateColor(list, '  AZUL  ')).toBe(true);
      expect(isDuplicateColor(list, 'Vermelho')).toBe(false);
    });

    it('não considera nome vazio como duplicado', () => {
      const list = [createColorVariation({ cor: '' })];
      expect(isDuplicateColor(list, '')).toBe(false);
      expect(isDuplicateColor(list, '   ')).toBe(false);
    });
  });

  describe('addColor', () => {
    it('adiciona uma nova cor não duplicada (Req 2.1)', () => {
      const list = [createColorVariation({ cor: 'Azul' })];
      const result = addColor(list, 'Vermelho');
      expect(result.added).toBe(true);
      expect(result.duplicate).toBe(false);
      expect(result.colorVariations).toHaveLength(2);
      expect(result.colorVariations[1].cor).toBe('Vermelho');
      // não muta a lista original
      expect(list).toHaveLength(1);
    });

    it('adiciona uma cor em branco quando chamado sem nome', () => {
      const result = addColor([], undefined);
      expect(result.added).toBe(true);
      expect(result.colorVariations).toHaveLength(1);
      expect(result.colorVariations[0].cor).toBe('');
      expect(result.colorVariations[0].imagens[0].isPrincipal).toBe(true);
    });

    it('aceita um objeto parcial de ColorVariation como overrides', () => {
      const result = addColor([], { cor: 'Verde', tamanhos: ['P', 'M'] });
      expect(result.added).toBe(true);
      expect(result.colorVariations[0].cor).toBe('Verde');
      expect(result.colorVariations[0].tamanhos).toEqual(['P', 'M']);
    });

    it('bloqueia e sinaliza cor duplicada, mantendo a lista original (Req 2.6)', () => {
      const list = [createColorVariation({ cor: 'Azul' })];
      const result = addColor(list, 'azul');
      expect(result.added).toBe(false);
      expect(result.duplicate).toBe(true);
      expect(result.colorVariations).toBe(list);
      expect(result.colorVariations).toHaveLength(1);
    });
  });

  describe('removeColor', () => {
    it('remove exatamente a cor selecionada quando há >= 2 cores (Req 2.4)', () => {
      const list = [
        createColorVariation({ cor: 'Azul' }),
        createColorVariation({ cor: 'Vermelho' }),
        createColorVariation({ cor: 'Verde' })
      ];
      const result = removeColor(list, 1);
      expect(result).toHaveLength(2);
      expect(result.map((c) => c.cor)).toEqual(['Azul', 'Verde']);
      // não muta a lista original
      expect(list).toHaveLength(3);
    });

    it('impede a remoção da última cor restante (Req 2.5)', () => {
      const list = [createColorVariation({ cor: 'Azul' })];
      const result = removeColor(list, 0);
      expect(result).toBe(list);
      expect(result).toHaveLength(1);
    });

    it('é no-op defensivo para índice inválido', () => {
      const list = [
        createColorVariation({ cor: 'Azul' }),
        createColorVariation({ cor: 'Vermelho' })
      ];
      expect(removeColor(list, -1)).toBe(list);
      expect(removeColor(list, 5)).toBe(list);
      expect(removeColor(list, 1.5)).toBe(list);
    });

    it('retorna lista vazia para entrada não-array', () => {
      expect(removeColor(null, 0)).toEqual([]);
      expect(removeColor(undefined, 0)).toEqual([]);
    });
  });
});

describe('variantMapper — reducer de imagens (Tarefa 6.2)', () => {
  const makeImagens = () => [
    createImagem({ altText: 'primeira foto', isPrincipal: true, order: 0 }),
    createImagem({ altText: 'segunda foto', isPrincipal: false, order: 1 }),
    createImagem({ altText: 'terceira foto', isPrincipal: false, order: 2 })
  ];

  describe('setPrincipal', () => {
    it('marca a imagem escolhida e desmarca as demais (Req 3.4)', () => {
      const imagens = makeImagens();
      const result = setPrincipal(imagens, 2);
      expect(result.map((i) => i.isPrincipal)).toEqual([false, false, true]);
      expect(countPrincipal(result)).toBe(1);
    });

    it('não muta a lista original', () => {
      const imagens = makeImagens();
      setPrincipal(imagens, 1);
      expect(imagens[0].isPrincipal).toBe(true);
      expect(imagens[1].isPrincipal).toBe(false);
    });

    it('normaliza o invariante em índice inválido (mantém exatamente uma principal)', () => {
      const imagens = [
        createImagem({ isPrincipal: true }),
        createImagem({ isPrincipal: true })
      ];
      const result = setPrincipal(imagens, 99);
      expect(countPrincipal(result)).toBe(1);
      expect(result[0].isPrincipal).toBe(true);
    });

    it('retorna lista vazia para entrada vazia', () => {
      expect(setPrincipal([], 0)).toEqual([]);
    });
  });

  describe('removeImage', () => {
    it('remove a imagem no índice indicado (Req 3.1)', () => {
      const imagens = makeImagens();
      const result = removeImage(imagens, 1);
      expect(result).toHaveLength(2);
      expect(result.map((i) => i.altText)).toEqual(['primeira foto', 'terceira foto']);
      // não muta a original
      expect(imagens).toHaveLength(3);
    });

    it('promove outra imagem a principal ao remover a principal (Req 3.5)', () => {
      const imagens = makeImagens(); // principal é a [0]
      const result = removeImage(imagens, 0);
      expect(result).toHaveLength(2);
      expect(countPrincipal(result)).toBe(1);
      expect(result[0].isPrincipal).toBe(true);
    });

    it('mantém a principal existente ao remover uma não-principal', () => {
      const imagens = makeImagens(); // principal é a [0]
      const result = removeImage(imagens, 2);
      expect(countPrincipal(result)).toBe(1);
      expect(result[0].isPrincipal).toBe(true);
    });

    it('remover a última imagem deixa a lista vazia (sem principal)', () => {
      const imagens = [createImagem({ isPrincipal: true })];
      const result = removeImage(imagens, 0);
      expect(result).toEqual([]);
      expect(countPrincipal(result)).toBe(0);
    });

    it('é no-op defensivo para índice inválido', () => {
      const imagens = makeImagens();
      expect(removeImage(imagens, -1)).toBe(imagens);
      expect(removeImage(imagens, 10)).toBe(imagens);
    });
  });

  describe('addImage', () => {
    it('adiciona a nova imagem ao final (Req 3.1)', () => {
      const imagens = makeImagens();
      const result = addImage(imagens, { altText: 'nova foto' });
      expect(result).toHaveLength(4);
      expect(result[3].altText).toBe('nova foto');
      // não muta a original
      expect(imagens).toHaveLength(3);
    });

    it('a primeira imagem adicionada torna-se principal automaticamente (Req 3.3)', () => {
      const result = addImage([], { altText: 'única foto' });
      expect(result).toHaveLength(1);
      expect(result[0].isPrincipal).toBe(true);
    });

    it('preserva a principal existente ao adicionar nova imagem', () => {
      const imagens = makeImagens(); // principal é a [0]
      const result = addImage(imagens, { altText: 'nova foto' });
      expect(countPrincipal(result)).toBe(1);
      expect(result[0].isPrincipal).toBe(true);
      expect(result[3].isPrincipal).toBe(false);
    });

    it('mantém exatamente uma principal mesmo se a nova vier marcada', () => {
      const imagens = makeImagens(); // principal é a [0]
      const result = addImage(imagens, { altText: 'nova foto', isPrincipal: true });
      expect(countPrincipal(result)).toBe(1);
    });
  });

  describe('reorder', () => {
    it('move a imagem de fromIndex para toIndex (Req 3.7)', () => {
      const imagens = makeImagens();
      const result = reorder(imagens, 0, 2);
      expect(result.map((i) => i.altText)).toEqual([
        'segunda foto',
        'terceira foto',
        'primeira foto'
      ]);
      // não muta a original
      expect(imagens[0].altText).toBe('primeira foto');
    });

    it('preserva a flag de principal na imagem movida (Req 3.3)', () => {
      const imagens = makeImagens(); // principal é a [0]
      const result = reorder(imagens, 0, 2);
      expect(countPrincipal(result)).toBe(1);
      expect(result[2].isPrincipal).toBe(true); // a principal foi movida ao fim
    });

    it('é no-op defensivo para índices inválidos', () => {
      const imagens = makeImagens();
      expect(reorder(imagens, -1, 1)).toBe(imagens);
      expect(reorder(imagens, 0, 10)).toBe(imagens);
      expect(reorder(imagens, 1.5, 0)).toBe(imagens);
    });
  });

  describe('invariante da imagem principal (Req 3.3) — operações combinadas', () => {
    it('mantém exatamente uma principal após uma sequência de operações', () => {
      let imagens = makeImagens();
      imagens = setPrincipal(imagens, 2);
      imagens = addImage(imagens, { altText: 'quarta foto' });
      imagens = removeImage(imagens, 2); // remove a principal atual
      imagens = reorder(imagens, 0, 2);
      expect(imagens.length).toBeGreaterThan(0);
      expect(countPrincipal(imagens)).toBe(1);
    });
  });
});

describe('variantMapper — validateImageFile (Tarefa 7.1)', () => {
  it('aceita um arquivo de imagem dentro do tamanho máximo (Req 8.2/8.3)', () => {
    const result = validateImageFile(makeFile({ type: 'image/png', size: 2 * 1024 * 1024 }));
    expect(result).toEqual({ ok: true, error: null });
  });

  it('aceita diferentes tipos de imagem (jpeg, png, webp)', () => {
    ['image/jpeg', 'image/png', 'image/webp'].forEach((type) => {
      expect(validateImageFile(makeFile({ type })).ok).toBe(true);
    });
  });

  it('rejeita arquivo cujo tipo não é imagem, informando os formatos aceitos (Req 8.2)', () => {
    const result = validateImageFile(makeFile({ type: 'application/pdf', size: 1024 }));
    expect(result.ok).toBe(false);
    expect(result.error).toBe(MSG_TIPO_INVALIDO);
  });

  it('rejeita arquivo sem type como tipo inválido', () => {
    expect(validateImageFile({ size: 1024 }).ok).toBe(false);
    expect(validateImageFile({ size: 1024 }).error).toBe(MSG_TIPO_INVALIDO);
  });

  it('rejeita entrada ausente (null/undefined) como tipo inválido', () => {
    expect(validateImageFile(null)).toEqual({ ok: false, error: MSG_TIPO_INVALIDO });
    expect(validateImageFile(undefined)).toEqual({ ok: false, error: MSG_TIPO_INVALIDO });
  });

  it('rejeita imagem cujo tamanho bruto excede MAX_RAW_MB, informando o máximo (Req 8.3)', () => {
    const size = (MAX_RAW_MB + 1) * 1024 * 1024;
    const result = validateImageFile(makeFile({ type: 'image/jpeg', size }));
    expect(result.ok).toBe(false);
    expect(result.error).toContain(`Máximo permitido: ${MAX_RAW_MB}MB.`);
    expect(result.error).toContain('11.0MB');
  });

  it('aceita imagem exatamente no limite de MAX_RAW_MB (não excede)', () => {
    const size = MAX_RAW_MB * 1024 * 1024;
    expect(validateImageFile(makeFile({ type: 'image/jpeg', size })).ok).toBe(true);
  });

  it('prioriza a rejeição por tipo antes da verificação de tamanho', () => {
    const size = (MAX_RAW_MB + 5) * 1024 * 1024;
    const result = validateImageFile(makeFile({ type: 'text/plain', size }));
    expect(result.error).toBe(MSG_TIPO_INVALIDO);
  });
});

describe('variantMapper — deserializeFromApi (Tarefa 3.1)', () => {
  /** Constrói uma variação de API (Opção A) com defaults sobrescrevíveis. */
  const makeVariacaoApi = (overrides = {}) => ({
    id: 'v1',
    sku: 'SKU-1',
    cor: 'Azul',
    tamanho: ['P'],
    estoque: 5,
    custoUnitario: 10,
    precoVenda: 30,
    peso: 0.2,
    dimensoes: { altura: 1, largura: 2, comprimento: 3 },
    temDesconto: false,
    precoOriginal: null,
    imagens: [
      { id: 'i1', url: 'http://x/1.jpg', path: 'p/1', altText: 'foto azul um', isPrincipal: true, order: 0 }
    ],
    ...overrides
  });

  it('agrupa variações por cor (Req 6.1)', () => {
    const variacoes = [
      makeVariacaoApi({ cor: 'Azul', tamanho: ['P'], estoque: 5 }),
      makeVariacaoApi({ cor: 'Azul', tamanho: ['M'], estoque: 3 }),
      makeVariacaoApi({ cor: 'Vermelho', tamanho: ['P'], estoque: 7 })
    ];
    const result = deserializeFromApi(variacoes);
    expect(result).toHaveLength(2);
    expect(result.map((c) => c.cor)).toEqual(['Azul', 'Vermelho']);
  });

  it('reconstrói tamanhos como união e estoquePorTamanho por tamanho', () => {
    const variacoes = [
      makeVariacaoApi({ cor: 'Azul', tamanho: ['P'], estoque: 5 }),
      makeVariacaoApi({ cor: 'Azul', tamanho: ['M'], estoque: 3 }),
      makeVariacaoApi({ cor: 'Azul', tamanho: ['G'], estoque: 0 })
    ];
    const [azul] = deserializeFromApi(variacoes);
    expect(azul.tamanhos).toEqual(['P', 'M', 'G']);
    expect(azul.estoquePorTamanho).toEqual({ P: 5, M: 3, G: 0 });
  });

  it('usa as imagens da primeira variação do grupo', () => {
    const variacoes = [
      makeVariacaoApi({
        cor: 'Azul',
        tamanho: ['P'],
        imagens: [{ id: 'a', url: 'u-a', altText: 'primeira imagem', isPrincipal: true, order: 0 }]
      }),
      makeVariacaoApi({
        cor: 'Azul',
        tamanho: ['M'],
        imagens: [{ id: 'b', url: 'u-b', altText: 'segunda imagem', isPrincipal: true, order: 0 }]
      })
    ];
    const [azul] = deserializeFromApi(variacoes);
    expect(azul.imagens).toHaveLength(1);
    expect(azul.imagens[0].id).toBe('a');
    expect(azul.imagens[0].url).toBe('u-a');
  });

  it('preserva SKU por tamanho', () => {
    const variacoes = [
      makeVariacaoApi({ cor: 'Azul', tamanho: ['P'], sku: 'MAIO-AZUL-P' }),
      makeVariacaoApi({ cor: 'Azul', tamanho: ['M'], sku: 'MAIO-AZUL-M' })
    ];
    const [azul] = deserializeFromApi(variacoes);
    expect(azul.skuPorTamanho).toEqual({ P: 'MAIO-AZUL-P', M: 'MAIO-AZUL-M' });
  });

  describe('desserialização defensiva de dados legados (Req 6.1)', () => {
    it('tolera `tamanho` como string em vez de array', () => {
      const variacoes = [makeVariacaoApi({ cor: 'Azul', tamanho: 'P', estoque: 4 })];
      const [azul] = deserializeFromApi(variacoes);
      expect(azul.tamanhos).toEqual(['P']);
      expect(azul.estoquePorTamanho).toEqual({ P: 4 });
    });

    it('trata `estoque` ausente como zero', () => {
      const variacoes = [makeVariacaoApi({ cor: 'Azul', tamanho: ['P'], estoque: undefined })];
      const [azul] = deserializeFromApi(variacoes);
      expect(azul.estoquePorTamanho).toEqual({ P: 0 });
    });

    it('mantém a ordem dada quando as imagens não têm `order`', () => {
      const variacoes = [
        makeVariacaoApi({
          cor: 'Azul',
          imagens: [
            { id: 'x', url: 'u-x', altText: 'imagem x aa', isPrincipal: true },
            { id: 'y', url: 'u-y', altText: 'imagem y aa', isPrincipal: false },
            { id: 'z', url: 'u-z', altText: 'imagem z aa', isPrincipal: false }
          ]
        })
      ];
      const [azul] = deserializeFromApi(variacoes);
      expect(azul.imagens.map((i) => i.id)).toEqual(['x', 'y', 'z']);
      expect(azul.imagens.map((i) => i.order)).toEqual([0, 1, 2]);
    });

    it('ordena imagens por `order` quando presente', () => {
      const variacoes = [
        makeVariacaoApi({
          cor: 'Azul',
          imagens: [
            { id: 'x', url: 'u-x', altText: 'imagem x aa', isPrincipal: false, order: 2 },
            { id: 'y', url: 'u-y', altText: 'imagem y aa', isPrincipal: true, order: 0 },
            { id: 'z', url: 'u-z', altText: 'imagem z aa', isPrincipal: false, order: 1 }
          ]
        })
      ];
      const [azul] = deserializeFromApi(variacoes);
      expect(azul.imagens.map((i) => i.id)).toEqual(['y', 'z', 'x']);
      expect(azul.imagens.map((i) => i.order)).toEqual([0, 1, 2]);
    });

    it('variação legada com múltiplos tamanhos aplica o mesmo estoque a cada tamanho', () => {
      const variacoes = [makeVariacaoApi({ cor: 'Azul', tamanho: ['P', 'M', 'G'], estoque: 8 })];
      const [azul] = deserializeFromApi(variacoes);
      expect(azul.tamanhos).toEqual(['P', 'M', 'G']);
      expect(azul.estoquePorTamanho).toEqual({ P: 8, M: 8, G: 8 });
    });
  });

  it('retorna [] para entradas não-array', () => {
    expect(deserializeFromApi(null)).toEqual([]);
    expect(deserializeFromApi(undefined)).toEqual([]);
    expect(deserializeFromApi({})).toEqual([]);
  });

  it('ignora entradas inválidas dentro do array', () => {
    const variacoes = [null, makeVariacaoApi({ cor: 'Azul', tamanho: ['P'] }), undefined];
    const result = deserializeFromApi(variacoes);
    expect(result).toHaveLength(1);
    expect(result[0].cor).toBe('Azul');
  });

  describe('sanidade de ida e volta (round-trip manual)', () => {
    it('deserialize(serialize(x)) preserva cores, tamanhos, estoque e imagens', () => {
      const original = [
        createColorVariation({
          cor: 'Azul',
          precoVenda: 49.9,
          custoUnitario: 20,
          peso: 0.3,
          dimensoes: { altura: 5, largura: 10, comprimento: 15 },
          tamanhos: ['P', 'M', 'G'],
          estoquePorTamanho: { P: 10, M: 5, G: 0 },
          imagens: [
            createImagem({ url: 'http://x/azul-1.jpg', altText: 'maio azul frente', isPrincipal: true, order: 0 }),
            createImagem({ url: 'http://x/azul-2.jpg', altText: 'maio azul costas', isPrincipal: false, order: 1 })
          ]
        }),
        createColorVariation({
          cor: 'Vermelho',
          precoVenda: 49.9,
          custoUnitario: 20,
          peso: 0.3,
          dimensoes: { altura: 5, largura: 10, comprimento: 15 },
          tamanhos: ['P', 'M'],
          estoquePorTamanho: { P: 2, M: 0 },
          imagens: [
            createImagem({ url: 'http://x/verm-1.jpg', altText: 'maio vermelho frente', isPrincipal: true, order: 0 })
          ]
        })
      ];

      const { variacoes } = serializeToApi(original, { categoria: 'Maiôs', nome: 'Maiô', descricao: 'x'.repeat(60) });
      const roundTripped = deserializeFromApi(variacoes);

      expect(roundTripped).toHaveLength(2);

      const [azul, vermelho] = roundTripped;

      expect(azul.cor).toBe('Azul');
      expect(azul.tamanhos).toEqual(['P', 'M', 'G']);
      expect(azul.estoquePorTamanho).toEqual({ P: 10, M: 5, G: 0 });
      expect(azul.imagens.map((i) => i.url)).toEqual(['http://x/azul-1.jpg', 'http://x/azul-2.jpg']);
      expect(azul.imagens.map((i) => i.altText)).toEqual(['maio azul frente', 'maio azul costas']);
      expect(azul.imagens.map((i) => i.isPrincipal)).toEqual([true, false]);
      expect(azul.imagens.map((i) => i.order)).toEqual([0, 1]);

      expect(vermelho.cor).toBe('Vermelho');
      expect(vermelho.tamanhos).toEqual(['P', 'M']);
      expect(vermelho.estoquePorTamanho).toEqual({ P: 2, M: 0 });
      expect(vermelho.imagens.map((i) => i.url)).toEqual(['http://x/verm-1.jpg']);
    });
  });
});

describe('variantMapper — validateProduct (Tarefa 5.1)', () => {
  // Nome/descrição que satisfazem os mínimos (NOME_MIN=3, DESCRICAO_MIN=50).
  const NOME_OK = 'Maiô manga longa';
  const DESC_OK = 'x'.repeat(DESCRICAO_MIN);

  /** Uma cor totalmente válida: nome, imagem com altText ok, tamanho, estoque e preço. */
  const makeValidColor = (overrides = {}) =>
    createColorVariation({
      cor: 'Azul',
      precoVenda: 49.9,
      tamanhos: ['P', 'M'],
      estoquePorTamanho: { P: 10, M: 0 },
      imagens: [
        createImagem({
          url: 'http://x/azul-1.jpg',
          altText: 'maiô azul frente',
          isPrincipal: true,
          order: 0
        })
      ],
      ...overrides
    });

  /** Encontra erros por escopo/campo. */
  const findError = (errors, scope, field) =>
    errors.filter((e) => e.scope === scope && e.field === field);

  describe('produto válido', () => {
    it('aceita um produto totalmente válido (ok=true, sem erros)', () => {
      const result = validateProduct(NOME_OK, DESC_OK, [makeValidColor()]);
      expect(result.ok).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('aceita imagem com fonte via `file` (upload novo) e altText suficiente', () => {
      const cv = makeValidColor({
        imagens: [
          createImagem({
            file: makeFile(),
            altText: 'foto nova valida',
            isPrincipal: true
          })
        ]
      });
      expect(validateProduct(NOME_OK, DESC_OK, [cv]).ok).toBe(true);
    });

    it('aceita estoque não informado (vazio) tratando como zero — Req 4.6', () => {
      const cv = makeValidColor({ tamanhos: ['P', 'M'], estoquePorTamanho: {} });
      expect(validateProduct(NOME_OK, DESC_OK, [cv]).ok).toBe(true);
    });

    it('aceita altText exatamente no comprimento mínimo', () => {
      const cv = makeValidColor({
        imagens: [createImagem({ url: 'u', altText: 'a'.repeat(ALT_TEXT_MIN), isPrincipal: true })]
      });
      expect(validateProduct(NOME_OK, DESC_OK, [cv]).ok).toBe(true);
    });
  });

  describe('dados gerais do produto', () => {
    it('rejeita nome < NOME_MIN (Req 1.2)', () => {
      const result = validateProduct('ab', DESC_OK, [makeValidColor()]);
      expect(result.ok).toBe(false);
      const errs = findError(result.errors, 'produto', 'nome');
      expect(errs).toHaveLength(1);
      expect(errs[0].index).toBe(-1);
    });

    it('rejeita nome vazio ou só espaços (Req 1.2)', () => {
      expect(validateProduct('   ', DESC_OK, [makeValidColor()]).ok).toBe(false);
      expect(validateProduct('', DESC_OK, [makeValidColor()]).ok).toBe(false);
      expect(validateProduct(null, DESC_OK, [makeValidColor()]).ok).toBe(false);
    });

    it('rejeita descrição < DESCRICAO_MIN (Req 1.3)', () => {
      const result = validateProduct(NOME_OK, 'curta', [makeValidColor()]);
      expect(result.ok).toBe(false);
      const errs = findError(result.errors, 'produto', 'descricao');
      expect(errs).toHaveLength(1);
      expect(errs[0].index).toBe(-1);
    });

    it('aceita nome/descrição exatamente nos mínimos', () => {
      const nome = 'a'.repeat(NOME_MIN);
      const desc = 'a'.repeat(DESCRICAO_MIN);
      expect(validateProduct(nome, desc, [makeValidColor()]).ok).toBe(true);
    });
  });

  describe('nível de cor', () => {
    it('rejeita cor com nome vazio (Req 2.2)', () => {
      const cv = makeValidColor({ cor: '   ' });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(result.ok).toBe(false);
      const errs = findError(result.errors, 'cor', 'cor');
      expect(errs).toHaveLength(1);
      expect(errs[0].index).toBe(0);
    });

    it('rejeita cores duplicadas ignorando caixa/espaços (Req 2.6)', () => {
      const result = validateProduct(NOME_OK, DESC_OK, [
        makeValidColor({ cor: 'Azul' }),
        makeValidColor({ cor: '  azul ' })
      ]);
      expect(result.ok).toBe(false);
      const dup = findError(result.errors, 'cor', 'cor');
      // A segunda ocorrência (index 1) é sinalizada como duplicada.
      expect(dup).toHaveLength(1);
      expect(dup[0].index).toBe(1);
      expect(dup[0].message).toMatch(/duplicada/i);
    });

    it('rejeita preço de venda <= 0 (Req 4.8)', () => {
      const zero = validateProduct(NOME_OK, DESC_OK, [makeValidColor({ precoVenda: 0 })]);
      expect(zero.ok).toBe(false);
      expect(findError(zero.errors, 'cor', 'precoVenda')).toHaveLength(1);

      const neg = validateProduct(NOME_OK, DESC_OK, [makeValidColor({ precoVenda: -5 })]);
      expect(findError(neg.errors, 'cor', 'precoVenda')).toHaveLength(1);

      const vazio = validateProduct(NOME_OK, DESC_OK, [makeValidColor({ precoVenda: '' })]);
      expect(findError(vazio.errors, 'cor', 'precoVenda')).toHaveLength(1);

      const naoNum = validateProduct(NOME_OK, DESC_OK, [makeValidColor({ precoVenda: 'abc' })]);
      expect(findError(naoNum.errors, 'cor', 'precoVenda')).toHaveLength(1);
    });

    it('rejeita cor sem nenhum tamanho selecionado (Req 4.2)', () => {
      const cv = makeValidColor({ tamanhos: [], estoquePorTamanho: {} });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(result.ok).toBe(false);
      expect(findError(result.errors, 'cor', 'tamanhos')).toHaveLength(1);
    });
  });

  describe('imagens', () => {
    it('rejeita cor sem nenhuma imagem com fonte (Req 3.2)', () => {
      // imagem default (createColorVariation) não tem file/url/path.
      const cv = makeValidColor({ imagens: [createImagem({ isPrincipal: true })] });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(result.ok).toBe(false);
      expect(findError(result.errors, 'cor', 'imagens')).toHaveLength(1);
    });

    it('rejeita cor com lista de imagens vazia (Req 3.2)', () => {
      const cv = makeValidColor({ imagens: [] });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(findError(result.errors, 'cor', 'imagens')).toHaveLength(1);
    });

    it('rejeita imagem presente com altText < ALT_TEXT_MIN, apontando a imagem (Req 3.6)', () => {
      const cv = makeValidColor({
        imagens: [createImagem({ url: 'http://x/1.jpg', altText: 'curto', isPrincipal: true })]
      });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(result.ok).toBe(false);
      const errs = findError(result.errors, 'imagem', 'imagens.0.altText');
      expect(errs).toHaveLength(1);
      expect(errs[0].index).toBe(0);
    });

    it('aponta o índice correto de múltiplas imagens com altText curto', () => {
      const cv = makeValidColor({
        imagens: [
          createImagem({ url: 'u0', altText: 'foto azul ok frente', isPrincipal: true }),
          createImagem({ url: 'u1', altText: 'curto', isPrincipal: false }),
          createImagem({ url: 'u2', altText: 'x', isPrincipal: false })
        ]
      });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      const altErrs = result.errors.filter((e) => e.scope === 'imagem');
      expect(altErrs.map((e) => e.field).sort()).toEqual([
        'imagens.1.altText',
        'imagens.2.altText'
      ]);
      // Existe imagem válida (a [0]), então não sinaliza 'cor'/'imagens'.
      expect(findError(result.errors, 'cor', 'imagens')).toHaveLength(0);
    });
  });

  describe('estoque por Item_de_Estoque', () => {
    it('rejeita estoque negativo, apontando o tamanho (Req 4.5)', () => {
      const cv = makeValidColor({ tamanhos: ['P', 'M'], estoquePorTamanho: { P: -3, M: 5 } });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(result.ok).toBe(false);
      const errs = findError(result.errors, 'estoque', 'estoquePorTamanho.P');
      expect(errs).toHaveLength(1);
      expect(errs[0].index).toBe(0);
    });

    it('rejeita estoque não numérico (Req 4.5)', () => {
      const cv = makeValidColor({ tamanhos: ['P'], estoquePorTamanho: { P: 'abc' } });
      const result = validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(findError(result.errors, 'estoque', 'estoquePorTamanho.P')).toHaveLength(1);
    });

    it('aceita estoque zero e não informado (Req 4.6)', () => {
      const cv = makeValidColor({ tamanhos: ['P', 'M', 'G'], estoquePorTamanho: { P: 0, M: '' } });
      // G não informado
      expect(validateProduct(NOME_OK, DESC_OK, [cv]).ok).toBe(true);
    });
  });

  describe('múltiplas violações e múltiplas cores', () => {
    it('acumula erros de várias regras (Property 7 — sinaliza cada ofensor)', () => {
      const cvInvalida = createColorVariation({
        cor: '',                      // 2.2
        precoVenda: 0,                // 4.8
        tamanhos: [],                 // 4.2
        estoquePorTamanho: {},
        imagens: [createImagem({ isPrincipal: true })] // 3.2 (sem fonte)
      });
      const result = validateProduct('ab', 'curta', [cvInvalida]);
      expect(result.ok).toBe(false);
      const signature = result.errors.map((e) => `${e.scope}:${e.field}`).sort();
      expect(signature).toEqual([
        'cor:cor',
        'cor:imagens',
        'cor:precoVenda',
        'cor:tamanhos',
        'produto:descricao',
        'produto:nome'
      ]);
    });

    it('reporta o índice da cor correta em produtos com várias cores', () => {
      const result = validateProduct(NOME_OK, DESC_OK, [
        makeValidColor({ cor: 'Azul' }),
        makeValidColor({ cor: 'Vermelho', tamanhos: [], estoquePorTamanho: {} }) // 4.2 na cor 1
      ]);
      expect(result.ok).toBe(false);
      const errs = findError(result.errors, 'cor', 'tamanhos');
      expect(errs).toHaveLength(1);
      expect(errs[0].index).toBe(1);
    });
  });

  describe('entradas degeneradas', () => {
    it('trata colorVariations não-array como sem cores', () => {
      expect(validateProduct(NOME_OK, DESC_OK, null).ok).toBe(true);
      expect(validateProduct(NOME_OK, DESC_OK, undefined).ok).toBe(true);
    });

    it('não muta as entradas (função pura)', () => {
      const cv = makeValidColor();
      const snapshot = JSON.stringify(cv);
      validateProduct(NOME_OK, DESC_OK, [cv]);
      expect(JSON.stringify(cv)).toBe(snapshot);
    });
  });
});

// ===========================================================================
// Property-based tests (fast-check) — serializeToApi / generateSku
// Feature: product-color-size-variants
//
// Geradores robustos para entradas tipo-ColorVariation: cores, tamanhos,
// estoque por tamanho (possivelmente ausente/vazio), imagens com/sem `file`,
// e dados gerais do produto.
// ===========================================================================

describe('variantMapper — property-based tests (serializeToApi)', () => {
  // --- Geradores compartilhados --------------------------------------------

  const arbColorName = fc.constantFrom(
    'Azul', 'Vermelho', 'Verde', 'Preto', 'Branco',
    'Amarelo', 'Rosa', 'Roxo', 'Cinza', 'Marrom'
  );

  const arbTamanho = fc.constantFrom(...TAMANHOS_SUGERIDOS);

  // Estoque por tamanho: número informado (>=0), string vazia (=> 0) ou
  // ausente (undefined => 0). Cobre Req 4.6 (default zero).
  const arbStock = fc.oneof(
    fc.integer({ min: 0, max: 9999 }),
    fc.constant(''),
    fc.constant(undefined)
  );

  // Especificação de tamanho+estoque com tamanho ÚNICO na cor.
  const arbSizeSpecs = fc.uniqueArray(
    fc.record({ tamanho: arbTamanho, stock: arbStock }),
    { minLength: 1, maxLength: 8, selector: (s) => s.tamanho }
  );

  // Especificação de imagem: nova (com `file`) OU existente (com `url`/`path`).
  const arbImageSpec = fc.oneof(
    fc.record({
      kind: fc.constant('new'),
      altText: fc.string({ maxLength: 30 }),
      size: fc.integer({ min: 1, max: 2000000 })
    }),
    fc.record({
      kind: fc.constant('existing-url'),
      altText: fc.string({ maxLength: 30 })
    }),
    fc.record({
      kind: fc.constant('existing-path'),
      altText: fc.string({ maxLength: 30 })
    })
  );

  const arbImageSpecs = fc.array(arbImageSpec, { minLength: 1, maxLength: 5 });

  const arbProdutoGeral = fc.record({
    nome: fc.string({ maxLength: 40 }),
    descricao: fc.string({ maxLength: 80 }),
    categoria: fc.string({ maxLength: 20 }),
    marca: fc.string({ maxLength: 20 }),
    tags: fc.array(fc.string({ maxLength: 10 }), { maxLength: 5 })
  });

  /** Estoque esperado após toEstoque: número finito é preservado; resto => 0. */
  const expectedStock = (stock) =>
    typeof stock === 'number' && Number.isFinite(stock) ? stock : 0;

  /** Constrói uma Imagem (modelo de UI) a partir da spec. */
  const buildImagem = (spec, idx) => {
    if (spec.kind === 'new') {
      return createImagem({
        altText: spec.altText,
        isPrincipal: idx === 0,
        file: { name: `nova-${idx}.jpg`, type: 'image/jpeg', size: spec.size }
      });
    }
    if (spec.kind === 'existing-url') {
      return createImagem({
        altText: spec.altText,
        isPrincipal: idx === 0,
        id: `id-${idx}`,
        url: `http://x/${idx}.jpg`
      });
    }
    return createImagem({
      altText: spec.altText,
      isPrincipal: idx === 0,
      path: `products/${idx}.png`
    });
  };

  /** Constrói uma ColorVariation (modelo de UI) a partir das specs. */
  const buildCv = (cor, sizeSpecs, imageSpecs, overrides = {}) => {
    const tamanhos = sizeSpecs.map((s) => s.tamanho);
    const estoquePorTamanho = {};
    sizeSpecs.forEach((s) => {
      if (s.stock !== undefined) estoquePorTamanho[s.tamanho] = s.stock;
    });
    const imagens = imageSpecs.map((sp, i) => buildImagem(sp, i));
    return createColorVariation({
      cor,
      precoVenda: 10,
      custoUnitario: 5,
      peso: 0.2,
      tamanhos,
      estoquePorTamanho,
      imagens,
      ...overrides
    });
  };

  // -------------------------------------------------------------------------
  // Property 3
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 3: Expansão cor→variações com estoque por tamanho e default zero
  it('Property 3: expande cada cor em |T| variações com estoque por tamanho e default zero', () => {
    fc.assert(
      fc.property(
        arbColorName,
        arbSizeSpecs,
        arbImageSpecs,
        fc.boolean(),
        (cor, sizeSpecs, imageSpecs, duplicar) => {
          const cv = buildCv(cor, sizeSpecs, imageSpecs);
          // Injeta tamanhos duplicados para verificar que a serialização
          // nunca produz tamanhos duplicados na mesma cor.
          if (duplicar) {
            cv.tamanhos = [...cv.tamanhos, ...cv.tamanhos];
          }

          const uniqueTamanhos = sizeSpecs.map((s) => s.tamanho);
          const { variacoes } = serializeToApi([cv], { categoria: 'Cat' });

          // Exatamente |T| variações (T = tamanhos únicos da cor).
          expect(variacoes).toHaveLength(uniqueTamanhos.length);

          // Cada variação tem tamanho de um único elemento e sem duplicados.
          const outTamanhos = variacoes.map((v) => {
            expect(Array.isArray(v.tamanho)).toBe(true);
            expect(v.tamanho).toHaveLength(1);
            return v.tamanho[0];
          });
          expect(new Set(outTamanhos).size).toBe(outTamanhos.length);
          expect(outTamanhos).toEqual(uniqueTamanhos);

          // Estoque igual ao informado; 0 quando não informado (ou vazio).
          sizeSpecs.forEach((s) => {
            const v = variacoes.find((x) => x.tamanho[0] === s.tamanho);
            expect(v.estoque).toBe(expectedStock(s.stock));
          });
        }
      ),
      { numRuns: 200 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 2
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 2: Dados gerais aplicados a todas as variações
  it('Property 2: propaga os dados gerais (nome, descrição, categoria, marca, tags) a toda variação', () => {
    fc.assert(
      fc.property(
        arbProdutoGeral,
        fc.uniqueArray(arbColorName, { minLength: 1, maxLength: 4 }),
        arbSizeSpecs,
        arbImageSpecs,
        (produtoGeral, cores, sizeSpecs, imageSpecs) => {
          const colorVariations = cores.map((cor) =>
            buildCv(cor, sizeSpecs, imageSpecs)
          );
          const { variacoes } = serializeToApi(colorVariations, produtoGeral);

          // Deve haver ao menos uma variação (cada cor tem >= 1 tamanho).
          expect(variacoes.length).toBeGreaterThan(0);

          variacoes.forEach((v) => {
            expect(v.nome).toEqual(produtoGeral.nome);
            expect(v.descricao).toEqual(produtoGeral.descricao);
            expect(v.categoria).toEqual(produtoGeral.categoria);
            expect(v.marca).toEqual(produtoGeral.marca);
            expect(v.tags).toEqual(produtoGeral.tags);
          });
        }
      ),
      { numRuns: 150 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 4
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 4: SKU gerado para todo Item_de_Estoque sem SKU manual
  it('Property 4: gera SKU não vazio e determinístico para toda variação sem SKU manual', () => {
    fc.assert(
      fc.property(
        fc.record({ categoria: fc.string({ maxLength: 20 }) }),
        fc.uniqueArray(arbColorName, { minLength: 1, maxLength: 4 }),
        arbSizeSpecs,
        arbImageSpecs,
        (produtoGeral, cores, sizeSpecs, imageSpecs) => {
          // Sem SKU manual: buildCv deixa skuPorTamanho vazio ({}).
          const colorVariations = cores.map((cor) =>
            buildCv(cor, sizeSpecs, imageSpecs)
          );
          const categoriaLabel =
            produtoGeral.categoriaLabel != null
              ? produtoGeral.categoriaLabel
              : produtoGeral.categoria;

          const { variacoes } = serializeToApi(colorVariations, produtoGeral);
          expect(variacoes.length).toBeGreaterThan(0);

          variacoes.forEach((v) => {
            expect(typeof v.sku).toBe('string');
            expect(v.sku.length).toBeGreaterThan(0);
            // Determinístico: derivado de categoria+cor+tamanho.
            expect(v.sku).toBe(
              generateSku(categoriaLabel, v.cor, v.tamanho[0])
            );
          });

          // Determinismo entre execuções: mesmas entradas => mesmos SKUs.
          const again = serializeToApi(colorVariations, produtoGeral).variacoes;
          expect(again.map((v) => v.sku)).toEqual(variacoes.map((v) => v.sku));
        }
      ),
      { numRuns: 150 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 6
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 6: Preservação da ordem das imagens
  it('Property 6: preserva a ordem das imagens atribuindo `order` crescente coerente com a posição', () => {
    fc.assert(
      fc.property(
        arbColorName,
        arbSizeSpecs,
        arbImageSpecs,
        (cor, sizeSpecs, imageSpecs) => {
          const cv = buildCv(cor, sizeSpecs, imageSpecs);
          const expectedAltTexts = cv.imagens.map((img) => String(img.altText));

          const { variacoes } = serializeToApi([cv], { categoria: 'Cat' });

          variacoes.forEach((v) => {
            // `order` crescente coerente com a posição (0..n-1).
            expect(v.imagens.map((img) => img.order)).toEqual(
              expectedAltTexts.map((_, i) => i)
            );
            // A sequência de imagens preserva a ordem definida.
            expect(v.imagens.map((img) => img.altText)).toEqual(expectedAltTexts);
          });
        }
      ),
      { numRuns: 150 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 10
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 10: Coleta apenas de arquivos de imagem novos
  it('Property 10: coleta em `files` apenas as imagens novas, preservando as existentes no productData', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(arbColorName, { minLength: 1, maxLength: 4 }),
        arbSizeSpecs,
        fc.array(arbImageSpec, { minLength: 1, maxLength: 6 }),
        (cores, sizeSpecs, imageSpecs) => {
          const colorVariations = cores.map((cor) =>
            buildCv(cor, sizeSpecs, imageSpecs)
          );

          const { variacoes, files } = serializeToApi(colorVariations, {
            categoria: 'Cat'
          });

          // Contrato do backend: casamento por ORDEM. A contagem e a ordem de
          // `files` devem espelhar EXATAMENTE os slots de imagem nova (sem
          // `url`/`path`) na varredura variação→imagem de `variacoes`.
          const isNewSlot = (im) => !im.url && !im.path;
          const totalNovos = variacoes.reduce(
            (n, v) => n + v.imagens.filter(isNewSlot).length,
            0
          );
          expect(files).toHaveLength(totalNovos);

          // Ordem esperada: para cada cor, para cada tamanho, para cada imagem
          // nova (na ordem das imagens da cor).
          const numSizes = sizeSpecs.length; // sizeSpecs é único por tamanho
          const expectedOrder = [];
          cores.forEach((cor) => {
            for (let s = 0; s < numSizes; s++) {
              imageSpecs.forEach((spec, idx) => {
                if (spec.kind === 'new') {
                  expectedOrder.push(`${cor}#${idx}`);
                }
              });
            }
          });
          expect(files.map((e) => `${e.cor}#${e.imagemIndex}`)).toEqual(expectedOrder);

          // Todo arquivo coletado corresponde a uma imagem NOVA real (com file).
          files.forEach((entry) => {
            expect(cores).toContain(entry.cor);
            const cv = colorVariations.find((c) => c.cor === entry.cor);
            const img = cv.imagens[entry.imagemIndex];
            expect(img).toBeDefined();
            expect(img.file).toBeTruthy();
            expect(img.url).toBeFalsy();
            expect(img.path).toBeFalsy();
            expect(entry.file).toBe(img.file);
          });

          // Imagens novas no JSON NÃO carregam `url`/`path` (marcador de nova);
          // imagens existentes preservam a chave que possuem.
          variacoes.forEach((v) => {
            imageSpecs.forEach((spec, idx) => {
              const im = v.imagens[idx];
              if (spec.kind === 'new') {
                expect(im.url).toBeUndefined();
                expect(im.path).toBeUndefined();
              } else if (spec.kind === 'existing-url') {
                expect(im.url).toBeTruthy();
              } else if (spec.kind === 'existing-path') {
                expect(im.path).toBeTruthy();
              }
            });
          });
        }
      ),
      { numRuns: 150 }
    );
  });

  // -------------------------------------------------------------------------
  // Regressão: casamento por ordem em produto multi-cor / multi-tamanho
  // (bug: imagem sumia/trocava de cor ao salvar porque `files` era coletado
  // uma vez por cor, mas os slots eram replicados por tamanho no productData).
  // -------------------------------------------------------------------------
  it('Regressão: files casa em ordem com os slots de imagem nova de cada variação (multi-cor/tamanho)', () => {
    const fileAzul = { name: 'azul.jpg', type: 'image/jpeg', size: 1000 };
    const fileRosa = { name: 'rosa.jpg', type: 'image/jpeg', size: 1000 };

    const cores = [
      createColorVariation({
        cor: 'Azul',
        precoVenda: 100,
        tamanhos: ['P', 'M', 'G'], // 3 tamanhos
        estoquePorTamanho: { P: 1, M: 1, G: 1 },
        imagens: [createImagem({ file: fileAzul, altText: 'azul frente', isPrincipal: true })]
      }),
      createColorVariation({
        cor: 'Rosa',
        precoVenda: 100,
        tamanhos: ['GG'], // 1 tamanho
        estoquePorTamanho: { GG: 1 },
        imagens: [createImagem({ file: fileRosa, altText: 'rosa frente', isPrincipal: true })]
      })
    ];

    const { variacoes, files } = serializeToApi(cores, { categoria: 'Cat' });

    // 3 variações Azul + 1 Rosa; cada uma com 1 slot de imagem nova.
    const newSlots = variacoes.reduce(
      (n, v) => n + v.imagens.filter((im) => !im.url && !im.path).length,
      0
    );
    expect(newSlots).toBe(4);
    expect(files).toHaveLength(4);

    // A ordem dos arquivos casa 1:1 com a varredura das variações:
    // Azul(P), Azul(M), Azul(G), Rosa(GG).
    expect(files.map((f) => f.file)).toEqual([fileAzul, fileAzul, fileAzul, fileRosa]);
    expect(files.map((f) => f.cor)).toEqual(['Azul', 'Azul', 'Azul', 'Rosa']);
  });
});

// ===========================================================================
// Property-based tests (fast-check) — round trip, reducers e validação de arquivo
// Feature: product-color-size-variants
//
// Cobre: Property 1 (ida e volta UI<->API), Property 9 (restrições de remoção
// de cor), Property 5 (invariante de imagem principal por cor) e Property 12
// (rejeição de arquivos inválidos por tipo e por tamanho bruto).
// ===========================================================================

describe('variantMapper — property-based tests (round trip / reducers / arquivo)', () => {
  const arbColorName = fc.constantFrom(
    'Azul', 'Vermelho', 'Verde', 'Preto', 'Branco',
    'Amarelo', 'Rosa', 'Roxo', 'Cinza', 'Marrom'
  );

  const arbTamanho = fc.constantFrom(...TAMANHOS_SUGERIDOS);

  // Estoque por tamanho: número (>=0), string vazia (=> 0) ou ausente (=> 0).
  const arbStock = fc.oneof(
    fc.integer({ min: 0, max: 9999 }),
    fc.constant(''),
    fc.constant(undefined)
  );

  const arbSizeSpecs = fc.uniqueArray(
    fc.record({ tamanho: arbTamanho, stock: arbStock }),
    { minLength: 1, maxLength: 8, selector: (s) => s.tamanho }
  );

  /** Estoque esperado após toEstoque: número finito é preservado; resto => 0. */
  const expectedStock = (stock) =>
    typeof stock === 'number' && Number.isFinite(stock) ? stock : 0;

  // -------------------------------------------------------------------------
  // Property 1 — Ida e volta entre modelo de UI e modelo de API (round trip)
  // -------------------------------------------------------------------------
  // Apenas imagens "existentes" (url/path, sem File), de modo que o round-trip
  // seja bem definido para dados já persistidos.
  const arbExistingImageSpec = fc.record({
    kind: fc.constantFrom('existing-url', 'existing-path'),
    altText: fc.string({ maxLength: 30 }),
    isPrincipal: fc.boolean()
  });

  const arbExistingImageSpecs = fc.array(arbExistingImageSpec, {
    minLength: 1,
    maxLength: 5
  });

  const buildExistingImagem = (spec, idx) => {
    if (spec.kind === 'existing-url') {
      return createImagem({
        id: `id-${idx}`,
        url: `http://x/${idx}.jpg`,
        altText: spec.altText,
        isPrincipal: spec.isPrincipal,
        order: idx
      });
    }
    return createImagem({
      id: `id-${idx}`,
      path: `products/${idx}.png`,
      altText: spec.altText,
      isPrincipal: spec.isPrincipal,
      order: idx
    });
  };

  const buildRoundTripCv = (cor, sizeSpecs, imageSpecs) => {
    const tamanhos = sizeSpecs.map((s) => s.tamanho);
    const estoquePorTamanho = {};
    sizeSpecs.forEach((s) => {
      if (s.stock !== undefined) estoquePorTamanho[s.tamanho] = s.stock;
    });
    const imagens = imageSpecs.map((sp, i) => buildExistingImagem(sp, i));
    return createColorVariation({
      cor,
      precoVenda: 49.9,
      custoUnitario: 20,
      peso: 0.3,
      dimensoes: { altura: 5, largura: 10, comprimento: 15 },
      tamanhos,
      estoquePorTamanho,
      imagens
    });
  };

  // Feature: product-color-size-variants, Property 1: Ida e volta entre modelo de UI e modelo de API (round trip)
  it('Property 1: deserializeFromApi(serializeToApi(x).variacoes) reproduz o modelo cor-cêntrico', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(arbColorName, { minLength: 1, maxLength: 5 }),
        fc.array(fc.tuple(arbSizeSpecs, arbExistingImageSpecs), {
          minLength: 1,
          maxLength: 5
        }),
        (cores, perColorSpecs, ) => {
          // Uma spec (tamanhos+imagens) por cor. Alinha o comprimento à qtde de cores.
          const colorVariations = cores.map((cor, i) => {
            const [sizeSpecs, imageSpecs] = perColorSpecs[i % perColorSpecs.length];
            return buildRoundTripCv(cor, sizeSpecs, imageSpecs);
          });

          const { variacoes } = serializeToApi(colorVariations, {
            categoria: 'Maiôs',
            nome: 'Produto',
            descricao: 'x'.repeat(60)
          });
          const roundTripped = deserializeFromApi(variacoes);

          // Mesma quantidade e ordem de cores.
          expect(roundTripped).toHaveLength(colorVariations.length);
          expect(roundTripped.map((c) => c.cor)).toEqual(
            colorVariations.map((c) => c.cor)
          );

          roundTripped.forEach((rt, i) => {
            const original = colorVariations[i];
            const expectedTamanhos = original.tamanhos;

            // Tamanhos preservados (ordem e conjunto).
            expect(rt.tamanhos).toEqual(expectedTamanhos);

            // estoquePorTamanho equivalente (default zero aplicado a todos).
            const expectedEstoque = {};
            expectedTamanhos.forEach((t) => {
              expectedEstoque[t] = expectedStock(original.estoquePorTamanho[t]);
            });
            expect(rt.estoquePorTamanho).toEqual(expectedEstoque);

            // Imagens: url/path/altText/isPrincipal/order preservados.
            expect(rt.imagens.map((im) => im.url)).toEqual(
              original.imagens.map((im) => im.url)
            );
            expect(rt.imagens.map((im) => im.path)).toEqual(
              original.imagens.map((im) => im.path)
            );
            expect(rt.imagens.map((im) => im.altText)).toEqual(
              original.imagens.map((im) => String(im.altText))
            );
            expect(rt.imagens.map((im) => im.isPrincipal)).toEqual(
              original.imagens.map((im) => im.isPrincipal)
            );
            expect(rt.imagens.map((im) => im.order)).toEqual(
              original.imagens.map((_, idx) => idx)
            );
          });
        }
      ),
      { numRuns: 200 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 9 — Restrições de remoção de cor
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 9: Restrições de remoção de cor
  it('Property 9: removeColor remove exatamente a cor alvo quando há >=2; é no-op com apenas uma', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(arbColorName, { minLength: 1, maxLength: 6 }),
        fc.nat(),
        (cores, seed) => {
          const list = cores.map((cor) => createColorVariation({ cor }));
          const index = seed % list.length;
          const result = removeColor(list, index);

          if (list.length === 1) {
            // Apenas uma cor: no-op, lista inalterada com exatamente uma cor.
            expect(result).toBe(list);
            expect(result).toHaveLength(1);
          } else {
            // >= 2 cores: remove exatamente a cor alvo, preserva as demais.
            expect(result).toHaveLength(list.length - 1);
            const expectedCores = cores.filter((_, i) => i !== index);
            expect(result.map((c) => c.cor)).toEqual(expectedCores);
            // A cor removida some (assumindo nomes únicos no gerador).
            expect(result.map((c) => c.cor)).not.toContain(cores[index]);
            // Entrada não mutada.
            expect(list).toHaveLength(cores.length);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 5 — Invariante de imagem principal por cor
  // -------------------------------------------------------------------------
  const arbInitialImagens = fc
    .array(fc.record({ altText: fc.string({ maxLength: 20 }) }), {
      minLength: 1,
      maxLength: 5
    })
    .map((specs) =>
      specs.map((sp, i) =>
        createImagem({
          url: `http://x/${i}.jpg`,
          altText: sp.altText,
          isPrincipal: i === 0,
          order: i
        })
      )
    );

  // Operações arbitrárias com índices que podem ser válidos ou inválidos.
  const arbOp = fc.oneof(
    fc.record({ op: fc.constant('setPrincipal'), index: fc.integer({ min: -2, max: 8 }) }),
    fc.record({ op: fc.constant('removeImage'), index: fc.integer({ min: -2, max: 8 }) }),
    fc.record({
      op: fc.constant('addImage'),
      altText: fc.string({ maxLength: 20 }),
      isPrincipal: fc.boolean()
    }),
    fc.record({
      op: fc.constant('reorder'),
      from: fc.integer({ min: -2, max: 8 }),
      to: fc.integer({ min: -2, max: 8 })
    })
  );

  // Feature: product-color-size-variants, Property 5: Invariante de imagem principal por cor
  it('Property 5: após qualquer sequência de operações, há exatamente uma principal quando há imagens', () => {
    fc.assert(
      fc.property(
        arbInitialImagens,
        fc.array(arbOp, { minLength: 1, maxLength: 12 }),
        (imagensIniciais, ops) => {
          let imagens = imagensIniciais;

          // Invariante inicial.
          if (imagens.length >= 1) {
            expect(countPrincipal(imagens)).toBe(1);
          }

          ops.forEach((action) => {
            switch (action.op) {
              case 'setPrincipal':
                imagens = setPrincipal(imagens, action.index);
                break;
              case 'removeImage':
                imagens = removeImage(imagens, action.index);
                break;
              case 'addImage':
                imagens = addImage(imagens, {
                  url: 'http://x/nova.jpg',
                  altText: action.altText,
                  isPrincipal: action.isPrincipal
                });
                break;
              case 'reorder':
                imagens = reorder(imagens, action.from, action.to);
                break;
              default:
                break;
            }

            // Invariante após cada operação: exatamente uma principal se há imagens.
            if (imagens.length >= 1) {
              expect(countPrincipal(imagens)).toBe(1);
            } else {
              expect(countPrincipal(imagens)).toBe(0);
            }
          });
        }
      ),
      { numRuns: 200 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 12 — Rejeição de arquivos inválidos por tipo e por tamanho bruto
  // -------------------------------------------------------------------------
  const arbImageType = fc.constantFrom(
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'
  );
  const arbNonImageType = fc.constantFrom(
    'application/pdf', 'text/plain', 'video/mp4', 'application/octet-stream',
    'audio/mpeg', ''
  );
  const arbAnyType = fc.oneof(arbImageType, arbNonImageType);

  const MB = 1024 * 1024;
  // Tamanhos abaixo, no limite e acima de MAX_RAW_MB.
  const arbSize = fc.integer({ min: 0, max: (MAX_RAW_MB + 5) * MB });

  // Feature: product-color-size-variants, Property 12: Rejeição de arquivos inválidos por tipo e por tamanho bruto
  it('Property 12: rejeita tipo não-imagem; rejeita imagem acima de MAX_RAW_MB; aceita imagem válida no limite', () => {
    fc.assert(
      fc.property(arbAnyType, arbSize, (type, size) => {
        const result = validateImageFile({ type, size, name: 'arquivo' });

        const isImage = typeof type === 'string' && type.startsWith('image/');
        const excedeTamanho = size > MAX_RAW_MB * MB;

        if (!isImage) {
          // Tipo não-imagem: rejeitado (independente do tamanho).
          expect(result.ok).toBe(false);
          expect(result.error).toBe(MSG_TIPO_INVALIDO);
        } else if (excedeTamanho) {
          // Imagem acima do máximo bruto: rejeitada sem tentar comprimir.
          expect(result.ok).toBe(false);
          expect(result.error).toContain(`Máximo permitido: ${MAX_RAW_MB}MB.`);
        } else {
          // Imagem dentro do limite: aceita.
          expect(result).toEqual({ ok: true, error: null });
        }
      }),
      { numRuns: 300 }
    );
  });
});

// ===========================================================================
// Property-based tests (fast-check) — validação agregada (validateProduct)
// Feature: product-color-size-variants
//
// Cobre: Property 7 (rejeição de produtos inválidos — injeta exatamente uma
// violação por execução e verifica que o erro correspondente é sinalizado) e
// Property 8 (aceitação de produtos totalmente válidos).
// ===========================================================================

describe('variantMapper — property-based tests (validateProduct)', () => {
  // --- Geradores compartilhados --------------------------------------------

  const arbColorName = fc.constantFrom(
    'Azul', 'Vermelho', 'Verde', 'Preto', 'Branco',
    'Amarelo', 'Rosa', 'Roxo', 'Cinza', 'Marrom'
  );

  const arbTamanho = fc.constantFrom(...TAMANHOS_SUGERIDOS);

  // Nome válido: prefixo fixo garante comprimento (após trim) >= NOME_MIN.
  const arbValidNome = fc
    .string({ maxLength: 30 })
    .map((s) => `Produto ${s}`);

  // Descrição válida: núcleo com DESCRICAO_MIN caracteres garante o mínimo.
  const arbValidDescricao = fc
    .string({ maxLength: 40 })
    .map((s) => `${'x'.repeat(DESCRICAO_MIN)} ${s}`);

  // altText válido: prefixo fixo garante comprimento (após trim) >= ALT_TEXT_MIN.
  const arbValidAltText = fc
    .string({ maxLength: 20 })
    .map((s) => `imagem valida ${s}`);

  // Estoque válido por tamanho: número >= 0, string vazia (=> 0) ou ausente.
  const arbValidStock = fc.oneof(
    fc.integer({ min: 0, max: 9999 }),
    fc.constant(''),
    fc.constant(undefined)
  );

  // Preço de venda válido (> 0).
  const arbValidPreco = fc.integer({ min: 1, max: 100000 });

  // Tamanhos únicos com estoque válido, ao menos um por cor.
  const arbValidSizeSpecs = fc.uniqueArray(
    fc.record({ tamanho: arbTamanho, stock: arbValidStock }),
    { minLength: 1, maxLength: 8, selector: (s) => s.tamanho }
  );

  // Imagem válida: possui fonte (file OU url OU path) e altText >= ALT_TEXT_MIN.
  const arbValidImageSpec = fc.record({
    kind: fc.constantFrom('new', 'existing-url', 'existing-path'),
    altText: arbValidAltText
  });

  // Especificação por cor: preço, tamanhos e ao menos uma imagem válida.
  const arbPerColorSpec = fc.record({
    preco: arbValidPreco,
    sizes: arbValidSizeSpecs,
    images: fc.array(arbValidImageSpec, { minLength: 1, maxLength: 4 })
  });

  /** Constrói uma Imagem (modelo de UI) válida a partir da spec. */
  const buildValidImagem = (spec, idx) => {
    const base = { altText: spec.altText, isPrincipal: idx === 0 };
    if (spec.kind === 'new') {
      return createImagem({
        ...base,
        file: { name: `foto-${idx}.jpg`, type: 'image/jpeg', size: 1000 }
      });
    }
    if (spec.kind === 'existing-url') {
      return createImagem({ ...base, id: `id-${idx}`, url: `http://x/${idx}.jpg` });
    }
    return createImagem({ ...base, path: `products/${idx}.png` });
  };

  /** Constrói uma ColorVariation totalmente válida. */
  const buildValidColorVariation = (cor, preco, sizeSpecs, imageSpecs) => {
    const tamanhos = sizeSpecs.map((s) => s.tamanho);
    const estoquePorTamanho = {};
    sizeSpecs.forEach((s) => {
      if (s.stock !== undefined) estoquePorTamanho[s.tamanho] = s.stock;
    });
    const imagens = imageSpecs.map((sp, i) => buildValidImagem(sp, i));
    return createColorVariation({
      cor,
      precoVenda: preco,
      custoUnitario: 5,
      peso: 0.2,
      tamanhos,
      estoquePorTamanho,
      imagens
    });
  };

  /** Monta um produto válido (nome, descrição e lista de cores válidas). */
  const buildValidProduct = (nome, descricao, cores, perColorSpecs) => {
    const colorVariations = cores.map((cor, i) => {
      const spec = perColorSpecs[i % perColorSpecs.length];
      return buildValidColorVariation(cor, spec.preco, spec.sizes, spec.images);
    });
    return { nome, descricao, colorVariations };
  };

  // -------------------------------------------------------------------------
  // Property 8 — Aceitação de produtos válidos
  // -------------------------------------------------------------------------
  // Feature: product-color-size-variants, Property 8: Aceitação de produtos válidos
  it('Property 8: aceita produtos totalmente válidos (ok=true, sem erros)', () => {
    fc.assert(
      fc.property(
        arbValidNome,
        arbValidDescricao,
        fc.uniqueArray(arbColorName, { minLength: 1, maxLength: 5 }),
        fc.array(arbPerColorSpec, { minLength: 1, maxLength: 5 }),
        (nome, descricao, cores, perColorSpecs) => {
          const { colorVariations } = buildValidProduct(
            nome,
            descricao,
            cores,
            perColorSpecs
          );

          const result = validateProduct(nome, descricao, colorVariations);

          expect(result.ok).toBe(true);
          expect(result.errors).toEqual([]);
        }
      ),
      { numRuns: 200 }
    );
  });

  // -------------------------------------------------------------------------
  // Property 7 — Rejeição de produtos inválidos
  // -------------------------------------------------------------------------
  // A partir de um produto totalmente válido, injeta EXATAMENTE uma violação
  // por execução e verifica que validateProduct rejeita (ok=false) sinalizando
  // um erro cujo scope/field/index aponta com precisão o ofensor injetado.
  const arbInjection = fc.oneof(
    fc.record({ type: fc.constant('nome') }),
    fc.record({ type: fc.constant('descricao') }),
    fc.record({ type: fc.constant('corVazia') }),
    fc.record({ type: fc.constant('corDuplicada') }),
    fc.record({ type: fc.constant('semImagemValida') }),
    fc.record({
      type: fc.constant('altTextCurto'),
      altText: fc.constantFrom('', 'a', 'curto', 'x'.repeat(ALT_TEXT_MIN - 1))
    }),
    fc.record({ type: fc.constant('semTamanho') }),
    fc.record({
      type: fc.constant('estoqueInvalido'),
      stock: fc.oneof(
        fc.integer({ min: -9999, max: -1 }),
        fc.constantFrom('abc', '1a', '--', 'NaN')
      )
    }),
    fc.record({
      type: fc.constant('precoInvalido'),
      preco: fc.oneof(
        fc.constant(0),
        fc.integer({ min: -9999, max: -1 }),
        fc.constantFrom('', 'abc')
      )
    })
  );

  /**
   * Aplica exatamente uma violação ao produto válido, devolvendo o produto
   * mutado e o descritor `expected` do erro que deve ser sinalizado. Constrói
   * objetos novos (não muta o produto base) para preservar a pureza da função.
   */
  const applyInjection = (product, injection, targetSeed) => {
    const nome = product.nome;
    const descricao = product.descricao;
    const cvs = product.colorVariations.slice();
    const k = targetSeed % cvs.length;

    switch (injection.type) {
      case 'nome':
        return {
          nome: 'ab', // < NOME_MIN
          descricao,
          colorVariations: cvs,
          expected: { scope: 'produto', field: 'nome', index: -1 }
        };
      case 'descricao':
        return {
          nome,
          descricao: 'curta', // < DESCRICAO_MIN
          colorVariations: cvs,
          expected: { scope: 'produto', field: 'descricao', index: -1 }
        };
      case 'corVazia':
        cvs[k] = { ...cvs[k], cor: '   ' };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: { scope: 'cor', field: 'cor', index: k }
        };
      case 'corDuplicada': {
        // Duplica o nome da primeira cor na última: a última ocorrência é a
        // sinalizada como duplicada.
        const last = cvs.length - 1;
        cvs[last] = { ...cvs[last], cor: cvs[0].cor };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: { scope: 'cor', field: 'cor', index: last }
        };
      }
      case 'semImagemValida':
        // Sem nenhuma imagem com fonte válida => cor sem imagem válida.
        cvs[k] = { ...cvs[k], imagens: [] };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: { scope: 'cor', field: 'imagens', index: k }
        };
      case 'altTextCurto': {
        // Acrescenta uma imagem COM fonte mas altText curto, preservando as
        // imagens válidas (para isolar o erro de altText da regra 3.2).
        const cv = cvs[k];
        const imgIndex = cv.imagens.length;
        const badImg = createImagem({
          url: 'http://x/bad.jpg',
          altText: injection.altText,
          isPrincipal: false
        });
        cvs[k] = { ...cv, imagens: [...cv.imagens, badImg] };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: {
            scope: 'imagem',
            field: `imagens.${imgIndex}.altText`,
            index: k
          }
        };
      }
      case 'semTamanho':
        cvs[k] = { ...cvs[k], tamanhos: [], estoquePorTamanho: {} };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: { scope: 'cor', field: 'tamanhos', index: k }
        };
      case 'estoqueInvalido': {
        const cv = cvs[k];
        const t = cv.tamanhos[0];
        cvs[k] = {
          ...cv,
          estoquePorTamanho: { ...cv.estoquePorTamanho, [t]: injection.stock }
        };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: {
            scope: 'estoque',
            field: `estoquePorTamanho.${t}`,
            index: k
          }
        };
      }
      case 'precoInvalido':
        cvs[k] = { ...cvs[k], precoVenda: injection.preco };
        return {
          nome,
          descricao,
          colorVariations: cvs,
          expected: { scope: 'cor', field: 'precoVenda', index: k }
        };
      default:
        return { nome, descricao, colorVariations: cvs, expected: null };
    }
  };

  // Feature: product-color-size-variants, Property 7: Rejeição de produtos inválidos
  it('Property 7: rejeita o produto e sinaliza o ofensor ao injetar exatamente uma violação', () => {
    fc.assert(
      fc.property(
        arbValidNome,
        arbValidDescricao,
        // minLength 2 garante que a injeção de cor duplicada seja sempre aplicável.
        fc.uniqueArray(arbColorName, { minLength: 2, maxLength: 5 }),
        fc.array(arbPerColorSpec, { minLength: 1, maxLength: 5 }),
        arbInjection,
        fc.nat(),
        (nome, descricao, cores, perColorSpecs, injection, targetSeed) => {
          const base = buildValidProduct(nome, descricao, cores, perColorSpecs);

          // Sanidade: o produto base é válido antes da injeção.
          const baseline = validateProduct(
            base.nome,
            base.descricao,
            base.colorVariations
          );
          expect(baseline.ok).toBe(true);

          const injected = applyInjection(base, injection, targetSeed);
          const result = validateProduct(
            injected.nome,
            injected.descricao,
            injected.colorVariations
          );

          // Deve rejeitar o salvamento.
          expect(result.ok).toBe(false);

          // Deve existir ao menos um erro que aponta o ofensor injetado
          // (scope + field + index).
          const { expected } = injected;
          const pinpointed = result.errors.some(
            (e) =>
              e.scope === expected.scope &&
              e.field === expected.field &&
              e.index === expected.index
          );
          expect(pinpointed).toBe(true);
        }
      ),
      { numRuns: 300 }
    );
  });
});
