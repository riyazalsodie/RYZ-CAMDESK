import { useEffect, useRef, type RefObject } from "react";
import { cn } from "@/lib/utils";

interface StreamViewProps {
  wsUrl: string;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onFirstFrame: () => void;
  onFrameSize?: (width: number, height: number) => void;
  objectFit?: "contain" | "cover";
  className?: string;
}

/**
 * Renders the phone's live JPEG frames from the local Rust relay onto a canvas.
 * Uses a binary WebSocket so frames never pile up: if decoding lags, only the newest frame is kept.
 */
export function StreamView({
  wsUrl,
  canvasRef,
  onFirstFrame,
  onFrameSize,
  objectFit = "contain",
  className,
}: StreamViewProps) {
  const firstFrameRef = useRef(onFirstFrame);
  firstFrameRef.current = onFirstFrame;
  const frameSizeRef = useRef(onFrameSize);
  frameSizeRef.current = onFrameSize;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let socket: WebSocket | null = null;
    let stopped = false;
    let decoding = false;
    let pending: ArrayBuffer | null = null;
    let gotFirst = false;
    let attempts = 0;
    let reconnectTimer: number | null = null;

    canvas.width = 1280;
    canvas.height = 720;
    ctx.fillStyle = "#020403";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pump = async () => {
      if (decoding || !pending || stopped) return;
      const data = pending;
      pending = null;
      decoding = true;
      try {
        const bitmap = await createImageBitmap(new Blob([data], { type: "image/jpeg" }));
        if (stopped) {
          bitmap.close();
          return;
        }
        if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          frameSizeRef.current?.(bitmap.width, bitmap.height);
        }
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        if (!gotFirst) {
          gotFirst = true;
          firstFrameRef.current();
        }
      } catch {
        // Drop a malformed frame and carry on with the next one.
      } finally {
        decoding = false;
      }
      if (pending && !stopped) void pump();
    };

    const scheduleReconnect = () => {
      if (stopped || reconnectTimer !== null) return;
      attempts += 1;
      if (attempts > 30) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, 900);
    };

    const connect = () => {
      if (stopped) return;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        scheduleReconnect();
        return;
      }
      socket.binaryType = "arraybuffer";
      socket.onopen = () => {
        attempts = 0;
      };
      socket.onmessage = (event) => {
        if (event.data instanceof ArrayBuffer) {
          pending = event.data;
          void pump();
        }
      };
      socket.onclose = () => {
        if (!stopped) scheduleReconnect();
      };
      socket.onerror = () => {
        try {
          socket?.close();
        } catch {
          /* ignore */
        }
      };
    };

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      try {
        socket?.close();
      } catch {
        /* ignore */
      }
    };
  }, [wsUrl, canvasRef]);

  return (
    <canvas
      ref={canvasRef}
      className={cn(
        "h-full w-full",
        objectFit === "cover" ? "object-cover" : "object-contain",
        className,
      )}
      aria-label="Live phone camera feed"
    />
  );
}
