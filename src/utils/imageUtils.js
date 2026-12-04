import { getImageUrl } from './imageUrl';

const IMAGE_BASE_URL = process.env.REACT_APP_IMAGE_BASE_URL || '';

const isAbsoluteUrl = (value) => /^https?:\/\//i.test(value);

const joinUrl = (base, path) => {
  const trimmedBase = base.replace(/\/+$/, '');
  const trimmedPath = path.replace(/^\/+/, '');
  return `${trimmedBase}/${trimmedPath}`;
};

export const resolveImageUrl = (value) => {
  if (!value || typeof value !== 'string') {
    return '';
  }

  let resolved = value;

  if (!isAbsoluteUrl(value) && IMAGE_BASE_URL) {
    resolved = joinUrl(IMAGE_BASE_URL, value);
  }

  return getImageUrl(resolved);
};

export const pickImageUrl = (image) => {
  if (!image) {
    return '';
  }

  if (typeof image === 'string') {
    return resolveImageUrl(image);
  }

  const rawUrl = image.url || image.path || image.key || image.location || '';
  return resolveImageUrl(rawUrl);
};
