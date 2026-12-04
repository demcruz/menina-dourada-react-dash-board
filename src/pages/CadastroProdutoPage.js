// src/pages/CadastroProdutoPage.js
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import AppShell from '../components/layout/AppShell';
import ProductFormModal from '../organisms/ProductFormModal/ProductFormModal';
import { getProducts, createProduct, updateProduct } from '../api/productService';
import { calcularMargem, getMargemStatus, loadConfig, STORAGE_KEY } from '../utils/calcularMargem';
import './CadastroProdutoPage.css';

/* ─────────────────────────────────────────
   Helpers
───────────────────────────────────────── */
const formatBRL = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(v) || 0;
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const parseBRL = (s) => {
  if (!s) return 0;
  return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0;
};

const useCurrencyInput = (initial) => {
  const [num, setNum] = useState(initial);
  const [display, setDisplay] = useState(formatBRL(initial));

  const onChange = useCallback((e) => {
    setDisplay(e.target.value);
    setNum(parseBRL(e.target.value));
  }, []);

  const onBlur = useCallback(() => setDisplay(formatBRL(num)), [num]);

  const setValue = useCallback((v) => {
    setNum(v);
    setDisplay(formatBRL(v));
  }, []);

  return [num, display, onChange, onBlur, setValue];
};

/* ─────────────────────────────────────────
   Aba 1 — Custos & Margens (config global)
───────────────────────────────────────── */
function AbaConfigs({ config, onChange }) {
  const [taxaPix, taxaPixD, onTaxaPixC, onTaxaPixB, setTaxaPix] = useCurrencyInput(config.taxaPix);
  const [anuncios, anunciosD, onAnunciosC, onAnunciosB, setAnuncios] = useCurrencyInput(config.custoAnuncios);
  const [embalagem, embalagemD, onEmbalagemC, onEmbalagemB, setEmbalagem] = useCurrencyInput(config.embalagem);
  const [frete, freteD, onFreteC, onFreteB, setFrete] = useCurrencyInput(config.frete || 0);
  const [modoFrete, setModoFrete] = useState(config.modoFrete || 'absorvido');
  const [reserva, setReserva] = useState(config.reservaImprevistos);
  const [imposto, setImposto] = useState(config.impostoVenda);
  const [simularImposto, setSimularImposto] = useState(config.simularImposto);
  const [margemMin, setMargemMin] = useState(config.margemMinima);
  const [margemIdeal, setMargemIdeal] = useState(config.margemIdeal);
  const [bloquear, setBloquear] = useState(config.bloquearAbaixoMinima);
  const [exigirConf, setExigirConf] = useState(config.exigirConfirmacaoAlerta);

  // Simulador
  const [custoProd, custoProdD, onCustoProdC, onCustoProdB] = useCurrencyInput(25);
  const [precoVenda, precoVendaD, onPrecoVendaC, onPrecoVendaB] = useCurrencyInput(109);

  // Sync para cima sempre que algo muda
  useEffect(() => {
    const next = {
      taxaPix, custoAnuncios: anuncios, embalagem, frete, modoFrete,
      reservaImprevistos: reserva, impostoVenda: imposto, simularImposto,
      margemMinima: margemMin, margemIdeal, bloquearAbaixoMinima: bloquear,
      exigirConfirmacaoAlerta: exigirConf,
    };
    onChange(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taxaPix, anuncios, embalagem, frete, modoFrete, reserva, imposto, simularImposto, margemMin, margemIdeal, bloquear, exigirConf]);

  // Carrega valores iniciais do localStorage uma vez
  useEffect(() => {
    const saved = loadConfig();
    setTaxaPix(saved.taxaPix);
    setAnuncios(saved.custoAnuncios);
    setEmbalagem(saved.embalagem);
    setFrete(saved.frete || 0);
    setModoFrete(saved.modoFrete || 'absorvido');
    setReserva(saved.reservaImprevistos);
    setImposto(saved.impostoVenda);
    setSimularImposto(saved.simularImposto);
    setMargemMin(saved.margemMinima);
    setMargemIdeal(saved.margemIdeal);
    setBloquear(saved.bloquearAbaixoMinima);
    setExigirConf(saved.exigirConfirmacaoAlerta);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentConfig = {
    taxaPix, custoAnuncios: anuncios, embalagem, frete, modoFrete,
    reservaImprevistos: reserva, impostoVenda: imposto, simularImposto,
    margemMinima: margemMin, margemIdeal,
  };

  const sim = useMemo(() => calcularMargem(custoProd, precoVenda, currentConfig), 
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [custoProd, precoVenda, taxaPix, anuncios, embalagem, frete, modoFrete, reserva, imposto, simularImposto]);

  const status = getMargemStatus(sim.margem, { margemMinima: margemMin, margemIdeal });

  const pct = (v) => Math.min(100, Math.max(0, v));
  const prodPct  = precoVenda > 0 ? pct((custoProd / precoVenda) * 100) : 0;
  const fixosPct = precoVenda > 0 ? pct((sim.fixos / precoVenda) * 100) : 0;
  const percPct  = precoVenda > 0 ? pct((sim.percentuais / precoVenda) * 100) : 0;
  const lucroPct = sim.margem > 0 ? pct(sim.margem) : 0;

  return (
    <div>
      {/* Custos Fixos */}
      <div className="cp-card">
        <p className="cp-card-title">💰 Custos Fixos por Venda</p>
        <p className="cp-card-subtitle">Aplicados automaticamente a todos os produtos</p>
        <div className="cp-form-row">
          <div className="cp-form-group">
            <label className="cp-label">Taxa PIX (R$)</label>
            <input className="cp-input" inputMode="decimal" value={taxaPixD} onChange={onTaxaPixC} onBlur={onTaxaPixB} />
            <span className="cp-hint">Cobrança fixa por transação</span>
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Custo médio de anúncios (R$)</label>
            <input className="cp-input" inputMode="decimal" value={anunciosD} onChange={onAnunciosC} onBlur={onAnunciosB} />
            <span className="cp-hint">Média estimada por venda</span>
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Embalagem média (R$)</label>
            <input className="cp-input" inputMode="decimal" value={embalagemD} onChange={onEmbalagemC} onBlur={onEmbalagemB} />
            <span className="cp-hint">Opcional</span>
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Frete médio (R$)</label>
            <input className="cp-input" inputMode="decimal" value={freteD} onChange={onFreteC} onBlur={onFreteB} />
            <span className="cp-hint">Custo médio de envio por pedido</span>
          </div>
        </div>
        <div className="cp-form-group">
          <label className="cp-label">Modo do frete</label>
          <div className="cp-frete-mode">
            {[
              { value: 'embutido',  label: 'Embutido no preço' },
              { value: 'cobrado',   label: 'Cobrado do cliente' },
              { value: 'absorvido', label: 'Absorvido pela loja' },
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`cp-frete-option ${modoFrete === opt.value ? 'active' : ''}`}
                onClick={() => setModoFrete(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Percentuais */}
      <div className="cp-card">
        <p className="cp-card-title">📊 Percentuais sobre o Preço</p>
        <p className="cp-card-subtitle">Custos que variam conforme o valor da venda</p>
        <div className="cp-form-row">
          <div className="cp-form-group">
            <label className="cp-label">Reserva para imprevistos (%)</label>
            <input className="cp-input" type="number" step="0.5" value={reserva} onChange={e => setReserva(parseFloat(e.target.value) || 0)} />
            <span className="cp-hint">Trocas, cupons, perdas</span>
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Imposto sobre venda (%)</label>
            <input className="cp-input" type="number" step="0.5" value={imposto} onChange={e => setImposto(parseFloat(e.target.value) || 0)} />
            <span className="cp-hint">0% autônomo / 5% CNPJ</span>
          </div>
        </div>
        <label className="cp-checkbox-label">
          <input type="checkbox" checked={simularImposto} onChange={e => setSimularImposto(e.target.checked)} />
          Simular imposto mesmo como autônomo (recomendado)
        </label>
      </div>

      {/* Simulador */}
      <div className="cp-card">
        <p className="cp-card-title">🔥 Simulador de Margem</p>
        <p className="cp-card-subtitle">Teste cenários em tempo real</p>
        <div className="cp-form-row">
          <div className="cp-form-group">
            <label className="cp-label">Custo do produto (R$)</label>
            <input className="cp-input" inputMode="decimal" value={custoProdD} onChange={onCustoProdC} onBlur={onCustoProdB} />
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Preço de venda (R$)</label>
            <input className="cp-input" inputMode="decimal" value={precoVendaD} onChange={onPrecoVendaC} onBlur={onPrecoVendaB} />
          </div>
        </div>

        <div className="cp-simulator-results">
          <div className="cp-result-item">
            <span className="cp-result-label">Custo total estimado</span>
            <span className="cp-result-value">R$ {formatBRL(sim.custoTotal)}</span>
          </div>
          <div className="cp-result-item">
            <span className="cp-result-label">Lucro por venda</span>
            <span className={`cp-result-value ${status.color}`}>R$ {formatBRL(sim.lucro)}</span>
          </div>
          <div className="cp-result-item">
            <span className="cp-result-label">Margem</span>
            <span className={`cp-result-value ${status.color}`}>
              {sim.margem.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
            </span>
          </div>
        </div>

        {/* Barra de progresso */}
        <div className="cp-margin-bar-wrap">
          <div className="cp-margin-bar">
            <div className={`cp-margin-fill ${status.color}`} style={{ width: `${pct(sim.margem)}%` }} />
          </div>
          <div className="cp-margin-markers">
            <span>0%</span>
            <span>{margemMin}% (mín)</span>
            <span>{margemIdeal}% (ideal)</span>
            <span>100%</span>
          </div>
        </div>

        {/* Barra de composição */}
        <div className="cp-stack-bar">
          <div className="cp-stack-segment produto"  style={{ width: `${prodPct}%` }} />
          <div className="cp-stack-segment fixos"    style={{ width: `${fixosPct}%` }} />
          <div className="cp-stack-segment percent"  style={{ width: `${percPct}%` }} />
          {sim.margem > 0
            ? <div className="cp-stack-segment lucro"   style={{ width: `${lucroPct}%` }} />
            : <div className="cp-stack-segment negativo" style={{ width: `${pct(-sim.margem)}%` }} />
          }
        </div>
        <div className="cp-stack-legend">
          <span><i style={{ background: '#3b82f6' }} />Produto</span>
          <span><i style={{ background: '#f59e0b' }} />Custos fixos</span>
          <span><i style={{ background: '#8b5cf6' }} />% sobre venda</span>
          <span><i style={{ background: sim.margem > 0 ? '#16a34a' : '#dc2626' }} />{sim.margem > 0 ? 'Lucro' : 'Prejuízo'}</span>
        </div>

        <div style={{ marginTop: '0.75rem' }}>
          <span className={`cp-badge ${status.color}`}>{status.label}</span>
        </div>
      </div>

      {/* Regras */}
      <div className="cp-card">
        <p className="cp-card-title">⚙️ Regras de Margem</p>
        <p className="cp-card-subtitle">Configure alertas e bloqueios automáticos</p>
        <div className="cp-form-row">
          <div className="cp-form-group">
            <label className="cp-label">Margem mínima permitida (%)</label>
            <input className="cp-input" type="number" step="1" value={margemMin} onChange={e => setMargemMin(parseFloat(e.target.value) || 0)} />
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Margem ideal (%)</label>
            <input className="cp-input" type="number" step="1" value={margemIdeal} onChange={e => setMargemIdeal(parseFloat(e.target.value) || 0)} />
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label className="cp-checkbox-label">
            <input type="checkbox" checked={bloquear} onChange={e => setBloquear(e.target.checked)} />
            Bloquear cadastro de produto abaixo da margem mínima
          </label>
          <label className="cp-checkbox-label">
            <input type="checkbox" checked={exigirConf} onChange={e => setExigirConf(e.target.checked)} />
            Exigir confirmação ao salvar produto em alerta
          </label>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   Aba 2 — Cadastrar Produto
   Encapsula ProductFormModal existente +
   preview de margem em tempo real
───────────────────────────────────────── */
function AbaCadastro({ config, onSaved }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Preview rápido (campos simples para cálculo visual)
  const [custoPrev, custoPrevD, onCustoPrevC, onCustoPrevB] = useCurrencyInput(0);
  const [precoPrev, precoPrevD, onPrecoPrevC, onPrecoPrevB] = useCurrencyInput(0);
  const [embEsp, embEspD, onEmbEspC, onEmbEspB] = useCurrencyInput(0);

  const sim = useMemo(
    () => calcularMargem(custoPrev, precoPrev, config, embEsp > 0 ? embEsp : null),
    [custoPrev, precoPrev, config, embEsp]
  );
  const status = getMargemStatus(sim.margem, config);

  const handleSubmit = async (productData, files) => {
    // Validação de margem (usa custo da primeira variação)
    const primeiraVar = productData.variacoes?.[0];
    if (primeiraVar) {
      const custo = primeiraVar.custoUnitario || 0;
      const preco = primeiraVar.precoVenda || 0;
      const { margem } = calcularMargem(custo, preco, config);
      const st = getMargemStatus(margem, config);

      if (config.bloquearAbaixoMinima && st.color === 'red') {
        alert(`Cadastro bloqueado: margem de ${margem.toFixed(1)}% está abaixo do mínimo de ${config.margemMinima}%.`);
        return;
      }
      if (config.exigirConfirmacaoAlerta && st.color === 'yellow') {
        const ok = window.confirm(
          `Atenção: margem de ${margem.toFixed(1)}% está em zona de alerta (abaixo de ${config.margemIdeal}%). Deseja salvar mesmo assim?`
        );
        if (!ok) return;
      }
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      if (productData.id) {
        await updateProduct(productData.id, productData, files);
        setSuccessMsg('Produto atualizado com sucesso!');
      } else {
        await createProduct(productData, files);
        setSuccessMsg('Produto cadastrado com sucesso!');
      }
      setIsModalOpen(false);
      onSaved();
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      // Erros da API trazem `response.data.message`; erros lançados no cliente
      // (ex.: limite de upload excedido — Req 5.4) trazem apenas `message`.
      setErrorMsg(err?.response?.data?.message || err?.message || 'Erro ao salvar produto.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div>
      {successMsg && (
        <div className="cp-card" style={{ background: '#dcfce7', borderColor: '#86efac', color: '#16a34a', marginBottom: '1rem' }}>
          ✅ {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="cp-card" style={{ background: '#fee2e2', borderColor: '#fca5a5', color: '#dc2626', marginBottom: '1rem' }}>
          ❌ {errorMsg}
        </div>
      )}

      {/* Preview de margem rápido */}
      <div className="cp-card">
        <p className="cp-card-title">📊 Preview de Margem</p>
        <p className="cp-card-subtitle">Simule antes de abrir o formulário completo</p>
        <div className="cp-form-row">
          <div className="cp-form-group">
            <label className="cp-label">Custo de compra (R$)</label>
            <input className="cp-input" inputMode="decimal" value={custoPrevD} onChange={onCustoPrevC} onBlur={onCustoPrevB} />
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Preço de venda (R$)</label>
            <input className="cp-input" inputMode="decimal" value={precoPrevD} onChange={onPrecoPrevC} onBlur={onPrecoPrevB} />
          </div>
          <div className="cp-form-group">
            <label className="cp-label">Embalagem específica (R$)</label>
            <input className="cp-input" inputMode="decimal" value={embEspD} onChange={onEmbEspC} onBlur={onEmbEspB} />
            <span className="cp-hint">Sobrescreve o valor global se preenchido</span>
          </div>
        </div>

        {(custoPrev > 0 || precoPrev > 0) && (
          <div className="cp-preview-box">
            <p className="cp-preview-title">Resultado estimado</p>
            <div className="cp-preview-row"><span>Custo total estimado</span><strong>R$ {formatBRL(sim.custoTotal)}</strong></div>
            <div className="cp-preview-row"><span>Lucro por venda</span><strong>R$ {formatBRL(sim.lucro)}</strong></div>
            <div className="cp-preview-row">
              <span>Margem</span>
              <strong>
                <span className={`cp-badge ${status.color}`}>
                  {sim.margem.toFixed(1)}% — {status.badge}
                </span>
              </strong>
            </div>
            <div className="cp-preview-row">
              <span>Frete considerado</span>
              <strong>
                {config.modoFrete === 'cobrado' ? 'Cobrado do cliente' : `R$ ${formatBRL(config.frete || 0)} (${config.modoFrete === 'embutido' ? 'embutido' : 'absorvido'})`}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Botão que abre o modal existente */}
      <div className="cp-card">
        <p className="cp-card-title">➕ Formulário Completo</p>
        <p className="cp-card-subtitle">Preencha todos os dados do produto, variações e imagens</p>
        <button className="cp-btn-primary" onClick={() => setIsModalOpen(true)}>
          Abrir formulário de cadastro
        </button>
      </div>

      {/* Modal existente — sem alteração nenhuma */}
      <ProductFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmit}
        initialData={null}
        isSaving={isSaving}
      />
    </div>
  );
}

/* ─────────────────────────────────────────
   Aba 3 — Produtos
───────────────────────────────────────── */
function AbaProdutos({ config, refreshKey }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getProducts(0, 100)
      .then(r => setProducts(r.content || []))
      .catch(e => console.error('Erro ao carregar produtos:', e))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  // Flatten variações para exibição
  const rows = useMemo(() => {
    const result = [];
    products.forEach(p => {
      const variacoes = p.variacoes || [];
      if (variacoes.length === 0) {
        result.push({ id: p.id, nome: p.nome || p.name, sku: '—', custo: 0, preco: 0, margem: null });
      } else {
        variacoes.forEach(v => {
          const custo = v.custoUnitario || 0;
          const preco = v.precoVenda || v.preco || 0;
          const { margem } = calcularMargem(custo, preco, config);
          result.push({
            id: `${p.id}-${v.id || v.sku}`,
            nome: p.nome || p.name,
            sku: v.sku || '—',
            cor: v.cor,
            custo,
            preco,
            margem,
          });
        });
      }
    });
    return result;
  }, [products, config]);

  if (loading) return <div className="cp-empty">Carregando produtos...</div>;
  if (rows.length === 0) return <div className="cp-empty">Nenhum produto cadastrado ainda.</div>;

  return (
    <div className="cp-card" style={{ padding: 0, overflow: 'hidden' }}>
      <table className="cp-products-table">
        <thead>
          <tr>
            <th>Nome</th>
            <th>SKU</th>
            <th>Cor</th>
            <th>Custo</th>
            <th>Preço</th>
            <th>Margem</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const st = r.margem != null ? getMargemStatus(r.margem, config) : null;
            return (
              <tr key={r.id}>
                <td>{r.nome}</td>
                <td style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>{r.sku}</td>
                <td>{r.cor || '—'}</td>
                <td>R$ {formatBRL(r.custo)}</td>
                <td>R$ {formatBRL(r.preco)}</td>
                <td>
                  {r.margem != null
                    ? <strong style={{ color: st.color === 'green' ? '#16a34a' : st.color === 'yellow' ? '#d97706' : '#dc2626' }}>
                        {r.margem.toFixed(1)}%
                      </strong>
                    : '—'}
                </td>
                <td>
                  {st && <span className={`cp-badge ${st.color}`}>{st.badge}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ─────────────────────────────────────────
   Página principal
───────────────────────────────────────── */
const CadastroProdutoPage = () => {
  const [activeTab, setActiveTab] = useState('config');
  const [config, setConfig] = useState(() => loadConfig());
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSaved = useCallback(() => setRefreshKey(k => k + 1), []);

  const tabs = [
    { id: 'config',    label: '⚙️ Custos & Margens' },
    { id: 'cadastro',  label: '➕ Cadastrar Produto' },
    { id: 'produtos',  label: '📋 Produtos' },
  ];

  return (
    <AppShell
      pageTitle="Cadastro de Produto"
      pageSubtitle="Configure custos globais, cadastre e analise a margem dos seus produtos"
    >
      <div className="cp-tabs">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            className={`cp-tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'config'   && <AbaConfigs config={config} onChange={setConfig} />}
      {activeTab === 'cadastro' && <AbaCadastro config={config} onSaved={handleSaved} />}
      {activeTab === 'produtos' && <AbaProdutos config={config} refreshKey={refreshKey} />}
    </AppShell>
  );
};

export default CadastroProdutoPage;
