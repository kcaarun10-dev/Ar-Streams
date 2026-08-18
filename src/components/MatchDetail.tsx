import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { db } from "../lib/firebase";
import {
  doc,
  getDoc,
  onSnapshot,
  collection,
  query,
  orderBy,
  type DocumentData,
  type QuerySnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { Match, StreamServer } from "../types";
import { VideoPlayer } from "./VideoPlayer";
import { StreamInfoPanel } from "./StreamInfoPanel";
import { ChevronLeft, Share2, Copy, Check } from "lucide-react";

export function MatchDetail() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const [match, setMatch] = useState<Match | null>(null);
  const [relatedMatches, setRelatedMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeServer, setActiveServer] = useState<StreamServer | null>(null);
  const [currentQuality, setCurrentQuality] = useState<string>("auto");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!matchId) return;

    const fetchMatch = async () => {
      try {
        const matchDoc = await getDoc(doc(db, "matches", matchId));
        if (matchDoc.exists()) {
          const matchData = { id: matchDoc.id, ...matchDoc.data() } as Match;
          setMatch(matchData);
          if (matchData.channels && matchData.channels.length > 0) {
            const firstChannel = matchData.channels[0];
            setActiveServer({
              id: `chan-${matchDoc.id}`,
              name: firstChannel.name,
              location: firstChannel.serverLocation || "Not available",
              ping: typeof firstChannel.ping === "number" ? firstChannel.ping : 0,
              url: firstChannel.url,
              userAgent: firstChannel.userAgent,
              referrer: firstChannel.referrer,
              protocol: firstChannel.url.includes(".m3u8") ? "HLS" : "MP4"
            });
          }
        }
      } catch (error) {
        console.error("Error fetching match:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchMatch();

    const unsub = onSnapshot(doc(db, "matches", matchId), (documentSnapshot: QueryDocumentSnapshot<DocumentData>) => {
      if (documentSnapshot.exists()) {
        const matchData = { id: documentSnapshot.id, ...documentSnapshot.data() } as Match;
        setMatch(matchData);
        if (matchData.channels && matchData.channels.length > 0) {
          const firstChannel = matchData.channels[0];
          setActiveServer({
            id: `chan-${documentSnapshot.id}`,
            name: firstChannel.name,
            location: firstChannel.serverLocation || "Not available",
            ping: typeof firstChannel.ping === "number" ? firstChannel.ping : 0,
            url: firstChannel.url,
            userAgent: firstChannel.userAgent,
            referrer: firstChannel.referrer,
            protocol: firstChannel.url.includes(".m3u8") ? "HLS" : "MP4"
          });
        }
      }
    });

    return unsub;
  }, [matchId]);

  useEffect(() => {
    const q = query(collection(db, "matches"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snapshot: QuerySnapshot<DocumentData>) => {
      const items = snapshot.docs.map((documentSnapshot: QueryDocumentSnapshot<DocumentData>) => ({
        id: documentSnapshot.id,
        ...documentSnapshot.data(),
      })) as Match[];
      const currentId = matchId || "";
      const filtered = items.filter((item) => item.id !== currentId && item.category === match?.category);
      setRelatedMatches(filtered.slice(0, 3));
    });

    return unsub;
  }, [match?.category, matchId]);

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: match?.team1 ? `${match.team1} vs ${match.team2}` : "Match", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Failed to share or copy:", error);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // no-op
      }
    }
  };

  const handleCopyLink = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Failed to copy link:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06080c] text-white flex items-center justify-center ambient-cinema-bg">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-white/50">Loading match...</p>
        </div>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-[#06080c] text-white flex items-center justify-center ambient-cinema-bg">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Match Not Found</h1>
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
          <div className="flex flex-col">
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
        <div className="flex items-center gap-2">
          <button
            onClick={handleShare}
            className="p-2 bg-white/5 hover:bg-white/15 rounded-xl text-white/80 hover:text-white transition-all"
            title="Share match"
          >
            {copied ? <Check size={20} className="text-green-400" /> : <Share2 size={20} />}
          </button>
          <button
            onClick={handleCopyLink}
            className="p-2 bg-white/5 hover:bg-white/15 rounded-xl text-white/80 hover:text-white transition-all"
            title="Copy link"
            aria-label="Copy match link"
          >
            <Copy size={20} />
          </button>
        </div>
      </header>

      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-32">
        <div className="relative z-20">
          <VideoPlayer
            streamItem={null}
            match={match}
            onServerChange={(srv) => setActiveServer(srv)}
            onQualityChange={(q) => setCurrentQuality(q)}
          />
        </div>

        <div className="relative z-10 pb-6">
          <StreamInfoPanel
            streamItem={null}
            match={match}
            activeServer={activeServer}
            onSelectStream={() => {}}
            featuredStreams={[]}
            currentResolution={currentQuality === "auto" ? "Adaptive" : currentQuality}
          />
        </div>

        {relatedMatches.length > 0 && (
          <div className="mt-8">
            <h2 className="text-lg font-bold text-white mb-4">Related matches</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {relatedMatches.map((relatedMatch) => (
                <button
                  key={relatedMatch.id}
                  onClick={() => navigate(`/match/${relatedMatch.id}`)}
                  className="liquid-glass rounded-2xl p-4 text-left border border-white/10 hover:border-cyan-400/50 transition-all"
                >
                  <div className="text-[10px] uppercase tracking-[0.2em] text-cyan-300 mb-2">{relatedMatch.category}</div>
                  <div className="text-base font-bold text-white">{relatedMatch.team1} vs {relatedMatch.team2}</div>
                  <div className="text-xs text-white/60 mt-2">{relatedMatch.status}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
