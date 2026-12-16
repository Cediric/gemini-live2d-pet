import React, { useMemo, useRef, useState } from 'react';
import {
  Box,
  Crosshair,
  Eye,
  EyeOff,
  Grid3x3,
  Layers,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import { listExpressionPresets } from '../characters/expressions';
import type { CharacterPack } from '../characters/types';
import type { Viseme } from '../engine/viseme';
import { VOWEL_PRESETS, type Live2DPartMeta } from '../types/live2d';
import { ACTION_CATALOG } from '../companion/lifeEngine';
import type { ActionId, ExpressionId } from '../companion/types';

export interface StudioInspectorProps {
  open: boolean;
  onClose: () => void;
  pack: CharacterPack | null;
  parts: Live2DPartMeta[];
  partVisibility: Record<string, boolean>;
  onTogglePart: (partId: string) => void;
  onShowAllParts: () => void;
  activeExpression: ExpressionId;
  expressionLocked: boolean;
  onSelectExpression: (id: ExpressionId, lock: boolean) => void;
  onReleaseExpressionLock: () => void;
  activeAction?: ActionId | null;
  onPlayAction?: (id: ActionId) => void;
  manualVowel: Viseme | null;
  onSelectVowel: (vowel: Viseme | null) => void;
  manualAngleX: number | null;
  manualAngleY: number | null;
  onChangeHeadAngle: (angleX: number | null, angleY: number | null) => void;
  showWireframe: boolean;
  showPivots: boolean;
  showBounds: boolean;
  onToggleWireframe: () => void;
  onTogglePivots: () => void;
  onToggleBounds: () => void;
  className?: string;
}

type GroupFilter = 'all' | Live2DPartMeta['group'];

const GROUP_LABELS: Record<GroupFilter, string> = {
  all: '全部',
  hair: '发丝',
  head: '头部',
  face: '五官',
  accessory: '配饰',
  body: '身体',
};

export const StudioInspector: React.FC<StudioInspectorProps> = ({
  open,
  onClose,
  pack,
  parts,
  partVisibility,
  onTogglePart,
  onShowAllParts,
  activeExpression,
  expressionLocked,
  onSelectExpression,
  onReleaseExpressionLock,
  activeAction = null,
  onPlayAction,
  manualVowel,
  onSelectVowel,
  manualAngleX,
  manualAngleY,
  onChangeHeadAngle,
  showWireframe,
  showPivots,
  showBounds,
  onToggleWireframe,
  onTogglePivots,
  onToggleBounds,
  className = '',
}) => {
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [search, setSearch] = useState('');
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingPadRef = useRef(false);

  const expressions = useMemo(() => listExpressionPresets(pack), [pack]);

  const sortedParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...parts]
      .sort((a, b) => b.zIndex - a.zIndex)
      .filter((p) => {
        if (groupFilter !== 'all' && p.group !== groupFilter) return false;
        if (!q) return true;
        return (
          p.id.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.nameZh.toLowerCase().includes(q)
        );
      });
  }, [parts, groupFilter, search]);

  const visibleCount = useMemo(
    () => parts.filter((p) => partVisibility[p.id] ?? p.visible).length,
    [parts, partVisibility]
  );

  if (!open) return null;

  const updateAngleFromPointer = (clientX: number, clientY: number): void => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, 1 - ((clientY - rect.top) / rect.height) * 2));
    onChangeHeadAngle(Math.round(nx * 300) / 10, Math.round(ny * 300) / 10);
  };

  const dotLeftPct = (((manualAngleX ?? 0) / 30) * 0.5 + 0.5) * 100;
  const dotTopPct = (0.5 - ((manualAngleY ?? 0) / 30) * 0.5) * 100;

  return (
    <div
      className={`starlight-glass rounded-2xl flex flex-col overflow-hidden text-indigo-50 animate-popover-in ${className}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-indigo-200/15 bg-indigo-950/40 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-400/25 via-purple-400/25 to-pink-400/25 border border-indigo-300/30 flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5 text-indigo-200" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold tracking-wide text-indigo-50 truncate">
              Live2D {parts.length || 47} 部件技术检视器
            </h2>
            <p className="text-[10px] text-indigo-300/75 truncate">
              WebGL2 Zero-SDK · Nano Banana 3 Rig
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="关闭检视器"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-indigo-300 hover:text-white hover:bg-indigo-400/15 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto starlight-scroll p-3.5 space-y-4">
        {/* 1. Expressions Grid */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/85 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-300" />
              表情预设 ({expressions.length})
            </span>
            {expressionLocked && (
              <button
                type="button"
                onClick={onReleaseExpressionLock}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-200 border border-amber-400/30 hover:bg-amber-500/25 transition cursor-pointer"
              >
                <Unlock className="w-2.5 h-2.5" />
                释放锁定
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {expressions.map((expr) => {
              const active = activeExpression === expr.id;
              return (
                <button
                  key={expr.id}
                  type="button"
                  onClick={() => onSelectExpression(expr.id as ExpressionId, true)}
                  title={expr.description}
                  className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition border text-left cursor-pointer ${
                    active
                      ? 'bg-indigo-500/25 border-indigo-300/50 text-white shadow-sm shadow-indigo-500/20'
                      : 'bg-indigo-950/45 border-indigo-200/10 text-indigo-200/85 hover:bg-indigo-500/15 hover:border-indigo-300/30'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: expr.accent,
                      boxShadow: active ? `0 0 8px ${expr.accent}` : undefined,
                    }}
                  />
                  <span className="truncate">{expr.nameZh}</span>
                  {active && expressionLocked && (
                    <Lock className="w-2.5 h-2.5 ml-auto text-indigo-200/75 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 1b. 12 Full-Body Choreographed Actions Grid */}
        {onPlayAction && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/85 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-300" />
                12 套全身动作试播 ({ACTION_CATALOG.length})
              </span>
              {activeAction && (
                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-purple-500/25 text-purple-200 border border-purple-300/35">
                  播放中
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ACTION_CATALOG.map((act) => {
                const active = activeAction === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onPlayAction(act.id)}
                    title={`${act.label} (${act.durationSec}s)`}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition border text-left cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-indigo-500/35 to-purple-500/35 border-purple-300/55 text-white shadow-[0_0_12px_rgba(183,148,246,0.3)]'
                        : 'bg-indigo-950/45 border-indigo-200/10 text-indigo-200/85 hover:bg-indigo-500/18 hover:border-indigo-300/30'
                    }`}
                  >
                    <span className="text-xs leading-none shrink-0">{act.icon}</span>
                    <span className="truncate flex-1">{act.label}</span>
                    <span className="text-[9px] font-mono-num text-indigo-300/65 shrink-0">
                      {act.durationSec.toFixed(1)}s
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 2. AIUEO 6-Vowel Mouth Tester */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/85">
              口型元音测试 (AIUEO)
            </span>
            {manualVowel !== null && (
              <button
                type="button"
                onClick={() => onSelectVowel(null)}
                className="text-[10px] text-indigo-300 hover:text-white transition cursor-pointer"
              >
                恢复自动口型
              </button>
            )}
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {VOWEL_PRESETS.map((v) => {
              const active = manualVowel === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVowel(active ? null : v.id)}
                  className={`py-1.5 rounded-lg border text-center transition cursor-pointer ${
                    active
                      ? 'bg-pink-500/25 border-pink-400/55 text-white shadow-sm shadow-pink-500/20'
                      : 'bg-indigo-950/45 border-indigo-200/10 text-indigo-200/85 hover:bg-indigo-500/15'
                  }`}
                >
                  <div className="text-xs font-bold leading-none">{v.label}</div>
                  <div className="text-[9px] text-indigo-300/70 mt-0.5">{v.kana}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. XY Head Angle Pad + Render Debug Toggles */}
        <section className="grid grid-cols-[136px_1fr] gap-3 items-stretch">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-indigo-200/85">头部 XY 轴</span>
              <button
                type="button"
                onClick={() => onChangeHeadAngle(null, null)}
                title="重置头部角度"
                className="text-indigo-300/80 hover:text-white transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
            <div
              ref={padRef}
              onPointerDown={(e) => {
                draggingPadRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateAngleFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!draggingPadRef.current) return;
                updateAngleFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                draggingPadRef.current = false;
              }}
              onDoubleClick={() => onChangeHeadAngle(null, null)}
              className="relative w-[132px] h-[112px] rounded-xl bg-indigo-950/70 border border-indigo-300/20 overflow-hidden cursor-crosshair select-none"
            >
              {/* Crosshair Lines */}
              <div className="absolute inset-x-0 top-1/2 h-px bg-indigo-300/15 pointer-events-none" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-indigo-300/15 pointer-events-none" />
              {/* Control Dot */}
              <div
                className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-gradient-to-br from-indigo-300 via-purple-400 to-pink-400 border border-white shadow-[0_0_12px_rgba(183,148,246,0.9)] pointer-events-none transition-[left,top] duration-75"
                style={{ left: `${dotLeftPct}%`, top: `${dotTopPct}%` }}
              />
              <div className="absolute bottom-1 left-1.5 right-1.5 flex justify-between text-[9px] font-mono-num text-indigo-300/75 pointer-events-none">
                <span>X:{(manualAngleX ?? 0).toFixed(0)}°</span>
                <span>Y:{(manualAngleY ?? 0).toFixed(0)}°</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-1.5">
            <span className="text-[11px] font-semibold text-indigo-200/85">网格与骨骼调试</span>
            <div className="space-y-1.5 flex-1 flex flex-col justify-center">
              <button
                type="button"
                onClick={onToggleWireframe}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  showWireframe
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                    : 'bg-indigo-950/45 border-indigo-200/12 text-indigo-200/80 hover:bg-indigo-500/15'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>网格线框 (Wireframe)</span>
              </button>
              <button
                type="button"
                onClick={onTogglePivots}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  showPivots
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                    : 'bg-indigo-950/45 border-indigo-200/12 text-indigo-200/80 hover:bg-indigo-500/15'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>骨骼枢轴 (Pivots)</span>
              </button>
              <button
                type="button"
                onClick={onToggleBounds}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  showBounds
                    ? 'bg-pink-500/20 border-pink-400/50 text-pink-100'
                    : 'bg-indigo-950/45 border-indigo-200/12 text-indigo-200/80 hover:bg-indigo-500/15'
                }`}
              >
                <Box className="w-3.5 h-3.5 text-pink-300 shrink-0" />
                <span>部件包围盒 (Bounds)</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4. 39-Part Layer List */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/85">
              部件图层 ({visibleCount}/{parts.length})
            </span>
            {visibleCount < parts.length && (
              <button
                type="button"
                onClick={onShowAllParts}
                className="text-[10px] text-indigo-300 hover:text-white transition cursor-pointer"
              >
                全部显示
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-indigo-300/60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索部件（如 cat_tail / hair / eye）..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-indigo-950/60 border border-indigo-200/15 text-xs text-indigo-50 placeholder:text-indigo-300/45 focus:outline-none focus:border-indigo-400/50"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(Object.keys(GROUP_LABELS) as GroupFilter[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition cursor-pointer ${
                  groupFilter === g
                    ? 'bg-indigo-500/35 text-white border border-indigo-300/40'
                    : 'bg-indigo-950/50 text-indigo-300/75 border border-transparent hover:bg-indigo-500/15'
                }`}
              >
                {GROUP_LABELS[g]}
              </button>
            ))}
          </div>

          <div className="space-y-1 max-h-60 overflow-y-auto starlight-scroll pr-1">
            {sortedParts.map((part) => {
              const visible = partVisibility[part.id] ?? part.visible;
              return (
                <div
                  key={part.id}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                    visible
                      ? 'bg-indigo-950/45 border-indigo-200/10 text-indigo-100'
                      : 'bg-indigo-950/20 border-indigo-200/5 text-indigo-300/40'
                  }`}
                >
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 font-mono-num text-[9px] shrink-0">
                    Z{part.zIndex}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium truncate">{part.nameZh}</div>
                    <div className="text-[9px] text-indigo-300/60 font-mono-num truncate">
                      {part.id} · {part.meshCols}×{part.meshRows}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePart(part.id)}
                    title={visible ? '隐藏图层' : '显示图层'}
                    className={`w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer ${
                      visible
                        ? 'text-indigo-200 hover:bg-indigo-400/20'
                        : 'text-indigo-400/45 hover:bg-indigo-400/15 hover:text-indigo-200'
                    }`}
                  >
                    {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
