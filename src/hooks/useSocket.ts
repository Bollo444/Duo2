import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketOptions {
  autoConnect?: boolean;
  url?: string;
}

interface UseSocketReturn {
  socket: Socket | null;
  isConnected: boolean;
  joinRoom: (roomId: string) => void;
  leaveRoom: (roomId: string) => void;
  emit: (event: string, data: unknown) => void;
}

const DEFAULT_URL = import.meta.env.VITE_SERVER_URL || '/';

/**
 * useSocket Hook
 * 
 * Provides Socket.IO connection management for real-time features:
 * - Automatic connection management
 * - Room join/leave for story-specific updates
 * - Event emission helpers
 */
export function useSocket(options: SocketOptions = {}): UseSocketReturn {
  const { autoConnect = true, url = DEFAULT_URL } = options;
  
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!autoConnect) return;

    // Initialize socket connection (websocket-only to match the hardened server)
    socketRef.current = io(url, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      autoConnect: true,
    });

    const socket = socketRef.current;

    // Connection events
    socket.on('connect', () => {
      setIsConnected(true);
      console.log('[Socket] Connected:', socket.id);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      console.log('[Socket] Disconnected');
    });

    socket.on('connect_error', (error) => {
      console.error('[Socket] Connection error:', error.message);
    });

    // Cleanup on unmount
    return () => {
      if (socket.connected) {
        socket.disconnect();
      }
      socket.removeAllListeners();
      socketRef.current = null;
      setIsConnected(false);
    };
  }, [autoConnect, url]);

  const joinRoom = (roomId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('join-room', roomId);
      console.log('[Socket] Joined room:', roomId);
    }
  };

  const leaveRoom = (roomId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('leave-room', roomId);
      console.log('[Socket] Left room:', roomId);
    }
  };

  const emit = (event: string, data: unknown) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit(event, data);
    }
  };

  return {
    socket: socketRef.current,
    isConnected,
    joinRoom,
    leaveRoom,
    emit,
  };
}

/**
 * useSocketRoom Hook
 * 
 * Higher-level hook that automatically manages room membership
 * for a specific story/resource
 */
export function useSocketRoom(roomId: string | null, options?: SocketOptions) {
  const { socket, isConnected, joinRoom, leaveRoom } = useSocket(options);

  useEffect(() => {
    if (!roomId || !isConnected) return;

    joinRoom(roomId);

    return () => {
      leaveRoom(roomId);
    };
  }, [roomId, isConnected, joinRoom, leaveRoom]);

  return { socket, isConnected };
}

export default useSocket;
