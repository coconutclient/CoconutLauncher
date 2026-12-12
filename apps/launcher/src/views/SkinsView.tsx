import {
  ArrowDownToLine,
  Check,
  Link2,
  PencilLine,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UploadCloud,
  User,
  Wifi,
  X
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { SlideConfirm } from '../components/SlideConfirm';
import { renderSkinPoseThumbnail, SkinViewer3D } from '../components/SkinViewer3D';
import { playClick } from '../utils/uiSounds';

interface SavedSkin {
  id: string;
  name: string;
  variant: 'classic' | 'slim';
  fileName: string;
  isActive: boolean;
  createdAt: number;
  dataUrl: string;
}

interface QuickJoinEntry {
  name: string;
  address: string;
  online: boolean;
  playersOnline: number;
  playersMax: number;
  icon?: string;
}

interface SkinsViewProps {
  username: string;
  activeSkinUrl?: string;
  activeCapeUrl?: string;
  onSelectSkin: (skinUrl: string) => void;
  onQuickLaunch?: (serverAddress: string) => void;
}

export function SkinsView({
  username,
  activeSkinUrl,
  activeCapeUrl,
  onSelectSkin,
  onQuickLaunch
}: SkinsViewProps) {
  const [skins, setSkins] = useState<SavedSkin[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importName, setImportName] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [draftSkin, setDraftSkin] = useState<{
    name: string;
    dataUrl: string;
    variant: 'classic' | 'slim';
  } | null>(null);
  const [servers, setServers] = useState<QuickJoinEntry[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const hydrateFromList = useCallback(
    async (list: SavedSkin[]) => {
      setSkins(list);
      const active = list.find((s) => s.isActive) ?? list[0];
      if (active) {
        setSelectedId((prev) => (prev && list.some((s) => s.id === prev) ? prev : active.id));
        if (active.isActive) onSelectSkin(active.dataUrl);
      }
      for (const s of list) {
        const key = `${s.id}:${s.variant}`;
        void renderSkinPoseThumbnail(s.dataUrl, s.variant === 'slim' ? 'slim' : 'default').then(
          (url) => {
            setThumbs((prev) => (prev[key] === url ? prev : { ...prev, [key]: url }));
          }
        );
      }
    },
    [onSelectSkin]
  );

  useEffect(() => {
    void window.coconut.skins.list().then(hydrateFromList);
    void window.coconut.servers.quickJoin().then(setServers);
  }, [hydrateFromList]);

  const filteredSkins = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return skins;
    return skins.filter((s) => s.name.toLowerCase().includes(q));
  }, [skins, search]);

  const previewSkin = useMemo(
    () => skins.find((s) => s.id === selectedId) ?? skins.find((s) => s.isActive) ?? skins[0] ?? null,
    [skins, selectedId]
  );

  const openAddModal = () => {
    setImportError(null);
    setImportName('');
    setDraftSkin(null);
    setAddModalOpen(true);
  };

  const readPngFileToDraft = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftSkin({
          name: file.name.replace(/\.png$/i, '') || `skin_${Date.now().toString(36)}`,
          dataUrl: reader.result,
          variant: 'classic'
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadDraftFromQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = importName.trim();
    if (!q) return;
    playClick();
    setImportBusy(true);
    setImportError(null);
    try {
      const targetUrl = /^https?:\/\//i.test(q)
        ? q
        : `https://mc-heads.net/skin/${encodeURIComponent(q)}`;
      const resp = await fetch(targetUrl);
      if (!resp.ok) throw new Error(`Skin "${q}" nicht gefunden (${resp.status})`);
      const blob = await resp.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Lesefehler'));
        reader.onerror = () => reject(new Error('Lesefehler'));
        reader.readAsDataURL(blob);
      });
      setDraftSkin({
        name: /^https?:\/\//i.test(q) ? `skin_${Date.now().toString(36)}` : q,
        dataUrl,
        variant: 'classic'
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setImportBusy(false);
    }
  };

  const handleSaveDraftSkin = async () => {
    if (!draftSkin) return;
    playClick();
    setImportBusy(true);
    try {
      const updated = await window.coconut.skins.importDataUrl(
        draftSkin.name.trim() || `skin_${Date.now().toString(36)}`,
        draftSkin.dataUrl,
        draftSkin.variant
      );
      await hydrateFromList(updated);
      if (updated[0]) setSelectedId(updated[0].id);
      setAddModalOpen(false);
      setDraftSkin(null);
    } finally {
      setImportBusy(false);
    }
  };

  const handleApply = async (id: string) => {
    playClick();
    const updated = await window.coconut.skins.apply(id);
    await hydrateFromList(updated);
    const target = updated.find((s: SavedSkin) => s.id === id);
    if (target) onSelectSkin(target.dataUrl);
  };

  const handleToggleVariant = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    playClick();
    const updated = await window.coconut.skins.toggleVariant(id);
    await hydrateFromList(updated);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    playClick();
    const updated = await window.coconut.skins.delete(id);
    await hydrateFromList(updated);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.name.toLowerCase().endsWith('.png')
    );
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          const updated = await window.coconut.skins.importDataUrl(
            file.name.replace(/\.png$/i, ''),
            reader.result
          );
          await hydrateFromList(updated);
          if (updated[0]) setSelectedId(updated[0].id);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
      className="relative flex h-full w-full gap-5 px-6 pb-4 pt-3"
    >
      {/* Left/Main: Search + Add Skin + 3D Pose Grid */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="apple-glass flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-2">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search skins..."
              className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
            />
          </div>

          <button
            onClick={() => {
              playClick();
              openAddModal();
            }}
            className="apple-glass flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Skin</span>
          </button>
        </div>

        <div
          className={`grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4 ${
            dragActive ? 'rounded-2xl ring-2 ring-sky-400/70' : ''
          }`}
        >
          {/* Add New Skin Card (Apple Liquid Glass) */}
          <button
            onClick={() => {
              playClick();
              openAddModal();
            }}
            className="apple-glass group flex h-[186px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 p-4 text-center transition hover:border-white/35 hover:bg-white/[0.08]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition group-hover:scale-105 group-hover:bg-white/20">
              <Plus className="h-5 w-5" />
            </div>
            <div className="mt-1 text-xs font-bold text-white">Add New Skin</div>
            <div className="text-[10px] leading-tight text-slate-400">
              PNG, Username oder URL
            </div>
          </button>

          {filteredSkins.map((skin) => {
            const isSelected = previewSkin?.id === skin.id;
            const thumbKey = `${skin.id}:${skin.variant}`;
            const thumbUrl = thumbs[thumbKey];

            return (
              <div
                key={skin.id}
                onClick={() => {
                  playClick();
                  setSelectedId(skin.id);
                }}
                role="button"
                tabIndex={0}
                className={`apple-glass group relative flex h-[186px] cursor-pointer flex-col items-center justify-between rounded-2xl p-3 transition ${
                  isSelected
                    ? 'ring-2 ring-sky-400/80 bg-white/[0.11]'
                    : 'hover:bg-white/[0.08]'
                }`}
              >
                {skin.isActive && (
                  <span
                    title="Aktiv"
                    className="absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow"
                  >
                    <Check className="h-3 w-3 stroke-[2.5]" />
                  </span>
                )}

                <button
                  onClick={(e) => void handleDelete(skin.id, e)}
                  title="Skin löschen"
                  className="absolute right-2.5 top-2.5 rounded-full bg-black/40 p-1.5 text-slate-400 opacity-0 transition hover:bg-rose-500/80 hover:text-white group-hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>

                <div className="flex flex-1 items-center justify-center overflow-hidden">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={skin.name}
                      className="h-[116px] w-auto object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)] transition group-hover:scale-105"
                    />
                  ) : (
                    <div className="h-20 w-14 animate-pulse rounded-lg bg-white/5" />
                  )}
                </div>

                <div className="w-full text-center">
                  <div className="truncate text-xs font-bold text-white">{skin.name}</div>
                  <button
                    onClick={(e) => void handleToggleVariant(skin.id, e)}
                    title="Classic / Slim wechseln"
                    className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:bg-white/15 hover:text-white"
                  >
                    <span>{skin.variant === 'slim' ? 'Slim' : 'Classic'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Sidebar: Unified NoRisk-style Card (3D Stage + Apply + Quick Join) */}
      <div className="apple-glass flex w-80 shrink-0 flex-col overflow-hidden rounded-2xl p-3.5">
        {/* Inset 3D Stage */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#080b12]/60 shadow-inner">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(120, 175, 255, 0.14), rgba(10, 14, 24, 0.25) 68%)'
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-1/2 h-4 w-28 -translate-x-1/2 rounded-full bg-black/65 blur-md"
          />

          {/* Subtle floating Classic/Slim pill inside stage top-right */}
          {previewSkin && (
            <div className="absolute right-2.5 top-2.5 z-20">
              <button
                onClick={() => void handleToggleVariant(previewSkin.id)}
                className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200 backdrop-blur-md transition hover:bg-white/15"
              >
                {previewSkin.variant === 'slim' ? 'Slim' : 'Classic'}
              </button>
            </div>
          )}

          <div className="pt-2">
            <SkinViewer3D
              username={previewSkin?.name ?? username}
              skinUrl={previewSkin?.dataUrl ?? activeSkinUrl}
              capeUrl={activeCapeUrl}
              model={previewSkin?.variant === 'slim' ? 'slim' : 'default'}
              animation="idle"
              width={260}
              height={260}
              showNametag={false}
            />
          </div>
        </div>

        {/* Slide-to-Apply Button */}
        <SlideConfirm
          label="Slide to apply"
          doneLabel="Applied"
          applied={Boolean(previewSkin?.isActive)}
          disabled={!previewSkin}
          width={292}
          onConfirm={() => {
            if (previewSkin) return handleApply(previewSkin.id);
          }}
        />

        {/* Quick Join Section */}
        <div className="mt-3.5 border-t border-white/10 pt-3">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[11px] font-bold tracking-wide text-slate-200">
              Quick Join
            </span>
            <Wifi className="h-3.5 w-3.5 text-emerald-400" />
          </div>

          <div className="flex max-h-[144px] flex-col gap-0.5 overflow-y-auto pr-0.5">
            {servers.map((srv) => (
              <button
                key={srv.address}
                onClick={() => {
                  playClick();
                  onQuickLaunch?.(srv.address);
                }}
                className="flex items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/10"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {srv.icon ? (
                    <img
                      src={srv.icon}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded-md object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-[10px] font-bold text-white">
                      {srv.address.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="truncate text-xs font-semibold text-white">{srv.address}</span>
                </div>

                <div className="flex shrink-0 items-center gap-2 text-[10px] font-medium">
                  <span className={srv.online ? 'text-slate-300' : 'text-slate-500'}>
                    {srv.online ? `${srv.playersOnline}/${srv.playersMax}` : 'offline'}
                  </span>
                  <div className="flex items-end gap-[2px]" aria-hidden="true">
                    {[4, 6, 8, 10, 12].map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}px` }}
                        className={`w-[2px] rounded-full ${
                          srv.online ? 'bg-emerald-400' : 'bg-slate-600/70'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Add Skin Modal (Pure Apple Liquid Glass) */}
      {addModalOpen && (
        <div
          onClick={() => setAddModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="apple-glass flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/15 shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <h3 className="text-sm font-bold tracking-tight text-white">Add Skin</h3>
              <button
                onClick={() => setAddModalOpen(false)}
                className="rounded-full bg-white/[0.08] p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body: Left 3D Preview + Right Form/Variant */}
            <div className="grid grid-cols-1 gap-5 p-6 sm:grid-cols-[220px_1fr]">
              {/* Left 3D Preview Box */}
              <div className="relative flex h-[270px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/30 shadow-inner">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-6 left-1/2 h-3.5 w-24 -translate-x-1/2 rounded-full bg-black/65 blur-md"
                />
                <SkinViewer3D
                  username={draftSkin?.name ?? 'Steve'}
                  skinUrl={draftSkin?.dataUrl}
                  model={draftSkin?.variant === 'slim' ? 'slim' : 'default'}
                  animation="idle"
                  width={200}
                  height={230}
                  showNametag={false}
                />
                {!draftSkin && (
                  <span className="pb-2 text-[11px] font-medium text-slate-400">
                    Your skin shows up here
                  </span>
                )}
              </div>

              {/* Right Side */}
              {!draftSkin ? (
                <div className="flex flex-col justify-between gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-200">Skin</label>
                    <form onSubmit={handleLoadDraftFromQuery} className="mt-2 flex gap-2">
                      <div className="flex flex-1 items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3.5 py-2 focus-within:border-white/30">
                        <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <input
                          value={importName}
                          onChange={(e) => setImportName(e.target.value)}
                          placeholder="Username, UUID or URL"
                          className="w-full bg-transparent text-xs text-white placeholder-slate-500 outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={importBusy}
                        className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-200 disabled:opacity-50"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" />
                        <span>{importBusy ? '...' : 'Load'}</span>
                      </button>
                    </form>
                  </div>

                  <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <span className="h-px flex-1 bg-white/10" />
                    <span>or</span>
                    <span className="h-px flex-1 bg-white/10" />
                  </div>

                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = Array.from(e.dataTransfer.files).find((f) =>
                        f.name.toLowerCase().endsWith('.png')
                      );
                      if (file) readPngFileToDraft(file);
                    }}
                    className="group flex flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5 text-center transition hover:border-white/35 hover:bg-white/[0.05]"
                  >
                    <input
                      type="file"
                      accept=".png,image/png"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readPngFileToDraft(f);
                      }}
                    />
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition group-hover:scale-105 group-hover:bg-white/20">
                      <UploadCloud className="h-4 w-4" />
                    </div>
                    <div className="text-xs font-bold text-white">Upload Skin from file</div>
                    <div className="text-[11px] text-slate-400">PNG, 64×64 · Drag & Drop</div>
                  </label>

                  {importError && (
                    <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] text-rose-200">
                      {importError}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                      <input
                        value={draftSkin.name}
                        onChange={(e) =>
                          setDraftSkin((d) => (d ? { ...d, name: e.target.value } : d))
                        }
                        className="w-full bg-transparent text-lg font-extrabold text-white outline-none"
                      />
                      <PencilLine className="h-4 w-4 shrink-0 text-slate-400" />
                    </div>

                    <div className="mt-4">
                      <div className="mb-2 text-xs font-semibold text-slate-300">Skin Variant</div>
                      <div className="grid grid-cols-2 gap-1 rounded-full border border-white/10 bg-white/[0.05] p-1">
                        {(
                          [
                            { id: 'classic', label: 'Classic (Steve)' },
                            { id: 'slim', label: 'Slim (Alex)' }
                          ] as const
                        ).map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              playClick();
                              setDraftSkin((d) => (d ? { ...d, variant: id } : d));
                            }}
                            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition ${
                              draftSkin.variant === id
                                ? 'bg-white text-slate-950 shadow'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            <User className="h-3.5 w-3.5" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setDraftSkin(null);
                    }}
                    className="flex w-fit items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Choose another skin</span>
                  </button>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-white/10 px-6 py-4">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!draftSkin || importBusy}
                onClick={() => void handleSaveDraftSkin()}
                className="flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-slate-200 disabled:opacity-35"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>{importBusy ? 'Saving...' : 'Save Skin'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
