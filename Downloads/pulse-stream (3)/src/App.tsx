import React, { useState, useEffect } from "react";
import { BrowserRouter, Route, Routes, useNavigate, useParams } from "react-router-dom";
import type { FirestoreError, QuerySnapshot } from "firebase/firestore";
import { ChannelList } from "./components/ChannelList";
import { IPTVList } from "./components/IPTVList";
import { MatchDetail } from "./components/MatchDetail";
import { VideoPlayer } from "./components/VideoPlayer";
import { StreamInfoPanel } from "./components/StreamInfoPanel";
import { BottomNav } from "./components/BottomNav";
import { CategorySlider } from "./components/CategorySlider";
import { AdminDashboard } from "./components/AdminDashboard";
import { Channel, Match, StreamItem, StreamServer } from "./types";
import { motion, AnimatePresence } from "motion/react";
import { parseM3U } from "./utils/m3uParser";
import { M3U_DATA } from "./data/playlist";
import { 
  Search, 
  RotateCw, 
  LogIn, 
  Tv, 
  Radio, 
  Sparkles, 
  Zap, 
  ShieldCheck, 
  Flame, 
  Check, 
  ChevronLeft, 
  SlidersHorizontal,
  Maximize2
} from "lucide-react";
import { db } from "./lib/firebase";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AppShell />} />
        <Route path="/match/:matchId" element={<MatchDetail />} />
        <Route path="/iptv/:iptvId" element={<IPTVDetail />} />
        <Route path="/domain/iptv/:iptvId" element={<IPTVDetail />} />
        <Route path="/admin" element={<AdminRoute />} />
      </Routes>
    </BrowserRouter>
  );
}

function AdminRoute() {
  const navigate = useNavigate();
  return <AdminDashboard onBack={() => navigate("/")} />;
}

