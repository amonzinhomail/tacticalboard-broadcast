import { memo } from 'react';
import { RotateCw, Trash2 } from 'lucide-react';

export const OBJECT_CATALOG = [
  { type: 'cone', label: 'Cone', color: '#f97316' },
  { type: 'disc', label: 'Chapéu', color: '#facc15' },
  { type: 'miniGoal', label: 'Mini-Gol', color: '#ffffff' },
  { type: 'dummy', label: 'Barreira', color: '#eab308' },
  { type: 'ladder', label: 'Escada', color: '#facc15' },
  { type: 'hoop', label: 'Argola', color: '#22d3ee' },
  { type: 'flag', label: 'Bandeira', color: '#ef4444' },
  { type: 'ball', label: 'Bola Extra', color: '#ffffff' },
  { type: 'referee', label: 'Árbitro', color: '#facc15' },
  { type: 'text', label: 'Texto', color: '#facc15' },
];

function ObjectGraphic({ obj }) {
  switch (obj.type) {
    case 'cone':
      return (
        <svg viewBox="0 0 36 42" className="w-7 h-8 drop-shadow-md">
          <ellipse cx="18" cy="36" rx="13" ry="4" fill="#ea580c" stroke="#0f172a" strokeWidth="2" />
          <polygon points="18,4 7,35 29,35" fill="#f97316" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="13.5,19 22.5,19 24.5,25 11.5,25" fill="#ffffff" opacity="0.92" />
        </svg>
      );
    case 'disc':
      return (
        <svg viewBox="0 0 36 22" className="w-7 h-5 drop-shadow-md">
          <ellipse cx="18" cy="14" rx="14" ry="6" fill={obj.color || '#facc15'} stroke="#0f172a" strokeWidth="2" />
          <ellipse cx="18" cy="10" rx="7" ry="3" fill="#fef08a" stroke="#0f172a" strokeWidth="1.5" />
        </svg>
      );
    case 'miniGoal':
      return (
        <svg viewBox="0 0 72 42" className="w-16 h-10 drop-shadow-lg">
          <rect x="6" y="8" width="60" height="28" fill="rgba(255,255,255,0.12)" stroke="#ffffff" strokeWidth="4" rx="2" />
          <path d="M18 8 V36 M30 8 V36 M42 8 V36 M54 8 V36 M6 17 H66 M6 26 H66" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
        </svg>
      );
    case 'dummy':
      return (
        <svg viewBox="0 0 34 52" className="w-7 h-11 drop-shadow-md">
          <circle cx="17" cy="10" r="6" fill="#facc15" stroke="#0f172a" strokeWidth="2" />
          <path d="M7 20 C7 17, 27 17, 27 20 L25 46 L9 46 Z" fill="#eab308" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
          <line x1="11" y1="26" x2="23" y2="26" stroke="#0f172a" strokeWidth="2" opacity="0.5" />
        </svg>
      );
    case 'ladder':
      return (
        <svg viewBox="0 0 110 28" className="w-24 h-7 drop-shadow">
          <line x1="4" y1="5" x2="106" y2="5" stroke="#0f172a" strokeWidth="4" />
          <line x1="4" y1="23" x2="106" y2="23" stroke="#0f172a" strokeWidth="4" />
          {[10, 28, 46, 64, 82, 100].map((x) => (
            <line key={x} x1={x} y1="4" x2={x} y2="24" stroke="#facc15" strokeWidth="4" />
          ))}
        </svg>
      );
    case 'hoop':
      return (
        <svg viewBox="0 0 44 44" className="w-10 h-10 drop-shadow">
          <circle cx="22" cy="22" r="17" fill="rgba(34,211,238,0.12)" stroke={obj.color || '#22d3ee'} strokeWidth="4" />
        </svg>
      );
    case 'flag':
      return (
        <svg viewBox="0 0 32 48" className="w-6 h-10 drop-shadow-md">
          <line x1="8" y1="4" x2="8" y2="44" stroke="#f8fafc" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="9,5 29,12 9,20" fill={obj.color || '#ef4444'} stroke="#0f172a" strokeWidth="1.8" />
        </svg>
      );
    case 'ball':
      return (
        <svg viewBox="0 0 36 36" className="w-5 h-5 drop-shadow-md">
          <circle cx="18" cy="18" r="16" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.2" />
          <polygon points="18,11 23,15 21,21 15,21 13,15" fill="#0f172a" />
          <path d="M18 11 L18 3 M23 15 L31 12 M21 21 L27 29 M15 21 L9 29 M13 15 L5 12" stroke="#0f172a" strokeWidth="1.8" />
        </svg>
      );
    case 'referee':
      return (
        <div className="flex flex-col items-center">
          <span className="text-[8px] font-black px-1.5 py-[1px] rounded bg-slate-950/90 text-amber-300 border border-amber-400/50 mb-0.5 leading-none">
            ARB
          </span>
          <div className="w-6 h-6 rounded-full bg-slate-950 border-2 border-amber-400 flex items-center justify-center shadow-md">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
          </div>
        </div>
      );
    case 'text':
      return (
        <div
          className="px-2.5 py-1 rounded-md font-display font-extrabold uppercase tracking-wider text-sm sm:text-base shadow-xl whitespace-nowrap border"
          style={{
            background: 'rgba(7, 11, 20, 0.88)',
            color: obj.color || '#facc15',
            borderColor: `${obj.color || '#facc15'}99`,
          }}
        >
          {obj.label || 'ZONA'}
        </div>
      );
    default:
      return null;
  }
}

