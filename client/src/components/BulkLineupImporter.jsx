import { useState } from 'react';
import { X, Sparkles, Loader2, Check, Globe, Hash, FileText, Trash2 } from 'lucide-react';

const ROLES = ['GOL', 'ZAG', 'LD', 'LE', 'ALA', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'CA', 'ATA'];

export default function BulkLineupImporter({
  isOpen,
  onClose,
  teamName = '',
  defaultTarget = 'starters', // 'starters' | 'reserves'
  onApply,
}) {
  const [text, setText] = useState('');
  const [target, setTarget] = useState(defaultTarget);
  const [mode, setMode] = useState('replace'); // 'replace' | 'append'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);

  if (!isOpen) return null;

  const handleLookup = async () => {
    if (!text.trim()) {
      setError('Cole a lista com número e nome dos jogadores.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/players/import-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, teamName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao buscar posições');
      if (!data.players?.length) {
        setError('Nenhum jogador reconhecido. Use o formato "10 - Nome do Jogador".');
      } else {
        setPreview(data.players);
      }
    } catch (err) {
      setError(err.message || 'Falha ao consultar a internet');
    } finally {
      setLoading(false);
    }
  };

  const updateRow = (idx, patch) => {
    setPreview((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeRow = (idx) => {
    setPreview((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirm = () => {
    if (!preview?.length) return;
    onApply?.({
      target,
      mode,
      players: preview,
    });
    setText('');
    setPreview(null);
    setError(null);
    onClose?.();
  };

  const badgeForSource = (src) => {
    if (src === 'texto') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[9px] font-bold">
          <FileText className="w-2.5 h-2.5" /> Texto
        </span>
      );
    }
    if (src === 'estimado') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-bold">
          <Hash className="w-2.5 h-2.5" /> Nº Est.
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-bold">
        <Globe className="w-2.5 h-2.5" /> {src}
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0b1220] border border-amber-400/40 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0d1628]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="font-display font-bold text-lg uppercase tracking-wide text-white leading-none">
                Colar Lista Automática {teamName ? `— ${teamName}` : ''}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Busca automaticamente na internet a posição de cada jogador (Wikipedia / TheSportsDB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* Options row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setTarget('starters')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  target === 'starters' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Titulares
              </button>
              <button
                type="button"
                onClick={() => setTarget('reserves')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  target === 'reserves' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Reservas
              </button>
            </div>

            <div className="flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  mode === 'replace' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Substituir lista
              </button>
              <button
                type="button"
                onClick={() => setMode('append')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  mode === 'append' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Adicionar ao final
              </button>
            </div>
          </div>

          {/* Step 1: Paste text */}
          {!preview ? (
            <>
              <textarea
                rows={9}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Cole aqui (um por linha):\n\n1 - Matheus Albino\n2 - Hereda\n3 - Saimon\n4 - Fábio Alemão\n5 - Falcão\n6 - Willian Formiga\n7 - Mike\n8 - Rômulo\n9 - Anselmo Ramon\n10 - Gegê\n11 - Léo Pereira`}
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-amber-400"
              />
              {error && (
                <div className="text-xs font-semibold text-rose-300 bg-rose-950/40 border border-rose-500/40 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={handleLookup}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-sm uppercase tracking-wider cursor-pointer active:scale-95 transition"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Buscando posições na internet...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Buscar Posições & Pré-visualizar
                  </>
                )}
              </button>
            </>
          ) : (
            /* Step 2: Review & Edit Preview */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {preview.length} jogadores reconhecidos (revise se precisar)
                </span>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="text-xs font-semibold text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Editar texto
                </button>
              </div>

              <div className="max-h-[45vh] overflow-y-auto rounded-xl border border-slate-800 divide-y divide-slate-800/80 bg-slate-950/70">
                {preview.map((p, idx) => (
                  <div key={idx} className="flex items-center gap-2 px-3 py-2">
                    <input
                      type="number"
                      value={p.number}
                      onChange={(e) => updateRow(idx, { number: Number(e.target.value) || 0 })}
                      className="w-12 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-bold text-center text-white"
                    />
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) => updateRow(idx, { name: e.target.value })}
                      className="flex-1 min-w-0 px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                    />
                    <select
                      value={p.role}
                      onChange={(e) => updateRow(idx, { role: e.target.value })}
                      className="px-2 py-1 rounded bg-slate-900 border border-amber-400/50 text-xs font-bold text-amber-300"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <div className="hidden sm:flex shrink-0 w-28 justify-center" title={p.detail || ''}>
                      {badgeForSource(p.source)}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm uppercase tracking-wider cursor-pointer active:scale-95 transition"
                >
                  <Check className="w-4 h-4" />
                  Inserir {preview.length} {target === 'starters' ? 'Titulares' : 'Reservas'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
