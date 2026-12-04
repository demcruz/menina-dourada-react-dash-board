import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosClient from '../../api/axiosClient';
import AppShell from '../../components/layout/AppShell';
import './LeadsPage.css';

const STATUS_LABELS = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  converted: 'Convertido',
  unsubscribed: 'Descadastrado',
  bounced: 'Bounce',
};

const SOURCE_LABELS = {
  welcome_popup: 'Pop-up Boas-vindas',
  exit_intent: 'Exit Intent',
  footer_form: 'Rodapé',
  manual: 'Manual',
  style_match: 'Consultoria de estilo',
};

export default function LeadsPage() {
  const navigate = useNavigate();
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [cursor, setCursor] = useState(null);
  const [cursors, setCursors] = useState([null]);
  const [page, setPage] = useState(0);

  const fetchLeads = useCallback(async (cur, status, source) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: 20 });
      if (status) params.set('status', status);
      if (source) params.set('source', source);
      if (cur) params.set('cursor', cur);
      const res = await axiosClient.get(`/api/admin/leads?${params}`);
      setLeads(res.data.items || []);
      setCursor(res.data.cursor || null);
    } catch (e) {
      setError('Erro ao carregar leads.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeads(null, statusFilter, sourceFilter);
    setCursors([null]);
    setPage(0);
  }, [statusFilter, sourceFilter, fetchLeads]);

  const handleNext = () => {
    if (!cursor) return;
    const newCursors = [...cursors, cursor];
    setCursors(newCursors);
    setPage(page + 1);
    fetchLeads(cursor, statusFilter, sourceFilter);
  };

  const handlePrev = () => {
    if (page === 0) return;
    const newCursors = cursors.slice(0, -1);
    setCursors(newCursors);
    const prevCursor = newCursors[newCursors.length - 1];
    setPage(page - 1);
    fetchLeads(prevCursor, statusFilter, sourceFilter);
  };

  // KPI counts from current page (approximate)
  const total = leads.length;
  const converted = leads.filter(l => l.status === 'converted').length;
  const revenue = leads.reduce((acc, l) => acc + (Number(l.revenueAttributed) || 0), 0);

  return (
    <AppShell pageTitle="Leads Capturados" pageSubtitle="Gerencie os leads capturados">
    <div className="leads-page">
      <h1>Leads Capturados</h1>

      <div className="leads-kpis">
        <div className="kpi-card">
          <div className="kpi-label">Leads (página)</div>
          <div className="kpi-value">{total}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Convertidos</div>
          <div className="kpi-value">{converted}</div>
          <div className="kpi-sub">{total > 0 ? `${((converted / total) * 100).toFixed(1)}% taxa` : '—'}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Receita Atribuída</div>
          <div className="kpi-value">R${revenue.toFixed(2).replace('.', ',')}</div>
        </div>
      </div>

      <div className="leads-filters">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">Todos os status</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
          <option value="">Todas as fontes</option>
          {Object.entries(SOURCE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </div>

      <div className="leads-table-wrap">
        {loading ? (
          <div className="leads-loading">Carregando...</div>
        ) : error ? (
          <div className="leads-empty">{error}</div>
        ) : leads.length === 0 ? (
          <div className="leads-empty">Nenhum lead encontrado.</div>
        ) : (
          <table className="leads-table">
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Fonte</th>
                <th>Status</th>
                <th>Cupom</th>
                <th>Capturado em</th>
                <th>Receita</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {leads.map(lead => (
                <tr key={lead.PK}>
                  <td>{lead.email}</td>
                  <td>{SOURCE_LABELS[lead.source] || lead.source}</td>
                  <td>
                    <span className={`status-badge ${lead.status}`}>
                      {STATUS_LABELS[lead.status] || lead.status}
                    </span>
                  </td>
                  <td>{lead.couponCode || '—'}</td>
                  <td>{lead.createdAt ? new Date(lead.createdAt).toLocaleDateString('pt-BR') : '—'}</td>
                  <td>{lead.revenueAttributed ? `R$${Number(lead.revenueAttributed).toFixed(2).replace('.', ',')}` : '—'}</td>
                  <td>
                    <button
                      className="btn-view"
                      onClick={() => navigate(`/leads/${encodeURIComponent(lead.email)}`)}
                    >
                      Ver
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="leads-pagination">
          <button onClick={handlePrev} disabled={page === 0}>← Anterior</button>
          <span style={{ padding: '6px 12px', fontSize: 13, color: '#6b7280' }}>Pág. {page + 1}</span>
          <button onClick={handleNext} disabled={!cursor}>Próxima →</button>
        </div>
      </div>
    </div>
    </AppShell>
  );
}
