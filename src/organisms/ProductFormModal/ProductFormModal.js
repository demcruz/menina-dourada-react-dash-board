// src/organisms/ProductFormModal/ProductFormModal.js
import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../../atoms/Modal/Modal';
import Button from '../../atoms/Button/Button';
import FormField from '../../molecules/FormField/FormField';
import ImageUploadGroup from '../../molecules/ImageUploadGroup/ImageUploadGroup';
import SizeStockGrid from '../../molecules/SizeStockGrid/SizeStockGrid';
import PlusIcon from '../../atoms/PlusIcon';
import TrashIcon from '../../atoms/TrashIcon';
import { addReview, deleteReview, getProductById } from '../../api/productService';
import {
  createColorVariation,
  addColor,
  removeColor,
  setPrincipal,
  removeImage,
  addImage,
  deserializeFromApi,
  serializeToApi,
  validateProduct,
  validateImageFile
} from '../../utils/variantMapper';
import './ProductFormModal.css';

const CATEGORIAS = [
  {
    value: 'Vestuário e acessórios > Roupas > Roupas de banho > Biquínis',
    label: 'Biquíni'
  },
  {
    value: 'Vestuário e acessórios > Roupas > Roupas de banho > Maiôs',
    label: 'Maiô'
  },
  {
    value: 'Vestuário e acessórios > Roupas > Roupas de banho',
    label: 'Canga / Saída de praia'
  },
  {
    value: 'Vestuário e acessórios > Roupas > Tops',
    label: 'Top / Cropped'
  },
  {
    value: 'Vestuário e acessórios > Acessórios de moda',
    label: 'Acessório de praia'
  },
  {
    value: 'Vestuário e acessórios > Roupas > Roupas esportivas',
    label: 'Moda Fitness'
  },
  {
    value: 'outros',
    label: 'Outro'
  }
];

// Mapa de compatibilidade: valores antigos (curtos) → novo valor GMC
const CATEGORIA_LEGACY_MAP = {
  'biquinis':   'Vestuário e acessórios > Roupas > Roupas de banho > Biquínis',
  'maios':      'Vestuário e acessórios > Roupas > Roupas de banho > Maiôs',
  'saidas':     'Vestuário e acessórios > Roupas > Roupas de banho',
  'acessorios': 'Vestuário e acessórios > Acessórios de moda',
  'cangas':     'Vestuário e acessórios > Roupas > Roupas de banho',
  'outros':     'outros'
};

const CATEGORIA_DEFAULT = 'Vestuário e acessórios > Roupas > Roupas de banho > Biquínis';

// Resolve categoria vinda da API (pode ser valor legado curto ou já o valor GMC)
function resolveCategoria(value) {
  if (!value) return CATEGORIA_DEFAULT;
  return CATEGORIA_LEGACY_MAP[value] || value;
}

const UFS = ['RJ', 'GO'];

const DESCRICAO_MIN = 50;
const NOME_MIN = 3;

