import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosClient from '../../api/axiosClient';
import AppShell from '../../components/layout/AppShell';
import './CouponsPage.css';

const DISCOUNT_TYPE_LABELS = { percent: 'Percentual', fixed_value: 'Valor Fixo', free_shipping: 'Frete Grátis' };
const CAMPAIGN_LABELS = { welcome_popup: 'Pop-up Boas-vindas', abandoned_cart: 'Carrinho Abandonado', seasonal: 'Sazonal', manual: 'Manual', referral: 'Indicação' };

function CouponFormModal({ initial, onClose, onSaved }) {
  const [form, setForm] = useState({
    code: '', couponType: 'shared', discountType: 'percent', discountValue: 10,
    minOrderValue: 0, validFrom: new Date().toISOString().slice(0, 10),
    validUntil: '', usageLimitTotal: -1, usageLimitPerCustomer: 1,
    campaign: 'manual', combinableWithOthers: false, combinableWithFreeShipping: true,
    excludesPromotionalItems: false, ...initial,
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const preview = () => {
    const parts = [];
    if (form.discountType === 'percent') parts.push(`${form.discountValue}% de desconto`);
    else if (form.discountType === 'fixed_value') parts.push(`R$${form.discountValue} de desconto`);
    else parts.push('Frete grátis');
    if (form.minOrderValue > 0) parts.push(`pedido mínimo R$${form.minOrderValue}`);
    if (form.validUntil) parts.push(`válido até ${new Date(form.validUntil + 'T00:00:00').toLocaleDateString('pt-BR')}`);
    return parts.join(', ') + '.';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.validUntil) { setErr('Data de validade obrigatória.'); return; }
    setSaving(true); setErr('');
    try {
      const payload = { ...form, discountValue: Number(form.discountValue), minOrderValue: Number(form.minOrderValue), usageLimitTotal: Number(form.usageLimitTotal), usageLimitPerCustomer: Number(form.usageLimitPerCustomer) };
      if (initial?.code) {
        await axiosClient.patch(`/api/admin/coupons/${initial.code}`, payload);
      } else {
        await axiosClient.post('/api/admin/coupons', payload);
      }
      onSaved();
    } catch (e) {
      setErr(e.response?.data?.message || 'Erro ao salvar cupom.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="coupon-form-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="coupon-form-modal">
        <h2>{initial?.code ? 'Editar Cupom' : 'Novo Cupom'}</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Código</label>
              <input value={form.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="Ex: VERAO25" disabled={!!initial?.code} />
            </div>
            <div className="form-group">
              <label>Campanha</label>
              <select value={form.campaign} onChange={e => set('campaign', e.target.value)}>
                {Object.entries(CAMPAIGN_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Tipo de Desconto</label>
              <select value={form.discountType} onChange={e => set('discountType', e.target.value)}>
                {Object.entries(DISCOUNT_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Valor {form.discountType === 'percent' ? '(%)' : '(R$)'}</label>
              <input type="number" min="0" value={form.discountValue} onChange={e => set('discountValue', e.target.value)} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Pedido Mínimo (R$)</label>
              <input type="number" min="0" value={form.minOrderValue} onChange={e => set('minOrderValue', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Limite Total de Usos (-1 = ilimitado)</label>
              <input type="number" value={form.usageLimitTotal} onChange={e => set('usageLimitTotal', e.target.value)} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Válido de</label>
              <input type="date" value={form.validFrom} onChange={e => set('validFrom', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Válido até *</label>
              <input type="date" value={form.validUntil} onChange={e => set('validUntil', e.target.value)} required />
            </div>
          </div>
          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={form.combinableWithOthers} onChange={e => set('combinableWithOthers', e.target.checked)} />
              Combinável com outros descontos
            </label>
          </div>
          <div className="coupon-preview">
            <strong>Preview:</strong> Este cupom dará {preview()}
          </div>
          {err && <p style={{ color: '#dc2626', fontSize: 13, margin: '0 0 12px' }}>{err}</p>}
          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar Cupom'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CouponsPage() {
  const navigate = useNavigate();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('active');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [cursor, setCursor] = useState(null);
  const [cursors, setCursors] = useState([null]);
  const [page, setPage] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [editCoupon, setEditCoupon] = useState(null);

  const fetchCoupons = useCallback(async (cur, status, campaign) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: 20 });
      if (status) params.set('status', status);
      if (campaign) params.set('campaign', campaign);
      if (cur) params.set('cursor', cur);
      const res = await axiosClient.get(`/api/admin/coupons?${params}`);
      setCoupons(res.data.items || []);
      setCursor(res.data.cursor || null);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    fetchCoupons(null, statusFilter, campaignFilter);
    setCursors([null]); setPage(0);
  }, [statusFilter, campaignFilter, fetchCoupons]);

  const handleNext = () => { if (!cursor) return; const nc = [...cursors, cursor]; setCursors(nc); setPage(page + 1); fetchCoupons(cursor, statusFilter, campaignFilter); };
  const handlePrev = () => { if (page === 0) return; const nc = cursors.slice(0, -1); setCursors(nc); setPage(page - 1); fetchCoupons(nc[nc.length - 1], statusFilter, campaignFilter); };

  const handleToggleStatus = async (coupon) => {
    const newStatus = coupon.status === 'active' ? 'paused' : 'active';
    try {
      await axiosClient.patch(`/api/admin/coupons/${coupon.code}`, { status: newStatus });
      fetchCoupons(cursors[page], statusFilter, campaignFilter);
    } catch { alert('Erro ao atualizar status.'); }
  };

  const active = coupons.filter(c => c.status === 'active').length;
  const totalUsages = coupons.reduce((acc, c) => acc + (c.currentUsageCount || 0), 0);

  return (
    <AppShell pageTitle="Cupons de Desconto" pageSubtitle="Gerencie os cupons de desconto">
    <div className="coupons-page">
      <div className="coupons-header">
        <h1>Cupons de Desconto</h1>
        <button className="btn-primary" onClick={() => { setEditCoupon(null); setShowForm(true); }}>+ Novo Cupom</button>
      </div>

      <div className="coupons-kpis">
        <div className="kpi-card"><div className="kpi-label">Ativos</div><div className="kpi-value">{active}</div></div>
        <div className="kpi-card"><div className="kpi-label">Usos (página)</div><div className="kpi-value">{totalUsages}</div></div>
        <div className="kpi-card"><div className="kpi-label">Total (página)</div><div className="kpi-value">{coupons.length}</div></div>
      </div>

      <div className="coupons-filters">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">Todos os status</option>
          <option value="active">Ativo</option>
          <option value="paused">Pausado</option>
          <option value="expired">Expirado</option>
          <option value="exhausted">Esgotado</option>
        </select>
        <select value={campaignFilter} onChange={e => setCampaignFilter(e.target.value)}>
          <option value="">Todas as campanhas</option>
          {Object.entries(CAMPAIGN_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <div className="coupons-table-wrap">
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>Carregando...</div>
        ) : coupons.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af' }}>Nenhum cupom encontrado.</div>
        ) : (
          <table className="coupons-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Desconto</th>
                <th>Validade</th>
                <th>Usos</th>
                <th>Campanha</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map(c => {
                const usagePercent = c.usageLimitTotal > 0 ? Math.min(100, (c.currentUsageCount / c.usageLimitTotal) * 100) : 0;
                return (
                  <tr key={c.PK}>
                    <td><span className="coupon-code">{c.code}</span></td>
                    <td>{c.discountType === 'percent' ? `${c.discountValue}%` : c.discountType === 'fixed_value' ? `R$${c.discountValue}` : 'Frete Grátis'}</td>
                    <td>{c.validUntil ? new Date(c.validUntil).toLocaleDateString('pt-BR') : '—'}</td>
                    <td>
                      <div className="usage-bar">
                        <span style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{c.currentUsageCount}/{c.usageLimitTotal < 0 ? '∞' : c.usageLimitTotal}</span>
                        {c.usageLimitTotal > 0 && (
                          <div className="usage-bar-track"><div className="usage-bar-fill" style={{ width: `${usagePercent}%` }} /></div>
                        )}
                      </div>
                    </td>
                    <td>{CAMPAIGN_LABELS[c.campaign] || c.campaign}</td>
                    <td><span className={`status-badge ${c.status}`}>{c.status}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn-view" onClick={() => navigate(`/cupons/${c.code}`)}>Ver</button>
                      <button className="btn-secondary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => { setEditCoupon(c); setShowForm(true); }}>Editar</button>
                      <button className="btn-secondary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => handleToggleStatus(c)}>
                        {c.status === 'active' ? 'Pausar' : 'Ativar'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="coupons-pagination">
          <button onClick={handlePrev} disabled={page === 0}>← Anterior</button>
          <span style={{ padding: '6px 12px', fontSize: 13, color: '#6b7280' }}>Pág. {page + 1}</span>
          <button onClick={handleNext} disabled={!cursor}>Próxima →</button>
        </div>
      </div>

      {showForm && (
        <CouponFormModal
          initial={editCoupon}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); fetchCoupons(cursors[page], statusFilter, campaignFilter); }}
        />
      )}
    </div>
    </AppShell>
  );
}
