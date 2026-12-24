import { useState, useMemo } from 'react';
import { X, Save, Trash2, ArrowLeftRight, Bookmark, LayoutGrid, SlidersHorizontal, Play } from 'lucide-react';
import {
  FORMATION_PRESETS,
  parseFormationPattern,
  computeCustomPatternPositions,
} from '../lib/formations.js';

const QUICK_CUSTOM_PATTERNS = ['4-1-4-1', '5-4-1', '4-2-2-2', '4-3-2-1', '3-6-1', '4-1-2-1-2', '2-3-5', '3-2-2'];

function MiniPitchDots({ positions = [], color = '#ef4444', borderColor = '#ffffff' }) {
  return (
    <svg
      viewBox="0 0 100 58"
      className="w-full h-full rounded bg-[#18572c] border border-white/25"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x="3" y="3" width="94" height="52" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
      <line x1="50" y1="3" x2="50" y2="55" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <circle cx="50" cy="29" r="8" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      {positions
        .filter((p) => !p.bench)
        .map((p, i) => (
          <circle
            key={i}
            cx={p.x * 100}
            cy={p.y * 58}
            r={i === 0 ? 3 : 2.8}
            fill={i === 0 ? '#f97316' : color}
            stroke={borderColor}
            strokeWidth="0.9"
          />
        ))}
    </svg>
  );
}

