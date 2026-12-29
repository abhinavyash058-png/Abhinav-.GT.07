import { BmwModelId } from './types';

export const WALLET_COINS_KEY = 'bayerngp_wallet_coins';
export const UNLOCKED_CARS_KEY = 'bayerngp_unlocked_cars';
export const STARTER_COINS = 1200;

export const DEFAULT_UNLOCKED_CARS: BmwModelId[] = ['e30-m3', 'e36-m3', 'e39-m5'];

export interface WalletState {
  coins: number;
  unlockedCars: BmwModelId[];
}

export function loadWallet(): WalletState {
  if (typeof window === 'undefined') {
    return { coins: STARTER_COINS, unlockedCars: [...DEFAULT_UNLOCKED_CARS] };
  }
  try {
    const rawCoins = window.localStorage.getItem(WALLET_COINS_KEY);
    const parsedCoins = rawCoins !== null ? Number(rawCoins) : NaN;
    const coins = Number.isFinite(parsedCoins) && parsedCoins >= 0 ? Math.floor(parsedCoins) : STARTER_COINS;

    const rawUnlocked = window.localStorage.getItem(UNLOCKED_CARS_KEY);
    let unlockedCars: BmwModelId[] = [...DEFAULT_UNLOCKED_CARS];
    if (rawUnlocked) {
      const parsed = JSON.parse(rawUnlocked);
      if (Array.isArray(parsed)) {
        const merged = new Set<BmwModelId>([...DEFAULT_UNLOCKED_CARS]);
        for (const item of parsed) {
          if (typeof item === 'string') merged.add(item as BmwModelId);
        }
        unlockedCars = Array.from(merged);
      }
    }
    return { coins, unlockedCars };
  } catch {
    return { coins: STARTER_COINS, unlockedCars: [...DEFAULT_UNLOCKED_CARS] };
  }
}

export function saveWallet(wallet: WalletState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WALLET_COINS_KEY, String(Math.max(0, Math.floor(wallet.coins))));
    window.localStorage.setItem(UNLOCKED_CARS_KEY, JSON.stringify(wallet.unlockedCars));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function purchaseCar(
  wallet: WalletState,
  carId: BmwModelId,
  price: number
): { ok: boolean; wallet: WalletState } {
  if (wallet.unlockedCars.includes(carId)) {
    return { ok: true, wallet };
  }
  const cleanPrice = Math.max(0, Math.floor(price));
  if (wallet.coins < cleanPrice) {
    return { ok: false, wallet };
  }
  const nextWallet: WalletState = {
    coins: wallet.coins - cleanPrice,
    unlockedCars: [...wallet.unlockedCars, carId],
  };
  saveWallet(nextWallet);
  return { ok: true, wallet: nextWallet };
}

export function computeFinishCoinReward(position: number, crashed: boolean): number {
  if (crashed) return 100;
  if (position === 1) return 1000;
  if (position === 2) return 650;
  if (position === 3) return 400;
  return 220;
}
