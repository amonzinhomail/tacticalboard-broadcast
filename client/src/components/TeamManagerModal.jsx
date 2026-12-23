import { useState, useRef, useMemo } from 'react';
import {
  X,
  Upload,
  Trash2,
  Plus,
  ArrowLeftRight,
  Check,
  Edit3,
  Shield,
  Database,
  Search,
  Save,
  Copy,
  ArrowLeft,
  Star,
  UserPlus,
  Sparkles,
} from 'lucide-react';
import { FORMATION_PRESETS } from '../lib/formations.js';
import { SPRITE_OPTIONS, resolveSpriteKeyFromTeam } from '../lib/sprites.js';
import BulkLineupImporter from './BulkLineupImporter.jsx';

function resizeImageToBase64(file, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const QUICK_COLORS = [
  '#dc2626', '#991b1b', '#0284c7', '#1d4ed8', '#15803d',
  '#facc15', '#f97316', '#7c3aed', '#0f172a', '#ffffff',
];

const ROLES = ['GOL', 'ZAG', 'LD', 'LE', 'ALA', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'CA', 'ATA'];

function ClubAvatar({ club, size = 'md' }) {
  const dim = size === 'lg' ? 'w-16 h-16 rounded-2xl text-2xl' : size === 'sm' ? 'w-10 h-10 rounded-xl text-sm' : 'w-12 h-12 rounded-xl text-lg';
  return (
    <div
      className={`${dim} flex items-center justify-center shrink-0 overflow-hidden shadow-lg relative`}
      style={{
        background: club.primaryColor || '#dc2626',
        border: `3px solid ${club.secondaryColor || '#ffffff'}`,
      }}
    >
      {club.crest ? (
        <img
          src={club.crest}
          alt={club.name}
          className="w-full h-full object-contain bg-white/95 p-1"
          draggable={false}
        />
      ) : (
        <span
          className="font-display font-extrabold tracking-tight"
          style={{ color: club.numberColor || '#ffffff' }}
        >
          {club.abbr || 'TIM'}
        </span>
      )}
      {/* Smart Paste Lineup Importer (with automatic web position lookup) */}
      <BulkLineupImporter
        isOpen={Boolean(importerCtx)}
        onClose={() => setImporterCtx(null)}
        teamName={importerCtx?.scope === 'db' ? dbEditingClub?.name : team?.name}
        defaultTarget={importerCtx?.defaultTarget || 'starters'}
        onApply={({ target, mode, players: imported }) => {
          if (importerCtx?.scope === 'db' && dbEditingClub) {
            const isStarterTarget = target === 'starters';
            setDbEditingClub((prev) => {
              const keep =
                mode === 'replace'
                  ? prev.players.filter((p) => Boolean(p.isStarter) !== isStarterTarget)
                  : [...prev.players];
              const mapped = imported.map((p, idx) => ({
                id: `tmp-imp-${Date.now()}-${idx}`,
                number: p.number,
                name: p.name,
                role: p.role,
                isStarter: isStarterTarget ? idx < 11 || mode === 'append' : false,
              }));
              return { ...prev, players: [...keep, ...mapped] };
            });
            onNotify?.(`${imported.length} jogadores inseridos! Clique em "Salvar no Banco".`);
          } else {
            onBulkImportPlayers?.(activeTeamId, { target, mode, players: imported });
            onNotify?.(`${imported.length} ${target === 'starters' ? 'titulares' : 'reservas'} inseridos!`);
          }
        }}
      />
    </div>
  );
}

export default function TeamManagerModal({
  isOpen,
  onClose,
  teams,
  clubs = [],
  initialTeam = 'A',
  initialTab = 'pitch',
  onUpdateTeam,
  onUpdatePlayer,
  onAddPlayer,
  onRemovePlayer,
  onSubstitute,
  onBulkImportPlayers,
  onLoadClubToPitch,
  onSaveTeamToDb,
  onRefreshClubs,
  onNotify,
}) {
  const [mainTab, setMainTab] = useState(initialTab); // 'pitch' | 'library'
  const [activeTeamId, setActiveTeamId] = useState(initialTeam);
  const [selectedSubId, setSelectedSubId] = useState(null);
  const [draggedSubId, setDraggedSubId] = useState(null);
  const [editingPlayerId, setEditingPlayerId] = useState(null);
  const [editDraft, setEditDraft] = useState({ number: '', name: '', role: '' });
  const [newPlayer, setNewPlayer] = useState({ number: '', name: '', role: 'MEI' });

  // Library state
  const [searchQuery, setSearchQuery] = useState('');
  const [dbEditingClub, setDbEditingClub] = useState(null); // null | club draft object
  const [isCreatingNewClub, setIsCreatingNewClub] = useState(false);
  const [dbNewPlayer, setDbNewPlayer] = useState({ number: '', name: '', role: 'MEI', isStarter: false });
  const [dbSaving, setDbSaving] = useState(false);
  const [importerCtx, setImporterCtx] = useState(null); // { scope: 'pitch'|'db', defaultTarget: 'starters'|'reserves' }

  const pitchFileInputRef = useRef(null);
  const dbFileInputRef = useRef(null);

  const filteredClubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.abbr.toLowerCase().includes(q) ||
        (c.defaultFormation || '').toLowerCase().includes(q)
    );
  }, [clubs, searchQuery]);

  if (!isOpen || !teams) return null;

  const team = teams[activeTeamId];
  const starters = (team?.players || []).filter((p) => p.onPitch);
  const subs = (team?.players || []).filter((p) => !p.onPitch);

  const handlePitchCrestUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToBase64(file, 256);
      onUpdateTeam(activeTeamId, { crest: dataUrl });
      onNotify?.('Logomarca atualizada em campo');
    } catch (err) {
      console.error('Erro ao carregar escudo:', err);
    }
    e.target.value = '';
  };

  const handleDbCrestUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !dbEditingClub) return;
    try {
      const dataUrl = await resizeImageToBase64(file, 256);
      setDbEditingClub((prev) => ({ ...prev, crest: dataUrl }));
    } catch (err) {
      console.error('Erro ao carregar escudo:', err);
    }
    e.target.value = '';
  };

  const startEdit = (player) => {
    setEditingPlayerId(player.id);
    setEditDraft({
      number: String(player.number),
      name: player.name,
      role: player.role || '',
    });
  };

  const saveEdit = () => {
    if (!editingPlayerId) return;
    onUpdatePlayer(activeTeamId, editingPlayerId, {
      number: Number(editDraft.number) || 0,
      name: editDraft.name.trim() || 'Jogador',
      role: editDraft.role.trim().toUpperCase().slice(0, 4) || 'MEI',
    });
    setEditingPlayerId(null);
  };

  const handleAddPitchReserve = (e) => {
    e.preventDefault();
    if (!newPlayer.name.trim()) return;
    onAddPlayer(activeTeamId, {
      number: Number(newPlayer.number) || 22,
      name: newPlayer.name.trim(),
      role: newPlayer.role || 'MEI',
    });
    setNewPlayer({ number: '', name: '', role: 'MEI' });
  };

  const performSwap = (outPlayerId, inPlayerId) => {
    if (!outPlayerId || !inPlayerId || outPlayerId === inPlayerId) return;
    onSubstitute(activeTeamId, outPlayerId, inPlayerId);
    setSelectedSubId(null);
    setDraggedSubId(null);
  };

  // ---------- Database Club CRUD ----------
  const openCreateClubForm = () => {
    setIsCreatingNewClub(true);
    setDbEditingClub({
      name: '',
      abbr: '',
      primaryColor: '#1d4ed8',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      crest: null,
      spriteKey: 'csa',
      defaultFormation: '4-3-3',
      players: [
        { id: `tmp-1`, number: 1, name: 'Goleiro', role: 'GOL', isStarter: true },
        { id: `tmp-2`, number: 2, name: 'Lateral D.', role: 'LD', isStarter: true },
        { id: `tmp-3`, number: 3, name: 'Zagueiro 1', role: 'ZAG', isStarter: true },
        { id: `tmp-4`, number: 4, name: 'Zagueiro 2', role: 'ZAG', isStarter: true },
        { id: `tmp-5`, number: 6, name: 'Lateral E.', role: 'LE', isStarter: true },
        { id: `tmp-6`, number: 5, name: 'Volante', role: 'VOL', isStarter: true },
        { id: `tmp-7`, number: 8, name: 'Meia 1', role: 'MC', isStarter: true },
        { id: `tmp-8`, number: 10, name: 'Meia 2', role: 'MEI', isStarter: true },
        { id: `tmp-9`, number: 7, name: 'Ponta D.', role: 'PD', isStarter: true },
        { id: `tmp-10`, number: 9, name: 'Centroavante', role: 'CA', isStarter: true },
        { id: `tmp-11`, number: 11, name: 'Ponta E.', role: 'PE', isStarter: true },
      ],
    });
  };

  const openEditClubForm = (club) => {
    setIsCreatingNewClub(false);
    setDbEditingClub({
      ...club,
      players: (club.players || []).map((p) => ({ ...p })),
    });
  };

  const saveDbClub = async () => {
    if (!dbEditingClub) return;
    if (!dbEditingClub.name.trim()) {
      onNotify?.('Informe o nome do time');
      return;
    }
    setDbSaving(true);
    try {
      const payload = {
        name: dbEditingClub.name.trim(),
        abbr: (dbEditingClub.abbr || dbEditingClub.name.slice(0, 3)).toUpperCase().slice(0, 3),
        primaryColor: dbEditingClub.primaryColor,
        secondaryColor: dbEditingClub.secondaryColor,
        numberColor: dbEditingClub.numberColor,
        crest: dbEditingClub.crest,
        spriteKey: dbEditingClub.spriteKey || 'crb',
        defaultFormation: dbEditingClub.defaultFormation || '4-3-3',
        players: dbEditingClub.players,
      };
      const url = isCreatingNewClub ? '/api/clubs' : `/api/clubs/${dbEditingClub.id}`;
      const method = isCreatingNewClub ? 'POST' : 'PUT';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Falha ao salvar no banco de dados');
      await onRefreshClubs?.();
      onNotify?.(isCreatingNewClub ? `Time "${payload.name}" cadastrado no banco!` : `Time "${payload.name}" atualizado!`);
      setDbEditingClub(null);
      setIsCreatingNewClub(false);
    } catch (err) {
      console.error(err);
      onNotify?.('Erro ao salvar time no banco');
    } finally {
      setDbSaving(false);
    }
  };

  const handleDuplicateClub = async (club) => {
    try {
      const res = await fetch(`/api/clubs/${club.id}/duplicate`, { method: 'POST' });
      if (!res.ok) throw new Error('Erro ao duplicar');
      await onRefreshClubs?.();
      onNotify?.(`Duplicado: ${club.name}`);
    } catch {
      onNotify?.('Erro ao duplicar time');
    }
  };

  const handleDeleteClub = async (club) => {
    if (!window.confirm(`Excluir "${club.name}" permanentemente do banco de dados?`)) return;
    try {
      const res = await fetch(`/api/clubs/${club.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erro ao excluir');
      await onRefreshClubs?.();
      onNotify?.(`Removido do banco: ${club.name}`);
    } catch {
      onNotify?.('Erro ao excluir time');
    }
  };

  const addPlayerToDbDraft = (e) => {
    e.preventDefault();
    if (!dbNewPlayer.name.trim() || !dbEditingClub) return;
    const starterCount = dbEditingClub.players.filter((p) => p.isStarter).length;
    setDbEditingClub((prev) => ({
      ...prev,
      players: [
        ...prev.players,
        {
          id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          number: Number(dbNewPlayer.number) || prev.players.length + 1,
          name: dbNewPlayer.name.trim(),
          role: dbNewPlayer.role || 'MEI',
          isStarter: dbNewPlayer.isStarter || starterCount < 11,
        },
      ],
    }));
    setDbNewPlayer({ number: '', name: '', role: 'MEI', isStarter: false });
  };

  const updateDbDraftPlayer = (idx, patch) => {
    setDbEditingClub((prev) => ({
      ...prev,
      players: prev.players.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  };

  const removeDbDraftPlayer = (idx) => {
    setDbEditingClub((prev) => ({
      ...prev,
      players: prev.players.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-2.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[93vh] flex flex-col rounded-2xl bg-[#0b1220] border border-slate-700/70 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0d1628]">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-amber-400" />
            <h2 className="font-display font-bold text-xl tracking-wide uppercase text-white">
              Times, Logomarcas & Elencos
            </h2>

            {/* Main Mode Switcher: Em Campo vs Banco de Times */}
            <div className="flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800 ml-2">
              <button
                type="button"
                onClick={() => {
                  setMainTab('pitch');
                  setDbEditingClub(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  mainTab === 'pitch'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Em Campo
              </button>
              <button
                type="button"
                onClick={() => setMainTab('library')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  mainTab === 'library'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Banco de Times ({clubs.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mainTab === 'pitch' &&
              ['A', 'B'].map((id) => {
                const t = teams[id];
                const active = activeTeamId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTeamId(id);
                      setSelectedSubId(null);
                      setEditingPlayerId(null);
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-bold text-xs transition cursor-pointer ${
                      active
                        ? 'bg-slate-800 text-white ring-2 ring-amber-400/80'
                        : 'bg-slate-900/70 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border"
                      style={{ background: t.primaryColor, borderColor: t.secondaryColor }}
                    />
                    <span>{t.abbr}</span>
                    <span className="text-[10px] opacity-70 hidden sm:inline">
                      ({id === 'A' ? 'Mand.' : 'Visit.'})
                    </span>
                  </button>
                );
              })}

            <button
              type="button"
              onClick={onClose}
              className="ml-1 p-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ---------- TAB 1: EM CAMPO (LIVE SQUAD EDITOR) ---------- */}
        {mainTab === 'pitch' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Team Identity & Colors */}
            <div className="lg:col-span-4 space-y-3.5">
              <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3.5">
                <div className="flex items-center gap-3">
                  <ClubAvatar club={team} size="lg" />
                  <div className="flex-1 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => pitchFileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer transition"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Enviar Logomarca
                    </button>
                    {team.crest && (
                      <button
                        type="button"
                        onClick={() => onUpdateTeam(activeTeamId, { crest: null })}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-medium text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remover Logomarca
                      </button>
                    )}
                    <input
                      ref={pitchFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePitchCrestUpload}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Nome do Time
                    </label>
                    <input
                      type="text"
                      value={team.name}
                      onChange={(e) => onUpdateTeam(activeTeamId, { name: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Sigla
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={team.abbr}
                      onChange={(e) => onUpdateTeam(activeTeamId, { abbr: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-bold uppercase text-center text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Color pickers */}
                <div className="space-y-2.5 pt-1">
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      <span>Cor da Camisa</span>
                      <input
                        type="color"
                        value={team.primaryColor}
                        onChange={(e) => onUpdateTeam(activeTeamId, { primaryColor: e.target.value })}
                        className="w-7 h-5 rounded cursor-pointer bg-transparent border-0"
                      />
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_COLORS.map((hex) => (
                        <button
                          key={`p-${hex}`}
                          type="button"
                          onClick={() => onUpdateTeam(activeTeamId, { primaryColor: hex })}
                          className={`w-6 h-6 rounded-md border transition cursor-pointer ${
                            team.primaryColor.toLowerCase() === hex.toLowerCase()
                              ? 'ring-2 ring-amber-400 scale-110 border-white'
                              : 'border-slate-700'
                          }`}
                          style={{ background: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Borda / Sec.
                      </label>
                      <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5">
                        <input
                          type="color"
                          value={team.secondaryColor}
                          onChange={(e) => onUpdateTeam(activeTeamId, { secondaryColor: e.target.value })}
                          className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="text-[11px] font-mono text-slate-300 uppercase">{team.secondaryColor}</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Cor Número
                      </label>
                      <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5">
                        <input
                          type="color"
                          value={team.numberColor}
                          onChange={(e) => onUpdateTeam(activeTeamId, { numberColor: e.target.value })}
                          className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                        />
                        <span className="text-[11px] font-mono text-slate-300 uppercase">{team.numberColor}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sprite Kit Picker (Campeonato Alagoano Pixel Art) */}
                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sprite do Uniforme
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SPRITE_OPTIONS.map((sp) => {
                      const active = resolveSpriteKeyFromTeam(team) === sp.key;
                      return (
                        <button
                          key={sp.key}
                          type="button"
                          onClick={() => onUpdateTeam(activeTeamId, { spriteKey: sp.key })}
                          className={`flex flex-col items-center p-1.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'bg-emerald-900/50 border-amber-400 ring-1 ring-amber-400/60'
                              : 'bg-emerald-950/50 border-slate-700 hover:border-slate-500'
                          }`}
                          title={sp.colors}
                        >
                          <img
                            src={sp.src}
                            alt={sp.label}
                            className="w-10 h-10 object-contain"
                            style={{ imageRendering: 'pixelated' }}
                          />
                          <span className="text-[9px] font-bold text-slate-200 mt-0.5 truncate max-w-full">
                            {sp.label.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sync actions with SQLite database */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <button
                    type="button"
                    onClick={() => onSaveTeamToDb?.(activeTeamId, false)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer active:scale-95 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {team.clubId ? 'Atualizar Time no Banco' : 'Salvar Time no Banco'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const customName = window.prompt('Nome para salvar como novo time no banco:', `${team.name} (2)`);
                      if (customName?.trim()) {
                        onSaveTeamToDb?.(activeTeamId, true, customName.trim());
                      }
                    }}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer transition"
                  >
                    <Database className="w-3 h-3 text-amber-400" />
                    Salvar Cópia como Novo Time
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 text-xs text-amber-100/90 leading-relaxed">
                <strong className="text-amber-300">Substituição Rápida:</strong>{' '}
                Arraste um reserva sobre um titular — ou toque no reserva e depois toque no titular que vai sair.
              </div>
            </div>

            {/* Starters List (11) */}
            <div className="lg:col-span-4 flex flex-col rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between gap-1 bg-slate-900">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Titulares ({starters.length})
                </span>
                {selectedSubId ? (
                  <span className="text-[11px] font-semibold text-amber-300 animate-pulse">
                    Toque para substituir
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setImporterCtx({ scope: 'pitch', defaultTarget: 'starters' })}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[10px] font-bold cursor-pointer active:scale-95 transition"
                    title="Colar lista de titulares e buscar posições na internet"
                  >
                    <Sparkles className="w-3 h-3" />
                    Colar Lista
                  </button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70 max-h-[58vh]">
                {starters.map((p) => {
                  const isEditing = editingPlayerId === p.id;
                  return (
                    <div
                      key={p.id}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const incoming = draggedSubId || e.dataTransfer.getData('text/plain');
                        if (incoming) performSwap(p.id, incoming);
                      }}
                      onClick={() => {
                        if (selectedSubId && !isEditing) performSwap(p.id, selectedSubId);
                      }}
                      className={`flex items-center gap-2.5 px-3 py-2 transition ${
                        selectedSubId && !isEditing
                          ? 'hover:bg-amber-400/15 cursor-pointer ring-inset hover:ring-1 hover:ring-amber-400/50'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            value={editDraft.number}
                            onChange={(e) => setEditDraft({ ...editDraft, number: e.target.value })}
                            className="w-12 px-1.5 py-1 rounded bg-slate-950 border border-amber-400 text-xs font-bold text-center text-white"
                          />
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                            onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                            className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-amber-400 text-xs text-white"
                            autoFocus
                          />
                          <input
                            type="text"
                            maxLength={4}
                            value={editDraft.role}
                            onChange={(e) => setEditDraft({ ...editDraft, role: e.target.value })}
                            className="w-12 px-1 py-1 rounded bg-slate-950 border border-slate-600 text-[11px] uppercase text-center text-white"
                          />
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center font-display font-extrabold text-sm shrink-0 shadow"
                            style={{
                              background: team.primaryColor,
                              border: `2px solid ${team.secondaryColor}`,
                              color: team.numberColor,
                            }}
                          >
                            {p.number}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-white truncate">{p.name}</div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {p.role || 'TIT'}
                            </div>
                          </div>
                          {selectedSubId ? (
                            <ArrowLeftRight className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEdit(p);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Reserves List */}
            <div className="lg:col-span-4 flex flex-col rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between bg-slate-900">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  Reservas ({subs.length})
                </span>
                <button
                  type="button"
                  onClick={() => setImporterCtx({ scope: 'pitch', defaultTarget: 'reserves' })}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[10px] font-bold cursor-pointer active:scale-95 transition"
                  title="Colar lista de reservas e buscar posições na internet"
                >
                  <Sparkles className="w-3 h-3" />
                  Colar Lista
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70 max-h-[45vh]">
                {subs.map((p) => {
                  const isEditing = editingPlayerId === p.id;
                  const isSelected = selectedSubId === p.id;
                  return (
                    <div
                      key={p.id}
                      draggable={!isEditing}
                      onDragStart={(e) => {
                        setDraggedSubId(p.id);
                        e.dataTransfer.setData('text/plain', p.id);
                      }}
                      onDragEnd={() => setDraggedSubId(null)}
                      onClick={() => !isEditing && setSelectedSubId(isSelected ? null : p.id)}
                      className={`flex items-center gap-2.5 px-3 py-2 transition cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? 'bg-amber-400/20 ring-1 ring-inset ring-amber-400'
                          : 'hover:bg-slate-800/50'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            value={editDraft.number}
                            onChange={(e) => setEditDraft({ ...editDraft, number: e.target.value })}
                            className="w-12 px-1.5 py-1 rounded bg-slate-950 border border-amber-400 text-xs font-bold text-center text-white"
                          />
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                            onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                            className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-amber-400 text-xs text-white"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-sm shrink-0 bg-slate-800 border border-slate-600 text-slate-200">
                            {p.number}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-slate-100 truncate">{p.name}</div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {p.role || 'RES'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEdit(p);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemovePlayer(activeTeamId, p.id);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleAddPitchReserve}
                className="p-2.5 border-t border-slate-800 bg-slate-950/70 flex items-center gap-1.5"
              >
                <input
                  type="number"
                  placeholder="Nº"
                  value={newPlayer.number}
                  onChange={(e) => setNewPlayer({ ...newPlayer, number: e.target.value })}
                  className="w-12 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-center text-white focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  placeholder="Novo jogador"
                  value={newPlayer.name}
                  onChange={(e) => setNewPlayer({ ...newPlayer, name: e.target.value })}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                />
                <select
                  value={newPlayer.role}
                  onChange={(e) => setNewPlayer({ ...newPlayer, role: e.target.value })}
                  className="px-1.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold text-slate-200"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 cursor-pointer active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ---------- TAB 2: BANCO DE TIMES (SQLITE LIBRARY) ---------- */}
        {mainTab === 'library' && !dbEditingClub && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Search & Create Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar clube, sigla ou formação..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="button"
                onClick={openCreateClubForm}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs uppercase tracking-wider shadow-lg active:scale-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Novo Time no Banco
              </button>
            </div>

            {/* Clubs Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredClubs.map((club) => {
                const stCount = (club.players || []).filter((p) => p.isStarter).length;
                const resCount = (club.players || []).length - stCount;
                const isOnPitchA = teams.A?.clubId === club.id;
                const isOnPitchB = teams.B?.clubId === club.id;

                return (
                  <div
                    key={club.id}
                    className={`rounded-2xl bg-slate-900/80 border p-4 flex flex-col gap-3 transition ${
                      isOnPitchA || isOnPitchB
                        ? 'border-emerald-500/50 shadow-lg shadow-emerald-950/30'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <ClubAvatar club={club} size="md" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-display font-bold text-xl leading-none text-white truncate">
                            {club.name}
                          </h3>
                          {isOnPitchA && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              TIME A
                            </span>
                          )}
                          {isOnPitchB && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-sky-500/20 text-sky-300 border border-sky-500/40">
                              TIME B
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span className="font-bold text-slate-300">{club.abbr}</span>
                          <span>•</span>
                          <span>{club.defaultFormation}</span>
                          <span>•</span>
                          <span>
                            {stCount} tit / {resCount} res
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Load to Pitch Buttons */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadClubToPitch?.(club.id, 'A');
                          onNotify?.(`${club.name} carregado como Time A`);
                        }}
                        className="py-2 px-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer active:scale-95 transition"
                      >
                        → Time A (Mand.)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadClubToPitch?.(club.id, 'B');
                          onNotify?.(`${club.name} carregado como Time B`);
                        }}
                        className="py-2 px-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-200 text-xs font-bold cursor-pointer active:scale-95 transition"
                      >
                        → Time B (Visit.)
                      </button>
                    </div>

                    {/* Manage Buttons */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => openEditClubForm(club)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                        Editar Elenco & Logo
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateClub(club)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                          title="Duplicar time"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClub(club)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                          title="Excluir time"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredClubs.length === 0 && (
              <div className="text-center py-12 text-slate-500 text-sm">
                Nenhum time encontrado no banco de dados. Clique em{' '}
                <strong className="text-amber-400">Novo Time no Banco</strong> para cadastrar.
              </div>
            )}

            <div className="text-[11px] text-slate-500 text-center pt-2">
              Banco de dados local SQLite: <code className="text-slate-400">server/tacticalboard.db</code> • Logomarcas em <code className="text-slate-400">server/uploads/</code>
            </div>
          </div>
        )}

        {/* ---------- TAB 2 SUB-VIEW: CREATE / EDIT CLUB IN SQLITE ---------- */}
        {mainTab === 'library' && dbEditingClub && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setDbEditingClub(null);
                  setIsCreatingNewClub(false);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar à Lista
              </button>

              <span className="font-display font-bold text-lg uppercase tracking-wide text-amber-400">
                {isCreatingNewClub ? 'Cadastrar Novo Clube' : `Editando: ${dbEditingClub.name}`}
              </span>

              <button
                type="button"
                disabled={dbSaving}
                onClick={saveDbClub}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer active:scale-95 transition"
              >
                <Save className="w-4 h-4" />
                {dbSaving ? 'Salvando...' : 'Salvar no Banco'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Club Branding Form */}
              <div className="lg:col-span-4 rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-3.5 h-fit">
                <div className="flex items-center gap-3">
                  <ClubAvatar club={dbEditingClub} size="lg" />
                  <div className="flex-1 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => dbFileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logomarca
                    </button>
                    {dbEditingClub.crest && (
                      <button
                        type="button"
                        onClick={() => setDbEditingClub((prev) => ({ ...prev, crest: null }))}
                        className="w-full text-[11px] text-rose-400 hover:underline cursor-pointer"
                      >
                        Remover imagem
                      </button>
                    )}
                    <input
                      ref={dbFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleDbCrestUpload}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold uppercase text-slate-400 mb-1">
                      Nome do Clube
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Flamengo"
                      value={dbEditingClub.name}
                      onChange={(e) => setDbEditingClub((p) => ({ ...p, name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-slate-400 mb-1">
                      Sigla
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      placeholder="FLA"
                      value={dbEditingClub.abbr}
                      onChange={(e) =>
                        setDbEditingClub((p) => ({ ...p, abbr: e.target.value.toUpperCase() }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm font-bold uppercase text-center text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-400 mb-1">
                    Formação Padrão
                  </label>
                  <select
                    value={dbEditingClub.defaultFormation}
                    onChange={(e) => setDbEditingClub((p) => ({ ...p, defaultFormation: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    {FORMATION_PRESETS.filter((f) => f.category === '11').map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2.5">
                  <label className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-400">
                    <span>Cor Camisa</span>
                    <input
                      type="color"
                      value={dbEditingClub.primaryColor}
                      onChange={(e) => setDbEditingClub((p) => ({ ...p, primaryColor: e.target.value }))}
                      className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_COLORS.map((hex) => (
                      <button
                        key={`dbp-${hex}`}
                        type="button"
                        onClick={() => setDbEditingClub((p) => ({ ...p, primaryColor: hex }))}
                        className={`w-6 h-6 rounded-md border cursor-pointer ${
                          dbEditingClub.primaryColor.toLowerCase() === hex.toLowerCase()
                            ? 'ring-2 ring-amber-400 border-white'
                            : 'border-slate-700'
                        }`}
                        style={{ background: hex }}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 block mb-1">Borda</span>
                      <input
                        type="color"
                        value={dbEditingClub.secondaryColor}
                        onChange={(e) => setDbEditingClub((p) => ({ ...p, secondaryColor: e.target.value }))}
                        className="w-full h-8 rounded bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 block mb-1">Número</span>
                      <input
                        type="color"
                        value={dbEditingClub.numberColor}
                        onChange={(e) => setDbEditingClub((p) => ({ ...p, numberColor: e.target.value }))}
                        className="w-full h-8 rounded bg-slate-950 border border-slate-700 cursor-pointer p-0.5"
                      />
                    </div>
                  </div>
                </div>
                {/* Sprite Kit Picker for DB Club */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <label className="block text-[11px] font-semibold uppercase text-slate-400">
                    Sprite do Uniforme (Alagoano)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SPRITE_OPTIONS.map((sp) => {
                      const active = (dbEditingClub.spriteKey || 'crb') === sp.key;
                      return (
                        <button
                          key={`dbsp-${sp.key}`}
                          type="button"
                          onClick={() => setDbEditingClub((p) => ({ ...p, spriteKey: sp.key }))}
                          className={`flex flex-col items-center p-1.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'bg-emerald-900/50 border-amber-400 ring-1 ring-amber-400/60'
                              : 'bg-emerald-950/50 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          <img
                            src={sp.src}
                            alt={sp.label}
                            className="w-10 h-10 object-contain"
                            style={{ imageRendering: 'pixelated' }}
                          />
                          <span className="text-[9px] font-bold text-slate-200 mt-0.5 truncate max-w-full">
                            {sp.label.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Club Full Squad Editor */}
              <div className="lg:col-span-8 flex flex-col rounded-xl bg-slate-900/75 border border-slate-800 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900">
                  <span className="text-xs font-bold uppercase tracking-wider text-white">
                    Elenco ({dbEditingClub.players.length} jog. —{' '}
                    <span className="text-emerald-400">
                      {dbEditingClub.players.filter((p) => p.isStarter).length} tit.
                    </span>
                    )
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setImporterCtx({ scope: 'db', defaultTarget: 'starters' })}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[10px] font-bold cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Colar Titulares
                    </button>
                    <button
                      type="button"
                      onClick={() => setImporterCtx({ scope: 'db', defaultTarget: 'reserves' })}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-[10px] font-bold cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Colar Reservas
                    </button>
                  </div>
                </div>

                {/* Add player row */}
                <form
                  onSubmit={addPlayerToDbDraft}
                  className="p-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-emerald-400 shrink-0" />
                  <input
                    type="number"
                    placeholder="Nº"
                    value={dbNewPlayer.number}
                    onChange={(e) => setDbNewPlayer((p) => ({ ...p, number: e.target.value }))}
                    className="w-14 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-center text-white"
                  />
                  <input
                    type="text"
                    placeholder="Nome / Apelido do jogador"
                    value={dbNewPlayer.name}
                    onChange={(e) => setDbNewPlayer((p) => ({ ...p, name: e.target.value }))}
                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                  <select
                    value={dbNewPlayer.role}
                    onChange={(e) => setDbNewPlayer((p) => ({ ...p, role: e.target.value }))}
                    className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dbNewPlayer.isStarter}
                      onChange={(e) => setDbNewPlayer((p) => ({ ...p, isStarter: e.target.checked }))}
                      className="accent-emerald-500"
                    />
                    Titular
                  </label>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Adicionar
                  </button>
                </form>

                {/* Players table */}
                <div className="max-h-[46vh] overflow-y-auto divide-y divide-slate-800/70">
                  {dbEditingClub.players.map((p, idx) => (
                    <div key={p.id || idx} className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-800/35">
                      <button
                        type="button"
                        onClick={() => updateDbDraftPlayer(idx, { isStarter: !p.isStarter })}
                        className={`p-1.5 rounded-lg cursor-pointer transition ${
                          p.isStarter ? 'text-amber-400 bg-amber-400/10' : 'text-slate-600 hover:text-slate-300'
                        }`}
                        title={p.isStarter ? 'Titular' : 'Reserva'}
                      >
                        <Star className="w-4 h-4" fill={p.isStarter ? 'currentColor' : 'none'} />
                      </button>
                      <input
                        type="number"
                        value={p.number}
                        onChange={(e) => updateDbDraftPlayer(idx, { number: Number(e.target.value) || 0 })}
                        className="w-13 px-1.5 py-1 rounded bg-slate-950 border border-slate-700/80 text-xs font-bold text-center text-white"
                      />
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) => updateDbDraftPlayer(idx, { name: e.target.value })}
                        className="flex-1 min-w-0 px-2.5 py-1 rounded bg-slate-950 border border-slate-700/80 text-xs text-white"
                      />
                      <select
                        value={p.role}
                        onChange={(e) => updateDbDraftPlayer(idx, { role: e.target.value })}
                        className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700/80 text-[11px] font-bold text-slate-200"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <span
                        className={`text-[10px] font-bold uppercase w-14 text-center hidden sm:inline ${
                          p.isStarter ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {p.isStarter ? 'Titular' : 'Reserva'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDbDraftPlayer(idx)}
                        className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* Smart Paste Lineup Importer (with automatic web position lookup) */}
      <BulkLineupImporter
        isOpen={Boolean(importerCtx)}
        onClose={() => setImporterCtx(null)}
        teamName={importerCtx?.scope === 'db' ? dbEditingClub?.name : team?.name}
        defaultTarget={importerCtx?.defaultTarget || 'starters'}
        onApply={({ target, mode, players: imported }) => {
          if (importerCtx?.scope === 'db' && dbEditingClub) {
            const isStarterTarget = target === 'starters';
            setDbEditingClub((prev) => {
              const keep =
                mode === 'replace'
                  ? prev.players.filter((p) => Boolean(p.isStarter) !== isStarterTarget)
                  : [...prev.players];
              const mapped = imported.map((p, idx) => ({
                id: `tmp-imp-${Date.now()}-${idx}`,
                number: p.number,
                name: p.name,
                role: p.role,
                isStarter: isStarterTarget ? idx < 11 || mode === 'append' : false,
              }));
              return { ...prev, players: [...keep, ...mapped] };
            });
            onNotify?.(`${imported.length} jogadores inseridos! Clique em "Salvar no Banco".`);
          } else {
            onBulkImportPlayers?.(activeTeamId, { target, mode, players: imported });
            onNotify?.(`${imported.length} ${target === 'starters' ? 'titulares' : 'reservas'} inseridos!`);
          }
        }}
      />
    </div>
  );
}
