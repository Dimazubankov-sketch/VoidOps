/**
 * Update 8 · trusted system senders of VoidOps letters (one registry for every app of VOIDEX).
 *
 * A letter gets a sender's brand only when the SERVER wrote it as a system letter (no sender account: only
 * deliverSystem can make such a message; a person can never send one) AND its sender name is a key of this
 * registry. An address or a display name typed by anybody else never earns an icon, so the brand cannot be faked.
 * History: the icon is looked up in this registry when a letter is shown, so a new logo also appears on older
 * letters of that sender (the registry is the single source; nothing per letter is stored).
 */
export const SYSTEM_SENDERS = {
  voidops: {name:"VoidOps",icon:"/voidops.png",accent:"#7524f5",kinds:["notice"]},
  vibex: { name: "Vibex", icon: "", accent: "#7c4dff", kinds: ["code", "password_changed", "welcome", "notice"] },
  voidex: { name: "VOIDEX", icon: "", accent: "#6c4cf0", kinds: ["welcome", "security", "notice"] },
} as const;

export type SystemSenderId = keyof typeof SYSTEM_SENDERS;

/** The registry entry of a server-written letter by its sender name (null for anything else). */
export function systemSenderByName(name: string | null | undefined): SystemSenderId | null {
  for (const [id, s] of Object.entries(SYSTEM_SENDERS)) if (s.name === name) return id as SystemSenderId;
  return null;
}

