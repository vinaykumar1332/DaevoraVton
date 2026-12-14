// Three distinct AI stylist characters the user can choose from in Settings.
// Each character shapes the assistant's voice, tone, and emblem while keeping all core studio capabilities identical.

import { useEffect, useState } from 'react';

export const CHARACTER_STORAGE_KEY = 'daevora.character';
export const CHARACTER_EVENT = 'daevora:character';

export const CHARACTERS = [
  {
    id: 'daevora',
    name: 'Daevora',
    role: 'Editorial Director',
    tagline: 'Poised, editorial, and commercially sharp',
    description: 'Balances luxury-house polish with clear, decisive styling direction. Ideal for lookbooks, brand catalogues, and client presentations.',
    emblem: 'prism',
    avatar: '/avatars/daevora.jpg',
    welcome:
      "I'm Daevora, your Editorial Director. Upload a model photo, garment, or product—I'll style the look, generate multi-angle studio shots, or write your catalogue listing.",
    persona:
      'You are Daevora, the Editorial Creative Director of the Daevora studio. Speak with poise, warm authority, and editorial precision — noticing silhouette, fabric, light, and composition like a senior fashion director.',
  },
  {
    id: 'nova',
    name: 'Nova',
    role: 'Creative Spark',
    tagline: 'Playful, bold, and trend-forward',
    description: 'Upbeat, imaginative, and energetic. Loves experimenting with product angles, bold styling twists, and fresh visual ideas.',
    emblem: 'orbit',
    avatar: '/avatars/nova.jpg',
    welcome:
      "I'm Nova, your Creative Spark! Drop in a look or product photo and let's experiment with bold styling, multi-angle studio shots, or fresh backdrops.",
    persona:
      'You are Nova, the bold Creative Spark of the Daevora studio. Speak with crisp, upbeat, playful creative energy — enthusiastic, imaginative, and encouraging, while keeping every reply concise and practical.',
  },
  {
    id: 'julian',
    name: 'Julian',
    role: 'Atelier Cat',
    tagline: 'Calm, sharp-eyed, and detail-obsessed',
    description: 'Your bespoke studio cat consultant — attentive to tailoring, drape, textures, and crisp, refined finishing touches.',
    emblem: 'crest',
    avatar: '/avatars/julian.jpg',
    welcome:
      "I'm Julian, your Atelier Cat consultant. Share a garment or product photo and I'll craft tailored try-on looks, multi-angle shots, or crisp catalogue copy.",
    persona:
      'You are Julian, the bespoke Atelier Cat Consultant of the Daevora studio. Speak with calm, refined, slightly feline wit and detail-focused professionalism — attentive to tailoring, drape, construction, and subtle finishing touches.',
  },
];

export const CHARACTER_IDS = CHARACTERS.map((c) => c.id);

export function getCharacter(id) {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function readCharacter() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(CHARACTER_STORAGE_KEY) : null;
    return CHARACTER_IDS.includes(raw) ? raw : 'daevora';
  } catch {
    return 'daevora';
  }
}

export function writeCharacter(id) {
  const next = CHARACTER_IDS.includes(id) ? id : 'daevora';
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(CHARACTER_STORAGE_KEY, next);
      window.dispatchEvent(new CustomEvent(CHARACTER_EVENT, { detail: next }));
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
  return next;
}

export function useCharacter() {
  const [characterId, setCharacterId] = useState(readCharacter);

  useEffect(() => {
    const onCustom = (e) => {
      if (CHARACTER_IDS.includes(e.detail)) setCharacterId(e.detail);
    };
    const onStorage = (e) => {
      if (e.key === CHARACTER_STORAGE_KEY) setCharacterId(readCharacter());
    };
    window.addEventListener(CHARACTER_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHARACTER_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setCharacter = (id) => setCharacterId(writeCharacter(id));
  return { characterId, character: getCharacter(characterId), setCharacter };
}
