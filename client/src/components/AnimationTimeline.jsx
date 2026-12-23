import { useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Plus,
  Copy,
  Trash2,
  Repeat,
  Save,
  FolderOpen,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
  Film,
  Eye,
  EyeOff,
} from 'lucide-react';

export default function AnimationTimeline({
  isOpen,
  onClose,
  animation,
  savedPlays = [],
  showGhostTrails = true,
  onToggleGhostTrails,
  onCaptureFrame,
  onOverwriteFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onSelectFrame,
  onPlay,
  onPause,
  onStop,
  onSetConfig,
  onClearFrames,
  onSavePlay,
  onLoadPlay,
  onDeletePlay,
}) {
  const [showPlaysPop, setShowPlaysPop] = useState(false);
  const [playName, setPlayName] = useState('');

  if (!isOpen || !animation) return null;

  const frames = animation.frames || [];
  const activeIdx = animation.activeFrameIndex || 0;
  const playing = Boolean(animation.playing);
  const loop = Boolean(animation.loop);
  const speed = Number(animation.speed) || 1;
  const transitionMs = Number(animation.transitionMs) || 1100;

  const handleSave = (e) => {
    e.preventDefault();
    if (!playName.trim() || frames.length === 0) return;
    onSavePlay?.(playName.trim());
    setPlayName('');
  };

  return (
    <div className="shrink-0 z-40 border-t border-slate-700/80 bg-[#090f1d]/97 backdrop-blur-md shadow-[0_-12px_40px_rgba(0,0,0,0.6)]">
      {/* Row 1: Playback & Keyframe Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-800/80">
        {/* Left: Playback Transport */}
        <div className="flex items-center gap-1.5">
          <Film className="w-4 h-4 text-amber-400 mr-0.5 hidden sm:block" />
          <div className="flex items-center bg-slate-950 border border-slate-700/80 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={onStop}
              disabled={frames.length === 0}
              className="p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              title="Voltar ao Quadro 1"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectFrame?.(Math.max(0, activeIdx - 1))}
              disabled={activeIdx <= 0 || frames.length === 0}
              className="p-2 text-slate-300 hover:bg-slate-800 border-l border-slate-800 disabled:opacity-35 cursor-pointer"
              title="Quadro anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={playing ? onPause : onPlay}
              disabled={frames.length < 2 && !playing}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide border-l border-slate-800 transition cursor-pointer disabled:opacity-40 ${
                playing
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{playing ? 'Pausar' : 'Play'}</span>
            </button>
            {playing && (
              <button
                type="button"
                onClick={onStop}
                className="p-2 text-rose-400 hover:bg-rose-950/60 border-l border-slate-800 cursor-pointer"
                title="Parar"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectFrame?.(Math.min(frames.length - 1, activeIdx + 1))}
              disabled={activeIdx >= frames.length - 1 || frames.length === 0}
              className="p-2 text-slate-300 hover:bg-slate-800 border-l border-slate-800 disabled:opacity-35 cursor-pointer"
              title="Próximo quadro"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Loop */}
          <button
            type="button"
            onClick={() => onSetConfig?.({ loop: !loop })}
            className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
              loop
                ? 'bg-sky-500/20 border-sky-400/60 text-sky-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Repetir animação continuamente"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Loop</span>
          </button>

          {/* Speed selector */}
          <select
            value={speed}
            onChange={(e) => onSetConfig?.({ speed: Number(e.target.value) })}
            className="px-2 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-bold text-slate-200 cursor-pointer"
            title="Velocidade da animação"
          >
            <option value={0.5}>0.5x</option>
            <option value={1}>1x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>

          {/* Transition Duration */}
          <select
            value={transitionMs}
            onChange={(e) => onSetConfig?.({ transitionMs: Number(e.target.value) })}
            className="hidden sm:block px-2 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-bold text-slate-200 cursor-pointer"
            title="Duração entre quadros"
          >
            <option value={650}>0.6s</option>
            <option value={1100}>1.1s</option>
            <option value={1600}>1.6s</option>
            <option value={2400}>2.4s</option>
          </select>
        </div>

        {/* Right: Capture Keyframe + Ghost Trails + Saved Plays */}
        <div className="flex items-center gap-1.5 relative">
          <button
            type="button"
            onClick={onToggleGhostTrails}
            className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
              showGhostTrails
                ? 'bg-amber-400/15 border-amber-400/45 text-amber-300'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
            title="Mostrar rastro tracejado do quadro anterior (só no Tablet)"
          >
            {showGhostTrails ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">Rastro</span>
          </button>

          {frames.length > 0 && (
            <button
              type="button"
              onClick={() => onOverwriteFrame?.(activeIdx)}
              className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-[11px] font-bold cursor-pointer active:scale-95"
              title="Atualizar posições do quadro selecionado"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Atualizar #{activeIdx + 1}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onCaptureFrame}
            className="flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide shadow cursor-pointer active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Quadro</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPlaysPop((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
              showPlaysPop
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Salvar / Carregar jogadas"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Jogadas ({savedPlays.length})</span>
          </button>

          {frames.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Apagar todos os quadros da timeline atual?')) onClearFrames?.();
              }}
              className="p-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
              title="Limpar timeline"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {/* Saved Plays Popover */}
          {showPlaysPop && (
            <div className="fixed bottom-28 left-1/2 -translate-x-1/2 sm:translate-x-0 sm:left-auto sm:right-3 sm:bottom-24 w-[min(92vw,300px)] broadcast-panel rounded-xl p-3 shadow-2xl border border-slate-700 space-y-2.5 z-[95]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Jogadas Salvas (SQLite)
              </div>
              <form onSubmit={handleSave} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={playName}
                  onChange={(e) => setPlayName(e.target.value)}
                  placeholder='Ex: "Contra-ataque rápido"'
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={frames.length === 0}
                  className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white cursor-pointer"
                  title="Salvar jogada atual"
                >
                  <Save className="w-4 h-4" />
                </button>
              </form>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {savedPlays.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between gap-1 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadPlay?.(pl.id);
                        setShowPlaysPop(false);
                      }}
                      className="flex-1 text-left text-xs font-semibold text-slate-100 hover:text-amber-300 truncate cursor-pointer"
                    >
                      {pl.name}{' '}
                      <span className="text-[10px] text-slate-400">({pl.frames?.length || 0} q.)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlay?.(pl.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {savedPlays.length === 0 && (
                  <div className="text-[11px] text-slate-500 italic py-2 text-center">
                    Nenhuma jogada salva ainda.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Horizontal Keyframe Strip */}
      <div className="flex items-center gap-2 px-3 py-2 overflow-x-auto no-scrollbar min-h-[62px]">
        {frames.length === 0 ? (
          <div className="w-full text-center text-xs text-slate-400 py-1">
            Monte a posição inicial dos jogadores e clique em{' '}
            <strong className="text-amber-400">+ Quadro</strong>. Depois arraste os jogadores e adicione o próximo quadro para animar!
          </div>
        ) : (
          frames.map((frame, idx) => {
            const isActive = idx === activeIdx;
            const dotEntries = Object.entries(frame.players || {});
            return (
              <div
                key={frame.id || idx}
                className={`group relative shrink-0 flex items-center gap-1.5 rounded-xl border p-1 transition ${
                  isActive
                    ? 'bg-amber-400/15 border-amber-400 shadow-lg shadow-amber-950/30'
                    : 'bg-slate-900/90 border-slate-700/80 hover:border-slate-500'
                }`}
              >
                {/* Mini pitch thumbnail */}
                <button
                  type="button"
                  onClick={() => onSelectFrame?.(idx)}
                  className="relative w-[78px] h-[44px] rounded-md overflow-hidden bg-[#1b5e2e] border border-white/25 cursor-pointer shrink-0"
                  title={`Ir para Quadro ${idx + 1}`}
                >
                  {/* Mini pitch center line */}
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/30" />
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border border-white/30" />
                  {/* Player dots */}
                  {dotEntries.map(([key, pos]) => {
                    const isA = key.startsWith('A:');
                    return (
                      <span
                        key={key}
                        className="absolute w-1.5 h-1.5 rounded-full -translate-x-1/2 -translate-y-1/2"
                        style={{
                          left: `${pos.x * 100}%`,
                          top: `${pos.y * 100}%`,
                          background: isA ? '#ef4444' : '#38bdf8',
                        }}
                      />
                    );
                  })}
                  {/* Ball dot */}
                  {frame.ball && (
                    <span
                      className="absolute w-1.5 h-1.5 rounded-full bg-white ring-1 ring-black -translate-x-1/2 -translate-y-1/2"
                      style={{ left: `${frame.ball.x * 100}%`, top: `${frame.ball.y * 100}%` }}
                    />
                  )}
                  <span className="absolute top-0.5 left-1 text-[9px] font-black text-white drop-shadow">
                    #{idx + 1}
                  </span>
                </button>

                {/* Micro Duplicate / Delete actions */}
                <div className="flex flex-col gap-0.5 pr-0.5">
                  <button
                    type="button"
                    onClick={() => onDuplicateFrame?.(idx)}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                    title="Duplicar quadro"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFrame?.(idx)}
                    className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                    title="Excluir quadro"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
