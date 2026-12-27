/** Event Ionic dispatches on `document` when the Android Back button is pressed. */
export type BackButtonEvent = CustomEvent<{
  register(priority: number, handler: () => void | Promise<void>): void;
}>;

/** Priority Ionic gives to its own overlays. */
export const OVERLAY_BACK_PRIORITY = 100;
