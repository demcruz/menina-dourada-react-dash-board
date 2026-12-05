/**
 * Destinos do botão/link dos banners da home (loja pública).
 * As páginas da consultoria (/consultoria e /quiz-*) existem desde dez/2026.
 */
export const CTA_DESTINATIONS = [
  { value: '/produtos',                      label: '/produtos — Loja (todos)' },
  { value: '/produtos?categoria=biquinis',   label: 'Loja — Biquínis' },
  { value: '/produtos?categoria=maios',      label: 'Loja — Maiôs' },
  { value: '/produtos?categoria=cangas',     label: 'Loja — Cangas' },
  { value: '/produtos?categoria=saidas',     label: 'Loja — Saídas de praia' },
  { value: '/produtos?categoria=fitness',    label: 'Loja — Fitness' },
  { value: '/produtos?categoria=acessorios', label: 'Loja — Acessórios' },
  { value: '/consultoria',                   label: '/consultoria — Consultorias (central)' },
  { value: '/quiz-biquini',                  label: '/quiz-biquini — Quiz de biquíni' },
  { value: '/quiz-canga',                    label: '/quiz-canga — Quiz de canga' },
  { value: '/quiz-maio',                     label: '/quiz-maio — Quiz de maiô' },
  { value: '/quiz-fitness',                  label: '/quiz-fitness — Quiz fitness' },
  { value: '/sobre',                         label: '/sobre — Sobre Nós' },
  { value: '/contato',                       label: '/contato — Contato' },
];

/**
 * Valor inicial do seletor de destino ao abrir um banner. Um destino fora da
 * lista (ex.: um produto específico) abre como "URL personalizada" com a URL
 * salva preenchida, em vez de aparecer como "/produtos".
 */
export function initialCtaUrl(saved) {
  const url = typeof saved === 'string' ? saved.trim() : '';
  if (!url) return { ctaUrl: '/produtos', ctaUrlCustom: '' };
  if (CTA_DESTINATIONS.some((d) => d.value === url)) return { ctaUrl: url, ctaUrlCustom: '' };
  return { ctaUrl: '__custom__', ctaUrlCustom: url };
}
