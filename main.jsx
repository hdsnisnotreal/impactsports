import React, { useState, useMemo } from 'react';
import { 
  Flame, 
  Trash2,
  X,
  ChevronDown,
  PlusCircle,
  Info,
  Zap,
  ClipboardList,
  Layers,
  Camera,
  CheckCircle2,
  History,
  Star,
  Award,
  Clock,
  ChevronUp,
  Maximize2,
  Minimize2,
  AlertTriangle
} from 'lucide-react';

const CATEGORIES = {
  Offense: {
    '3pt_make': 0.45,
    '2pt_make': 0.32,
    'ft_make': 0.15,
    'assist': 0.15,
    'oreb': 0.14,
    'miss_fg': -0.25,
    'miss_ft': -0.15,
    'airball': -0.30
  },
  Defense: {
    'steal': 0.60,
    'block': 0.55,
    'dreb': 0.13,
    'drawn_charge': 0.25
  },
  Others: {
    'turnover': -0.65,
    'foul_committed': -0.20,
    'technical_foul': -0.50
  }
};

const BASE_VALUES = {
    ...CATEGORIES.Offense,
    ...CATEGORIES.Defense,
    ...CATEGORIES.Others
};

const MULTIPLIERS = {
  DAGGER: 1.5,
  LEAD_CHANGE: 1.3,
  TIED_UP: 1.2,
  STREAK_3: 1.1,
  STREAK_5: 1.25
};

const RATING_TIERS = [
  { range: "+12.0+", label: "Legendary", color: "text-amber-400", bg: "bg-amber-400/10", border: "border-amber-400/20", desc: "A \"Game Score\" for the ages. Multiple \"Daggers\" or lead changes in the clutch. Total dominance." },
  { range: "+8.0 to +11.9", label: "Elite", color: "text-purple-400", bg: "bg-purple-400/10", border: "border-purple-400/20", desc: "You were the best player on the floor. High efficiency, high streak count, and came up big in winning time." },
  { range: "+5.0 to +7.9", label: "All-Star", color: "text-blue-400", bg: "bg-blue-400/10", border: "border-blue-400/20", desc: "A very strong performance. You likely led the team in scoring or had a high-impact \"double-double.\"" },
  { range: "+2.0 to +4.9", label: "Solid Starter", color: "text-emerald-400", bg: "bg-emerald-400/10", border: "border-emerald-400/20", desc: "You played your role well. More \"makes\" than \"misses\" and contributed to the flow of the game." },
  { range: "0.0 to +1.9", label: "Role Player", color: "text-zinc-300", bg: "bg-zinc-800/50", border: "border-zinc-700/50", desc: "Neutral impact. You did some good things but might have had a few turnovers or fouls that balanced it out." },
  { range: "-2.0 to -0.1", label: "Off-Night", color: "text-orange-400", bg: "bg-orange-400/10", border: "border-orange-400/20", desc: "Struggled with efficiency. Too many missed shots or defensive lapses." },
  { range: "-3.0 or lower", label: "Liability", color: "text-rose-500", bg: "bg-rose-500/10", border: "border-rose-500/20", desc: "High turnover count, foul trouble, and \"Airballs\" or technical fouls heavily weighed down the team." }
];

