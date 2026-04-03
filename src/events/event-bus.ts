import { Disposable } from "../utils/disposable";
import type { ExtensionEvents } from "./events";
import * as vscode from "vscode";

type Listener<T> = (event: T) => void;

export class EventBus extends Disposable {
  private emitters = new Map<string, vscode.EventEmitter<unknown>>();

  on<K extends keyof ExtensionEvents>(
    event: K,
    listener: Listener<ExtensionEvents[K]>
  ): vscode.Disposable {
    const emitter = this.getOrCreateEmitter(event);
    return emitter.event(listener as Listener<unknown>);
  }

  emit<K extends keyof ExtensionEvents>(
    event: K,
    data: ExtensionEvents[K]
  ): void {
    const emitter = this.emitters.get(event);
    emitter?.fire(data);
  }

  private getOrCreateEmitter(event: string): vscode.EventEmitter<unknown> {
    let emitter = this.emitters.get(event);
    if (!emitter) {
      emitter = new vscode.EventEmitter<unknown>();
      this.emitters.set(event, emitter);
      this.register(emitter);
    }
    return emitter;
  }

  dispose(): void {
    this.emitters.clear();
    super.dispose();
  }
}
