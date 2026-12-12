import { Assets, Sprite, Texture } from 'pixi.js';

import settingsUrl from '../../assets/ui/icons/settings.svg?url';
import favoriteUrl from '../../assets/ui/icons/favorite.svg?url';
import tollUrl from '../../assets/ui/icons/toll.svg?url';
import starUrl from '../../assets/ui/icons/star.svg?url';
import playArrowUrl from '../../assets/ui/icons/play_arrow.svg?url';
import refreshUrl from '../../assets/ui/icons/refresh.svg?url';
import homeUrl from '../../assets/ui/icons/home.svg?url';
import addCircleUrl from '../../assets/ui/icons/add_circle.svg?url';
import warningUrl from '../../assets/ui/icons/warning.svg?url';
import checkUrl from '../../assets/ui/icons/check.svg?url';

import loadingBgUrl from '../../assets/ui/loading_bg.png?url';
import victoryBgUrl from '../../assets/ui/victory_bg.png?url';
import failBgUrl from '../../assets/ui/fail_bg.png?url';

export type UiIconName =
  | 'settings'
  | 'favorite'
  | 'toll'
  | 'star'
  | 'play_arrow'
  | 'refresh'
  | 'home'
  | 'add_circle'
  | 'warning'
  | 'check';

const ICON_URLS: Record<UiIconName, string> = {
  settings: settingsUrl,
  favorite: favoriteUrl,
  toll: tollUrl,
  star: starUrl,
  play_arrow: playArrowUrl,
  refresh: refreshUrl,
  home: homeUrl,
  add_circle: addCircleUrl,
  warning: warningUrl,
  check: checkUrl,
};

const iconTextures = new Map<UiIconName, Texture>();
let preloadPromise: Promise<void> | null = null;

/**
 * Preloads all UI SVG icons at 2x resolution for crisp rendering.
 */
export async function preloadUiIcons(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    const entries = Object.entries(ICON_URLS) as [UiIconName, string][];
    await Promise.all(
      entries.map(async ([name, url]) => {
        const tex = await Assets.load<Texture>({
          src: url,
          data: { resolution: 2 },
        });
        iconTextures.set(name, tex);
      })
    );
  })();
  return preloadPromise;
}

export function getUiIconTexture(name: UiIconName): Texture {
  return iconTextures.get(name) ?? Texture.WHITE;
}

export function createUiIcon(name: UiIconName, size: number, tint: number): Sprite {
  const sprite = new Sprite(getUiIconTexture(name));
  sprite.anchor.set(0.5);
  sprite.width = size;
  sprite.height = size;
  sprite.tint = tint;
  return sprite;
}

export interface ScreenBackgrounds {
  loading: Texture;
  victory: Texture;
  fail: Texture;
}

let bgPromise: Promise<ScreenBackgrounds> | null = null;

/**
 * Loads the 3 local key-art backgrounds through Pixi Assets with progress callback.
 */
export async function loadScreenBackgrounds(
  onProgress?: (progress: number) => void
): Promise<ScreenBackgrounds> {
  if (bgPromise) return bgPromise;
  bgPromise = (async () => {
    const urls = [loadingBgUrl, victoryBgUrl, failBgUrl];
    let loaded = 0;
    const textures = await Promise.all(
      urls.map(async (url) => {
        const tex = await Assets.load<Texture>(url, (p) => {
          onProgress?.((loaded + p) / urls.length);
        });
        loaded += 1;
        onProgress?.(loaded / urls.length);
        return tex;
      })
    );
    return {
      loading: textures[0],
      victory: textures[1],
      fail: textures[2],
    };
  })();
  return bgPromise;
}
