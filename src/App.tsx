import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { DriveDashboardDrawer } from './components/DriveDashboardDrawer';
import { Gallery3DViewport } from './components/Gallery3DViewport';
import { TopBar } from './components/TopBar';
import { WorkInspectorModal } from './components/WorkInspectorModal';
import { filterWorks, getDistinctTopics } from './gallery/layout';
import { SEED_GALLERY_WORKS } from './gallery/seedWorks';
import { GalleryWork, SpatialLayoutMode, WORK_TYPE_META, WorkType } from './gallery/types';
import { deleteDriveFile } from './services/driveService';

export default function App() {
  const [works, setWorks] = useState<GalleryWork[]>(SEED_GALLERY_WORKS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<WorkType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [layoutMode, setLayoutMode] = useState<SpatialLayoutMode>('constellation');
  const [dockCollapsed, setDockCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const [inspectedWork, setInspectedWork] = useState<GalleryWork | null>(null);
  const [focusedWorkId, setFocusedWorkId] = useState<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    work: GalleryWork;
    x: number;
    y: number;
  } | null>(null);
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [dashboardOpen, setDashboardOpen] = useState(false);

  // Load public gallery catalog immediately (zero code / zero login required)
  useEffect(() => {
    let active = true;
    fetch('/api/gallery')
      .then((res) => {
        if (!res.ok) throw new Error('שגיאה בטעינת הגלריה');
        return res.json();
      })
      .then((data) => {
        if (active && Array.isArray(data?.works)) {
          setWorks(data.works);
        }
      })
      .catch((err) => {
        if (active) {
          console.warn('Using local curated gallery fallback:', err);
          setLoadError(null); // Fallback works seamlessly loaded
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcuts: H toggles HUD dock, Escape closes overlays/resets focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H' || e.key === 'י') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (inspectedWork) {
          setInspectedWork(null);
        } else if (dashboardOpen) {
          setDashboardOpen(false);
        } else {
          setFocusedWorkId(null);
          setCameraResetNonce((n) => n + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedWork, dashboardOpen]);

  const topics = useMemo(() => getDistinctTopics(works), [works]);

  const filteredWorks = useMemo(
    () => filterWorks(works, { topic: selectedTopic, type: selectedType, searchQuery }),
    [works, selectedTopic, selectedType, searchQuery]
  );

  const handleSelectWork = useCallback((work: GalleryWork) => {
    setFocusedWorkId(work.id);
    setInspectedWork(work);
    setHoveredInfo(null);
  }, []);

  const handleHoverWork = useCallback(
    (work: GalleryWork | null, pos?: { x: number; y: number }) => {
      if (!work || !pos) {
        setHoveredInfo(null);
      } else {
        setHoveredInfo({ work, x: pos.x, y: pos.y });
      }
    },
    []
  );

  const handleResetView = useCallback(() => {
    setSelectedTopic('ALL');
    setSelectedType('ALL');
    setSearchQuery('');
    setFocusedWorkId(null);
    setCameraResetNonce((n) => n + 1);
  }, []);

  const handleSelectTopic = useCallback((topic: string) => {
    setSelectedTopic(topic);
    setFocusedWorkId(null);
    if (topic !== 'ALL') {
      setLayoutMode('constellation');
    }
  }, []);

  const handlePublishWorks = useCallback(async (newWorks: GalleryWork[]) => {
    const res = await fetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ works: newWorks }),
    });
    if (!res.ok) throw new Error('שגיאה בפרסום העבודה לגלריה');
    const data = await res.json();
    if (Array.isArray(data?.works)) {
      setWorks(data.works);
    }
  }, []);

  const handleRemoveFromGallery = useCallback(async (workId: string) => {
    const res = await fetch(`/api/gallery/${encodeURIComponent(workId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.works)) setWorks(data.works);
    } else {
      setWorks((prev) => prev.filter((w) => w.id !== workId));
    }
  }, []);

  const handleDeleteFromDriveAndGallery = useCallback(
    async (work: GalleryWork, token: string) => {
      if (work.driveFileId) {
        await deleteDriveFile(token, work.driveFileId);
      }
      await handleRemoveFromGallery(work.id);
    },
    [handleRemoveFromGallery]
  );

  const handleCycleInspected = useCallback(
    (dir: -1 | 1) => {
      if (!inspectedWork || filteredWorks.length < 2) return;
      const idx = filteredWorks.findIndex((w) => w.id === inspectedWork.id);
      if (idx < 0) return;
      const nextIdx = (idx + dir + filteredWorks.length) % filteredWorks.length;
      const nextWork = filteredWorks[nextIdx];
      setInspectedWork(nextWork);
      setFocusedWorkId(nextWork.id);
    },
    [inspectedWork, filteredWorks]
  );

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#090B10] text-white"
      data-gallery-count={filteredWorks.length}
      data-layout-mode={layoutMode}
    >
      {/* Full-viewport 3D Gallery Scene */}
      <main className="absolute inset-0">
        <Gallery3DViewport
          works={filteredWorks}
          layoutMode={layoutMode}
          selectedTopic={selectedTopic}
          selectedWorkId={focusedWorkId}
          cameraResetNonce={cameraResetNonce}
          onSelectWork={handleSelectWork}
          onHoverWork={handleHoverWork}
        />
      </main>

      {/* Top Navigation Bar */}
      <TopBar
        layoutMode={layoutMode}
        onChangeLayout={(m) => {
          setLayoutMode(m);
          setFocusedWorkId(null);
        }}
        onResetOverview={handleResetView}
        onOpenDashboard={() => setDashboardOpen(true)}
      />

      {/* Empty Filter State */}
      {!isLoading && filteredWorks.length === 0 && (
        <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 z-10 flex justify-center pointer-events-none px-4">
          <div className="pointer-events-auto rounded-xl bg-[#10141E]/95 border border-white/15 px-6 py-5 text-center max-w-sm shadow-2xl">
            <h2 className="text-base font-semibold text-white mb-1.5">אין עבודות תואמות לסינון</h2>
            <p className="text-xs text-slate-400 mb-4">
              נסה לבחור נושא או סוג קובץ אחר, או להעלות עבודה חדשה דרך הדשבורד.
            </p>
            <button
              type="button"
              onClick={handleResetView}
              className="px-4 py-2 text-xs font-semibold text-[#090B10] bg-[#E5A93C] hover:bg-[#eeb955] rounded-lg transition-colors cursor-pointer"
            >
              הצג את כל העבודות
            </button>
          </div>
        </div>
      )}

      {/* Load error notice if needed */}
      {loadError && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 rounded-lg bg-red-950/90 border border-red-500/30 px-4 py-2 text-xs text-red-200">
          {loadError}
        </div>
      )}

      {/* Hover Work Tooltip (follows pointer cleanly without clutter) */}
      {hoveredInfo && !inspectedWork && !dashboardOpen && (
        <div
          className="fixed z-20 pointer-events-none rounded-lg bg-[#10141E]/95 border border-white/15 px-3 py-2 shadow-xl max-w-[240px]"
          style={{
            left: Math.min(window.innerWidth - 260, hoveredInfo.x + 14),
            top: Math.max(70, hoveredInfo.y - 16),
          }}
        >
          <p className="text-xs font-semibold text-white truncate">{hoveredInfo.work.title}</p>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">
            <span style={{ color: WORK_TYPE_META[hoveredInfo.work.type].accentHex }}>
              {WORK_TYPE_META[hoveredInfo.work.type].shortLabel}
            </span>
            {' · '}
            {hoveredInfo.work.topic}
          </p>
        </div>
      )}

      {/* Focused Work Quick-Open Trigger */}
      {focusedWorkId && !inspectedWork && !dashboardOpen && (
        (() => {
          const fw = works.find((w) => w.id === focusedWorkId);
          if (!fw) return null;
          return (
            <div className="fixed top-18 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg bg-[#10141E]/95 border border-[#E5A93C]/40 px-4 py-2 shadow-xl">
              <span className="text-xs font-medium text-white truncate max-w-[200px]">{fw.title}</span>
              <button
                type="button"
                onClick={() => setInspectedWork(fw)}
                className="px-3 py-1 text-xs font-semibold text-[#090B10] bg-[#E5A93C] hover:bg-[#eeb955] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                פרטי יצירה
              </button>
            </div>
          );
        })()
      )}

      {/* Collapsible Bottom Control Dock */}
      <BottomDock
        topics={topics}
        selectedTopic={selectedTopic}
        selectedType={selectedType}
        layoutMode={layoutMode}
        searchQuery={searchQuery}
        visibleCount={filteredWorks.length}
        totalCount={works.length}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        onSelectTopic={handleSelectTopic}
        onSelectType={setSelectedType}
        onChangeLayout={setLayoutMode}
        onChangeSearch={setSearchQuery}
        onResetView={handleResetView}
      />

      {/* Work Detail Inspection Modal */}
      <WorkInspectorModal
        work={inspectedWork}
        onClose={() => setInspectedWork(null)}
        onPrev={() => handleCycleInspected(-1)}
        onNext={() => handleCycleInspected(1)}
        canNavigate={filteredWorks.length > 1}
      />

      {/* Direct Upload & Google Drive Dedicated Folder Dashboard */}
      <DriveDashboardDrawer
        open={dashboardOpen}
        works={works}
        topics={topics}
        onClose={() => setDashboardOpen(false)}
        onPublishWorks={handlePublishWorks}
        onRemoveFromGallery={handleRemoveFromGallery}
        onDeleteFromDriveAndGallery={handleDeleteFromDriveAndGallery}
        onFocusWorkIn3D={(w) => {
          setSelectedTopic('ALL');
          setSelectedType('ALL');
          setFocusedWorkId(w.id);
        }}
      />
    </div>
  );
}
