/// <reference types="vite/client" />
import type { CoconutBridgeApi } from '../electron/preload';

declare global {
  interface Window {
    coconut: CoconutBridgeApi;
  }
}

export {};
