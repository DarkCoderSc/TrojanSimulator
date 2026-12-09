"""Reconstruct a 256 px Crystal Clear icon from its original RGBA master.

The resampling works in premultiplied RGBA. A structure tensor finds local
edges. Subpixel movement along the normal steepens antialiased edge profiles,
while smoothing along the tangent rounds raster steps. Linear gradients and
flat fills pass through. The native canvas placement is supplied separately.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def shifted(array, dx, dy):
    height, width = array.shape[:2]
    padded = np.pad(array, ((1, 1), (1, 1), (0, 0)), mode='edge')
    return padded[1 + dy:1 + dy + height, 1 + dx:1 + dx + width]


def blurred(plane, radius):
    # Pillow's Gaussian filter on 8-bit planes is sufficient for the tensor.
    maximum = max(float(np.max(np.abs(plane))), 1e-8)
    normalized = np.uint8(np.clip(plane / maximum * 127 + 128, 0, 255))
    smoothed = np.asarray(Image.fromarray(normalized).filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32)
    return (smoothed - 128) * maximum / 127


def contour_pass(image):
    left, right = shifted(image, -1, 0), shifted(image, 1, 0)
    up, down = shifted(image, 0, -1), shifted(image, 0, 1)
    dx, dy = (right - left) * .5, (down - up) * .5
    xx = blurred(np.sum(dx * dx, axis=2), 1.1)
    yy = blurred(np.sum(dy * dy, axis=2), 1.1)
    xy = blurred(np.sum(dx * dy, axis=2), 1.1)
    spread = np.hypot(xx - yy, 2 * xy)
    angle = .5 * np.arctan2(2 * xy, xx - yy)
    nx, ny = np.cos(angle)[:, :, None], np.sin(angle)[:, :, None]
    normal = dx * nx + dy * ny
    dxx, dyy = right + left - 2 * image, up + down - 2 * image
    dxy = (shifted(image, 1, 1) + shifted(image, -1, -1)
           - shifted(image, 1, -1) - shifted(image, -1, 1)) * .25
    curvature = dxx * nx * nx + dyy * ny * ny + 2 * dxy * nx * ny
    tangent = dxx + dyy - curvature
    strength = np.sum(normal * normal, axis=2, keepdims=True)
    sign = np.sum(curvature * normal, axis=2, keepdims=True) / (strength + .00008)
    coherence = (spread / (xx + yy + .00001)).clip(0, 1)[:, :, None]
    confidence = (np.sqrt(strength) / .12).clip(0, 1) * coherence
    candidate = image + confidence * (.22 * tangent - .33 * np.tanh(sign * 1.6) * normal)
    low = np.minimum.reduce([image, left, right, up, down])
    high = np.maximum.reduce([image, left, right, up, down])
    result = np.clip(candidate, low, high).clip(0, 1)
    result[:, :, :3] = np.minimum(result[:, :, :3], result[:, :, 3:])
    return result


def resample(image, size):
    planes = [np.asarray(Image.fromarray(image[:, :, k]).resize(size, Image.Resampling.BICUBIC)) for k in range(4)]
    return np.stack(planes, axis=2).clip(0, 1)


def windows_search_image(source):
    """Keep the magnifying glass in the Windows toolbar variant of viewmag."""
    pixels = np.array(source.convert('RGBA'))
    if pixels.shape[:2] != (128, 128):
        raise ValueError('The ground-shadow adjustment expects a 128 px KDE search master.')
    y, x = np.indices(pixels.shape[:2])
    shadow = (y >= 118) & ((x < 109) | (pixels[:, :, 0] > 79) | (y > 122))
    pixels[shadow] = 0
    return Image.fromarray(pixels)


def reconstruct(source, matrix=None):
    native = np.asarray(source.convert('RGBA'), dtype=np.float32) / 255
    native[:, :, :3] *= native[:, :, 3:]
    current = native
    while current.shape[0] < 256:
        side = min(256, current.shape[0] * 2)
        current = contour_pass(resample(current, (side, side)))
    if matrix is not None:
        # Express translation in output pixels. Pillow's affine coefficients
        # map each output pixel back into the unregistered source canvas.
        planes = [Image.fromarray(current[:, :, k]).transform((256, 256), Image.Transform.AFFINE,
                  matrix, Image.Resampling.BICUBIC) for k in range(4)]
        current = np.stack([np.asarray(plane) for plane in planes], axis=2).clip(0, 1)
    alpha = current[:, :, 3:]
    current[:, :, :3] = np.divide(current[:, :, :3], alpha, out=np.zeros_like(current[:, :, :3]), where=alpha > .00001)
    result = np.uint8(np.rint(current.clip(0, 1) * 255))
    result[:, :, :3][result[:, :, 3] == 0] = 0
    return Image.fromarray(result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    parser.add_argument('matrix', nargs='*', type=float, help='optional six affine coefficients from provenance.json')
    parser.add_argument('--windows-search', action='store_true', help='omit the KDE-only ground shadow')
    args = parser.parse_args()
    if len(args.matrix) not in (0, 6):
        parser.error('Supply zero or six affine coefficients.')
    source = Image.open(args.source)
    if args.windows_search:
        source = windows_search_image(source)
    reconstruct(source, args.matrix or None).save(args.target, optimize=True)
