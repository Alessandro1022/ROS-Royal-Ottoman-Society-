import * as Crypto from 'expo-crypto';

/** Kryptografiskt slumpad UUID v4 – används som id redan innan servern svarat. */
export function newId(): string {
  return Crypto.randomUUID();
}
