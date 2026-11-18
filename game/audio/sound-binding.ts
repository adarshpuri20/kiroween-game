// Binds the settings panel's sound toggle (#sound-on) and volume slider (#sound-volume) to the settings and the engine.
import type { SoundSettings } from "../settings/sound-settings";
import type { SoundOutput } from "./audio-engine";

type InputLike = {
  checked: boolean;
  value: string;
  addEventListener(type: string, listener: () => void): void;
};
export type SoundDocLike = { getElementById(id: string): unknown };

/** Pushes the saved settings into the engine, keeps the controls in sync, and returns an unsubscribe. */
export function bindSound(doc: SoundDocLike, settings: SoundSettings, output: SoundOutput): () => void {
  const toggle = doc.getElementById("sound-on") as InputLike | null;
  const slider = doc.getElementById("sound-volume") as InputLike | null;

  const apply = (): void => {
    output.setMute(!settings.isOn());
    output.setVolume(settings.getVolume());
    if (toggle && toggle.checked !== settings.isOn()) toggle.checked = settings.isOn();
    const shown = String(Math.round(settings.getVolume() * 100));
    if (slider && slider.value !== shown) slider.value = shown;
  };

  toggle?.addEventListener("change", () => settings.setOn(toggle.checked === true));
  slider?.addEventListener("input", () => {
    const v = Number(slider.value);
    if (Number.isFinite(v)) settings.setVolume(v / 100);
  });
  apply();
  return settings.subscribe(apply);
}
