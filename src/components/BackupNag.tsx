import React from 'react';
import { ShieldAlert, Download, Clock } from 'lucide-react';

interface BackupNagProps {
  daysWithoutBackup: number | null;
  onSaveNow: () => void;
  onSnooze: () => void;
}

export const BackupNag: React.FC<BackupNagProps> = ({
  daysWithoutBackup,
  onSaveNow,
  onSnooze
}) => {
  if (daysWithoutBackup === null || daysWithoutBackup < 1) {
    return null;
  }

  return (
    <div
      role="alert"
      className="bg-blue-50 border-b border-slate-300 px-3 sm:px-6 py-2.5 print:hidden"
    >
      <div className="max-w-[1640px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-slate-900">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <p className="font-semibold leading-snug">
            Hace <strong>{daysWithoutBackup}</strong>{' '}
            {daysWithoutBackup === 1 ? 'día' : 'días'} que hay cambios sin copia de seguridad externa.{' '}
            <span className="font-normal text-slate-700">
              Guarde una copia para no perder sus datos.
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <button
            type="button"
            onClick={onSaveNow}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Guardar copia ahora</span>
          </button>
          <button
            type="button"
            onClick={onSnooze}
            className="flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Más tarde</span>
          </button>
        </div>
      </div>
    </div>
  );
};
