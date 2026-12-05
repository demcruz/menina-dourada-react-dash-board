import { CTA_DESTINATIONS, initialCtaUrl } from './ctaDestinations';

describe('destinos dos banners', () => {
  it('inclui a central, os 4 quizzes e as categorias da loja', () => {
    const values = CTA_DESTINATIONS.map((d) => d.value);
    for (const v of ['/consultoria', '/quiz-biquini', '/quiz-canga', '/quiz-maio', '/quiz-fitness',
      '/produtos?categoria=fitness', '/produtos?categoria=biquinis', '/produtos?categoria=cangas', '/contato']) {
      expect(values).toContain(v);
    }
    expect(new Set(values).size).toBe(values.length);
    expect(values.every((v) => v.startsWith('/'))).toBe(true);
  });

  it('abre o banner com o destino salvo selecionado', () => {
    expect(initialCtaUrl('/quiz-fitness')).toEqual({ ctaUrl: '/quiz-fitness', ctaUrlCustom: '' });
    expect(initialCtaUrl('/produtos?categoria=fitness')).toEqual({ ctaUrl: '/produtos?categoria=fitness', ctaUrlCustom: '' });
    expect(initialCtaUrl('/contato')).toEqual({ ctaUrl: '/contato', ctaUrlCustom: '' });
  });

  it('destino fora da lista aparece como URL personalizada, sem virar /produtos', () => {
    expect(initialCtaUrl('/produto/canga-de-praia-pompom-tropical-colorida-feminina')).toEqual({
      ctaUrl: '__custom__',
      ctaUrlCustom: '/produto/canga-de-praia-pompom-tropical-colorida-feminina',
    });
  });

  it('banner novo começa em /produtos', () => {
    expect(initialCtaUrl(undefined)).toEqual({ ctaUrl: '/produtos', ctaUrlCustom: '' });
    expect(initialCtaUrl('')).toEqual({ ctaUrl: '/produtos', ctaUrlCustom: '' });
  });
});
