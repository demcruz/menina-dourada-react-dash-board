// src/utils/variantMapper.js
//
// Módulo utilitário puro para o cadastro de produtos centrado em cor
// (feature: product-color-size-variants).
//
// Adota a **Opção A** do design: uma variação por combinação cor+tamanho,
// cada uma com seu próprio `sku` e `estoque`, compartilhando as imagens da cor.
//
// Este módulo concentra:
//  - Constantes de validação e limites (centralizadas aqui).
//  - Factories do modelo de UI (`ColorVariation`, `Imagem`).
//  - Assinaturas puras: serializeToApi, deserializeFromApi, generateSku,
//    validateProduct (implementadas nas próximas tarefas do plano).
//
// As funções puras são o alvo principal dos testes de propriedade (fast-check).

// ---------------------------------------------------------------------------
// Constantes de suporte (centralizadas)
// ---------------------------------------------------------------------------

/** Comprimento mínimo do nome do Produto (Req 1.2). */
export const NOME_MIN = 3;

/** Comprimento mínimo da descrição do Produto (Req 1.3). */
export const DESCRICAO_MIN = 50;

/** Comprimento mínimo do altText de uma imagem (Req 3.2 / 3.6). */
export const ALT_TEXT_MIN = 10;

/**
 * Tamanho total máximo (em MB) do conjunto de imagens enviado em uma
 * requisição multipart/form-data (Req 5.4). Margem de segurança abaixo do
 * limite de 10MB do API Gateway.
 */
export const LIMITE_UPLOAD_MB = 8;

/**
 * Tamanho máximo bruto (em MB) de um único arquivo de imagem aceito antes de
 * qualquer tentativa de compressão (Req 8.3).
 */
export const MAX_RAW_MB = 10;

/** Tamanhos sugeridos na UI (base para os geradores de teste também). */
export const TAMANHOS_SUGERIDOS = [
  'PP', 'P', 'M', 'G', 'GG', 'Único',
  '34', '36', '38', '40', '42', '44'
];

// ---------------------------------------------------------------------------
// Factories do modelo de UI
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} Imagem
 * @property {string|null} id           - Id da imagem existente (edição).
 * @property {string|null} url          - URL da imagem já hospedada.
 * @property {string|null} path         - Caminho/chave no storage.
 * @property {string} altText           - Texto alternativo (>= ALT_TEXT_MIN).
 * @property {boolean} isPrincipal      - Marca a imagem principal da cor.
 * @property {number} order             - Ordem de exibição.
 * @property {File|null} file           - Novo arquivo a enviar (upload).
 * @property {string|null} filePreviewUrl - URL de pré-visualização local.
 */

/**
 * Cria um objeto Imagem com valores default.
 * @param {Partial<Imagem>} [overrides]
 * @returns {Imagem}
 */
export function createImagem(overrides = {}) {
  return {
    id: null,
    url: null,
    path: null,
    altText: '',
    isPrincipal: false,
    order: 0,
    file: null,
    filePreviewUrl: null,
    ...overrides
  };
}

/**
 * @typedef {Object} ColorVariation
 * @property {string} cor                 - Nome da cor (obrigatório, não vazio).
 * @property {string|number} precoVenda   - Preço de venda por cor (> 0).
 * @property {string|number} custoUnitario
 * @property {string|number} peso
 * @property {{altura: string|number, largura: string|number, comprimento: string|number}} dimensoes
 * @property {boolean} temDesconto
 * @property {string|number|null} precoOriginal
 * @property {string[]} tamanhos          - Ex.: ["P","M","G"].
 * @property {Object.<string, number|string>} estoquePorTamanho - Ex.: { P:10, M:5, G:0 }.
 * @property {Object.<string, string>} [skuPorTamanho] - SKUs manuais opcionais.
 * @property {Imagem[]} imagens           - Compartilhadas por toda a cor.
 */

/**
 * Cria um objeto ColorVariation com valores default.
 * @param {Partial<ColorVariation>} [overrides]
 * @returns {ColorVariation}
 */
export function createColorVariation(overrides = {}) {
  return {
    cor: '',
    precoVenda: '',
    custoUnitario: '',
    peso: '',
    dimensoes: { altura: '', largura: '', comprimento: '' },
    temDesconto: false,
    precoOriginal: null,
    tamanhos: [],
    estoquePorTamanho: {},
    skuPorTamanho: {},
    imagens: [createImagem({ isPrincipal: true })],
    ...overrides
  };
}

// ---------------------------------------------------------------------------
// Funções puras (assinaturas — implementadas nas tarefas seguintes)
// ---------------------------------------------------------------------------

/**
 * Converte um valor de estoque para um número inteiro não negativo, aplicando
 * o default `0` quando o valor não foi informado ou não é numérico (Req 4.6).
 *
 * @param {*} value
 * @returns {number}
 */
