import React from 'react';
import { ActiveTab } from '../types';
import { 
  Clock, 
  Calendar, 
  DollarSign, 
  Receipt,
  MapPin,
  Users, 
  UserX,
  ChevronRight,
  Smartphone,
  ScanFace,
  Landmark
} from 'lucide-react';

interface SidebarNavProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  exEmployeesCount?: number;
  receiptsCount?: number;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  setActiveTab,
  exEmployeesCount = 0,
  receiptsCount = 0
}) => {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }[] = [
    {
      id: 'daily',
      label: 'Carga diaria',
      icon: <Clock className="w-5 h-5 shrink-0" />
    },
    {
      id: 'monthly',
      label: 'Planilla mensual',
      icon: <Calendar className="w-5 h-5 shrink-0" />
    },
    {
      id: 'settlement',
      label: 'Liquidación',
      icon: <DollarSign className="w-5 h-5 shrink-0" />,
      badge: 'Pago'
    },
    {
      id: 'receipts',
      label: 'Recibos de Pagos',
      icon: <Receipt className="w-5 h-5 shrink-0" />,
      badge: receiptsCount > 0 ? `${receiptsCount}` : undefined
    },
    {
      id: 'aguinaldo',
      label: 'Aguinaldo',
      icon: <Landmark className="w-5 h-5 shrink-0" />,
      badge: '1/12'
    },
    {
      id: 'map',
      label: 'Mapa GPS',
      icon: <MapPin className="w-5 h-5 shrink-0" />,
      badge: 'GPS'
    },
    {
      id: 'employees',
      label: 'Empleados',
      icon: <Users className="w-5 h-5 shrink-0" />
    },
    {
      id: 'ex-employees',
      label: 'Ex Empleados',
      icon: <UserX className="w-5 h-5 shrink-0" />,
      badge: exEmployeesCount > 0 ? `${exEmployeesCount}` : undefined
    },
    {
      id: 'mobile-portal',
      label: 'Marcador Móvil',
      icon: <Smartphone className="w-5 h-5 shrink-0" />,
      badge: 'App'
    },
    {
      id: 'face-kiosk',
      label: 'Kiosco Facial',
      icon: <ScanFace className="w-5 h-5 shrink-0" />,
      badge: 'Fijo'
    }
  ];

  return (
    <div className="bg-white rounded-2xl lg:rounded-none shadow-sm lg:shadow-none border border-slate-300 lg:border-0 p-4 sm:p-5 lg:p-4">
      <nav className="space-y-2">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-all cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-50/80 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-300 hover:border-slate-400'
              }`}
            >
              <div className="flex items-center space-x-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-600 shadow-2xs border border-slate-300'
                  }`}
                >
                  {item.icon}
                </div>
                <span className="font-bold text-sm sm:text-[15px] truncate">
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white text-blue-700'
                        : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>

              <ChevronRight
                className={`w-4 h-4 shrink-0 ml-2 transition-transform ${
                  isActive
                    ? 'text-white translate-x-0.5'
                    : 'text-slate-400'
                }`}
              />
            </button>
          );
        })}
      </nav>
    </div>
  );
};
