import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useSession } from './session';

export function useLiveBoard(projectId, onChange) {
  const access = useSession((state) => state.access);
  const [people, setPeople] = useState([]);
  const [cursors, setCursors] = useState({});
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);
  const sent = useRef(0);
  const handler = useRef(onChange);
  handler.current = onChange;
  useEffect(() => {
    if (!projectId || !access) return;
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      auth: { projectId, access },
    });
    socketRef.current = socket;
    let previous = false;
    socket.on('connect', () => {
      setConnected(true);
      if (previous) handler.current(null);
      previous = true;
    });
    socket.on('disconnect', () => {
      setConnected(false);
      setPeople([]);
      setCursors({});
    });
    socket.on('board:change', (event) => handler.current(event));
    socket.on('board:presence', setPeople);
    socket.on('board:cursor', (cursor) =>
      setCursors((old) => ({ ...old, [cursor.socketId]: { ...cursor, time: Date.now() } })),
    );
    socket.on('board:cursor-left', (id) =>
      setCursors((old) => Object.fromEntries(Object.entries(old).filter(([key]) => key !== id))),
    );
    const interval = setInterval(
      () =>
        setCursors((old) =>
          Object.fromEntries(
            Object.entries(old).filter(([, cursor]) => Date.now() - cursor.time < 4000),
          ),
        ),
      2000,
    );
    return () => {
      clearInterval(interval);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [projectId, access]);
  function pointer(event) {
    if (
      !socketRef.current?.connected ||
      event.pointerType === 'touch' ||
      Date.now() - sent.current < 55
    )
      return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    sent.current = Date.now();
    socketRef.current.volatile.emit('board:cursor', {
      x: (event.clientX - left) / width,
      y: (event.clientY - top) / height,
    });
  }
  return { people, cursors, connected, pointer };
}
