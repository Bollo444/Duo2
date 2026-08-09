#!/bin/bash
# Ensure only one instance of DuoConnect runs
# Kill any existing processes on port 9494

PORT=9494

# Find and kill any process listening on the port
EXISTING_PID=$(ss -tlnp "sport = :$PORT" | grep -oP 'pid=\K\d+' | head -1)
if [ -n "$EXISTING_PID" ]; then
  echo "Killing existing DuoConnect process (PID: $EXISTING_PID) on port $PORT"
  kill -9 "$EXISTING_PID" 2>/dev/null
  sleep 1
fi

# Also kill any other tsx/node server processes that might be running
pkill -9 -f "tsx.*src/server" 2>/dev/null
pkill -9 -f "node.*dist/server" 2>/dev/null
sleep 1

# Start the server
cd /home/ariel/duoconnect
exec npx tsx src/server/server.ts