function EquipmentLayer({
  objects = [],
  objectElsRef,
  is3D = false,
  interactive = false,
  selectedObjectId = null,
  onObjectPointerDown,
  onRotateObject,
  onRemoveObject,
}) {
  return (
    <>
      {objects.map((obj) => {
        const isSelected = interactive && selectedObjectId === obj.id;
        const rot = obj.rotation || 0;
        const flatOnGround = ['ladder', 'hoop', 'disc'].includes(obj.type);
        return (
          <div
            key={obj.id}
            ref={(el) => {
              if (!objectElsRef?.current) return;
              if (el) objectElsRef.current.set(obj.id, el);
              else objectElsRef.current.delete(obj.id);
            }}
            onPointerDown={interactive ? (e) => onObjectPointerDown?.(e, obj) : undefined}
            className={`absolute flex flex-col items-center select-none ${
              interactive ? 'cursor-grab active:cursor-grabbing touch-none' : 'pointer-events-none'
            }`}
            style={{
              left: `${(obj.x ?? 0.5) * 100}%`,
              top: `${(obj.y ?? 0.5) * 100}%`,
              transform:
                is3D && !flatOnGround
                  ? `translate(-50%, -82%) rotateX(-17deg) rotate(${rot}deg)`
                  : `translate(-50%, -50%) rotate(${rot}deg)`,
              transformOrigin: 'center bottom',
              zIndex: isSelected ? 47 : Math.round((obj.y ?? 0.5) * 15) + 9,
              filter: isSelected ? 'drop-shadow(0 0 8px rgba(250,204,21,0.95))' : undefined,
              willChange: 'left, top, transform',
            }}
          >
            <ObjectGraphic obj={obj} />

            {/* Subtle Quick Actions when selected on /control */}
            {isSelected && (
              <div
                className="flex items-center gap-1 mt-1 bg-slate-950/95 border border-slate-700 rounded-full px-1.5 py-0.5 shadow-xl"
                style={{ transform: `rotate(${-rot}deg)` }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onRotateObject?.(obj)}
                  className="p-1 text-sky-300 hover:text-white cursor-pointer"
                  title="Girar 45°"
                >
                  <RotateCw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveObject?.(obj.id)}
                  className="p-1 text-rose-400 hover:text-rose-200 cursor-pointer"
                  title="Remover"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

export default memo(EquipmentLayer);
