import React from 'react';
import { Download, ExternalLink, Globe, Loader2, RefreshCw, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { UpdateCheckResult } from '../types';
import { SocialStudioLogo } from './SocialStudioLogo';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVersion: string;
  localCommit: string | null;
  updateResult: UpdateCheckResult | null;
  isCheckingUpdate: boolean;
  isApplyingUpdate: boolean;
  autoCheckEnabled: boolean;
  updateMessage: string | null;
  onToggleAutoCheck: (enabled: boolean) => void;
  onCheckUpdates: () => void;
  onApplyUpdate: () => void;
  t: TranslationStrings;
}

export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  currentVersion,
  localCommit,
  updateResult,
  isCheckingUpdate,
  isApplyingUpdate,
  autoCheckEnabled,
  updateMessage,
  onToggleAutoCheck,
  onCheckUpdates,
  onApplyUpdate,
  t,
}) => {
  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 sm:p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">{t.aboutTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PeDitX Designer Brand Card */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-4 flex items-center gap-4">
          <img
            src="/assets/aistudio/IMG_20261204_153928_515_8e9b242e.JPG"
            alt="PeDitX"
            className="w-16 h-16 rounded-xl object-cover border border-zinc-300 dark:border-zinc-700 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="font-display text-lg font-bold text-zinc-950 dark:text-white leading-tight">
              {t.brandName}
            </div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mt-0.5">{t.appByLine}</div>
            <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400 mt-1">
              {t.versionLabel}: v{currentVersion}
              {localCommit ? ` · ${localCommit}` : ''}
            </div>
          </div>
        </div>

        {/* Links: peditx.ir & GitHub SocialStudioApp */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <a
            href="https://peditx.ir"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-500 transition flex items-center justify-between gap-2 text-xs font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex items-center gap-2 truncate">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">peditx.ir</span>
            </span>
            <ExternalLink className="w-3 h-3 shrink-0 text-zinc-400" />
          </a>

          <a
            href="https://github.com/peditx/SocialStudioApp"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-500 transition flex items-center justify-between gap-2 text-xs font-medium text-zinc-900 dark:text-zinc-100"
          >
            <span className="truncate font-mono-tabular">peditx/SocialStudioApp</span>
            <ExternalLink className="w-3 h-3 shrink-0 text-zinc-400" />
          </a>
        </div>

        {/* Modern Android App Icons (Dark · Light · Material You Monochrome) */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-3.5 flex flex-col gap-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t.androidIconsTitle}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <a
              href="/pwa-512x512.png"
              download="social-studio-android-dark-512.png"
              className="group rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-2.5 flex flex-col items-center gap-1.5 hover:border-zinc-500 transition"
            >
              <SocialStudioLogo variant="dark" className="w-11 h-11" />
              <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1">
                <span>{t.darkVariantLabel}</span>
                <Download className="w-3 h-3 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white" />
              </span>
            </a>

            <a
              href="/pwa-light-512x512.png"
              download="social-studio-android-light-512.png"
              className="group rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-2.5 flex flex-col items-center gap-1.5 hover:border-zinc-500 transition"
            >
              <SocialStudioLogo variant="light" className="w-11 h-11" />
              <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1">
                <span>{t.lightVariantLabel}</span>
                <Download className="w-3 h-3 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white" />
              </span>
            </a>

            <a
              href="/pwa-monochrome-512x512.png"
              download="social-studio-android-monochrome-512.png"
              className="group rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-2.5 flex flex-col items-center gap-1.5 hover:border-zinc-500 transition"
            >
              <div className="w-11 h-11 rounded-[12px] bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center">
                <SocialStudioLogo variant="monochrome" className="w-9 h-9" />
              </div>
              <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1">
                <span>{t.monochromeVariantLabel}</span>
                <Download className="w-3 h-3 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white" />
              </span>
            </a>
          </div>
        </div>

        {/* GitHub Auto-Update Controls */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-3.5 flex flex-col gap-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">{t.autoUpdateToggle}</span>
            <input
              type="checkbox"
              checked={autoCheckEnabled}
              onChange={(e) => onToggleAutoCheck(e.target.checked)}
              className="w-4 h-4 accent-zinc-950 dark:accent-white shrink-0"
            />
          </label>

          {updateResult && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-2.5 text-xs flex flex-col gap-1">
              <div className="font-semibold text-zinc-950 dark:text-white">
                {updateResult.status === 'update_available'
                  ? `${t.updateAvailable}: v${updateResult.latestVersion || ''}`
                  : updateResult.status === 'repo_not_published'
                    ? t.repoPending
                    : t.upToDate}
              </div>
              {updateResult.releaseTitle && (
                <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                  {updateResult.releaseTitle}
                </div>
              )}
              {updateResult.releaseNotes && (
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 line-clamp-3 mt-0.5">
                  {updateResult.releaseNotes}
                </p>
              )}
            </div>
          )}

          {updateMessage && (
            <div className="text-[11px] text-zinc-700 dark:text-zinc-300 font-medium">{updateMessage}</div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isCheckingUpdate}
              onClick={onCheckUpdates}
              className="flex-1 min-h-[42px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111114] text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50 transition flex items-center justify-center gap-1.5"
            >
              {isCheckingUpdate ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {isCheckingUpdate ? t.checkingUpdates : t.checkUpdatesBtn}
            </button>

            {updateResult?.status === 'update_available' && (
              <button
                type="button"
                disabled={isApplyingUpdate}
                onClick={onApplyUpdate}
                className="flex-1 min-h-[42px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition"
              >
                {isApplyingUpdate ? t.updatingNow : t.updateNowBtn}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