function IPTVDetail() {
  const { iptvId } = useParams<{ iptvId: string }>();
  const navigate = useNavigate();
  const [channel, setChannel] = useState<Channel | null>(null);

  useEffect(() => {
    if (!iptvId) return;

    const channels = parseM3U(M3U_DATA);
    const numericIndex = Number(iptvId);
    const directMatch = Number.isInteger(numericIndex) && numericIndex > 0 ? channels[numericIndex - 1] : undefined;

    if (directMatch) {
      setChannel(directMatch);
      return;
    }

    const decodedId = decodeURIComponent(iptvId);
    const found = channels.find((item) => encodeURIComponent(item.url) === decodedId || item.id === decodedId);
    setChannel(found || null);
  }, [iptvId]);

  if (!channel) {
    return (
      <div className="min-h-screen bg-[#06080c] text-white flex items-center justify-center ambient-cinema-bg">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">IPTV Channel Not Found</h1>
          <button
            onClick={() => navigate("/")}
            className="px-6 py-3 bg-cyan-500 text-black font-bold rounded-xl hover:bg-cyan-400 transition-all"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const pseudoMatch: Match = {
    id: `iptv-${iptvId}`,
    team1: channel.name,
    team1Logo: channel.logo || "https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=200&q=80",
    team2: channel.group,
    team2Logo: "https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&w=200&q=80",
    category: channel.group,
    startTime: new Date().toISOString(),
    status: "live",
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

  return (
    <div className="min-h-screen bg-[#06080c] text-white ambient-cinema-bg">
      <header className="h-16 flex items-center justify-between px-4 sm:px-8 liquid-glass border-b border-white/10 sticky top-0 z-40 shrink-0 backdrop-blur-2xl">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/")}
            className="p-2 bg-white/5 hover:bg-white/15 rounded-xl text-white/80 hover:text-white transition-all flex items-center gap-1.5 text-xs font-bold"
          >
            <ChevronLeft size={18} />
            <span className="hidden sm:inline">Back</span>
          </button>
          <div className="flex items-center gap-2">
            <img src="/logo.ico" alt="AR Stream" className="w-8 h-8 rounded-lg object-cover" />
            <span className="text-lg sm:text-xl font-black tracking-widest text-white uppercase">AR STREAM</span>
          </div>
        </div>
      </header>

      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-32">
        <VideoPlayer
          streamItem={null}
          match={pseudoMatch}
          onServerChange={() => {}}
          onQualityChange={() => {}}
        />

        <div className="relative z-10 pb-6">
          <StreamInfoPanel
            streamItem={null}
            match={pseudoMatch}
            activeServer={{
              id: "iptv-default",
              name: `${channel.name} (Direct Stream)`,
              location: "IPTV HyperNode",
              ping: 0,
              url: channel.url,
              userAgent: channel.userAgent,
              referrer: channel.referrer,
              protocol: "HLS"
            }}
            onSelectStream={() => {}}
            featuredStreams={[]}
            currentResolution="Adaptive"
          />
        </div>
      </div>
    </div>
  );
}

function AppShell() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"sports" | "iptv">("sports");
  const [activeCategory, setActiveCategory] = useState("all");
  const [activeStatus, setActiveStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  // Selected Media States
  const [currentStream, setCurrentStream] = useState<StreamItem | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [showPlayer, setShowPlayer] = useState(false);

  // Telemetry & Diagnostics info for floating panel
  const [activeServer, setActiveServer] = useState<StreamServer | null>(null);
  const [currentQuality, setCurrentQuality] = useState<string>("auto");

  // Dynamic filter counts for live sports
  const liveCount = matches.filter(m => m.status === 'live' || (new Date(m.startTime).getTime() <= Date.now() && new Date(m.startTime).getTime() > Date.now() - 4 * 60 * 60 * 1000)).length;
  const upcomingCount = matches.filter(m => m.status === 'upcoming' && new Date(m.startTime).getTime() > Date.now()).length;

  const STATUS_FILTERS = [
    { id: "all", label: "All Events", count: matches.length },
    { id: "live", label: "Live Now", count: liveCount },
    { id: "upcoming", label: "Upcoming", count: upcomingCount },
  ];

  // Listen to Firestore matches
  useEffect(() => {
    const q = query(collection(db, "matches"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snapshot: QuerySnapshot) => {
      const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Match[];
      setMatches(data);
    }, (error: FirestoreError) => {
      console.warn("Firestore Snapshot Error:", error);
    });
    return unsub;
  }, []);

  // Switch Stream selection
  const handleSelectFeatured = (stream: StreamItem) => {
    setSelectedMatch(null);
    setCurrentStream(stream);
    setShowPlayer(true);
    if (stream.servers && stream.servers.length > 0) {
      setActiveServer(stream.servers[0]);
    }
  };

  const handleSelectMatch = (match: Match) => {
    if (match.id.startsWith("iptv-")) {
      const routeId = match.id.replace(/^iptv-/, "");
      navigate(`/iptv/${routeId}`);
      return;
    }

    setCurrentStream(null);
    setSelectedMatch(match);
    setShowPlayer(true);
    if (match.channels && match.channels.length > 0) {
      setActiveServer({
        id: "chan-0",
        name: match.channels[0].name,
        location: match.channels[0].serverLocation || "Not available",
        ping: typeof match.channels[0].ping === "number" ? match.channels[0].ping : 0,
        url: match.channels[0].url,
        userAgent: match.channels[0].userAgent,
        referrer: match.channels[0].referrer,
        protocol: match.channels[0].url.includes(".m3u8") ? "HLS" : "MP4"
      });
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#06080c] text-white selection:bg-cyan-500/30 selection:text-cyan-200 overflow-hidden ambient-cinema-bg relative">
      {/* Top Futuristic Header */}
      <header className="h-16 flex items-center justify-between px-4 sm:px-8 liquid-glass border-b border-white/10 sticky top-0 z-40 shrink-0 backdrop-blur-2xl">
        {/* Brand Logo */}
        <div className="flex items-center gap-3">
          <div className="relative group cursor-pointer" onClick={() => { setSelectedMatch(null); setCurrentStream(null); setActiveTab("sports"); }}>
            <div className="w-10 h-10 rounded-2xl bg-[#080b12] border border-white/10 shadow-[0_0_20px_rgba(0,242,254,0.18)] flex items-center justify-center overflow-hidden">
              <img
                src="/logo.ico"
                alt="AR Stream logo"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>

          <div className="flex flex-col cursor-pointer" onClick={() => { setSelectedMatch(null); setCurrentStream(null); setActiveTab("sports"); }}>
            <div className="flex items-center gap-1.5">
              <span className="text-xl sm:text-2xl font-black tracking-widest text-white uppercase">
                 AR STREAM
              </span>
              <span className="ml-1 px-1.5 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-400/30 text-[9px] font-mono font-bold text-cyan-300">
                LIQUID 4K
              </span>
            </div>
          </div>
        </div>

        {/* Quick Actions / Header Buttons */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button 
            id="toggle-search-btn"
            onClick={() => setShowSearch(!showSearch)}
            className={`p-2.5 rounded-2xl border transition-all ${
              showSearch 
                ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,242,254,0.25)]" 
                : "bg-white/5 hover:bg-white/10 border-white/10 text-white/80"
            }`}
            title="Search Streams & Channels"
          >
            <Search size={18} />
          </button>

          <button 
            id="refresh-app-btn"
            onClick={() => window.location.reload()}
            className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all active:scale-95"
            title="Reload Application"
          >
            <RotateCw size={18} />
          </button>
        </div>
      </header>

      {/* Search Bar Flyout */}
      <AnimatePresence>
        {showSearch && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-4 sm:px-8 py-3 bg-[#080b12]/90 backdrop-blur-2xl border-b border-white/10 z-30"
          >
            <div className="max-w-4xl mx-auto relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-cyan-400" size={18} />
              <input
                id="main-search-input"
                type="text"
                placeholder="Search streams, matches, teams, or channels..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white/5 border border-white/15 focus:border-cyan-400 rounded-2xl py-3 pl-12 pr-4 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-cyan-400/20 transition-all font-medium"
                autoFocus
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-white/40 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <div className="flex-1 overflow-y-auto scrollbar-hide flex flex-col">
          {/* Top Cinema Player Container */}
          {showPlayer && (
            <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6">
              <div className="relative z-20">
                <VideoPlayer 
                  streamItem={currentStream}
                  match={selectedMatch}
                  onServerChange={(srv) => setActiveServer(srv)}
                  onQualityChange={(q) => setCurrentQuality(q)}
                />
              </div>

              <div className="relative z-10 pb-6">
                <StreamInfoPanel
                  streamItem={currentStream}
                  match={selectedMatch}
                  activeServer={activeServer}
                  onSelectStream={handleSelectFeatured}
                  featuredStreams={[]}
                  currentResolution={currentQuality !== "auto" ? currentQuality.toUpperCase() : undefined}
                />
              </div>
            </div>
          )}

          {/* Tab Specific Content (Browse Streams, Live Sports, IPTV) */}
          <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pb-24">
            {activeTab === "sports" && (
              <div className="space-y-4 pt-2">
                <CategorySlider 
                  activeCategory={activeCategory} 
                  onCategoryChange={setActiveCategory} 
                />

                <div className="flex gap-2 overflow-x-auto scrollbar-hide py-1">
                  {STATUS_FILTERS.map((filter) => {
                    const isActive = activeStatus === filter.id;
                    return (
                      <button
                        key={filter.id}
                        onClick={() => setActiveStatus(filter.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-extrabold transition-all whitespace-nowrap ${
                          isActive 
                            ? "bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(0,242,254,0.25)]" 
                            : "bg-white/5 border-white/10 text-white/50 hover:text-white"
                        }`}
                      >
                        <span>{filter.label}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[10px] font-mono">
                          {filter.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <ChannelList
                  matches={matches}
                  selectedMatchId={selectedMatch?.id}
                  onSelect={handleSelectMatch}
                  search={search}
                  activeCategory={activeCategory}
                  activeStatus={activeStatus}
                />
              </div>
            )}

            {activeTab === "iptv" && (
              <div className="pt-2">
                <IPTVList 
                  onSelect={handleSelectMatch} 
                  search={search} 
                />
              </div>
            )}
          </div>
        </div>
      </main>

      <BottomNav 
        activeTab={activeTab} 
        onTabChange={(tab: any) => {
          setActiveTab(tab);
        }} 
      />
    </div>
  );
}
