import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpDown, DoorOpen, X } from 'lucide-react';
import { CampusEngine } from './scene/CampusEngine';
import { CAMERA_PRESETS, CAMPUS_ZONES } from './data/campusData';
import { ControlDock } from './components/ControlDock';
import { FootballScoreboard } from './components/FootballScoreboard';
import type {
  ActiveRoom,
  CameraPresetId,
  CameraTelemetry,
  DockTab,
  FootballScoreState,
  Language,
  LiftState,
  NavMode,
  ReferencePhoto,
  TimeOfDay,
  WalkCameraView,
  WalkInputState,
} from './types/campus';

const LIFT_FLOOR_LABELS: { bn: string; en: string }[] = [
  { bn: 'নিচতলা', en: 'GF' },
  { bn: '২য়', en: '2F' },
  { bn: '৩য়', en: '3F' },
  { bn: '৪র্থ', en: '4F' },
  { bn: '৫ম', en: '5F' },
  { bn: '৬ষ্ঠ', en: '6F' },
  { bn: 'ছাদ', en: 'Roof' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CampusEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [lang, setLang] = useState<Language>('bn');
  const [navMode, setNavMode] = useState<NavMode>('orbit');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [activePreset, setActivePreset] = useState<CameraPresetId | null>('front');
  const [autoTour, setAutoTour] = useState(false);
  const [walkFloor, setWalkFloor] = useState(0);
  const [walkView, setWalkView] = useState<WalkCameraView>('third');
  const [activeTab, setActiveTab] = useState<DockTab>('places');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<ActiveRoom | null>(null);
  const [footballScore, setFootballScore] = useState<FootballScoreState>({
    red: 0,
    blue: 0,
    clockSeconds: 0,
    half: '1H',
    event: null,
  });
  const [liftState, setLiftState] = useState<LiftState>({
    nearLift: false,
    inCab: false,
    currentFloor: 0,
    targetFloor: null,
    moving: false,
    doorOpen: 0,
  });
  const [telemetry, setTelemetry] = useState<CameraTelemetry>({
    x: -2.5,
    z: 86.0,
    yaw: 0.14,
    floorLabel: '0',
  });

  const navModeRef = useRef<NavMode>(navMode);
  navModeRef.current = navMode;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: CampusEngine | null = null;
    try {
      engine = new CampusEngine(container, {
        onSelectZone: (zoneId) => setSelectedZoneId(zoneId),
        onPresetChange: (presetId) => setActivePreset(presetId),
        onAutoTourChange: (active) => setAutoTour(active),
        onTelemetry: (t) => setTelemetry(t),
        onWalkFloorChange: (floor) => setWalkFloor(floor),
        onLiftStateChange: (state) => setLiftState(state),
        onRoomChange: (room) => setActiveRoom(room),
        onFootballScore: (score) => setFootballScore(score),
        onContextLost: (lost) => setWebglError(lost),
        onReady: () => setReady(true),
      });
      engineRef.current = engine;
    } catch {
      setWebglError(true);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts (H = hide/show controls, R = reset front view, 1-8 = camera presets)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') {
        setDockCollapsed((c) => !c);
      } else if (e.code === 'KeyV' && navModeRef.current === 'walk') {
        setWalkView((prev) => {
          const next = prev === 'third' ? 'first' : 'third';
          engineRef.current?.setWalkView(next);
          return next;
        });
      } else if (e.code === 'KeyR' && navModeRef.current === 'orbit') {
        engineRef.current?.setAutoTour(false);
        engineRef.current?.goToPreset('front');
        setSelectedZoneId(null);
      } else if (navModeRef.current === 'orbit' && e.code.startsWith('Digit')) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const barPresets = CAMERA_PRESETS.filter((p) => p.showInBar);
        if (idx >= 0 && idx < barPresets.length) {
          engineRef.current?.setAutoTour(false);
          engineRef.current?.goToPreset(barPresets[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavModeChange = useCallback((mode: NavMode) => {
    setNavMode(mode);
    setSelectedZoneId(null);
    if (mode === 'walk') {
      setWalkFloor(0);
      setActiveTab('places');
    } else {
      setLiftState((prev) => ({ ...prev, nearLift: false, inCab: false }));
      setActiveRoom(null);
    }
    engineRef.current?.setNavMode(mode);
  }, []);

  const handleTimeOfDayChange = useCallback((tod: TimeOfDay) => {
    setTimeOfDay(tod);
    engineRef.current?.setTimeOfDay(tod);
  }, []);

  const handleSelectPreset = useCallback((id: CameraPresetId) => {
    setNavMode('orbit');
    setSelectedZoneId(null);
    engineRef.current?.setAutoTour(false);
    engineRef.current?.goToPreset(id);
  }, []);

  const handleToggleAutoTour = useCallback(() => {
    setSelectedZoneId(null);
    engineRef.current?.setAutoTour(!autoTour);
  }, [autoTour]);

  const handleWalkFloorChange = useCallback((floor: number) => {
    setWalkFloor(floor);
    engineRef.current?.setWalkFloor(floor);
  }, []);

  const handleToggleWalkView = useCallback(() => {
    setWalkView((prev) => {
      const next = prev === 'third' ? 'first' : 'third';
      engineRef.current?.setWalkView(next);
      return next;
    });
  }, []);

  const handleWalkInput = useCallback((partial: Partial<WalkInputState>) => {
    engineRef.current?.setWalkInput(partial);
  }, []);

  const handleMapNavigate = useCallback((x: number, z: number) => {
    engineRef.current?.navigateToMapPoint(x, z);
  }, []);

  const handleCallLift = useCallback((floor: number) => {
    engineRef.current?.callCollegeLift(floor);
  }, []);

  const handleResetMatch = useCallback(() => {
    engineRef.current?.resetFootballMatch();
  }, []);

  const handleMatchPhoto = useCallback((photo: ReferencePhoto) => {
    setTimeOfDay(photo.timeOfDay);
    setNavMode('orbit');
    setSelectedZoneId(null);
    engineRef.current?.setAutoTour(false);
    engineRef.current?.setTimeOfDay(photo.timeOfDay);
    engineRef.current?.goToPreset(photo.presetId);
  }, []);

  const dark = timeOfDay === 'evening';
  const selectedZone = selectedZoneId ? CAMPUS_ZONES[selectedZoneId] : null;
  const titleCls = dark
    ? 'bg-slate-950/92 text-slate-50 border-white/12'
    : 'bg-white/92 text-slate-900 border-slate-900/10';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#c9e6fa]">
      {/* Isolated WebGL canvas mount — sibling HUD overlays never disturb its lifecycle */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Gazipur Cantonment Public School and College 3D Campus"
      />

      {/* Graceful fallback if WebGL is unavailable or context lost */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center">
          <img
            src="/assets/aistudio/image_99ed4cf2.png"
            alt="Gazipur Cantonment Public School and College"
            referrerPolicy="no-referrer"
            className="max-h-72 rounded-xl object-cover shadow-md"
          />
          <div className="max-w-md space-y-1.5">
            <h1 className="text-lg font-semibold text-slate-900">
              {lang === 'bn'
                ? 'এই ব্রাউজারে ৩ডি ভিউ চালু করা যায়নি'
                : '3D view is unavailable in this browser'}
            </h1>
            <p className="text-sm text-slate-600">
              {lang === 'bn'
                ? 'দয়া করে ব্রাউজারের হার্ডওয়্যার অ্যাক্সিলারেশন (WebGL) চালু করে পেজটি রিলোড করুন।'
                : 'Please enable WebGL hardware acceleration and reload the page to explore the interactive campus.'}
            </p>
          </div>
        </div>
      )}

      {/* Minimal top-left title lockup (no pills, no status dots, no clutter) */}
      <header className="pointer-events-none fixed top-4 left-4 z-10 max-w-[min(420px,calc(100vw-2rem))]">
        <div
          className={`pointer-events-auto rounded-xl border px-4 py-2.5 shadow-sm transition-colors ${titleCls}`}
        >
          <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">
            {lang === 'bn'
              ? 'গাজীপুর ক্যান্টনমেন্ট পাবলিক স্কুল ও কলেজ'
              : 'Gazipur Cantonment Public School & College'}
          </h1>
          <div
            className={`mt-0.5 flex items-center gap-1.5 text-xs ${
              dark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            <span className={`font-semibold tracking-wide ${dark ? 'text-slate-100' : 'text-slate-800'}`}>
              GPCPSC
            </span>
            <span aria-hidden="true">·</span>
            <span>{lang === 'bn' ? 'বিওএফ, গাজীপুর' : 'BOF, Gazipur'}</span>
            <span aria-hidden="true">·</span>
            <span>{lang === 'bn' ? '৬-তলা মূল ক্যাম্পাস' : '6-Story Campus'}</span>
          </div>
        </div>
      </header>

      {/* Live football match scoreboard (syncs with the 3D sideline LED board) */}
      {!webglError && ready && !dockCollapsed && (
        <FootballScoreboard
          score={footballScore}
          lang={lang}
          dark={dark}
          onFocusField={() => handleSelectPreset('field')}
          onResetMatch={handleResetMatch}
        />
      )}

      {/* Quiet dismissible zone description bar anchored cleanly above the bottom dock */}
      {selectedZone && !dockCollapsed && (
        <aside className="pointer-events-none fixed inset-x-0 bottom-[168px] z-20 flex justify-center px-3 sm:bottom-[152px]">
          <div
            className={`pointer-events-auto flex w-full max-w-[min(560px,92vw)] items-start justify-between gap-3 rounded-xl border px-4 py-3 shadow-md ${titleCls}`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h2 className="text-sm font-semibold">{selectedZone.title[lang]}</h2>
                <span className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {selectedZone.meta[lang]}
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                {selectedZone.description[lang]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedZoneId(null)}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                dark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Quiet single-line room indicator — appears only while standing inside any School or College room */}
      {!webglError && ready && navMode === 'walk' && activeRoom && !liftState.nearLift && (
        <aside
          aria-live="polite"
          className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3 transition-all duration-200 ${
            dockCollapsed
              ? 'bottom-14'
              : activeTab === 'map' || activeTab === 'photos'
                ? 'bottom-[280px] sm:bottom-[268px]'
                : 'bottom-[198px] sm:bottom-[156px]'
          }`}
        >
          <div
            className={`pointer-events-auto flex max-w-[min(460px,92vw)] items-center gap-2.5 rounded-xl border px-3.5 py-2 shadow-sm ${titleCls}`}
          >
            <DoorOpen
              className={`h-4 w-4 shrink-0 ${
                activeRoom.building === 'college'
                  ? dark
                    ? 'text-amber-400'
                    : 'text-[#8c3224]'
                  : dark
                    ? 'text-emerald-400'
                    : 'text-[#1b4332]'
              }`}
            />
            <div className="flex min-w-0 items-baseline gap-1.5 text-xs sm:text-sm">
              <span className="shrink-0 font-bold tabular-nums">
                {lang === 'bn' ? `কক্ষ ${activeRoom.code}` : `Room ${activeRoom.code}`}
              </span>
              <span aria-hidden="true" className={dark ? 'text-slate-500' : 'text-slate-400'}>·</span>
              <span className="truncate font-medium">{activeRoom.label[lang]}</span>
              <span aria-hidden="true" className={`hidden sm:inline ${dark ? 'text-slate-500' : 'text-slate-400'}`}>·</span>
              <span className={`hidden shrink-0 text-xs sm:inline ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                {activeRoom.building === 'college'
                  ? lang === 'bn'
                    ? `কলেজ (${(LIFT_FLOOR_LABELS[activeRoom.floor] ?? LIFT_FLOOR_LABELS[0]).bn})`
                    : `College (${(LIFT_FLOOR_LABELS[activeRoom.floor] ?? LIFT_FLOOR_LABELS[0]).en})`
                  : lang === 'bn'
                    ? `স্কুল (${(LIFT_FLOOR_LABELS[activeRoom.floor] ?? LIFT_FLOOR_LABELS[0]).bn})`
                    : `School (${(LIFT_FLOOR_LABELS[activeRoom.floor] ?? LIFT_FLOOR_LABELS[0]).en})`}
              </span>
            </div>
          </div>
        </aside>
      )}

      {/* Compact College Lift floor selector — appears only while waiting by or inside the elevator */}
      {!webglError && ready && navMode === 'walk' && liftState.nearLift && (
        <aside
          aria-label={lang === 'bn' ? 'কলেজ লিফট কন্ট্রোল' : 'College Lift Controls'}
          className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-3 transition-all duration-200 ${
            dockCollapsed
              ? 'bottom-14'
              : activeTab === 'map' || activeTab === 'photos'
                ? 'bottom-[280px] sm:bottom-[268px]'
                : 'bottom-[198px] sm:bottom-[156px]'
          }`}
        >
          <div
            className={`pointer-events-auto flex w-full max-w-[min(520px,94vw)] flex-col gap-2 rounded-xl border px-3.5 py-2.5 shadow-md ${titleCls}`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ArrowUpDown className={`h-4 w-4 shrink-0 ${dark ? 'text-amber-400' : 'text-[#1b4332]'}`} />
                <span className="text-xs font-semibold sm:text-sm">
                  {lang === 'bn' ? 'কলেজ লিফট' : 'College Lift'}
                </span>
              </div>
              <span className={`text-xs font-medium ${dark ? 'text-amber-300' : 'text-[#1b4332]'}`}>
                {liftState.moving
                  ? lang === 'bn'
                    ? `চলছে → ${(LIFT_FLOOR_LABELS[liftState.targetFloor ?? liftState.currentFloor] ?? LIFT_FLOOR_LABELS[0]).bn}`
                    : `Moving → ${(LIFT_FLOOR_LABELS[liftState.targetFloor ?? liftState.currentFloor] ?? LIFT_FLOOR_LABELS[0]).en}`
                  : (LIFT_FLOOR_LABELS[liftState.currentFloor] ?? LIFT_FLOOR_LABELS[0])[lang]}
              </span>
            </div>
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              {LIFT_FLOOR_LABELS.map((label, idx) => {
                const isCurrent = liftState.currentFloor === idx && !liftState.moving;
                const isTarget = liftState.targetFloor === idx;
                return (
                  <button
                    key={label.en}
                    type="button"
                    onClick={() => handleCallLift(idx)}
                    aria-pressed={isCurrent || isTarget}
                    className={`h-9 min-w-[44px] flex-1 rounded-lg px-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b4332] ${
                      isTarget
                        ? 'bg-amber-600 text-white'
                        : isCurrent
                          ? dark
                            ? 'bg-[#2a5c46] text-white'
                            : 'bg-[#1b4332] text-white'
                          : dark
                            ? 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                            : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                    }`}
                  >
                    {label[lang]}
                  </button>
                );
              })}
            </div>
            <p className={`text-[11px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              {liftState.inCab
                ? lang === 'bn'
                  ? 'যে তলায় যাবেন সেই বোতামে চাপুন'
                  : 'Tap any floor button to ride'
                : lang === 'bn'
                  ? 'লিফটের দরজা খুললে ভিতরে ঢুকে তলা বেছে নিন'
                  : 'Step inside when the doors open and pick a floor'}
            </p>
          </div>
        </aside>
      )}

      {/* Unified collapsible bottom control dock */}
      {!webglError && ready && (
        <ControlDock
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          navMode={navMode}
          onNavModeChange={handleNavModeChange}
          timeOfDay={timeOfDay}
          onTimeOfDayChange={handleTimeOfDayChange}
          activePreset={activePreset}
          onSelectPreset={handleSelectPreset}
          autoTour={autoTour}
          onToggleAutoTour={handleToggleAutoTour}
          walkFloor={walkFloor}
          onWalkFloorChange={handleWalkFloorChange}
          walkView={walkView}
          onToggleWalkView={handleToggleWalkView}
          onWalkInput={handleWalkInput}
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'bn' ? 'en' : 'bn'))}
          telemetry={telemetry}
          onMapNavigate={handleMapNavigate}
          onMatchPhoto={handleMatchPhoto}
          dark={dark}
        />
      )}
    </main>
  );
}