function slugify(text) {
  return text.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// Estoque total de uma cor (soma do estoque de todos os tamanhos).
function totalEstoqueCor(cor) {
  if (!cor || !cor.estoquePorTamanho) return 0;
  return Object.values(cor.estoquePorTamanho)
    .reduce((soma, v) => soma + (parseInt(v, 10) || 0), 0);
}

// Checklist Merchant Center (modelo cor-cêntrico)
function useMerchantChecklist(nome, descricao, cores) {
  const slug = slugify(nome);
  const nomeOk = nome.trim().length >= NOME_MIN;
  const descricaoOk = descricao.trim().length >= DESCRICAO_MIN;
  const slugOk = slug.length > 0;

  const precoOk = cores.every(c => {
    const p = parseFloat(String(c.precoVenda).replace(',', '.'));
    return !isNaN(p) && p > 0;
  });

  // Cada cor deve ter ao menos um tamanho selecionado.
  const estoqueDefinido = cores.every(c => Array.isArray(c.tamanhos) && c.tamanhos.length > 0);

  const imagemPrincipalOk = cores.every(c =>
    c.imagens.some(img => img.isPrincipal && (img.filePreviewUrl || img.file || img.url))
  );

  const allOk = nomeOk && descricaoOk && slugOk && precoOk && estoqueDefinido && imagemPrincipalOk;

  return { nomeOk, descricaoOk, slugOk, precoOk, estoqueDefinido, imagemPrincipalOk, allOk };
}

// Preview Google Shopping (modelo cor-cêntrico)
function GoogleShoppingPreview({ nome, cores, marca }) {
  const slug = slugify(nome);
  const primeiraCor = cores[0];
  const preco = primeiraCor ? parseFloat(String(primeiraCor.precoVenda).replace(',', '.')) : 0;
  const estoque = primeiraCor ? totalEstoqueCor(primeiraCor) : 0;
  const imagemPrincipal = primeiraCor?.imagens?.find(img => img.isPrincipal && img.filePreviewUrl);

  return (
    <div className="gsc-preview">
      <div className="gsc-preview-header">
        <span className="gsc-preview-badge">Preview Google Shopping</span>
      </div>
      <div className="gsc-card">
        <div className="gsc-image">
          {imagemPrincipal
            ? <img src={imagemPrincipal.filePreviewUrl} alt={nome} />
            : <div className="gsc-image-placeholder">Sem imagem</div>
          }
        </div>
        <div className="gsc-info">
          <div className="gsc-product-name">{nome || 'Nome do produto'}</div>
          <div className="gsc-brand">{marca || 'Menina Dourada'}</div>
          <div className="gsc-price">
            {preco > 0 ? `R$ ${preco.toFixed(2).replace('.', ',')}` : 'R$ —'}
          </div>
          <div className={`gsc-stock ${estoque > 0 ? 'in-stock' : 'out-of-stock'}`}>
            {estoque > 0 ? 'Em estoque' : 'Fora de estoque'}
          </div>
          <div className="gsc-url">
            meninadourada.shop/produto/{slug || '...'}
          </div>
        </div>
      </div>
    </div>
  );
}

// GMC badge — subtle tooltip indicator
function GmcBadge() {
  return (
    <span className="gmc-badge" title="Usado no Google Shopping">
      GMC
    </span>
  );
}

// Star display (read-only or interactive)
function Stars({ value, max = 5, interactive = false, onChange }) {
  return (
    <span className="stars-row">
      {Array.from({ length: max }, (_, i) => {
        const filled = i < Math.round(value);
        if (interactive) {
          return (
            <button
              key={i}
              type="button"
              className={`star-btn ${filled ? 'filled' : ''}`}
              onClick={() => onChange && onChange(i + 1)}
              aria-label={`${i + 1} estrela${i > 0 ? 's' : ''}`}
            >★</button>
          );
        }
        return <span key={i} className={`star ${filled ? 'filled' : ''}`}>★</span>;
      })}
    </span>
  );
}

const ProductFormModal = ({ isOpen, onClose, onSubmit, initialData = null, isSaving = false }) => {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [ufCadastro, setUfCadastro] = useState('RJ');
  const [categoria, setCategoria] = useState(CATEGORIA_DEFAULT);
  const [marca, setMarca] = useState('Menina Dourada');
  const [tagsInput, setTagsInput] = useState('');
  const [amazonUrl, setAmazonUrl] = useState('');
  const [amazonUrlError, setAmazonUrlError] = useState('');
  // Modelo cor-cêntrico (ColorVariation[]) — cada cor tem imagens, tamanhos e estoque próprios.
  const [cores, setCores] = useState([createColorVariation()]);
  const [activeTab, setActiveTab] = useState('produto');
  const [activeCorIndex, setActiveCorIndex] = useState(0);
  const [showPreview, setShowPreview] = useState(false);
  // Erro de validação agregada (validateProduct) exibido no topo do formulário (Tarefa 10.2).
  const [validationError, setValidationError] = useState(null);

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewVerified, setReviewVerified] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [isSavingReview, setIsSavingReview] = useState(false);

  const checklist = useMerchantChecklist(nome, descricao, cores);
  const slug = slugify(nome);

  useEffect(() => {
    if (isOpen && initialData) {
      setNome(initialData.nome || initialData.name || '');
      setDescricao(initialData.descricao || initialData.description || '');
      setAtivo(initialData.ativo !== undefined ? Boolean(initialData.ativo) : true);
      setUfCadastro(initialData.ufCadastro || 'RJ');
      setCategoria(resolveCategoria(initialData.categoria));
      setMarca(initialData.marca || 'Menina Dourada');
      setTagsInput(Array.isArray(initialData.tags) ? initialData.tags.join(', ') : '');
      setAmazonUrl(initialData.amazonUrl || '');
      setAmazonUrlError('');
      setValidationError(null);
      setReviews(Array.isArray(initialData.reviews) ? initialData.reviews : []);

      // Carrega o produto existente no modelo cor-cêntrico (Req 6.1).
      if (initialData.variacoes && initialData.variacoes.length > 0) {
        const colorVariations = deserializeFromApi(initialData.variacoes);
        setCores(colorVariations.length > 0 ? colorVariations : [createColorVariation()]);
      } else {
        setCores([createColorVariation()]);
      }
      setActiveCorIndex(0);
    } else if (isOpen && !initialData) {
      resetForm();
    }
  }, [isOpen, initialData]);

  const resetForm = () => {
    setNome('');
    setDescricao('');
    setAtivo(true);
    setUfCadastro('RJ');
    setCategoria(CATEGORIA_DEFAULT);
    setMarca('Menina Dourada');
    setTagsInput('');
    setAmazonUrl('');
    setAmazonUrlError('');
    setValidationError(null);
    setReviews([]);
    setReviewAuthor('');
    setReviewRating(5);
    setReviewBody('');
    setReviewVerified(false);
    setReviewError('');
    setCores([createColorVariation()]);
    setActiveTab('produto');
    setActiveCorIndex(0);
    setShowPreview(false);
  };

  const handleModalClose = () => {
    if (isSaving) return;
    onClose();
  };

  // ── Atualização de campos de nível de cor ────────────────────────────────
  const updateCor = (index, field, value) => {
    setCores(prev => prev.map((c, i) => {
      if (i !== index) return c;
      if (field.includes('.')) {
        const [parent, child] = field.split('.');
        return { ...c, [parent]: { ...c[parent], [child]: value } };
      }
      return { ...c, [field]: value };
    }));
  };

  // ── Reducers de cores (Req 2.1, 2.4, 2.5, 2.6) ────────────────────────────
  const handleAddColor = () => {
    const result = addColor(cores);
    if (result.added) {
      setCores(result.colorVariations);
      setActiveCorIndex(result.colorVariations.length - 1);
    }
  };

  const handleRemoveColor = (index) => {
    const next = removeColor(cores, index);
    if (next === cores) {
      // No-op: última cor restante não pode ser removida (Req 2.5).
      alert('O produto deve ter ao menos uma cor.');
      return;
    }
    setCores(next);
    setActiveCorIndex(prev => (prev >= next.length ? next.length - 1 : prev));
  };

  // ── Reducers de imagens por cor (Req 3.1, 3.3, 3.4, 3.5) ──────────────────
  const setCorImagens = (index, novasImagens) => {
    setCores(prev => prev.map((c, i) => (i === index ? { ...c, imagens: novasImagens } : c)));
  };

  const handleSetPrincipal = (imageIndex) => {
    setCorImagens(activeCorIndex, setPrincipal(cores[activeCorIndex].imagens, imageIndex));
  };

  const handleRemoveImage = (imageIndex) => {
    setCorImagens(activeCorIndex, removeImage(cores[activeCorIndex].imagens, imageIndex));
  };

  const handleAddImage = () => {
    setCorImagens(activeCorIndex, addImage(cores[activeCorIndex].imagens));
  };

  const handleImageAltTextChange = (imageIndex, value) => {
    const novas = cores[activeCorIndex].imagens.map((img, i) =>
      i === imageIndex ? { ...img, altText: value } : img
    );
    setCorImagens(activeCorIndex, novas);
  };

  // ── Tamanhos e estoque por cor (Req 4.1, 4.3, 4.4, 4.6) ───────────────────
  const handleToggleTamanho = (tamanho) => {
    setCores(prev => prev.map((c, i) => {
      if (i !== activeCorIndex) return c;
      const jaSelecionado = Array.isArray(c.tamanhos) && c.tamanhos.includes(tamanho);
      if (jaSelecionado) {
        // Desmarcar remove o tamanho e sua entrada de estoque.
        const estoquePorTamanho = { ...c.estoquePorTamanho };
        delete estoquePorTamanho[tamanho];
        return {
          ...c,
          tamanhos: c.tamanhos.filter(t => t !== tamanho),
          estoquePorTamanho
        };
      }
      // Selecionar cria a entrada de estoque com default 0 (Req 4.6).
      return {
        ...c,
        tamanhos: [...(c.tamanhos || []), tamanho],
        estoquePorTamanho: { ...c.estoquePorTamanho, [tamanho]: 0 }
      };
    }));
  };

  const handleEstoqueChange = (tamanho, valor) => {
    setCores(prev => prev.map((c, i) =>
      i === activeCorIndex
        ? { ...c, estoquePorTamanho: { ...c.estoquePorTamanho, [tamanho]: valor } }
        : c
    ));
  };

  // Lê um arquivo como Data URL (base64). Usamos Data URL — e não blob: — para
  // pré-visualização e para carregar a imagem na compressão, porque a CSP do
  // dashboard permite `img-src ... data:` mas NÃO permite `blob:` (que ficaria
  // bloqueado, quebrando o preview e a compressão de imagens grandes).
  const readFileAsDataUrl = (file) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

  // Comprime imagem no browser antes de armazenar
  // Reduz para max 1200px e qualidade 0.82 — suficiente para e-commerce
  // Evita o 413 Content Too Large do API Gateway (limite 10MB)
  const compressImage = (file) => {
    return new Promise((resolve) => {
      const MAX_PX = 1200;
      const QUALITY = 0.82;
      const MAX_MB = 1.5;

      // Se já está abaixo de 1.5MB, não comprime
      if (file.size <= MAX_MB * 1024 * 1024) {
        resolve(file);
        return;
      }

      const img = new Image();
      const reader = new FileReader();
      reader.onerror = () => resolve(file);
      reader.onload = () => {
        img.onload = () => {
          let { width, height } = img;

        // Redimensiona mantendo proporção
        if (width > MAX_PX || height > MAX_PX) {
          if (width > height) {
            height = Math.round((height * MAX_PX) / width);
            width = MAX_PX;
          } else {
            width = Math.round((width * MAX_PX) / height);
            height = MAX_PX;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (!blob) { resolve(file); return; }
              const compressed = new File([blob], file.name, { type: 'image/jpeg', lastModified: Date.now() });
              resolve(compressed);
            },
            'image/jpeg',
            QUALITY
          );
        };
        img.onerror = () => resolve(file);
        // Data URL (permitido pela CSP) em vez de blob: (bloqueado).
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleImageFileChange = async (imageIndex, file) => {
    const corIndex = activeCorIndex;

    if (!file) {
      setCores(prev => prev.map((c, i) => i === corIndex ? {
        ...c,
        imagens: c.imagens.map((img, j) =>
          j === imageIndex ? { ...img, file: null, filePreviewUrl: null } : img
        )
      } : c));
      return;
    }

    // Validação pura de tipo (Req 8.2) e tamanho bruto (Req 8.3) antes de
    // qualquer compressão. Rejeita imediatamente e sinaliza ao Administrador.
    const validation = validateImageFile(file);
    if (!validation.ok) {
      alert(validation.error);
      return;
    }

    // Comprime no browser imagens acima do limiar antes de anexar (Req 8.1).
    const compressed = await compressImage(file);
    // Pré-visualização como Data URL (Req 8.4). Data URL em vez de blob: porque
    // a CSP do dashboard permite `data:` no img-src, mas bloqueia `blob:`.
    const previewUrl = await readFileAsDataUrl(compressed);

    setCores(prev => prev.map((c, i) => i === corIndex ? {
      ...c,
      imagens: c.imagens.map((img, j) =>
        j === imageIndex ? { ...img, file: compressed, filePreviewUrl: previewUrl } : img
      )
    } : c));
  };

  const handleAmazonUrlChange = (e) => {
    const val = e.target.value;
    setAmazonUrl(val);
    if (val && !val.startsWith('http')) {
      setAmazonUrlError('O link deve começar com "http".');
    } else {
      setAmazonUrlError('');
    }
  };

  const reloadReviews = useCallback(async () => {
    if (!initialData?.id) return;
    try {
      const updated = await getProductById(initialData.id);
      if (updated) setReviews(Array.isArray(updated.reviews) ? updated.reviews : []);
    } catch (err) {
      console.error('Erro ao recarregar reviews:', err);
    }
  }, [initialData?.id]);

  const handleAddReview = async () => {
    setReviewError('');
    if (!reviewAuthor.trim()) { setReviewError('Autor é obrigatório.'); return; }
    if (reviewAuthor.trim().length > 50) { setReviewError('Autor: máximo 50 caracteres.'); return; }
    if (!reviewBody.trim() || reviewBody.trim().length < 10) { setReviewError('Texto mínimo de 10 caracteres.'); return; }
    if (reviewBody.trim().length > 500) { setReviewError('Texto máximo de 500 caracteres.'); return; }

    setIsSavingReview(true);
    try {
      await addReview(initialData.id, {
        author: reviewAuthor.trim(),
        rating: reviewRating,
        body: reviewBody.trim(),
        verified: reviewVerified,
        date: new Date().toISOString().split('T')[0]
      });
      setReviewAuthor('');
      setReviewRating(5);
      setReviewBody('');
      setReviewVerified(false);
      await reloadReviews();
    } catch (err) {
      setReviewError('Erro ao adicionar avaliação. Tente novamente.');
    } finally {
      setIsSavingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Excluir esta avaliação?')) return;
    try {
      await deleteReview(initialData.id, reviewId);
      await reloadReviews();
    } catch (err) {
      console.error('Erro ao excluir review:', err);
    }
  };

  // Navega a UI até o campo/cor/imagem ofensor de um erro de validação (Tarefa 10.2).
  const navigateToError = (error) => {
    if (!error) return;
    if (error.scope === 'produto') {
      setActiveTab('produto');
    } else {
      // 'cor' | 'imagem' | 'estoque' → aba de cores, focando a cor ofensora.
      setActiveTab('cores');
      if (typeof error.index === 'number' && error.index >= 0) {
        setActiveCorIndex(error.index);
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSaving) return;

    if (amazonUrl && !amazonUrl.startsWith('http')) {
      setAmazonUrlError('O link deve começar com "http".');
      setActiveTab('produto');
      return;
    }

    // Validação agregada do produto (mesma regra em criação e edição — Req 6.4).
    const validation = validateProduct(nome, descricao, cores);
    if (!validation.ok) {
      const firstError = validation.errors[0];
      setValidationError(firstError);
      navigateToError(firstError);
      return;
    }
    setValidationError(null);

    const tags = tagsInput.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
    const categoriaLabel = CATEGORIAS.find(c => c.value === categoria)?.label || 'OUT';

    // Serialização cor-cêntrica → variações cor+tamanho (Opção A).
    const { variacoes, files } = serializeToApi(cores, { categoriaLabel });

    const productData = {
      id: initialData?.id || null,
      nome: nome.trim(),
      descricao: descricao.trim(),
      ativo: ativo === true,
      ufCadastro,
      categoria,
      marca: marca.trim(),
      tags,
      amazonUrl: amazonUrl.trim() || null,
      variacoes
    };

    onSubmit(productData, files);
  };

  const currentCor = cores[activeCorIndex] || cores[0];
  const descricaoCount = descricao.trim().length;
  const descricaoOk = descricaoCount >= DESCRICAO_MIN;
  const primeiroEstoqueTotal = cores[0] ? totalEstoqueCor(cores[0]) : 0;

  return (
    <Modal isOpen={isOpen} onClose={handleModalClose}>
      <div className="product-form-modal">
        <div className="modal-header">
          <h3 className="modal-title">{initialData ? 'Editar Produto' : 'Novo Produto'}</h3>
          <Button
            onClick={handleModalClose}
            className="icon-only close-modal-button"
            disabled={isSaving}
            icon={() => (
              <svg xmlns="http://www.w3.org/2000/svg" className="button-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            )}
          />
        </div>

        <div className="form-tabs">
          <button type="button" className={`form-tab ${activeTab === 'produto' ? 'active' : ''}`} onClick={() => setActiveTab('produto')}>
            Produto
          </button>
          <button type="button" className={`form-tab ${activeTab === 'cores' ? 'active' : ''}`} onClick={() => setActiveTab('cores')}>
            Cores ({cores.length})
          </button>
          {initialData?.id && (
            <button type="button" className={`form-tab ${activeTab === 'avaliacoes' ? 'active' : ''}`} onClick={() => setActiveTab('avaliacoes')}>
              Avaliações {reviews.length > 0 && <span className="tab-count">({reviews.length})</span>}
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="product-form">
          {/* Banner de erro de validação (Tarefa 10.2) */}
          {validationError && (
            <div className="form-validation-error" role="alert" aria-live="assertive">
              <span className="form-validation-error-icon" aria-hidden="true">⚠️</span>
              <span>{validationError.message}</span>
            </div>
          )}

          {/* Aba Produto */}
          <div className={`form-section ${activeTab === 'produto' ? 'active' : ''}`}>

            {/* Nome + slug preview */}
            <div className="form-group">
              <div className="form-label-row">
                <FormField
                  label="Nome do Produto"
                  id="nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  placeholder="Ex: Biquíni Laranja Verão 2025"
                />
                <GmcBadge />
              </div>
              {nome.trim().length > 0 && (
                <div className="slug-preview">
                  URL do produto: <span>meninadourada.shop/produto/{slug || '...'}</span>
                </div>
              )}
            </div>

            {/* Descrição + contador */}
            <div className="form-group">
              <div className="form-label-row">
                <FormField
                  label="Descrição"
                  id="descricao"
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Descrição detalhada do produto"
                  isTextarea
                />
                <GmcBadge />
              </div>
              <div className={`descricao-counter ${descricaoOk ? 'ok' : 'warn'}`}>
                {descricaoCount}/{DESCRICAO_MIN} caracteres
                {!descricaoOk && descricaoCount > 0 && (
                  <span className="descricao-error"> — Descrição muito curta. O Google Merchant Center exige mínimo de {DESCRICAO_MIN} caracteres.</span>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <div className="form-label-row">
                  <label htmlFor="categoria" className="form-label">Categoria</label>
                  <GmcBadge />
                </div>
                <select id="categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} className="form-select">
                  {CATEGORIAS.map(cat => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
                </select>
                {categoria === 'outros' && (
                  <input
                    type="text"
                    className="form-select"
                    style={{ marginTop: '0.375rem' }}
                    placeholder="Digite a categoria Google Merchant Center"
                    onChange={(e) => setCategoria(e.target.value === '' ? 'outros' : e.target.value)}
                  />
                )}
              </div>
              <div className="form-group">
                <label htmlFor="ufCadastro" className="form-label">UF Cadastro</label>
                <select id="ufCadastro" value={ufCadastro} onChange={(e) => setUfCadastro(e.target.value)} className="form-select">
                  {UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                </select>
              </div>
            </div>

            <div className="form-label-row">
              <FormField label="Marca" id="marca" value={marca} onChange={(e) => setMarca(e.target.value)} placeholder="Ex: Menina Dourada" />
              <GmcBadge />
            </div>
            <FormField label="Tags (separadas por vírgula)" id="tags" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="Ex: verao, praia, biquini, moda-2025" />

            <div className="form-group">
              <FormField
                label="Link da Amazon"
                id="amazon-url"
                value={amazonUrl}
                onChange={handleAmazonUrlChange}
                placeholder="https://www.amazon.com/..."
                data-testid="amazon-url-input"
              />
              {amazonUrlError && (
                <span className="amazon-url-error">{amazonUrlError}</span>
              )}
              {!amazonUrlError && (
                <span className="amazon-url-hint">Link opcional para compra pela Amazon</span>
              )}
            </div>

            <div className="form-group">
              <label className="form-checkbox-label">
                <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="form-checkbox" />
                <span>Produto Ativo</span>
              </label>
            </div>

            {/* Checklist Merchant Center */}
            <div className="merchant-checklist">
              <div className="merchant-checklist-title">Conformidade Google Merchant Center</div>
              <ul className="merchant-checklist-list">
                <li className={checklist.nomeOk ? 'ok' : 'fail'}>
                  {checklist.nomeOk ? '✅' : '❌'} Nome preenchido (mín. {NOME_MIN} caracteres)
                </li>
                <li className={checklist.descricaoOk ? 'ok' : 'fail'}>
                  {checklist.descricaoOk ? '✅' : '❌'} Descrição (mín. {DESCRICAO_MIN} caracteres)
                </li>
                <li className={checklist.imagemPrincipalOk ? 'ok' : 'fail'}>
                  {checklist.imagemPrincipalOk ? '✅' : '❌'} Imagem principal por cor
                </li>
                <li className={checklist.precoOk ? 'ok' : 'fail'}>
                  {checklist.precoOk ? '✅' : '❌'} Preço de venda &gt; 0
                </li>
                <li className={checklist.estoqueDefinido ? 'ok' : 'fail'}>
                  {checklist.estoqueDefinido ? '✅' : '❌'} Tamanhos definidos por cor{' '}
                  <span className={`stock-badge ${primeiroEstoqueTotal > 0 ? 'in-stock' : 'out-of-stock'}`}>
                    {primeiroEstoqueTotal > 0 ? 'Em estoque' : 'Fora de estoque'}
                  </span>
                </li>
                <li className={checklist.slugOk ? 'ok' : 'fail'}>
                  {checklist.slugOk ? '✅' : '❌'} URL válida gerada
                </li>
              </ul>
            </div>

            {/* Preview Google Shopping */}
            <div className="preview-toggle-row">
              <button type="button" className="preview-toggle-btn" onClick={() => setShowPreview(p => !p)}>
                {showPreview ? 'Ocultar preview Google Shopping' : 'Ver preview Google Shopping'}
              </button>
            </div>
            {showPreview && <GoogleShoppingPreview nome={nome} cores={cores} marca={marca} />}
          </div>

          {/* Aba Cores */}
          <div className={`form-section ${activeTab === 'cores' ? 'active' : ''}`}>
            <div className="variacao-selector">
              <div className="variacao-tabs">
                {cores.map((c, index) => (
                  <button key={index} type="button" className={`variacao-tab ${activeCorIndex === index ? 'active' : ''}`} onClick={() => setActiveCorIndex(index)}>
                    {c.cor || `Cor ${index + 1}`}
                  </button>
                ))}
                <button type="button" className="variacao-tab add-variacao" onClick={handleAddColor}><PlusIcon /></button>
              </div>
            </div>

            {currentCor && (
              <div className="variacao-form">
                <div className="variacao-header">
                  <span className="variacao-title">Cor {activeCorIndex + 1}</span>
                  {cores.length > 1 && (
                    <Button type="button" onClick={() => handleRemoveColor(activeCorIndex)} className="icon-only remove-variacao-btn" icon={TrashIcon} />
                  )}
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <div className="form-label-row">
                      <FormField
                        label="Cor"
                        id={`cor-${activeCorIndex}`}
                        value={currentCor.cor}
                        onChange={(e) => updateCor(activeCorIndex, 'cor', e.target.value)}
                        required
                        placeholder="Ex: Azul, Rosa, Preto..."
                      />
                      <GmcBadge />
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <FormField label="Custo Unitário (R$)" id={`custoUnitario-${activeCorIndex}`} type="number" min="0" step="0.01" value={currentCor.custoUnitario} onChange={(e) => updateCor(activeCorIndex, 'custoUnitario', e.target.value)} placeholder="0.00" />
                  <FormField label="Preço Venda (R$)" id={`precoVenda-${activeCorIndex}`} type="number" min="0" step="0.01" value={currentCor.precoVenda} onChange={(e) => updateCor(activeCorIndex, 'precoVenda', e.target.value)} required placeholder="0.00" />
                </div>

                {/* ── Desconto ─────────────────────────────────────────────── */}
                <div className="form-row">
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-checkbox-label">
                      <input
                        type="checkbox"
                        checked={currentCor.temDesconto || false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateCor(activeCorIndex, 'temDesconto', checked);
                          if (!checked) {
                            // Ao desativar: limpa desconto e restaura precoVenda = precoOriginal
                            const orig = parseFloat(String(currentCor.precoOriginal || '').replace(',', '.'));
                            if (!isNaN(orig) && orig > 0) {
                              updateCor(activeCorIndex, 'precoVenda', String(orig));
                            }
                            updateCor(activeCorIndex, 'precoOriginal', '');
                            updateCor(activeCorIndex, 'descontoValor', '');
                          }
                        }}
                        className="form-checkbox"
                      />
                      <span>Aplicar desconto</span>
                    </label>
                  </div>
                </div>

                {currentCor.temDesconto && (() => {
                  const precoOrigNum = parseFloat(String(currentCor.precoOriginal || currentCor.precoVenda || '').replace(',', '.')) || 0;
                  const descValNum  = parseFloat(String(currentCor.descontoValor || '').replace(',', '.')) || 0;
                  const descontoTipo = currentCor.descontoTipo || 'percent';
                  let precoFinal = precoOrigNum;
                  if (descValNum > 0 && precoOrigNum > 0) {
                    precoFinal = descontoTipo === 'percent'
                      ? precoOrigNum * (1 - descValNum / 100)
                      : precoOrigNum - descValNum;
                    precoFinal = Math.max(0, precoFinal);
                  }
                  const pctDisplay = precoOrigNum > 0 && precoFinal < precoOrigNum
                    ? Math.round((1 - precoFinal / precoOrigNum) * 100)
                    : 0;

                  return (
                    <div style={{ background: '#fdf8f0', border: '1px dashed #c9a96e', borderRadius: 8, padding: '14px 16px', marginBottom: 8 }}>
                      <div className="form-row">
                        <div className="form-group">
                          <label className="form-label">Preço Original (R$)</label>
                          <input
                            type="number" min="0" step="0.01"
                            className="form-select"
                            placeholder="Ex: 99.90"
                            value={currentCor.precoOriginal || ''}
                            onChange={(e) => {
                              const orig = e.target.value;
                              updateCor(activeCorIndex, 'precoOriginal', orig);
                              // Recalcular precoVenda
                              const origNum = parseFloat(String(orig).replace(',', '.')) || 0;
                              const dv = parseFloat(String(currentCor.descontoValor || '').replace(',', '.')) || 0;
                              if (origNum > 0 && dv > 0) {
                                const final = descontoTipo === 'percent'
                                  ? origNum * (1 - dv / 100)
                                  : origNum - dv;
                                updateCor(activeCorIndex, 'precoVenda', Math.max(0, final).toFixed(2));
                              } else if (origNum > 0) {
                                updateCor(activeCorIndex, 'precoVenda', origNum.toFixed(2));
                              }
                            }}
                          />
                        </div>

                        <div className="form-group">
                          <label className="form-label">Tipo de desconto</label>
                          <select
                            className="form-select"
                            value={descontoTipo}
                            onChange={(e) => {
                              updateCor(activeCorIndex, 'descontoTipo', e.target.value);
                              updateCor(activeCorIndex, 'descontoValor', '');
                            }}
                          >
                            <option value="percent">Percentual (%)</option>
                            <option value="fixed">Valor fixo (R$)</option>
                          </select>
                        </div>

                        <div className="form-group">
                          <label className="form-label">
                            {descontoTipo === 'percent' ? 'Desconto (%)' : 'Desconto (R$)'}
                          </label>
                          <input
                            type="number" min="0" step={descontoTipo === 'percent' ? '1' : '0.01'}
                            max={descontoTipo === 'percent' ? '99' : undefined}
                            className="form-select"
                            placeholder={descontoTipo === 'percent' ? 'Ex: 20' : 'Ex: 15.00'}
                            value={currentCor.descontoValor || ''}
                            onChange={(e) => {
                              const dv = e.target.value;
                              updateCor(activeCorIndex, 'descontoValor', dv);
                              // Recalcular precoVenda automaticamente
                              const origNum = parseFloat(String(currentCor.precoOriginal || '').replace(',', '.')) || 0;
                              const dvNum   = parseFloat(String(dv).replace(',', '.')) || 0;
                              if (origNum > 0 && dvNum > 0) {
                                const final = descontoTipo === 'percent'
                                  ? origNum * (1 - dvNum / 100)
                                  : origNum - dvNum;
                                updateCor(activeCorIndex, 'precoVenda', Math.max(0, final).toFixed(2));
                              }
                            }}
                          />
                        </div>
                      </div>

                      {precoFinal > 0 && precoFinal < precoOrigNum && (
                        <div style={{ marginTop: 8, fontSize: 13, color: '#065f46', background: '#d1fae5', borderRadius: 6, padding: '6px 12px', display: 'inline-flex', gap: 12, alignItems: 'center' }}>
                          <span>De <strong style={{ textDecoration: 'line-through', color: '#6b7280' }}>R$ {precoOrigNum.toFixed(2).replace('.', ',')}</strong></span>
                          <span>por <strong style={{ color: '#065f46', fontSize: 15 }}>R$ {precoFinal.toFixed(2).replace('.', ',')}</strong></span>
                          <span style={{ background: '#059669', color: '#fff', borderRadius: 4, padding: '1px 7px', fontWeight: 700 }}>-{pctDisplay}%</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="form-row">
                  <FormField label="Peso (kg)" id={`peso-${activeCorIndex}`} type="number" min="0" step="0.01" value={currentCor.peso} onChange={(e) => updateCor(activeCorIndex, 'peso', e.target.value)} placeholder="0.00" />
                </div>

                <div className="dimensoes-section">
                  <label className="form-label">Dimensões (cm)</label>
                  <div className="form-row three-cols">
                    <FormField label="Altura" id={`altura-${activeCorIndex}`} type="number" min="0" value={currentCor.dimensoes.altura} onChange={(e) => updateCor(activeCorIndex, 'dimensoes.altura', e.target.value)} placeholder="0" />
                    <FormField label="Largura" id={`largura-${activeCorIndex}`} type="number" min="0" value={currentCor.dimensoes.largura} onChange={(e) => updateCor(activeCorIndex, 'dimensoes.largura', e.target.value)} placeholder="0" />
                    <FormField label="Comprimento" id={`comprimento-${activeCorIndex}`} type="number" min="0" value={currentCor.dimensoes.comprimento} onChange={(e) => updateCor(activeCorIndex, 'dimensoes.comprimento', e.target.value)} placeholder="0" />
                  </div>
                </div>

                {/* Tamanhos e estoque por cor */}
                <div className="form-group">
                  <div className="form-label-row">
                    <label className="form-label">Tamanhos e estoque desta cor</label>
                    <GmcBadge />
                  </div>
                  <SizeStockGrid
                    tamanhos={currentCor.tamanhos}
                    estoquePorTamanho={currentCor.estoquePorTamanho}
                    onToggleTamanho={handleToggleTamanho}
                    onEstoqueChange={handleEstoqueChange}
                  />
                </div>

                {/* Imagens da cor */}
                <div className="form-images-section">
                  <div className="form-label-row">
                    <label className="form-images-label">Imagens da Cor</label>
                    <GmcBadge />
                  </div>
                  {!currentCor.imagens.some(img => img.isPrincipal && (img.filePreviewUrl || img.file || img.url)) && (
                    <div className="principal-warning">
                      ⚠️ Marque uma imagem como principal para aparecer no Google Shopping
                    </div>
                  )}
                  <div className="image-upload-groups-container">
                    {currentCor.imagens.map((img, imgIndex) => (
                      <div key={imgIndex} className={`variacao-image-item ${img.isPrincipal ? 'is-principal' : ''}`}>
                        {img.isPrincipal && <span className="principal-badge">Principal</span>}
                        <ImageUploadGroup
                          index={imgIndex}
                          onRemove={() => handleRemoveImage(imgIndex)}
                          onFileChange={(idx, file) => handleImageFileChange(idx, file)}
                          filePreviewUrl={img.filePreviewUrl || img.url || img.path}
                          showRemoveButton={currentCor.imagens.length > 1}
                          altText={img.altText}
                          onAltTextChange={(value) => handleImageAltTextChange(imgIndex, value)}
                        />
                        <label className="principal-checkbox">
                          <input
                            type="radio"
                            name={`principal-${activeCorIndex}`}
                            checked={img.isPrincipal}
                            onChange={() => handleSetPrincipal(imgIndex)}
                          />
                          <span>Marcar como principal</span>
                        </label>
                      </div>
                    ))}
                  </div>
                  <Button type="button" onClick={handleAddImage} className="add-image-button" icon={PlusIcon}>
                    Adicionar imagem
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Aba Avaliações — só exibida em modo edição */}
          {initialData?.id && (
            <div className={`form-section ${activeTab === 'avaliacoes' ? 'active' : ''}`}>

              {/* Resumo */}
              {(initialData.reviewCount > 0 || reviews.length > 0) && (
                <div className="reviews-summary">
                  <Stars value={initialData.ratingValue || 0} />
                  <span className="reviews-summary-text">
                    {(initialData.ratingValue || 0).toFixed(1)} · {initialData.reviewCount ?? reviews.length} avaliação(ões)
                  </span>
                </div>
              )}

              {/* Lista de reviews existentes */}
              {reviews.length === 0 ? (
                <p className="reviews-empty">Nenhuma avaliação ainda.</p>
              ) : (
                <div className="reviews-list">
                  {reviews.map((r) => (
                    <div key={r.id} className="review-item">
                      <div className="review-item-header">
                        <span className="review-author">{r.author}</span>
                        <Stars value={r.rating} />
                        {r.verified && <span className="review-verified-badge">Verificado</span>}
                        <span className="review-date">{r.date}</span>
                        <button
                          type="button"
                          className="review-delete-btn"
                          onClick={() => handleDeleteReview(r.id)}
                          title="Excluir avaliação"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                      <p className="review-body">{r.body}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Formulário para nova review */}
              <div className="review-form">
                <div className="review-form-title">Adicionar avaliação</div>

                <FormField
                  label="Autor"
                  id="review-author"
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  placeholder="Nome do cliente"
                  maxLength={50}
                />

                <div className="form-group">
                  <label className="form-label">Nota</label>
                  <Stars value={reviewRating} interactive onChange={setReviewRating} />
                </div>

                <FormField
                  label="Texto da avaliação"
                  id="review-body"
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                  placeholder="Mínimo 10, máximo 500 caracteres"
                  isTextarea
                />
                <div className={`descricao-counter ${reviewBody.trim().length >= 10 ? 'ok' : 'warn'}`}>
                  {reviewBody.trim().length}/500
                </div>

                <div className="form-group">
                  <label className="form-checkbox-label">
                    <input
                      type="checkbox"
                      checked={reviewVerified}
                      onChange={(e) => setReviewVerified(e.target.checked)}
                      className="form-checkbox"
                    />
                    <span>Compra verificada</span>
                  </label>
                </div>

                {reviewError && <span className="amazon-url-error">{reviewError}</span>}

                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddReview}
                  disabled={isSavingReview}
                >
                  {isSavingReview ? 'Salvando...' : 'Adicionar avaliação'}
                </Button>
              </div>
            </div>
          )}

          <div className="form-actions">
            <Button type="button" onClick={handleModalClose} variant="secondary" disabled={isSaving}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving || !checklist.allOk}>
              {isSaving && <span className="button-spinner" aria-hidden="true" />}
              {isSaving ? 'Salvando...' : 'Salvar Produto'}
            </Button>
          </div>
        </form>

        {isSaving && (
          <div className="modal-saving-overlay" aria-live="polite">
            <div className="modal-saving-card">
              <span className="modal-spinner" aria-hidden="true" />
              Salvando produto...
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default ProductFormModal;
