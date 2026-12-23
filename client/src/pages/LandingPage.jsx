import { useEffect, useState } from 'react';
import { Tablet, Tv, Copy, Check, Radio, ArrowRight, Settings2 } from 'lucide-react';

export default function LandingPage({ onNavigate }) {
  const [network, setNetwork] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  useEffect(() => {
    fetch('/api/network')
      .then((r) => r.json())
      .then(setNetwork)
      .catch(() => {});
  }, []);

  const copyText = (text, key) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const controlUrl = network?.controlUrl || `${window.location.origin}/control`;
  const vmixUrl = network?.vmixUrl || `${window.location.origin}/vmix`;

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,#12243f_0%,#060a12_68%)] text-slate-100 overflow-y-auto">
      <div className="max-w-3xl w-full space-y-8">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold uppercase tracking-widest">
            <Radio className="w-3.5 h-3.5" />
            Sistema Broadcast em Tempo Real
          </div>
          <h1 className="font-display font-extrabold text-5xl sm:text-6xl uppercase tracking-wide text-white">
            Tactical<span className="text-amber-400">Board</span> Broadcast
          </h1>
          <p className="text-slate-400 text-sm sm:text-base max-w-xl mx-auto">
            Análise tática ao vivo sincronizada a 60fps entre o <strong className="text-slate-200">Tablet</strong> do comentarista e a saída limpa <strong className="text-slate-200">Clean Feed</strong> no vMix.
          </p>
        </div>

        {/* Route Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Tablet Control */}
          <div className="rounded-2xl bg-[#0c1425] border border-slate-700/70 p-6 flex flex-col gap-4 shadow-2xl hover:border-amber-400/50 transition">
            <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-400">
              <Tablet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-bold text-2xl uppercase tracking-wide text-white">
                Controlador (Tablet)
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Interface touch em modo paisagem com Telestrator, formações táticas, elencos e controles do vMix.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-slate-950 rounded-lg px-3 py-2 border border-slate-800">
              <code className="text-xs text-emerald-300 truncate flex-1">{controlUrl}</code>
              <button
                type="button"
                onClick={() => copyText(controlUrl, 'control')}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                {copiedKey === 'control' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            {network?.caCertUrl && (
              <a
                href={network.caCertUrl}
                className="text-center text-xs font-semibold text-amber-300 hover:text-amber-200 bg-amber-400/10 border border-amber-400/30 rounded-lg py-2 transition"
              >
                Baixar Certificado SSL para Tablet (iPad / Android)
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/control')}
              className="mt-auto w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm uppercase tracking-wider cursor-pointer active:scale-95 transition"
            >
              Abrir /control
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* vMix Clean Feed */}
          <div className="rounded-2xl bg-[#0c1425] border border-slate-700/70 p-6 flex flex-col gap-4 shadow-2xl hover:border-sky-400/50 transition">
            <div className="w-12 h-12 rounded-xl bg-sky-400/15 border border-sky-400/35 flex items-center justify-center text-sky-400">
              <Tv className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-bold text-2xl uppercase tracking-wide text-white">
                Saída vMix (Clean Feed)
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Browser Input 1920x1080 sem botões, sem scrollbars e sem cursor. Suporta 2D, 3D leve e Fundo Transparente.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-slate-950 rounded-lg px-3 py-2 border border-slate-800">
              <code className="text-xs text-sky-300 truncate flex-1">{vmixUrl}</code>
              <button
                type="button"
                onClick={() => copyText(vmixUrl, 'vmix')}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                {copiedKey === 'vmix' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/vmix')}
              className="mt-auto w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm uppercase tracking-wider cursor-pointer active:scale-95 transition"
            >
              Abrir /vmix
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Arena Config Shortcut */}
        <button
          type="button"
          onClick={() => onNavigate('/config')}
          className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-2xl bg-[#0c1425] border border-slate-700/70 hover:border-emerald-400/50 text-left transition cursor-pointer shadow-xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-bold text-lg uppercase tracking-wide text-white leading-tight">
                Configurar Telões & Comerciais (/config)
              </div>
              <div className="text-xs text-slate-400">
                Troque as telas do estádio e as placas LED por imagem, vídeo MP4, stream ao vivo (HLS) ou placa de captura.
              </div>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-emerald-400 shrink-0" />
        </button>

        {/* Detected Network IPs */}
        {network?.ips?.length > 0 && (
          <div className="rounded-xl bg-slate-900/60 border border-slate-800 px-4 py-3 text-center text-xs text-slate-400">
            IPs locais detectados:{' '}
            {network.ips.map((item, idx) => (
              <span key={item.address}>
                <code className="text-slate-200 font-semibold">{item.address}</code>
                <span className="opacity-60"> ({item.interface})</span>
                {idx < network.ips.length - 1 ? ' • ' : ''}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
