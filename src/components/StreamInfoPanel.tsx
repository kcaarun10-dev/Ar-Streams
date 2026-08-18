import React, { useState } from "react";
import { StreamItem, StreamServer, Match } from "../types";
import { 
  Eye, 
  ThumbsUp, 
  Bookmark, 
  Share2, 
  Radio, 
  Server, 
  Activity, 
  Sparkles, 
  Check, 
  Film, 
  Cpu, 
  Volume2, 
  Tv, 
  Clock, 
  Zap,
  Info,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface StreamInfoPanelProps {
  streamItem?: StreamItem | null;
  match?: Match | null;
  activeServer?: StreamServer | null;
  onSelectStream?: (stream: StreamItem) => void;
  featuredStreams?: StreamItem[];
  liveViewerCount?: number;
  currentResolution?: string;
  currentBitrate?: string;
  bufferHealth?: number;
}

export const StreamInfoPanel: React.FC<StreamInfoPanelProps> = ({
  streamItem,
  match,
  activeServer,
  onSelectStream,
  featuredStreams = [],
  liveViewerCount,
  currentResolution,
  currentBitrate,
  bufferHealth,
}) => {
  const [isLiked, setIsLiked] = useState(false);
  const [likesCount, setLikesCount] = useState<number | null>(streamItem?.likesCount ?? null);
  const [isSaved, setIsSaved] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [activeTab, setActiveTab] = useState<"details" | "upnext" | "diagnostics">("details");

  const isLive = streamItem?.isLive || match?.status === "live";
  const viewerCount = liveViewerCount ?? match?.viewers ?? streamItem?.viewCount ?? null;
  const title = streamItem?.title || (match ? `${match.team1} vs ${match.team2}` : "Live Stream");
  const subtitle = streamItem?.subtitle || (match
    ? `${match.tournament ? `${match.tournament} • ` : ""}${match.category?.toUpperCase?.() || match.category} • ${match.status?.toUpperCase() || "LIVE"}`
    : undefined);
  const description = streamItem?.description || (match?.tournament ? `${match.team1} vs ${match.team2} • ${match.tournament}` : match ? `${match.team1} vs ${match.team2}` : undefined);
  const tags = streamItem?.tags?.length ? streamItem.tags : match ? [match.category, match.status].filter(Boolean) : [];

  const handleLike = () => {
    if (isLiked) {
      setLikesCount((prev) => (prev ?? 0) - 1);
      setIsLiked(false);
    } else {
      setLikesCount((prev) => (prev ?? 0) + 1);
      setIsLiked(true);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: title,
          text: title,
          url: shareUrl,
        });
        setIsCopied(false);
        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch (error) {
      console.warn("Share unavailable:", error);
    }

    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  return (
    <div className="w-full space-y-6 pt-4">
      {/* Floating Main Information Card */}
      <div className="liquid-glass rounded-3xl p-6 sm:p-8 border border-white/10 shadow-2xl relative overflow-hidden group">
        {/* Subtle Ambient Light Reflections */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-[100px] pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-purple-600/10 rounded-full blur-[90px] pointer-events-none -ml-20 -mb-20" />

        <div className="relative z-10 space-y-6">
          {/* Header Row: Badges, Title & Meta */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="space-y-3 max-w-3xl">
              {/* Badges Bar */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {isLive ? (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-400 text-[11px] font-black uppercase tracking-wider shadow-[0_0_15px_rgba(239,68,68,0.3)]">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]" />
                    <span>AR STREAM LIVE</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-[11px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(0,242,254,0.25)]">
                    <Sparkles size={13} className="text-cyan-400" />
                    <span>{streamItem?.qualityBadge || (match ? match.category : "Live")}</span>
                  </div>
                )}

                {streamItem?.audioCodec && (
                  <div className="px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-300 text-[11px] font-bold tracking-wide">
                    {streamItem.audioCodec}
                  </div>
                )}

                {(match?.category || streamItem?.category) && (
                  <div className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-white/70 text-[11px] font-mono font-medium">
                    {match?.category || streamItem?.category}
                  </div>
                )}
              </div>

              {/* Title & Subtitle */}
              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="text-sm sm:text-base text-cyan-400 font-semibold mt-1 flex items-center gap-2">{subtitle}</p>
                ) : null}
              </div>
            </div>

            {/* Action Bar (Like, Watchlist, Share, Live Viewers) */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
              {/* Live Viewers Pill */}
              {viewerCount !== null && (
                <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl liquid-glass-pill text-white/90 font-mono text-xs sm:text-sm font-semibold">
                  <Eye size={16} className="text-cyan-400 animate-pulse" />
                  <span>{viewerCount > 0 ? `${viewerCount.toLocaleString()} ${isLive ? "watching" : "views"}` : "View count not available"}</span>
                </div>
              )}

              {/* Like Button */}
              {likesCount !== null && (
                <button
                  id="panel-like-btn"
                  onClick={handleLike}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl border transition-all duration-300 active:scale-95 text-xs sm:text-sm font-bold ${
                    isLiked 
                      ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-300 shadow-[0_0_20px_rgba(0,242,254,0.3)]" 
                      : "bg-white/5 hover:bg-white/10 border-white/10 text-white/80"
                  }`}
                  title="Like Stream"
                >
                  <ThumbsUp size={16} className={isLiked ? "fill-cyan-400 text-cyan-400" : ""} />
                  <span>{likesCount.toLocaleString()}</span>
                </button>
              )}

              {/* Watchlist Bookmark */}
              <button
                id="panel-watchlist-btn"
                onClick={() => setIsSaved(!isSaved)}
                className={`p-2.5 sm:px-3.5 sm:py-2.5 rounded-2xl border transition-all duration-300 active:scale-95 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                  isSaved 
                    ? "bg-purple-500/20 border-purple-400/60 text-purple-300 shadow-[0_0_20px_rgba(157,78,221,0.3)]" 
                    : "bg-white/5 hover:bg-white/10 border-white/10 text-white/80"
                }`}
                title="Add to Watchlist"
              >
                <Bookmark size={16} className={isSaved ? "fill-purple-400 text-purple-400" : ""} />
                <span className="hidden sm:inline">{isSaved ? "Saved" : "Watchlist"}</span>
              </button>

              {/* Share Button */}
              <button
                id="panel-share-btn"
                onClick={handleShare}
                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all duration-300 active:scale-95 text-xs sm:text-sm font-bold relative"
                title="Share link"
              >
                {isCopied ? <Check size={16} className="text-green-400" /> : <Share2 size={16} />}
                <span>{isCopied ? "Copied!" : "Share"}</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs for Floating Info Panel */}
          <div className="flex items-center gap-2 border-b border-white/10 pb-3 pt-2">
            <button
              id="tab-overview-btn"
              onClick={() => setActiveTab("details")}
              className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                activeTab === "details"
                  ? "bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 shadow-[0_0_12px_rgba(0,242,254,0.2)]"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <Info size={14} />
              <span>Overview & Story</span>
            </button>

            <button
              id="tab-upnext-btn"
              onClick={() => setActiveTab("upnext")}
              className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                activeTab === "upnext"
                  ? "bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 shadow-[0_0_12px_rgba(0,242,254,0.2)]"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <Film size={14} />
              <span>AR Stream Hub & Up Next</span>
            </button>

            <button
              id="tab-diagnostics-btn"
              onClick={() => setActiveTab("diagnostics")}
              className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                activeTab === "diagnostics"
                  ? "bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 shadow-[0_0_12px_rgba(0,242,254,0.2)]"
                  : "text-white/60 hover:text-white"
              }`}
            >
              <Activity size={14} />
              <span>Server Telemetry</span>
            </button>
          </div>

          {/* Tab Content 1: Overview & Story */}
          {activeTab === "details" && (
            <motion.div 
              initial={{ opacity: 0, y: 5 }} 
              animate={{ opacity: 1, y: 0 }} 
              className="space-y-4"
            >
              {description ? (
                <>
                  <p className={`text-white/80 text-sm sm:text-base leading-relaxed ${showFullDesc ? "" : "line-clamp-2"}`}>
                    {description}
                  </p>
                  {description.length > 120 && (
                    <button
                      id="toggle-description-btn"
                      onClick={() => setShowFullDesc(!showFullDesc)}
                      className="text-cyan-400 hover:text-cyan-300 text-xs font-bold flex items-center gap-1 transition-colors"
                    >
                      {showFullDesc ? <>Show Less <ChevronUp size={14} /></> : <>Read Full Synopsis <ChevronDown size={14} /></>}
                    </button>
                  )}
                </>
              ) : (
                <p className="text-white/60 text-sm">Description not available.</p>
              )}

              {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <span className="text-xs text-white/40 font-bold uppercase tracking-wider mr-1">Tags:</span>
                  {tags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-white/70 hover:text-cyan-300 hover:border-cyan-400/30 text-xs font-medium transition-colors"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Tab Content 2: Up Next Carousel */}
          {activeTab === "upnext" && (
            <motion.div 
              initial={{ opacity: 0, y: 5 }} 
              animate={{ opacity: 1, y: 0 }} 
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {featuredStreams.map((item) => {
                  const isCurrent = streamItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectStream && onSelectStream(item)}
                      className={`liquid-glass-interactive rounded-2xl p-3 flex gap-3 cursor-pointer group/card border ${
                        isCurrent 
                          ? "border-cyan-400/60 bg-cyan-500/10 shadow-[0_0_20px_rgba(0,242,254,0.15)]" 
                          : "border-white/10"
                      }`}
                    >
                      <div className="w-24 h-16 rounded-xl overflow-hidden relative shrink-0">
                        <img 
                          src={item.thumbnail} 
                          alt={item.title} 
                          className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500" 
                        />
                        <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-md text-[9px] font-mono font-bold text-white">
                          {item.duration || "Not available"}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <h4 className="text-xs sm:text-sm font-bold text-white truncate group-hover/card:text-cyan-300 transition-colors">
                          {item.title}
                        </h4>
                        <p className="text-[11px] text-white/50 truncate mt-0.5">
                          {item.category}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="text-[10px] font-bold text-cyan-400 px-1.5 py-0.2 bg-cyan-400/10 rounded">
                            {item.qualityBadge}
                          </span>
                          <span className="text-[10px] text-white/40">
                            {item.rating}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Tab Content 3: Server & Stream Telemetry Diagnostics */}
          {activeTab === "diagnostics" && (
            <motion.div 
              initial={{ opacity: 0, y: 5 }} 
              animate={{ opacity: 1, y: 0 }} 
              className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
            >
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="flex items-center gap-1.5 text-white/50 text-xs font-bold uppercase">
                  <Server size={14} className="text-cyan-400" />
                  <span>CDN Node</span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white truncate">
                  {activeServer?.name || "Not available"}
                </div>
                <div className="text-[11px] text-cyan-400 font-mono">
                  {activeServer?.ping ? `${activeServer.ping}ms Ping` : "Ping not available"}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="flex items-center gap-1.5 text-white/50 text-xs font-bold uppercase">
                  <Cpu size={14} className="text-purple-400" />
                  <span>Render Profile</span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white">
                  {currentResolution || "Not available"}
                </div>
                <div className="text-[11px] text-purple-400 font-mono">
                  {activeServer?.protocol ? activeServer.protocol : "Stream profile not available"}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="flex items-center gap-1.5 text-white/50 text-xs font-bold uppercase">
                  <Zap size={14} className="text-yellow-400" />
                  <span>Data Bitrate</span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white">
                  {currentBitrate || "Not available"}
                </div>
                <div className="text-[11px] text-yellow-400 font-mono">
                  {activeServer?.url ? "Adaptive stream" : "Bitrate not available"}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="flex items-center gap-1.5 text-white/50 text-xs font-bold uppercase">
                  <Activity size={14} className="text-green-400" />
                  <span>Buffer Capacity</span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white">
                  {bufferHealth !== undefined ? `${bufferHealth}s Forward Buffer` : "Not available"}
                </div>
                <div className="text-[11px] text-green-400 font-mono">
                  {activeServer ? "Buffer status available" : "Status unavailable"}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
