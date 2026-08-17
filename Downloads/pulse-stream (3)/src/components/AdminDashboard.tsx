import React, { useState, useEffect, useMemo } from "react";
import { db, auth, loginWithGoogle, loginWithGoogleRedirect, getRedirectResult, handleFirestoreError, OperationType } from "../lib/firebase";
import { collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { Match, MatchChannel, Channel, Team } from "../types";
import { Trophy, Plus, Trash2, LogIn, LogOut, Loader2, Save, Search, Check, Edit2, RotateCw, Globe, ChevronLeft, AlertTriangle } from "lucide-react";
import { parseM3U } from "../utils/m3uParser";
import { M3U_DATA } from "../data/playlist";

import { POPULAR_TEAMS } from "../data/teams";

interface AdminDashboardProps {
  onBack?: () => void;
}

export function AdminDashboard({ onBack }: AdminDashboardProps) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [channelSearch, setChannelSearch] = useState("");
  const [activeSearchIndex, setActiveSearchIndex] = useState<number | null>(null);
  const [team1Search, setTeam1Search] = useState("");
  const [team2Search, setTeam2Search] = useState("");
  const [dynamicTeam1Suggestions, setDynamicTeam1Suggestions] = useState<any[]>([]);
  const [dynamicTeam2Suggestions, setDynamicTeam2Suggestions] = useState<any[]>([]);
  const [isSearchingTeam1, setIsSearchingTeam1] = useState(false);
  const [isSearchingTeam2, setIsSearchingTeam2] = useState(false);
  const [showTeam1Suggestions, setShowTeam1Suggestions] = useState(false);
  const [showTeam2Suggestions, setShowTeam2Suggestions] = useState(false);
  const [firestoreTeams, setFirestoreTeams] = useState<Team[]>([]);
  const [firestoreChannels, setFirestoreChannels] = useState<Channel[]>([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [discoveredMatches, setDiscoveredMatches] = useState<any[]>([]);
  const [showSyncWindow, setShowSyncWindow] = useState(false);

  const TEAM_STORAGE_KEY = "pulse-stream-custom-teams";
  const CHANNEL_STORAGE_KEY = "pulse-stream-custom-channels";

  const readStoredItems = <T,>(storageKey: string): T[] => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const writeStoredItems = <T,>(storageKey: string, items: T[]) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(storageKey, JSON.stringify(items));
  };

  const upsertLocalTeam = (teamName: string, teamLogo: string, category?: string) => {
    const sanitizedName = teamName?.trim();
    if (!sanitizedName) return null;
    const items = readStoredItems<Team>(TEAM_STORAGE_KEY);
    const next = [
      { id: `local-${Date.now()}`, name: sanitizedName, logo: teamLogo || "", category: category || "football", updatedAt: new Date().toISOString() },
      ...items.filter(item => item.name.toLowerCase() !== sanitizedName.toLowerCase())
    ].slice(0, 200);
    writeStoredItems(TEAM_STORAGE_KEY, next);
    return next[0];
  };

  const upsertLocalChannel = (channel: Channel) => {
    const sanitizedName = channel.name?.trim();
    if (!sanitizedName) return null;
    const items = readStoredItems<Channel>(CHANNEL_STORAGE_KEY);
    const next = [
      { ...channel, id: channel.id || `local-channel-${Date.now()}`, name: sanitizedName, logo: channel.logo || "", group: channel.group || "sports", updatedAt: new Date().toISOString() },
      ...items.filter(item => item.name.toLowerCase() !== sanitizedName.toLowerCase())
    ].slice(0, 200);
    writeStoredItems(CHANNEL_STORAGE_KEY, next);
    return next[0];
  };

  const availableChannels = useMemo(() => parseM3U(M3U_DATA), []);
  const localCustomChannels = useMemo(() => readStoredItems<Channel>(CHANNEL_STORAGE_KEY), [firestoreChannels]);

  const filteredAvailableChannels = useMemo(() => {
    if (!channelSearch) return [];
    const query = channelSearch.toLowerCase();
    const m3uChannels = availableChannels.filter(c => 
      c.name.toLowerCase().includes(query) ||
      c.group.toLowerCase().includes(query)
    );
    const dbChannels = [...firestoreChannels, ...localCustomChannels].filter(c => 
      c.name.toLowerCase().includes(query)
    );
    const seen = new Set(m3uChannels.map(c => c.name.toLowerCase()));
    const uniqueDbChannels = dbChannels.filter(c => !seen.has(c.name.toLowerCase()));
    return [...m3uChannels, ...uniqueDbChannels].slice(0, 10);
  }, [channelSearch, availableChannels, firestoreChannels, localCustomChannels]);

  const localCustomTeams = useMemo(() => readStoredItems<Team>(TEAM_STORAGE_KEY), [firestoreTeams]);

  const team1Suggestions = useMemo(() => {
    if (!team1Search) return [];
    return POPULAR_TEAMS.filter(t => 
      t.name.toLowerCase().includes(team1Search.toLowerCase())
    ).slice(0, 5);
  }, [team1Search]);

  const team2Suggestions = useMemo(() => {
    if (!team2Search) return [];
    return POPULAR_TEAMS.filter(t => 
      t.name.toLowerCase().includes(team2Search.toLowerCase())
    ).slice(0, 5);
  }, [team2Search]);

  // Dynamic search logic
  useEffect(() => {
    if (!team1Search || team1Search.length < 3) {
      setDynamicTeam1Suggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingTeam1(true);
      try {
        const res = await fetch(`/api/search-team?q=${encodeURIComponent(team1Search)}`);
        const data = await res.json();
        setDynamicTeam1Suggestions(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error("Team search failed", e);
        setDynamicTeam1Suggestions([]);
      } finally {
        setIsSearchingTeam1(false);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [team1Search]);

  useEffect(() => {
    if (!team2Search || team2Search.length < 3) {
      setDynamicTeam2Suggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingTeam2(true);
      try {
        const res = await fetch(`/api/search-team?q=${encodeURIComponent(team2Search)}`);
        const data = await res.json();
        setDynamicTeam2Suggestions(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error("Team search failed", e);
        setDynamicTeam2Suggestions([]);
      } finally {
        setIsSearchingTeam2(false);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [team2Search]);

  // Combined suggestions - include local cache, Firestore teams, and remote search
  const combinedTeam1Suggestions = useMemo(() => {
    const seen = new Set(team1Suggestions.map(t => t.name.toLowerCase()));
    const localSuggestions = localCustomTeams.filter(t =>
      t.name.toLowerCase().includes(team1Search.toLowerCase()) && !seen.has(t.name.toLowerCase())
    );
    const firestoreSuggestions = firestoreTeams.filter(t => 
      t.name.toLowerCase().includes(team1Search.toLowerCase()) && !seen.has(t.name.toLowerCase()) && !localSuggestions.some(ls => ls.name.toLowerCase() === t.name.toLowerCase())
    );
    return [...team1Suggestions, ...localSuggestions, ...firestoreSuggestions, ...dynamicTeam1Suggestions.filter(t => !seen.has(t.name.toLowerCase()) && !localSuggestions.some(ls => ls.name.toLowerCase() === t.name.toLowerCase()) && !firestoreSuggestions.some(fs => fs.name.toLowerCase() === t.name.toLowerCase()))];
  }, [team1Suggestions, dynamicTeam1Suggestions, firestoreTeams, localCustomTeams, team1Search]);

  const combinedTeam2Suggestions = useMemo(() => {
    const seen = new Set(team2Suggestions.map(t => t.name.toLowerCase()));
    const localSuggestions = localCustomTeams.filter(t =>
      t.name.toLowerCase().includes(team2Search.toLowerCase()) && !seen.has(t.name.toLowerCase())
    );
    const firestoreSuggestions = firestoreTeams.filter(t => 
      t.name.toLowerCase().includes(team2Search.toLowerCase()) && !seen.has(t.name.toLowerCase()) && !localSuggestions.some(ls => ls.name.toLowerCase() === t.name.toLowerCase())
    );
    return [...team2Suggestions, ...localSuggestions, ...firestoreSuggestions, ...dynamicTeam2Suggestions.filter(t => !seen.has(t.name.toLowerCase()) && !localSuggestions.some(ls => ls.name.toLowerCase() === t.name.toLowerCase()) && !firestoreSuggestions.some(fs => fs.name.toLowerCase() === t.name.toLowerCase()))];
  }, [team2Suggestions, dynamicTeam2Suggestions, firestoreTeams, localCustomTeams, team2Search]);

  // Form State
  const [formData, setFormData] = useState({
    team1: "",
    team1Logo: "",
    team2: "",
    team2Logo: "",
    category: "football",
    tournament: "",
    tournamentLogo: "",
    startTime: "",
    status: "live" as any,
    channels: [{ name: "Main Stream", url: "" }] as MatchChannel[]
  });

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      if (err) {
        console.error("Redirect signin error:", err);
        setLoginError(err.message || "Redirect sign-in error");
      }
    });

    const unsub = auth.onAuthStateChanged((u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  // Listen to Firestore teams
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "teams"), orderBy("name", "asc"));
    const unsub = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Team[];
      setFirestoreTeams(data);
    }, (error) => {
      console.warn("Firestore teams error:", error);
    });
    return unsub;
  }, [user]);

  // Listen to Firestore channels
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "channels"), orderBy("name", "asc"));
    const unsub = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Channel[];
      setFirestoreChannels(data);
    }, (error) => {
      console.warn("Firestore channels error:", error);
    });
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "matches"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Match[];
      setMatches(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "matches");
    });
    return unsub;
  }, [user]);

  const saveChannelToFirestore = async (channel: Channel) => {
    try {
      upsertLocalChannel(channel);

      const existingChannel = [...firestoreChannels, ...localCustomChannels].find(c => c.name.toLowerCase() === channel.name.toLowerCase());
      if (existingChannel && "id" in existingChannel && existingChannel.id && existingChannel.id.startsWith("local-")) {
        // local-only record will be synced when the admin creates the real Firestore entry below
      }

      if (existingChannel && "id" in existingChannel && existingChannel.id && !existingChannel.id.startsWith("local-")) {
        if (existingChannel.url !== channel.url || existingChannel.logo !== channel.logo || existingChannel.group !== channel.group || existingChannel.userAgent !== channel.userAgent || existingChannel.referrer !== channel.referrer) {
          await updateDoc(doc(db, "channels", existingChannel.id), {
            url: channel.url,
            logo: channel.logo,
            group: channel.group,
            userAgent: channel.userAgent || null,
            referrer: channel.referrer || null,
            updatedAt: serverTimestamp()
          });
        }
        return existingChannel.id;
      }
      
      const docRef = await addDoc(collection(db, "channels"), {
        name: channel.name,
        logo: channel.logo,
        group: channel.group,
        url: channel.url,
        userAgent: channel.userAgent || null,
        referrer: channel.referrer || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return docRef.id;
    } catch (error) {
      console.error("Error saving channel to Firestore:", error);
      return null;
    }
  };

  const saveTeamToFirestore = async (teamName: string, teamLogo: string, domain?: string, category?: string) => {
    try {
      const sanitizedName = teamName?.trim();
      const sanitizedLogo = teamLogo?.trim() || "";
      if (!sanitizedName) return null;

      upsertLocalTeam(sanitizedName, sanitizedLogo, category);

      const existingTeam = [...firestoreTeams, ...localCustomTeams].find(t => t.name.toLowerCase() === sanitizedName.toLowerCase());
      if (existingTeam && "id" in existingTeam && existingTeam.id && !existingTeam.id.startsWith("local-")) {
        if (existingTeam.logo !== sanitizedLogo || existingTeam.category !== category || existingTeam.domain !== domain) {
          await updateDoc(doc(db, "teams", existingTeam.id), {
            logo: sanitizedLogo,
            domain: domain || null,
            category: category || null,
            updatedAt: serverTimestamp()
          });
        }
        return existingTeam.id;
      }
      
      const docRef = await addDoc(collection(db, "teams"), {
        name: sanitizedName,
        logo: sanitizedLogo,
        domain: domain || null,
        category: category || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return docRef.id;
    } catch (error) {
      console.error("Error saving team to Firestore:", error);
      return null;
    }
  };

  const handleAddChannel = () => {
    setFormData(prev => ({
      ...prev,
      channels: [...prev.channels, { name: "", url: "" }]
    }));
  };

  const handleSyncCricHD = async () => {
    setIsSyncing(true);
    setShowSyncWindow(true);
    try {
      const res = await fetch("/api/sync-crichd");
      const data = await res.json();
      setDiscoveredMatches(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("Sync failed", e);
      setDiscoveredMatches([]);
    } finally {
      setIsSyncing(false);
    }
  };

  const importDiscoveredMatch = (match: any) => {
    // Attempt to guess category
    const cat = match.category?.toLowerCase() || 'football';
    
    // Parse the start time properly for the input
    let displayTime = "";
    try {
      displayTime = new Date(match.startTime).toISOString().slice(0, 16);
    } catch (e) {
      displayTime = new Date().toISOString().slice(0, 16);
    }
    
    setFormData({
      ...formData,
      team1: match.team1,
      team2: match.team2,
      category: cat,
      startTime: displayTime,
      status: match.status || 'upcoming',
      channels: match.channels && match.channels.length > 0 
        ? match.channels 
        : [{ name: "Main Stream", url: "" }]
    });
    
    // Auto search for logos
    setTeam1Search(match.team1);
    setTeam2Search(match.team2);
    
    setShowSyncWindow(false);
    setIsAdding(true);
  };

  const handleImportAllLive = async () => {
    const liveMatches = discoveredMatches.filter(m => m.status === 'live');
    if (liveMatches.length === 0) return alert("No live matches found to import.");
    
    setIsSyncing(true);
    try {
       for (const m of liveMatches) {
         // Create each match automatically with generic logos 
         // (User can edit individual logos later)
         await addDoc(collection(db, "matches"), {
           team1: m.team1,
           team1Logo: `https://ui-avatars.com/api/?name=${encodeURIComponent(m.team1)}&background=random&color=fff`,
           team2: m.team2,
           team2Logo: `https://ui-avatars.com/api/?name=${encodeURIComponent(m.team2)}&background=random&color=fff`,
           category: m.category?.toLowerCase() || 'football',
           startTime: new Date(m.startTime).toISOString(),
           status: 'live',
           channels: m.channels,
           createdAt: serverTimestamp(),
           updatedAt: serverTimestamp(),
         });
       }
       setShowSyncWindow(false);
    } catch (e) {
      console.error("Batch import failed", e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRemoveChannel = (index: number) => {
    setFormData(prev => ({
      ...prev,
      channels: prev.channels.filter((_, i) => i !== index)
    }));
  };

  const handleChannelChange = (index: number, field: keyof MatchChannel, value: string) => {
    const newChannels = [...formData.channels];
    newChannels[index] = { ...newChannels[index], [field]: value };
    setFormData(prev => ({ ...prev, channels: newChannels }));
  };

  const selectChannel = async (index: number, channel: Channel) => {
    const newChannels = [...formData.channels];
    newChannels[index] = {
      name: channel.name,
      url: channel.url,
      userAgent: channel.userAgent,
      referrer: channel.referrer
    };
    setFormData(prev => ({ ...prev, channels: newChannels }));
    upsertLocalChannel({ ...channel, id: channel.id || `local-channel-${Date.now()}` });
    await saveChannelToFirestore({ ...channel, id: channel.id || `local-channel-${Date.now()}` });
    setChannelSearch("");
    setActiveSearchIndex(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      console.log("Starting match save...");
      
      // Save teams to local cache + Firestore so edits auto-fill on subsequent selections
      console.log("Saving team 1:", formData.team1);
      upsertLocalTeam(formData.team1, formData.team1Logo, formData.category);
      await saveTeamToFirestore(formData.team1, formData.team1Logo, undefined, formData.category);
      console.log("Saving team 2:", formData.team2);
      upsertLocalTeam(formData.team2, formData.team2Logo, formData.category);
      await saveTeamToFirestore(formData.team2, formData.team2Logo, undefined, formData.category);
      
      // Save channels to Firestore (optional - don't block match creation if channel save fails)
      try {
        console.log("Saving channels...");
        for (const channel of formData.channels) {
          if (channel.name && channel.url) {
            upsertLocalChannel({
              id: '',
              name: channel.name,
              logo: '',
              group: formData.category,
              url: channel.url,
              userAgent: channel.userAgent,
              referrer: channel.referrer
            });
            await saveChannelToFirestore({
              id: '',
              name: channel.name,
              logo: '',
              group: formData.category,
              url: channel.url,
              userAgent: channel.userAgent,
              referrer: channel.referrer
            });
          }
        }
        console.log("Channels saved successfully");
      } catch (channelError) {
        console.warn("Channel save failed (non-critical):", channelError);
      }
      
      const payload = {
        ...formData,
        tournament: formData.tournament?.trim() || null,
        tournamentLogo: formData.tournamentLogo?.trim() || null,
        startTime: new Date(formData.startTime).toISOString(),
        updatedAt: serverTimestamp(),
      };
      
      // Remove undefined values from payload
      const cleanPayload = Object.fromEntries(
        Object.entries(payload).filter(([_, value]) => value !== undefined)
      );
      
      // Clean channels array to remove undefined values
      if (cleanPayload.channels && Array.isArray(cleanPayload.channels)) {
        cleanPayload.channels = cleanPayload.channels.map((channel: any) => 
          Object.fromEntries(
            Object.entries(channel).filter(([_, value]) => value !== undefined)
          )
        );
      }
      
      console.log("Match payload:", cleanPayload);

      if (editingId) {
        try {
          console.log("Updating match:", editingId);
          await updateDoc(doc(db, "matches", editingId), cleanPayload);
          console.log("Match updated successfully");
        } catch (error: any) {
          console.error("🔥 FIREBASE ERROR:", error);
          alert(
            `Firebase Error\n\n` +
            `Code: ${error?.code || "unknown"}\n\n` +
            `Message: ${error?.message || "Unknown error"}`
          );
          handleFirestoreError(error, OperationType.UPDATE, `matches/${editingId}`);
        }
      } else {
        try {
          console.log("Creating new match...");
          await addDoc(collection(db, "matches"), {
            ...cleanPayload,
            createdAt: serverTimestamp(),
          });
          console.log("Match created successfully");
        } catch (error: any) {
          console.error("🔥 FIREBASE ERROR:", error);
          alert(
            `Firebase Error\n\n` +
            `Code: ${error?.code || "unknown"}\n\n` +
            `Message: ${error?.message || "Unknown error"}`
          );
          handleFirestoreError(error, OperationType.CREATE, "matches");
        }
      }

      setIsAdding(false);
      setEditingId(null);
      setFormData({
        team1: "",
        team1Logo: "",
        team2: "",
        team2Logo: "",
        category: "football",
        tournament: "",
        tournamentLogo: "",
        startTime: "",
        status: "live",
        channels: [{ name: "Main Stream", url: "" }]
      });
    } catch (error) {
      console.error("Error saving match:", error);
      alert("Error saving match. Check permissions.");
    }
  };

  const handleEdit = (match: Match) => {
    // Convert ISO string back to datetime-local format (YYYY-MM-DDTHH:mm)
    const date = new Date(match.startTime);
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setFormData({
      team1: match.team1,
      team1Logo: match.team1Logo,
      team2: match.team2,
      team2Logo: match.team2Logo,
      category: match.category,
      tournament: match.tournament || "",
      tournamentLogo: match.tournamentLogo || "",
      startTime: localDate,
      status: match.status,
      channels: match.channels
    });
    setEditingId(match.id);
    setIsAdding(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm("Delete this match?")) {
      try {
        await deleteDoc(doc(db, "matches", id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `matches/${id}`);
      }
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      console.error("Login popup failed:", err);
      let message = err.message || "Failed to sign in with Google";
      if (err.code === "auth/unauthorized-domain") {
        message = `Unauthorized Domain: "${window.location.hostname}" is not yet registered in Firebase. In Firebase Console (Authentication > Settings > Authorized domains), add "${window.location.hostname}".`;
      } else if (err.code === "auth/popup-blocked") {
        message = "Popup was blocked by your browser. Attempting redirect sign-in...";
        try {
          await loginWithGoogleRedirect();
          return;
        } catch (redirErr: any) {
          message = redirErr.message || "Popup and redirect sign-in both failed.";
        }
      } else if (err.code === "auth/popup-closed-by-user") {
        message = "Sign-in popup was closed before completing.";
      }
      setLoginError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await loginWithGoogleRedirect();
    } catch (err: any) {
      setLoginError(err.message || "Redirect sign-in failed.");
      setIsLoggingIn(false);
    }
  };

  const navigateBack = () => {
    if (onBack) {
      onBack();
    } else {
      window.location.href = "/";
    }
  };

  if (loading) return <div className="h-screen flex items-center justify-center bg-[#06080c]"><Loader2 className="animate-spin text-cyan-400" size={36} /></div>;

  if (!user) {
    return (
      <div className="min-h-screen bg-[#06080c] flex flex-col items-center justify-center p-6 relative">
        <button
          id="admin-login-back-btn"
          onClick={navigateBack}
          className="absolute top-6 left-6 flex items-center gap-2 text-white/60 hover:text-white bg-white/5 hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-bold transition-all"
        >
          <ChevronLeft size={16} /> Back to AR Stream
        </button>

        <div className="w-full max-w-md liquid-glass rounded-3xl p-8 flex flex-col items-center text-center shadow-2xl">
          <div className="text-3xl font-black mb-2 flex items-center gap-2">
            <span className="text-white tracking-widest">AR STREAM</span>
            <span className="text-xs bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 px-2 py-1 rounded ml-2 uppercase tracking-widest font-black">LIQUID 4K</span>
          </div>
          <p className="text-xs text-white/50 mb-8">Sign in with authorized administrator account</p>

          {loginError && (
            <div className="w-full mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-200 text-left text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-red-400">
                <AlertTriangle size={16} /> Sign-in Notice
              </div>
              <p className="leading-relaxed break-words">{loginError}</p>
            </div>
          )}

          <div className="w-full space-y-3">
            <button 
              id="admin-google-login-btn"
              disabled={isLoggingIn}
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 bg-white text-black px-8 py-4 rounded-2xl font-bold hover:bg-zinc-200 transition-all shadow-xl active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isLoggingIn ? (
                <>
                  <Loader2 size={20} className="animate-spin text-black" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <LogIn size={20} />
                  <span>Login with Google (Popup)</span>
                </>
              )}
            </button>

            <button 
              id="admin-google-redirect-btn"
              disabled={isLoggingIn}
              onClick={handleGoogleRedirectLogin}
              className="w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 text-white/80 hover:text-white px-4 py-3 rounded-xl font-bold text-xs transition-all active:scale-95 disabled:opacity-50"
            >
              Alternative: Sign in with Redirect
            </button>
          </div>

          <div className="mt-6 pt-4 border-t border-white/5 w-full text-left">
            <p className="text-[10px] text-white/40">Current Host: <span className="font-mono text-white/70">{window.location.hostname}</span></p>
          </div>
        </div>
      </div>
    );
  }

  // Simple check for admin email
  if (user.email !== "kcaarun10@gmail.com") {
    return (
      <div className="min-h-screen bg-[#06080c] flex items-center justify-center text-center p-6 relative">
        <button
          id="unauthorized-back-btn"
          onClick={navigateBack}
          className="absolute top-6 left-6 flex items-center gap-2 text-white/60 hover:text-white bg-white/5 hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-bold transition-all"
        >
          <ChevronLeft size={16} /> Back to AR Stream
        </button>

        <div className="w-full max-w-md liquid-glass rounded-3xl p-8">
          <h1 className="text-2xl font-black mb-2 text-red-400">Unauthorized Account</h1>
          <p className="text-xs text-white/50 mb-4">
            Logged in as <span className="text-white font-mono">{user.email}</span>
          </p>
          <p className="text-xs text-white/50 mb-8">
            You need administrative privileges (<span className="text-cyan-400">kcaarun10@gmail.com</span>) to access Match Manager.
          </p>
          <div className="flex gap-3 justify-center">
            <button 
              id="admin-logout-btn"
              onClick={() => auth.signOut()} 
              className="bg-white/10 hover:bg-white/20 text-white px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all"
            >
              Sign Out / Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06080c] text-white pb-32 ambient-cinema-bg">
      <header className="p-4 sm:p-6 flex items-center justify-between sticky top-0 liquid-glass border-b border-white/10 z-50">
        <div className="flex items-center gap-3">
          <button
            id="admin-header-back-btn"
            onClick={navigateBack}
            className="p-2 bg-white/5 hover:bg-white/15 rounded-xl text-white/80 hover:text-white transition-all flex items-center gap-1.5 text-xs font-bold"
            title="Back to App"
          >
            <ChevronLeft size={18} />
            <span className="hidden sm:inline">Back</span>
          </button>
          <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <Trophy className="text-cyan-400" /> Match Manager
          </h1>
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          <button 
            id="admin-sync-crichd-btn"
            onClick={handleSyncCricHD}
            className="flex items-center gap-2 bg-white/5 border border-white/10 px-3.5 py-2 rounded-xl text-xs font-black hover:bg-white/10 transition-all"
          >
            <RotateCw size={14} className={isSyncing ? "animate-spin" : ""} />
            <span className="hidden sm:inline">SYNC</span> CRICHD
          </button>
          <button 
            id="admin-header-signout-btn"
            onClick={() => auth.signOut()} 
            className="text-white/50 hover:text-white p-2 hover:bg-white/5 rounded-xl transition-colors"
            title="Sign Out"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <div className="p-6 max-w-4xl mx-auto">
        {showSyncWindow && (
          <div className="mb-8 liquid-glass rounded-3xl p-6 relative overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between mb-6">
               <div className="flex items-center gap-4">
                 <h3 className="text-xs font-black text-cyan-400 uppercase tracking-[0.2em] flex items-center gap-2">
                   <Globe size={14} /> Discovered Matches ({discoveredMatches.length})
                 </h3>
                 {!isSyncing && discoveredMatches.some(m => m.status === 'live') && (
                   <button 
                     onClick={handleImportAllLive}
                     className="bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-[10px] font-black px-3 py-1 rounded-lg hover:bg-cyan-500/20 transition-all"
                   >
                     IMPORT ALL LIVE
                   </button>
                 )}
               </div>
               <button onClick={() => setShowSyncWindow(false)} className="text-white/40 hover:text-white">✕</button>
            </div>
            
            {isSyncing ? (
              <div className="py-12 flex flex-col items-center justify-center gap-4">
                <Loader2 size={32} className="text-cyan-400 animate-spin" />
                <p className="text-xs font-bold text-white/40 animate-pulse">Scanning server schedule links...</p>
              </div>
            ) : discoveredMatches.length > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-2 scrollbar-hide">
                  {discoveredMatches.map((m, i) => (
                    <button
                      key={i}
                      onClick={() => importDiscoveredMatch(m)}
                      className={`p-4 border rounded-2xl text-left hover:border-cyan-400 hover:bg-cyan-500/10 transition-all group relative overflow-hidden ${m.status === 'live' ? 'bg-cyan-500/5 border-cyan-400/20' : 'bg-black/40 border-white/5'}`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <div className="text-[10px] font-black text-white/40 group-hover:text-cyan-400 uppercase tracking-wider">{m.category || 'SPORT'}</div>
                        <div className={`text-[9px] font-black px-2 py-0.5 rounded-full ${m.status === 'live' ? 'bg-green-500 text-black animate-pulse' : 'bg-zinc-800 text-white/40'}`}>
                          {m.status?.toUpperCase()}
                        </div>
                      </div>
                      <div className="text-sm font-black text-white group-hover:text-cyan-400 transition-colors truncate pr-8">{m.team1} vs {m.team2}</div>
                      <div className="text-[10px] text-white/50 mt-2 flex items-center gap-2">
                         <span className="bg-white/5 px-2 py-0.5 rounded border border-white/5">{m.channels?.length || 0} CHANNELS</span>
                         <span className="truncate">{new Date(m.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
               <div className="col-span-full py-12 text-center flex flex-col items-center gap-3">
                  <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center border border-white/5 mx-auto">
                    <Globe size={24} className="text-white/20" />
                  </div>
                  <p className="text-xs text-white/20 italic">No live matches found in current scan.</p>
               </div>
            )}
          </div>
        )}

        {!isAdding ? (
          <button 
            onClick={() => setIsAdding(true)}
            className="w-full h-16 border-2 border-dashed border-white/10 rounded-2xl flex items-center justify-center gap-2 text-white/50 hover:text-white hover:border-cyan-400/40 transition-all mb-8"
          >
            <Plus size={20} /> Add New Live Match
          </button>
        ) : (
          <form onSubmit={handleSubmit} id="match-form" className="liquid-glass rounded-3xl p-6 mb-8 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 relative">
                <label htmlFor="team1-name" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Team 1 Name</label>
                <input 
                  required
                  id="team1-name"
                  name="team1-name"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.team1}
                  onFocus={() => {
                    setShowTeam1Suggestions(true);
                    setTeam1Search(formData.team1);
                  }}
                  onBlur={() => setTimeout(() => setShowTeam1Suggestions(false), 200)}
                  onChange={e => {
                    setFormData({...formData, team1: e.target.value});
                    setTeam1Search(e.target.value);
                  }}
                />
                {showTeam1Suggestions && (combinedTeam1Suggestions.length > 0 || isSearchingTeam1) && (
                  <div className="absolute top-full left-0 right-0 mt-2 liquid-glass rounded-xl shadow-2xl z-[100] max-h-64 overflow-y-auto">
                    {isSearchingTeam1 && <div className="p-4 flex items-center gap-2 text-xs text-white/50"><Loader2 size={12} className="animate-spin" /> Deep searching teams...</div>}
                    {combinedTeam1Suggestions.map((t, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          const logoUrl = t.logo || (t.domain ? `https://logo.clearbit.com/${t.domain}` : `https://www.google.com/s2/favicons?domain=${t.domain || t.name.replace(/\s+/g, '').toLowerCase() + '.com'}&sz=128`);
                          setFormData({ ...formData, team1: t.name, team1Logo: logoUrl });
                          upsertLocalTeam(t.name, logoUrl, formData.category);
                          saveTeamToFirestore(t.name, logoUrl, t.domain, formData.category);
                          setShowTeam1Suggestions(false);
                        }}
                        className="w-full p-4 flex items-center gap-3 hover:bg-white/5 border-b border-white/5 text-left text-xs transition-colors"
                      >
                        <div className="w-8 h-8 flex-shrink-0 bg-white/5 rounded-lg border border-white/5 p-1">
                          <img 
                            src={t.logo || (t.domain ? `https://logo.clearbit.com/${t.domain}` : `https://www.google.com/s2/favicons?domain=${t.domain || t.name.replace(/\s+/g, '').toLowerCase() + '.com'}&sz=128`)} 
                            className="w-full h-full object-contain" 
                            referrerPolicy="no-referrer"
                            onError={(e) => (e.currentTarget.src = "https://i.imgur.com/3XIe0au.png")}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                           <span className="font-bold block truncate">{t.name}</span>
                           {t.domain && <span className="text-[10px] text-white/50 block truncate">{t.domain}</span>}
                        </div>
                        {POPULAR_TEAMS.some(pt => pt.name === t.name) && <span className="text-[9px] bg-cyan-500/20 text-cyan-400 px-1.5 py-0.5 rounded font-black">LOCAL</span>}
                        {firestoreTeams.some(ft => ft.name === t.name) && <span className="text-[9px] bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded font-black">DB</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label htmlFor="team1-logo" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Team 1 Logo URL</label>
                <input 
                  required
                  id="team1-logo"
                  name="team1-logo"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.team1Logo}
                  onChange={e => setFormData({...formData, team1Logo: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 relative">
                <label htmlFor="team2-name" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Team 2 Name</label>
                <input 
                  required
                  id="team2-name"
                  name="team2-name"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.team2}
                  onFocus={() => {
                    setShowTeam2Suggestions(true);
                    setTeam2Search(formData.team2);
                  }}
                  onBlur={() => setTimeout(() => setShowTeam2Suggestions(false), 200)}
                  onChange={e => {
                    setFormData({...formData, team2: e.target.value});
                    setTeam2Search(e.target.value);
                  }}
                />
                {showTeam2Suggestions && (combinedTeam2Suggestions.length > 0 || isSearchingTeam2) && (
                  <div className="absolute top-full left-0 right-0 mt-2 liquid-glass rounded-xl shadow-2xl z-[100] max-h-64 overflow-y-auto">
                    {isSearchingTeam2 && <div className="p-4 flex items-center gap-2 text-xs text-white/50"><Loader2 size={12} className="animate-spin" /> Deep searching teams...</div>}
                    {combinedTeam2Suggestions.map((t, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          const logoUrl = t.logo || (t.domain ? `https://logo.clearbit.com/${t.domain}` : `https://www.google.com/s2/favicons?domain=${t.domain || t.name.replace(/\s+/g, '').toLowerCase() + '.com'}&sz=128`);
                          setFormData({ ...formData, team2: t.name, team2Logo: logoUrl });
                          upsertLocalTeam(t.name, logoUrl, formData.category);
                          saveTeamToFirestore(t.name, logoUrl, t.domain, formData.category);
                          setShowTeam2Suggestions(false);
                        }}
                        className="w-full p-4 flex items-center gap-3 hover:bg-white/5 border-b border-white/5 text-left text-xs transition-colors"
                      >
                        <div className="w-8 h-8 flex-shrink-0 bg-white/5 rounded-lg border border-white/5 p-1">
                          <img 
                            src={t.logo || (t.domain ? `https://logo.clearbit.com/${t.domain}` : `https://www.google.com/s2/favicons?domain=${t.domain || t.name.replace(/\s+/g, '').toLowerCase() + '.com'}&sz=128`)} 
                            className="w-full h-full object-contain" 
                            referrerPolicy="no-referrer"
                            onError={(e) => (e.currentTarget.src = "https://i.imgur.com/3XIe0au.png")}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                           <span className="font-bold block truncate">{t.name}</span>
                           {t.domain && <span className="text-[10px] text-white/50 block truncate">{t.domain}</span>}
                        </div>
                        {POPULAR_TEAMS.some(pt => pt.name === t.name) && <span className="text-[9px] bg-cyan-500/20 text-cyan-400 px-1.5 py-0.5 rounded font-black">LOCAL</span>}
                        {firestoreTeams.some(ft => ft.name === t.name) && <span className="text-[9px] bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded font-black">DB</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label htmlFor="team2-logo" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Team 2 Logo URL</label>
                <input 
                  required
                  id="team2-logo"
                  name="team2-logo"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.team2Logo}
                  onChange={e => setFormData({...formData, team2Logo: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <label htmlFor="category" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Category</label>
                <select 
                  id="category"
                  name="category"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value})}
                >
                  <option value="football">Football</option>
                  <option value="cricket">Cricket</option>
                  <option value="motorsport">Motorsport</option>
                  <option value="wrestling">Wrestling</option>
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="tournament" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Tournament / League</label>
                <input 
                  id="tournament"
                  name="tournament"
                  placeholder="ICC Men's T20 World Cup, 2026"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.tournament}
                  onChange={e => setFormData({...formData, tournament: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="status" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Status</label>
                <select 
                  id="status"
                  name="status"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.status}
                  onChange={e => setFormData({...formData, status: e.target.value})}
                >
                  <option value="live">Live Now</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="finished">Finished</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="tournament-logo" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Tournament Logo URL</label>
                <input 
                  id="tournament-logo"
                  name="tournament-logo"
                  placeholder="Logo for league/tournament badge"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.tournamentLogo}
                  onChange={e => setFormData({...formData, tournamentLogo: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="start-time" className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Start Time</label>
                <input 
                  required
                  id="start-time"
                  name="start-time"
                  type="datetime-local"
                  className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-sm focus:border-cyan-400/40 outline-none transition-all"
                  value={formData.startTime}
                  onChange={e => setFormData({...formData, startTime: e.target.value})}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                 <label className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Stream Channels</label>
                 <button type="button" onClick={handleAddChannel} className="text-cyan-400 text-[10px] font-bold uppercase tracking-widest transition-all hover:scale-105">+ Add Channel</button>
              </div>
              {formData.channels.map((chan, idx) => (
                <div key={idx} className="relative space-y-2 p-4 bg-black/20 rounded-2xl border border-white/5">
                  <div className="flex gap-2 items-center">
                    <div className="flex-1 relative">
                       <label htmlFor={`channel-search-${idx}`} className="sr-only">Channel Name</label>
                       <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
                       <input 
                        id={`channel-search-${idx}`}
                        name={`channel-search-${idx}`}
                        placeholder="Search for channel name..."
                        className="w-full bg-black/40 border border-white/5 rounded-xl py-3 pl-10 pr-4 text-xs focus:border-cyan-400/40 outline-none transition-all"
                        value={activeSearchIndex === idx ? channelSearch : chan.name}
                        onFocus={() => {
                          setActiveSearchIndex(idx);
                          setChannelSearch(chan.name);
                        }}
                        onChange={e => {
                          if (activeSearchIndex === idx) {
                            setChannelSearch(e.target.value);
                          }
                          handleChannelChange(idx, 'name', e.target.value);
                        }}
                      />
                      {activeSearchIndex === idx && filteredAvailableChannels.length > 0 && (
                        <div className="absolute top-full left-0 right-0 mt-2 liquid-glass rounded-xl shadow-2xl z-[100] max-h-60 overflow-y-auto">
                          {filteredAvailableChannels.map((c, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => selectChannel(idx, c)}
                              className="w-full p-3 flex items-center gap-3 hover:bg-white/5 border-b border-white/5 text-left text-xs transition-colors"
                            >
                              <img src={c.logo} className="w-6 h-6 rounded-md bg-white/5" referrerPolicy="no-referrer" />
                              <div className="flex-1 truncate">
                                <div className="font-bold">{c.name}</div>
                                <div className="text-[10px] text-white/50">{c.group}</div>
                              </div>
                              {firestoreChannels.some(fc => fc.name === c.name) && <span className="text-[9px] bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded font-black">DB</span>}
                              {chan.url === c.url && <Check size={14} className="text-cyan-400" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {formData.channels.length > 1 && (
                      <button type="button" onClick={() => handleRemoveChannel(idx)} className="p-3 text-red-500 hover:bg-red-500/10 rounded-xl transition-all"><Trash2 size={16} /></button>
                    )}
                  </div>
                  <label htmlFor={`channel-url-${idx}`} className="sr-only">Channel URL</label>
                  <input 
                    id={`channel-url-${idx}`}
                    name={`channel-url-${idx}`}
                    placeholder="M3U8 URL (Auto-filled on selection)"
                    className="w-full bg-black/40 border border-white/5 rounded-xl p-3 text-xs focus:border-cyan-400/40 outline-none transition-all"
                    value={chan.url}
                    onChange={e => handleChannelChange(idx, 'url', e.target.value)}
                  />
                </div>
              ))}
              {activeSearchIndex !== null && (
                <div 
                  className="fixed inset-0 z-40 bg-transparent" 
                  onClick={() => {
                    setActiveSearchIndex(null);
                    setChannelSearch("");
                  }} 
                />
              )}
            </div>

            <div className="flex gap-3 pt-4">
              <button 
                type="submit"
                id="submit-match"
                name="submit-match"
                className="flex-1 bg-cyan-500 text-black font-black py-4 rounded-2xl flex items-center justify-center gap-2 hover:shadow-[0_0_15px_rgba(0,242,254,0.2)] transition-all active:scale-[0.98]"
              >
                <Save size={20} /> {editingId ? "Update Match" : "Publish Live"}
              </button>
              <button 
                type="button"
                id="cancel-match"
                name="cancel-match"
                onClick={() => {
                  setIsAdding(false);
                  setEditingId(null);
                }}
                className="px-6 border border-white/10 rounded-2xl font-bold hover:bg-white/5 transition-all"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          <h2 className="text-sm font-bold text-white/50 tracking-widest uppercase">Live Matches ({matches.length})</h2>
          {matches.map(m => (
            <div key={m.id} className="liquid-glass-subtle border border-white/5 p-4 rounded-2xl flex items-center justify-between group hover:border-white/10 transition-all">
              <div className="flex items-center gap-4">
                <div className="flex -space-x-2">
                  <img src={m.team1Logo} className="w-8 h-8 rounded-full border-2 border-[#0d111a] bg-white/5 shadow-lg" referrerPolicy="no-referrer" />
                  <img src={m.team2Logo} className="w-8 h-8 rounded-full border-2 border-[#0d111a] bg-white/5 shadow-lg" referrerPolicy="no-referrer" />
                </div>
                <div>
                  <div className="text-sm font-bold group-hover:text-cyan-400 transition-colors">{m.team1} vs {m.team2}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wider">{m.category} &bull; {m.channels.length} Channels</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                   onClick={() => updateDoc(doc(db, "matches", m.id), { status: m.status === 'live' ? 'finished' : 'live', updatedAt: serverTimestamp() })}
                   className={`text-[10px] font-bold px-4 py-1.5 rounded-full transition-all active:scale-95 ${m.status === 'live' ? 'bg-green-500/20 text-green-500 border border-green-500/20' : 'bg-white/5 text-white/50 border border-white/5'}`}
                >
                  {m.status.toUpperCase()}
                </button>
                <button onClick={() => handleEdit(m)} className="p-2.5 text-cyan-400 hover:bg-cyan-500/10 rounded-xl transition-all active:scale-90">
                  <Edit2 size={18} />
                </button>
                <button onClick={() => handleDelete(m.id)} className="p-2.5 text-red-500 hover:bg-red-500/10 rounded-xl transition-all active:scale-90">
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
