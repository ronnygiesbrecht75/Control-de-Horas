import { useEffect, useState } from 'react';

export const DEFAULT_COMPANY_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-05-18_at_16.41.36_db172496.jpeg';

export const COMPANY_LOGO_STORAGE_KEY = 'control_horas_company_logo';
const COMPANY_LOGO_EVENT = 'company-logo-updated';

export const getCompanyLogoUrl = (): string => {
  try {
    const saved = localStorage.getItem(COMPANY_LOGO_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COMPANY_LOGO_URL;
};

export const isCustomCompanyLogo = (): boolean => {
  try {
    const saved = localStorage.getItem(COMPANY_LOGO_STORAGE_KEY);
    return Boolean(saved && saved.trim() && saved !== DEFAULT_COMPANY_LOGO_URL);
  } catch {
    return false;
  }
};

export const setCompanyLogoUrl = (dataUrl: string): void => {
  try {
    localStorage.setItem(COMPANY_LOGO_STORAGE_KEY, dataUrl);
  } catch {
    throw new Error('No se pudo guardar el logo en el navegador (imagen demasiado pesada).');
  }
  window.dispatchEvent(new CustomEvent(COMPANY_LOGO_EVENT));
};

export const resetCompanyLogoUrl = (): void => {
  try {
    localStorage.removeItem(COMPANY_LOGO_STORAGE_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(COMPANY_LOGO_EVENT));
};

export const processCompanyLogoFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Seleccione un archivo de imagen válido (PNG, JPG o WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      // Keep small SVG or already-compact images directly if under ~250KB, otherwise scale down cleanly
      if (file.type === 'image/svg+xml' && rawDataUrl.length < 300_000) {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('La imagen no pudo procesarse. Pruebe con otro archivo PNG o JPG.'));
      img.onload = () => {
        const MAX_DIM = 512;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const preserveAlpha = file.type === 'image/png' || file.type === 'image/webp';
        let output = canvas.toDataURL(preserveAlpha ? 'image/png' : 'image/jpeg', 0.9);
        if (output.length > 700_000) {
          output = canvas.toDataURL('image/jpeg', 0.85);
        }
        resolve(output);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
};

export const useCompanyLogo = (): string => {
  const [logoUrl, setLogoUrl] = useState<string>(() => getCompanyLogoUrl());

  useEffect(() => {
    const syncLogo = () => setLogoUrl(getCompanyLogoUrl());
    window.addEventListener(COMPANY_LOGO_EVENT, syncLogo);
    window.addEventListener('storage', syncLogo);
    return () => {
      window.removeEventListener(COMPANY_LOGO_EVENT, syncLogo);
      window.removeEventListener('storage', syncLogo);
    };
  }, []);

  return logoUrl;
};
