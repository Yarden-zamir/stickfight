import { defineApps, service } from "kitshn";

export default defineApps({
  "big-cheese": service({
    source: true,
    command: ["sh", "-c", "CHEESE_DATA=\"$KITSHN_DATA_DIR\" exec python3 -u server.py 8788"],
    port: 8788,
    hostname: "big-cheese",
    runsOn: "oracle-vps-08e635",
  }),
});
