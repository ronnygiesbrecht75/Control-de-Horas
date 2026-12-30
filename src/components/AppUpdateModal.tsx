import React from 'react';
import {
  ArrowUpCircle,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  X,
  ShieldCheck,
} from 'lucide-react';
import type { UpdaterStatusPayload } from '../electron';

interface AppUpdateModalProps {
  open: boolean;
  state: UpdaterStatusPayload;
  currentVersion: string;
  isElectron: boolean;
  onClose: () => void;
  onDownload: () => void;
  onCancelDownload: () => void;
  onInstallNow: () => void;
  onRetry: () => void;
  onOpenReleases: () => void;
  onReloadWeb?: () => void;
}

function formatBytesToMB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSpeed(bytesPerSecond?: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${Math.round(bytesPerSecond / 1024)} KB/s`;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  open,
  state,
  currentVersion,
  isElectron,
  onClose,
  onDownload,
  onCancelDownload,
  onInstallNow,
  onRetry,
  onOpenReleases,
  onReloadWeb,
}) => {
  if (!open) return null;

  const { status } = state;
  const canClose =
    status === 'available' ||
    status === 'error' ||
    (status === 'downloaded' && !state.autoInstalling);

  const percent = Math.min(100, Math.max(0, Number(state.percent) || 0));
  const totalSizeStr = formatBytesToMB(state.total);
  const transferredStr = formatBytesToMB(state.transferred);
  const speedStr = formatSpeed(state.bytesPerSecond);

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
      onClick={(e) => {
        if (canClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                status === 'error'
                  ? 'bg-slate-700 text-white'
                  : status === 'downloaded'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-blue-600 text-white'
              }`}
            >
              {status === 'error' ? (
                <AlertCircle className="w-5 h-5" />
              ) : status === 'downloaded' ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : status === 'installing' ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <ArrowUpCircle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold leading-tight">
                {status === 'available' && `Nueva versión v${state.version || ''}`}
                {status === 'downloading' && 'Descargando actualización...'}
                {status === 'downloaded' && 'Actualización lista para instalar'}
                {status === 'installing' && 'Instalando actualización...'}
                {status === 'error' && 'No se pudo actualizar'}
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Versión actual: v{currentVersion}
              </p>
            </div>
          </div>

          {canClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* STATE: AVAILABLE */}
          {status === 'available' && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                {state.fileName && (
                  <span className="font-mono bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                    {state.fileName}
                  </span>
                )}
                {totalSizeStr && (
                  <span className="font-mono bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                    {totalSizeStr}
                  </span>
                )}
              </div>

              {state.releaseNotes && state.releaseNotes.trim() && (
                <div className="bg-slate-50 border border-slate-300 rounded-xl p-3 max-h-36 overflow-y-auto">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                    Novedades
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                    {state.releaseNotes}
                  </p>
                </div>
              )}

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-900">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Tus empleados, planillas, recibos y configuraciones se conservan intactos al actualizar.
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  Más tarde
                </button>
                {isElectron ? (
                  <button
                    type="button"
                    onClick={onDownload}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar e Instalar</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {onReloadWeb && (
                      <button
                        type="button"
                        onClick={onReloadWeb}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Actualizar Web</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenReleases}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar .EXE</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* STATE: DOWNLOADING */}
          {status === 'downloading' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>
                    {state.total && state.total > 0
                      ? `${transferredStr || '0.0 MB'} / ${totalSizeStr}`
                      : 'Calculando cambios...'}
                  </span>
                  <span className="font-mono font-bold text-blue-700 tabular-nums">
                    {state.total && state.total > 0 ? `${percent}%` : ''}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-200"
                    style={{ width: `${state.total && state.total > 0 ? percent : 15}%` }}
                  />
                </div>
                {speedStr && (
                  <p className="text-[11px] font-mono text-slate-500 text-right tabular-nums">
                    {speedStr}
                  </p>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={onCancelDownload}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  Cancelar descarga
                </button>
              </div>
            </>
          )}

          {/* STATE: DOWNLOADED */}
          {status === 'downloaded' && (
            <>
              <p className="text-sm text-slate-700 leading-relaxed">
                La versión <strong className="text-slate-900">v{state.version}</strong> se descargó y verificó correctamente.{' '}
                {state.autoInstalling
                  ? 'La aplicación se cerrará y se volverá a abrir sola en un momento.'
                  : 'Ya puedes instalarla cuando quieras.'}
              </p>

              {!state.autoInstalling && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition-colors"
                  >
                    Más tarde
                  </button>
                  <button
                    type="button"
                    onClick={onInstallNow}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Instalar Ahora</span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* STATE: INSTALLING */}
          {status === 'installing' && (
            <div className="py-3 flex flex-col items-center text-center gap-3">
              <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm font-semibold text-slate-800">
                La app se cerrará unos segundos y volverá a abrirse actualizada.
              </p>
            </div>
          )}

          {/* STATE: ERROR */}
          {status === 'error' && (
            <>
              <div className="bg-slate-50 border border-slate-300 rounded-xl p-3.5 text-xs text-slate-800 leading-relaxed">
                {state.error || 'Ocurrió un error al buscar o descargar la actualización.'}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={onOpenReleases}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir GitHub</span>
                </button>
                <button
                  type="button"
                  onClick={onRetry}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
