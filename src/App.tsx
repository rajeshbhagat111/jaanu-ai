/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Mic, MicOff, Power, Globe, Sparkles, AlertCircle, ExternalLink, CheckCircle2, Settings2, ChevronDown, MessageSquare, Copy, Monitor, History } from "lucide-react";
import { AudioStreamer, AudioPlayer } from "./lib/audio-streamer";
import { LiveSession, SessionState } from "./lib/live-session";

const WITTY_CONFIRMATIONS = [
  "Done, babe. Anything else?",
  "On it! Don't get lost.",
  "Opened it. You're welcome.",
  "There you go. Happy now?",
  "Consider it done, gorgeous.",
  "I'm so good at this, right?",
  "Magic! It's open now.",
  "Your wish is my command, honey.",
  "I made it look easy, didn't I?",
  "Boom. Handled like a pro.",
  "You're lucky I'm so fast.",
  "Don't blink, you might miss me.",
  "Always happy to help my favorite.",
  "I'm basically a genius, I know.",
  "Task complete. Reward me later?",
  "I've got your back, always.",
  "Easy peasy for someone like me.",
  "Just doing what I do best.",
  "You're welcome, sweetie.",
  "Another one for the win!",
];

const AVAILABLE_VOICES = [
  { id: "Kore", name: "Kore (Warm)", description: "Soft and engaging" },
  { id: "Zephyr", name: "Zephyr (Breezy)", description: "Light and airy" },
  { id: "Puck", name: "Puck (Playful)", description: "Witty and sharp" },
  { id: "Charon", name: "Charon (Deep)", description: "Calm and steady" },
  { id: "Fenrir", name: "Fenrir (Bold)", description: "Strong and clear" },
];

