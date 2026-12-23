import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Settings2,
  Tv,
  Tablet,
  Upload,
  Trash2,
  RefreshCw,
  Check,
  Image as ImageIcon,
  Film,
  Radio,
  Camera,
  Type,
  Copy,
  Save,
  Wifi,
  WifiOff,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { getSocket } from '../lib/socket.js';
import Toast from '../components/Toast.jsx';

const MODE_OPTIONS = [
  { id: 'default', label: 'Texto', icon: Type },
  { id: 'image', label: 'Imagem', icon: ImageIcon },
  { id: 'video', label: 'Vídeo', icon: Film },
  { id: 'hls', label: 'Ao Vivo (HLS)', icon: Radio },
  { id: 'camera', label: 'Captura / Cam', icon: Camera },
];

const EMPTY_MEDIA = {
  jumbotronLeft: {
    mode: 'default',
    url: '',
    deviceId: '',
    badge: '● AO VIVO',
    title: 'TACTICALBOARD',
    subtitle: 'BROADCAST STUDIO 3D',
    bgColor: '#091a36',
    accentColor: '#38bdf8',
    textColor: '#ffffff',
  },
  jumbotronRight: {
    mode: 'same',
    url: '',
    deviceId: '',
    badge: '● AO VIVO',
    title: 'TACTICALBOARD',
    subtitle: 'BROADCAST STUDIO 3D',
    bgColor: '#091a36',
    accentColor: '#38bdf8',
    textColor: '#ffffff',
  },
  adBoards: {
    mode: 'default',
    url: '',
    deviceId: '',
    text: 'TACTICALBOARD • BROADCAST LIVE • ANÁLISE TÁTICA •',
    bgColor: '#071426',
    accentColor: '#10b981',
    textColor: '#f8fafc',
    scrollSpeed: 1,
    repeat: 3,
  },
};

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function SurfaceEditor({
  title,
  subtitle,
  cfg,
  allowSame = false,
  isAdBoard = false,
  files = [],
  devices = [],
  onChange,
  onRefreshDevices,
  onQuickUpload,
  uploading,
}) {
  const fileRef = useRef(null);
  const modes = allowSame
    ? [{ id: 'same', label: 'Igual Esq.', icon: Copy }, ...MODE_OPTIONS]
    : MODE_OPTIONS;

  return (
    <section className="rounded-2xl bg-[#0c1425] border border-slate-700/75 p-4 sm:p-5 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-xl uppercase tracking-wide text-white leading-none">
            {title}
          </h2>
          <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
        </div>
        {cfg.mode !== 'same' && cfg.mode !== 'default' && (
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
            Mídia Ativa: {modes.find((m) => m.id === cfg.mode)?.label}
          </span>
        )}
      </div>

      {/* Mode Selector */}
      <div className="flex flex-wrap gap-1.5">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = cfg.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange({ mode: m.id })}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                active
                  ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                  : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Same Mirror Info */}
      {cfg.mode === 'same' && (
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs text-slate-400">
          O Telão Direito está espelhando automaticamente o conteúdo configurado no <strong className="text-white">Telão Esquerdo</strong>.
        </div>
      )}

      {/* Default Text / Colors */}
      {cfg.mode === 'default' && !isAdBoard && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Selo Superior
            </label>
            <input
              type="text"
              value={cfg.badge || ''}
              onChange={(e) => onChange({ badge: e.target.value })}
              placeholder="● AO VIVO"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Título Principal
            </label>
            <input
              type="text"
              value={cfg.title || ''}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="TACTICALBOARD"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Subtítulo
            </label>
            <input
              type="text"
              value={cfg.subtitle || ''}
              onChange={(e) => onChange({ subtitle: e.target.value })}
              placeholder="BROADCAST STUDIO 3D"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cor Fundo</label>
            <input
              type="color"
              value={cfg.bgColor || '#091a36'}
              onChange={(e) => onChange({ bgColor: e.target.value })}
              className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cor Borda</label>
            <input
              type="color"
              value={cfg.accentColor || '#38bdf8'}
              onChange={(e) => onChange({ accentColor: e.target.value })}
              className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cor Texto</label>
            <input
              type="color"
              value={cfg.textColor || '#ffffff'}
              onChange={(e) => onChange({ textColor: e.target.value })}
              className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
            />
          </div>
        </div>
      )}

      {cfg.mode === 'default' && isAdBoard && (
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Texto dos Comerciais LED (separe blocos com • )
            </label>
            <input
              type="text"
              value={cfg.text || ''}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="PATROCINADOR A • PATROCINADOR B • AO VIVO •"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Fundo</label>
              <input
                type="color"
                value={cfg.bgColor || '#071426'}
                onChange={(e) => onChange({ bgColor: e.target.value })}
                className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Barra LED</label>
              <input
                type="color"
                value={cfg.accentColor || '#10b981'}
                onChange={(e) => onChange({ accentColor: e.target.value })}
                className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Texto</label>
              <input
                type="color"
                value={cfg.textColor || '#f8fafc'}
                onChange={(e) => onChange({ textColor: e.target.value })}
                className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
              />
            </div>
          </div>
        </div>
      )}

      {/* Image / Video Upload or URL */}
      {(cfg.mode === 'image' || cfg.mode === 'video') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={cfg.url || ''}
              onChange={(e) => onChange({ url: e.target.value })}
              placeholder={
                cfg.mode === 'image'
                  ? 'URL da imagem ou envie um arquivo PNG/JPG/WEBP...'
                  : 'URL do vídeo (.mp4/.webm) ou envie um arquivo...'
              }
              className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Enviar {cfg.mode === 'image' ? 'Imagem' : 'Vídeo'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={cfg.mode === 'image' ? 'image/*' : 'video/mp4,video/webm,video/quicktime'}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onQuickUpload?.(file, cfg.mode);
                e.target.value = '';
              }}
            />
          </div>

          {/* Quick pick from library */}
          {files.filter((f) => f.kind === cfg.mode).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {files
                .filter((f) => f.kind === cfg.mode)
                .slice(0, 8)
                .map((f) => {
                  const selected = cfg.url === f.url;
                  return (
                    <button
                      key={f.filename}
                      type="button"
                      onClick={() => onChange({ url: f.url })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 inline mr-1" />}
                      {f.filename.replace(/^\d+-/, '')}
                    </button>
                  );
                })}
            </div>
          )}

          {/* Small Live Preview */}
          {cfg.url && (
            <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 max-h-40 flex items-center justify-center">
              {cfg.mode === 'image' ? (
                <img src={cfg.url} alt="Preview" className="max-h-40 object-contain" />
              ) : (
                <video src={cfg.url} muted loop autoPlay playsInline className="max-h-40 object-contain" />
              )}
            </div>
          )}
        </div>
      )}

      {/* HLS / Live Stream URL */}
      {cfg.mode === 'hls' && (
        <div className="space-y-2">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            URL da Transmissão Ao Vivo (HLS `.m3u8` ou stream HTTP)
          </label>
          <input
            type="text"
            value={cfg.url || ''}
            onChange={(e) => onChange({ url: e.target.value })}
            placeholder="Ex: http://localhost:8888/live/stream.m3u8"
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
          />
          <p className="text-[11px] text-slate-400">
            Compatível com feeds HLS gerados por OBS, vMix (via MediaMTX / Nginx-RTMP) ou servidores de live. Use URLs com CORS liberado.
          </p>
        </div>
      )}

      {/* Capture Card / Webcam / vMix Virtual Camera */}
      {cfg.mode === 'camera' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Placa de Captura / Webcam / vMix Virtual Camera
            </label>
            <button
              type="button"
              onClick={onRefreshDevices}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-sky-300 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Listar Câmeras
            </button>
          </div>
          <select
            value={cfg.deviceId || ''}
            onChange={(e) => onChange({ deviceId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
          >
            <option value="">Dispositivo padrão do sistema</option>
            {devices.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Câmera / Captura ${i + 1}`}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-400">
            Dica: ative a saída <strong className="text-slate-200">vMix Virtual Camera</strong> (ou NDI Webcam Input) no PC para jogar o sinal ao vivo direto nos telões 3D sem delay!
          </p>
        </div>
      )}

      {/* Ad board scroll & repeat sliders */}
      {isAdBoard && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800">
          <div>
            <div className="flex justify-between text-[11px] font-bold text-slate-300 mb-1">
              <span>Velocidade de Rolagem</span>
              <span className="text-amber-400">
                {Number(cfg.scrollSpeed) === 0 ? 'Parado' : `${Number(cfg.scrollSpeed ?? 1).toFixed(1)}x`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={3}
              step={0.25}
              value={cfg.scrollSpeed ?? 1}
              onChange={(e) => onChange({ scrollSpeed: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] font-bold text-slate-300 mb-1">
              <span>Repetição nas Placas</span>
              <span className="text-amber-400">{cfg.repeat ?? 3}x</span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              step={1}
              value={cfg.repeat ?? 3}
              onChange={(e) => onChange({ repeat: Number(e.target.value) })}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        </div>
      )}
    </section>
  );
}

export default function ConfigPage({ onNavigate }) {
  const [config, setConfig] = useState(EMPTY_MEDIA);
  const [files, setFiles] = useState([]);
  const [devices, setDevices] = useState([]);
  const [connected, setConnected] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const socketRef = useRef(null);
  const libraryInputRef = useRef(null);
  const toastTimer = useRef(null);

  const notify = useCallback((msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const fetchMedia = useCallback(async () => {
    try {
      const r = await fetch('/api/arena-media');
      const data = await r.json();
      if (data.config) setConfig(data.config);
      if (Array.isArray(data.files)) setFiles(data.files);
    } catch {
      notify('Erro ao carregar mídias do servidor');
    }
  }, [notify]);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        notify('Este navegador não suporta listagem de câmeras (use HTTPS/localhost)');
        return;
      }
      // Request brief permission so device labels populate
      try {
        const tmp = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        tmp.getTracks().forEach((t) => t.stop());
      } catch {
        // user may deny or no camera; still enumerate
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const vids = list.filter((d) => d.kind === 'videoinput');
      setDevices(vids);
      notify(`${vids.length} câmera(s)/captura(s) encontrada(s)`);
    } catch {
      notify('Não foi possível listar dispositivos de vídeo');
    }
  }, [notify]);

  useEffect(() => {
    fetchMedia();
    const socket = getSocket();
    socketRef.current = socket;
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onMediaUpdated = (cfg) => {
      if (cfg) setConfig(cfg);
    };
    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('arenaMedia:updated', onMediaUpdated);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('arenaMedia:updated', onMediaUpdated);
    };
  }, [fetchMedia]);

  const patchSurface = (section, patch) => {
    setConfig((prev) => ({
      ...prev,
      [section]: { ...prev[section], ...patch },
    }));
  };

  const applyLive = async () => {
    setSaving(true);
    try {
      const r = await fetch('/api/arena-media/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!r.ok) throw new Error('Falha ao salvar');
      notify('Aplicado ao vivo no /vmix!');
    } catch {
      notify('Erro ao aplicar configurações');
    } finally {
      setSaving(false);
    }
  };

  const uploadFile = async (file, assignSection = null, assignMode = null) => {
    setUploading(true);
    try {
      const res = await fetch('/api/arena-media/upload', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro no upload');
      if (Array.isArray(data.files)) setFiles(data.files);
      if (assignSection && data.file?.url) {
        const nextCfg = {
          ...config,
          [assignSection]: {
            ...config[assignSection],
            mode: assignMode || data.file.kind,
            url: data.file.url,
          },
        };
        setConfig(nextCfg);
        socketRef.current?.emit('arenaMedia:update', { [assignSection]: nextCfg[assignSection] });
        notify(`Enviado e aplicado: ${file.name}`);
      } else {
        notify(`Arquivo enviado: ${file.name}`);
      }
    } catch (err) {
      notify(err.message || 'Erro ao enviar arquivo');
    } finally {
      setUploading(false);
    }
  };

  const deleteFile = async (filename) => {
    if (!window.confirm(`Excluir "${filename.replace(/^\d+-/, '')}"?`)) return;
    try {
      const r = await fetch(`/api/arena-media/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      const data = await r.json();
      if (Array.isArray(data.files)) setFiles(data.files);
      notify('Arquivo excluído');
    } catch {
      notify('Erro ao excluir arquivo');
    }
  };

  const applyFromLibrary = (section, file) => {
    const patch = { mode: file.kind, url: file.url };
    const next = { ...config, [section]: { ...config[section], ...patch } };
    setConfig(next);
    socketRef.current?.emit('arenaMedia:update', { [section]: next[section] });
    notify(`Aplicado em ${section === 'jumbotronLeft' ? 'Telão Esq.' : section === 'jumbotronRight' ? 'Telão Dir.' : 'Placas LED'}`);
  };

  return (
    <div className="min-h-screen w-full bg-[#060a12] text-slate-100 pb-20">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#090f1d]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate?.('/')}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
              title="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Settings2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-lg sm:text-xl uppercase tracking-wide text-white leading-none truncate">
                Configurar Telões & Comerciais
              </h1>
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                /config — Estádio 3D (/vmix)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold border ${
                connected
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {connected ? 'ONLINE' : 'OFFLINE'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate?.('/control')}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <Tablet className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">/control</span>
            </button>
            <a
              href="/vmix"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-bold text-sky-300"
            >
              <Tv className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Abrir /vmix</span>
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={applyLive}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-extrabold uppercase tracking-wide shadow cursor-pointer active:scale-95 transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Aplicar ao Vivo</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-5 pt-5 space-y-5">
        {/* Jumbotron Left */}
        <SurfaceEditor
          title="Telão Esquerdo (Jumbotron)"
          subtitle="Tela gigante no canto esquerdo do estádio 3D — suporta imagem, vídeo MP4/WEBM, live HLS ou placa de captura."
          cfg={config.jumbotronLeft}
          files={files}
          devices={devices}
          uploading={uploading}
          onChange={(p) => patchSurface('jumbotronLeft', p)}
          onRefreshDevices={refreshDevices}
          onQuickUpload={(file, mode) => uploadFile(file, 'jumbotronLeft', mode)}
        />

        {/* Jumbotron Right */}
        <SurfaceEditor
          title="Telão Direito (Jumbotron)"
          subtitle="Espelha o Telão Esquerdo por padrão, ou pode exibir outro vídeo/live/patrocinador independente."
          cfg={config.jumbotronRight}
          allowSame={true}
          files={files}
          devices={devices}
          uploading={uploading}
          onChange={(p) => patchSurface('jumbotronRight', p)}
          onRefreshDevices={refreshDevices}
          onQuickUpload={(file, mode) => uploadFile(file, 'jumbotronRight', mode)}
        />

        {/* LED Perimeter Ad Boards */}
        <SurfaceEditor
          title="Barra Lateral de Comerciais (Placas LED)"
          subtitle="Placas publicitárias ao redor de todo o campo 3D — aceita texto animado, banner horizontal, vídeo ou stream."
          cfg={config.adBoards}
          isAdBoard={true}
          files={files}
          devices={devices}
          uploading={uploading}
          onChange={(p) => patchSurface('adBoards', p)}
          onRefreshDevices={refreshDevices}
          onQuickUpload={(file, mode) => uploadFile(file, 'adBoards', mode)}
        />

        {/* Uploaded Media Library */}
        <section className="rounded-2xl bg-[#0c1425] border border-slate-700/75 p-4 sm:p-5 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-xl uppercase tracking-wide text-white leading-none">
                Biblioteca de Mídias ({files.length})
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Arquivos salvos localmente em <code>uploads/arena/</code> (máx. 200 MB por arquivo).
              </p>
            </div>
            <div>
              <button
                type="button"
                disabled={uploading}
                onClick={() => libraryInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Enviar Imagem / Vídeo
              </button>
              <input
                ref={libraryInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadFile(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {files.length === 0 ? (
            <div className="rounded-xl bg-slate-900/60 border border-dashed border-slate-700 py-8 text-center text-xs text-slate-400">
              Nenhuma mídia enviada ainda. Clique em <strong className="text-emerald-400">Enviar Imagem / Vídeo</strong> para adicionar banners ou vídeos MP4.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {files.map((f) => (
                <div
                  key={f.filename}
                  className="rounded-xl bg-slate-900/90 border border-slate-800 overflow-hidden flex flex-col"
                >
                  <div className="h-28 bg-slate-950 flex items-center justify-center relative">
                    {f.kind === 'image' ? (
                      <img src={f.url} alt={f.filename} className="w-full h-full object-contain" />
                    ) : (
                      <video src={f.url} muted playsInline className="w-full h-full object-contain" />
                    )}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-black uppercase text-amber-300">
                      {f.kind === 'video' ? 'VÍDEO' : 'IMAGEM'} • {formatBytes(f.size)}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-2">
                    <div className="text-xs font-semibold text-slate-200 truncate" title={f.filename}>
                      {f.filename.replace(/^\d+-/, '')}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => applyFromLibrary('jumbotronLeft', f)}
                        className="flex-1 py-1 rounded bg-slate-800 hover:bg-sky-600/30 text-[10px] font-bold text-slate-200 cursor-pointer"
                      >
                        Telão Esq.
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFromLibrary('jumbotronRight', f)}
                        className="flex-1 py-1 rounded bg-slate-800 hover:bg-sky-600/30 text-[10px] font-bold text-slate-200 cursor-pointer"
                      >
                        Telão Dir.
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFromLibrary('adBoards', f)}
                        className="flex-1 py-1 rounded bg-slate-800 hover:bg-emerald-600/30 text-[10px] font-bold text-slate-200 cursor-pointer"
                      >
                        Placas LED
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFile(f.filename)}
                        className="p-1.5 rounded bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 cursor-pointer"
                        title="Excluir arquivo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <Toast message={toast} />
    </div>
  );
}