const App = () => {
  const [playerName, setPlayerName] = useState("My Player");
  const [plays, setPlays] = useState([]);
  const [mode, setMode] = useState('NBA'); 
  const [activeCategory, setActiveCategory] = useState('Offense');
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isSnapshotOpen, setIsSnapshotOpen] = useState(false);
  const [isMainBoxMinimized, setIsMainBoxMinimized] = useState(false);
  
  // Dialog States
  const [dialog, setDialog] = useState({ open: false, type: null, data: null });

  const [teamScore, setTeamScore] = useState(0);
  const [opponentScore, setOpponentScore] = useState(0);
  const [currentPlayType, setCurrentPlayType] = useState('3pt_make');
  const [period, setPeriod] = useState(1); 
  const [minutesLeft, setMinutesLeft] = useState(mode === 'NBA' ? 12 : 20);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [snapshotView, setSnapshotView] = useState('overall');

  const getMultiplierData = (playType, timeStr, scoreStr, currentStreak) => {
    let multiplier = 1.0;
    const notes = [];
    const isPositive = BASE_VALUES[playType] > 0;
    if (!isPositive) return { multiplier, notes };

    const scores = scoreStr.split('-').map(Number);
    if (scores.length === 2) {
      const [team, opp] = scores;
      const points = playType.includes('3pt') ? 3 : playType.includes('2pt') ? 2 : playType.includes('ft') ? 1 : 0;
      const prevTeamScore = team - points;
      
      if (prevTeamScore < opp && team > opp) {
        multiplier *= MULTIPLIERS.LEAD_CHANGE;
        notes.push({ label: "LEAD CHANGE", color: "bg-blue-500/20 text-blue-400 border-blue-500/30" });
      } else if (prevTeamScore < opp && team === opp) {
        multiplier *= MULTIPLIERS.TIED_UP;
        notes.push({ label: "GAME TIED", color: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30" });
      }

      // Updated Dagger Logic: Up 9+ with < 30s in Q4/H2/OT
      const isClutchPeriod = (timeStr.includes('Q4') || timeStr.includes('H2') || timeStr.includes('OT'));
      const isFinalSeconds = parseInt(minutesLeft) === 0 && parseInt(secondsLeft) < 30;
      const isUpBig = (team - opp) >= 9;

      if (isClutchPeriod && isFinalSeconds && isUpBig) {
        multiplier *= MULTIPLIERS.DAGGER;
        notes.push({ label: "DAGGER", color: "bg-amber-500/20 text-amber-400 border-amber-500/30" });
      }
    }

    if (currentStreak >= 4) {
      multiplier *= MULTIPLIERS.STREAK_5;
      notes.push({ label: "ON FIRE", color: "bg-red-500/20 text-red-400 border-red-500/30" });
    } else if (currentStreak >= 2) {
      multiplier *= MULTIPLIERS.STREAK_3;
      notes.push({ label: "STREAKING", color: "bg-orange-500/20 text-orange-400 border-orange-500/30" });
    }

    return { multiplier, notes };
  };

  const streakStats = useMemo(() => {
    let currentStreak = 0;
    const reversedPlays = [...plays].reverse();
    for (const play of reversedPlays) {
      if (play.isPositive && ['3pt_make', '2pt_make', 'ft_make'].includes(play.type)) currentStreak += 1;
      else if (BASE_VALUES[play.type] < 0) currentStreak = 0;
    }
    return { 
      count: currentStreak, 
      color: currentStreak >= 5 ? 'text-red-500' : currentStreak >= 3 ? 'text-orange-400' : 'text-white',
      flameClass: currentStreak >= 5 ? 'text-red-500 fill-red-500 animate-bounce' : currentStreak >= 3 ? 'text-orange-500 fill-orange-500' : 'text-zinc-700'
    };
  }, [plays]);

  const totalImpactRating = useMemo(() => {
    const sum = plays.reduce((acc, play) => acc + play.rating, 0);
    return sum.toFixed(2);
  }, [plays]);

  const currentTier = useMemo(() => {
    const score = parseFloat(totalImpactRating);
    if (score >= 12.0) return RATING_TIERS[0];
    if (score >= 8.0) return RATING_TIERS[1];
    if (score >= 5.0) return RATING_TIERS[2];
    if (score >= 2.0) return RATING_TIERS[3];
    if (score >= 0.0) return RATING_TIERS[4];
    if (score >= -2.0) return RATING_TIERS[5];
    return RATING_TIERS[6];
  }, [totalImpactRating]);

  const topPlays = useMemo(() => [...plays].sort((a, b) => b.rating - a.rating).slice(0, 8), [plays]);

  const playsByQuarter = useMemo(() => {
    const quarters = {};
    plays.forEach(p => {
      const qKey = p.period === 5 ? 'OT' : p.period;
      if (!quarters[qKey]) quarters[qKey] = [];
      quarters[qKey].push(p);
    });
    const result = {};
    Object.keys(quarters).forEach(q => {
      result[q] = [...quarters[q]].sort((a, b) => b.rating - a.rating).slice(0, 3);
    });
    return result;
  }, [plays]);

  const addPlay = () => {
    const periodLabel = period === 5 ? 'OT' : (mode === 'NBA' ? `Q${period}` : `H${period}`);
    const timeTag = `${periodLabel} ${minutesLeft}:${secondsLeft.toString().padStart(2, '0')}`;
    const scoreTag = `${teamScore}-${opponentScore}`;
    const { multiplier, notes } = getMultiplierData(currentPlayType, timeTag, scoreTag, streakStats.count);
    const newPlay = {
      id: Date.now(),
      type: currentPlayType,
      rating: (BASE_VALUES[currentPlayType] || 0) * multiplier,
      time: timeTag,
      period: period,
      scoreDisplay: scoreTag,
      notes: notes,
      isPositive: BASE_VALUES[currentPlayType] > 0
    };
    setPlays([newPlay, ...plays]);
  };

  const handleClearSession = () => {
    setDialog({ 
      open: true, 
      type: 'CLEAR_SESSION', 
      title: 'Reset Session?',
      message: 'This will permanently erase all logged plays and reset the impact rating to 0.00.'
    });
  };

  const handleModeSwitch = (newMode) => {
    if (mode === newMode) return;
    if (plays.length > 0) {
      setDialog({
        open: true,
        type: 'SWITCH_MODE',
        title: `Switch to ${newMode}?`,
        message: 'Switching game modes will clear your current session data as the quarter/half structures are different.',
        data: newMode
      });
    } else {
      setMode(newMode);
      setPeriod(1);
      setMinutesLeft(newMode === 'NBA' ? 12 : 20);
    }
  };

  const confirmDialog = () => {
    if (dialog.type === 'CLEAR_SESSION') {
      setPlays([]);
    } else if (dialog.type === 'SWITCH_MODE') {
      setMode(dialog.data);
      setPlays([]);
      setPeriod(1);
      setMinutesLeft(dialog.data === 'NBA' ? 12 : 20);
    }
    setDialog({ open: false, type: null, data: null });
  };

  const formatName = (key) => key.replace(/_/g, ' ').toUpperCase();

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 md:p-8 font-sans">
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #18181b; border-radius: 10px; }
      `}</style>

      {/* Custom Confirmation Dialog */}
      {dialog.open && (
        <div className="fixed inset-0 z-[1000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in duration-200">
          <div className="bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl space-y-6">
            <div className="flex items-center gap-4 text-rose-500">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center">
                <AlertTriangle size={24} />
              </div>
              <h3 className="text-xl font-black uppercase italic tracking-tight">{dialog.title}</h3>
            </div>
            <p className="text-sm text-zinc-400 font-medium leading-relaxed">{dialog.message}</p>
            <div className="flex gap-3">
              <button onClick={() => setDialog({ open: false })} className="flex-1 py-4 rounded-xl bg-zinc-800 text-zinc-400 font-black uppercase text-[10px] tracking-widest hover:bg-zinc-700 transition-all">Cancel</button>
              <button onClick={confirmDialog} className="flex-1 py-4 rounded-xl bg-rose-600 text-white font-black uppercase text-[10px] tracking-widest hover:bg-rose-500 transition-all shadow-lg shadow-rose-600/20">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Overlay */}
      {isSnapshotOpen && (
        <div className="fixed inset-0 z-[600] bg-black flex flex-col animate-in fade-in zoom-in-95 duration-300">
          <div className="max-w-6xl mx-auto w-full flex-1 flex flex-col p-6 md:p-12">
            <div className="flex justify-between items-start mb-12">
              <div className="space-y-2 max-w-[70%]">
                <p className="text-[10px] font-black uppercase tracking-[0.5em] text-zinc-500">Official Impact Report</p>
                {/* Adjusted name size and overflow handling */}
                <h2 className="text-4xl md:text-5xl font-black italic uppercase tracking-tighter break-words leading-none">
                  {playerName}
                </h2>
                <div className="flex items-center gap-4 pt-2">
                  <span className={`px-4 py-1 border rounded-full text-[10px] font-black uppercase tracking-widest ${currentTier.bg} ${currentTier.color} ${currentTier.border}`}>
                    {currentTier.label} Status
                  </span>
                  <span className="text-indigo-400 font-black text-[10px] uppercase tracking-widest">{plays.length} Records Analyzed</span>
                </div>
              </div>
              <button onClick={() => setIsSnapshotOpen(false)} className="p-4 bg-zinc-900 rounded-full hover:bg-white hover:text-black transition-all">
                <X size={24} />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 flex-1">
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-[3rem] p-10 text-center relative overflow-hidden group">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500"></div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-2">Impact Rating</p>
                  <p className={`text-8xl font-black italic tracking-tighter ${parseFloat(totalImpactRating) >= 0 ? 'text-white' : 'text-rose-500'}`}>
                    {totalImpactRating}
                  </p>
                  <div className="mt-8 pt-8 border-t border-zinc-800/50">
                    <p className={`text-xl font-black uppercase tracking-widest ${currentTier.color}`}>{currentTier.label}</p>
                    <p className="text-[10px] text-zinc-500 font-medium mt-2 leading-relaxed px-4">{currentTier.desc}</p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <button onClick={() => setSnapshotView('overall')} className={`flex items-center justify-between p-6 rounded-3xl border transition-all font-black uppercase text-[10px] tracking-widest ${snapshotView === 'overall' ? 'bg-white text-black' : 'bg-black border-zinc-800 text-zinc-500 hover:border-zinc-700'}`}>
                    Top Impact Plays <Star size={14} />
                  </button>
                  <button onClick={() => setSnapshotView('quarters')} className={`flex items-center justify-between p-6 rounded-3xl border transition-all font-black uppercase text-[10px] tracking-widest ${snapshotView === 'quarters' ? 'bg-white text-black' : 'bg-black border-zinc-800 text-zinc-500 hover:border-zinc-700'}`}>
                    Period History <History size={14} />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-3 bg-zinc-900/30 border border-zinc-800/50 rounded-[3rem] p-10 overflow-y-auto custom-scrollbar">
                {snapshotView === 'overall' ? (
                  <div className="space-y-4">
                    {topPlays.map((play, idx) => (
                      <div key={play.id} className="group bg-black/40 border border-zinc-800/50 p-6 rounded-3xl flex items-center justify-between hover:border-indigo-500/50 transition-all">
                        <div className="flex items-center gap-6">
                          <span className="text-2xl font-black text-zinc-800 group-hover:text-indigo-500/20">0{idx + 1}</span>
                          <div>
                            <p className="font-black text-lg uppercase flex items-center gap-3">
                              {formatName(play.type)}
                              {play.notes?.map(n => <span key={n.label} className={`px-2 py-0.5 rounded-md text-[8px] border ${n.color}`}>{n.label}</span>)}
                            </p>
                            <p className="text-[10px] font-bold text-zinc-600 uppercase mt-1">{play.time} • {play.scoreDisplay}</p>
                          </div>
                        </div>
                        <p className="text-2xl font-black italic">+{play.rating.toFixed(2)}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-12">
                    {Object.keys(playsByQuarter).sort().map(q => (
                      <div key={q} className="space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-indigo-400 border-b border-indigo-500/20 pb-2">Period {q} Leaders</h4>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {playsByQuarter[q].map(p => (
                            <div key={p.id} className="bg-black/60 border border-zinc-800 p-5 rounded-2xl">
                              <p className="text-[8px] font-black text-zinc-500 mb-2">{p.time}</p>
                              <p className="font-black text-[11px] uppercase truncate mb-1">{formatName(p.type)}</p>
                              <p className="text-indigo-400 font-black italic text-lg">+{p.rating.toFixed(2)}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Info Modal */}
      {isInfoOpen && (
        <div className="fixed inset-0 z-[500] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-[3rem] max-w-2xl w-full p-10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500"></div>
            <button onClick={() => setIsInfoOpen(false)} className="absolute top-6 right-6 text-zinc-500 hover:text-white"><X /></button>
            <h2 className="text-2xl font-black italic uppercase mb-8 tracking-tighter flex items-center gap-3">
              <Award className="text-indigo-400" /> Rating Tiers
            </h2>
            <div className="space-y-3 max-h-[70vh] overflow-y-auto custom-scrollbar pr-4">
               {RATING_TIERS.map((tier) => (
                 <div key={tier.label} className={`p-5 rounded-3xl border flex items-start gap-5 ${tier.bg} ${tier.border}`}>
                    <div className="w-24 shrink-0">
                      <p className={`text-[9px] font-black uppercase tracking-widest ${tier.color} mb-1`}>{tier.range}</p>
                      <p className="font-black text-xs uppercase tracking-tight">{tier.label}</p>
                    </div>
                    <p className="text-[11px] text-zinc-400 font-medium leading-relaxed">{tier.desc}</p>
                 </div>
               ))}
            </div>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-8">
          <div className="space-y-3">
            <h1 className="flex items-center gap-2 uppercase italic tracking-tighter">
              <span className="bg-white text-black px-4 py-2 rounded-sm text-4xl font-black">IMPACT</span>
              <span className="text-zinc-500 text-3xl font-black">SPORTS</span>
            </h1>
            <div className="flex items-center gap-3">
              <div className="flex flex-col">
                  <p className="text-[8px] font-black text-zinc-600 uppercase tracking-widest ml-1 mb-1">Target Player</p>
                  <input value={playerName} onChange={(e) => setPlayerName(e.target.value)} className="bg-transparent border-none text-zinc-300 font-bold tracking-[0.1em] text-xl outline-none hover:text-white transition-colors border-b border-zinc-900 focus:border-indigo-500 px-1" />
              </div>
            </div>
          </div>
          
          {/* Rating & Streak Indicators */}
          <div className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 flex items-center gap-8 shadow-2xl relative">
            <div className="absolute -top-2 -right-2 flex gap-2">
                <button onClick={() => setIsSnapshotOpen(true)} className="w-7 h-7 bg-indigo-600 text-white rounded-full flex items-center justify-center hover:scale-110 transition-all border border-indigo-500/50 shadow-lg shadow-indigo-600/30">
                    <Camera size={14} />
                </button>
                <button onClick={() => setIsInfoOpen(true)} className="w-7 h-7 bg-zinc-800 text-zinc-400 rounded-full flex items-center justify-center hover:bg-white hover:text-black transition-all border border-zinc-700">
                    <Info size={14} />
                </button>
            </div>
            <div className="text-center">
              <p className="text-[9px] uppercase font-black text-zinc-600 tracking-widest mb-1">Impact Rating</p>
              <p className={`text-4xl font-black italic ${parseFloat(totalImpactRating) >= 0 ? 'text-white' : 'text-rose-500'}`}>{totalImpactRating}</p>
            </div>
            <div className="h-10 w-[1px] bg-zinc-800"></div>
            <div className="text-center">
              <p className="text-[9px] uppercase font-black text-zinc-600 tracking-widest mb-1">Live Streak</p>
              <div className="flex items-center gap-2">
                 <p className={`text-4xl font-black ${streakStats.color}`}>{streakStats.count}</p>
                 <Flame size={20} className={streakStats.flameClass} />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Main Entry Box */}
          <div className="lg:col-span-5 self-start">
            <div className={`bg-zinc-900/30 border-2 rounded-[2.5rem] transition-all duration-300 relative overflow-hidden ${mode === 'NBA' ? 'border-[#1D428A]' : 'border-zinc-700'} ${isMainBoxMinimized ? 'p-4' : 'p-8 space-y-6'}`}>
              
              {/* Box Controls */}
              <div className="absolute top-4 right-4 flex items-center gap-1.5 z-10">
                 <button 
                  onClick={handleClearSession}
                  className="p-2 bg-zinc-800/50 text-rose-500 rounded-xl hover:bg-rose-500 hover:text-white transition-all"
                  title="Clear Session"
                >
                  <Trash2 size={14} />
                </button>
                <button 
                  onClick={() => setIsMainBoxMinimized(!isMainBoxMinimized)}
                  className="p-2 bg-zinc-800/50 text-zinc-500 rounded-xl hover:bg-white hover:text-black transition-all"
                >
                  {isMainBoxMinimized ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
                </button>
              </div>

              {isMainBoxMinimized ? (
                /* Minimized Content */
                <div className="flex items-center justify-between pr-24">
                   <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-[10px] ${mode === 'NBA' ? 'bg-[#C8102E]' : 'bg-[#007BD7]'}`}>
                        {mode[0]}
                      </div>
                      <div>
                        <p className="text-[9px] font-black uppercase text-zinc-500">{period === 5 ? 'OT' : (mode === 'NBA' ? `Q${period}` : `H${period}`)} • {minutesLeft}:{secondsLeft.toString().padStart(2, '0')}</p>
                        <p className="text-xs font-black tracking-widest">{teamScore}-{opponentScore}</p>
                      </div>
                   </div>
                   <button 
                    onClick={addPlay}
                    className="bg-white text-black p-3 rounded-full hover:scale-105 active:scale-95 transition-all shadow-lg"
                   >
                     <PlusCircle size={18} />
                   </button>
                </div>
              ) : (
                /* Full Content */
                <>
                  <div className="flex bg-black p-1.5 rounded-2xl border border-zinc-800">
                    <button onClick={() => handleModeSwitch('NBA')} className={`flex-1 py-3 text-[10px] font-black uppercase rounded-xl transition-all ${mode === 'NBA' ? 'bg-[#C8102E] text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-400'}`}>NBA</button>
                    <button onClick={() => handleModeSwitch('CBB')} className={`flex-1 py-3 text-[10px] font-black uppercase rounded-xl transition-all ${mode === 'CBB' ? 'bg-[#007BD7] text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-400'}`}>NCAA</button>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-[9px] font-black uppercase text-zinc-600 tracking-widest">Team Score</p>
                      <input type="number" value={teamScore} onChange={(e) => setTeamScore(parseInt(e.target.value) || 0)} className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-center font-black focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-2">
                      <p className="text-[9px] font-black uppercase text-zinc-600 tracking-widest">Opp Score</p>
                      <input type="number" value={opponentScore} onChange={(e) => setOpponentScore(parseInt(e.target.value) || 0)} className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-center font-black focus:border-indigo-500 outline-none" />
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-zinc-800/50">
                    <div className="flex items-center justify-between">
                       <p className="text-[9px] font-black uppercase text-zinc-500 tracking-widest">Period & Time</p>
                       <div className="flex gap-1 flex-wrap justify-end">
                          {[1, 2, 3, 4, 5].filter(p => (mode === 'NBA' && p <= 4) || (mode === 'CBB' && p <= 2) || p === 5).map(p => (
                            <button 
                              key={p} 
                              onClick={() => setPeriod(p)}
                              className={`w-8 h-8 rounded-lg text-[10px] font-black transition-all border ${period === p ? 'bg-white text-black border-white' : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:border-zinc-600'}`}
                            >
                              {p === 5 ? 'OT' : (mode === 'NBA' ? `Q${p}` : `H${p}`)}
                            </button>
                          ))}
                       </div>
                    </div>

                    <div className="flex items-center gap-3 bg-black border border-zinc-800 rounded-2xl p-4">
                       <Clock size={16} className="text-zinc-600" />
                       <div className="flex items-center gap-2 flex-1">
                          <div className="flex-1 flex flex-col items-center">
                            <input 
                              type="number" 
                              max="20"
                              min="0"
                              value={minutesLeft} 
                              onChange={(e) => setMinutesLeft(Math.min(20, Math.max(0, parseInt(e.target.value) || 0)))}
                              className="w-full bg-transparent text-center font-black text-xl outline-none"
                            />
                            <span className="text-[8px] font-black text-zinc-700 uppercase">Min</span>
                          </div>
                          <span className="font-black text-zinc-700">:</span>
                          <div className="flex-1 flex flex-col items-center">
                            <input 
                              type="number" 
                              max="59"
                              min="0"
                              value={secondsLeft} 
                              onChange={(e) => setSecondsLeft(Math.min(59, Math.max(0, parseInt(e.target.value) || 0)))}
                              className="w-full bg-transparent text-center font-black text-xl outline-none"
                            />
                            <span className="text-[8px] font-black text-zinc-700 uppercase">Sec</span>
                          </div>
                       </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-zinc-800/50">
                    {Object.keys(CATEGORIES).map(cat => (
                      <div key={cat} className="space-y-2">
                        <button onClick={() => setActiveCategory(activeCategory === cat ? null : cat)} className={`w-full flex justify-between items-center p-4 rounded-2xl border transition-all ${activeCategory === cat ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-black border-zinc-900 text-zinc-500'}`}>
                          <span className="text-[10px] font-black uppercase tracking-widest">{cat}</span>
                          <ChevronDown size={14} className={activeCategory === cat ? 'rotate-180' : ''} />
                        </button>
                        {activeCategory === cat && (
                          <div className="grid grid-cols-2 gap-2 p-2 bg-black rounded-2xl border border-zinc-800 animate-in fade-in slide-in-from-top-2 duration-200">
                            {Object.keys(CATEGORIES[cat]).map(type => (
                              <button key={type} onClick={() => setCurrentPlayType(type)} className={`py-4 px-2 rounded-xl text-[9px] font-black uppercase border transition-all ${currentPlayType === type ? 'bg-white text-black shadow-lg shadow-white/10' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'}`}>
                                {formatName(type)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <button onClick={addPlay} className="w-full py-6 rounded-3xl bg-white text-black font-black text-xs uppercase tracking-[0.2em] shadow-xl hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 group">
                    <PlusCircle size={18} className="group-hover:rotate-90 transition-transform" /> Log {formatName(currentPlayType)}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Impact Feed */}
          <div className="lg:col-span-7">
            <div className="bg-[#0a0a0a] border border-zinc-800 rounded-[3rem] h-[720px] flex flex-col overflow-hidden shadow-2xl">
              <div className="p-8 border-b border-zinc-900 flex justify-between items-center bg-black/40">
                <h3 className="text-[10px] font-black uppercase text-zinc-600 tracking-[0.4em]">Impact Feed</h3>
                <button onClick={handleClearSession} className="text-zinc-700 hover:text-rose-500 flex items-center gap-2 text-[9px] font-black uppercase transition-colors">
                   <Trash2 size={14} /> Clear Session
                </button>
              </div>
              
              <div className="flex-1 p-6 space-y-4 overflow-y-auto custom-scrollbar">
                {plays.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-zinc-800 gap-4 opacity-50">
                    <ClipboardList size={64} />
                    <p className="font-black uppercase text-[10px] tracking-widest text-center px-10">Waiting for live data... Log a play to begin analysis.</p>
                  </div>
                ) : (
                  plays.map((play) => (
                    <div key={play.id} className={`p-6 rounded-[2rem] flex items-center justify-between border-2 transition-all hover:scale-[1.01] ${play.isPositive ? 'bg-black/40 border-zinc-900 hover:border-zinc-700' : 'bg-rose-950/5 border-rose-500/10 hover:border-rose-500/30'}`}>
                      <div className="flex items-center gap-6">
                        <div className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center font-black border-2 italic ${play.rating > 0 ? 'bg-zinc-900 border-zinc-800 text-white' : 'bg-rose-500/10 border-rose-500/20 text-rose-500'}`}>
                          <span className="text-sm">{play.rating > 0 ? `+${play.rating.toFixed(2)}` : play.rating.toFixed(2)}</span>
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                             <p className="font-black text-sm uppercase">{formatName(play.type)}</p>
                             {play.notes?.map(n => <span key={n.label} className={`px-2 py-0.5 rounded-md text-[7px] border font-black uppercase ${n.color}`}>{n.label}</span>)}
                          </div>
                          <p className="text-[9px] text-zinc-600 font-bold uppercase">{play.time} • Score: {play.scoreDisplay}</p>
                        </div>
                      </div>
                      <button onClick={() => setPlays(plays.filter(p => p.id !== play.id))} className="p-2 text-zinc-800 hover:text-rose-500 transition-colors">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
