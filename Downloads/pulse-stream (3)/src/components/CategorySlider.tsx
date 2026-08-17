import React from "react";
import { Grid, Trophy, Globe, Zap, Disc, Film, Sparkles, Gamepad2 } from "lucide-react";

interface Category {
  id: string;
  name: string;
  icon: React.ElementType;
}

const CATEGORIES: Category[] = [
  { id: "all", name: "All Streams", icon: Grid },
  { id: "cinema", name: "Sci-Fi & 4K", icon: Film },
  { id: "football", name: "Football", icon: Globe },
  { id: "cricket", name: "Cricket", icon: Trophy },
  { id: "motorsport", name: "Motorsport", icon: Zap },
  { id: "esports", name: "Esports", icon: Gamepad2 },
];

export function CategorySlider({ 
  activeCategory, 
  onCategoryChange 
}: { 
  activeCategory: string; 
  onCategoryChange: (id: string) => void 
}) {
  return (
    <div className="flex gap-3 px-6 py-4 overflow-x-auto scrollbar-hide shrink-0">
      {CATEGORIES.map((cat) => {
        const Icon = cat.icon;
        const isActive = activeCategory === cat.id;

        return (
          <button
            key={cat.id}
            id={`category-btn-${cat.id}`}
            onClick={() => onCategoryChange(cat.id)}
            className="flex flex-col items-center gap-2 group min-w-[72px]"
          >
            <div className={`relative w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 ${
              isActive 
                ? "liquid-glass border-2 border-cyan-400 text-cyan-300 shadow-[0_0_20px_rgba(0,242,254,0.35)] scale-105" 
                : "bg-white/5 border border-white/10 text-white/50 hover:text-white hover:border-white/20"
            }`}>
              <Icon 
                size={22} 
                className={isActive ? "text-cyan-300 drop-shadow-[0_0_8px_rgba(0,242,254,0.6)]" : "text-white/60 group-hover:text-white"} 
              />
            </div>
            <span className={`text-[11px] font-extrabold tracking-tight transition-colors ${
              isActive ? "text-cyan-300" : "text-white/40 group-hover:text-white"
            }`}>
              {cat.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
