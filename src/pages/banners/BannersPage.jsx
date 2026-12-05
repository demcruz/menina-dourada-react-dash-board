import React, { useState, useEffect, useCallback } from 'react';
import AppShell from '../../components/layout/AppShell';
import {
  listBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  uploadBannerImage,
} from '../../api/bannerService';
import './BannersPage.css';
import { CTA_DESTINATIONS, initialCtaUrl } from './ctaDestinations';

const MAX_BANNERS = 3;

/* ── Fallback image placeholders ────────────────────────── */

/* ── Reusable Toast ─────────────────────────────────────── */
function Toast({ message, type, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [onDone]);
  return <div className={`banners-toast ${type}`}>{message}</div>;
}

/* ── Confirm dialog ─────────────────────────────────────── */
function ConfirmModal({ message, onConfirm, onCancel, loading }) {
  return (
    <div className="bm-confirm-overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="bm-confirm-box">
        <h3>Confirmar exclusão</h3>
        <p>{message}</p>
        <div className="bm-confirm-actions">
          <button className="bm-btn-cancel" onClick={onCancel} disabled={loading}>Cancelar</button>
          <button className="bm-btn-save" style={{ background: '#dc2626' }} onClick={onConfirm} disabled={loading}>
            {loading ? <><span className="bm-upload-spinner" />Removendo…</> : 'Remover'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Image upload zone ───────────────────────────────────── */
function ImageUploadZone({ label, hint, sizeLabel, previewUrl, onFile, previewClass = '', targetRatio = null }) {
  const [dragging, setDragging] = useState(false);
  const [dims, setDims] = useState(null);

  // Zera as dimensões quando a imagem é removida
  useEffect(() => { if (!previewUrl) setDims(null); }, [previewUrl]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  // Avalia se a proporção da imagem enviada bate com a recomendada
  let ratioInfo = null;
  if (dims && targetRatio) {
    const r = dims.w / dims.h;
    const ok = Math.abs(r - targetRatio) / targetRatio < 0.04; // tolerância 4%
    ratioInfo = ok
      ? { ok: true,  text: '✓ proporção ideal — sem corte' }
      : { ok: false, text: `⚠ proporção ${r.toFixed(2)}:1 — pode cortar nas bordas` };
  }

  return (
    <div className="bm-field">
      <label>{label}</label>
      <div
        className={`bm-upload-zone ${dragging ? 'drag-over' : ''}`}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          type="file"
          accept="image/webp,image/jpeg,image/png"
          onChange={e => { if (e.target.files?.[0]) onFile(e.target.files[0]); }}
        />
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="preview"
            className={`bm-upload-preview ${previewClass}`}
            onLoad={e => setDims({ w: e.target.naturalWidth, h: e.target.naturalHeight })}
          />
        ) : null}
        <p className="bm-upload-text">{previewUrl ? 'Clique ou arraste para trocar' : 'Clique ou arraste a imagem aqui'}</p>
        <p className="bm-upload-hint">{hint}</p>
        <span className="bm-upload-size-badge">📐 Recomendado: {sizeLabel}</span>
      </div>

      {/* Dimensões reais do arquivo enviado */}
      {dims && (
        <span
          style={{
            display: 'block',
            marginTop: '.4rem',
            fontSize: '.78rem',
            fontWeight: 600,
            color: ratioInfo ? (ratioInfo.ok ? '#16a34a' : '#d97706') : 'var(--text-secondary)',
          }}
        >
          🖼 Imagem enviada: {dims.w}×{dims.h}px
          {ratioInfo && <span style={{ fontWeight: 500 }}> · {ratioInfo.text}</span>}
        </span>
      )}
    </div>
  );
}

/* ── Live Preview ────────────────────────────────────────── */
function BannerPreview({ form, desktopPreviewUrl, mobilePreviewUrl }) {
  const [tab, setTab] = useState('desktop');

  return (
    <div className="banner-modal__preview">
      <p className="bmp-title">Preview em tempo real</p>
      <div className="bmp-tabs">
        <button className={`bmp-tab ${tab === 'desktop' ? 'active' : ''}`} onClick={() => setTab('desktop')}>
          🖥 Desktop
        </button>
        <button className={`bmp-tab ${tab === 'mobile' ? 'active' : ''}`} onClick={() => setTab('mobile')}>
          📱 Mobile
        </button>
      </div>

      {tab === 'desktop' ? (
        <div className="bmp-desktop">
          {desktopPreviewUrl
            ? <img src={desktopPreviewUrl} alt="preview desktop" />
            : <span className="bmp-no-image">Sem imagem desktop</span>
          }
          {!form.imageOnly && (
            <>
              <div className="bmp-overlay" />
              <div className="bmp-content">
                <h2>{form.titulo || 'Título do banner'}</h2>
                <p>{form.subtitulo || 'Subtítulo do banner'}</p>
                <span className="bmp-cta-btn">{form.ctaText || 'Ver Coleção'}</span>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="bmp-mobile">
          {mobilePreviewUrl
            ? <img src={mobilePreviewUrl} alt="preview mobile" />
            : <span className="bmp-no-image">Sem imagem mobile</span>
          }
          {!form.imageOnly && (
            <>
              <div className="bmp-overlay" />
              <div className="bmp-content">
                <h2>{form.titulo || 'Título do banner'}</h2>
                <p>{form.subtitulo || 'Subtítulo'}</p>
                <span className="bmp-cta-btn">{form.ctaText || 'Ver'}</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Spec info */}
      <div style={{ fontSize: '.75rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
        <p style={{ margin: '0 0 .25rem', fontWeight: 600 }}>Tamanhos recomendados (sem corte):</p>
        <p style={{ margin: 0 }}>🖥 Desktop: 1920×600px (proporção 3.2:1)</p>
        <p style={{ margin: 0 }}>📱 Mobile: 1080×1350px (proporção 4:5)</p>
        <p style={{ margin: '.5rem 0 0', color: '#9ca3af' }}>Aceito: JPG, PNG, WebP · Máx: 5MB por imagem</p>
      </div>
    </div>
  );
}

/* ── Banner Form Modal ───────────────────────────────────── */
function BannerFormModal({ initial, usedOrdens, onClose, onSaved }) {
  const isEdit = Boolean(initial?.id);

  const [form, setForm] = useState({
    titulo:    initial?.titulo    || '',
    subtitulo: initial?.subtitulo || '',
    ctaText:   initial?.ctaText   || '',
    ...initialCtaUrl(initial?.ctaUrl),
    trustSignal: initial?.trustSignal || '',
    imageOnly: initial?.imageOnly === true || initial?.imageOnly === 'true' || false,
    ordem:     initial?.ordem     || 1,
    ativo:     initial?.ativo !== undefined ? Boolean(initial.ativo === 'true' || initial.ativo === true) : true,
  });

  const [desktopFile, setDesktopFile]           = useState(null);
  const [mobileFile, setMobileFile]             = useState(null);
  const [desktopPreviewUrl, setDesktopPreviewUrl] = useState(initial?.desktopImageUrl || null);
  const [mobilePreviewUrl, setMobilePreviewUrl]   = useState(initial?.mobileImageUrl  || null);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // Gera object URL local para preview imediato
  const handleDesktopFile = (file) => {
    setDesktopFile(file);
    setDesktopPreviewUrl(URL.createObjectURL(file));
  };
  const handleMobileFile = (file) => {
    setMobileFile(file);
    setMobilePreviewUrl(URL.createObjectURL(file));
  };

  // Limpa object URLs ao desmontar para evitar memory leak
  useEffect(() => {
    return () => {
      if (desktopFile) URL.revokeObjectURL(desktopPreviewUrl);
      if (mobileFile)  URL.revokeObjectURL(mobilePreviewUrl);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ctaUrlFinal = form.ctaUrl === '__custom__' ? form.ctaUrlCustom : form.ctaUrl;

  const validate = () => {
    if (!form.imageOnly) {
      if (!form.titulo.trim())    return 'Título é obrigatório.';
      if (form.titulo.length > 80)  return 'Título: máximo 80 caracteres.';
      if (!form.subtitulo.trim()) return 'Subtítulo é obrigatório.';
      if (form.subtitulo.length > 160) return 'Subtítulo: máximo 160 caracteres.';
      if (!form.ctaText.trim())   return 'Texto do botão CTA é obrigatório.';
      if (form.ctaText.length > 40) return 'Texto CTA: máximo 40 caracteres.';
    }
    if (!ctaUrlFinal.trim())    return 'URL do botão CTA é obrigatória.';
    if (!ctaUrlFinal.startsWith('/') && !ctaUrlFinal.startsWith('https://'))
      return 'URL do CTA deve começar com / ou https://.';
    const ordem = Number(form.ordem);
    if (![1, 2, 3].includes(ordem)) return 'Ordem deve ser 1, 2 ou 3.';
    // Verifica ordem duplicada — exclui a ordem do próprio banner em edição
    const ordensConcorrentes = usedOrdens.filter(o => !isEdit || o !== initial.ordem);
    if (ordensConcorrentes.includes(ordem))
      return `Já existe um banner com ordem ${ordem}. Escolha outra ordem.`;
    if (!isEdit && !desktopFile) return 'Imagem desktop é obrigatória para novo banner.';
    if (!isEdit && !mobileFile)  return 'Imagem mobile é obrigatória para novo banner.';
    // Validação de tamanho (5MB)
    const MAX = 5 * 1024 * 1024;
    if (desktopFile && desktopFile.size > MAX) return 'Imagem desktop excede 5MB.';
    if (mobileFile  && mobileFile.size  > MAX) return 'Imagem mobile excede 5MB.';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    setError('');

    try {
      // 1. Upload de imagens se houver arquivos novos
      let desktopImageUrl = initial?.desktopImageUrl || '';
      let mobileImageUrl  = initial?.mobileImageUrl  || '';

      if (desktopFile) {
        const res = await uploadBannerImage(desktopFile);
        desktopImageUrl = res.url || res.imageUrl || res;
      }
      if (mobileFile) {
        const res = await uploadBannerImage(mobileFile);
        mobileImageUrl = res.url || res.imageUrl || res;
      }

      // 2. Payload para a API
      const payload = {
        titulo:          form.titulo.trim(),
        subtitulo:       form.subtitulo.trim(),
        ctaText:         form.ctaText.trim(),
        ctaUrl:          ctaUrlFinal.trim(),
        trustSignal:     form.trustSignal.trim(),
        imageOnly:       form.imageOnly,
        ordem:           Number(form.ordem),
        ativo:           form.ativo,
        desktopImageUrl,
        mobileImageUrl,
      };

      if (isEdit) {
        await updateBanner(initial.id, payload);
      } else {
        await createBanner(payload);
      }

      onSaved(isEdit ? 'Banner atualizado com sucesso!' : 'Banner criado com sucesso!');
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Erro ao salvar banner.';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="banner-modal-overlay" onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div className="banner-modal">
        {/* Header */}
        <div className="banner-modal__header">
          <h2>{isEdit ? '✏️ Editar Banner' : '➕ Novo Banner'}</h2>
          <button className="banner-modal__close" onClick={onClose} disabled={saving}>✕</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="banner-modal__body">
            {/* ── Left: Form ── */}
            <div className="banner-modal__form">

              {/* Toggle: banner somente imagem (sem texto sobreposto) */}
              <div className="bm-field">
                <div className="bm-toggle-row">
                  <div>
                    <div className="bm-toggle-label">Somente imagem</div>
                    <div className="bm-toggle-sub">
                      A arte já tem o texto embutido — o site não sobrepõe título/CTA.
                    </div>
                  </div>
                  <label className="bm-toggle-switch">
                    <input
                      type="checkbox"
                      checked={form.imageOnly}
                      onChange={e => set('imageOnly', e.target.checked)}
                    />
                    <span className="bm-toggle-slider" />
                  </label>
                </div>
              </div>

              {!form.imageOnly && (
              <div className="bm-field">
                <label>Título <span>*</span></label>
                <input
                  value={form.titulo}
                  onChange={e => set('titulo', e.target.value)}
                  placeholder="Ex: Brilhe na Coleção 2026"
                  maxLength={80}
                />
                <span className={`bm-char-count ${form.titulo.length > 75 ? 'over' : ''}`}>
                  {form.titulo.length}/80
                </span>
              </div>
              )}

              {!form.imageOnly && (
              <div className="bm-field">
                <label>Subtítulo <span>*</span></label>
                <input
                  value={form.subtitulo}
                  onChange={e => set('subtitulo', e.target.value)}
                  placeholder="Ex: Biquínis exclusivos que realçam suas curvas"
                  maxLength={160}
                />
                <span className={`bm-char-count ${form.subtitulo.length > 150 ? 'over' : ''}`}>
                  {form.subtitulo.length}/160
                </span>
              </div>
              )}

              <div className="bm-row">
                {!form.imageOnly && (
                <div className="bm-field">
                  <label>Texto do botão CTA <span>*</span></label>
                  <input
                    value={form.ctaText}
                    onChange={e => set('ctaText', e.target.value)}
                    placeholder="Ver Coleção 2026"
                    maxLength={40}
                  />
                  <span className={`bm-char-count ${form.ctaText.length > 35 ? 'over' : ''}`}>
                    {form.ctaText.length}/40
                  </span>
                </div>
                )}

                <div className="bm-field">
                  <label>{form.imageOnly ? 'Link do banner' : 'URL do botão'} <span>*</span></label>
                  <select value={form.ctaUrl} onChange={e => set('ctaUrl', e.target.value)}>
                    {CTA_DESTINATIONS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                    <option value="__custom__">URL personalizada… (ex.: produto específico)</option>
                  </select>
                  {form.ctaUrl === '__custom__' && (
                    <input
                      style={{ marginTop: '.375rem' }}
                      value={form.ctaUrlCustom}
                      onChange={e => set('ctaUrlCustom', e.target.value)}
                      placeholder="https:// ou /pagina"
                    />
                  )}
                  {form.imageOnly && (
                    <span className="bm-hint">Para onde o banner leva ao ser clicado.</span>
                  )}
                </div>
              </div>

              {!form.imageOnly && (
              <div className="bm-field">
                <label>Trust Signal <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>(opcional)</span></label>
                <input
                  value={form.trustSignal}
                  onChange={e => set('trustSignal', e.target.value)}
                  placeholder="🚚 Frete grátis acima de R$ 250 | 💎 Qualidade premium"
                />
              </div>
              )}

              <div className="bm-row">
                <div className="bm-field">
                  <label>Ordem de exibição <span>*</span></label>
                  <select value={form.ordem} onChange={e => set('ordem', Number(e.target.value))}>
                    <option value={1}>1 — Primeiro</option>
                    <option value={2}>2 — Segundo</option>
                    <option value={3}>3 — Terceiro</option>
                  </select>
                  <span className="bm-hint">Ordem dos banners no carrossel do site.</span>
                </div>

                <div className="bm-field">
                  <label>Status</label>
                  <div className="bm-toggle-row">
                    <div>
                      <div className="bm-toggle-label">{form.ativo ? 'Ativo' : 'Inativo'}</div>
                      <div className="bm-toggle-sub">{form.ativo ? 'Visível no site' : 'Oculto no site'}</div>
                    </div>
                    <label className="bm-toggle-switch">
                      <input
                        type="checkbox"
                        checked={form.ativo}
                        onChange={e => set('ativo', e.target.checked)}
                      />
                      <span className="bm-toggle-slider" />
                    </label>
                  </div>
                </div>
              </div>

              {/* Desktop image */}
              <ImageUploadZone
                label={<>Imagem Desktop {!isEdit && <span style={{ color: '#dc2626' }}>*</span>}</>}
                hint="JPG, PNG ou WebP · Máx 5MB"
                sizeLabel="1920×600px (3.2:1)"
                targetRatio={1920 / 600}
                previewUrl={desktopPreviewUrl}
                onFile={handleDesktopFile}
              />

              {/* Mobile image */}
              <ImageUploadZone
                label={<>Imagem Mobile {!isEdit && <span style={{ color: '#dc2626' }}>*</span>}</>}
                hint="JPG, PNG ou WebP · Máx 5MB"
                sizeLabel="1080×1350px (4:5)"
                targetRatio={1080 / 1350}
                previewUrl={mobilePreviewUrl}
                previewClass="mobile-preview"
                onFile={handleMobileFile}
              />

            </div>

            {/* ── Right: Preview ── */}
            <BannerPreview
              form={form}
              desktopPreviewUrl={desktopPreviewUrl}
              mobilePreviewUrl={mobilePreviewUrl}
            />
          </div>

          {/* Footer */}
          <div className="banner-modal__footer">
            <span className="bm-error">{error}</span>
            <div className="bm-actions">
              <button type="button" className="bm-btn-cancel" onClick={onClose} disabled={saving}>
                Cancelar
              </button>
              <button type="submit" className="bm-btn-save" disabled={saving}>
                {saving
                  ? <><span className="bm-upload-spinner" />Salvando…</>
                  : isEdit ? 'Salvar Alterações' : 'Criar Banner'
                }
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Banner Card ─────────────────────────────────────────── */
function BannerCard({ banner, onEdit, onToggle, onDelete }) {
  const isAtivo = banner.ativo === 'true' || banner.ativo === true;

  return (
    <div className="banner-card">
      <div className="banner-card__thumb">
        {banner.desktopImageUrl
          ? <img src={banner.desktopImageUrl} alt={banner.titulo} />
          : <div className="banner-card__thumb-placeholder">Sem imagem</div>
        }
        <span className="banner-card__ordem-badge">#{banner.ordem}</span>
        <span className={`banner-card__status-badge ${isAtivo ? 'ativo' : 'inativo'}`}>
          {isAtivo ? '● Ativo' : '○ Inativo'}
        </span>
      </div>

      <div className="banner-card__body">
        <p className="banner-card__titulo">{banner.titulo}</p>
        <p className="banner-card__subtitulo">{banner.subtitulo}</p>
        <span className="banner-card__cta">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          {banner.ctaUrl}
        </span>
      </div>

      <div className="banner-card__footer">
        <button className="btn-edit"   onClick={() => onEdit(banner)}>✏️ Editar</button>
        <button className="btn-toggle" onClick={() => onToggle(banner)}>
          {isAtivo ? '○ Desativar' : '● Ativar'}
        </button>
        <button className="btn-delete" onClick={() => onDelete(banner)}>🗑 Remover</button>
      </div>
    </div>
  );
}

/* ── Empty Card (slot vazio) ─────────────────────────────── */
function EmptyCard({ onNew, disabled }) {
  return (
    <div
      className="banner-card banner-card--empty"
      onClick={disabled ? undefined : onNew}
      style={disabled ? { cursor: 'not-allowed', opacity: .5 } : {}}
      title={disabled ? 'Limite de 3 banners atingido' : 'Criar novo banner'}
    >
      <div className="banner-card--empty-inner">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
        </svg>
        <p>Slot disponível</p>
        <span>Clique para criar um banner</span>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════════════════ */
export default function BannersPage() {
  const [banners, setBanners]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [showForm, setShowForm]       = useState(false);
  const [editBanner, setEditBanner]   = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting]       = useState(false);
  const [toast, setToast]             = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  const fetchBanners = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listBanners();
      // Ordena por campo ordem
      setBanners([...items].sort((a, b) => Number(a.ordem) - Number(b.ordem)));
    } catch {
      showToast('Erro ao carregar banners.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchBanners(); }, [fetchBanners]);

  const handleOpenNew = () => { setEditBanner(null); setShowForm(true); };
  const handleOpenEdit = (b) => { setEditBanner(b); setShowForm(true); };

  const handleToggle = async (banner) => {
    const isAtivo = banner.ativo === 'true' || banner.ativo === true;
    try {
      await updateBanner(banner.id, { ...banner, ativo: !isAtivo });
      showToast(`Banner ${!isAtivo ? 'ativado' : 'desativado'}.`);
      fetchBanners();
    } catch {
      showToast('Erro ao atualizar status.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBanner(deleteTarget.id);
      setDeleteTarget(null);
      showToast('Banner removido.');
      fetchBanners();
    } catch {
      showToast('Erro ao remover banner.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaved = (msg) => {
    setShowForm(false);
    setEditBanner(null);
    showToast(msg);
    fetchBanners();
  };

  // Ordens já em uso (exceto a do banner sendo editado)
  const usedOrdens = banners.map(b => Number(b.ordem));

  // Slots: sempre mostra 3 cards
  const slots = [1, 2, 3];

  return (
    <AppShell pageTitle="Banners" pageSubtitle="Gerencie os banners do Hero da loja">
      <div className="banners-page">

        {/* Header */}
        <div className="banners-header">
          <div>
            <h1>Banners do Hero</h1>
            <p>Gerencie os banners exibidos no topo da loja. Máximo de {MAX_BANNERS} banners.</p>
          </div>
          <button
            className="bm-btn-save"
            onClick={handleOpenNew}
            disabled={banners.length >= MAX_BANNERS}
            title={banners.length >= MAX_BANNERS ? 'Limite de 3 banners atingido' : 'Criar novo banner'}
          >
            + Novo Banner
          </button>
        </div>

        {/* Info strip */}
        <div className="banners-info">
          <span>ℹ️</span>
          <span>
            <strong>{banners.length}/{MAX_BANNERS}</strong> banners cadastrados.
            {banners.filter(b => b.ativo === 'true' || b.ativo === true).length > 0
              ? ` ${banners.filter(b => b.ativo === 'true' || b.ativo === true).length} ativo(s).`
              : ' Nenhum ativo — o site usa o banner padrão.'
            }
            {' '}Alterações aparecem no site em até 60 segundos.
          </span>
        </div>

        {/* Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
            Carregando banners…
          </div>
        ) : (
          <div className="banners-grid">
            {slots.map(slot => {
              const banner = banners.find(b => Number(b.ordem) === slot);
              return banner ? (
                <BannerCard
                  key={banner.id}
                  banner={banner}
                  onEdit={handleOpenEdit}
                  onToggle={handleToggle}
                  onDelete={b => setDeleteTarget(b)}
                />
              ) : (
                <EmptyCard
                  key={slot}
                  onNew={handleOpenNew}
                  disabled={banners.length >= MAX_BANNERS}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Form Modal */}
      {showForm && (
        <BannerFormModal
          initial={editBanner}
          usedOrdens={usedOrdens}
          onClose={() => { setShowForm(false); setEditBanner(null); }}
          onSaved={handleSaved}
        />
      )}

      {/* Confirm Delete */}
      {deleteTarget && (
        <ConfirmModal
          message={`Remover o banner "${deleteTarget.titulo}"? Esta ação não pode ser desfeita.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}

      {/* Toast */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onDone={() => setToast(null)}
        />
      )}
    </AppShell>
  );
}
