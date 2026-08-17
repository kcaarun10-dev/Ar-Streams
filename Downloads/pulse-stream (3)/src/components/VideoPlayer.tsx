import React, { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import { Match, MatchChannel, StreamServer, StreamItem } from "../types";
import { 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Volume1,
  Maximize, 
  Minimize, 
  Tv, 
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  Radio,
  Wifi,
  Sparkles,
  Sliders,
  Check,
  Subtitles,
  Gauge,
  Layers,
  PictureInPicture2,
  X,
  Server,
  Activity,
  Zap,
  Info,
  ShieldCheck,
  AlertCircle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface VideoPlayerProps {
  match?: Match | null;
  streamItem?: StreamItem | null;
  onServerChange?: (server: StreamServer) => void;
  onQualityChange?: (quality: string) => void;
}

interface QualityOption {
  id: string;
  label: string;
  resolution: string;
  bitrate: string;
  levelIndex: number;
}

const formatBitrate = (bitrate?: number) => {
  if (!bitrate || bitrate <= 0) return "Adaptive";
  if (bitrate >= 1_000_000) return `${(bitrate / 1_000_000).toFixed(1)} Mbps`;
  if (bitrate >= 1_000) return `${Math.round(bitrate / 1_000)} Kbps`;
  return `${bitrate} bps`;
};

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const SUBTITLE_OPTIONS = [
  { id: "off", label: "Off" },
  { id: "en", label: "English [CC]" },
  { id: "es", label: "Spanish (Español)" },
  { id: "fr", label: "French (Français)" },
  { id: "ja", label: "Japanese (日本語)" },
];

export const VideoPlayer: React.FC<VideoPlayerProps> = ({ 
  match, 
  streamItem,
  onServerChange,
  onQualityChange
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const controlsTimer = useRef<NodeJS.Timeout | null>(null);

  // Active Source / Server State
  const [activeServer, setActiveServer] = useState<StreamServer | MatchChannel | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Time & Buffer State
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [bufferAhead, setBufferAhead] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPosition, setHoverPosition] = useState<number>(0);

  // Advanced Menu Modals & Drawers
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"quality" | "speed" | "subtitles" | "audio">("quality");
  const [selectedQuality, setSelectedQuality] = useState("auto");
  const [qualityLevels, setQualityLevels] = useState<QualityOption[]>([]);
  const [selectedSpeed, setSelectedSpeed] = useState(1);
  const [selectedSubtitle, setSelectedSubtitle] = useState("off");
  const [showServerDrawer, setShowServerDrawer] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Double-tap / Seek Ripple Badges
  const [rewindRipple, setRewindRipple] = useState(false);
  const [forwardRipple, setForwardRipple] = useState(false);
  const [hudFeedback, setHudFeedback] = useState<{ icon: string; text: string } | null>(null);

  // Initializing active source from streamItem or match
  useEffect(() => {
    if (streamItem && streamItem.servers && streamItem.servers.length > 0) {
      setActiveServer(streamItem.servers[0]);
    } else if (match && match.channels && match.channels.length > 0) {
      const firstChannel = match.channels[0];
      setActiveServer({
        id: `chan-0`,
        name: firstChannel.name,
        location: firstChannel.serverLocation || "Not available",
        ping: 0,
        url: firstChannel.url,
        userAgent: firstChannel.userAgent,
        referrer: firstChannel.referrer,
        protocol: firstChannel.url.includes(".m3u8") ? "HLS" : "MP4",
      });
    } else {
      setActiveServer(null);
    }
  }, [streamItem, match]);

  // Controls Visibility Timer
  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimer.current) clearTimeout(controlsTimer.current);
    if (isPlaying && !isScrubbing && !showSettingsMenu && !showServerDrawer) {
      controlsTimer.current = setTimeout(() => {
        setShowControls(false);
      }, 2800);
    }
  }, [isPlaying, isScrubbing, showSettingsMenu, showServerDrawer]);

  // Trigger brief visual HUD pill
  const showHud = (text: string, icon = "✨") => {
    setHudFeedback({ icon, text });
    setTimeout(() => setHudFeedback(null), 1200);
  };

  // Play / Pause Toggle
  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(err => console.log("Play interrupted:", err));
      showHud("Playing", "▶");
    } else {
      videoRef.current.pause();
      showHud("Paused", "⏸");
    }
    resetControlsTimer();
  }, [resetControlsTimer]);

  // 10-second Rewind / Forward with visual ripple
  const handleSkip = useCallback((seconds: number) => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const target = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + seconds));
    video.currentTime = target;
    setCurrentTime(target);

    if (seconds < 0) {
      setRewindRipple(true);
      setTimeout(() => setRewindRipple(false), 600);
      showHud("Rewind 10s", "⏪");
    } else {
      setForwardRipple(true);
      setTimeout(() => setForwardRipple(false), 600);
      showHud("Forward 10s", "⏩");
    }
    resetControlsTimer();
  }, [resetControlsTimer]);

  // Fullscreen Handler
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
      showHud("Fullscreen", "⛶");
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
      showHud("Exit Fullscreen", "🗗");
    }
    resetControlsTimer();
  }, [resetControlsTimer]);

  // Picture in Picture Handler
  const togglePiP = useCallback(async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setIsPiP(false);
        showHud("PiP Closed", "🗗");
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
        setIsPiP(true);
        showHud("Picture-in-Picture Active", "🗖");
      }
    } catch (err) {
      console.warn("PiP Error:", err);
    }
    resetControlsTimer();
  }, [resetControlsTimer]);

  // Volume Changes
  const handleVolumeChange = (newVol: number) => {
    const val = Math.max(0, Math.min(1, newVol));
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = (val === 0);
    }
    setIsMuted(val === 0);
    showHud(`Volume: ${Math.round(val * 100)}%`, val === 0 ? "🔇" : "🔊");
    resetControlsTimer();
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    videoRef.current.muted = nextMute;
    if (!nextMute && volume === 0) {
      setVolume(0.5);
      videoRef.current.volume = 0.5;
    }
    showHud(nextMute ? "Muted" : `Unmuted (${Math.round(volume * 100)}%)`, nextMute ? "🔇" : "🔊");
    resetControlsTimer();
  };

  // Speed Change
  const handleSpeedChange = (speed: number) => {
    setSelectedSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    showHud(`Speed: ${speed}x`, "⚡");
    setShowSettingsMenu(false);
    resetControlsTimer();
  };

  // Quality Change
  const handleQualityChange = (qId: string) => {
    setSelectedQuality(qId);

    if (hlsRef.current) {
      if (qId === "auto") {
        hlsRef.current.currentLevel = -1;
      } else {
        const selected = qualityLevels.find((option) => option.id === qId);
        if (selected) {
          hlsRef.current.currentLevel = selected.levelIndex;
        }
      }
    }

    if (onQualityChange) onQualityChange(qId);
    showHud(qId === "auto" ? "Quality: Auto" : `Quality: ${qId.toUpperCase()}`, "✨");
    setShowSettingsMenu(false);
    resetControlsTimer();
  };

  // Subtitle Change
  const handleSubtitleChange = (subId: string) => {
    setSelectedSubtitle(subId);
    showHud(`Captions: ${subId === "off" ? "Off" : subId.toUpperCase()}`, "💬");
    setShowSettingsMenu(false);
    resetControlsTimer();
  };

  // Server Change
  const handleSelectServer = (server: StreamServer) => {
    setActiveServer(server);
    if (onServerChange) onServerChange(server);
    setShowServerDrawer(false);
    showHud(`Switched to: ${server.name}`, "🌐");
    resetControlsTimer();
  };

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid capturing when typing inside inputs
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      switch (e.key.toLowerCase()) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "arrowleft":
          e.preventDefault();
          handleSkip(-10);
          break;
        case "arrowright":
          e.preventDefault();
          handleSkip(10);
          break;
        case "arrowup":
          e.preventDefault();
          handleVolumeChange(volume + 0.1);
          break;
        case "arrowdown":
          e.preventDefault();
          handleVolumeChange(volume - 0.1);
          break;
        case "f":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "m":
          e.preventDefault();
          toggleMute();
          break;
        case "p":
          e.preventDefault();
          togglePiP();
          break;
        case "c":
          e.preventDefault();
          setSelectedSubtitle(prev => prev === "off" ? "en" : "off");
          showHud(selectedSubtitle === "off" ? "Captions: EN" : "Captions: Off", "💬");
          break;
        case "d":
          e.preventDefault();
          setShowDiagnostics(prev => !prev);
          break;
        case "escape":
          setShowSettingsMenu(false);
          setShowServerDrawer(false);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, handleSkip, handleVolumeChange, volume, toggleFullscreen, toggleMute, togglePiP, selectedSubtitle]);

  // Format Time Helper
  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return "00:00";
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Scrubber Hover Handler
  const handleProgressMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPosition(pos * 100);
    setHoverTime(pos * (duration || 100));
  };

  // Scrubber Seek Handler
  const handleSeek = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !videoRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const target = pos * (duration || 1);
    videoRef.current.currentTime = target;
    setCurrentTime(target);
    resetControlsTimer();
  };

  // Stream Attachment (HLS.js / Native MP4)
  useEffect(() => {
    setError(null);
    setIsBuffering(true);

    if (!videoRef.current || !activeServer) {
      setIsBuffering(false);
      return;
    }

    const video = videoRef.current;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const rawUrl = activeServer.url;
    const isHls = rawUrl.toLowerCase().includes(".m3u8") || activeServer.protocol === "HLS";

    // Proxy stream if it's external IPTV or requires headers
    const streamUrl = (rawUrl.startsWith("http") && !rawUrl.includes("commondatastorage") && !rawUrl.includes("test-streams.mux.dev") && !rawUrl.includes("apple.com"))
      ? `/api/proxy?url=${encodeURIComponent(rawUrl)}${activeServer.userAgent ? `&ua=${encodeURIComponent(activeServer.userAgent)}` : ''}`
      : rawUrl;

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        backBufferLength: 120,
        maxBufferLength: 60,
        maxMaxBufferLength: 300,
        maxBufferSize: 60 * 1000 * 1000,
        lowLatencyMode: false,
      });

      hls.loadSource(streamUrl);
      hls.attachMedia(video);
      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        const levels = hls.levels ?? [];
        if (levels.length > 0) {
          const derivedLevels = levels.map((level, index) => ({
            id: `level-${index}`,
            label: level.height ? `${level.height}p` : `Level ${index + 1}`,
            resolution: level.height ? `${level.height}p` : "Adaptive",
            bitrate: formatBitrate(level.bitrate),
            levelIndex: index,
          }));
          setQualityLevels(derivedLevels);
          setSelectedQuality("auto");
          if (onQualityChange) onQualityChange("auto");
        } else {
          setQualityLevels([]);
          setSelectedQuality("auto");
          if (onQualityChange) onQualityChange("auto");
        }

        setIsBuffering(false);
        video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) {
          setIsBuffering(false);
          setError(`Stream source error (${data.details}). Switching server is recommended.`);
          hls.destroy();
        }
      });
    } else {
      setQualityLevels([]);
      setSelectedQuality("auto");
      if (onQualityChange) onQualityChange("auto");
      video.src = streamUrl;
      video.load();
    }

    // Video Event Listeners
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => setIsBuffering(false);
    const onTimeUpdate = () => {
      setCurrentTime(video.currentTime);
      setDuration(video.duration || 0);

      // Calculate buffer health
      if (video.buffered && video.buffered.length > 0) {
        for (let i = 0; i < video.buffered.length; i++) {
          if (video.buffered.start(i) <= video.currentTime && video.currentTime <= video.buffered.end(i)) {
            const end = video.buffered.end(i);
            setBufferedEnd(end);
            setBufferAhead(Math.max(0, Math.round(end - video.currentTime)));
            break;
          }
        }
      }
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("progress", onTimeUpdate);

    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("progress", onTimeUpdate);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeServer]);

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferPercent = duration > 0 ? (bufferedEnd / duration) * 100 : 0;
  const isLiveStream = streamItem?.isLive || match?.status === "live";

  return (
    <div 
      id="ar-stream-player-container"
      ref={containerRef}
      onMouseMove={resetControlsTimer}
      onTouchStart={resetControlsTimer}
      onMouseEnter={() => setShowControls(true)}
      className={`relative w-full aspect-video bg-black overflow-hidden select-none transition-all duration-500 shadow-2xl ${
        isFullscreen ? "rounded-none h-screen w-screen" : "rounded-3xl border border-white/10"
      }`}
    >
      {/* Specular Liquid Ambient Glow behind video player */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#06080c]/80 via-transparent to-[#06080c]/40 pointer-events-none z-10" />

      {/* Main HTML5 Video Element */}
      <video
        id="main-video-element"
        ref={videoRef}
        className="w-full h-full object-contain cursor-pointer"
        playsInline
        muted={isMuted}
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
      />

      {/* Realistic Simulated Subtitle Overlay */}
      {selectedSubtitle !== "off" && isPlaying && (
        <div className="absolute bottom-20 sm:bottom-24 left-0 right-0 flex justify-center pointer-events-none z-20 px-4">
          <motion.div 
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/75 backdrop-blur-md px-4 py-1.5 rounded-xl border border-white/10 text-white font-semibold text-sm sm:text-base tracking-wide text-center max-w-xl shadow-lg"
          >
            {selectedSubtitle === "en" && "Quantum link stabilized. Connecting to AR Stream orbital network..."}
            {selectedSubtitle === "es" && "Enlace cuántico estabilizado. Conectando a la red orbital AR Stream..."}
            {selectedSubtitle === "fr" && "Lien quantique stabilisé. Connexion au réseau orbital AR Stream..."}
            {selectedSubtitle === "ja" && "量子リンクが安定しました。ARストリーム軌道ネットワークに接続中..."}
          </motion.div>
        </div>
      )}

      {/* Double-Tap / Double-Click Left & Right Seek Hotspots */}
      <div 
        id="left-rewind-touch-area"
        onDoubleClick={(e) => { e.stopPropagation(); handleSkip(-10); }}
        className="absolute top-16 bottom-20 left-0 w-1/4 z-20 cursor-pointer"
      />
      <div 
        id="right-forward-touch-area"
        onDoubleClick={(e) => { e.stopPropagation(); handleSkip(10); }}
        className="absolute top-16 bottom-20 right-0 w-1/4 z-20 cursor-pointer"
      />

      {/* Rewind Animated Ripple HUD (-10s) */}
      <AnimatePresence>
        {rewindRipple && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.5, x: -30 }}
            animate={{ opacity: 1, scale: 1.1, x: 0 }}
            exit={{ opacity: 0, scale: 1.3, x: -20 }}
            className="absolute left-12 top-1/2 -translate-y-1/2 z-30 liquid-glass p-5 rounded-full flex flex-col items-center justify-center text-cyan-300 pointer-events-none border border-cyan-400/40 shadow-[0_0_30px_rgba(0,242,254,0.4)]"
          >
            <RotateCcw size={32} />
            <span className="text-xs font-black mt-1">-10s</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Forward Animated Ripple HUD (+10s) */}
      <AnimatePresence>
        {forwardRipple && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.5, x: 30 }}
            animate={{ opacity: 1, scale: 1.1, x: 0 }}
            exit={{ opacity: 0, scale: 1.3, x: 20 }}
            className="absolute right-12 top-1/2 -translate-y-1/2 z-30 liquid-glass p-5 rounded-full flex flex-col items-center justify-center text-cyan-300 pointer-events-none border border-cyan-400/40 shadow-[0_0_30px_rgba(0,242,254,0.4)]"
          >
            <RotateCw size={32} />
            <span className="text-xs font-black mt-1">+10s</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Brief Floating HUD Pill Notification */}
      <AnimatePresence>
        {hudFeedback && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.8, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: -20 }}
            className="absolute top-6 left-1/2 -translate-x-1/2 z-40 bg-black/80 backdrop-blur-xl px-4 py-2 rounded-full border border-cyan-400/30 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_20px_rgba(0,242,254,0.25)] pointer-events-none"
          >
            <span>{hudFeedback.icon}</span>
            <span>{hudFeedback.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center-Screen Large Play Button (Visible When Video is Paused) */}
      {!isPlaying && !isBuffering && !error && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <motion.button
            id="center-liquid-play-btn"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.95 }}
            onClick={(e) => { e.stopPropagation(); togglePlay(); }}
            className="pointer-events-auto w-20 h-20 sm:w-24 sm:h-24 rounded-full liquid-glass flex items-center justify-center text-cyan-300 border-2 border-cyan-400/50 shadow-[0_0_50px_rgba(0,242,254,0.4)] transition-transform duration-300 group/centerplay"
            title="Play Stream"
          >
            {/* Pulsing Liquid Ring */}
            <div className="absolute inset-0 rounded-full border border-cyan-400/30 animate-ping pointer-events-none opacity-40" />
            <Play size={36} className="ml-1.5 fill-cyan-400 text-cyan-400 drop-shadow-[0_0_12px_rgba(0,242,254,0.8)]" />
          </motion.button>
        </div>
      )}

      {/* Futuristic Glass Loading & Buffering Spinner */}
      <AnimatePresence>
        {isBuffering && !error && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[4px] z-30 pointer-events-none"
          >
            <div className="relative w-16 h-16 mb-4">
              {/* Outer Glowing Orbital Ring */}
              <div className="absolute inset-0 rounded-full border-2 border-cyan-400/20 border-t-cyan-400 animate-spin" />
              {/* Inner Pulsing Purple Ring */}
              <div className="absolute inset-2 rounded-full border-2 border-purple-500/20 border-b-purple-400 animate-spin" style={{ animationDirection: "reverse", animationDuration: "1.5s" }} />
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles size={16} className="text-cyan-300 animate-pulse" />
              </div>
            </div>
            <div className="liquid-glass px-4 py-1.5 rounded-full border border-white/10 flex items-center gap-2 shadow-lg">
              <Wifi size={13} className="text-cyan-400 animate-pulse" />
              <span className="text-[11px] font-black uppercase tracking-wider text-white/90">
                Optimizing AR Stream Buffer...
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stream Error Recovery Modal */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 backdrop-blur-xl z-40 p-6 text-center">
          <div className="p-4 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 mb-4">
            <AlertCircle size={48} className="animate-pulse" />
          </div>
          <h3 className="text-xl font-extrabold text-white mb-2">AR STREAM CONNECTION INTERRUPTED</h3>
          <p className="text-white/60 text-sm max-w-md mb-6">{error}</p>
          <div className="flex gap-3">
            <button
              id="error-switch-server-btn"
              onClick={() => setShowServerDrawer(true)}
              className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(0,242,254,0.4)]"
            >
              Switch Server Node
            </button>
            <button
              id="error-retry-btn"
              onClick={() => {
                const current = activeServer;
                setActiveServer(null);
                setTimeout(() => setActiveServer(current), 100);
              }}
              className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider border border-white/10"
            >
              Retry Connection
            </button>
          </div>
        </div>
      )}

      {/* Futuristic Glass Top Header Bar */}
      <AnimatePresence>
        {showControls && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-0 left-0 right-0 p-4 sm:p-6 z-30 flex items-center justify-between pointer-events-none"
          >
            {/* Title & Live Badge */}
            <div className="flex items-center gap-3 pointer-events-auto">
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-2.5 py-1.5 shadow-[0_0_18px_rgba(0,242,254,0.12)] backdrop-blur-md">
                <img
                  src="/logo.ico"
                  alt="AR Stream"
                  className="w-5 h-5 rounded-md object-cover"
                  referrerPolicy="no-referrer"
                />
                <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.2em] text-white">AR STREAM</span>
              </div>

              {isLiveStream ? (
                <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/30 border border-red-500/50 text-red-300 text-[11px] font-black uppercase tracking-wider shadow-[0_0_15px_rgba(239,68,68,0.4)]">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span>LIVE BROADCAST</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full liquid-glass-pill text-cyan-300 text-[11px] font-bold">
                  <Sparkles size={13} className="text-cyan-400" />
                  <span>{streamItem?.qualityBadge || (match ? match.category : "Not available")}</span>
                </div>
              )}

              <div className="hidden sm:flex items-center gap-2 liquid-glass-pill px-3 py-1 rounded-full text-white/90 text-xs font-semibold max-w-sm truncate">
                <span className="truncate">{streamItem?.title || (match ? `${match.team1} vs ${match.team2}` : "Not available")}</span>
              </div>
            </div>

            {/* Quick Server Switcher & Diagnostics Icons */}
            <div className="flex items-center gap-2 pointer-events-auto">
              {/* Active Server Pill Button */}
              <button
                id="header-server-selector-btn"
                onClick={() => setShowServerDrawer(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full liquid-glass-interactive text-xs font-semibold text-white/90 hover:text-cyan-300 border border-white/10"
                title="Switch Server Source"
              >
                <Server size={13} className="text-cyan-400" />
                <span className="hidden sm:inline truncate max-w-[140px]">{activeServer?.name || "Not available"}</span>
                <span className="text-[10px] text-cyan-400 font-mono">{activeServer?.ping ? `${activeServer.ping}ms` : "n/a"}</span>
              </button>

              {/* Real-time Diagnostics Toggle */}
              <button
                id="header-diagnostics-toggle-btn"
                onClick={() => setShowDiagnostics(!showDiagnostics)}
                className={`p-2 rounded-full liquid-glass-interactive transition-colors ${
                  showDiagnostics ? "text-cyan-300 border-cyan-400/50" : "text-white/80"
                }`}
                title="Toggle Stream Telemetry"
              >
                <Activity size={17} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stream Telemetry Diagnostics HUD Overlay */}
      <AnimatePresence>
        {showDiagnostics && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute top-16 right-4 sm:right-6 z-30 liquid-glass p-4 rounded-2xl border border-cyan-400/30 text-white text-xs font-mono space-y-2 w-64 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2 font-sans">
              <span className="font-extrabold text-cyan-300 text-xs flex items-center gap-1.5">
                <Activity size={14} /> AR STREAM TELEMETRY
              </span>
              <button onClick={() => setShowDiagnostics(false)} className="text-white/50 hover:text-white">✕</button>
            </div>
            <div className="flex justify-between"><span className="text-white/50">Resolution:</span> <span>{selectedQuality && selectedQuality !== "auto" ? selectedQuality.toUpperCase() : "Not available"}</span></div>
            <div className="flex justify-between"><span className="text-white/50">Active Bitrate:</span> <span className="text-cyan-300">{activeServer?.url ? "Adaptive" : "Not available"}</span></div>
            <div className="flex justify-between"><span className="text-white/50">Framerate:</span> <span>{activeServer?.url ? "Stream dependent" : "Not available"}</span></div>
            <div className="flex justify-between"><span className="text-white/50">Buffer Ahead:</span> <span className="text-green-400">{bufferAhead > 0 ? `${bufferAhead}s` : "Not available"}</span></div>
            <div className="flex justify-between"><span className="text-white/50">Codec:</span> <span>{activeServer?.protocol || "Not available"}</span></div>
            <div className="flex justify-between"><span className="text-white/50">CDN Latency:</span> <span className="text-cyan-400">{activeServer?.ping ? `${activeServer.ping}ms` : "Not available"}</span></div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Futuristic Liquid Glass Bottom Control Bar */}
      <AnimatePresence>
        {showControls && (
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            className="absolute bottom-0 left-0 right-0 p-3 sm:p-5 z-30 bg-gradient-to-t from-[#06080c]/95 via-[#06080c]/70 to-transparent flex flex-col gap-2.5"
          >
            {/* Scrubber Progress Bar Track */}
            <div className="relative group/scrub px-1">
              {/* Hover Timestamp Preview Tooltip */}
              {hoverTime !== null && (
                <div 
                  className="absolute -top-9 -translate-x-1/2 px-2.5 py-1 rounded-lg glass-tooltip text-[11px] font-mono font-bold text-cyan-300 pointer-events-none transition-transform z-30"
                  style={{ left: `${hoverPosition}%` }}
                >
                  {formatTime(hoverTime)}
                </div>
              )}

              <div 
                id="video-seek-bar"
                ref={progressBarRef}
                onClick={handleSeek}
                onMouseMove={handleProgressMouseMove}
                onMouseLeave={() => setHoverTime(null)}
                className="relative h-4 w-full flex items-center cursor-pointer py-1.5"
              >
                {/* Background Channel */}
                <div className="w-full h-1.5 group-hover/scrub:h-2.5 bg-white/15 rounded-full overflow-hidden transition-all duration-200 relative">
                  {/* Buffer Preloaded Bar */}
                  <div 
                    className="absolute left-0 top-0 bottom-0 bg-white/30 rounded-full transition-all duration-300"
                    style={{ width: `${bufferPercent}%` }}
                  />
                  {/* Active Play Progress Bar */}
                  <div 
                    className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-cyan-500 to-cyan-300 rounded-full shadow-[0_0_12px_rgba(0,242,254,0.8)]"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Scrubber Glow Thumb */}
                <div 
                  className="absolute w-4 h-4 bg-white rounded-full border-2 border-cyan-400 shadow-[0_0_12px_rgba(0,242,254,0.9)] -translate-x-1/2 scale-0 group-hover/scrub:scale-100 transition-transform duration-150 pointer-events-none"
                  style={{ left: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Bottom Controls Row: Play, Volume, Time, Speed, Subtitles, Settings, Fullscreen */}
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              {/* Left Group: Play/Pause, Rewind, Forward, Volume, Time */}
              <div className="flex items-center gap-1.5 sm:gap-3">
                {/* Circular Glass Play/Pause Button */}
                <button
                  id="bottom-play-btn"
                  onClick={togglePlay}
                  className="w-10 h-10 rounded-full liquid-glass-interactive flex items-center justify-center text-cyan-300 hover:text-white border border-cyan-400/30 hover:border-cyan-400 shadow-[0_0_15px_rgba(0,242,254,0.2)] active:scale-95 transition-all"
                  title={isPlaying ? "Pause (Space)" : "Play (Space)"}
                >
                  {isPlaying ? (
                    <Pause size={18} className="fill-current" />
                  ) : (
                    <Play size={18} className="ml-0.5 fill-current" />
                  )}
                </button>

                {/* 10s Rewind Button */}
                <button
                  id="bottom-rewind-btn"
                  onClick={() => handleSkip(-10)}
                  className="p-2 text-white/70 hover:text-cyan-300 transition-colors active:scale-95"
                  title="Rewind 10s (Left Arrow)"
                >
                  <RotateCcw size={18} />
                </button>

                {/* 10s Forward Button */}
                <button
                  id="bottom-forward-btn"
                  onClick={() => handleSkip(10)}
                  className="p-2 text-white/70 hover:text-cyan-300 transition-colors active:scale-95"
                  title="Forward 10s (Right Arrow)"
                >
                  <RotateCw size={18} />
                </button>

                {/* Volume Slider & Mute Toggle */}
                <div className="flex items-center gap-1.5 group/volume ml-1">
                  <button
                    id="bottom-volume-btn"
                    onClick={toggleMute}
                    className="p-2 text-white/80 hover:text-cyan-300 transition-colors"
                    title={isMuted ? "Unmute (M)" : "Mute (M)"}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX size={19} className="text-red-400" />
                    ) : volume < 0.5 ? (
                      <Volume1 size={19} />
                    ) : (
                      <Volume2 size={19} />
                    )}
                  </button>

                  <div className="w-0 group-hover/volume:w-20 sm:group-hover/volume:w-24 overflow-hidden transition-all duration-300 flex items-center">
                    <input
                      id="bottom-volume-slider"
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={isMuted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                      className="w-20 sm:w-24 h-1 bg-white/20 rounded-full"
                    />
                  </div>
                </div>

                {/* Time Display */}
                <div className="text-[11px] sm:text-xs font-mono font-medium text-white/80 ml-1">
                  <span className="text-white font-bold">{formatTime(currentTime)}</span>
                  <span className="text-white/40 mx-1">/</span>
                  <span className="text-white/60">{isLiveStream ? "LIVE" : formatTime(duration)}</span>
                </div>
              </div>

              {/* Right Group: CC, Speed, Settings, PiP, Fullscreen */}
              <div className="flex items-center gap-1 sm:gap-2">
                {/* Subtitle / CC Toggle Button */}
                <button
                  id="bottom-subtitle-btn"
                  onClick={() => {
                    setSettingsTab("subtitles");
                    setShowSettingsMenu(prev => !prev || settingsTab !== "subtitles");
                  }}
                  className={`p-2 rounded-xl transition-all ${
                    selectedSubtitle !== "off" 
                      ? "text-cyan-300 bg-cyan-500/15 border border-cyan-400/30" 
                      : "text-white/70 hover:text-white"
                  }`}
                  title="Captions / Subtitles"
                >
                  <Subtitles size={18} />
                </button>

                {/* Playback Speed Pill */}
                <button
                  id="bottom-speed-btn"
                  onClick={() => {
                    setSettingsTab("speed");
                    setShowSettingsMenu(prev => !prev || settingsTab !== "speed");
                  }}
                  className="px-2.5 py-1 rounded-xl text-xs font-mono font-bold text-white/80 hover:text-cyan-300 hover:bg-white/10 transition-colors"
                  title="Playback Speed"
                >
                  {selectedSpeed}x
                </button>

                {/* Quality & Settings Dropdown Toggle */}
                <button
                  id="bottom-settings-btn"
                  onClick={() => {
                    setSettingsTab("quality");
                    setShowSettingsMenu(prev => !prev || settingsTab !== "quality");
                  }}
                  className={`p-2 rounded-xl transition-all ${
                    showSettingsMenu ? "text-cyan-300 bg-white/15" : "text-white/70 hover:text-white"
                  }`}
                  title="Stream Quality & Settings"
                >
                  <Settings size={18} />
                </button>

                {/* Picture in Picture Button */}
                <button
                  id="bottom-pip-btn"
                  onClick={togglePiP}
                  className="p-2 text-white/70 hover:text-white transition-colors"
                  title="Picture in Picture (P)"
                >
                  <PictureInPicture2 size={18} />
                </button>

                {/* Fullscreen Button */}
                <button
                  id="bottom-fullscreen-btn"
                  onClick={toggleFullscreen}
                  className="p-2 text-white/80 hover:text-cyan-300 transition-transform active:scale-90"
                  title={isFullscreen ? "Exit Fullscreen (F)" : "Fullscreen (F)"}
                >
                  {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Settings & Quality Flyout Menu */}
      <AnimatePresence>
        {showSettingsMenu && (
          <motion.div 
            id="settings-flyout-modal"
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            className="absolute bottom-16 right-4 sm:right-6 z-40 liquid-glass rounded-2xl border border-white/15 p-4 w-72 shadow-2xl backdrop-blur-2xl"
          >
            {/* Header Tabs */}
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-3">
              <div className="flex gap-2">
                <button
                  onClick={() => setSettingsTab("quality")}
                  className={`text-xs font-bold px-2 py-1 rounded-lg transition-colors ${
                    settingsTab === "quality" ? "bg-cyan-500/20 text-cyan-300" : "text-white/60 hover:text-white"
                  }`}
                >
                  Quality
                </button>
                <button
                  onClick={() => setSettingsTab("speed")}
                  className={`text-xs font-bold px-2 py-1 rounded-lg transition-colors ${
                    settingsTab === "speed" ? "bg-cyan-500/20 text-cyan-300" : "text-white/60 hover:text-white"
                  }`}
                >
                  Speed
                </button>
                <button
                  onClick={() => setSettingsTab("subtitles")}
                  className={`text-xs font-bold px-2 py-1 rounded-lg transition-colors ${
                    settingsTab === "subtitles" ? "bg-cyan-500/20 text-cyan-300" : "text-white/60 hover:text-white"
                  }`}
                >
                  Subtitles
                </button>
              </div>
              <button onClick={() => setShowSettingsMenu(false)} className="text-white/40 hover:text-white">
                <X size={15} />
              </button>
            </div>

            {/* Quality Options */}
            {settingsTab === "quality" && (
              <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                {qualityLevels.length > 0 ? (
                  <>
                    <button
                      onClick={() => handleQualityChange("auto")}
                      className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between transition-all ${
                        selectedQuality === "auto" 
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30" 
                          : "hover:bg-white/5 text-white/80"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold">Auto (Adaptive)</div>
                        <div className="text-[10px] text-white/40 font-mono">Adaptive</div>
                      </div>
                      {selectedQuality === "auto" && <Check size={14} className="text-cyan-400" />}
                    </button>

                    {qualityLevels.map(opt => (
                      <button
                        key={opt.id}
                        onClick={() => handleQualityChange(opt.id)}
                        className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between transition-all ${
                          selectedQuality === opt.id 
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30" 
                            : "hover:bg-white/5 text-white/80"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[10px] text-white/40 font-mono">{opt.resolution} &bull; {opt.bitrate}</div>
                        </div>
                        {selectedQuality === opt.id && <Check size={14} className="text-cyan-400" />}
                      </button>
                    ))}
                  </>
                ) : (
                  <div className="text-xs text-white/50 py-2">No real quality data available for this stream.</div>
                )}
              </div>
            )}

            {/* Speed Options */}
            {settingsTab === "speed" && (
              <div className="grid grid-cols-3 gap-2">
                {SPEED_OPTIONS.map(speed => (
                  <button
                    key={speed}
                    onClick={() => handleSpeedChange(speed)}
                    className={`py-2 rounded-xl text-xs font-bold font-mono transition-all text-center ${
                      selectedSpeed === speed 
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/40" 
                        : "bg-white/5 hover:bg-white/10 text-white/80"
                    }`}
                  >
                    {speed}x
                  </button>
                ))}
              </div>
            )}

            {/* Subtitle Options */}
            {settingsTab === "subtitles" && (
              <div className="space-y-1">
                {SUBTITLE_OPTIONS.map(sub => (
                  <button
                    key={sub.id}
                    onClick={() => handleSubtitleChange(sub.id)}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between text-xs font-bold transition-all ${
                      selectedSubtitle === sub.id 
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30" 
                        : "hover:bg-white/5 text-white/80"
                    }`}
                  >
                    <span>{sub.label}</span>
                    {selectedSubtitle === sub.id && <Check size={14} className="text-cyan-400" />}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Liquid Glass Server / Source Switcher Drawer */}
      <AnimatePresence>
        {showServerDrawer && (
          <motion.div 
            id="server-switcher-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 220 }}
            className="absolute top-0 right-0 bottom-0 w-80 max-w-full liquid-glass z-50 p-6 border-l border-white/15 shadow-2xl flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2 text-cyan-300 font-extrabold text-sm tracking-wide">
                  <Server size={18} />
                  <span>AR STREAM SOURCE CDNs</span>
                </div>
                <button 
                  id="close-server-drawer-btn"
                  onClick={() => setShowServerDrawer(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3">
                {(streamItem?.servers || (match?.channels.map((chan, idx) => ({
                  id: `chan-${idx}`,
                  name: chan.name,
                  location: chan.serverLocation || "Global Edge",
                  ping: 18 + idx * 8,
                  badge: idx === 0 ? "PRIMARY" : "BACKUP",
                  url: chan.url,
                  userAgent: chan.userAgent,
                  referrer: chan.referrer,
                  protocol: "HLS" as const
                })) || [])).map((server) => {
                  const isCurrent = activeServer?.url === server.url;
                  return (
                    <button
                      key={server.id}
                      onClick={() => handleSelectServer(server)}
                      className={`w-full p-3.5 rounded-2xl text-left border transition-all ${
                        isCurrent 
                          ? "bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_20px_rgba(0,242,254,0.2)]" 
                          : "bg-white/5 hover:bg-white/10 border-white/10"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-xs font-bold ${isCurrent ? "text-cyan-300" : "text-white"}`}>
                          {server.name}
                        </span>
                        {server.badge && (
                          <span className="text-[9px] font-black px-2 py-0.5 rounded bg-white/10 text-cyan-400">
                            {server.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-white/50 font-mono">
                        <span>{server.location}</span>
                        <span className="text-cyan-400 font-bold">{server.ping}ms Ping</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-cyan-500/5 border border-cyan-400/20 mt-6">
              <p className="text-[11px] text-cyan-300/80 leading-relaxed font-semibold">
                Tip: If experiencing high latency or jitter, switch to the nearest regional CDN edge.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
