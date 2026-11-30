import SIZES from '../data/assetSizes.json';

// The pixel size of a project image (scripts/asset-manifest.mjs reads them at
// build time). Spread it onto an <img>: with width and height the browser
// holds the image's place before it loads, so nothing jumps and
// loading="lazy" only fetches what is near the screen.
//
//   <img src={src} alt={alt} loading="lazy" {...assetSize(src)} />
//
// Unknown paths (remote URLs, anything outside /assets/projects) give {}.
export function assetSize(url) {
  if (typeof url !== 'string') return {};
  let size;
  try {
    size = SIZES[decodeURI(url.split(/[?#]/)[0])];
  } catch {
    size = undefined;
  }
  return size ? { width: size[0], height: size[1] } : {};
}
