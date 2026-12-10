"""DRUNet (Zhang et al., "Plug-and-Play Image Restoration with Deep Denoiser Prior").

Re-implementation of KAIR's UNetRes with matching state-dict keys, so the released
drunet_color.pth loads directly. Input: RGB in [0, 1] plus a noise-level map sigma/255.
"""

from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F


class ResBlock(nn.Module):
    def __init__(self, nc):
        super().__init__()
        self.res = nn.Sequential(nn.Conv2d(nc, nc, 3, 1, 1, bias=False), nn.ReLU(inplace=True),
                                 nn.Conv2d(nc, nc, 3, 1, 1, bias=False))

    def forward(self, x):
        return x + self.res(x)


class UNetRes(nn.Module):
    def __init__(self, in_nc=4, out_nc=3, nc=(64, 128, 256, 512), nb=4):
        super().__init__()
        self.m_head = nn.Conv2d(in_nc, nc[0], 3, 1, 1, bias=False)

        def down(i):
            return nn.Sequential(*[ResBlock(nc[i]) for _ in range(nb)], nn.Conv2d(nc[i], nc[i + 1], 2, 2, 0, bias=False))

        def up(i):
            return nn.Sequential(nn.ConvTranspose2d(nc[i + 1], nc[i], 2, 2, 0, bias=False), *[ResBlock(nc[i]) for _ in range(nb)])

        self.m_down1, self.m_down2, self.m_down3 = down(0), down(1), down(2)
        self.m_body = nn.Sequential(*[ResBlock(nc[3]) for _ in range(nb)])
        self.m_up3, self.m_up2, self.m_up1 = up(2), up(1), up(0)
        self.m_tail = nn.Conv2d(nc[0], out_nc, 3, 1, 1, bias=False)

    def forward(self, x0):
        x1 = self.m_head(x0)
        x2 = self.m_down1(x1)
        x3 = self.m_down2(x2)
        x4 = self.m_down3(x3)
        x = self.m_body(x4)
        x = self.m_up3(x + x4)
        x = self.m_up2(x + x3)
        x = self.m_up1(x + x2)
        return self.m_tail(x + x1)


def load_drunet(device="cuda", path=Path(__file__).resolve().parents[1] / "ext" / "drunet_color.pth"):
    net = UNetRes()
    net.load_state_dict(torch.load(path, map_location="cpu"), strict=True)
    return net.eval().requires_grad_(False).to(device)


def denoise(net, img, sigma):
    """img: (B, 3, H, W) in [0, 1]; sigma on the 0-255 scale. Pads to a multiple of 8."""
    B, C, H, W = img.shape
    ph, pw = (-H) % 8, (-W) % 8
    x = F.pad(img, (0, pw, 0, ph), mode="replicate")
    s = torch.full((B, 1, x.shape[2], x.shape[3]), sigma / 255.0, device=img.device, dtype=img.dtype)
    return net(torch.cat([x, s], 1))[..., :H, :W]
