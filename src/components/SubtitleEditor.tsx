import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Combine,
  Play,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { SubtitleSegment } from '../types';
import { formatTimecode } from './VideoTimeline';

interface SubtitleEditorProps {
  segments: SubtitleSegment[];
  selectedSegmentId: string | null;
  currentTime: number;
  duration: number;
  loadedFontFamily: string;
  onSelectSegment: (id: string) => void;
  onSeek: (time: number) => void;
  onPlayCue: (startTime: number) => void;
  onUpdateSegment: (id: string, patch: Partial<SubtitleSegment>) => void;
  onDeleteSegment: (id: string) => void;
  onSplitSegment: (id: string) => void;
  onMergeWithNext: (id: string) => void;
  onMoveSegmentInTime: (id: string, deltaSec: number) => void;
  onShiftAllSegments: (deltaSec: number) => void;
  onAddCueAtPlayhead: () => void;
  t: TranslationStrings;
}

export const SubtitleEditor: React.FC<SubtitleEditorProps> = ({
  segments,
  selectedSegmentId,
  currentTime,
  duration,
  loadedFontFamily,
  onSelectSegment,
  onSeek,
  onPlayCue,
  onUpdateSegment,
  onDeleteSegment,
  onSplitSegment,
  onMergeWithNext,
  onMoveSegmentInTime,
  onShiftAllSegments,
  onAddCueAtPlayhead,
  t,
}) => {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-3.5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
            {t.subtitlesHeader} ({segments.length})
          </h3>
          <button
            type="button"
            onClick={onAddCueAtPlayhead}
            className="min-h-[40px] px-3 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.addCueAtPlayhead}
          </button>
        </div>

        {segments.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{t.shiftAllLabel}</span>
            <div className="flex items-center gap-1">
              {[-1, -0.2, 0.2, 1].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => onShiftAllSegments(delta)}
                  className="min-h-[36px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition whitespace-nowrap"
                >
                  {delta > 0 ? `+${delta}s` : `${delta}s`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {segments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-8 text-center">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{t.noSubtitlesYet}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{t.noSubtitlesHint}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {segments.map((seg, idx) => {
            const isSelected = seg.id === selectedSegmentId;
            const isPlayheadInside = currentTime > seg.startTime + 0.15 && currentTime < seg.endTime - 0.15;

            return (
              <div
                key={seg.id}
                onClick={() => onSelectSegment(seg.id)}
                className={`rounded-xl border p-3.5 transition-colors ${
                  isSelected
                    ? 'border-zinc-950 dark:border-white bg-zinc-100/70 dark:bg-[#18181B]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSegment(seg.id);
                        onPlayCue(seg.startTime);
                      }}
                      className="min-h-[32px] px-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 transition flex items-center gap-1"
                      title={t.playCueBtn}
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSegment(seg.id);
                        onSeek(seg.startTime);
                      }}
                      className="flex items-center gap-1.5 text-xs font-mono-tabular text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition"
                    >
                      <span className="font-semibold text-zinc-950 dark:text-white">#{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimecode(seg.startTime)}</span>
                      <span aria-hidden="true">→</span>
                      <span>{formatTimecode(seg.endTime)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{(seg.endTime - seg.startTime).toFixed(2)}s</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSegment(seg.id);
                    }}
                    className="min-h-[36px] min-w-[36px] rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition flex items-center justify-center"
                    title={t.deleteCue}
                    aria-label={t.deleteCue}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Persian Text Editor */}
                <div className="mb-2.5">
                  <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    {t.persianTextLabel}
                  </label>
                  <textarea
                    dir="rtl"
                    rows={2}
                    value={seg.persianText}
                    onChange={(e) => onUpdateSegment(seg.id, { persianText: e.target.value })}
                    style={{ fontFamily: `"${loadedFontFamily}", Vazirmatn, sans-serif` }}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-base text-zinc-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-zinc-400 resize-y"
                  />
                </div>

                {/* Original Text Input */}
                <div className="mb-3">
                  <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    {t.originalTextLabel}
                  </label>
                  <input
                    type="text"
                    value={seg.originalText}
                    onChange={(e) => onUpdateSegment(seg.id, { originalText: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-xs text-zinc-700 dark:text-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                  />
                </div>

                {/* Direct Timing Steppers & Snap to Playhead */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
                  <div className="flex items-center justify-between gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] px-2 py-1">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">{t.startLabel}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateSegment(seg.id, {
                            startTime: Math.max(0, Math.round((seg.startTime - 0.1) * 100) / 100),
                          });
                        }}
                        className="min-h-[34px] px-2 rounded text-xs font-mono-tabular hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                      >
                        -0.1
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateSegment(seg.id, {
                            startTime: Math.min(seg.endTime - 0.2, Math.round((seg.startTime + 0.1) * 100) / 100),
                          });
                        }}
                        className="min-h-[34px] px-2 rounded text-xs font-mono-tabular hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                      >
                        +0.1
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (currentTime < seg.endTime - 0.2) {
                            onUpdateSegment(seg.id, { startTime: Math.round(currentTime * 100) / 100 });
                          }
                        }}
                        className="min-h-[34px] px-2 rounded bg-zinc-200 dark:bg-zinc-800 text-[11px] font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 transition whitespace-nowrap"
                      >
                        {t.setStartHere}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] px-2 py-1">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">{t.endLabel}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateSegment(seg.id, {
                            endTime: Math.max(seg.startTime + 0.2, Math.round((seg.endTime - 0.1) * 100) / 100),
                          });
                        }}
                        className="min-h-[34px] px-2 rounded text-xs font-mono-tabular hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                      >
                        -0.1
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateSegment(seg.id, {
                            endTime: Math.min(duration, Math.round((seg.endTime + 0.1) * 100) / 100),
                          });
                        }}
                        className="min-h-[34px] px-2 rounded text-xs font-mono-tabular hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                      >
                        +0.1
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (currentTime > seg.startTime + 0.2) {
                            onUpdateSegment(seg.id, { endTime: Math.round(currentTime * 100) / 100 });
                          }
                        }}
                        className="min-h-[34px] px-2 rounded bg-zinc-200 dark:bg-zinc-800 text-[11px] font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 transition whitespace-nowrap"
                      >
                        {t.setEndHere}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Move / Split / Merge Action Strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveSegmentInTime(seg.id, -0.25);
                    }}
                    className="min-h-[36px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition flex items-center gap-1 whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    {t.moveEarlier}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveSegmentInTime(seg.id, 0.25);
                    }}
                    className="min-h-[36px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition flex items-center gap-1 whitespace-nowrap"
                  >
                    {t.moveLater}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSplitSegment(seg.id);
                    }}
                    className="min-h-[36px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition flex items-center gap-1 whitespace-nowrap"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    {isPlayheadInside ? t.splitAtPlayhead : t.splitMidpoint}
                  </button>
                  {idx < segments.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMergeWithNext(seg.id);
                      }}
                      className="min-h-[36px] px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition flex items-center gap-1 whitespace-nowrap"
                    >
                      <Combine className="w-3.5 h-3.5" />
                      {t.mergeNext}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
