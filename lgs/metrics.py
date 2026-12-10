"""PSNR / SSIM (11x11 Gaussian window, sigma 1.5) and the competition score."""

import torch
import torch.nn.functional as F


def _window(device, dtype, size=11, sigma=1.5):
    g = torch.arange(size, device=device, dtype=dtype) - size // 2
    g = torch.exp(-g ** 2 / (2 * sigma ** 2))
    g = g / g.sum()
    return (g[:, None] * g[None, :]).expand(3, 1, size, size).contiguous()


def ssim(a, b, data_range=1.0):
    """a, b: (B, 3, H, W). Mean SSIM, valid-window (no padding)."""
    w = _window(a.device, a.dtype)
    c1, c2 = (0.01 * data_range) ** 2, (0.03 * data_range) ** 2
    mu_a, mu_b = F.conv2d(a, w, groups=3), F.conv2d(b, w, groups=3)
    s_aa = F.conv2d(a * a, w, groups=3) - mu_a ** 2
    s_bb = F.conv2d(b * b, w, groups=3) - mu_b ** 2
    s_ab = F.conv2d(a * b, w, groups=3) - mu_a * mu_b
    m = ((2 * mu_a * mu_b + c1) * (2 * s_ab + c2)) / ((mu_a ** 2 + mu_b ** 2 + c1) * (s_aa + s_bb + c2))
    return m.mean()


def psnr(a, b):
    return -10 * torch.log10(((a - b) ** 2).mean())


def score(p, s):
    return 0.5 * s + 0.5 * p / 30