export default function App() {
  const [state, setState] = useState<SessionState>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [isKeySelected, setIsKeySelected] = useState(true); // Default to true, check on mount
  const [selectedVoice, setSelectedVoice] = useState(() => localStorage.getItem("jaanu_voice") || "Kore");
  const [showVoicePicker, setShowVoicePicker] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [history, setHistory] = useState<{ id: string; type: string; message: string; timestamp: Date }[]>([]);
  const [showHistory, setShowHistory] = useState(false);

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

  const [lastAction, setLastAction] = useState<{ type: string; message: string } | null>(null);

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
          setIsProcessing(true);
          
          let message = "";
          if (name === "getJoke") message = "Preparing something funny...";
          else if (name === "whoAreYou") message = "Allow me to introduce myself...";
          else if (name === "getOpinion") message = `Thinking about ${args.topic}...`;
          else if (name === "sendWhatsApp") message = `Preparing message for ${args.phone}...`;
          else if (name === "copyToClipboard") message = "Copying to your clipboard...";
          else if (name === "controlPC") message = `Executing PC command: ${args.action}...`;
          else message = WITTY_CONFIRMATIONS[Math.floor(Math.random() * WITTY_CONFIRMATIONS.length)];

          // Dynamic delay: base 400ms + 20ms per character, capped between 600ms and 1200ms
          const dynamicDelay = Math.min(Math.max(400 + (message.length * 20), 600), 1200);

          setTimeout(() => {
            setIsProcessing(false);
            if (name === "openWebsite" || name === "getJoke" || name === "whoAreYou" || name === "getOpinion" || name === "sendWhatsApp" || name === "copyToClipboard" || name === "controlPC") {
              setLastAction({ type: name, message });
              setHistory(prev => [{ id: Math.random().toString(36).substr(2, 9), type: name, message, timestamp: new Date() }, ...prev].slice(0, 5));
              setTimeout(() => setLastAction(null), 2500);
            }
          }, dynamicDelay);
        },
        onError: (err) => {
          console.error("Session Error:", err);
          setError("Something went wrong with Jaanu. Try again?");
          stopSession();
        },
      });

      await sessionRef.current.connect(selectedVoice);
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
        
        <div className="flex items-center gap-4">
          <div className="relative">
            <button 
              onClick={() => setShowVoicePicker(!showVoicePicker)}
              className="flex items-center gap-2 text-[10px] uppercase tracking-widest bg-white/5 border border-white/10 px-3 py-1.5 rounded-full hover:bg-white/10 transition-colors"
            >
              <Settings2 className="w-3 h-3" />
              {selectedVoice}
              <ChevronDown className={`w-3 h-3 transition-transform ${showVoicePicker ? "rotate-180" : ""}`} />
            </button>

            <AnimatePresence>
              {showVoicePicker && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute top-full mt-2 right-0 w-48 bg-[#121212] border border-white/10 rounded-xl overflow-hidden shadow-2xl z-20"
                >
                  {AVAILABLE_VOICES.map((voice) => (
                    <button
                      key={voice.id}
                      onClick={() => {
                        setSelectedVoice(voice.id);
                        setShowVoicePicker(false);
                        if (state !== "disconnected") {
                          stopSession();
                          setError("Voice changed. Restarting session...");
                          setTimeout(() => startSession(), 1000);
                        }
                      }}
                      className={`w-full px-4 py-3 text-left hover:bg-white/5 transition-colors flex flex-col gap-0.5 ${
                        selectedVoice === voice.id ? "bg-purple-500/10" : ""
                      }`}
                    >
                      <span className={`text-[11px] font-medium ${selectedVoice === voice.id ? "text-purple-400" : "text-white"}`}>
                        {voice.name}
                      </span>
                      <span className="text-[9px] text-white/40 uppercase tracking-tighter">
                        {voice.description}
                      </span>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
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
                    scale: state === "speaking" ? [1, 1.5, 1] : 1,
                    opacity: state === "speaking" ? [0.4, 0.7, 0.4] : 0.3,
                    backgroundColor: state === "speaking" 
                      ? ["rgba(147, 51, 234, 0.4)", "rgba(236, 72, 153, 0.6)", "rgba(147, 51, 234, 0.4)"] 
                      : "rgba(147, 51, 234, 0.3)",
                  }}
                  transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
                  className="absolute inset-0 blur-[100px] rounded-full"
                />
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ 
                    scale: state === "listening" ? [1, 1.2, 1] : 1,
                    opacity: state === "listening" ? 0.3 : 0.2,
                  }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute inset-0 bg-blue-600/30 blur-[60px] rounded-full"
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
              scale: state === "speaking" 
                ? [1, 1.08, 1] 
                : (state === "disconnected" || state === "connected")
                ? [1, 1.03, 1]
                : 1,
              background: state === "speaking" || state === "disconnected" || state === "connected"
                ? [
                    "linear-gradient(135deg, #9333ea 0%, #ec4899 100%)",
                    "linear-gradient(135deg, #ec4899 0%, #9333ea 100%)",
                    "linear-gradient(135deg, #9333ea 0%, #ec4899 100%)"
                  ]
                : "linear-gradient(135deg, #7c3aed 0%, #2563eb 100%)",
              boxShadow: state === "speaking" 
                ? [
                    "0 0 60px rgba(147, 51, 234, 0.6)", 
                    "0 0 90px rgba(236, 72, 153, 0.8)", 
                    "0 0 60px rgba(147, 51, 234, 0.6)"
                  ] 
                : (state === "disconnected" || state === "connected")
                ? [
                    "0 0 30px rgba(147, 51, 234, 0.2)", 
                    "0 0 50px rgba(236, 72, 153, 0.3)", 
                    "0 0 30px rgba(147, 51, 234, 0.2)"
                  ]
                : "0 0 50px rgba(147, 51, 234, 0.5)",
            }}
            transition={{ 
              scale: { 
                repeat: Infinity, 
                duration: state === "speaking" ? 2 : 8, 
                ease: "easeInOut" 
              },
              background: { 
                repeat: Infinity, 
                duration: state === "speaking" ? 3 : 12, 
                ease: "linear" 
              },
              boxShadow: { 
                repeat: Infinity, 
                duration: state === "speaking" ? 2 : 8, 
                ease: "easeInOut" 
              }
            }}
            className={`relative w-48 h-48 rounded-full flex items-center justify-center transition-all duration-500 ${
              state === "disconnected" 
                ? "border border-white/10" 
                : "border-0"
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

          <AnimatePresence mode="wait">
            {isProcessing ? (
              <motion.div
                key="processing"
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.9 }}
                className="mt-6 flex flex-col items-center gap-3"
              >
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                  className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/30 backdrop-blur-sm"
                >
                  <Settings2 className="w-6 h-6" />
                </motion.div>
                <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-white/30 animate-pulse">
                  Jaanu is thinking...
                </span>
              </motion.div>
            ) : lastAction ? (
              <motion.div
                key="action"
                initial={{ opacity: 0, y: 30, scale: 0.7 }}
                animate={{ 
                  opacity: 1, 
                  y: 0, 
                  scale: 1,
                  transition: {
                    type: "spring",
                    stiffness: 400,
                    damping: 25
                  }
                }}
                exit={{ opacity: 0, scale: 0.5, y: -20, transition: { duration: 0.3 } }}
                className="mt-6 relative flex flex-col items-center gap-4"
              >
                {/* Particle Effects */}
                <div className="absolute inset-0 pointer-events-none">
                  {[...Array(8)].map((_, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                      animate={{ 
                        opacity: [0, 1, 0], 
                        scale: [0, 1, 0.5],
                        x: (Math.random() - 0.5) * 100,
                        y: (Math.random() - 0.5) * 100,
                      }}
                      transition={{ 
                        duration: 1.5, 
                        repeat: Infinity, 
                        delay: i * 0.1,
                        ease: "easeOut"
                      }}
                      className="absolute left-1/2 top-1/2 w-1.5 h-1.5 rounded-full bg-pink-400/60 blur-[1px]"
                    />
                  ))}
                </div>

                <motion.div 
                  animate={{ 
                    rotateY: [0, 180, 360],
                    scale: [1, 1.1, 1],
                    boxShadow: [
                      "0 0 20px rgba(236, 72, 153, 0.2)",
                      "0 0 40px rgba(147, 51, 234, 0.4)",
                      "0 0 20px rgba(236, 72, 153, 0.2)"
                    ]
                  }}
                  transition={{ 
                    rotateY: { duration: 3, repeat: Infinity, ease: "linear" },
                    scale: { duration: 2, repeat: Infinity, ease: "easeInOut" },
                    boxShadow: { duration: 2, repeat: Infinity, ease: "easeInOut" }
                  }}
                  className="w-16 h-16 rounded-3xl bg-gradient-to-br from-pink-500/40 to-purple-600/40 border border-white/20 flex items-center justify-center text-white backdrop-blur-xl relative z-10"
                >
                  {lastAction.type === "openWebsite" ? (
                    <Globe className="w-9 h-9 text-pink-200" />
                  ) : lastAction.type === "getJoke" ? (
                    <Sparkles className="w-9 h-9 text-yellow-200" />
                  ) : lastAction.type === "whoAreYou" ? (
                    <Sparkles className="w-9 h-9 text-purple-200" />
                  ) : lastAction.type === "getOpinion" ? (
                    <Sparkles className="w-9 h-9 text-blue-200" />
                  ) : lastAction.type === "sendWhatsApp" ? (
                    <MessageSquare className="w-9 h-9 text-green-300" />
                  ) : lastAction.type === "copyToClipboard" ? (
                    <Copy className="w-9 h-9 text-blue-300" />
                  ) : lastAction.type === "controlPC" ? (
                    <Monitor className="w-9 h-9 text-red-300" />
                  ) : (
                    <CheckCircle2 className="w-9 h-9 text-purple-200" />
                  )}
                </motion.div>
                
                <motion.div
                  initial={{ opacity: 0, filter: "blur(10px)" }}
                  animate={{ opacity: 1, filter: "blur(0px)" }}
                  transition={{ delay: 0.2 }}
                  className="px-6 py-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-2xl flex items-center gap-3 shadow-[0_8px_32px_rgba(0,0,0,0.4)] relative z-10"
                >
                  <Sparkles className="w-4 h-4 text-pink-400 animate-pulse" />
                  <span className="text-sm font-medium text-pink-100 tracking-wide italic">
                    "{lastAction.message}"
                  </span>
                  <Sparkles className="w-4 h-4 text-purple-400 animate-pulse" />
                </motion.div>
              </motion.div>
            ) : null}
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

      {/* History Section */}
      <div className="absolute bottom-6 left-6 z-20">
        <motion.div
          initial={false}
          animate={{ height: showHistory ? "auto" : "40px", width: showHistory ? "280px" : "40px" }}
          className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl"
        >
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="w-full h-10 flex items-center justify-center hover:bg-white/5 transition-colors"
          >
            <History className={`w-4 h-4 text-pink-300 transition-transform duration-300 ${showHistory ? "rotate-180" : ""}`} />
          </button>
          
          <AnimatePresence>
            {showHistory && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="px-4 pb-4 space-y-3"
              >
                <div className="pt-2 border-t border-white/5">
                  <span className="text-[10px] uppercase tracking-widest font-bold text-white/40">Recent Activity</span>
                </div>
                {history.length === 0 ? (
                  <p className="text-[11px] text-white/30 italic py-2">No history yet, babe.</p>
                ) : (
                  <div className="space-y-2">
                    {history.map((item) => (
                      <motion.div
                        key={item.id}
                        initial={{ x: -10, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        className="flex items-start gap-3 p-2 rounded-xl bg-white/5 border border-white/5"
                      >
                        <div className="mt-0.5">
                          {item.type === "openWebsite" ? <Globe className="w-3 h-3 text-pink-400" /> :
                           item.type === "sendWhatsApp" ? <MessageSquare className="w-3 h-3 text-green-400" /> :
                           item.type === "controlPC" ? <Monitor className="w-3 h-3 text-red-400" /> :
                           <Sparkles className="w-3 h-3 text-purple-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] text-white/80 leading-tight truncate">{item.message}</p>
                          <span className="text-[9px] text-white/30 font-mono">
                            {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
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

