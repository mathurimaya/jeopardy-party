/**
 * Join codes for live sessions, the URL players open with one, and its QR code.
 *
 * A code only lets someone join a session. It never grants host or answer
 * access, so it is short enough to type on a phone.
 */
import "server-only";
import { randomInt } from "node:crypto";
import { renderSVG } from "uqr";
import type { JoinInfo } from "@/components/display-lobby";
import { getSiteUrl } from "@/lib/site-url";

/** Upper-case letters and digits without the look-alikes 0/O and 1/I/L. */
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 5;

/** A random join code from a crypto-strength source. */
export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}

/** The full address a player opens to join. The join page belongs to the player surface. */
export function buildJoinUrl(joinCode: string): string {
  return `${getSiteUrl()}/join?code=${encodeURIComponent(joinCode)}`;
}

/** An SVG QR code of the text, with the quiet border scanners need. */
export function qrSvg(text: string): string {
  return renderSVG(text, { ecc: "M", border: 4 });
}

/** Everything a screen shows to let a player in: the link, the code and the QR of the link. */
export function joinInfo(code: string): JoinInfo {
  const url = buildJoinUrl(code);
  return { url, code, qr: qrSvg(url) };
}

/** What a player typed, trimmed and upper-cased, or null if it cannot be a join code. */
export function normalizeJoinCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (code.length !== JOIN_CODE_LENGTH) return null;
  return [...code].every((char) => JOIN_CODE_ALPHABET.includes(char)) ? code : null;
}
