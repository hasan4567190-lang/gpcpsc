import React from 'react';
import { BRICK, CRICKET_FIELD, MAIN, MAIN_GATE } from '../scene/constants';
import type { CameraTelemetry, Language } from '../types/campus';

interface MiniMapProps {
  telemetry: CameraTelemetry;
  lang: Language;
  dark: boolean;
  onNavigate: (x: number, z: number) => void;
}

// World-to-SVG mapping bounds: X in [-62, 64], Z in [-42, 124]
const MIN_X = -62;
const MAX_X = 64;
const MIN_Z = -42;
const MAX_Z = 124;
const SVG_W = 420;
const SVG_H = 190;

// Rotate/fit landscape rectangle directly using exact aspect projection
function toSvgX(wx: number): number {
  return ((wx - MIN_X) / (MAX_X - MIN_X)) * SVG_W;
}

function toSvgY(wz: number): number {
  return ((wz - MIN_Z) / (MAX_Z - MIN_Z)) * SVG_H;
}

function toWorldX(sx: number): number {
  return MIN_X + (sx / SVG_W) * (MAX_X - MIN_X);
}

function toWorldZ(sy: number): number {
  return MIN_Z + (sy / SVG_H) * (MAX_Z - MIN_Z);
}

export function MiniMap({ telemetry, lang, dark, onNavigate }: MiniMapProps) {
  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_H;
    onNavigate(toWorldX(sx), toWorldZ(sy));
  };

  const cx = Math.min(SVG_W - 8, Math.max(8, toSvgX(telemetry.x)));
  const cy = Math.min(SVG_H - 8, Math.max(8, toSvgY(telemetry.z)));
  // yaw = 0 faces -Z (up on map), positive yaw turns left (-X)
  const deg = (-telemetry.yaw * 180) / Math.PI;

  const lawnFill = dark ? '#1f3622' : '#d5ecc4';
  const fieldStroke = dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.85)';
  const pathFill = dark ? '#334155' : '#e5e2da';
  const mainFill = dark ? '#cbd5e1' : '#f8f7f3';
  const mainStroke = dark ? '#64748b' : '#94a3b8';
  const courtFill = dark ? '#475569' : '#e4dfd3';
  const brickFill = dark ? '#a85138' : '#b2573d';
  const bridgeFill = dark ? '#b65b40' : '#c06246';
  const labelFill = dark ? '#e2e8f0' : '#1e293b';

  const mwX = toSvgX(-MAIN.outerHalfW);
  const mwY = toSvgY(MAIN.rearZ);
  const mwW = toSvgX(MAIN.outerHalfW) - mwX;
  const mwH = toSvgY(MAIN.frontZ) - mwY;

  const ctX = toSvgX(-MAIN.courtHalfW);
  const ctY = toSvgY(MAIN.courtBackZ);
  const ctW = toSvgX(MAIN.courtHalfW) - ctX;
  const ctH = toSvgY(MAIN.frontZ) - ctY;

  const brX = toSvgX(-MAIN.courtHalfW);
  const brY = toSvgY(MAIN.bridgeBackZ);
  const brW = toSvgX(MAIN.courtHalfW) - brX;
  const brH = toSvgY(MAIN.bridgeFrontZ) - brY;

  const bkX = toSvgX(BRICK.xMin);
  const bkY = toSvgY(BRICK.rearZ);
  const bkW = toSvgX(BRICK.xMax) - bkX;
  const bkH = toSvgY(BRICK.frontZ) - bkY;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className={dark ? 'font-medium text-slate-200' : 'font-medium text-slate-700'}>
          {lang === 'bn'
            ? 'ক্যাম্পাস ম্যাপ — যেকোনো স্থানে ক্লিক করে যান'
            : 'Campus plan — click anywhere to move there'}
        </span>
        <span className={dark ? 'text-slate-400' : 'text-slate-500'}>
          {lang === 'bn' ? 'উত্তর ↑ · মাঠ ↓' : 'North ↑ · Field ↓'}
        </span>
      </div>
      <div
        className={`relative overflow-hidden rounded-lg border ${
          dark ? 'border-white/10' : 'border-slate-900/10'
        }`}
      >
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="h-36 w-full cursor-crosshair sm:h-40"
          onClick={handleClick}
          role="img"
          aria-label={lang === 'bn' ? 'ইন্টারেক্টিভ ক্যাম্পাস ম্যাপ' : 'Interactive campus map'}
        >
          <rect x={0} y={0} width={SVG_W} height={SVG_H} fill={lawnFill} />

          {/* Playground field markings */}
          <rect
            x={toSvgX(-44)}
            y={toSvgY(24)}
            width={toSvgX(18) - toSvgX(-44)}
            height={toSvgY(60) - toSvgY(24)}
            fill="none"
            stroke={fieldStroke}
            strokeWidth={1.2}
          />
          <line
            x1={toSvgX(-13)}
            y1={toSvgY(24)}
            x2={toSvgX(-13)}
            y2={toSvgY(60)}
            stroke={fieldStroke}
            strokeWidth={1}
          />
          <ellipse
            cx={toSvgX(-13)}
            cy={toSvgY(42)}
            rx={(5.3 / (MAX_X - MIN_X)) * SVG_W}
            ry={(5.3 / (MAX_Z - MIN_Z)) * SVG_H}
            fill="none"
            stroke={fieldStroke}
            strokeWidth={1}
          />

          {/* Twin football LED scoreboard & live match TV boards */}
          <rect
            x={toSvgX(-19.8)}
            y={toSvgY(21.6)}
            width={Math.max(10, toSvgX(-15.9) - toSvgX(-19.8))}
            height={2.8}
            rx={0.6}
            fill={dark ? '#2a5c46' : '#184c35'}
          />
          <rect
            x={toSvgX(-15.55)}
            y={toSvgY(21.6)}
            width={Math.max(11, toSvgX(-11.35) - toSvgX(-15.55))}
            height={2.8}
            rx={0.6}
            fill={dark ? '#38bdf8' : '#0f172a'}
          />

          {/* East-side campus cricket oval & clay pitch */}
          <ellipse
            cx={toSvgX(CRICKET_FIELD.cx)}
            cy={toSvgY(CRICKET_FIELD.cz)}
            rx={(CRICKET_FIELD.rx / (MAX_X - MIN_X)) * SVG_W}
            ry={(CRICKET_FIELD.rz / (MAX_Z - MIN_Z)) * SVG_H}
            fill={dark ? '#254229' : '#c6e5b0'}
            stroke={fieldStroke}
            strokeWidth={1.1}
          />
          <rect
            x={toSvgX(CRICKET_FIELD.cx - CRICKET_FIELD.pitchW * 0.5)}
            y={toSvgY(CRICKET_FIELD.cz - CRICKET_FIELD.pitchLen * 0.5)}
            width={Math.max(3.6, (CRICKET_FIELD.pitchW / (MAX_X - MIN_X)) * SVG_W)}
            height={(CRICKET_FIELD.pitchLen / (MAX_Z - MIN_Z)) * SVG_H}
            rx={0.8}
            fill={dark ? '#a68b60' : '#d6b98c'}
          />

          {/* Main paved aprons */}
          <rect
            x={mwX - 6}
            y={mwY - 5}
            width={mwW + 12}
            height={mwH + 13}
            rx={2}
            fill={pathFill}
          />
          <rect
            x={bkX - 6}
            y={bkY - 5}
            width={bkW + 12}
            height={bkH + 11}
            rx={2}
            fill={pathFill}
          />
          <rect
            x={toSvgX(27)}
            y={toSvgY(11)}
            width={toSvgX(30) - toSvgX(27)}
            height={toSvgY(108) - toSvgY(11)}
            fill={pathFill}
          />
          {/* Paved SE campus bus bay & BOF south road */}
          <rect
            x={toSvgX(25.4)}
            y={toSvgY(75.5)}
            width={toSvgX(57.2) - toSvgX(25.4)}
            height={toSvgY(104.5) - toSvgY(75.5)}
            rx={1.5}
            fill={pathFill}
          />
          <rect
            x={0}
            y={toSvgY(110)}
            width={SVG_W}
            height={toSvgY(119) - toSvgY(110)}
            fill={dark ? '#1e293b' : '#475569'}
          />
          <line
            x1={0}
            y1={toSvgY(108)}
            x2={toSvgX(24.5)}
            y2={toSvgY(108)}
            stroke={mainStroke}
            strokeWidth={1.3}
          />
          <line
            x1={toSvgX(32.5)}
            y1={toSvgY(108)}
            x2={SVG_W}
            y2={toSvgY(108)}
            stroke={mainStroke}
            strokeWidth={1.3}
          />
          {/* Automatic main campus gate bar */}
          <rect
            x={toSvgX(MAIN_GATE.cx - 3.6)}
            y={toSvgY(MAIN_GATE.z) - 1.6}
            width={toSvgX(MAIN_GATE.cx + 3.6) - toSvgX(MAIN_GATE.cx - 3.6)}
            height={3.2}
            rx={0.8}
            fill="#f2b705"
            stroke="#14452f"
            strokeWidth={0.7}
          />
          {/* 4 GPCPSC school bus markers */}
          {[
            { x: 14.4, z: 112.15, alongX: true },
            { x: 51.4, z: 87.4, alongX: true },
            { x: 51.4, z: 93.8, alongX: true },
            { x: 42.4, z: 90.6, alongX: false },
          ].map((b, i) => {
            const w = b.alongX ? 12 : 4.2;
            const h = b.alongX ? 4.2 : 10;
            return (
              <rect
                key={i}
                x={toSvgX(b.x) - w * 0.5}
                y={toSvgY(b.z) - h * 0.5}
                width={w}
                height={h}
                rx={0.9}
                fill="#ffffff"
                stroke="#14452f"
                strokeWidth={1}
              />
            );
          })}

          {/* Red-Brick College Building */}
          <rect
            x={bkX}
            y={bkY}
            width={bkW}
            height={bkH}
            fill={brickFill}
            stroke={dark ? '#7c321f' : '#7f3522'}
            strokeWidth={1.2}
          />

          {/* Main White Quadrangle Building */}
          <rect
            x={mwX}
            y={mwY}
            width={mwW}
            height={mwH}
            fill={mainFill}
            stroke={mainStroke}
            strokeWidth={1.2}
          />
          {/* Inner open courtyard & entrance cutout */}
          <rect
            x={ctX}
            y={ctY}
            width={ctW}
            height={ctH}
            fill={courtFill}
            stroke={mainStroke}
            strokeWidth={0.9}
          />
          {/* Elevated Skybridge */}
          <rect
            x={brX}
            y={brY}
            width={brW}
            height={brH}
            fill={bridgeFill}
            stroke={dark ? '#7c321f' : '#8a3d28'}
            strokeWidth={0.9}
          />

          {/* Subtle green trimmed hedges */}
          <rect x={toSvgX(-21)} y={toSvgY(13.8)} width={toSvgX(-13) - toSvgX(-21)} height={3} fill="#2f6b22" />
          <rect x={toSvgX(-7.8)} y={toSvgY(13.8)} width={toSvgX(1.6) - toSvgX(-7.8)} height={3} fill="#2f6b22" />
          <rect x={toSvgX(7.4)} y={toSvgY(13.8)} width={toSvgX(21) - toSvgX(7.4)} height={3} fill="#2f6b22" />

          {/* Walkable stairwell markers (Main Front-East, Rear-East, Rear-West, Roof connector, College stair) */}
          {[
            { x: 7.7, z: 7.0, w: 3.5, d: 4.0, fill: dark ? '#2a5c46' : '#1b4332' },
            { x: 10.0, z: -23.0, w: 5.2, d: 3.8, fill: dark ? '#2a5c46' : '#1b4332' },
            { x: -15.2, z: -23.0, w: 5.2, d: 3.8, fill: dark ? '#2a5c46' : '#1b4332' },
            { x: -22.7, z: -9.4, w: 1.5, d: 6.4, fill: dark ? '#2a5c46' : '#1b4332' },
            { x: -27.6, z: -8.8, w: 4.4, d: 6.4, fill: '#1b4332' },
            { x: -32.0, z: -5.4, w: 3.2, d: 3.0, fill: '#d97706' },
          ].map((s, idx) => (
            <rect
              key={idx}
              x={toSvgX(s.x)}
              y={toSvgY(s.z)}
              width={Math.max(4, toSvgX(s.x + s.w) - toSvgX(s.x))}
              height={Math.max(4, toSvgY(s.z + s.d) - toSvgY(s.z))}
              rx={1}
              fill={s.fill}
              opacity={0.9}
            />
          ))}

          {/* Clean tiny labels */}
          <text
            x={bkX + bkW * 0.5}
            y={bkY + bkH * 0.5 + 3}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={600}
            fill="#ffffff"
          >
            {lang === 'bn' ? 'কলেজ বিল্ডিং' : 'College Bldg'}
          </text>
          <text
            x={ctX + ctW * 0.5}
            y={ctY + (brY - ctY) * 0.5 + 3}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={600}
            fill={labelFill}
          >
            {lang === 'bn' ? 'আঙিনা' : 'Courtyard'}
          </text>
          <text
            x={toSvgX(14.3)}
            y={toSvgY(-4)}
            textAnchor="middle"
            fontSize={8}
            fontWeight={600}
            fill="#1e293b"
          >
            {lang === 'bn' ? 'পূর্ব' : 'East'}
          </text>
          <text
            x={toSvgX(-14.3)}
            y={toSvgY(-4)}
            textAnchor="middle"
            fontSize={8}
            fontWeight={600}
            fill="#1e293b"
          >
            {lang === 'bn' ? 'পশ্চিম' : 'West'}
          </text>
          <text
            x={toSvgX(-13)}
            y={toSvgY(54)}
            textAnchor="middle"
            fontSize={9.5}
            fontWeight={500}
            fill={dark ? '#a7d6a0' : '#2f5e24'}
          >
            {lang === 'bn' ? 'ফুটবল মাঠ' : 'Football'}
          </text>
          <text
            x={toSvgX(CRICKET_FIELD.cx)}
            y={toSvgY(57.5)}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={500}
            fill={dark ? '#a7d6a0' : '#2f5e24'}
          >
            {lang === 'bn' ? 'ক্রিকেট' : 'Cricket'}
          </text>
          <text
            x={toSvgX(41.5)}
            y={toSvgY(102.5)}
            textAnchor="middle"
            fontSize={7.8}
            fontWeight={600}
            fill={labelFill}
          >
            {lang === 'bn' ? 'গেট ও বাস' : 'Gate & Bus'}
          </text>

          {/* Live camera position & facing cone */}
          <g transform={`translate(${cx}, ${cy}) rotate(${deg})`}>
            <path d="M 0 0 L -11 -22 A 24 24 0 0 1 11 -22 Z" fill="rgba(20, 83, 45, 0.28)" />
            <circle r={4.5} fill="#14532d" stroke="#ffffff" strokeWidth={1.8} />
          </g>
        </svg>
      </div>
    </div>
  );
}
