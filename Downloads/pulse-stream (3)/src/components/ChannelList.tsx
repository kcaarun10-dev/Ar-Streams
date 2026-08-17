import React from "react";
import { Link } from "react-router-dom";
import { Match } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface ChannelListProps {
  matches: Match[];
  selectedMatchId?: string;
  onSelect: (match: Match) => void;
  search: string;
  activeCategory: string;
  activeStatus: string;
}

export function ChannelList({
  matches,
  selectedMatchId,
  onSelect,
  search,
  activeCategory,
  activeStatus,
}: ChannelListProps) {
  const [now, setNow] = React.useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const getMatchStatus = (match: Match) => {
    if (match.status === 'live') return { type: 'live', label: 'LIVE BROADCAST' };
    if (match.status === 'finished') return { type: 'finished', label: 'ENDED' };

    const startTime = new Date(match.startTime).getTime();
    const currentTime = now.getTime();
    const diff = startTime - currentTime;
    
    if (diff <= 0 && diff > -(4 * 60 * 60 * 1000)) {
       return { type: 'live', label: 'LIVE BROADCAST' };
    }
    
    if (diff > 0) {
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      
      const timeStr = hours > 0 ? `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}` : `${mins}:${secs.toString().padStart(2, '0')}`;
      return { type: 'upcoming', label: `STARTS IN ${timeStr}` };
    }

    return { type: 'finished', label: 'ENDED' };
  };

  const filteredMatches = matches.filter((m) => {
    const status = getMatchStatus(m);
    
    if (activeStatus === "live" && status.type !== "live") return false;
    if (activeStatus === "upcoming" && status.type !== "upcoming") return false;
    if (activeStatus === "recent") {
       const diff = new Date(m.startTime).getTime() - now.getTime();
       if (status.type !== "live" && (diff > 24 * 60 * 60 * 1000 || diff < -6 * 60 * 60 * 1000)) return false;
    }

    const query = search.toLowerCase();
    const matchesSearch = 
      m.team1.toLowerCase().includes(query) ||
      m.team2.toLowerCase().includes(query) ||
      m.category.toLowerCase().includes(query) ||
      (m.tournament || "").toLowerCase().includes(query);
    
    const matchesCategory = activeCategory === "all" || m.category.toLowerCase() === activeCategory.toLowerCase();
    
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="flex flex-col h-full bg-transparent">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 space-y-3.5 scrollbar-hide pb-28">
        <AnimatePresence mode="popLayout">
          {filteredMatches.map((match) => {
            const status = getMatchStatus(match);
            const isSelected = selectedMatchId === match.id;
            return (
              <motion.div
                layout
                key={match.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`w-full group rounded-[30px] p-4 text-left transition-all relative overflow-hidden ${
                  isSelected
                    ? "liquid-glass border-2 border-cyan-400 shadow-[0_0_32px_rgba(0,242,254,0.22)]"
                    : "liquid-glass-interactive border border-white/10 hover:border-cyan-400/40 hover:shadow-[0_0_22px_rgba(0,242,254,0.1)]"
                }`}
              >
                <Link to={`/match/${encodeURIComponent(match.id)}`} className="block" onClick={() => onSelect(match)}>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full border border-white/10 bg-[#0d111a] overflow-hidden shrink-0 flex items-center justify-center shadow-[0_0_18px_rgba(0,242,254,0.08)]">
                        {match.tournamentLogo ? (
                          <img
                            src={match.tournamentLogo}
                            alt={match.tournament || "Tournament"}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                              const fallback = (e.currentTarget.parentElement as HTMLElement)?.querySelector(".fallback-badge");
                              if (fallback) (fallback as HTMLElement).style.display = "flex";
                            }}
                          />
                        ) : null}
                        <div className="fallback-badge hidden w-full h-full items-center justify-center text-[9px] font-black text-cyan-300 bg-cyan-500/10">
                          {match.category.slice(0, 2).toUpperCase()}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300/90 font-black truncate">
                          {match.tournament || "Tournament"}
                        </div>
                        <div className="text-[9px] text-white/45 font-medium truncate mt-0.5">
                          {match.category.toUpperCase()}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {status.type === 'live' ? (
                        <div className="flex items-center gap-1.5 bg-red-600/20 border border-red-500/40 text-red-400 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.12em] shadow-[0_0_12px_rgba(239,68,68,0.3)] animate-pulse">
                          <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                          <span>LIVE</span>
                        </div>
                      ) : (
                        <div className="text-right leading-tight">
                          <div className="text-[9px] font-bold text-white/60 uppercase tracking-[0.12em]">
                            {status.type === 'upcoming' ? 'Upcoming' : 'Finished'}
                          </div>
                          <div className="text-[9px] text-white/40 font-medium mt-0.5">
                            {new Date(match.startTime).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 mt-1">
                    <div className="flex items-center gap-3.5 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-full liquid-glass p-1 flex items-center justify-center shrink-0 border border-white/10 group-hover:border-cyan-400/40 transition-colors shadow-[0_0_18px_rgba(0,0,0,0.4)]">
                        <img 
                          src={match.team1Logo} 
                          alt={match.team1} 
                          className="w-full h-full object-cover rounded-full" 
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      </div>
                      <span className="text-sm sm:text-base font-black text-white group-hover:text-cyan-300 transition-colors truncate">
                        {match.team1}
                      </span>
                    </div>

                    <div className="px-2 shrink-0 flex flex-col items-center">
                      <span className="text-[9px] font-black text-cyan-300 font-mono px-2 py-1 rounded-full bg-cyan-500/5 border border-cyan-400/15 shadow-[0_0_12px_rgba(0,242,254,0.08)]">VS</span>
                    </div>

                    <div className="flex items-center gap-3.5 flex-1 min-w-0 flex-row-reverse text-right">
                      <div className="w-12 h-12 rounded-full liquid-glass p-1 flex items-center justify-center shrink-0 border border-white/10 group-hover:border-cyan-400/40 transition-colors shadow-[0_0_18px_rgba(0,0,0,0.4)]">
                        <img 
                          src={match.team2Logo} 
                          alt={match.team2} 
                          className="w-full h-full object-cover rounded-full" 
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      </div>
                      <span className="text-sm sm:text-base font-black text-white group-hover:text-cyan-300 transition-colors truncate">
                        {match.team2}
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}

          {filteredMatches.length === 0 && (
            <div className="text-center py-20 text-white/40 text-sm font-medium">
              No live sports matches found in this category.
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
