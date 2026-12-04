import React, { useState, useEffect, useCallback, useRef } from 'react';
import AppShell from '../components/layout/AppShell';
import axiosClient from '../api/axiosClient';
import './InventoryPage.css';

const REASON_LABELS = {
  reposicao: 'Reposicao fornecedor',
  devolucao: 'Devolucao',
  ajuste:    'Ajuste manual',
  perda:     'Perda / avaria',
  outro:     'Outro',
};

function fmtBRL(n) {
  return Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function stockBadgeClass(estoque) {
  if (estoque <= 3)  return 'low';
  if (estoque <= 10) return 'medium';
  return 'high';
}

function Toast({ message, type, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, [onDone]);
  return <div className={`inv-toast ${type}`}>{message}</div>;
}

function MovementModal({ variation, onClose, onSuccess }) {
  const [type, setType]           = useState('entrada');
  const [qty, setQty]             = useState('');
  const [reason, setReason]       = useState('reposicao');
  const [reasonNote, setReasonNote] = useState('');
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState('');

  const qtyNum       = parseInt(qty, 10);
  const validQty     = Number.isInteger(qtyNum) && qtyNum > 0;
  const estoqueAfter = validQty ? (type === 'entrada' ? variation.estoque + qtyNum : variation.estoque - qtyNum) : null;
  const insufficient = type === 'saida' && validQty && estoqueAfter < 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validQty || insufficient) return;
    setSaving(true); setError('');
    try {
      await axiosClient.post(`/api/admin/inventory/${variation.productId}/variation/${variation.variationId}/movement`,
        { type, qty: qtyNum, reason, reasonNote: reasonNote.trim() || undefined });
      onSuccess(`Movimentacao registrada. Estoque: ${variation.estoque} -> ${estoqueAfter}`);
    } catch (err) {
      if (err.response?.status === 409) {
        setError('Estoque foi alterado por outro usuario. Atualizando...');
        setTimeout(() => { onClose(); onSuccess('__refresh__'); }, 1500);
      } else {
        setError(err.response?.data?.message || 'Erro ao registrar movimentacao.');
      }
    } finally { setSaving(false); }
  };

  return (
    <div className="inv-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="inv-modal">
        <h2>Movimentacao de Estoque</h2>
        <p className="modal-subtitle">{variation.nome} &mdash; {variation.variationLabel}<br/><strong>Estoque atual: {variation.estoque}</strong></p>
        <form onSubmit={handleSubmit}>
          <div className="form-group"><label>Tipo</label>
            <select value={type} onChange={e => setType(e.target.value)}>
              <option value="entrada">Entrada</option>
              <option value="saida">Saida</option>
            </select>
          </div>
          <div className="form-group"><label>Quantidade</label>
            <input type="number" min="1" value={qty} onChange={e => setQty(e.target.value)} placeholder="Ex: 5" autoFocus />
          </div>
          <div className="form-group"><label>Motivo</label>
            <select value={reason} onChange={e => setReason(e.target.value)}>
              {Object.entries(REASON_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="form-group"><label>Observacao (opcional)</label>
            <textarea value={reasonNote} onChange={e => setReasonNote(e.target.value)} placeholder="Detalhes adicionais..." rows={2} />
          </div>
          {validQty && (
            <div className={`stock-preview${insufficient ? ' error' : ''}`}>
              {insufficient ? (<><strong>Estoque insuficiente.</strong> Disponivel: {variation.estoque}, solicitado: {qtyNum}</>) : (<>Estoque ficara: <strong>{estoqueAfter}</strong> {type === 'entrada' ? `(+${qtyNum})` : `(-${qtyNum})`}</>)}
            </div>
          )}
          {error && <p className="modal-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={saving || !validQty || insufficient}>{saving ? 'Salvando...' : 'Confirmar Movimentacao'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function HistoryModal({ variation, onClose }) {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');

  useEffect(() => {
    axiosClient.get(`/api/admin/inventory/${variation.productId}/variation/${variation.variationId}/movements?limit=50`)
      .then(res => setMovements(res.data.movements || []))
      .catch(() => setError('Erro ao carregar historico.'))
      .finally(() => setLoading(false));
  }, [variation.productId, variation.variationId]);

  return (
    <div className="inv-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="inv-modal history-modal">
        <h2>Historico de Movimentacoes</h2>
        <p className="modal-subtitle">{variation.nome} &mdash; {variation.variationLabel}</p>
        {loading ? <div className="history-loading">Carregando...</div>
          : error ? <div className="history-empty">{error}</div>
          : movements.length === 0 ? <div className="history-empty">Nenhuma movimentacao registrada.</div>
          : (
            <div className="history-list">
              {movements.map(m => (
                <div key={m.movementId} className={`history-item ${m.type}`}>
                  <div className="history-item-header">
                    <span className={`history-qty ${m.type}`}>{m.type === 'entrada' ? `+${m.qty}` : `-${m.qty}`}</span>
                    <span className={`history-type-label ${m.type}`}>{m.type === 'entrada' ? 'Entrada' : 'Saida'}</span>
                    <span className="history-date">{new Date(m.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div className="history-reason">{REASON_LABELS[m.reason] || m.reason}</div>
                  {m.reasonNote && <div className="history-note">"{m.reasonNote}"</div>}
                  <div className="history-stock-range">Estoque: {m.estoqueBefore} &rarr; {m.estoqueAfter}</div>
                </div>
              ))}
            </div>
          )}
        <div className="modal-actions"><button className="btn-primary" onClick={onClose}>Fechar</button></div>
      </div>
    </div>
  );
}

function EditVariationModal({ variation, onClose, onSaved }) {
  const [custo, setCusto] = useState(String(variation.custoUnitario));
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const num = Number(custo);
    if (!num || num <= 0 || !isFinite(num)) { setError('Custo deve ser um numero positivo.'); return; }
    setSaving(true); setError('');
    try {
      await axiosClient.put(`/api/admin/inventory/${variation.productId}/variation/${variation.variationId}/cost`, { custoUnitario: num });
      onSaved(variation.variationId, num);
    } catch (err) {
      setError(err.response?.data?.message || 'Erro ao salvar.');
    } finally { setSaving(false); }
  };

  const tamanhoStr = Array.isArray(variation.tamanho) ? variation.tamanho.join(', ') : variation.tamanho || 'Unico';

  return (
    <div className="inv-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="inv-modal">
        <h2>Editar Variacao</h2>
        <p className="modal-subtitle">Atualize os dados editaveis desta variacao.</p>
        <dl className="readonly-info">
          <dt>Produto</dt><dd>{variation.nome}</dd>
          <dt>Cor</dt><dd>{variation.cor || '—'}</dd>
          <dt>Tamanho</dt><dd>{tamanhoStr}</dd>
          <dt>SKU</dt><dd style={{ fontFamily: 'monospace', fontSize: 12 }}>{variation.sku || '—'}</dd>
          <dt>Estoque atual</dt><dd>{variation.estoque} <span style={{ fontSize: 11, color: '#9ca3af' }}>(use Movimentar para alterar)</span></dd>
        </dl>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Custo Unitario (R$)</label>
            <input type="number" min="0.01" step="0.01" value={custo} onChange={e => setCusto(e.target.value)} autoFocus />
          </div>
          {error && <p className="modal-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar Alteracoes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CostCell({ variation, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue]     = useState(String(variation.custoUnitario));
  const [saving, setSaving]   = useState(false);
  const inputRef              = useRef(null);

  useEffect(() => { if (editing && inputRef.current) inputRef.current.focus(); }, [editing]);

  const handleSave = async () => {
    const num = Number(value);
    if (!num || num <= 0 || !isFinite(num)) { setValue(String(variation.custoUnitario)); setEditing(false); return; }
    if (num === variation.custoUnitario) { setEditing(false); return; }
    setSaving(true);
    try {
      await axiosClient.put(`/api/admin/inventory/${variation.productId}/variation/${variation.variationId}/cost`, { custoUnitario: num });
      onSaved(variation.variationId, num);
    } catch { setValue(String(variation.custoUnitario)); }
    finally { setSaving(false); setEditing(false); }
  };

  if (saving) return <span className="cost-saving">Salvando...</span>;
  if (editing) return (
    <input ref={inputRef} className="cost-input" type="number" min="0.01" step="0.01" value={value}
      onChange={e => setValue(e.target.value)} onBlur={handleSave}
      onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') { setValue(String(variation.custoUnitario)); setEditing(false); } }} />
  );
  return (
    <span className="cost-display" title="Clique para editar" onClick={() => { setValue(String(variation.custoUnitario)); setEditing(true); }}>
      R$ {fmtBRL(variation.custoUnitario)}
    </span>
  );
}

export default function InventoryPage() {
  const [products, setProducts]         = useState([]);
  const [summary, setSummary]           = useState(null);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');
  const [search, setSearch]             = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [sortField, setSortField]       = useState('');
  const [sortDir, setSortDir]           = useState('asc');
  const [movementTarget, setMovementTarget] = useState(null);
  const [historyTarget, setHistoryTarget]   = useState(null);
  const [editTarget, setEditTarget]         = useState(null);
  const [toast, setToast]               = useState(null);
  const [localVariations, setLocalVariations] = useState({});

  const showToast = useCallback((message, type = 'success') => setToast({ message, type }), []);

  const fetchInventory = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await axiosClient.get('/api/admin/inventory');
      setProducts(res.data.data || []);
      setSummary(res.data.summary || null);
      setLocalVariations({});
    } catch { setError('Erro ao carregar estoque. Verifique a conexao.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchInventory(); }, [fetchInventory]);

  const allRows = products.flatMap(p =>
    p.variacoes.map(v => ({
      ...v,
      custoUnitario: localVariations[v.variationId]?.custoUnitario ?? v.custoUnitario,
      ativo: localVariations[v.variationId]?.ativo !== undefined ? localVariations[v.variationId].ativo : v.ativo,
      nome: p.nome,
      categoria: p.categoria,
    }))
  );

  const rows = allRows.map(v => ({
    ...v,
    custoTotal:    Number((v.custoUnitario * v.estoque).toFixed(2)),
    vendaTotal:    Number((v.precoVenda * v.estoque).toFixed(2)),
    margemPercent: v.precoVenda > 0 ? Number((((v.precoVenda - v.custoUnitario) / v.precoVenda) * 100).toFixed(1)) : 0,
  }));

  const categories = [...new Set(products.map(p => p.categoria).filter(Boolean))].sort();

  const filtered = rows.filter(v => {
    if (!showInactive && v.ativo === false) return false;
    if (lowStockOnly && v.estoque > 3) return false;
    if (categoryFilter && v.categoria !== categoryFilter) return false;
    if (search) { const q = search.toLowerCase(); if (!v.nome.toLowerCase().includes(q) && !v.sku.toLowerCase().includes(q)) return false; }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (!sortField) return 0;
    const va = a[sortField], vb = b[sortField];
    const cmp = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb));
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const handleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };

  const sortIcon = (field) => {
    if (sortField !== field) return <span className="sort-icon">&#8597;</span>;
    return <span className="sort-icon">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  const handleCostSaved = (variationId, newCost) => {
    setLocalVariations(prev => ({ ...prev, [variationId]: { ...(prev[variationId] || {}), custoUnitario: newCost } }));
    showToast('Custo atualizado com sucesso.');
  };

  const handleMovementSuccess = (msg) => {
    setMovementTarget(null);
    if (msg === '__refresh__') fetchInventory();
    else { showToast(msg); fetchInventory(); }
  };

  const handleToggleStatus = async (variation) => {
    const newAtivo = !variation.ativo;
    if (!newAtivo) {
      const tamanhoStr = Array.isArray(variation.tamanho) ? variation.tamanho.join(', ') : variation.tamanho || 'Unico';
      const ok = window.confirm(`Desativar variacao ${variation.cor} / ${tamanhoStr} de "${variation.nome}"?\nA variacao nao aparecera no site publico.`);
      if (!ok) return;
    }
    try {
      await axiosClient.patch(`/api/admin/inventory/${variation.productId}/variation/${variation.variationId}/status`, { ativo: newAtivo });
      setLocalVariations(prev => ({ ...prev, [variation.variationId]: { ...(prev[variation.variationId] || {}), ativo: newAtivo } }));
      showToast(newAtivo ? 'Variacao ativada.' : 'Variacao desativada.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Erro ao atualizar status.', 'error');
    }
  };

  const displaySummary = summary ? {
    ...summary,
    valorEstoqueCusto: Number(rows.reduce((s, v) => s + v.custoTotal, 0).toFixed(2)),
    valorEstoqueVenda: Number(rows.reduce((s, v) => s + v.vendaTotal, 0).toFixed(2)),
    produtosEstoqueBaixo: rows.filter(v => v.estoque <= 3).length,
  } : null;

  return (
    <AppShell pageTitle="Estoque" pageSubtitle="Visao geral das quantidades e movimentacoes">
      <div className="inventory-page">
        <h1>Estoque</h1>

        {displaySummary && (
          <div className="inventory-kpis">
            <div className="kpi-card"><div className="kpi-label">Total SKUs</div><div className="kpi-value">{displaySummary.totalSkus}</div></div>
            <div className="kpi-card"><div className="kpi-label">Unidades em Estoque</div><div className="kpi-value">{displaySummary.totalUnidades}</div></div>
            <div className="kpi-card"><div className="kpi-label">Valor Estoque (Custo)</div><div className="kpi-value">R$ {fmtBRL(displaySummary.valorEstoqueCusto)}</div></div>
            <div className="kpi-card">
              <div className="kpi-label">Valor Estoque (Venda)</div>
              <div className="kpi-value">R$ {fmtBRL(displaySummary.valorEstoqueVenda)}</div>
              {displaySummary.produtosEstoqueBaixo > 0 && <div className="kpi-badge-warn">{displaySummary.produtosEstoqueBaixo} com estoque baixo</div>}
            </div>
          </div>
        )}

        <div className="inventory-filters">
          <input type="text" placeholder="Buscar por produto ou SKU..." value={search} onChange={e => setSearch(e.target.value)} />
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className={`filter-toggle${lowStockOnly ? ' active' : ''}`}>
            <input type="checkbox" checked={lowStockOnly} onChange={e => setLowStockOnly(e.target.checked)} />
            Estoque baixo (3 ou menos)
          </label>
          <label className={`filter-toggle${showInactive ? ' active' : ''}`}>
            <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
            Mostrar inativos
          </label>
        </div>

        {/* ── Desktop Table ── */}
        <div className="inventory-table-wrap">
          {loading ? <div className="inventory-loading">Carregando estoque...</div>
            : error ? <div className="inventory-empty">{error}</div>
            : sorted.length === 0 ? <div className="inventory-empty">Nenhum item encontrado.</div>
            : (
              <table className="inventory-table">
                <colgroup>
                  <col className="col-name" />
                  <col className="col-sku" />
                  <col className="col-estoque" />
                  <col className="col-custo" />
                  <col className="col-venda" />
                  <col className="col-vtotal" />
                  <col className="col-margem" />
                  <col className="col-acoes" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="col-name">Produto</th>
                    <th>SKU</th>
                    <th className={`center sortable${sortField === 'estoque' ? ' sorted' : ''}`} onClick={() => handleSort('estoque')}>Estoque {sortIcon('estoque')}</th>
                    <th className={`right sortable${sortField === 'custoUnitario' ? ' sorted' : ''}`} onClick={() => handleSort('custoUnitario')}>Custo Unit. {sortIcon('custoUnitario')}</th>
                    <th className={`right sortable${sortField === 'precoVenda' ? ' sorted' : ''}`} onClick={() => handleSort('precoVenda')}>Preço Venda {sortIcon('precoVenda')}</th>
                    <th className={`right sortable${sortField === 'vendaTotal' ? ' sorted' : ''}`} onClick={() => handleSort('vendaTotal')}>Venda Total {sortIcon('vendaTotal')}</th>
                    <th className={`center sortable${sortField === 'margemPercent' ? ' sorted' : ''}`} onClick={() => handleSort('margemPercent')}>Margem {sortIcon('margemPercent')}</th>
                    <th className="col-actions">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map(v => {
                    const tamanhoStr = Array.isArray(v.tamanho) ? v.tamanho.join(', ') : v.tamanho || '';
                    const subtitle   = [v.cor, tamanhoStr].filter(Boolean).join(' · ');
                    return (
                    <tr key={v.variationId} className={v.ativo === false ? 'row-inactive' : ''}>
                      <td className="col-name">
                        <span className="col-name-main" title={v.nome}>
                          {v.nome}
                          {v.ativo === false && <span className="badge-inactive">INATIVO</span>}
                        </span>
                        {subtitle && <span className="col-name-sub">{subtitle}</span>}
                      </td>
                      <td className="col-sku">{v.sku || '—'}</td>
                      <td className="center"><span className={`stock-badge ${stockBadgeClass(v.estoque)}`}>{v.estoque}</span></td>
                      <td className="col-custo right"><CostCell variation={v} onSaved={handleCostSaved} /></td>
                      <td className="col-venda right">R$ {fmtBRL(v.precoVenda)}</td>
                      <td className="col-vtotal right">R$ {fmtBRL(v.vendaTotal)}</td>
                      <td className="center"><span style={{ color: v.margemPercent >= 50 ? '#065f46' : v.margemPercent >= 30 ? '#92400e' : '#991b1b', fontWeight: 600 }}>{v.margemPercent}%</span></td>
                      <td className="col-actions">
                        <div className="actions-row">
                          <button className="btn-action primary btn-icon"   title="Movimentar estoque"           onClick={() => setMovementTarget(v)}>↕</button>
                          <button className="btn-action secondary btn-icon" title="Histórico de movimentações"   onClick={() => setHistoryTarget(v)}>📋</button>
                          <button className="btn-action secondary btn-icon" title="Editar variação"              onClick={() => setEditTarget(v)}>✏️</button>
                          <button className={`btn-action btn-icon ${v.ativo === false ? 'success' : 'danger'}`}
                                  title={v.ativo === false ? 'Ativar variação' : 'Desativar variação'}
                                  onClick={() => handleToggleStatus(v)}>
                            {v.ativo === false ? '🟢' : '🔴'}
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
        </div>

        {/* ── Mobile Cards ── */}
        <div className="inventory-cards">
          {loading ? <div className="inventory-loading">Carregando estoque...</div>
            : error ? <div className="inventory-empty">{error}</div>
            : sorted.length === 0 ? <div className="inventory-empty">Nenhum item encontrado.</div>
            : sorted.map(v => {
              const tamanhoStr = Array.isArray(v.tamanho) ? v.tamanho.join(', ') : v.tamanho || 'Unico';
              return (
                <div key={v.variationId} className={`inv-card${v.ativo === false ? ' card-inactive' : ''}`}>
                  <div>
                    <div className="inv-card-name">
                      {v.nome}
                      {v.ativo === false && <span className="badge-inactive">INATIVO</span>}
                    </div>
                    <div className="inv-card-meta">{[v.cor, tamanhoStr, v.sku].filter(Boolean).join(' · ')}</div>
                  </div>
                  <dl className="inv-card-grid">
                    <div className="inv-card-stat"><dt>Estoque</dt><dd><span className={`stock-badge ${stockBadgeClass(v.estoque)}`}>{v.estoque}</span></dd></div>
                    <div className="inv-card-stat"><dt>Custo Unit.</dt><dd>R$ {fmtBRL(v.custoUnitario)}</dd></div>
                    <div className="inv-card-stat"><dt>Preco Venda</dt><dd>R$ {fmtBRL(v.precoVenda)}</dd></div>
                  </dl>
                  <dl className="inv-card-grid-2">
                    <div className="inv-card-stat"><dt>Custo Total</dt><dd>R$ {fmtBRL(v.custoTotal)}</dd></div>
                    <div className="inv-card-stat"><dt>Venda Total</dt><dd>R$ {fmtBRL(v.vendaTotal)}</dd></div>
                    <div className="inv-card-stat"><dt>Margem</dt><dd style={{ color: v.margemPercent >= 50 ? '#065f46' : v.margemPercent >= 30 ? '#92400e' : '#991b1b' }}>{v.margemPercent}%</dd></div>
                  </dl>
                  <div className="inv-card-actions">
                    <button className="btn-action primary" onClick={() => setMovementTarget(v)}>Movimentar</button>
                    <button className="btn-action secondary" onClick={() => setHistoryTarget(v)}>Historico</button>
                    <button className="btn-action secondary" onClick={() => setEditTarget(v)}>Editar</button>
                    <button className={`btn-action ${v.ativo === false ? 'success' : 'danger'}`} onClick={() => handleToggleStatus(v)}>
                      {v.ativo === false ? 'Ativar' : 'Desativar'}
                    </button>
                  </div>
                </div>
              );
            })}
        </div>

        {movementTarget && <MovementModal variation={movementTarget} onClose={() => setMovementTarget(null)} onSuccess={handleMovementSuccess} />}
        {historyTarget  && <HistoryModal  variation={historyTarget}  onClose={() => setHistoryTarget(null)} />}
        {editTarget     && <EditVariationModal variation={editTarget} onClose={() => setEditTarget(null)} onSaved={(id, cost) => { handleCostSaved(id, cost); setEditTarget(null); }} />}
        {toast && <Toast message={toast.message} type={toast.type} onDone={() => setToast(null)} />}
      </div>
    </AppShell>
  );
}