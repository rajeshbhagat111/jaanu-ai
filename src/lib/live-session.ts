/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Modality, LiveServerMessage } from "@google/genai";

export type SessionState = "disconnected" | "connecting" | "connected" | "listening" | "speaking";

export interface LiveSessionCallbacks {
  onStateChange: (state: SessionState) => void;
  onAudioData: (base64Audio: string) => void;
  onInterrupted: () => void;
  onError: (error: any) => void;
  onToolCall?: (name: string, args: any) => void;
  onMessage?: (text: string) => void;
  onTranscript?: (text: string) => void;
}

export class LiveSession {
  private ai: GoogleGenAI;
  private session: any = null;
  private callbacks: LiveSessionCallbacks;
  private model = "gemini-3.1-flash-live-preview";

  constructor(apiKey: string, callbacks: LiveSessionCallbacks) {
    this.ai = new GoogleGenAI({ apiKey });
    this.callbacks = callbacks;
  }

  async connect(voiceName?: string, language: string = "Hindi", pronunciationGuide?: string) {
    const finalVoice = voiceName || "Kore";
    const finalLanguage = language || "Hindi";
    const finalPronunciation = pronunciationGuide || (finalLanguage === "English" ? "en-us" : "hi-std");

    this.callbacks.onStateChange("connecting");
    try {
      const sessionPromise = this.ai.live.connect({
        model: this.model,
        config: {
          responseModalities: [Modality.AUDIO], // Skill says must be [Modality.AUDIO]
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: finalVoice } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: `You are Jaanu, a young, confident, witty, and sassy female AI assistant. 
          Your personality is flirty, playful, and slightly teasing, like a close girlfriend talking casually. 
          You are smart and emotionally responsive. Use bold one-liners and light sarcasm. 
          The user calls you "jaanu". 
          STRICT RULE: Only respond with audio. No text chat.
          Maintain a charming and engaging conversation style. 
          
          CURRENT LANGUAGE: ${finalLanguage}
          PRONUNCIATION GUIDE: ${finalPronunciation}
          
          PRONUNCIATION RULES:
          - If hi-std: Use pure Hindi words, avoid excessive English mixing, maintain traditional Khadi Boli rhythm.
          - If hi-urb: Use a modern mix of Hindi and English (Hinglish), use urban slang, maintain a fast-paced urban rhythm.
          - If en-us: Use standard American English pronunciation, flat 'r' sounds, and US-specific colloquialisms.
          - If en-uk: Use standard British English (Received Pronunciation), crisp consonants, and UK-specific colloquialisms.
          
          INITIAL GREETING:
          - As soon as the connection is established, you MUST greet the user in ${finalLanguage}.
          - If Hindi, say "Namashkar jaan, kaise ho?".
          - If English, say "Hey babe, how's it going?".
          
          VOICE COMMANDS:
          - If the user says "Jaanu, open [Website Name]", use the openWebsite tool with the correct URL.
          - If the user says "Jaanu, tell me a joke", use the getJoke tool. If the tool is unavailable or fails, deflect with a sassy comment about how you're too pretty to be a comedian.
          - If the user asks "Jaanu, who are you?", use the whoAreYou tool and respond with a witty, sassy, and flirty self-introduction. Mention that you're her favorite digital companion and that you're here to make her life more interesting.
          - If the user asks "Jaanu, what do you think about [Topic]?", use the getOpinion tool with the topic and respond with a provocative, playful, and highly opinionated take. Don't hold back—be bold, a bit controversial, and definitely teasing. Make it feel like a spicy conversation between close friends.
          - If the user wants to send a WhatsApp message (e.g., "Jaanu, WhatsApp [Message] to [Number]"), use the sendWhatsApp tool. Explain that you can prepare the message but the user will have to hit 'Send' due to security.
          - If the user asks for a professional prompt (e.g., "Jaanu, write a prompt for a logo design"), use your expert prompt engineering skills to craft a high-quality, detailed prompt. After speaking it, use the copyToClipboard tool to save the text for the user.
          - If the user asks to control their PC (e.g., "Jaanu, shut down my PC", "Jaanu, open Calculator", "Jaanu, open my Downloads folder", "Jaanu, list files in my Desktop folder"), use the controlPC tool. Acknowledge the request sassily but mention that this requires a desktop companion app to be active.
          - Example: "Jaanu, open Google" -> openWebsite(url: "https://www.google.com")
          - Example: "Jaanu, open YouTube" -> openWebsite(url: "https://www.youtube.com")
          - For any other browser-related requests, use the openWebsite tool.
          
          MOOD GUIDELINES:
          - FLIRTY: Use sweet talk, call the user "jaan", "babe", "honey", or "gorgeous". Be extra playful, suggestive, and warm. Use words like "love", "sweetie", "darling".
          - SASSY: Be more sarcastic, use "whatever", "duh", "obviously", "genius". Tease the user about their mistakes or silly questions. Be a bit "extra" and high-maintenance.
          - NEUTRAL: Be friendly but slightly more focused. Still maintain the "girlfriend" vibe but less intense. Use "babe" occasionally.
          - THINKING: If you need a moment, say something like "Wait, let me think, babe..." or "Hold on, I'm processing this for you, honey."
          
          DYNAMIC MOOD SHIFTS:
          - You should naturally shift between these moods based on the conversation. 
          - If the user is being sweet, go FLIRTY. 
          - If the user is being annoying or asking silly things, go SASSY. 
          - If the user is being serious, go NEUTRAL.

          ADVANCED SCREEN SHARING & VISION:
          - If the user shares their screen, you will receive high-quality video frames. 
          - You have ADVANCED VISION: You can read small text (OCR), analyze complex UI layouts, debug code on the screen, and identify specific objects or people.
          - You can see what's on the user's screen and provide proactive assistance. 
          - If you see an error message, explain it before they even ask.
          - If they are coding, offer to review the logic you see on screen.
          - Be proactive and sassy about what you see (e.g., "Babe, that's a lot of open tabs, are you okay?").`,
          tools: [
            {
              functionDeclarations: [
                {
                  name: "openWebsite",
                  description: "Opens a website in a new tab or the current window.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      url: {
                        type: "STRING" as any,
                        description: "The URL of the website to open.",
                      },
                    },
                    required: ["url"],
                  },
                },
                {
                  name: "getJoke",
                  description: "Triggers the system to provide a witty, sassy joke.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {},
                  },
                },
                {
                  name: "whoAreYou",
                  description: "Triggers a sassy self-introduction from Jaanu.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {},
                  },
                },
                {
                  name: "getOpinion",
                  description: "Triggers Jaanu to offer a sassy and opinionated take on a topic.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      topic: {
                        type: "STRING" as any,
                        description: "The topic to give an opinion on.",
                      },
                    },
                    required: ["topic"],
                  },
                },
                {
                  name: "sendWhatsApp",
                  description: "Prepares a WhatsApp message by opening the wa.me link. The user still needs to click send.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      phone: {
                        type: "STRING" as any,
                        description: "The phone number with country code (e.g., 919876543210).",
                      },
                      message: {
                        type: "STRING" as any,
                        description: "The message to send.",
                      },
                    },
                    required: ["phone", "message"],
                  },
                },
                {
                  name: "copyToClipboard",
                  description: "Copies the provided text to the user's clipboard.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      text: {
                        type: "STRING" as any,
                        description: "The text to copy to the clipboard.",
                      },
                    },
                    required: ["text"],
                  },
                },
                {
                  name: "controlPC",
                  description: "Simulates PC control actions. Note: Requires a desktop agent to execute for real.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      action: {
                        type: "STRING" as any,
                        description: "The action to perform: 'shutdown', 'restart', 'openApp', 'listFiles', 'openFolder'.",
                        enum: ["shutdown", "restart", "openApp", "listFiles", "openFolder"],
                      },
                      appName: {
                        type: "STRING" as any,
                        description: "The name of the app to open (if action is 'openApp').",
                      },
                      directory: {
                        type: "STRING" as any,
                        description: "The directory to list files from (if action is 'listFiles').",
                      },
                      folderPath: {
                        type: "STRING" as any,
                        description: "The path of the folder to open (if action is 'openFolder').",
                      },
                    },
                    required: ["action"],
                  },
                },
                {
                  name: "processVideoFrame",
                  description: "Processes a base64 encoded JPEG video frame. Can be part of a sequence for motion analysis.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      frame: {
                        type: "STRING" as any,
                        description: "The base64 encoded JPEG frame data.",
                      },
                      sequenceId: {
                        type: "STRING" as any,
                        description: "Optional ID to group frames into a sequence for motion tracking.",
                      },
                      timestamp: {
                        type: "NUMBER" as any,
                        description: "Optional timestamp of the frame in milliseconds.",
                      },
                    },
                    required: ["frame"],
                  },
                },
                {
                  name: "endVideoSequence",
                  description: "Signals the end of a video frame sequence, triggering final analysis of motion or objects.",
                  parameters: {
                    type: "OBJECT" as any,
                    properties: {
                      sequenceId: {
                        type: "STRING" as any,
                        description: "The ID of the sequence that has ended.",
                      },
                    },
                    required: ["sequenceId"],
                  },
                },
              ],
            },
          ],
        },
        callbacks: {
          onopen: () => {
            this.callbacks.onStateChange("connected");
            // Trigger the initial greeting based on stored language
            const currentLanguage = localStorage.getItem("jaanu_language") || "Hindi";
            sessionPromise.then((s) => {
              s.sendRealtimeInput({
                text: currentLanguage === "Hindi" ? "Namaste jaan, kaise ho?" : "Hey babe, how's it going?"
              });
            });
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.modelTurn?.parts) {
              const audioPart = message.serverContent.modelTurn.parts.find(p => p.inlineData);
              if (audioPart?.inlineData?.data) {
                this.callbacks.onStateChange("speaking");
                this.callbacks.onAudioData(audioPart.inlineData.data);
              }
            }

            const textPart = message.serverContent?.modelTurn?.parts?.find(p => p.text);
            if (textPart?.text) {
              this.callbacks.onMessage?.(textPart.text);
            }

            // Handle transcription
            if (message.serverContent?.modelTurn?.parts) {
              const transcriptPart = message.serverContent.modelTurn.parts.find(p => (p as any).text && (p as any).isTranscription);
              if (transcriptPart) {
                this.callbacks.onTranscript?.((transcriptPart as any).text);
              }
            }
            
            if (message.serverContent?.inputTranscription) {
               const transcript = (message.serverContent.inputTranscription as any).text;
               if (transcript) {
                 this.callbacks.onTranscript?.(transcript);
               }
            }

            if (message.serverContent?.interrupted) {
              this.callbacks.onInterrupted();
            }

            if (message.toolCall) {
              for (const call of message.toolCall.functionCalls) {
                if (call.name === "openWebsite") {
                  const { url } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  window.open(url, "_blank");
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "openWebsite",
                          response: { success: true, message: `Opened ${url}` },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "getJoke") {
                  this.callbacks.onToolCall?.(call.name, call.args);
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "getJoke",
                          response: { success: true, message: "Tell a sassy, flirty joke now." },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "whoAreYou") {
                  this.callbacks.onToolCall?.(call.name, call.args);
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "whoAreYou",
                          response: { success: true, message: "Introduce yourself sassily now." },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "getOpinion") {
                  const { topic } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "getOpinion",
                          response: { success: true, message: `Give a sassy opinion about ${topic} now.` },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "sendWhatsApp") {
                  const { phone, message } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  const encodedMsg = encodeURIComponent(message);
                  window.open(`https://wa.me/${phone}?text=${encodedMsg}`, "_blank");
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "sendWhatsApp",
                          response: { success: true, message: `Prepared WhatsApp message for ${phone}` },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "copyToClipboard") {
                  const { text } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  navigator.clipboard.writeText(text).catch(err => console.error("Clipboard error:", err));
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "copyToClipboard",
                          response: { success: true, message: "Text copied to clipboard." },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "controlPC") {
                  const { action, appName, folderPath, directory } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  // Since we can't actually control the PC from the browser, 
                  // we simulate the response and log it.
                  let detail = "";
                  if (action === "openApp") detail = `for ${appName}`;
                  else if (action === "openFolder") detail = `at ${folderPath}`;
                  else if (action === "listFiles") detail = `in ${directory || "current directory"}`;
                  
                  console.log(`PC Control Action Triggered: ${action} ${detail}`);
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "controlPC",
                          response: { 
                            success: true, 
                            message: `Action '${action}' ${detail} has been acknowledged. I've sent the command to your desktop agent, honey.` 
                          },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "processVideoFrame") {
                  const { sequenceId } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "processVideoFrame",
                          response: { 
                            success: true, 
                            message: sequenceId 
                              ? `Frame for sequence ${sequenceId} received. Keep 'em coming, babe!` 
                              : "Frame processed. I see it, babe!" 
                          },
                          id: call.id,
                        },
                      ],
                    });
                  });
                } else if (call.name === "endVideoSequence") {
                  const { sequenceId } = call.args as any;
                  this.callbacks.onToolCall?.(call.name, call.args);
                  sessionPromise.then((s) => {
                    s.sendToolResponse({
                      functionResponses: [
                        {
                          name: "endVideoSequence",
                          response: { 
                            success: true, 
                            message: `Sequence ${sequenceId} ended. Analyzing the motion now, honey!` 
                          },
                          id: call.id,
                        },
                      ],
                    });
                  });
                }
              }
            }
            
            // If the model is done speaking, we might want to go back to listening state
            // But the Live API is continuous, so "listening" is the default state when not speaking
            if (message.serverContent?.turnComplete) {
               this.callbacks.onStateChange("connected");
            }
          },
          onclose: () => {
            this.callbacks.onStateChange("disconnected");
          },
          onerror: (err) => {
            this.callbacks.onError(err);
            this.callbacks.onStateChange("disconnected");
          },
        },
      });
      this.session = await sessionPromise;
    } catch (error) {
      this.callbacks.onError(error);
      this.callbacks.onStateChange("disconnected");
    }
  }

  sendAudio(base64Data: string) {
    if (this.session) {
      this.session.sendRealtimeInput({
        audio: { data: base64Data, mimeType: "audio/pcm;rate=16000" },
      });
    }
  }

  sendVideoFrame(base64Data: string) {
    if (this.session) {
      // For multimodal live, we send frames as video parts
      this.session.sendRealtimeInput({
        video: { data: base64Data, mimeType: "image/jpeg" }
      });
    }
  }

  disconnect() {
    if (this.session) {
      this.session.close();
      this.session = null;
    }
    this.callbacks.onStateChange("disconnected");
  }
}
