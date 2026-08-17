import { Channel } from "../types";

export function parseM3U(content: string): Channel[] {
  const channels: Channel[] = [];
  const lines = content.split("\n");
  
  let currentInfo: Partial<Channel> = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.startsWith("#EXTINF")) {
      // Parse metadata
      const nameMatch = line.match(/,(.*)$/);
      const name = nameMatch ? nameMatch[1].trim() : "Unknown Channel";

      const logoMatch = line.match(/tvg-logo="([^"]*)"/);
      const groupMatch = line.match(/group-title="([^"]*)"/);
      const idMatch = line.match(/tvg-id="([^"]*)"/);
      const referrerMatch = line.match(/http-referrer="([^"]*)"/);
      const userAgentMatch = line.match(/http-user-agent="([^"]*)"/);

      currentInfo = {
        id: idMatch ? idMatch[1] : `channel-${channels.length}`,
        name: name,
        logo: logoMatch ? logoMatch[1] : "",
        group: groupMatch ? groupMatch[1] : "General",
        referrer: referrerMatch ? referrerMatch[1] : undefined,
        userAgent: userAgentMatch ? userAgentMatch[1] : undefined,
      };
    } else if (line.startsWith("http")) {
      if (currentInfo.name) {
        channels.push({
          ...(currentInfo as Channel),
          url: line,
        });
        currentInfo = {};
      }
    }
  }

  return channels;
}