export default function FormationDrawer({
  isOpen,
  onClose,
  teams,
  sidesInverted = false,
  customFormations = [],
  onApplyPreset,
  onApplyCustom,
  onApplyPattern,
  onSaveCustom,
  onSavePattern,
  onDeleteCustom,
  onInvertSide,
}) {
  const [targetTeam, setTargetTeam] = useState('A');
  const [tab, setTab] = useState('presets'); // 'presets' | 'builder'
  const [customName, setCustomName] = useState('');
  const [includeBall, setIncludeBall] = useState(true);
  const [autoMirror, setAutoMirror] = useState(true);

  // Builder state
  const [pattern, setPattern] = useState('4-1-4-1');
  const [patternName, setPatternName] = useState('');
  const [mentality, setMentality] = useState('balanced'); // 'defensive' | 'balanced' | 'offensive'

  const baseSide = targetTeam === 'A' ? 'left' : 'right';
  const side = sidesInverted ? (baseSide === 'left' ? 'right' : 'left') : baseSide;

  const parsed = useMemo(() => parseFormationPattern(pattern), [pattern]);
  const previewPositions = useMemo(
    () => (parsed.valid ? computeCustomPatternPositions(pattern, side, mentality) : []),
    [parsed.valid, pattern, side, mentality]
  );

  if (!isOpen || !teams) return null;

  const activeTeam = teams[targetTeam];

  const handleSave = (e) => {
    e.preventDefault();
    if (!customName.trim()) return;
    onSaveCustom({
      name: customName.trim(),
      teamId: targetTeam,
      includeBall,
    });
    setCustomName('');
  };

  const handleApplyBuilt = () => {
    if (!parsed.valid || !previewPositions?.length) return;
    const label = (patternName.trim() || pattern.trim()).slice(0, 28);
    onApplyPattern?.(targetTeam, label, previewPositions);
  };

  const handleSaveAndApplyBuilt = () => {
    if (!parsed.valid || !previewPositions?.length) return;
    const label = (patternName.trim() || pattern.trim()).slice(0, 28);
    onSavePattern?.(targetTeam, label, previewPositions);
    setPatternName('');
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[85] broadcast-panel border-t border-slate-700/80 shadow-[0_-16px_50px_rgba(0,0,0,0.6)] max-h-[68vh] sm:max-h-[58vh] flex flex-col">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <LayoutGrid className="w-4 h-4 text-amber-400" />
          <span className="font-display font-bold uppercase tracking-wider text-base text-white">
            Formações
          </span>

          {/* Mode Tabs */}
          <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-700">
            <button
              type="button"
              onClick={() => setTab('presets')}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                tab === 'presets' ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Prontas & Salvas
            </button>
            <button
              type="button"
              onClick={() => setTab('builder')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                tab === 'builder' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              Personalizada
            </button>
          </div>

          {/* Target Team Toggle */}
          <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-700">
            {['A', 'B'].map((id) => {
              const t = teams[id];
              const active = targetTeam === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTargetTeam(id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                    active ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border"
                    style={{ background: t.primaryColor, borderColor: t.secondaryColor }}
                  />
                  {t.abbr} ({t.formation})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onInvertSide}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 text-xs font-bold cursor-pointer active:scale-95 transition"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Inverter Lado</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: Presets & Saved Custom Formations */}
      {tab === 'presets' && (
        <div className="p-3.5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Preset Systems */}
          <div className="lg:col-span-7 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Sistemas Pré-definidos ({activeTeam?.name})
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {FORMATION_PRESETS.map((preset) => {
                const isActive = activeTeam?.formation === preset.name;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(targetTeam, preset)}
                    className={`flex flex-col items-start p-2.5 rounded-xl border text-left transition active:scale-95 cursor-pointer ${
                      isActive
                        ? 'bg-amber-400/20 border-amber-400 text-amber-300 shadow-lg'
                        : 'bg-slate-900/80 border-slate-700/80 text-white hover:border-slate-500 hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="font-display font-extrabold text-base leading-none">
                      {preset.name}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-1 line-clamp-1">
                      {preset.category === '7' ? 'Futebol 7' : 'Futebol 11'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Formations + Save Current */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Bookmark className="w-3 h-3 text-emerald-400" />
                Formações Salvas ({customFormations.length})
              </span>
              <label className="flex items-center gap-1 text-[10px] font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMirror}
                  onChange={(e) => setAutoMirror(e.target.checked)}
                  className="accent-sky-400"
                />
                Espelhar p/ time oposto
              </label>
            </div>

            {/* Save Current Pitch Positions */}
            <form onSubmit={handleSave} className="flex items-center gap-2">
              <input
                type="text"
                placeholder='Salvar atual — Ex: "Escanteio Ofensivo"'
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
              />
              <label className="flex items-center gap-1 text-[11px] text-slate-300 whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBall}
                  onChange={(e) => setIncludeBall(e.target.checked)}
                  className="accent-emerald-400"
                />
                Bola
              </label>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer active:scale-95 transition"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar
              </button>
            </form>

            {/* Saved list with mini-pitch thumbnails */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pt-1">
              {customFormations.map((cf) => (
                <div
                  key={cf.id}
                  className="flex items-center gap-2 rounded-xl bg-slate-900 border border-slate-700/80 p-1.5"
                >
                  <button
                    type="button"
                    onClick={() => onApplyCustom(targetTeam, cf, { mirror: autoMirror })}
                    className="flex items-center gap-2 flex-1 min-w-0 text-left hover:bg-slate-800 rounded-lg p-1 transition cursor-pointer"
                  >
                    <div className="w-12 h-7 shrink-0">
                      <MiniPitchDots
                        positions={cf.positions || []}
                        color={activeTeam?.primaryColor}
                        borderColor={activeTeam?.secondaryColor}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100 truncate">{cf.name}</div>
                      <div className="text-[9px] text-slate-400">
                        {(cf.positions || []).filter((p) => !p.bench).length} jog.
                        {cf.team ? ` • Orig: ${cf.team}` : ''}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustom(cf.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg cursor-pointer shrink-0"
                    title="Excluir formação"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {customFormations.length === 0 && (
                <span className="text-xs text-slate-500 italic col-span-full">
                  Nenhuma formação personalizada salva ainda.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Custom Formation Pattern Builder */}
      {tab === 'builder' && (
        <div className="p-3.5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Desenho Tático (ex: 4-1-4-1)
                </label>
                <input
                  type="text"
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value)}
                  placeholder="Ex: 4-1-4-1, 3-6-1, 4-2-2-2"
                  className={`w-full px-3 py-2 rounded-lg bg-slate-950 border text-sm font-display font-bold tracking-wider text-white focus:outline-none ${
                    parsed.valid
                      ? 'border-emerald-500/70 focus:border-emerald-400'
                      : 'border-rose-500 focus:border-rose-400'
                  }`}
                />
                <div className={`text-[10px] mt-1 font-semibold ${parsed.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {parsed.valid
                    ? `Válida: Goleiro + ${parsed.totalOutfield} jogadores de linha (${parsed.lines.length} linhas)`
                    : 'Use números de 1 a 8 separados por "-" somando até 10 de linha (ex: 4-1-4-1).'}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Nome (opcional)
                </label>
                <input
                  type="text"
                  value={patternName}
                  onChange={(e) => setPatternName(e.target.value)}
                  placeholder={`Ex: "Bloco Baixo ${pattern || '4-1-4-1'}"`}
                  maxLength={32}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Quick pattern chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CUSTOM_PATTERNS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => setPattern(qp)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    pattern.trim() === qp
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Mentality / Depth */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Altura das Linhas:
              </span>
              {[
                { id: 'defensive', label: 'Defensiva' },
                { id: 'balanced', label: 'Equilibrada' },
                { id: 'offensive', label: 'Ofensiva' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMentality(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    mentality === m.id
                      ? 'bg-sky-500 border-sky-300 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={!parsed.valid}
                onClick={handleApplyBuilt}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-extrabold uppercase tracking-wide cursor-pointer active:scale-95 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Aplicar em {activeTeam?.abbr}
              </button>
              <button
                type="button"
                disabled={!parsed.valid}
                onClick={handleSaveAndApplyBuilt}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold uppercase tracking-wide cursor-pointer active:scale-95 transition"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar & Aplicar
              </button>
            </div>
          </div>

          {/* Live Mini-Pitch Preview */}
          <div className="md:col-span-5 flex flex-col items-center gap-1.5">
            <div className="w-full max-w-[300px] aspect-[16/9]">
              <MiniPitchDots
                positions={previewPositions || []}
                color={activeTeam?.primaryColor}
                borderColor={activeTeam?.secondaryColor}
              />
            </div>
            <span className="text-[10px] font-semibold text-slate-400">
              Prévia ao vivo — {activeTeam?.name} ({side === 'left' ? 'ataca →' : '← ataca'})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
