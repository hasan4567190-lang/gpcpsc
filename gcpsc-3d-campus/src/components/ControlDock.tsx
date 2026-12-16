import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Footprints,
  Image as ImageIcon,
  Map as MapIcon,
  Pause,
  Play,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { CAMERA_PRESETS, REFERENCE_PHOTOS, WALK_FLOORS } from '../data/campusData';
import type {
  CameraPresetId,
  CameraTelemetry,
  DockTab,
  Language,
  NavMode,
  ReferencePhoto,
  TimeOfDay,
  WalkCameraView,
  WalkInputState,
} from '../types/campus';
import { MiniMap } from './MiniMap';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  navMode: NavMode;
  onNavModeChange: (mode: NavMode) => void;
  timeOfDay: TimeOfDay;
  onTimeOfDayChange: (tod: TimeOfDay) => void;
  activePreset: CameraPresetId | null;
  onSelectPreset: (id: CameraPresetId) => void;
  autoTour: boolean;
  onToggleAutoTour: () => void;
  walkFloor: number;
  onWalkFloorChange: (floor: number) => void;
  walkView: WalkCameraView;
  onToggleWalkView: () => void;
  onWalkInput: (partial: Partial<WalkInputState>) => void;
  lang: Language;
  onToggleLang: () => void;
  telemetry: CameraTelemetry;
  onMapNavigate: (x: number, z: number) => void;
  onMatchPhoto: (photo: ReferencePhoto) => void;
  dark: boolean;
}

const TIME_OPTIONS: { id: TimeOfDay; bn: string; en: string }[] = [
  { id: 'morning', bn: 'সকাল', en: 'Morning' },
  { id: 'day', bn: 'দুপুর', en: 'Daylight' },
  { id: 'golden', bn: 'বিকাল', en: 'Golden' },
  { id: 'evening', bn: 'সন্ধ্যা', en: 'Evening' },
];

