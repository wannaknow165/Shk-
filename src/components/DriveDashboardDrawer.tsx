import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  FolderCheck,
  FolderInput,
  LogOut,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { extractDriveFolderId } from '../gallery/layout';
import { GalleryWork, WORK_TYPE_META } from '../gallery/types';
import { extractFilesFromZip, isZipFile } from '../gallery/zipUtils';
import {
  DEFAULT_PROJECT_FOLDER_NAME,
  DriveFolderInfo,
  ensureProjectFolder,
  getFolderInfo,
  listProjectFolderWorks,
  uploadFileToProjectFolder,
} from '../services/driveService';
import { getAccessToken, googleSignIn, initAuth, logoutGoogle } from '../services/googleAuth';
import { ConfirmDialog } from './ConfirmDialog';

interface DriveDashboardDrawerProps {
  open: boolean;
  works: GalleryWork[];
  topics: string[];
  onClose: () => void;
  onPublishWorks: (newWorks: GalleryWork[]) => Promise<void>;
  onRemoveFromGallery: (workId: string) => Promise<void>;
  onDeleteFromDriveAndGallery: (work: GalleryWork, accessToken: string) => Promise<void>;
  onFocusWorkIn3D: (work: GalleryWork) => void;
}

export function DriveDashboardDrawer({
  open,
  works,
  topics,
  onClose,
  onPublishWorks,
  onRemoveFromGallery,
  onDeleteFromDriveAndGallery,
  onFocusWorkIn3D,
}: DriveDashboardDrawerProps) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [projectFolder, setProjectFolder] = useState<DriveFolderInfo | null>(null);
  const [customFolderInput, setCustomFolderInput] = useState('');
  const [subfolders, setSubfolders] = useState<DriveFolderInfo[]>([]);
  const [uploadTopic, setUploadTopic] = useState(topics[0] || 'רובוטיקה ומכניקה');
  const [newTopicName, setNewTopicName] = useState('');
  const [makePublicForVisitors, setMakePublicForVisitors] = useState(true);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pendingDeleteWork, setPendingDeleteWork] = useState<GalleryWork | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
      },
      () => {
        setAccessToken(null);
      }
    );
    return unsub;
  }, []);

  const syncFolderNow = async (token: string, folderId: string) => {
    setIsSyncing(true);
    setErrorMessage(null);
    try {
      const { works: driveWorks, subfolders: foundFolders } = await listProjectFolderWorks(
        token,
        folderId
      );
      setSubfolders(foundFolders);
      if (driveWorks.length > 0) {
        await onPublishWorks(driveWorks);
        setStatusMessage(`סונכרנו ${driveWorks.length} עבודות מתיקיית הפרויקט ישירות לגלריה.`);
      } else {
        setStatusMessage('תיקיית הפרויקט מחוברת ונקייה — גרור קבצים להעלאה ראשונה.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'שגיאה בסנכרון מול Google Drive');
    } finally {
      setIsSyncing(false);
    }
  };

  // Auto-sync dedicated project folder every 25s while drawer is open and connected
  useEffect(() => {
    if (!open || !autoSyncEnabled || !accessToken || !projectFolder) return;
    const timer = window.setInterval(() => {
      syncFolderNow(accessToken, projectFolder.id);
    }, 25000);
    return () => window.clearInterval(timer);
  }, [open, autoSyncEnabled, accessToken, projectFolder]);

  const handleGoogleConnect = async () => {
    setIsSigningIn(true);
    setErrorMessage(null);
    try {
      const { user: signedUser, accessToken: token } = await googleSignIn();
      setUser(signedUser);
      setAccessToken(token);

      const folder = await ensureProjectFolder(token, DEFAULT_PROJECT_FOLDER_NAME);
      setProjectFolder(folder);
      await syncFolderNow(token, folder.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'ההתחברות ל-Google Drive בוטלה או נכשלה');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLockToCustomFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = accessToken || getAccessToken();
    if (!token) return;
    const folderId = extractDriveFolderId(customFolderInput);
    if (!folderId) {
      setErrorMessage('נא להזין קישור תקין לתיקיית Google Drive או מזהה תיקייה.');
      return;
    }

    setErrorMessage(null);
    setIsSyncing(true);
    try {
      const info = await getFolderInfo(token, folderId);
      setProjectFolder(info);
      setCustomFolderInput('');
      await syncFolderNow(token, info.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'לא ניתן לגשת לתיקייה שצוינה');
      setIsSyncing(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const token = accessToken || getAccessToken();
    if (!token || !projectFolder) {
      setErrorMessage('יש להתחבר ל-Google Drive תחילה כדי להעלות קבצים.');
      return;
    }

    const activeTopic = newTopicName.trim() || uploadTopic || 'כללי';
    const allowZipSubfolders = !newTopicName.trim();
    setIsUploading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setUploadProgress(null);

    try {
      const uploadQueue: Array<{ file: File; topic: string }> = [];

      for (const file of Array.from(fileList)) {
        if (isZipFile(file)) {
          setStatusMessage(`מחלץ קבצים מתוך ${file.name}...`);
          const extracted = await extractFilesFromZip(file, activeTopic, allowZipSubfolders);
          if (extracted.length === 0) {
            throw new Error(`הארכיון ${file.name} אינו מכיל קבצים תקינים להעלאה.`);
          }
          for (const entry of extracted) {
            uploadQueue.push({ file: entry.file, topic: entry.suggestedTopic });
          }
        } else {
          uploadQueue.push({ file, topic: activeTopic });
        }
      }

      const uploadedWorks: GalleryWork[] = [];
      for (let i = 0; i < uploadQueue.length; i++) {
        const item = uploadQueue[i];
        setUploadProgress({
          current: i + 1,
          total: uploadQueue.length,
          currentName: item.file.name,
        });
        const work = await uploadFileToProjectFolder(
          token,
          item.file,
          projectFolder.id,
          item.topic,
          makePublicForVisitors
        );
        uploadedWorks.push(work);
      }

      await onPublishWorks(uploadedWorks);
      await syncFolderNow(token, projectFolder.id);
      setNewTopicName('');
      setUploadTopic(activeTopic);
      setStatusMessage(
        `${uploadedWorks.length} קבצים הוכנסו ישירות לתיקיית Google Drive וסונכרנו לגלריה התלת-ממדית.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'שגיאה בהעלאת הקבצים ל-Google Drive');
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  if (!open) return null;

  const availableTopicChoices = Array.from(
    new Set([...topics, ...subfolders.map((sf) => sf.name), 'לקוח חדש'])
  );

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/65 flex justify-start"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drive-dashboard-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <aside className="w-full max-w-lg h-full bg-[#0E121B] border-l border-white/12 shadow-2xl flex flex-col text-right">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
            <div>
              <h2 id="drive-dashboard-title" className="font-display text-lg font-bold text-white">
                העלאה ישירה ו-Google Drive
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                הגלריה פתוחה לכולם ללא קוד · חיבור Drive מוגבל לתיקיית הפרויקט בלבד
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור דשבורד העלאה"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto gallery-scroll p-6 flex flex-col gap-6">
            {/* Connection / Auth Section */}
            {!accessToken ? (
              <section className="rounded-xl bg-[#141925] border border-white/10 p-5 flex flex-col gap-4">
                <div>
                  <h3 className="text-base font-semibold text-white mb-1">
                    חיבור חד-פעמי לתיקיית הפרויקט
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    לאחר התחברות, המערכת תיצור תיקייה ייעודית אחת בשם{' '}
                    <span className="text-white font-medium">{DEFAULT_PROJECT_FOLDER_NAME}</span>{' '}
                    (או תיקייה שתקשר), ותציג אך ורק קבצים מתוכה בלי לגעת בקבצים האישיים שלך.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleConnect}
                  disabled={isSigningIn}
                  className="gsi-material-button w-full"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'מתחבר ל-Google...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </section>
            ) : (
              <>
                {/* Connected Account & Dedicated Project Folder */}
                <section className="rounded-xl bg-[#141925] border border-white/10 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FolderCheck className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {projectFolder?.name || DEFAULT_PROJECT_FOLDER_NAME}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          מחובר: {user?.email || 'חשבון Google'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await logoutGoogle();
                        setAccessToken(null);
                        setProjectFolder(null);
                      }}
                      title="התנתק מחשבון Google"
                      className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Direct Drag & Drop Upload to Google Drive */}
                  <div className="pt-3 border-t border-white/10 flex flex-col gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="upload-topic-select"
                          className="block text-xs text-slate-400 mb-1"
                        >
                          תיקיית נושא / לקוח
                        </label>
                        <select
                          id="upload-topic-select"
                          value={uploadTopic}
                          onChange={(e) => setUploadTopic(e.target.value)}
                          className="w-full bg-[#0E121B] border border-white/12 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E5A93C]"
                        >
                          {availableTopicChoices.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="new-topic-input"
                          className="block text-xs text-slate-400 mb-1"
                        >
                          או שם נושא / לקוח חדש
                        </label>
                        <input
                          id="new-topic-input"
                          type="text"
                          value={newTopicName}
                          onChange={(e) => setNewTopicName(e.target.value)}
                          placeholder="למשל: לקוח ד׳ — מיתוג"
                          className="w-full bg-[#0E121B] border border-white/12 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5A93C]"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={makePublicForVisitors}
                        onChange={(e) => setMakePublicForVisitors(e.target.checked)}
                        className="rounded border-white/20 bg-[#0E121B] accent-[#E5A93C]"
                      />
                      <span>אפשר צפייה ציבורית בגלריה ללא קוד לכל מבקר</span>
                    </label>

                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        handleUploadFiles(e.dataTransfer.files);
                      }}
                      className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                        dragOver
                          ? 'border-[#E5A93C] bg-[#E5A93C]/10'
                          : 'border-white/15 bg-[#0B0E15] hover:border-white/30'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="video/*,image/*,audio/*,.pdf,.zip,.glb,.gltf,.obj,.stl"
                        onChange={(e) => handleUploadFiles(e.target.files)}
                        className="sr-only"
                        id="drive-direct-upload-input"
                      />
                      <UploadCloud
                        className="w-8 h-8 text-[#E5A93C] mx-auto mb-2"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-semibold text-white mb-1">
                        {isUploading
                          ? 'מחלץ ומעלה ישירות לתיקיית Drive...'
                          : 'גרור קובץ ZIP של וידאוים או קבצים לכאן'}
                      </p>
                      <p className="text-xs text-slate-400 mb-3">
                        תומך בחילוץ אוטומטי של קובצי ZIP (וידאו, תמונות, תלת-ממד ומסמכים) ישירות לתיקייה ולסנכרון
                      </p>
                      {isUploading && uploadProgress && (
                        <div className="mb-3 text-right">
                          <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                            <span className="truncate max-w-[240px]">{uploadProgress.currentName}</span>
                            <span className="font-mono-tabular">
                              {uploadProgress.current} / {uploadProgress.total}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-[#E5A93C] transition-all duration-200"
                              style={{
                                width: `${Math.round(
                                  (uploadProgress.current / uploadProgress.total) * 100
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                      <label
                        htmlFor="drive-direct-upload-input"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#090B10] bg-[#E5A93C] hover:bg-[#eeb955] rounded-lg transition-colors cursor-pointer"
                      >
                        בחר ZIP או קבצים מהמכשיר
                      </label>
                    </div>
                  </div>

                  {/* Sync & Folder Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={isSyncing || !projectFolder}
                      onClick={() =>
                        projectFolder && syncFolderNow(accessToken, projectFolder.id)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/8 hover:bg-white/15 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>סנכרן מתיקיית Drive</span>
                    </button>

                    <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSyncEnabled}
                        onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                        className="accent-[#E5A93C]"
                      />
                      <span>סנכרון אוטומטי</span>
                    </label>
                  </div>

                  <form
                    onSubmit={handleLockToCustomFolder}
                    className="flex items-center gap-2 pt-2 border-t border-white/10"
                  >
                    <input
                      type="text"
                      value={customFolderInput}
                      onChange={(e) => setCustomFolderInput(e.target.value)}
                      placeholder="החלף תיקייה: הדבק קישור תיקיית Drive..."
                      className="flex-1 bg-[#0E121B] border border-white/12 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5A93C]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FolderInput className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>נעל תיקייה</span>
                    </button>
                  </form>
                </section>
              </>
            )}

            {statusMessage && (
              <div className="flex items-start gap-2 rounded-lg bg-emerald-950/60 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="rounded-lg bg-red-950/60 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200">
                {errorMessage}
              </div>
            )}

            {/* Works Catalog List */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  עבודות בגלריה ({works.length})
                </h3>
                <span className="text-xs text-slate-400">לחיצה ממקדת את המצלמה</span>
              </div>

              <div className="flex flex-col gap-2">
                {works.map((w) => {
                  const meta = WORK_TYPE_META[w.type];
                  return (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#141925] border border-white/8 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{w.title}</p>
                        <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                          <span style={{ color: meta.accentHex }}>{meta.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{w.topic}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {w.source === 'drive' ? 'Drive' : 'תערוכה'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onFocusWorkIn3D(w);
                            onClose();
                          }}
                          aria-label={`מקד על ${w.title}`}
                          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteWork(w)}
                          aria-label={`הסר את ${w.title}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteWork)}
        title="אישור הסרת עבודה"
        description={
          pendingDeleteWork?.driveFileId && accessToken
            ? `האם להסיר את "${pendingDeleteWork.title}" רק מתצוגת הגלריה, או למחוק גם את הקובץ המקורי מ-Google Drive?`
            : `האם להסיר את "${pendingDeleteWork?.title}" מתצוגת הגלריה?`
        }
        confirmLabel={
          pendingDeleteWork?.driveFileId && accessToken
            ? 'מחק מ-Google Drive ומהגלריה'
            : 'הסר מהגלריה'
        }
        onCancel={() => setPendingDeleteWork(null)}
        onConfirm={async () => {
          const target = pendingDeleteWork;
          setPendingDeleteWork(null);
          if (!target) return;
          if (target.driveFileId && accessToken) {
            await onDeleteFromDriveAndGallery(target, accessToken);
          } else {
            await onRemoveFromGallery(target.id);
          }
        }}
      />
    </>
  );
}
