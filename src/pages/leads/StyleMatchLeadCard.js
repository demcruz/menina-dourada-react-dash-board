import React from 'react';
import config from '../../config/styleMatchQuizzes.v1.json';

/**
 * Consultorias "Descubra o que combina com você" pedidas pelo lead e
 * histórico de consentimento promocional (dados do GET /api/admin/leads/{email}).
 * Rótulos vêm de styleMatchQuizzes.v1.json (cópia do site via sync-style-match-config).
 */
const findQuiz = (id, version) =>
  config.quizzes.find((q) => q.id === id && q.version === version) || config.quizzes.find((q) => q.id === id);

const EMAIL_STATUS = {
  queued: 'Na fila',
  sent: '✅ Enviado',
  failed: '⚠️ Falhou (será reenviado ou está na fila de falhas)',
  not_queued: '⚠️ Não enfileirado',
};

const card = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 24 };
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');

export function isPromoEligible(lead) {
  return Boolean(lead?.consentGiven) && lead?.marketingOptIn !== false && !['unsubscribed', 'deleted', 'bounced'].includes(lead?.status);
}

export default function StyleMatchLeadCard({ lead, styleMatch }) {
  const quizzes = styleMatch?.quizzes || [];
  const consents = styleMatch?.consents || [];
  if (!quizzes.length && !consents.length && lead?.source !== 'style_match') return null;

  return (
    <>
      <div style={card}>
        <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>Ofertas por e-mail</h3>
        <p><strong>Apto a receber ofertas:</strong> {isPromoEligible(lead) ? '✅ Sim' : '❌ Não'}</p>
        <p style={{ fontSize: 13, color: '#6b7280' }}>
          Só envie campanhas para leads aptos. Consultorias pedidas sem a caixa de ofertas marcada
          não autorizam promoções.
        </p>
        {consents.length > 0 && (
          <>
            <p style={{ margin: '12px 0 6px' }}><strong>Histórico de consentimento:</strong></p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {consents.map((c) => (
                <li key={c.SK}>{fmt(c.createdAt)} — versão {c.version} ({c.consentSource})</li>
              ))}
            </ul>
          </>
        )}
        {lead?.ttl && !lead?.consentGiven && (
          <p style={{ fontSize: 13, color: '#6b7280', marginTop: 12 }}>
            Exclusão automática prevista para {new Date(lead.ttl * 1000).toLocaleDateString('pt-BR')} (retenção de 12 meses).
          </p>
        )}
      </div>

      {quizzes.map((q) => {
        const quiz = findQuiz(q.quizId, q.quizVersion);
        const profile = quiz?.profiles.find((p) => p.id === q.profileId);
        return (
          <div style={card} key={q.SK}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, color: '#374151' }}>
              Consultoria: {quiz?.title || q.quizId}
            </h3>
            <p><strong>Pedida em:</strong> {fmt(q.createdAt)}</p>
            <p><strong>Perfil:</strong> {profile ? `${profile.emoji || ''} ${profile.title}` : q.profileId}</p>
            <p><strong>Versão do quiz:</strong> {q.quizVersion}</p>
            <p><strong>E-mail da consultoria:</strong> {EMAIL_STATUS[q.emailStatus] || q.emailStatus || '—'}</p>
            <p style={{ margin: '12px 0 6px' }}><strong>Respostas:</strong></p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {(quiz?.questions || []).map((question) => {
                const option = question.options.find((o) => o.id === q.answers?.[question.id]);
                return <li key={question.id}>{question.title} <strong>{option?.label || q.answers?.[question.id] || '—'}</strong></li>;
              })}
            </ul>
            <p style={{ marginTop: 12 }}>
              <strong>Produtos recomendados:</strong> {q.recommendedProductIds?.length || 0}
              {' · '}<strong>Complementares:</strong> {q.crossSellProductIds?.length || 0}
            </p>
            <p><strong>Origem:</strong> {[q.utmSource, q.utmMedium, q.utmCampaign].filter(Boolean).join(' / ') || 'direto'}</p>
          </div>
        );
      })}
    </>
  );
}