export function ControlDock({
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  navMode,
  onNavModeChange,
  timeOfDay,
  onTimeOfDayChange,
  activePreset,
  onSelectPreset,
  autoTour,
  onToggleAutoTour,
  walkFloor,
  onWalkFloorChange,
  walkView,
  onToggleWalkView,
  onWalkInput,
  lang,
  onToggleLang,
  telemetry,
  onMapNavigate,
  onMatchPhoto,
  dark,
}: ControlDockProps) {
  const [brokenPhotos, setBrokenPhotos] = useState<Record<string, boolean>>({});
  const barPresets = CAMERA_PRESETS.filter((p) => p.showInBar);

  // Solid crisp surfaces (zero backdrop-filter over WebGL for smooth performance on every GPU)
  const panelCls = dark
    ? 'bg-slate-950/95 text-slate-100 border-white/12 shadow-xl'
    : 'bg-white/95 text-slate-900 border-slate-900/12 shadow-lg';
  const dividerCls = dark ? 'border-white/10' : 'border-slate-900/10';
  const segBg = dark ? 'bg-slate-900' : 'bg-slate-100';
  const segActive = dark
    ? 'bg-[#2a5c46] text-white'
    : 'bg-[#1b4332] text-white';
  const segIdle = dark
    ? 'text-slate-300 hover:text-white hover:bg-slate-800/70'
    : 'text-slate-600 hover:text-slate-900 hover:bg-white/80';
  const btnIdle = dark
    ? 'text-slate-200 hover:bg-slate-800'
    : 'text-slate-700 hover:bg-slate-100';

  const holdKey = (key: keyof WalkInputState) => ({
    onPointerDown: () => onWalkInput({ [key]: true }),
    onPointerUp: () => onWalkInput({ [key]: false }),
    onPointerLeave: () => onWalkInput({ [key]: false }),
    onPointerCancel: () => onWalkInput({ [key]: false }),
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3 sm:bottom-5">
      <div
        className={`pointer-events-auto flex w-full max-w-[min(920px,95vw)] flex-col items-center transition-transform duration-200 ease-out ${
          collapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        {/* Top-edge collapse / expand handle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          className={`flex h-8.5 items-center gap-1.5 rounded-t-lg border border-b-0 px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b4332] ${panelCls}`}
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>
            {collapsed
              ? lang === 'bn'
                ? 'কন্ট্রোল দেখান'
                : 'Show controls'
              : lang === 'bn'
                ? 'লুকান'
                : 'Hide'}
          </span>
        </button>

        {/* Unified dock shell */}
        <div className={`w-full rounded-xl border ${panelCls}`}>
          {/* Row 1: Tabs + Primary Mode & Edition Switches */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:flex-nowrap sm:px-4">
            {/* Dock section tabs */}
            <div className={`flex items-center gap-0.5 rounded-lg p-1 ${segBg}`} role="tablist">
              {(
                [
                  { id: 'places', bn: 'স্থান', en: 'Places', Icon: Compass },
                  { id: 'view', bn: 'দৃশ্য', en: 'View', Icon: SlidersHorizontal },
                  { id: 'map', bn: 'ম্যাপ', en: 'Map', Icon: MapIcon },
                  { id: 'photos', bn: 'মূল ছবি', en: 'Photos', Icon: ImageIcon },
                ] as const
              ).map(({ id, bn, en, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onTabChange(id)}
                    className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors sm:px-3 ${
                      active ? segActive : segIdle
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'bn' ? bn : en}</span>
                  </button>
                );
              })}
            </div>

            {/* Right controls: Nav mode, Edition, Auto-Tour */}
            <div className="flex items-center gap-2">
              <div className={`flex items-center gap-0.5 rounded-lg p-1 ${segBg}`}>
                <button
                  type="button"
                  onClick={() => onNavModeChange('orbit')}
                  className={`flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    navMode === 'orbit' ? segActive : segIdle
                  }`}
                >
                  <span>{lang === 'bn' ? 'ড্রোন' : 'Orbit'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavModeChange('walk')}
                  className={`flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    navMode === 'walk' ? segActive : segIdle
                  }`}
                >
                  <Footprints className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'bn' ? 'হাঁটুন' : 'Walk'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleAutoTour}
                className={`flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  autoTour ? segActive : btnIdle
                }`}
              >
                {autoTour ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>
                  {autoTour
                    ? lang === 'bn'
                      ? 'থামান'
                      : 'Pause'
                    : lang === 'bn'
                      ? 'অটো ট্যুর'
                      : 'Tour'}
                </span>
              </button>
            </div>
          </div>

          {/* Row 2: Active Tab Content */}
          <div className={`border-t px-3 py-2.5 sm:px-4 ${dividerCls}`}>
            {activeTab === 'places' && navMode === 'orbit' && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                {barPresets.map((preset) => {
                  const active = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={`h-9 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active ? segActive : btnIdle
                      }`}
                    >
                      {preset.shortLabel[lang]}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'places' && navMode === 'walk' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {WALK_FLOORS.map((floor) => {
                    const active = walkFloor === floor.index;
                    return (
                      <button
                        key={floor.index}
                        type="button"
                        onClick={() => onWalkFloorChange(floor.index)}
                        className={`h-9 rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active ? segActive : btnIdle
                        }`}
                      >
                        {floor.label[lang]}
                      </button>
                    );
                  })}
                </div>

                {/* Camera view switch + compact directional pad + subtle walk hint */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleWalkView}
                    title={lang === 'bn' ? 'ক্যামেরা ভিউ বদলান (V)' : 'Switch camera view (V)'}
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${segBg} ${segIdle}`}
                  >
                    {walkView === 'third' ? (
                      <User className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>
                      {walkView === 'third'
                        ? lang === 'bn'
                          ? '৩য় ব্যক্তি'
                          : '3rd'
                        : lang === 'bn'
                          ? 'নিজের চোখ'
                          : '1st'}
                    </span>
                  </button>
                  <span className={`hidden text-xs lg:inline ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {lang === 'bn'
                      ? 'WASD দিয়ে হাঁটুন ও সিঁড়ি উঠুন · ড্র্যাগ করে ঘোরান'
                      : 'WASD to walk & climb · Drag to look'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={lang === 'bn' ? 'বামে' : 'Move left'}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${btnIdle}`}
                      {...holdKey('left')}
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'bn' ? 'সামনে' : 'Move forward'}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${btnIdle}`}
                      {...holdKey('forward')}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'bn' ? 'পেছনে' : 'Move backward'}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${btnIdle}`}
                      {...holdKey('backward')}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'bn' ? 'ডানে' : 'Move right'}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${btnIdle}`}
                      {...holdKey('right')}
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'view' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className={`text-xs font-medium ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {lang === 'bn' ? 'সময় ও আলো' : 'Lighting'}
                  </span>
                  <div className={`flex items-center gap-0.5 rounded-lg p-1 ${segBg}`}>
                    {TIME_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onTimeOfDayChange(opt.id)}
                        className={`h-8 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          timeOfDay === opt.id ? segActive : segIdle
                        }`}
                      >
                        {opt[lang]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className={`text-xs font-medium ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {lang === 'bn' ? 'ভাষা' : 'Language'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleLang}
                    className={`h-9 rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${segBg} ${segIdle}`}
                  >
                    {lang === 'bn' ? 'English' : 'বাংলা'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'map' && (
              <MiniMap
                telemetry={telemetry}
                lang={lang}
                dark={dark}
                onNavigate={onMapNavigate}
              />
            )}

            {activeTab === 'photos' && (
              <div className="flex flex-col gap-2">
                <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {lang === 'bn'
                    ? 'আপনার দেওয়া মূল ছবিগুলো — যেকোনো ছবিতে ক্লিক করলে ৩ডি ক্যামেরা ঠিক সেই কোণে চলে যাবে'
                    : 'Your original school photos — click any photo to align the 3D view to that exact angle'}
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {REFERENCE_PHOTOS.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => onMatchPhoto(photo)}
                      className={`group flex flex-col gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b4332]`}
                    >
                      <div
                        className={`relative aspect-[16/10] w-full overflow-hidden rounded-lg ${
                          dark ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        {!brokenPhotos[photo.id] ? (
                          <img
                            src={photo.src}
                            alt={photo.title[lang]}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenPhotos((prev) => ({ ...prev, [photo.id]: true }))
                            }
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                            {photo.title[lang]}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">
                          {photo.title[lang]}
                        </div>
                        <div
                          className={`truncate text-[11px] ${
                            dark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {photo.caption[lang]}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
