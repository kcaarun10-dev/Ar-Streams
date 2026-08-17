import React from "react";
import { Radio, Tv, Layers, Compass } from "lucide-react";
import { motion } from "motion/react";

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  const tabs = [
    { id: "sports", label: "Live Sports", icon: Radio },
    { id: "iptv", label: "IPTV TV", icon: Tv },
  ];

  return (
    <nav 
      id="bottom-navigation-bar"
      className="h-16 w-full liquid-glass border-t border-white/10 flex items-center justify-around shrink-0 relative z-40 px-4 backdrop-blur-2xl"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            id={`nav-tab-${tab.id}`}
            onClick={() => onTabChange(tab.id)}
            className="flex flex-col items-center justify-center gap-1 group py-1.5 flex-1 relative transition-all"
          >
            {isActive && (
              <motion.div 
                layoutId="activeNavPill"
                className="absolute inset-0 mx-4 bg-cyan-500/10 rounded-2xl border border-cyan-400/30 -z-10 shadow-[0_0_15px_rgba(0,242,254,0.15)]"
                transition={{ type: "spring", stiffness: 350, damping: 30 }}
              />
            )}
            <div className={`transition-all duration-300 ${isActive ? "text-cyan-400 scale-110 drop-shadow-[0_0_8px_rgba(0,242,254,0.6)]" : "text-white/40 group-hover:text-white"}`}>
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
            </div>
            <span className={`text-[10px] font-extrabold tracking-wide transition-colors ${isActive ? "text-cyan-300" : "text-white/50"}`}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
