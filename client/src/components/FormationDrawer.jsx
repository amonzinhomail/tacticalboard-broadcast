import { useState } from 'react';
import { X, Save, Trash2, ArrowLeftRight, Bookmark, LayoutGrid } from 'lucide-react';
import { FORMATION_PRESETS } from '../lib/formations.js';

export default function FormationDrawer({
  isOpen,
  onClose,
  teams,
  customFormations = [],
  onApplyPreset,
  onApplyCustom,
  onSaveCustom,
  onDeleteCustom,
  onInvertSide,
}) {
  const [targetTeam, setTargetTeam] = useState('A');
  const [customName, setCustomName] = useState('');
  const [includeBall, setIncludeBall] = useState(true);

  if (!isOpen || !teams) return null;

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

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-[85] broadcast-panel border-t border-slate-700/80 shadow-[0_-16px_50px_rgba(0,0,0,0.6)] max-h-[65vh] sm:max-h-[55vh] flex flex-col"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <LayoutGrid className="w-4 h-4 text-amber-400" />
          <span className="font-display font-bold uppercase tracking-wider text-base text-white">
            Formações Táticas
          </span>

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
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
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
            Inverter Lado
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

      {/* Content */}
      <div className="p-3.5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Preset Systems */}
        <div className="lg:col-span-7 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Sistemas Pré-definidos ({teams[targetTeam]?.name})
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {FORMATION_PRESETS.map((preset) => {
              const isActive = teams[targetTeam]?.formation === preset.name;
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
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Bookmark className="w-3 h-3 text-emerald-400" />
              Formações Salvas ({customFormations.length})
            </span>
          </div>

          {/* Save Current Form */}
          <form onSubmit={handleSave} className="flex items-center gap-2">
            <input
              type="text"
              placeholder='Ex: "Escanteio Ofensivo"'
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

          {/* Saved list */}
          <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto pt-1">
            {customFormations.map((cf) => (
              <div
                key={cf.id}
                className="flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-700/80 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onApplyCustom(targetTeam, cf)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 cursor-pointer"
                >
                  {cf.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCustom(cf.id)}
                  className="px-2 py-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 border-l border-slate-800 cursor-pointer"
                  title="Excluir formação"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            {customFormations.length === 0 && (
              <span className="text-xs text-slate-500 italic">
                Nenhuma formação personalizada salva ainda.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