function toEstoque(value) {
  if (value === null || value === undefined || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Converte um valor monetário/numérico para `number`, retornando `0` quando o
 * valor não é numérico. Usado para custoUnitario, precoVenda e peso.
 *
 * @param {*} value
 * @returns {number}
 */
function toNumber(value) {
  if (value === null || value === undefined || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Clona (por valor) a lista de imagens de uma cor para o formato de API,
 * mantendo apenas os metadados persistíveis e atribuindo `order` crescente e
 * coerente com a posição da imagem na lista (Req 3.7). Não muta a entrada.
 *
 * @param {Imagem[]} imagens
 * @returns {Array<{id: (string|null), url: (string|null), path: (string|null), altText: string, isPrincipal: boolean, order: number}>}
 */
function cloneImagensToApi(imagens) {
  if (!Array.isArray(imagens)) return [];
  return imagens.map((img, index) => {
    // Uma imagem nova (com `file` e sem `url`/`path`) é emitida SEM as chaves
    // `url`/`path` — assim o backend a reconhece como "imagem nova" e a associa
    // ao próximo arquivo do array `files` (casamento por ordem de varredura).
    // Imagens existentes preservam apenas as chaves que possuem (`url`/`path`),
    // exatamente como no contrato original da API.
    const clone = {
      id: img && img.id != null ? img.id : null,
      altText: img && img.altText != null ? String(img.altText) : '',
      isPrincipal: !!(img && img.isPrincipal),
      order: index
    };
    if (img && img.url) clone.url = img.url;
    if (img && img.path) clone.path = img.path;
    return clone;
  });
}

/**
 * Indica se uma imagem é "existente" (já hospedada) — possui `url` ou `path`.
 * Imagens novas (apenas com `file`) não são existentes e serão enviadas.
 *
 * @param {Imagem} img
 * @returns {boolean}
 */
function isExistingImage(img) {
  return !!(img && (img.url || img.path));
}

/**
 * Serializa o modelo de UI (cor-cêntrico) para o formato de API (Opção A):
 * expande cada ColorVariation em N variações (uma por tamanho), replicando as
 * imagens da cor (por valor) e propagando os dados gerais a todas as
 * variações. Atribui `order` crescente às imagens conforme sua posição.
 * Coleta em `files` os arquivos das imagens NOVAS na MESMA ordem em que os
 * slots de imagem nova aparecem em `variacoes` (varredura variação→imagem).
 * O backend casa `files` por ordem com as imagens sem `url`/`path`, então a
 * contagem e a ordem de `files` devem espelhar exatamente esses slots — como
 * as imagens são replicadas em cada variação cor+tamanho, o arquivo de uma
 * imagem nova é enviado uma vez por variação daquela cor. Imagens existentes
 * (com `url`/`path`) são preservadas no productData e não reenviadas.
 *
 * Função pura: não muta as entradas (clona imagens e dimensões por valor).
 *
 * @param {ColorVariation[]} colorVariations
 * @param {Object} produtoGeral - Dados gerais (nome, descricao, categoria, marca, tags...).
 * @returns {{ variacoes: Object[], files: Array<{file: File, cor: string, tamanho: string, imagemIndex: number}> }}
 */
export function serializeToApi(colorVariations, produtoGeral = {}) {
  const variacoes = [];
  const files = [];

  if (!Array.isArray(colorVariations)) {
    return { variacoes, files };
  }

  const dadosGerais = produtoGeral && typeof produtoGeral === 'object' ? produtoGeral : {};
  const categoriaLabel = dadosGerais.categoriaLabel != null
    ? dadosGerais.categoriaLabel
    : dadosGerais.categoria;

  colorVariations.forEach((cv) => {
    if (!cv || typeof cv !== 'object') return;

    const cor = cv.cor;
    const estoquePorTamanho = cv.estoquePorTamanho || {};
    const skuPorTamanho = cv.skuPorTamanho || {};
    const imagens = Array.isArray(cv.imagens) ? cv.imagens : [];

    // Dedup dos tamanhos preservando a ordem (nunca produzir duplicados).
    const tamanhos = [];
    const vistos = new Set();
    (Array.isArray(cv.tamanhos) ? cv.tamanhos : []).forEach((t) => {
      if (!vistos.has(t)) {
        vistos.add(t);
        tamanhos.push(t);
      }
    });

    // Expande a cor em N variações (uma por tamanho).
    tamanhos.forEach((t) => {
      const variacao = {
        // Dados gerais propagados a todas as variações (Req 1.5).
        ...dadosGerais,
        // Campos específicos da variação cor+tamanho (Opção A) — têm
        // precedência sobre quaisquer chaves homônimas em dadosGerais.
        id: null,
        sku: generateSku(categoriaLabel, cor, t, skuPorTamanho[t]),
        cor,
        tamanho: [t],
        estoque: toEstoque(estoquePorTamanho[t]),
        custoUnitario: toNumber(cv.custoUnitario),
        precoVenda: toNumber(cv.precoVenda),
        peso: toNumber(cv.peso),
        dimensoes: {
          altura: cv.dimensoes ? cv.dimensoes.altura : '',
          largura: cv.dimensoes ? cv.dimensoes.largura : '',
          comprimento: cv.dimensoes ? cv.dimensoes.comprimento : ''
        },
        temDesconto: !!cv.temDesconto,
        precoOriginal: cv.precoOriginal != null && cv.precoOriginal !== ''
          ? toNumber(cv.precoOriginal)
          : null,
        // Imagens replicadas por valor em cada variação cor+tamanho (Req 3.7).
        imagens: cloneImagensToApi(imagens)
      };

      variacoes.push(variacao);

      // Lockstep: para CADA variação (tamanho) desta cor, empilha os arquivos
      // das imagens NOVAS na mesma ordem em que aparecem nos slots sem
      // `url`/`path` de `variacao.imagens`. Assim a contagem e a ordem de
      // `files` casam exatamente com os slots que o backend precisa preencher.
      imagens.forEach((img, imagemIndex) => {
        if (img && img.file && !isExistingImage(img)) {
          files.push({ file: img.file, cor, tamanho: t, imagemIndex });
        }
      });
    });
  });

  return { variacoes, files };
}

/**
 * Normaliza o campo `tamanho` de uma variação da API para um array de strings.
 * Tolera dados legados em que `tamanho` vem como string única (ex.: "P") em vez
 * de array (ex.: ["P"]). Valores ausentes resultam em array vazio.
 *
 * @param {*} tamanho
 * @returns {string[]}
 */
function normalizeTamanhos(tamanho) {
  if (Array.isArray(tamanho)) {
    return tamanho
      .filter((t) => t !== null && t !== undefined && t !== '')
      .map((t) => String(t));
  }
  if (tamanho === null || tamanho === undefined || tamanho === '') {
    return [];
  }
  // Dado legado: `tamanho` como string única.
  return [String(tamanho)];
}

/**
 * Reconstrói a lista de imagens do modelo de UI a partir das imagens de uma
 * variação da API. Preserva a ordem de exibição definida pelo Administrador:
 * ordena por `order` quando presente e mantém a ordem dada quando ausente
 * (dados legados sem `order`), reatribuindo `order` crescente coerente com a
 * posição final (Req 3.7). Preserva `isPrincipal` como veio da API (não força
 * o invariante aqui — a origem da API já deve tê-lo). Não muta a entrada.
 *
 * @param {Array<Object>} imagens
 * @returns {Imagem[]}
 */
function deserializeImagens(imagens) {
  const list = Array.isArray(imagens) ? imagens : [];

  // Anexa a posição original para permitir uma ordenação estável e um
  // fallback determinístico quando `order` está ausente (mantém a ordem dada).
  const decorated = list.map((img, i) => {
    const hasOrder =
      img && typeof img.order === 'number' && Number.isFinite(img.order);
    return { img, i, sortKey: hasOrder ? img.order : i };
  });

  decorated.sort((a, b) => (a.sortKey - b.sortKey) || (a.i - b.i));

  return decorated.map(({ img }, index) =>
    createImagem({
      id: img && img.id != null ? img.id : null,
      url: img && img.url != null ? img.url : null,
      path: img && img.path != null ? img.path : null,
      altText: img && img.altText != null ? String(img.altText) : '',
      isPrincipal: !!(img && img.isPrincipal),
      // Reatribui `order` coerente com a posição final (Req 3.7).
      order: index
    })
  );
}

/**
 * Desserializa o formato de API (variações cor+tamanho — Opção A) para o modelo
 * de UI (cor-cêntrico), agrupando as variações por `cor`. É a **inversa** de
 * `serializeToApi` (propriedade de ida e volta — Req 5.6 / Property 1).
 *
 * Regra de agrupamento:
 *  - Agrupa `variacoes` por `cor`, preservando a ordem de primeira ocorrência.
 *  - `tamanhos` = união dos `tamanho` das variações do grupo (sem duplicados,
 *    na ordem de primeira ocorrência).
 *  - `estoquePorTamanho[t]` = `estoque` da variação daquele tamanho.
 *  - `skuPorTamanho[t]` = `sku` da variação daquele tamanho (permite preservar
 *    SKUs ao reeditar).
 *  - `imagens` = imagens da **primeira** variação do grupo (todas as variações
 *    da mesma cor compartilham as imagens por valor).
 *  - Dados por cor (precoVenda, custoUnitario, peso, dimensoes, temDesconto,
 *    precoOriginal) vêm da primeira variação do grupo.
 *
 * Desserialização defensiva de dados legados:
 *  - `tamanho` pode ser string em vez de array (normalizado).
 *  - `estoque` pode estar ausente (default `0`).
 *  - imagens podem não ter `order` (mantém a ordem dada e reatribui `order`).
 *  - variações legadas com múltiplos tamanhos em um único registro: o mesmo
 *    `estoque`/`sku` é atribuído a cada tamanho daquele registro.
 *
 * Função pura: não muta a entrada.
 *
 * @param {Object[]} variacoes
 * @returns {ColorVariation[]}
 */
export function deserializeFromApi(variacoes) {
  if (!Array.isArray(variacoes)) return [];

  // Uma variação "tem imagem usável" quando possui ao menos uma imagem com
  // fonte (url, path ou file). Usado para escolher, dentro do grupo de uma
  // cor, a melhor origem de imagens — importante para tolerar dados legados/
  // inconsistentes em que a primeira variação do grupo veio sem imagem.
  const temImagemUsavel = (v) =>
    Array.isArray(v && v.imagens) &&
    v.imagens.some((im) => im && (im.url || im.path || im.file));

  const grupos = new Map(); // corKey -> { cor, primeira, imagensBase, baseTemImagem, ... }

  variacoes.forEach((v) => {
    if (!v || typeof v !== 'object') return;

    const cor = v.cor != null ? v.cor : '';
    const corKey = String(cor);

    let grupo = grupos.get(corKey);
    if (!grupo) {
      grupo = {
        cor,
        primeira: v, // dados por cor (preço, custo, etc.) vêm da primeira variação
        imagensBase: Array.isArray(v.imagens) ? v.imagens : [],
        baseTemImagem: temImagemUsavel(v),
        tamanhos: [],
        vistos: new Set(),
        estoquePorTamanho: {},
        skuPorTamanho: {}
      };
      grupos.set(corKey, grupo);
    } else if (!grupo.baseTemImagem && temImagemUsavel(v)) {
      // A base ainda não tinha imagem usável e esta variação tem: adota-a.
      grupo.imagensBase = v.imagens;
      grupo.baseTemImagem = true;
    }

    const estoque = toEstoque(v.estoque);
    const tamanhosDaVariacao = normalizeTamanhos(v.tamanho);

    tamanhosDaVariacao.forEach((t) => {
      if (!grupo.vistos.has(t)) {
        grupo.vistos.add(t);
        grupo.tamanhos.push(t);
      }
      // `estoquePorTamanho[t]` = estoque da variação daquele tamanho.
      grupo.estoquePorTamanho[t] = estoque;
      // Preserva o SKU por tamanho quando presente.
      if (v.sku != null && v.sku !== '') {
        grupo.skuPorTamanho[t] = String(v.sku);
      }
    });
  });

  return Array.from(grupos.values()).map((grupo) => {
    const base = grupo.primeira;
    return createColorVariation({
      cor: grupo.cor,
      precoVenda: base.precoVenda != null ? base.precoVenda : '',
      custoUnitario: base.custoUnitario != null ? base.custoUnitario : '',
      peso: base.peso != null ? base.peso : '',
      dimensoes: {
        altura: base.dimensoes ? base.dimensoes.altura : '',
        largura: base.dimensoes ? base.dimensoes.largura : '',
        comprimento: base.dimensoes ? base.dimensoes.comprimento : ''
      },
      temDesconto: !!base.temDesconto,
      precoOriginal: base.precoOriginal != null ? base.precoOriginal : null,
      tamanhos: grupo.tamanhos,
      estoquePorTamanho: grupo.estoquePorTamanho,
      skuPorTamanho: grupo.skuPorTamanho,
      imagens: deserializeImagens(grupo.imagensBase)
    });
  });
}

/**
 * Normaliza um fragmento de texto para uso em um SKU: remove acentos,
 * converte para maiúsculas e mantém apenas caracteres alfanuméricos.
 *
 * @param {*} value
 * @returns {string}
 */
function slugifySkuPart(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFD')          // separa os acentos das letras
    .replace(/[\u0300-\u036f]/g, '') // remove marcas diacríticas
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, ''); // mantém apenas alfanuméricos
}

/**
 * Gera um SKU não vazio e determinístico derivado de categoria+cor+tamanho.
 * Respeita `skuManual` quando informado (string não vazia): nesse caso o
 * valor manual é retornado como está.
 *
 * A geração é pura e determinística: as mesmas entradas produzem sempre o
 * mesmo SKU. Cada fragmento (categoria, cor, tamanho) é normalizado (sem
 * acentos, maiúsculas, apenas alfanuméricos) e unido por hífens. Fragmentos
 * vazios são omitidos; se todos ficarem vazios, um prefixo estável (`SKU`) é
 * usado para garantir um resultado não vazio.
 *
 * @param {string} categoriaLabel
 * @param {string} cor
 * @param {string} tamanho
 * @param {string} [skuManual]
 * @returns {string}
 */
export function generateSku(categoriaLabel, cor, tamanho, skuManual) {
  // Respeita SKU manual quando informado como string não vazia (após trim).
  if (typeof skuManual === 'string' && skuManual.trim() !== '') {
    return skuManual;
  }

  const parts = [
    slugifySkuPart(categoriaLabel),
    slugifySkuPart(cor),
    slugifySkuPart(tamanho)
  ].filter((part) => part !== '');

  // Garante um SKU não vazio mesmo quando todos os fragmentos são vazios.
  if (parts.length === 0) {
    return 'SKU';
  }

  return parts.join('-');
}

/**
 * Verifica se uma imagem possui uma fonte utilizável: um arquivo novo a enviar
 * (`file`) ou uma imagem já hospedada (`url`/`path`). Imagens sem fonte são
 * placeholders em branco e não contam como imagem "presente".
 *
 * @param {Imagem} img
 * @returns {boolean}
 */
function hasImageSource(img) {
  return !!(img && (img.file || img.url || img.path));
}

/**
 * Validação agregada do produto — Tarefa 5.1 (Property 7 / Property 8).
 *
 * Função **pura**: não muta as entradas nem depende de estado externo. Percorre
 * os dados gerais e cada `ColorVariation`, acumulando um erro por regra violada.
 *
 * Convenção de erro `{ scope, index, field, message }` (usada pela Tarefa 10.2
 * para navegar até o campo ofensor):
 *  - `scope`: região da UI afetada.
 *      • `'produto'` — dado geral do produto (nome/descrição). `index === -1`.
 *      • `'cor'`     — campo de nível de cor (nome, preço, tamanhos, imagens).
 *      • `'imagem'`  — uma imagem específica de uma cor.
 *      • `'estoque'` — o estoque de um tamanho específico de uma cor.
 *  - `index`: índice da `ColorVariation` afetada (0-based); `-1` para dados
 *      gerais do produto que não pertencem a nenhuma cor.
 *  - `field`: identificador do campo ofensor. Para escopos `imagem`/`estoque` o
 *      `field` inclui a sub-chave para pinpoint da UI:
 *      • imagem  → `imagens.{imgIndex}.altText`
 *      • estoque → `estoquePorTamanho.{tamanho}`
 *  - `message`: mensagem legível para o Administrador.
 *
 * Regras cobertas: nome mínimo (1.2), descrição mínima (1.3), cor vazia (2.2),
 * cores duplicadas (2.6), cor sem imagem válida (3.2), altText curto (3.6), cor
 * sem tamanho (4.2), estoque negativo/não numérico (4.5) e preço de venda ≤ 0
 * (4.8). As mesmas regras valem em modo de edição (6.4).
 *
 * @param {string} nome
 * @param {string} descricao
 * @param {ColorVariation[]} colorVariations
 * @returns {{ ok: boolean, errors: Array<{scope: string, index: number, field: string, message: string}> }}
 */
export function validateProduct(nome, descricao, colorVariations) {
  const errors = [];

  // --- Dados gerais do produto -------------------------------------------

  // Req 1.2 — nome com menos de NOME_MIN caracteres.
  const nomeStr = nome == null ? '' : String(nome);
  if (nomeStr.trim().length < NOME_MIN) {
    errors.push({
      scope: 'produto',
      index: -1,
      field: 'nome',
      message: `O nome do produto deve ter no mínimo ${NOME_MIN} caracteres.`
    });
  }

  // Req 1.3 — descrição com menos de DESCRICAO_MIN caracteres.
  const descStr = descricao == null ? '' : String(descricao);
  if (descStr.trim().length < DESCRICAO_MIN) {
    errors.push({
      scope: 'produto',
      index: -1,
      field: 'descricao',
      message: `A descrição do produto deve ter no mínimo ${DESCRICAO_MIN} caracteres.`
    });
  }

  // --- Variações por cor --------------------------------------------------

  const list = Array.isArray(colorVariations) ? colorVariations : [];
  const seenColors = new Set(); // nomes de cor já vistos (normalizados)

  list.forEach((cv, index) => {
    const corRaw = cv && cv.cor != null ? String(cv.cor) : '';
    const corKey = corRaw.trim().toLowerCase();

    // Req 2.2 — nome de cor vazio.
    if (corKey === '') {
      errors.push({
        scope: 'cor',
        index,
        field: 'cor',
        message: 'Informe o nome da cor.'
      });
    } else if (seenColors.has(corKey)) {
      // Req 2.6 — cor duplicada (sinaliza a ocorrência repetida).
      errors.push({
        scope: 'cor',
        index,
        field: 'cor',
        message: `Cor duplicada: "${corRaw.trim()}". Cada cor deve ser única no produto.`
      });
    } else {
      seenColors.add(corKey);
    }

    // Imagens da cor: uma imagem é "válida" quando possui fonte (arquivo novo
    // ou url/path existente) e altText com no mínimo ALT_TEXT_MIN caracteres.
    const imagens = cv && Array.isArray(cv.imagens) ? cv.imagens : [];
    let validImageCount = 0;
    imagens.forEach((img, imgIndex) => {
      if (!hasImageSource(img)) return; // placeholder em branco: ignora.
      const altText = img && img.altText != null ? String(img.altText) : '';
      if (altText.trim().length < ALT_TEXT_MIN) {
        // Req 3.6 — altText insuficiente na imagem específica.
        errors.push({
          scope: 'imagem',
          index,
          field: `imagens.${imgIndex}.altText`,
          message: `O texto alternativo da imagem deve ter no mínimo ${ALT_TEXT_MIN} caracteres.`
        });
      } else {
        validImageCount += 1;
      }
    });

    // Req 3.2 — cor sem nenhuma imagem válida (ausente ou inválida).
    if (validImageCount === 0) {
      errors.push({
        scope: 'cor',
        index,
        field: 'imagens',
        message: 'Adicione ao menos uma imagem válida (com texto alternativo) para esta cor.'
      });
    }

    // Req 4.2 — cor sem nenhum tamanho selecionado.
    const tamanhos = cv && Array.isArray(cv.tamanhos) ? cv.tamanhos : [];
    if (tamanhos.length === 0) {
      errors.push({
        scope: 'cor',
        index,
        field: 'tamanhos',
        message: 'Selecione ao menos um tamanho para esta cor.'
      });
    }

    // Req 4.5 — estoque negativo ou não numérico por Item_de_Estoque.
    // Req 4.6 — estoque não informado (vazio) é tratado como zero (válido).
    const estoquePorTamanho =
      cv && cv.estoquePorTamanho && typeof cv.estoquePorTamanho === 'object'
        ? cv.estoquePorTamanho
        : {};
    tamanhos.forEach((t) => {
      const raw = estoquePorTamanho[t];
      if (raw === null || raw === undefined || raw === '') return; // default 0.
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        errors.push({
          scope: 'estoque',
          index,
          field: `estoquePorTamanho.${t}`,
          message: `Estoque inválido para o tamanho "${t}": informe um número maior ou igual a zero.`
        });
      }
    });

    // Req 4.8 — preço de venda menor ou igual a zero.
    const preco = cv ? Number(cv.precoVenda) : NaN;
    if (!Number.isFinite(preco) || preco <= 0) {
      errors.push({
        scope: 'cor',
        index,
        field: 'precoVenda',
        message: 'Informe um preço de venda maior que zero para esta cor.'
      });
    }
  });

  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Validação pura de arquivo de imagem — Tarefa 7.1
//
// Extraída de `handleImageFileChange` (ProductFormModal). Concentra as regras
// de aceitação/rejeição de um único arquivo antes de qualquer compressão:
//  - Rejeita arquivos cujo tipo não seja de imagem (Req 8.2), informando os
//    formatos aceitos.
//  - Rejeita, sem tentar comprimir, arquivos cujo tamanho bruto exceda
//    MAX_RAW_MB (Req 8.3), informando o tamanho máximo permitido.
//
// Função pura: não lê nem escreve estado externo; apenas inspeciona o `file`
// recebido e devolve um resultado estruturado. As mensagens são idênticas às
// exibidas hoje pelo formulário para preservar a experiência do usuário.
// ---------------------------------------------------------------------------

/** Mensagem de rejeição por tipo de arquivo não suportado (Req 8.2). */
export const MSG_TIPO_INVALIDO = 'Apenas imagens são permitidas (JPG, PNG, WebP).';

/**
 * Monta a mensagem de rejeição por tamanho bruto excedido (Req 8.3),
 * informando o tamanho do arquivo e o máximo permitido (MAX_RAW_MB).
 *
 * @param {number} sizeBytes - Tamanho bruto do arquivo em bytes.
 * @returns {string}
 */
export function mensagemTamanhoMaximo(sizeBytes) {
  const mb = (Number(sizeBytes) / 1024 / 1024).toFixed(1);
  return `Imagem muito grande (${mb}MB). Máximo permitido: ${MAX_RAW_MB}MB.`;
}

/**
 * Valida um único arquivo de imagem selecionado pelo Administrador, aplicando
 * as regras de tipo e de tamanho bruto ANTES de qualquer compressão.
 *
 * Ordem de verificação (idêntica ao handler original):
 *  1. Tipo: o arquivo deve ter `type` começando com `image/` (Req 8.2). Caso
 *     contrário, é rejeitado informando os formatos aceitos.
 *  2. Tamanho bruto: o arquivo não pode exceder MAX_RAW_MB (Req 8.3). Se
 *     exceder, é rejeitado imediatamente, sem tentativa de compressão,
 *     informando o tamanho máximo.
 *
 * Entradas ausentes/inválidas (sem `type` de imagem) são rejeitadas com a
 * mesma mensagem de tipo inválido.
 *
 * Função pura: não muta nem depende de estado externo.
 *
 * @param {File|{type?: string, size?: number}} file
 * @returns {{ ok: boolean, error: (string|null) }}
 */
export function validateImageFile(file) {
  // Sem arquivo ou sem `type` de imagem: rejeita por tipo (Req 8.2).
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    return { ok: false, error: MSG_TIPO_INVALIDO };
  }

  // Tamanho bruto acima do máximo: rejeita sem comprimir (Req 8.3).
  const size = Number(file.size);
  if (Number.isFinite(size) && size > MAX_RAW_MB * 1024 * 1024) {
    return { ok: false, error: mensagemTamanhoMaximo(size) };
  }

  return { ok: true, error: null };
}

// ---------------------------------------------------------------------------
// Reducers de cores (puros) — Tarefa 6.1
//
// Operam sobre a lista de `ColorVariation` do estado do formulário sem mutar
// a entrada. `addColor` acrescenta uma cor detectando duplicatas (Req 2.6);
// `removeColor` remove exatamente a cor selecionada quando há >= 2 cores
// (Req 2.4) e é um no-op quando resta apenas uma cor (Req 2.5).
// ---------------------------------------------------------------------------

/**
 * Normaliza o nome de uma cor para comparação de duplicidade: converte para
 * string, remove espaços nas extremidades e ignora diferenças de caixa.
 *
 * @param {*} cor
 * @returns {string}
 */
function normalizeCorKey(cor) {
  return String(cor == null ? '' : cor).trim().toLowerCase();
}

/**
 * Indica se `cor` já existe (mesmo nome, ignorando caixa/espaços) na lista de
 * variações. Nomes vazios não são considerados duplicados — a ausência de nome
 * é tratada como erro de campo obrigatório na validação (Req 2.2), não como
 * duplicidade (Req 2.6).
 *
 * @param {ColorVariation[]} colorVariations
 * @param {*} cor
 * @returns {boolean}
 */
export function isDuplicateColor(colorVariations, cor) {
  const key = normalizeCorKey(cor);
  if (key === '') return false;
  const list = Array.isArray(colorVariations) ? colorVariations : [];
  return list.some((cv) => cv && normalizeCorKey(cv.cor) === key);
}

/**
 * Adiciona uma nova Variacao_de_Cor à lista (Req 2.1), detectando e sinalizando
 * cor duplicada (Req 2.6). Não muta a entrada.
 *
 * Aceita como segundo argumento:
 *  - uma string com o nome da cor;
 *  - um objeto parcial de `ColorVariation` (usado como overrides da factory);
 *  - `undefined` para adicionar uma cor em branco (fluxo típico da UI).
 *
 * Quando o nome informado já existe (ignorando caixa/espaços), a cor não é
 * adicionada e o resultado sinaliza a duplicidade, mantendo a lista original.
 *
 * @param {ColorVariation[]} colorVariations
 * @param {(string|Partial<ColorVariation>)} [novaCor]
 * @returns {{ colorVariations: ColorVariation[], added: boolean, duplicate: boolean }}
 */
export function addColor(colorVariations, novaCor) {
  const list = Array.isArray(colorVariations) ? colorVariations : [];

  let corNome;
  let overrides;
  if (typeof novaCor === 'string') {
    corNome = novaCor;
    overrides = { cor: novaCor };
  } else if (novaCor && typeof novaCor === 'object') {
    corNome = novaCor.cor;
    overrides = novaCor;
  } else {
    corNome = '';
    overrides = {};
  }

  // Bloqueia e sinaliza cor duplicada (Req 2.6), preservando a lista original.
  if (isDuplicateColor(list, corNome)) {
    return { colorVariations: list, added: false, duplicate: true };
  }

  const nova = createColorVariation(overrides);
  return { colorVariations: [...list, nova], added: true, duplicate: false };
}

/**
 * Remove a Variacao_de_Cor no índice informado, junto com todos os seus dados
 * associados (imagens, tamanhos e estoque, que vivem dentro do próprio objeto).
 *
 * Regras (Property 9):
 *  - Havendo >= 2 cores, remove exatamente a cor selecionada e preserva as
 *    demais na ordem original (Req 2.4).
 *  - Havendo apenas uma cor, impede a remoção: retorna a lista inalterada
 *    (mesma referência), garantindo ao menos uma cor no Produto (Req 2.5).
 *  - Índices inválidos resultam em no-op defensivo (lista inalterada).
 *
 * Função pura: não muta a lista de entrada.
 *
 * @param {ColorVariation[]} colorVariations
 * @param {number} index
 * @returns {ColorVariation[]}
 */
export function removeColor(colorVariations, index) {
  if (!Array.isArray(colorVariations)) return [];

  // Impede a remoção da última cor restante (Req 2.5): no-op.
  if (colorVariations.length <= 1) return colorVariations;

  // Índice inválido: no-op defensivo.
  if (!Number.isInteger(index) || index < 0 || index >= colorVariations.length) {
    return colorVariations;
  }

  // Remove exatamente a cor selecionada, preservando as demais (Req 2.4).
  return colorVariations.filter((_, i) => i !== index);
}

// ---------------------------------------------------------------------------
// Reducers de imagens (puros) — Tarefa 6.2
//
// Operam sobre a lista `imagens` de uma cor (`ColorVariation.imagens`) sem
// mutar a entrada. Todos preservam o invariante de imagem principal por cor
// (Property 5 / Req 3.3, 3.4, 3.5): sempre que a cor possui ao menos uma
// imagem, existe exatamente uma imagem com `isPrincipal = true`.
//
//  - setPrincipal: marca uma imagem como principal e desmarca as demais.
//  - removeImage:  remove a imagem; se era a principal, promove outra restante.
//  - addImage:     acrescenta uma imagem preservando exatamente uma principal.
//  - reorder:      reordena as imagens sem quebrar o invariante da principal.
// ---------------------------------------------------------------------------

/**
 * Garante o invariante "exatamente uma principal quando há imagens" (Req 3.3).
 * Se a lista estiver vazia, retorna-a como está. Caso contrário, assegura que
 * uma — e apenas uma — imagem tenha `isPrincipal = true`: preserva a primeira
 * imagem já marcada como principal (mais próxima do início) e desmarca as
 * demais; se nenhuma estiver marcada, promove a primeira imagem da lista.
 *
 * Função pura: recebe uma lista já clonada e devolve uma nova lista de objetos
 * clonados, sem mutar a entrada.
 *
 * @param {Imagem[]} imagens
 * @returns {Imagem[]}
 */
function ensureOnePrincipal(imagens) {
  const list = Array.isArray(imagens) ? imagens : [];
  if (list.length === 0) return list;

  let principalIndex = list.findIndex((img) => img && img.isPrincipal);
  if (principalIndex === -1) principalIndex = 0;

  return list.map((img, i) => ({
    ...img,
    isPrincipal: i === principalIndex
  }));
}

/**
 * Marca a imagem no índice informado como Imagem_Principal e desmarca todas as
 * demais imagens da mesma cor (Req 3.4). Índices inválidos resultam em um
 * no-op defensivo que ainda assim normaliza o invariante da principal.
 *
 * Função pura: não muta a lista de entrada.
 *
 * @param {Imagem[]} imagens
 * @param {number} index
 * @returns {Imagem[]}
 */
export function setPrincipal(imagens, index) {
  const list = Array.isArray(imagens) ? imagens : [];

  // Índice inválido: no-op defensivo — apenas normaliza o invariante.
  if (!Number.isInteger(index) || index < 0 || index >= list.length) {
    return ensureOnePrincipal(list.map((img) => ({ ...img })));
  }

  return list.map((img, i) => ({
    ...img,
    isPrincipal: i === index
  }));
}

/**
 * Remove a imagem no índice informado. Se a imagem removida era a principal e
 * ainda restam outras imagens, promove automaticamente uma das restantes a
 * Imagem_Principal (Req 3.5), preservando exatamente uma principal (Req 3.3).
 * Índices inválidos resultam em no-op (lista inalterada).
 *
 * Função pura: não muta a lista de entrada.
 *
 * @param {Imagem[]} imagens
 * @param {number} index
 * @returns {Imagem[]}
 */
export function removeImage(imagens, index) {
  const list = Array.isArray(imagens) ? imagens : [];

  // Índice inválido: no-op defensivo (lista inalterada).
  if (!Number.isInteger(index) || index < 0 || index >= list.length) {
    return list;
  }

  const remaining = list
    .filter((_, i) => i !== index)
    .map((img) => ({ ...img }));

  // Se sobrou alguma imagem, garante exatamente uma principal (promove outra
  // quando a removida era a principal).
  return ensureOnePrincipal(remaining);
}

/**
 * Acrescenta uma nova imagem à lista da cor (Req 3.1), preservando exatamente
 * uma Imagem_Principal (Req 3.3). Se a lista estava vazia, a imagem adicionada
 * torna-se automaticamente a principal. Se já havia uma principal, ela é
 * mantida (a nova imagem entra como não-principal, salvo quando é a única).
 *
 * Aceita `novaImagem` como objeto parcial de `Imagem` (overrides da factory)
 * ou `undefined` para uma imagem em branco.
 *
 * Função pura: não muta a lista de entrada.
 *
 * @param {Imagem[]} imagens
 * @param {Partial<Imagem>} [novaImagem]
 * @returns {Imagem[]}
 */
export function addImage(imagens, novaImagem) {
  const list = Array.isArray(imagens) ? imagens : [];
  const overrides = novaImagem && typeof novaImagem === 'object' ? novaImagem : {};

  const appended = [
    ...list.map((img) => ({ ...img })),
    createImagem(overrides)
  ];

  return ensureOnePrincipal(appended);
}

/**
 * Reordena as imagens da cor, movendo a imagem de `fromIndex` para `toIndex`
 * (Req 3.7 — a ordem é definida pelo Administrador). Não quebra o invariante
 * da imagem principal (Req 3.3): a flag `isPrincipal` acompanha a imagem
 * movida. Índices inválidos resultam em no-op (lista inalterada).
 *
 * Função pura: não muta a lista de entrada.
 *
 * @param {Imagem[]} imagens
 * @param {number} fromIndex
 * @param {number} toIndex
 * @returns {Imagem[]}
 */
export function reorder(imagens, fromIndex, toIndex) {
  const list = Array.isArray(imagens) ? imagens : [];

  const valid =
    Number.isInteger(fromIndex) &&
    Number.isInteger(toIndex) &&
    fromIndex >= 0 && fromIndex < list.length &&
    toIndex >= 0 && toIndex < list.length;

  if (!valid) return list;

  const copy = list.map((img) => ({ ...img }));
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);

  // A reordenação preserva as flags; normaliza defensivamente o invariante.
  return ensureOnePrincipal(copy);
}
