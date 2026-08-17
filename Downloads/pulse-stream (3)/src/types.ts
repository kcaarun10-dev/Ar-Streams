export interface StreamServer {
  id: string;
  name: string;
  location: string;
  ping: number; // in ms
  badge?: string;
  url: string;
  protocol?: 'HLS' | 'MP4' | 'DASH' | 'EMBED';
  userAgent?: string;
  referrer?: string;
}

export interface MatchChannel {
  name: string;
  url: string;
  userAgent?: string;
  referrer?: string;
  quality?: string;
  ping?: number;
  serverLocation?: string;
  protocol?: 'HLS' | 'MP4' | 'DASH' | 'EMBED';
}

export interface SubtitleTrack {
  id: string;
  label: string;
  srclang: string;
  src?: string;
}

export interface StreamQuality {
  id: string;
  label: string;
  resolution: string;
  bitrate: string;
  fps: number;
}

export interface StreamItem {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  description: string;
  thumbnail: string;
  backdropUrl?: string;
  isLive: boolean;
  viewCount: number;
  likesCount: number;
  qualityBadge: string; // e.g. "4K UHD" | "1080P 60FPS"
  audioCodec: string;   // e.g. "Dolby Atmos 5.1" | "Spatial Audio"
  rating: string;
  duration?: string;
  releaseYear?: string;
  tags: string[];
  servers: StreamServer[];
}

export interface Match {
  id: string;
  team1: string;
  team1Logo: string;
  team2: string;
  team2Logo: string;
  category: string;
  startTime: any; // Firestore Timestamp or ISO string
  status: 'upcoming' | 'live' | 'finished';
  channels: MatchChannel[];
  createdAt: any;
  updatedAt: any;
  viewers?: number;
  tournament?: string;
  tournamentLogo?: string;
  league?: string;
}

export interface Team {
  id: string;
  name: string;
  logo: string;
  domain?: string;
  category?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Channel {
  id: string;
  name: string;
  logo: string;
  group: string;
  url: string;
  userAgent?: string;
  referrer?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface StreamDiagnostics {
  resolution: string;
  bitrate: string;
  bufferHealth: number; // in seconds
  latency: number;      // in ms
  droppedFrames: number;
  codec: string;
  serverNode: string;
}

