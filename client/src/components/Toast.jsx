export default function Toast({ message }) {
  if (!message) return null;
  return (
    <div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] broadcast-panel px-4 py-2 rounded-full shadow-2xl border border-amber-400/35 pointer-events-none"
    >
      <span className="text-xs font-semibold tracking-wide text-slate-100">{message}</span>
    </div>
  );
}
