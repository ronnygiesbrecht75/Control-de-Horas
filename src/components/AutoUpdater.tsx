import React, { useState, useEffect, useRef, useCallback } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  checkForAppUpdates,
  applyAppUpdate,
  isNewerVersion,
  registerServiceWorker,
} from '../utils/version';
import type { UpdaterStatusPayload } from '../electron';
import { AppUpdateModal } from './AppUpdateModal';

const GITHUB_RELEASES_API = 'https://api.github.com/repos/ronnygiesbrecht75/control-de-horas/releases/latest';

interface AutoUpdaterProps {
  onManualCheckRequested?: boolean;
  onManualCheckFinished?: () => void;
}

export const AutoUpdater: React.FC<AutoUpdaterProps> = ({
  onManualCheckRequested,
  onManualCheckFinished,
}) => {
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronUpdater?.isElectron);
  const [appVersion, setAppVersion] = useState<string>(APP_VERSION);
  const [updateState, setUpdateState] = useState<UpdaterStatusPayload>({ status: 'idle' });
  const [showModal, setShowModal] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const manualUpdateCheckRef = useRef(false);

  const showTempNotice = useCallback((msg: string) => {
    setInfoNotice(msg);
    setTimeout(() => {
      setInfoNotice((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // Subscribe to Electron updater status events (Path A & Path B)
  useEffect(() => {
    const updater = window.electronUpdater;
    if (!updater) {
      // Web PWA fallback check
      registerServiceWorker(() => {
        setUpdateState({
          status: 'available',
          version: '',
          releaseNotes: 'Hay una nueva versión web lista para cargar.',
        });
        setShowModal(true);
      });
      return;
    }

    updater.getVersion().then((v) => {
      if (v) setAppVersion(v.replace(/\.0$/, ''));
    }).catch(() => {});

    const unsubscribe = updater.onStatus((payload) => {
      setUpdateState(payload);
      if (payload.status === 'available' || payload.status === 'downloaded') {
        manualUpdateCheckRef.current = false;
        setShowModal(true);
      } else if (payload.status === 'error' && manualUpdateCheckRef.current) {
        manualUpdateCheckRef.current = false;
        setShowModal(true);
      } else if (payload.status === 'up-to-date' && manualUpdateCheckRef.current) {
        manualUpdateCheckRef.current = false;
        showTempNotice(`Ya tenés la última versión instalada (v${(payload.version || appVersion).replace(/\.0$/, '')}).`);
      }
    });

    return () => unsubscribe();
  }, [appVersion, showTempNotice]);

  // Web browser check (Path C: GitHub Releases API + version.json)
  const checkWebForUpdates = useCallback(async (manual: boolean) => {
    if (manual) {
      setUpdateState({ status: 'checking' });
    }
    try {
      const ghRes = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: 'application/vnd.github.v3+json' },
      });
      if (ghRes.ok) {
        const data = await ghRes.json();
        const latestVersion = String(data.tag_name || '').replace(/^v/i, '').trim();
        const exeAsset = (data.assets || []).find(
          (a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.exe')
        );
        if (latestVersion && isNewerVersion(latestVersion, appVersion)) {
          setUpdateState({
            status: 'available',
            version: latestVersion,
            fileName: exeAsset?.name,
            total: Number(exeAsset?.size) || 0,
            releaseNotes: typeof data.body === 'string' ? data.body : '',
            downloadUrl: exeAsset?.browser_download_url || data.html_url || GITHUB_RELEASES_URL,
            htmlUrl: data.html_url || GITHUB_RELEASES_URL,
          });
          setShowModal(true);
          return;
        }
      }

      // Fallback to version.json check for web-only updates
      const res = await checkForAppUpdates();
      if (res.hasUpdate) {
        setUpdateState({
          status: 'available',
          version: res.latestVersion,
          releaseNotes: res.details,
          downloadUrl: res.downloadUrl || GITHUB_RELEASES_URL,
          htmlUrl: res.releaseUrl || GITHUB_RELEASES_URL,
        });
        setShowModal(true);
        return;
      }

      if (manual) {
        showTempNotice(`Ya tenés la última versión instalada (v${appVersion}).`);
      }
    } catch {
      if (manual) {
        setUpdateState({
          status: 'error',
          error: 'No se pudo conectar con GitHub Releases para verificar actualizaciones.',
          htmlUrl: GITHUB_RELEASES_URL,
        });
        setShowModal(true);
      }
    }
  }, [appVersion, showTempNotice]);

  const handleCheckForUpdates = useCallback(async () => {
    manualUpdateCheckRef.current = true;
    setUpdateState({ status: 'checking' });

    if (window.electronUpdater) {
      await window.electronUpdater.checkForUpdates();
    } else {
      await checkWebForUpdates(true);
    }

    onManualCheckFinished?.();
  }, [checkWebForUpdates, onManualCheckFinished]);

  // Listen to custom event dispatched by Header.tsx "Buscar" button
  useEffect(() => {
    const onRequest = () => {
      handleCheckForUpdates();
    };
    window.addEventListener('app-check-updates', onRequest);
    return () => window.removeEventListener('app-check-updates', onRequest);
  }, [handleCheckForUpdates]);

  // Legacy prop support
  useEffect(() => {
    if (onManualCheckRequested) {
      handleCheckForUpdates();
    }
  }, [onManualCheckRequested, handleCheckForUpdates]);

  const handleDownloadUpdate = async () => {
    if (window.electronUpdater) {
      await window.electronUpdater.downloadUpdate(true);
    }
  };

  const handleCancelDownload = async () => {
    if (window.electronUpdater) {
      await window.electronUpdater.cancelDownload();
    }
  };

  const handleInstallNow = async () => {
    if (window.electronUpdater) {
      await window.electronUpdater.installUpdate();
    }
  };

  const handleOpenReleases = async () => {
    if (window.electronUpdater) {
      await window.electronUpdater.openReleases();
    } else {
      const target = updateState.downloadUrl || updateState.htmlUrl || GITHUB_RELEASES_URL;
      const link = document.createElement('a');
      link.href = target;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }
  };

  return (
    <>
      <AppUpdateModal
        open={showModal}
        state={updateState}
        currentVersion={appVersion}
        isElectron={isElectron}
        onClose={() => setShowModal(false)}
        onDownload={handleDownloadUpdate}
        onCancelDownload={handleCancelDownload}
        onInstallNow={handleInstallNow}
        onRetry={handleCheckForUpdates}
        onOpenReleases={handleOpenReleases}
        onReloadWeb={!isElectron ? () => applyAppUpdate() : undefined}
      />

      {infoNotice && (
        <div className="fixed bottom-5 right-5 z-[80] max-w-sm bg-slate-900 text-white rounded-xl shadow-xl border border-emerald-500/40 px-4 py-3 flex items-center gap-2.5 text-xs font-semibold print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1">{infoNotice}</span>
          <button
            type="button"
            onClick={() => setInfoNotice(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
