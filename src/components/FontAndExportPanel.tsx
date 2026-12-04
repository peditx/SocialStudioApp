import React, { useRef } from 'react';
import {
  Check,
  Download,
  FileDown,
  Film,
  Loader2,
  Trash2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { CustomFont, ExportStatusResponse, SubtitleStyle } from '../types';

interface FontAndExportPanelProps {
  fonts: CustomFont[];
  isUploadingFont: boolean;
  fontError: string | null;
  onUploadFont: (file: File) => void;
  onDeleteFont: (id: string) => void;
  style: SubtitleStyle;
  onStyleChange: (patch: Partial<SubtitleStyle>) => void;
  exportFormat: 'mp4' | 'mkv';
  onExportFormatChange: (fmt: 'mp4' | 'mkv') => void;
  exportStatus: ExportStatusResponse | null;
  isExporting: boolean;
  onStartExport: () => void;
  onDownloadSubtitles: (fmt: 'srt' | 'ass') => void;
  fontFamilyMap: Record<string, string>;
  hasProject: boolean;
  t: TranslationStrings;
}

const COLOR_SWATCHES = ['#FFFFFF', '#FACC15', '#E4E4E7', '#000000'];

export const FontAndExportPanel: React.FC<FontAndExportPanelProps> = ({
  fonts,
  isUploadingFont,
  fontError,
  onUploadFont,
  onDeleteFont,
  style,
  onStyleChange,
  exportFormat,
  onExportFormatChange,
  exportStatus,
  isExporting,
  onStartExport,
  onDownloadSubtitles,
  fontFamilyMap,
  hasProject,
  t,
}) => {
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex flex-col gap-5">
      {/* Custom & Built-in Fonts Manager */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TypeIcon className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.fontsSectionTitle}</h3>
          </div>
          <button
            type="button"
            onClick={() => fontInputRef.current?.click()}
            disabled={isUploadingFont}
            className="min-h-[40px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isUploadingFont ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{isUploadingFont ? t.uploadingFont : t.addFontBtn}</span>
          </button>
          <input
            ref={fontInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadFont(file);
                e.target.value = '';
              }
            }}
          />
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.fontHint}</p>

        {fontError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-600 dark:text-red-400">
            {fontError}
          </div>
        )}

        <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1">
          {fonts.map((font) => {
            const isSelected = style.fontId === font.id;
            const cssFamily = fontFamilyMap[font.id] || 'Vazirmatn';
            return (
              <div
                key={font.id}
                onClick={() => onStyleChange({ fontId: font.id })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onStyleChange({ fontId: font.id });
                }}
                className={`rounded-lg border p-3 cursor-pointer transition flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-zinc-950 dark:border-white bg-zinc-100 dark:bg-[#18181B]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-zinc-950 dark:text-white truncate">{font.name}</span>
                    <span aria-hidden="true" className="text-zinc-400">·</span>
                    <span className="text-zinc-500 dark:text-zinc-400 uppercase font-mono-tabular">
                      {font.originalFormat}
                    </span>
                    <span aria-hidden="true" className="text-zinc-400">·</span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {font.isCustom ? t.customTag : t.builtinTag}
                    </span>
                  </div>
                  <p
                    dir="rtl"
                    style={{ fontFamily: `"${cssFamily}", Vazirmatn, sans-serif` }}
                    className="mt-1.5 text-sm text-zinc-800 dark:text-zinc-200 truncate"
                  >
                    {t.fontSampleText}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {font.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFont(font.id);
                      }}
                      className="min-h-[36px] min-w-[36px] rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition flex items-center justify-center"
                      aria-label="Delete font"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  {isSelected && <Check className="w-4 h-4 text-zinc-950 dark:text-white" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtitle Appearance Controls */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.styleSectionTitle}</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-zinc-600 dark:text-zinc-400">{t.fontSizeLabel}</span>
              <span className="font-mono-tabular text-zinc-950 dark:text-white">{style.fontSize}px</span>
            </div>
            <input
              type="range"
              min={22}
              max={72}
              value={style.fontSize}
              onChange={(e) => onStyleChange({ fontSize: Number(e.target.value) })}
              className="w-full accent-zinc-950 dark:accent-white"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-zinc-600 dark:text-zinc-400">{t.marginVLabel}</span>
              <span className="font-mono-tabular text-zinc-950 dark:text-white">{style.marginV}px</span>
            </div>
            <input
              type="range"
              min={12}
              max={180}
              value={style.marginV}
              onChange={(e) => onStyleChange({ marginV: Number(e.target.value) })}
              className="w-full accent-zinc-950 dark:accent-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <span className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1.5">{t.textColorLabel}</span>
            <div className="flex items-center gap-2">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onStyleChange({ primaryColor: hex })}
                  style={{ backgroundColor: hex }}
                  className={`w-7 h-7 rounded-full border-2 transition ${
                    style.primaryColor.toUpperCase() === hex
                      ? 'border-zinc-950 dark:border-white scale-110'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                  aria-label={hex}
                />
              ))}
              <input
                type="color"
                value={style.primaryColor}
                onChange={(e) => onStyleChange({ primaryColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-zinc-600 dark:text-zinc-400">{t.outlineLabel}</span>
              <span className="font-mono-tabular text-zinc-950 dark:text-white">{style.outlineWidth}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              step={0.5}
              value={style.outlineWidth}
              onChange={(e) => onStyleChange({ outlineWidth: Number(e.target.value) })}
              className="w-full accent-zinc-950 dark:accent-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <span className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1.5">{t.backdropLabel}</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
              {(['none', 'shadow', 'box'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onStyleChange({ backgroundStyle: mode })}
                  className={`min-h-[38px] rounded-md text-xs font-medium transition whitespace-nowrap ${
                    style.backgroundStyle === mode
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {mode === 'none' ? t.backdropNone : mode === 'shadow' ? t.backdropShadow : t.backdropBox}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1.5">{t.positionLabel}</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
              {(['bottom', 'middle', 'top'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => onStyleChange({ position: pos })}
                  className={`min-h-[38px] rounded-md text-xs font-medium transition whitespace-nowrap ${
                    style.position === pos
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {pos === 'bottom' ? t.posBottom : pos === 'middle' ? t.posMiddle : t.posTop}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between pt-1 cursor-pointer">
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{t.boldLabel}</span>
          <input
            type="checkbox"
            checked={style.bold}
            onChange={(e) => onStyleChange({ bold: e.target.checked })}
            className="w-5 h-5 accent-zinc-950 dark:accent-white rounded"
          />
        </label>
      </div>

      {/* Hardcode Subtitle & Export (MP4 / MKV) */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Film className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.exportSectionTitle}</h3>
        </div>

        <div>
          <span className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1.5">{t.formatLabel}</span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-zinc-800">
            {(['mp4', 'mkv'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => onExportFormatChange(fmt)}
                className={`min-h-[42px] rounded-md text-xs font-semibold uppercase tracking-wide transition ${
                  exportFormat === fmt
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {fmt.toUpperCase()} {fmt === 'mp4' ? '(H.264 / AAC)' : '(Matroska)'}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onStartExport}
          disabled={isExporting || !hasProject}
          className="w-full min-h-[48px] px-4 py-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 disabled:opacity-40 transition flex items-center justify-center gap-2"
        >
          {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
          <span>{isExporting ? t.renderingVideo : t.hardcodeExportBtn}</span>
        </button>

        {exportStatus && exportStatus.status === 'processing' && (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-300 font-mono-tabular">
              <span>{t.renderingVideo}</span>
              <span>{exportStatus.progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                style={{ width: `${exportStatus.progress}%` }}
                className="h-full bg-zinc-950 dark:bg-white transition-all duration-300"
              />
            </div>
          </div>
        )}

        {exportStatus && exportStatus.status === 'error' && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {exportStatus.error}
          </div>
        )}

        {exportStatus && exportStatus.status === 'done' && exportStatus.downloadUrl && (
          <div className="rounded-lg border border-zinc-950 dark:border-white bg-zinc-100 dark:bg-[#18181B] p-3.5 flex flex-col gap-2.5">
            <div className="text-xs font-medium text-zinc-950 dark:text-white">
              {t.exportComplete} · {exportStatus.filename}
            </div>
            <a
              href={exportStatus.downloadUrl}
              download={exportStatus.filename}
              className="w-full min-h-[44px] px-4 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {t.downloadVideoBtn}
            </a>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            disabled={!hasProject}
            onClick={() => onDownloadSubtitles('srt')}
            className="min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 transition flex items-center justify-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            {t.downloadSrt}
          </button>
          <button
            type="button"
            disabled={!hasProject}
            onClick={() => onDownloadSubtitles('ass')}
            className="min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 transition flex items-center justify-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            {t.downloadAss}
          </button>
        </div>
      </div>
    </div>
  );
};
