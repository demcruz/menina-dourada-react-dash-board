/**
 * Utilitário de cálculo de margem — reutilizável pelo backend futuramente.
 *
 * Fórmula:
 *   fixos       = PIX + anúncios + embalagem (se frete não cobrado do cliente)
 *   percentuais = (reserva% + imposto%) / 100
 *   custoTotal  = custoProduto + fixos + (preçoVenda × percentuais)
 *   lucro       = preçoVenda - custoTotal
 *   margem      = (lucro / preçoVenda) × 100
 */

export const DEFAULT_COSTS = {
  taxaPix: 2.00,
  custoAnuncios: 6.00,
  embalagem: 0.00,
  frete: 0.00,
  modoFrete: 'absorvido', // 'embutido' | 'cobrado' | 'absorvido'
  reservaImprevistos: 3,
  impostoVenda: 0,
  simularImposto: true,
  margemMinima: 25,
  margemIdeal: 40,
  bloquearAbaixoMinima: false,
  exigirConfirmacaoAlerta: true,
};

export const STORAGE_KEY = 'costMarginConfig';

/**
 * Lê a config salva no localStorage, com fallback para DEFAULT_COSTS.
 */
export function loadConfig() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...DEFAULT_COSTS, ...JSON.parse(saved) };
  } catch (_) {}
  return { ...DEFAULT_COSTS };
}

/**
 * Calcula margem de um produto.
 *
 * @param {number} custoProduto  - Custo de compra do produto (R$)
 * @param {number} precoVenda    - Preço de venda (R$)
 * @param {object} config        - Configurações globais (usa DEFAULT_COSTS se omitido)
 * @param {number} embalagemEspecifica - Embalagem específica do produto (sobrescreve global)
 * @returns {{ custoTotal, lucro, margem, fixos, percentuais }}
 */
export function calcularMargem(custoProduto, precoVenda, config = DEFAULT_COSTS, embalagemEspecifica = null) {
  if (!precoVenda || precoVenda <= 0) {
    return { custoTotal: 0, lucro: 0, margem: 0, fixos: 0, percentuais: 0 };
  }

  const impostoEfetivo = config.simularImposto
    ? (config.impostoVenda || 5)
    : (config.impostoVenda || 0);

  const embalagemUsada = embalagemEspecifica != null ? embalagemEspecifica : (config.embalagem || 0);
  const freteFixo = config.modoFrete !== 'cobrado' ? (config.frete || 0) : 0;

  const fixos = (config.taxaPix || 0) + (config.custoAnuncios || 0) + embalagemUsada + freteFixo;
  const percentuais = precoVenda * ((( config.reservaImprevistos || 0) + impostoEfetivo) / 100);
  const custoTotal = (custoProduto || 0) + fixos + percentuais;
  const lucro = precoVenda - custoTotal;
  const margem = (lucro / precoVenda) * 100;

  return { custoTotal, lucro, margem, fixos, percentuais };
}

/**
 * Retorna o status de margem baseado nas regras configuradas.
 */
export function getMargemStatus(margem, config = DEFAULT_COSTS) {
  if (margem >= (config.margemIdeal || 40)) {
    return { color: 'green', label: 'Margem saudável', badge: 'saudável' };
  }
  if (margem >= (config.margemMinima || 25)) {
    return { color: 'yellow', label: 'Margem em atenção', badge: 'atenção' };
  }
  return { color: 'red', label: 'Abaixo do mínimo', badge: 'abaixo do mínimo' };
}
