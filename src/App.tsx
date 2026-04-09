/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Mic, MicOff, Power, Globe, Sparkles, AlertCircle } from "lucide-react";
import { AudioStreamer, AudioPlayer } from "./lib/audio-streamer";
import { LiveSession, SessionState } from "./lib/live-session";

export default function App() {
  const [state, setState] = useState<SessionState>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [isKeySelected, setIsKeySelected] = useState(true); // Default to true, check on mount

  const sessionRef = useRef<LiveSession | null>(null);
  const streamerRef = useRef<AudioStreamer | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);

  const apiKey = process.env.GEMINI_API_KEY;

  useEffect(() => {
    // Check if we need to select a key (for live models)
    const checkKey = async () => {
      if (typeof window !== "undefined" && (window as any).aistudio?.hasSelectedApiKey) {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        setIsKeySelected(hasKey);
      }
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    if ((window as any).aistudio?.openSelectKey) {
      await (window as any).aistudio.openSelectKey();
      setIsKeySelected(true);
    }
  };

  const [lastAction, setLastAction] = useState<string | null>(null);

  const startSession = useCallback(async () => {
    if (!apiKey && !isKeySelected) {
      setError("Please select an API key first.");
      return;
    }

    try {
      setError(null);
      playerRef.current = new AudioPlayer();
      
      streamerRef.current = new AudioStreamer((base64) => {
        sessionRef.current?.sendAudio(base64);
      });

      sessionRef.current = new LiveSession(apiKey || (process.env as any).API_KEY, {
        onStateChange: (newState) => {
          setState(newState);
          if (newState === "connected") {
            streamerRef.current?.start();
          }
        },
        onAudioData: (base64) => {
          playerRef.current?.playChunk(base64);
        },
        onInterrupted: () => {
          playerRef.current?.stop();
        },
        onToolCall: (name, args) => {
          if (name === "openWebsite") {
            setLastAction(`Opening ${args.url}...`);
            setTimeout(() => setLastAction(null), 3000);
          }
        },
        onError: (err) => {
          console.error("Session Error:", err);
          setError("Something went wrong with Jaanu. Try again?");
          stopSession();
        },
      });

      await sessionRef.current.connect();
    } catch (err) {
      console.error("Start Error:", err);
      setError("Failed to connect to Jaanu.");
      stopSession();
    }
  }, [apiKey, isKeySelected]);

  const stopSession = useCallback(() => {
    sessionRef.current?.disconnect();
    streamerRef.current?.stop();
    playerRef.current?.stop();
    setState("disconnected");
  }, []);

  const toggleSession = () => {
    if (state === "disconnected") {
      startSession();
    } else {
      stopSession();
    }
  };

  return (
    <div className="fixed inset-0 bg-[#050505] text-white font-sans overflow-hidden flex flex-col items-center justify-center">
      {/* Background Atmosphere */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-900/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-900/20 blur-[120px] rounded-full" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,#050505_70%)]" />
      </div>

      {/* Header */}
      <div className="absolute top-8 left-0 w-full px-8 flex justify-between items-center z-10">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
          <span className="text-xs font-mono tracking-widest uppercase opacity-50">Jaanu Live v1.0</span>
        </div>
        {!isKeySelected && (
          <button 
            onClick={handleSelectKey}
            className="text-[10px] uppercase tracking-tighter border border-white/20 px-3 py-1 rounded-full hover:bg-white/10 transition-colors"
          >
            Select API Key
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex flex-col items-center gap-12 w-full max-w-md px-6">
        {/* Visualizer / Orb */}
        <div className="relative w-64 h-64 flex items-center justify-center">
          <AnimatePresence>
            {state !== "disconnected" && (
              <>
                {/* Outer Glows */}
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ 
                    scale: state === "speaking" ? [1, 1.3, 1] : 1,
                    opacity: state === "speaking" ? [0.3, 0.5, 0.3] : 0.3,
                    backgroundColor: state === "speaking" 
                      ? ["rgba(147, 51, 234, 0.3)", "rgba(236, 72, 153, 0.4)", "rgba(147, 51, 234, 0.3)"] 
                      : "rgba(147, 51, 234, 0.3)",
                  }}
                  transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                  className="absolute inset-0 blur-[80px] rounded-full"
                />
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ 
                    scale: state === "listening" ? [1, 1.15, 1] : 1,
                    opacity: 0.2,
                  }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute inset-0 bg-blue-600/20 blur-[50px] rounded-full"
                />
              </>
            )}
          </AnimatePresence>

          {/* Central Orb */}
          <motion.button
            onClick={toggleSession}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            animate={{
              scale: state === "speaking" ? [1, 1.05, 1] : 1,
              boxShadow: state === "speaking" 
                ? [
                    "0 0 50px rgba(147, 51, 234, 0.5)", 
                    "0 0 70px rgba(236, 72, 153, 0.7)", 
                    "0 0 50px rgba(147, 51, 234, 0.5)"
                  ] 
                : state === "disconnected" 
                ? "0 0 0px rgba(0,0,0,0)" 
                : "0 0 50px rgba(147, 51, 234, 0.5)",
            }}
            transition={{ 
              scale: { repeat: Infinity, duration: 2, ease: "easeInOut" },
              boxShadow: { repeat: Infinity, duration: 2, ease: "easeInOut" }
            }}
            className={`relative w-48 h-48 rounded-full flex items-center justify-center transition-all duration-500 ${
              state === "disconnected" 
                ? "bg-white/5 border border-white/10" 
                : state === "speaking"
                ? "bg-gradient-to-br from-purple-500 to-pink-500"
                : "bg-gradient-to-br from-purple-600 to-blue-600"
            }`}
          >
            <div className="absolute inset-0 rounded-full bg-black/20 backdrop-blur-sm" />
            <div className="relative z-10">
              {state === "disconnected" ? (
                <Power className="w-12 h-12 text-white/40" />
              ) : state === "connecting" ? (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                >
                  <Sparkles className="w-12 h-12 text-white" />
                </motion.div>
              ) : state === "speaking" ? (
                <div className="flex gap-1 items-center h-8">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <motion.div
                      key={i}
                      animate={{ height: [8, 32, 8] }}
                      transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.1 }}
                      className="w-1 bg-white rounded-full"
                    />
                  ))}
                </div>
              ) : (
                <Mic className="w-12 h-12 text-white" />
              )}
            </div>
          </motion.button>
        </div>

        {/* Status & Info */}
        <div className="text-center space-y-4">
          <motion.h1 
            key={state}
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="text-3xl font-light tracking-tight"
          >
            {state === "disconnected" ? "Hey, I'm Jaanu." : 
             state === "connecting" ? "Getting ready..." :
             state === "speaking" ? "Listen up, babe." :
             "I'm listening..."}
          </motion.h1>
          
          <p className="text-sm text-white/40 max-w-[280px] mx-auto leading-relaxed">
            {state === "disconnected" 
              ? "Tap the button to start our little chat. Don't be shy." 
              : state === "connected" || state === "listening"
              ? "Go ahead, tell me something interesting. I'm all ears."
              : state === "speaking"
              ? "I have a lot to say, so pay attention."
              : "Connecting to the grid..."}
          </p>

          <AnimatePresence>
            {lastAction && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="inline-flex items-center gap-2 bg-white/10 border border-white/20 px-4 py-2 rounded-full text-[10px] uppercase tracking-widest text-purple-400"
              >
                <Globe className="w-3 h-3" />
                {lastAction}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 px-4 py-2 rounded-lg text-red-400 text-xs"
            >
              <AlertCircle className="w-4 h-4" />
              {error}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Actions */}
      <div className="absolute bottom-12 left-0 w-full flex justify-center gap-8 z-10 opacity-30 hover:opacity-100 transition-opacity">
        <div className="flex flex-col items-center gap-1">
          <div className="p-2 rounded-full border border-white/10">
            <Globe className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase tracking-widest">Web Tools</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <div className="p-2 rounded-full border border-white/10">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase tracking-widest">AI Core</span>
        </div>
      </div>
    </div>
  );
}

