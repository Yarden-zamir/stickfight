import { defineApps, service } from "kitshn";

export default defineApps({
  stickfight: service({
    source: true,
    command: ["sh", "-c", "CHEESE_DATA=\"$KITSHN_DATA_DIR\" exec python3 -u server.py 8788"],
    port: 8788,
    restart: "always",
    hostname: "stickfight",
    suggest: { room: "Public apps" },
  }),
});
