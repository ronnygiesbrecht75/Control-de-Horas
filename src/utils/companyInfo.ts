import { useEffect, useState } from 'react';

export interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  ruc: string;
}

export const COMPANY_INFO_STORAGE_KEY = 'control_horas_company_info';
const COMPANY_INFO_EVENT = 'company-info-updated';

export const DEFAULT_COMPANY_INFO: CompanyInfo = {
  name: 'Nombre de la Empresa',
  address: '',
  phone: '',
  ruc: '',
};

export const getCompanyInfo = (): CompanyInfo => {
  try {
    const raw = localStorage.getItem(COMPANY_INFO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : DEFAULT_COMPANY_INFO.name,
          address: typeof parsed.address === 'string' ? parsed.address : '',
          phone: typeof parsed.phone === 'string' ? parsed.phone : '',
          ruc: typeof parsed.ruc === 'string' ? parsed.ruc : '',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_COMPANY_INFO };
};

export const saveCompanyInfo = (info: CompanyInfo): CompanyInfo => {
  const normalized: CompanyInfo = {
    name: info.name.trim() || DEFAULT_COMPANY_INFO.name,
    address: info.address.trim(),
    phone: info.phone.trim(),
    ruc: info.ruc.trim(),
  };
  try {
    localStorage.setItem(COMPANY_INFO_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(COMPANY_INFO_EVENT));
  return normalized;
};

export const formatCompanySubtitle = (info: CompanyInfo): string => {
  const parts: string[] = [];
  if (info.address.trim()) parts.push(info.address.trim());
  if (info.phone.trim()) parts.push(`Tel.: ${info.phone.trim()}`);
  if (info.ruc.trim()) parts.push(`RUC: ${info.ruc.trim()}`);
  return parts.join(' · ');
};

export const useCompanyInfo = (): CompanyInfo => {
  const [info, setInfo] = useState<CompanyInfo>(() => getCompanyInfo());

  useEffect(() => {
    const sync = () => setInfo(getCompanyInfo());
    window.addEventListener(COMPANY_INFO_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(COMPANY_INFO_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return info;
};
