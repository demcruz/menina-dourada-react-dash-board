import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axiosClient from '../../api/axiosClient';
import AppShell from '../../components/layout/AppShell';
import StyleMatchLeadCard from './StyleMatchLeadCard';
import './LeadsPage.css';

export default function LeadDetailPage() {
  const { email } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    axiosClient.get(`/api/admin/leads/${encodeURIComponent(email)}`)
      .then(res => setData(res.data))
      .catch(() => setError('Lead não encontrado.'))
      .finally(() => setLoading(false));
  }, [email]);

  const handleDelete = async () => {
    if (!window.confirm('Excluir dados deste lead (LGPD)? Esta ação não pode ser desfeita.')) return;
    setDeleting(true);
    try {
      await axiosClient.delete(`/api/admin/leads/${encodeURIComponent(email)}`);
      navigate('/leads');
    } catch {
      alert('Erro ao excluir lead.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <AppShell pageTitle="Lead"><div className="leads-page"><div className="leads-loading">Carregando...</div></div></AppShell>;
  if (error || !data) return <AppShell pageTitle="Lead"><div className="leads-page"><div className="leads-empty">{error || 'Lead não encontrado.'}</div></div></AppShell>;

  const { lead, coupon, styleMatch } = data;

  return (
    <AppShell pageTitle="Detalhe do Lead" pageSubtitle={lead?.email}>
    <div className="leads-page">
      <button onClick={() => navigate('/leads')} style={{ marginBottom: 16, background: 'none', border: 'none', color: '#c9a96e', cursor: 'pointer', fontSize: 14 }}>
        ← Voltar para Leads
      </button>
      <h1>Detalhe do Lead</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
        {/* Dados pessoais */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>Dados Pessoais</h3>
          <p><strong>E-mail:</strong> {lead.email}</p>
          <p><strong>Nome:</strong> {lead.name || '—'}</p>
          <p><strong>Telefone:</strong> {lead.phone || '—'}</p>
          <p><strong>Status:</strong> <span className={`status-badge ${lead.status}`}>{lead.status}</span></p>
          <p><strong>Capturado em:</strong> {lead.createdAt ? new Date(lead.createdAt).toLocaleString('pt-BR') : '—'}</p>
        </div>

        {/* Atribuição */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>Atribuição</h3>
          <p><strong>Fonte:</strong> {lead.source}</p>
          <p><strong>UTM Source:</strong> {lead.utmSource || '—'}</p>
          <p><strong>UTM Medium:</strong> {lead.utmMedium || '—'}</p>
          <p><strong>UTM Campaign:</strong> {lead.utmCampaign || '—'}</p>
          <p><strong>Referrer:</strong> {lead.referrer || '—'}</p>
          <p><strong>Landing Page:</strong> {lead.landingPage || '—'}</p>
        </div>

        {/* Consentimento LGPD */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>Consentimento LGPD</h3>
          <p><strong>Consentiu:</strong> {lead.consentGiven ? '✅ Sim' : '❌ Não'}</p>
          <p><strong>Versão:</strong> {lead.consentVersion || '—'}</p>
          <p><strong>Data:</strong> {lead.consentTimestamp ? new Date(lead.consentTimestamp).toLocaleString('pt-BR') : '—'}</p>
        </div>

        {/* Cupom */}
        {coupon && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 24 }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>Cupom Vinculado</h3>
            <p><strong>Código:</strong> <code style={{ background: '#f3f4f6', padding: '2px 6px', borderRadius: 4 }}>{coupon.code}</code></p>
            <p><strong>Desconto:</strong> {coupon.discountValue}{coupon.discountType === 'percent' ? '%' : ' R$'}</p>
            <p><strong>Válido até:</strong> {coupon.validUntil ? new Date(coupon.validUntil).toLocaleDateString('pt-BR') : '—'}</p>
            <p><strong>Status:</strong> <span className={`status-badge ${coupon.status}`}>{coupon.status}</span></p>
            <p><strong>Usos:</strong> {coupon.currentUsageCount}/{coupon.usageLimitTotal}</p>
          </div>
        )}

        {/* Conversão */}
        {lead.convertedOrderId && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 24 }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>Conversão</h3>
            <p><strong>Pedido:</strong> {lead.convertedOrderId}</p>
            <p><strong>Receita:</strong> R${Number(lead.revenueAttributed || 0).toFixed(2).replace('.', ',')}</p>
            <p><strong>Convertido em:</strong> {lead.convertedAt ? new Date(lead.convertedAt).toLocaleString('pt-BR') : '—'}</p>
          </div>
        )}

        {/* Style Match: consultorias pedidas e consentimento para ofertas */}
        <StyleMatchLeadCard lead={lead} styleMatch={styleMatch} />
      </div>

      {/* Ações LGPD */}
      <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
        <button
          onClick={handleDelete}
          disabled={deleting}
          style={{ padding: '8px 20px', background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
        >
          {deleting ? 'Excluindo...' : '🗑 Excluir Dados (LGPD)'}
        </button>
      </div>
    </div>
    </AppShell>
  );
}
