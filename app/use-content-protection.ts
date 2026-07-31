"use client";

import { useEffect } from "react";

function isEditable(target: EventTarget | null) {
  return target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable);
}

export function useContentProtection() {
  useEffect(() => {
    const prevent = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const preventSelection = (event: Event) => {
      if (!isEditable(event.target)) prevent(event);
    };

    const preventKeyboardShortcuts = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;

      const blockedGeneralShortcut =
        modifier &&
        !isEditable(event.target) &&
        ["a", "c", "x", "u", "s", "p"].includes(key);

      const blockedWindowsDevTools =
        event.ctrlKey &&
        event.shiftKey &&
        ["i", "j", "c", "k"].includes(key);

      const blockedMacDevTools =
        event.metaKey &&
        event.altKey &&
        ["i", "j", "c", "u"].includes(key);

      if (
        event.key === "F12" ||
        blockedGeneralShortcut ||
        blockedWindowsDevTools ||
        blockedMacDevTools
      ) {
        prevent(event);
      }
    };

    document.addEventListener("contextmenu", prevent, true);
    document.addEventListener("copy", prevent, true);
    document.addEventListener("cut", prevent, true);
    document.addEventListener("dragstart", prevent, true);
    document.addEventListener("selectstart", preventSelection, true);
    document.addEventListener("keydown", preventKeyboardShortcuts, true);

    return () => {
      document.removeEventListener("contextmenu", prevent, true);
      document.removeEventListener("copy", prevent, true);
      document.removeEventListener("cut", prevent, true);
      document.removeEventListener("dragstart", prevent, true);
      document.removeEventListener("selectstart", preventSelection, true);
      document.removeEventListener("keydown", preventKeyboardShortcuts, true);
    };
  }, []);
}
