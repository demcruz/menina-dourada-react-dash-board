// src/molecules/ImageUploadGroup/ImageUploadGroup.js
import React from 'react';
import Button from '../../atoms/Button/Button';
import TrashIcon from '../../atoms/TrashIcon';
import { getImageUrl } from '../../utils/imageUrl';
import './ImageUploadGroup.css';

const ALT_TEXT_MIN = 10;

const ImageUploadGroup = ({
  index,
  onRemove,
  onFileChange,
  filePreviewUrl,
  showRemoveButton = true,
  altText = '',
  onAltTextChange
}) => {
  const fileInputId = `imageUpload${index}-${Math.random().toString(36).substr(2, 9)}`;
  const altTextOk = altText.trim().length >= ALT_TEXT_MIN;
  const hasFile = !!filePreviewUrl;

  return (
    <div className="image-upload-group">
      <div className="image-upload-content">
        <div className="image-input-section">
          <label htmlFor={fileInputId} className="image-upload-label">Imagem</label>
          <div className="custom-file-input-wrapper">
            <input
              type="file"
              id={fileInputId}
              className="image-upload-field-hidden"
              accept="image/*"
              onChange={(e) => onFileChange(index, e.target.files[0])}
            />
            <label htmlFor={fileInputId} className="custom-file-upload-button">
              Escolher Arquivo
            </label>
            <span className="file-name-display">
              {filePreviewUrl
                ? ((filePreviewUrl.startsWith('blob:') || filePreviewUrl.startsWith('data:'))
                    ? 'Arquivo selecionado'
                    : 'Arquivo existente')
                : 'Nenhum arquivo'}
            </span>
          </div>

          {filePreviewUrl && (
            <div className="image-preview-wrapper">
              <img src={getImageUrl(filePreviewUrl)} alt="Preview" className="image-preview" />
            </div>
          )}

          {/* Campo altText */}
          <div className="alt-text-field">
            <div className="alt-text-label-row">
              <label className="alt-text-label">
                Texto alternativo <span className="required-star">*</span>
              </label>
              <span
                className="alt-text-tooltip"
                title="Este texto é usado pelo Google para indexar a imagem. Seja descritivo."
              >
                ℹ️
              </span>
            </div>
            <input
              type="text"
              className={`alt-text-input ${hasFile && !altTextOk ? 'alt-text-error' : ''}`}
              value={altText}
              onChange={(e) => onAltTextChange && onAltTextChange(e.target.value)}
              placeholder="Ex: Biquíni ripple rosa frente"
              minLength={ALT_TEXT_MIN}
            />
            {hasFile && !altTextOk && (
              <span className="alt-text-hint">Mínimo de {ALT_TEXT_MIN} caracteres</span>
            )}
          </div>
        </div>

        {showRemoveButton && (
          <Button
            type="button"
            className="icon-only red-hover remove-image-button"
            onClick={onRemove}
            icon={TrashIcon}
          />
        )}
      </div>
    </div>
  );
};

export default ImageUploadGroup;
