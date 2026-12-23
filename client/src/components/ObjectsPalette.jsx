import { useState } from 'react';
import { X, Trash2, Type, Box } from 'lucide-react';
import { OBJECT_CATALOG } from './EquipmentLayer.jsx';

const TEXT_COLORS = ['#facc15', '#ffffff', '#ef4444', '#22d3ee', '#22c55e'];

export default function ObjectsPalette({ isOpen, onClose, objectsCount = 0, onAddObject, onClearObjects }) {
  const [textValue, setTextValue] = useState('');
  const [textColor, setTextColor] = useState('#facc15');

  if (!isOpen) return null;

  const handleAddText = (e) => {
    e.preventDefault();
    const label = textValue.trim();
    if (!label) return;
    onAddObject({ type: 'text', label, color: textColor, x: 0.5, y: 0.45 });
    setTextValue('');
  };

  return (
    <div className="fixed top-14 right-3 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-[88] w-[320px] sm:w-[460px] broadcast-panel rounded-2xl p-3.5 shadow-2xl border border-slate-700/80 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-amber-400" />
          <span className="font-display font-bold uppercase tracking-wider text-base text-white">
            Objetos & Equipamentos ({objectsCount})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {objectsCount > 0 && (
            <button
              type="button"
              onClick={onClearObjects}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Limpar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Equipment grid */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
        {OBJECT_CATALOG.filter((o) => o.type !== 'text').map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() =>
              onAddObject({
                type: item.type,
                color: item.color,
                x: 0.38 + Math.random() * 0.24,
                y: 0.35 + Math.random() * 0.3,
              })
            }
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-400/70 text-[10px] font-bold text-slate-200 active:scale-95 transition cursor-pointer"
          >
            <span
              className="w-4 h-4 rounded-full border border-white/25 shadow"
              style={{ background: item.color }}
            />
            <span className="truncate max-w-full">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Free Text Tag Inserter */}
      <form onSubmit={handleAddText} className="pt-2 border-t border-slate-800 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <Type className="w-3.5 h-3.5 text-amber-400" />
          <span>Inserir Texto Livre no Campo</span>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            placeholder='Ex: "ZONA 14", "PRESSÃO!", "2º PAU"'
            maxLength={28}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer active:scale-95"
          >
            Inserir
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {TEXT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setTextColor(hex)}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                textColor === hex ? 'ring-2 ring-white scale-110 border-white' : 'border-slate-700'
              }`}
              style={{ background: hex }}
            />
          ))}
        </div>
      </form>
    </div>
  );
}
