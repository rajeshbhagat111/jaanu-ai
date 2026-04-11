/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export class ScreenStreamer {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private onFrame: (base64Data: string) => void;
  private onStop?: () => void;
  private intervalId: number | null = null;
  private frameRate: number = 1;
  private scale: number = 0.5;

  constructor(onFrame: (base64Data: string) => void, onStop?: () => void, frameRate: number = 1, scale: number = 0.5) {
    this.onFrame = onFrame;
    this.onStop = onStop;
    this.frameRate = frameRate;
    this.scale = scale;
  }

  async start() {
    try {
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "monitor",
        },
        audio: false,
      });

      this.video = document.createElement("video");
      this.video.srcObject = this.stream;
      await this.video.play();

      this.canvas = document.createElement("canvas");
      this.context = this.canvas.getContext("2d");

      this.intervalId = window.setInterval(() => {
        this.captureFrame();
      }, 1000 / this.frameRate);

      // Handle user stopping screen share via browser UI
      this.stream.getVideoTracks()[0].onended = () => {
        this.stop();
      };

      return true;
    } catch (error) {
      console.error("Error starting screen share:", error);
      return false;
    }
  }

  private captureFrame() {
    if (!this.video || !this.canvas || !this.context) return;

    // Set canvas dimensions to match video (or scale down for performance)
    this.canvas.width = this.video.videoWidth * this.scale;
    this.canvas.height = this.video.videoHeight * this.scale;

    this.context.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
    
    // Convert to base64 JPEG
    const base64 = this.canvas.toDataURL("image/jpeg", 0.6).split(",")[1];
    this.onFrame(base64);
  }

  stop() {
    if (this.intervalId) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }

    this.stream?.getTracks().forEach(track => track.stop());
    this.video?.pause();
    
    this.stream = null;
    this.video = null;
    this.canvas = null;
    this.context = null;

    this.onStop?.();
  }

  isActive() {
    return !!this.stream && this.stream.active;
  }

  getStream() {
    return this.stream;
  }
}
