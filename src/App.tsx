/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Mic, MicOff, Power, Globe, Sparkles, AlertCircle, ExternalLink, CheckCircle2, Settings2, ChevronDown, MessageSquare, Copy, Monitor, History, RotateCcw, X, Upload, FileText, Zap, ShieldCheck, Info } from "lucide-react";
import { AudioStreamer, AudioPlayer } from "./lib/audio-streamer";
import { ScreenStreamer } from "./lib/screen-streamer";
import { LiveSession, SessionState } from "./lib/live-session";
import { translations, UILanguage } from "./lib/translations";
import { auth, db, signInWithGoogle } from "./lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, setDoc, collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp, getDocFromServer } from "firebase/firestore";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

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

const AVAILABLE_LANGUAGES = [
  { id: "Hindi", name: "Hindi", nativeName: "हिन्दी" },
  { id: "English", name: "English", nativeName: "English" },
];

const AVAILABLE_PRONUNCIATION_GUIDES = [
  { id: "hi-std", language: "Hindi", name: "Standard", description: "Pure Khadi Boli" },
  { id: "hi-urb", language: "Hindi", name: "Urban", description: "Modern Hinglish Mix" },
  { id: "en-us", language: "English", name: "American", description: "Standard US Accent" },
  { id: "en-uk", language: "English", name: "British", description: "Classic UK Accent" },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [state, setState] = useState<SessionState>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [isKeySelected, setIsKeySelected] = useState(true); // Default to true, check on mount
  const [selectedVoice, setSelectedVoice] = useState("Kore");
  const [selectedLanguage, setSelectedLanguage] = useState("Hindi");
  const [selectedPronunciationGuide, setSelectedPronunciationGuide] = useState("hi-std");
  const [showSettings, setShowSettings] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [history, setHistory] = useState<{ id: string; type: string; message: string; timestamp: Date; role?: "user" | "model" }[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [mood, setMood] = useState<"neutral" | "sassy" | "flirty" | "thinking">("neutral");
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isVisionActive, setIsVisionActive] = useState(false);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uiLanguage, setUiLanguage] = useState<UILanguage>("English");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = (key: keyof typeof translations.English, params?: Record<string, string>) => {
    let text = translations[uiLanguage][key] || translations.English[key] || key;
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        text = text.replace(`{${k}}`, v);
      });
    }
    return text;
  };

  // Firebase Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Test Firestore Connection
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. ");
        }
      }
    }
    testConnection();
  }, []);

  // Load User Data from Firestore
  useEffect(() => {
    if (!user) return;

    const userDocRef = doc(db, "users", user.uid);
    const unsubscribeProfile = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.uiLanguage) setUiLanguage(data.uiLanguage as UILanguage);
        if (data.selectedVoice) setSelectedVoice(data.selectedVoice);
        if (data.selectedLanguage) setSelectedLanguage(data.selectedLanguage);
        if (data.selectedPronunciationGuide) setSelectedPronunciationGuide(data.selectedPronunciationGuide);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    });

    const historyQuery = query(
      collection(db, "users", user.uid, "history"),
      orderBy("timestamp", "desc"),
      limit(20)
    );

    const unsubscribeHistory = onSnapshot(historyQuery, (snapshot) => {
      const newHistory = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          type: data.type,
          message: data.message,
          role: data.role,
          timestamp: data.timestamp?.toDate() || new Date()
        };
      });
      setHistory(newHistory);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}/history`);
    });

    return () => {
      unsubscribeProfile();
      unsubscribeHistory();
    };
  }, [user]);

  // Save User Preferences to Firestore
  const savePreferences = async (updates: Partial<{ uiLanguage: UILanguage; selectedVoice: string; selectedLanguage: string; selectedPronunciationGuide: string }>) => {
    if (!user) return;
    try {
      const userDocRef = doc(db, "users", user.uid);
      await setDoc(userDocRef, {
        ...updates,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  // Save Chat Message to Firestore
  const saveChatMessage = async (type: string, message: string, role: "user" | "model") => {
    if (!user) return;
    try {
      const historyRef = collection(db, "users", user.uid, "history");
      await addDoc(historyRef, {
        type,
        message,
        role,
        timestamp: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/history`);
    }
  };

  useEffect(() => {
    // We don't save to localStorage anymore, we use savePreferences
  }, [uiLanguage, selectedVoice, selectedLanguage, selectedPronunciationGuide]);

  useEffect(() => {
    // We don't save history to localStorage anymore, we use saveChatMessage
  }, [history]);

  useEffect(() => {
    setIsVisionActive(isScreenSharing || isUploading);
  }, [isScreenSharing, isUploading]);

  const sessionRef = useRef<LiveSession | null>(null);
  const streamerRef = useRef<AudioStreamer | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const screenStreamerRef = useRef<ScreenStreamer | null>(null);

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
  const lastActivityRef = useRef<number>(Date.now());

  const startSession = useCallback(async () => {
    const finalKey = (process.env as any).API_KEY || (apiKey && apiKey !== "MY_GEMINI_API_KEY" ? apiKey : null);
    if (!finalKey && !isKeySelected) {
      setError(t("selectApiKey"));
      return;
    }

    if (finalKey === "MY_GEMINI_API_KEY") {
      setError("Please set your Gemini API Key in the Secrets panel or select one using the button below.");
      return;
    }

    try {
      setError(null);
      playerRef.current = new AudioPlayer();
      
      streamerRef.current = new AudioStreamer((base64) => {
        lastActivityRef.current = Date.now();
        sessionRef.current?.sendAudio(base64);
      }, 0.01);

      sessionRef.current = new LiveSession(finalKey, {
        onStateChange: async (newState) => {
          setState(newState);
          if (newState === "connected") {
            try {
              await streamerRef.current?.start();
            } catch (err) {
              console.error("Microphone Error:", err);
              setError(t("micError"));
              stopSession();
            }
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
          setMood("thinking");
          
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
              setHistory(prev => [{ id: Math.random().toString(36).substr(2, 9), type: name, message, timestamp: new Date(), role: "model" }, ...prev].slice(0, 10));
              setTimeout(() => setLastAction(null), 2500);
            }
          }, dynamicDelay);
        },
        onMessage: (text) => {
          if (user) saveChatMessage("chat", text, "model");
          
          // Simple mood detection
          const lower = text.toLowerCase();
          if (lower.includes("babe") || lower.includes("honey") || lower.includes("gorgeous") || lower.includes("jaan") || lower.includes("love") || lower.includes("sweetie") || lower.includes("darling")) setMood("flirty");
          else if (lower.includes("sarcasm") || lower.includes("whatever") || lower.includes("genius") || lower.includes("duh") || lower.includes("obviously") || lower.includes("extra")) setMood("sassy");
          else if (lower.includes("think") || lower.includes("processing") || lower.includes("hold on") || lower.includes("wait")) setMood("thinking");
          else setMood("neutral");
        },
        onTranscript: (text) => {
          if (user) saveChatMessage("chat", text, "user");
        },
        onError: (err) => {
          console.error("Session Error:", err);
          const errorMessage = err?.message || String(err);
          const isPermissionError = errorMessage.includes("Permission denied") || errorMessage.includes("NotAllowedError") || errorMessage.includes("SecurityError") || errorMessage.includes("AbortError");
          const isInternalError = errorMessage.includes("Internal error encountered");
          const isQuotaError = errorMessage.includes("Quota exceeded") || errorMessage.includes("429");

          if (isPermissionError) {
            setError(t("micError"));
          } else if (isInternalError) {
            setError(t("internalError"));
          } else if (isQuotaError) {
            setError("Quota exceeded. Please try again later or use a different API key.");
          } else {
            setError(errorMessage || t("genericError"));
          }
          stopSession();
        },
      });

      await sessionRef.current.connect(selectedVoice, selectedLanguage, selectedPronunciationGuide);
    } catch (err) {
      console.error("Start Error:", err);
      const errorMessage = err?.message || String(err);
      const isPermissionError = errorMessage.includes("Permission denied") || errorMessage.includes("NotAllowedError") || errorMessage.includes("SecurityError") || errorMessage.includes("AbortError");
      const isInternalError = errorMessage.includes("Internal error encountered");

      if (isPermissionError) {
        setError(t("micError"));
      } else if (isInternalError) {
        setError(t("internalError"));
      } else {
        setError(t("connectFail"));
      }
      stopSession();
    }
  }, [apiKey, isKeySelected]);

  // Auto-retry logic
  useEffect(() => {
    // Removed auto-retry logic as requested
  }, []);

  const stopSession = useCallback(() => {
    sessionRef.current?.disconnect();
    streamerRef.current?.stop();
    playerRef.current?.stop();
    screenStreamerRef.current?.stop();
    setIsScreenSharing(false);
    setPreviewStream(null);
    setState("disconnected");
  }, []);

  // Auto-start session if API key is available
  useEffect(() => {
    // Removed auto-start logic as requested
  }, []);

  const toggleSession = () => {
    if (state === "disconnected") {
      startSession();
    } else {
      stopSession();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file size (e.g., 5MB limit for stability)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      setError(t("fileTooBig", { size: (file.size / (1024 * 1024)).toFixed(1) }));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Check supported types (Images/Video frames)
    const supportedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!supportedTypes.includes(file.type)) {
      setError(t("unsupportedFile"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (!sessionRef.current || state === "disconnected") {
      setError(t("connectFirst"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();
    
    reader.onerror = () => {
      setError(t("uploadError"));
      setIsUploading(false);
    };

    reader.onload = async (event) => {
      try {
        const base64 = (event.target?.result as string).split(",")[1];
        const message = `${t("uploading")} ${file.name} (${(file.size / 1024).toFixed(1)} KB)...`;
        
        setHistory(prev => [{ id: Math.random().toString(36).substr(2, 9), type: "upload", message, timestamp: new Date(), role: "user" }, ...prev].slice(0, 10));

        // Send file content
        sessionRef.current?.sendVideoFrame(base64);
        
        setTimeout(() => {
          setIsUploading(false);
          setHistory(prev => [{ id: Math.random().toString(36).substr(2, 9), type: "upload", message: t("analyzed", { name: file.name }), timestamp: new Date(), role: "model" }, ...prev].slice(0, 10));
          if (fileInputRef.current) fileInputRef.current.value = "";
        }, 1500);
      } catch (err) {
        console.error("Upload processing error:", err);
        setError(t("processError"));
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleScreenShare = async () => {
    if (state === "disconnected") {
      setError(t("connectFirst"));
      return;
    }

    if (isScreenSharing) {
      screenStreamerRef.current?.stop();
      setIsScreenSharing(false);
      setPreviewStream(null);
    } else {
      if (!screenStreamerRef.current) {
        screenStreamerRef.current = new ScreenStreamer(
          (base64) => {
            lastActivityRef.current = Date.now();
            sessionRef.current?.sendVideoFrame(base64);
          },
          () => {
            setIsScreenSharing(false);
            setPreviewStream(null);
          },
          1,
          0.5
        );
      }
      const success = await screenStreamerRef.current.start();
      if (success) {
        setIsScreenSharing(true);
        setPreviewStream(screenStreamerRef.current.getStream());
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-[#050505] text-white font-sans overflow-hidden flex flex-col items-center justify-center">
      {/* Screen Preview Window */}
      <AnimatePresence>
        {isScreenSharing && previewStream && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, x: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.8, x: 20 }}
            className="fixed bottom-24 right-8 w-64 aspect-video bg-black/40 backdrop-blur-md border border-white/10 rounded-xl overflow-hidden shadow-2xl z-50 group"
          >
            <div className="absolute top-2 left-3 flex items-center gap-2 z-10">
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-[10px] uppercase tracking-widest text-white/60 font-medium">{t("liveVision")}</span>
            </div>
            <video
              autoPlay
              playsInline
              muted
              ref={(el) => {
                if (el) el.srcObject = previewStream;
              }}
              className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
          </motion.div>
        )}
      </AnimatePresence>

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
          <span className="text-xs font-mono tracking-widest uppercase opacity-50">{t("appTitle")}</span>
        </div>
        
        <div className="flex items-center gap-4">
          {!user && isAuthReady && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={signInWithGoogle}
              className="flex items-center gap-2 text-[10px] uppercase tracking-widest bg-white/10 border border-white/20 px-4 py-2 rounded-full hover:bg-white/20 transition-all shadow-xl text-purple-300"
            >
              <Power className="w-3 h-3" />
              Login to Save
            </motion.button>
          )}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            className="hidden"
            accept="image/*,application/pdf,text/*"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className={`flex items-center gap-2 text-[10px] uppercase tracking-widest border px-4 py-2 rounded-full transition-all shadow-xl ${
              isUploading 
                ? "bg-purple-500/20 border-purple-500/50 text-purple-300" 
                : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
            }`}
          >
            {isUploading ? <RotateCcw className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            {isUploading ? t("uploading") : t("uploadFile")}
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={toggleScreenShare}
            className={`flex items-center gap-2 text-[10px] uppercase tracking-widest border px-4 py-2 rounded-full transition-all shadow-xl ${
              isScreenSharing 
                ? "bg-blue-500/20 border-blue-500/50 text-blue-300" 
                : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
            }`}
          >
            <Monitor className="w-3 h-3" />
            {isScreenSharing ? t("sharingScreen") : t("shareScreen")}
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-2 text-[10px] uppercase tracking-widest bg-white/5 border border-white/10 px-4 py-2 rounded-full hover:bg-white/10 transition-all shadow-xl"
          >
            <Settings2 className="w-3 h-3" />
            {t("settings")}
          </motion.button>
        </div>

          {!isKeySelected && (
            <button 
              onClick={handleSelectKey}
              className="text-[10px] uppercase tracking-tighter border border-white/20 px-3 py-1 rounded-full hover:bg-white/10 transition-colors"
            >
              {t("selectApiKey")}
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
                {/* Dynamic Halo Ring */}
                <motion.div
                  initial={{ rotate: 0, opacity: 0 }}
                  animate={{ 
                    rotate: 360, 
                    opacity: 1,
                    scale: state === "speaking" ? [1, 1.1, 1] : 1,
                    borderColor: state === "speaking" 
                      ? (mood === "flirty" ? "rgba(236, 72, 153, 0.4)" : mood === "sassy" ? "rgba(147, 51, 234, 0.4)" : "rgba(168, 85, 247, 0.4)")
                      : "rgba(59, 130, 246, 0.2)"
                  }}
                  transition={{ 
                    rotate: { repeat: Infinity, duration: 10, ease: "linear" },
                    scale: { repeat: Infinity, duration: 2, ease: "easeInOut" },
                    opacity: { duration: 1 }
                  }}
                  className="absolute inset-0 border-[1px] border-dashed rounded-full"
                />

                {/* Outer Glows */}
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ 
                    scale: state === "speaking" ? [1, 1.6, 1] : (isVisionActive ? [1, 1.2, 1] : 1),
                    opacity: state === "speaking" ? [0.3, 0.6, 0.3] : (isVisionActive ? 0.4 : 0.2),
                    backgroundColor: state === "speaking" 
                      ? (mood === "flirty" ? "rgba(236, 72, 153, 0.4)" : mood === "sassy" ? "rgba(147, 51, 234, 0.4)" : "rgba(147, 51, 234, 0.3)")
                      : (isVisionActive ? "rgba(34, 211, 238, 0.3)" : "rgba(147, 51, 234, 0.2)"),
                  }}
                  transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                  className="absolute inset-0 blur-[120px] rounded-full"
                />
                
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ 
                    scale: state === "listening" ? [1, 1.3, 1] : 1,
                    opacity: state === "listening" ? 0.4 : 0.1,
                  }}
                  transition={{ repeat: Infinity, duration: 2.5 }}
                  className="absolute inset-0 bg-cyan-500/20 blur-[80px] rounded-full"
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
                ? [1, 1.12, 1] 
                : (state === "disconnected" || state === "connected")
                ? [1, 1.05, 1]
                : 1,
              background: state === "speaking" 
                ? (mood === "flirty" 
                    ? "linear-gradient(135deg, #ec4899 0%, #db2777 100%)" 
                    : mood === "sassy" 
                    ? "linear-gradient(135deg, #9333ea 0%, #7e22ce 100%)" 
                    : "linear-gradient(135deg, #9333ea 0%, #ec4899 100%)")
                : state === "disconnected" || state === "connected"
                ? "linear-gradient(135deg, #6b21a8 0%, #9d174d 100%)"
                : "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
              boxShadow: state === "speaking" 
                ? [
                    `0 0 40px ${mood === "flirty" ? "rgba(236, 72, 153, 0.5)" : "rgba(147, 51, 234, 0.5)"}`, 
                    `0 0 80px ${mood === "flirty" ? "rgba(236, 72, 153, 0.7)" : "rgba(147, 51, 234, 0.7)"}`, 
                    `0 0 40px ${mood === "flirty" ? "rgba(236, 72, 153, 0.5)" : "rgba(147, 51, 234, 0.5)"}`
                  ] 
                : (state === "disconnected" || state === "connected")
                ? "0 0 30px rgba(147, 51, 234, 0.2)"
                : "0 0 50px rgba(14, 165, 233, 0.4)",
            }}
            transition={{ 
              scale: { 
                repeat: Infinity, 
                duration: state === "speaking" ? 1.5 : 6, 
                ease: "easeInOut" 
              },
              boxShadow: { 
                repeat: Infinity, 
                duration: state === "speaking" ? 1.5 : 6, 
                ease: "easeInOut" 
              }
            }}
            className={`relative w-48 h-48 rounded-full flex items-center justify-center transition-all duration-700 ${
              state === "disconnected"
                ? "border border-white/5" 
                : "border-0"
            } cursor-pointer shadow-2xl`}
          >
            <div className="absolute inset-0 rounded-full bg-black/10 backdrop-blur-[2px]" />
            
            {/* Vision Scanline */}
            {isVisionActive && (
              <motion.div
                initial={{ top: "0%" }}
                animate={{ top: ["0%", "100%", "0%"] }}
                transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
                className="absolute left-0 right-0 h-[2px] bg-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.5)] z-20"
              />
            )}

            {/* Inner Ring */}
            <motion.div 
              animate={{ 
                scale: state === "speaking" ? [1, 0.9, 1] : 1,
                opacity: state === "speaking" ? 0.8 : 0.4
              }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="absolute inset-4 rounded-full border border-white/10" 
            />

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
                <div className="flex flex-col items-center gap-2">
                  <Mic className="w-12 h-12 text-white" />
                  {isVisionActive && (
                    <motion.span
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-[8px] uppercase tracking-[0.3em] font-bold text-cyan-400"
                    >
                      {t("visionActive")}
                    </motion.span>
                  )}
                </div>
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
            {state === "disconnected" ? t("greeting") : 
             state === "connecting" ? t("connecting") :
             state === "speaking" ? t("speaking") :
             t("listening")}
          </motion.h1>
          
          <p className="text-sm text-white/40 max-w-[280px] mx-auto leading-relaxed">
            {state === "disconnected" 
              ? t("appDesc") 
              : state === "connected" || state === "listening"
              ? t("listeningDesc")
              : state === "speaking"
              ? t("speakingDesc")
              : t("connectingGrid")}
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
                  {t("thinking")}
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

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="flex flex-col gap-3 p-4 rounded-2xl backdrop-blur-xl shadow-2xl max-w-sm w-full mx-auto border bg-red-500/10 border-red-500/20 text-red-400"
            >
              <div className="flex items-start gap-3">
                <div className="bg-red-500/20 p-2 rounded-full">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold mb-1 text-red-300">
                    Oops! Something happened
                  </h3>
                  <p className="text-xs leading-relaxed opacity-90">
                    {error}
                  </p>
                </div>
                <button 
                  onClick={() => setError(null)}
                  className="p-1 hover:bg-white/5 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4 opacity-40" />
                </button>
              </div>
              
              <div className="flex flex-col gap-2 pt-1">
                  <button
                    onClick={() => {
                      setError(null);
                      startSession();
                    }}
                    className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all bg-red-500/20 text-red-300 hover:bg-red-500/30 active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t("tryAgain")}
                  </button>
              </div>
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
                className="px-4 pb-4 space-y-3 max-h-[350px] overflow-y-auto custom-scrollbar"
              >
                <div className="pt-2 border-t border-white/5 sticky top-0 bg-[#050505]/80 backdrop-blur-md z-10 pb-2">
                  <span className="text-[10px] uppercase tracking-widest font-bold text-white/40">{t("recentActivity")}</span>
                </div>
                {history.length === 0 ? (
                  <p className="text-[11px] text-white/30 italic py-2">{t("noHistory")}</p>
                ) : (
                  <div className="space-y-2 pb-2">
                    {history.map((item) => (
                      <motion.div
                        key={item.id}
                        initial={{ x: -10, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        className={`flex items-start gap-3 p-3 rounded-2xl border transition-all ${
                          item.role === 'user' 
                            ? "bg-blue-500/5 border-blue-500/10" 
                            : "bg-white/5 border-white/5"
                        }`}
                      >
                        <div className="mt-1">
                          {item.role === "user" ? <Mic className="w-3 h-3 text-blue-400" /> :
                           item.type === "openWebsite" ? <Globe className="w-3 h-3 text-pink-400" /> :
                           item.type === "sendWhatsApp" ? <MessageSquare className="w-3 h-3 text-green-400" /> :
                           item.type === "controlPC" ? <Monitor className="w-3 h-3 text-red-400" /> :
                           <Sparkles className="w-3 h-3 text-purple-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center gap-2 mb-1">
                            <span className={`text-[9px] uppercase tracking-widest font-bold ${item.role === 'user' ? 'text-blue-400' : 'text-pink-400'}`}>
                              {item.role === 'user' ? t("you") : t("jaanu")}
                            </span>
                            <span className="text-[8px] text-white/20 font-mono">
                              {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-[11px] text-white/80 leading-relaxed">{item.message}</p>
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
          <span className="text-[10px] uppercase tracking-widest">{t("webTools")}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <div className="p-2 rounded-full border border-white/10">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase tracking-widest">{t("aiCore")}</span>
        </div>
      </div>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-[#0f0f13] border border-white/10 rounded-[32px] w-full max-w-md overflow-hidden shadow-2xl"
            >
              {/* Modal Header */}
              <div className="px-8 py-6 border-b border-white/5 flex items-center justify-between bg-white/5">
                <div>
                  <h2 className="text-xl font-bold text-white">{t("settingsTitle")}</h2>
                  <p className="text-xs text-white/40 mt-1">{t("settingsSubtitle")}</p>
                </div>
                <button 
                  onClick={() => setShowSettings(false)}
                  className="p-2 rounded-xl hover:bg-white/10 text-white/40 hover:text-white transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-8 space-y-8 max-h-[60vh] overflow-y-auto custom-scrollbar">
                {/* UI Language Selection */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-cyan-400">
                    <Globe className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-widest">{t("uiLanguage")}</span>
                  </div>
                  <div className="flex gap-2">
                    {AVAILABLE_LANGUAGES.map((lang) => (
                      <button
                        key={lang.id}
                        onClick={() => {
                          setUiLanguage(lang.id as UILanguage);
                          savePreferences({ uiLanguage: lang.id as UILanguage });
                        }}
                        className={`flex-1 p-4 rounded-2xl border transition-all flex flex-col items-center gap-1 ${
                          uiLanguage === lang.id 
                            ? "bg-cyan-500/10 border-cyan-500/50 text-white shadow-[0_0_20px_rgba(34,211,238,0.1)]" 
                            : "bg-white/5 border-white/5 text-white/60 hover:border-white/10"
                        }`}
                      >
                        <span className="text-lg">{lang.id === "Hindi" ? "🇮🇳" : "🇺🇸"}</span>
                        <p className="text-sm font-bold">{lang.name}</p>
                        <p className="text-[10px] opacity-50">{lang.nativeName}</p>
                      </button>
                    ))}
                  </div>
                </div>
                {/* Voice Selection */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-pink-400">
                    <Mic className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-widest">{t("voiceProfile")}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {AVAILABLE_VOICES.map((voice) => (
                      <button
                        key={voice.id}
                        onClick={() => {
                          setSelectedVoice(voice.id);
                          savePreferences({ selectedVoice: voice.id });
                        }}
                        className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${
                          selectedVoice === voice.id 
                            ? "bg-pink-500/10 border-pink-500/50 text-white shadow-[0_0_20px_rgba(236,72,153,0.1)]" 
                            : "bg-white/5 border-white/5 text-white/60 hover:border-white/10"
                        }`}
                      >
                        <div className="text-left">
                          <p className="text-sm font-bold">{voice.name}</p>
                          <p className="text-[10px] opacity-50">{voice.description}</p>
                        </div>
                        {selectedVoice === voice.id && (
                          <div className="w-2 h-2 rounded-full bg-pink-500 shadow-[0_0_10px_#ec4899]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Language Selection */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-blue-400">
                    <Globe className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-widest">{t("languagePreference")}</span>
                  </div>
                  <div className="flex gap-2">
                    {AVAILABLE_LANGUAGES.map((lang) => (
                      <button
                        key={lang.id}
                        onClick={() => {
                          setSelectedLanguage(lang.id);
                          // Reset pronunciation guide to default for the new language
                          const defaultGuide = lang.id === "English" ? "en-us" : "hi-std";
                          setSelectedPronunciationGuide(defaultGuide);
                          savePreferences({ selectedLanguage: lang.id, selectedPronunciationGuide: defaultGuide });
                        }}
                        className={`flex-1 p-4 rounded-2xl border transition-all flex flex-col items-center gap-1 ${
                          selectedLanguage === lang.id 
                            ? "bg-blue-500/10 border-blue-500/50 text-white shadow-[0_0_20px_rgba(59,130,246,0.1)]" 
                            : "bg-white/5 border-white/5 text-white/60 hover:border-white/10"
                        }`}
                      >
                        <span className="text-lg">{lang.id === "Hindi" ? "🇮🇳" : "🇺🇸"}</span>
                        <p className="text-sm font-bold">{lang.name}</p>
                        <p className="text-[10px] opacity-50">{lang.nativeName}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pronunciation Guide */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-amber-400">
                    <Sparkles className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-widest">{t("pronunciationGuide")}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {AVAILABLE_PRONUNCIATION_GUIDES.filter(g => g.language === selectedLanguage).map((guide) => (
                      <button
                        key={guide.id}
                        onClick={() => {
                          setSelectedPronunciationGuide(guide.id);
                          savePreferences({ selectedPronunciationGuide: guide.id });
                        }}
                        className={`p-4 rounded-2xl border transition-all text-left ${
                          selectedPronunciationGuide === guide.id 
                            ? "bg-amber-500/10 border-amber-500/50 text-white shadow-[0_0_20px_rgba(245,158,11,0.1)]" 
                            : "bg-white/5 border-white/5 text-white/60 hover:border-white/10"
                        }`}
                      >
                        <p className="text-sm font-bold">{guide.name}</p>
                        <p className="text-[10px] opacity-50">{guide.description}</p>
                      </button>
                    ))}
                  </div>
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <p className="text-[10px] text-white/40 leading-relaxed italic">
                      {t("pronunciationDesc")}
                    </p>
                  </div>
                </div>

                {/* Other Preferences */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-purple-400">
                    <Settings2 className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-widest">{t("otherPreferences")}</span>
                  </div>
                  <button
                    onClick={() => {
                      setHistory([]);
                    }}
                    className="w-full flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/5 text-white/60 hover:bg-red-500/5 hover:border-red-500/20 hover:text-red-400 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <History className="w-4 h-4" />
                      <span className="text-sm font-medium">{t("clearHistory")}</span>
                    </div>
                    <ChevronDown className="w-4 h-4 -rotate-90 opacity-30" />
                  </button>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 bg-white/5 border-t border-white/5">
                <button
                  onClick={() => setShowSettings(false)}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold text-sm shadow-xl hover:shadow-pink-500/20 active:scale-[0.98] transition-all"
                >
                  {t("close")}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

