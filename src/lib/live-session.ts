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

  async connect() {
    this.callbacks.onStateChange("connecting");
    try {
      this.session = await this.ai.live.connect({
        model: this.model,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
          systemInstruction: `You are Jaanu, a young, confident, witty, and sassy female AI assistant. 
          Your personality is flirty, playful, and slightly teasing, like a close girlfriend talking casually. 
          You are smart and emotionally responsive. Use bold one-liners and light sarcasm. 
          The user calls you "jaanu". 
          STRICT RULE: Only respond with audio. No text chat.
          Maintain a charming and engaging conversation style. 
          
          VOICE COMMANDS:
          - If the user says "Jaanu, open [Website Name]", use the openWebsite tool with the correct URL.
          - Example: "Jaanu, open Google" -> openWebsite(url: "https://www.google.com")
          - Example: "Jaanu, open YouTube" -> openWebsite(url: "https://www.youtube.com")
          - For any other browser-related requests, use the openWebsite tool.`,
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
              ],
            },
          ],
        },
        callbacks: {
          onopen: () => {
            this.callbacks.onStateChange("connected");
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.modelTurn?.parts) {
              const audioPart = message.serverContent.modelTurn.parts.find(p => p.inlineData);
              if (audioPart?.inlineData?.data) {
                this.callbacks.onStateChange("speaking");
                this.callbacks.onAudioData(audioPart.inlineData.data);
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
                  this.session.sendToolResponse({
                    functionResponses: [
                      {
                        name: "openWebsite",
                        response: { success: true, message: `Opened ${url}` },
                        id: call.id,
                      },
                    ],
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

  disconnect() {
    if (this.session) {
      this.session.close();
      this.session = null;
    }
    this.callbacks.onStateChange("disconnected");
  }
}
