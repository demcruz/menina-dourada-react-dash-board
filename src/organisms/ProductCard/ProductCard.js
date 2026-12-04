// src/organisms/ProductCard/ProductCard.jsx
import React from 'react';
import ColorThumbnails from '../../molecules/ColorThumbnails/ColorThumbnails';
import Button from '../../atoms/Button/Button';
import EditIcon from '../../atoms/EditIcon';
import TrashIcon from '../../atoms/TrashIcon';
import { pickImageUrl } from '../../utils/imageUtils';
import './ProductCard.css';

// Placeholders locais (data URI) — sem dependência de serviço externo.
// Evita imagens quebradas quando um produto/cor ainda não tem imagem.
const PLACEHOLDER_CARD =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='500' height='375'%3E%3Crect width='100%25' height='100%25' fill='%23f3f4f6'/%3E%3Ctext x='50%25' y='50%25' fill='%239ca3af' font-family='sans-serif' font-size='20' text-anchor='middle' dominant-baseline='middle'%3ESem imagem%3C/text%3E%3C/svg%3E";
const PLACEHOLDER_SWATCH =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='50' height='50'%3E%3Crect width='100%25' height='100%25' fill='%23e5e7eb'/%3E%3Ctext x='50%25' y='50%25' fill='%239ca3af' font-family='sans-serif' font-size='20' text-anchor='middle' dominant-baseline='middle'%3E%3F%3C/text%3E%3C/svg%3E";

const ProductCard = ({ product, onEdit, onDelete }) => {
  if (!product) {
    console.warn("ProductCard received an undefined product prop.");
    return null;
  }

  const productName = product.nome || product.name || 'Nome indisponível';
  const productDescription = product.descricao || product.description || '';

  const firstVariation = product.variacoes && product.variacoes.length > 0 ? product.variacoes[0] : null;
  const productPrice = firstVariation 
    ? (firstVariation.precoVenda ?? firstVariation.preco ?? 0)
    : 0;

  // Inicializa imageUrl com um placeholder vÃ¡lido.
  // Isso garante que .includes() sempre seja chamado em uma string.
  let imageUrl = PLACEHOLDER_CARD;
  let imageAlt = 'Produto sem imagem';
  let colorsForThumbnails = [];

  // Dedup por cor: como cada cor gera N variações (uma por tamanho), a lista
  // de "Cores disponíveis" deve exibir apenas UMA amostra por cor única.
  const seenColors = new Set();

  if (product.variacoes && product.variacoes.length > 0) {
    // Percorre as variaÃ§Ãµes para coletar URLs e cores para os thumbnails
    product.variacoes.forEach(variation => {
      if (variation.cor) {
        const colorKey = String(variation.cor).trim().toLowerCase();
        if (!seenColors.has(colorKey)) {
          seenColors.add(colorKey);
          const principalImage = variation.imagens?.find(img => img.isPrincipal) || variation.imagens?.[0];
          const thumbnailUrl = pickImageUrl(principalImage);

          colorsForThumbnails.push({
            src: thumbnailUrl || PLACEHOLDER_SWATCH, // fallback local (sem serviço externo)
            colorName: variation.cor
          });
        }
      }

      // LÃ³gica para definir a imagem principal do card.
      // Prioriza a primeira imagem principal encontrada entre as variaÃ§Ãµes.
      // Se ainda estiver com o placeholder E houver uma imagem principal na variaÃ§Ã£o atual, use-a.
      if (imageUrl === PLACEHOLDER_CARD) { // Verifica se ainda estamos usando o placeholder
          if (variation.imagens && variation.imagens.length > 0) { // Garante que o array de imagens existe
              const currentPrincipalImage = variation.imagens.find(img => img.isPrincipal);
              const currentFirstImage = variation.imagens[0];
              const resolvedPrincipalUrl = pickImageUrl(currentPrincipalImage);
              const resolvedFirstUrl = pickImageUrl(currentFirstImage);

              // Se houver uma imagem principal com URL valida, use-a
              if (resolvedPrincipalUrl) {
                  imageUrl = resolvedPrincipalUrl;
                  imageAlt = currentPrincipalImage?.altText || `Imagem de ${variation.cor}`;
              } 
              // Senao, se houver uma primeira imagem com URL valida, use-a
              else if (resolvedFirstUrl) {
                  imageUrl = resolvedFirstUrl;
                  imageAlt = currentFirstImage?.altText || `Imagem de ${variation.cor}`;
              }
              // Se nenhuma URL valida for encontrada aqui, imageUrl permanece com o placeholder inicial
          }
      }
    });

    // Fallback final: Se apÃ³s iterar todas as variaÃ§Ãµes, imageUrl ainda for o placeholder
    // E se a primeira variaÃ§Ã£o tiver uma imagem com URL vÃ¡lida, use-a.
    const fallbackImage = product.variacoes[0]?.imagens?.[0];
    const fallbackUrl = pickImageUrl(fallbackImage);
    if (imageUrl === PLACEHOLDER_CARD && fallbackUrl) {
        imageUrl = fallbackUrl;
        imageAlt = fallbackImage?.altText || `Imagem de ${product.variacoes[0].cor}`;
    }
  }

  const displayPrice = productPrice.toFixed(2).replace('.', ',');
  const reviewCount = product.reviewCount || 0;
  const ratingValue = product.ratingValue || 0;

  return (
    <div className="product-card">
      <div className="product-card-image-wrapper">
        {/* Garante que src sempre receba uma string válida */}
        <img src={imageUrl} alt={imageAlt} className="product-card-image" />
      </div>
      <div className="product-card-content">
        <div className="product-card-header">
          <h3 className="product-card-title">{productName}</h3>
          <span className="product-card-price">R$ {displayPrice}</span>
        </div>

        {reviewCount > 0 && (
          <div className="product-card-rating">
            <span className="product-card-stars">{'★'.repeat(Math.round(ratingValue))}{'☆'.repeat(5 - Math.round(ratingValue))}</span>
            <span className="product-card-rating-text">{ratingValue.toFixed(1)} ({reviewCount} avaliações)</span>
          </div>
        )}
        
        {productDescription && (
          <p className="product-card-description">{productDescription}</p>
        )}

        {colorsForThumbnails.length > 0 && (
          <ColorThumbnails images={colorsForThumbnails} />
        )}

        <div className="product-card-actions">
          <Button className="icon-only" onClick={() => onEdit(product.id)} icon={EditIcon} />
          <Button className="icon-only red-hover" onClick={() => onDelete(product.id)} icon={TrashIcon} />
        </div>
      </div>
    </div>
  );
};

export default React.memo(ProductCard);
