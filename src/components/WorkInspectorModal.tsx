import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Film, Music, Box, Image as ImageIcon, X } from 'lucide-react';
import { GalleryWork, WORK_TYPE_META } from '../gallery/types';

interface WorkInspectorModalProps {
  work: GalleryWork | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  canNavigate: boolean;
}

export function WorkInspectorModal({
  work,
  onClose,
  onPrev,
  onNext,
  canNavigate,
}: WorkInspectorModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [showDriveEmbed, setShowDriveEmbed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setShowDriveEmbed(Boolean(work?.driveFileId && work.type === 'video'));
  }, [work?.id, work?.driveFileId, work?.type]);

  if (!work) return null;

  const meta = WORK_TYPE_META[work.type];
  const formattedDate = new Date(work.createdAt).toLocaleDateString('he-IL');

  const renderFallbackIcon = () => {
    const cls = 'w-14 h-14 text-slate-400';
    switch (work.type) {
      case 'video':
        return <Film className={cls} aria-hidden="true" />;
      case 'audio':
        return <Music className={cls} aria-hidden="true" />;
      case 'model3d':
        return <Box className={cls} aria-hidden="true" />;
      case 'document':
        return <FileText className={cls} aria-hidden="true" />;
      default:
        return <ImageIcon className={cls} aria-hidden="true" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-work-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-xl bg-[#10141E] border border-white/15 overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Media Preview Stage */}
        <div className="lg:col-span-7 bg-[#090B10] flex items-center justify-center min-h-[280px] lg:min-h-[460px] relative">
          {showDriveEmbed && work.driveFileId ? (
            <iframe
              title={`תצוגת ${work.title}`}
              src={`https://drive.google.com/file/d/${encodeURIComponent(work.driveFileId)}/preview`}
              className="w-full h-full min-h-[340px] lg:min-h-[460px] border-0"
              allow="autoplay"
            />
          ) : work.previewUrl && !imgFailed ? (
            <img
              src={work.previewUrl}
              alt={work.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full max-h-[520px] object-contain"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
              {renderFallbackIcon()}
              <div>
                <p className="text-base font-semibold text-white">{work.title}</p>
                <p className="text-xs text-slate-400 mt-1">{meta.label}</p>
              </div>
            </div>
          )}

          {work.driveFileId && (
            <button
              type="button"
              onClick={() => setShowDriveEmbed((v) => !v)}
              className="absolute bottom-3 left-3 px-3 py-1.5 text-xs font-medium bg-[#141925] hover:bg-[#1e2638] text-white border border-white/15 rounded-lg transition-colors cursor-pointer"
            >
              {showDriveEmbed ? 'תצוגה מהירה' : 'פתח תצוגת Drive מלאה'}
            </button>
          )}
        </div>

        {/* Curatorial Details */}
        <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-6 text-right">
          <div>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span style={{ color: meta.accentHex }} className="font-semibold">
                  {meta.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{work.topic}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="סגור חלון פרטים"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h2 id="inspector-work-title" className="font-display text-2xl font-bold text-white mb-3">
              {work.title}
            </h2>

            <p className="text-sm text-slate-300 leading-relaxed mb-6">{work.description}</p>

            <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10 text-xs">
              <div>
                <dt className="text-slate-500 mb-0.5">יוצר / מקור</dt>
                <dd className="text-slate-200 font-medium">{work.author}</dd>
              </div>
              <div>
                <dt className="text-slate-500 mb-0.5">גודל</dt>
                <dd className="text-slate-200 font-mono-tabular">{work.sizeLabel}</dd>
              </div>
              <div>
                <dt className="text-slate-500 mb-0.5">סוג קובץ</dt>
                <dd className="text-slate-200 font-mono-tabular truncate">{work.mimeType}</dd>
              </div>
              <div>
                <dt className="text-slate-500 mb-0.5">תאריך</dt>
                <dd className="text-slate-200 font-mono-tabular">{formattedDate}</dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col gap-3 pt-4 border-t border-white/10">
            {work.driveWebViewLink && (
              <a
                href={work.driveWebViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-semibold text-[#090B10] bg-[#E5A93C] hover:bg-[#eeb955] rounded-lg transition-colors"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>פתח קובץ ב-Google Drive</span>
              </a>
            )}

            {canNavigate && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onPrev}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  <span>היצירה הקודמת</span>
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                >
                  <span>היצירה הבאה</span>
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
