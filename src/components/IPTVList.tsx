import React, { useMemo } from "react";
import { parseM3U } from "../utils/m3uParser";
import { M3U_DATA } from "../data/playlist";
import { Channel, Match } from "../types";
import { motion, AnimatePresence } from "motion/react";
import { Play, Search, Hash, Tv, Sparkles } from "lucide-react";

interface IPTVListProps {
  onSelect: (match: Match) => void;
  search: string;
}

export function IPTVList({ onSelect, search }: IPTVListProps) {
  const channels = useMemo(() => parseM3U(M3U_DATA), []);

  const filteredChannels = useMemo(() => {
    const query = search.toLowerCase();
    return channels.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.group.toLowerCase().includes(query)
    );
  }, [channels, search]);

  const groupedChannels = useMemo(() => {
    const groups: { [key: string]: Channel[] } = {};
    filteredChannels.forEach((c) => {
      const group = c.group || "General";
      if (!groups[group]) groups[group] = [];
      groups[group].push(c);
    });
    return groups;
  }, [filteredChannels]);

  const handleChannelSelect = (channel: Channel) => {
    const routeId = String(channels.findIndex((item) => item.url === channel.url && item.name === channel.name) + 1);
    const pseudoMatch: Match = {
      id: `iptv-${routeId}`,
      team1: channel.name,
      team1Logo: channel.logo || "https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=200&q=80",
      team2: channel.group,
      team2Logo: "https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=200&q=80",
      category: channel.group,
      startTime: new Date().toISOString(),
      status: 'live',
      channels: [{ 
        name: `${channel.name} (Direct Stream)`, 
        url: channel.url,
        userAgent: channel.userAgent,
        referrer: channel.referrer,
        serverLocation: "IPTV HyperNode"
      }],
      createdAt: { seconds: 0, nanoseconds: 0 },
      updatedAt: { seconds: 0, nanoseconds: 0 }
    };
    onSelect(pseudoMatch);
  };

  const categories = Object.keys(groupedChannels).sort();

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-7 scrollbar-hide pb-28">
        <AnimatePresence mode="popLayout">
          {categories.map((cat) => (
            <motion.div
              layout
              key={cat}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              <div className="flex items-center gap-2.5 px-1">
                <div className="w-1.5 h-4 bg-cyan-400 rounded-full shadow-[0_0_8px_rgba(0,242,254,0.8)]" />
                <h2 className="text-xs sm:text-sm font-extrabold tracking-widest uppercase text-white/90">
                  {cat}
                </h2>
                <span className="text-[10px] font-mono font-bold text-cyan-400/80 ml-auto bg-cyan-500/10 px-2 py-0.5 rounded-md border border-cyan-400/20">
                  {groupedChannels[cat].length} Channels
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {groupedChannels[cat].map((channel, i) => (
                  <motion.button
                    key={`${cat}-${i}`}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleChannelSelect(channel)}
                    className="flex items-center gap-3.5 p-3.5 rounded-2xl liquid-glass-interactive border border-white/10 hover:border-cyan-400/40 text-left group"
                  >
                    <div className="relative w-11 h-11 flex-shrink-0">
                      <div className="relative w-full h-full rounded-xl bg-white/5 p-1.5 flex items-center justify-center border border-white/10 overflow-hidden group-hover:border-cyan-400/50 transition-colors">
                        {channel.logo ? (
                          <img 
                            src={channel.logo} 
                            className="w-full h-full object-contain" 
                            referrerPolicy="no-referrer" 
                            alt=""
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <Tv className="text-cyan-400/60" size={20} />
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-cyan-300 transition-colors truncate">
                        {channel.name}
                      </h3>
                      <p className="text-[10px] text-white/40 font-mono mt-0.5 truncate">
                        {channel.group} &bull; 1080p Stream
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 bg-cyan-500/10 border border-cyan-400/20 px-2 py-0.5 rounded-lg shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                      <span className="text-[9px] font-black text-cyan-300 uppercase">LIVE</span>
                    </div>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        
        {categories.length === 0 && (
          <div className="text-center py-20 text-white/40 text-sm font-medium">
            No IPTV channels found matching your search.
          </div>
        )}
      </div>
    </div>
  );
}
