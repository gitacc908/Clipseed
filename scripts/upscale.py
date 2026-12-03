"""Upscale images 2x with Real-ESRGAN (RealESRGAN_x2plus) on the GPU.

Usage: upscale.py WEIGHTS IN OUT [IN OUT ...]
Runs under the Chatterbox environment, which already has PyTorch with CUDA. The network is the standard
RRDBNet from Real-ESRGAN, written out here so no extra package is needed; the weights load with
weights_only, so the file cannot run code.
"""
import sys
import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
from PIL import Image


class RDB(nn.Module):
    def __init__(self, f=64, g=32):
        super().__init__()
        self.conv1 = nn.Conv2d(f, g, 3, 1, 1)
        self.conv2 = nn.Conv2d(f + g, g, 3, 1, 1)
        self.conv3 = nn.Conv2d(f + 2 * g, g, 3, 1, 1)
        self.conv4 = nn.Conv2d(f + 3 * g, g, 3, 1, 1)
        self.conv5 = nn.Conv2d(f + 4 * g, f, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        x1 = self.lrelu(self.conv1(x))
        x2 = self.lrelu(self.conv2(torch.cat((x, x1), 1)))
        x3 = self.lrelu(self.conv3(torch.cat((x, x1, x2), 1)))
        x4 = self.lrelu(self.conv4(torch.cat((x, x1, x2, x3), 1)))
        return self.conv5(torch.cat((x, x1, x2, x3, x4), 1)) * 0.2 + x


class RRDB(nn.Module):
    def __init__(self, f=64, g=32):
        super().__init__()
        self.rdb1, self.rdb2, self.rdb3 = RDB(f, g), RDB(f, g), RDB(f, g)

    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x


class RRDBNet(nn.Module):
    """Real-ESRGAN's generator at scale 2: the input is pixel-unshuffled, then upsampled 4x."""

    def __init__(self, f=64, blocks=23, g=32):
        super().__init__()
        self.conv_first = nn.Conv2d(3 * 4, f, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB(f, g) for _ in range(blocks)])
        self.conv_body = nn.Conv2d(f, f, 3, 1, 1)
        self.conv_up1 = nn.Conv2d(f, f, 3, 1, 1)
        self.conv_up2 = nn.Conv2d(f, f, 3, 1, 1)
        self.conv_hr = nn.Conv2d(f, f, 3, 1, 1)
        self.conv_last = nn.Conv2d(f, 3, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        feat = self.conv_first(F.pixel_unshuffle(x, 2))
        feat = feat + self.conv_body(self.body(feat))
        feat = self.lrelu(self.conv_up1(F.interpolate(feat, scale_factor=2, mode="nearest")))
        feat = self.lrelu(self.conv_up2(F.interpolate(feat, scale_factor=2, mode="nearest")))
        return self.conv_last(self.lrelu(self.conv_hr(feat)))


def upscale(net, image, tile=384, pad=16):
    """2x upscale in overlapping tiles, so a large set fits in GPU memory."""
    x = torch.from_numpy(np.asarray(image.convert("RGB"), dtype=np.float32) / 255).permute(2, 0, 1)[None].cuda()
    _, _, h, w = x.shape
    ph, pw = (2 - h % 2) % 2, (2 - w % 2) % 2  # the network needs even sides
    x = F.pad(x, (0, pw, 0, ph), mode="reflect")
    H, W = x.shape[2:]
    out = torch.zeros((1, 3, H * 2, W * 2), device="cuda")
    for y0 in range(0, H, tile):
        for x0 in range(0, W, tile):
            y1, x1 = min(H, y0 + tile), min(W, x0 + tile)
            ya, xa = max(0, y0 - pad), max(0, x0 - pad)
            yb, xb = min(H, y1 + pad), min(W, x1 + pad)
            with torch.no_grad():
                part = net(x[:, :, ya:yb, xa:xb])
            out[:, :, y0 * 2:y1 * 2, x0 * 2:x1 * 2] = part[:, :, (y0 - ya) * 2:(y0 - ya + y1 - y0) * 2, (x0 - xa) * 2:(x0 - xa + x1 - x0) * 2]
    out = out[:, :, :h * 2, :w * 2].clamp(0, 1)[0].permute(1, 2, 0).cpu().numpy()
    return Image.fromarray((out * 255).round().astype(np.uint8))


def main():
    if len(sys.argv) < 4 or len(sys.argv) % 2:
        sys.exit("usage: upscale.py WEIGHTS IN OUT [IN OUT ...]")
    if not torch.cuda.is_available():
        sys.exit("upscale.py needs a CUDA GPU")
    state = torch.load(sys.argv[1], map_location="cpu", weights_only=True)
    net = RRDBNet()
    net.load_state_dict(state.get("params_ema", state.get("params", state)))
    net = net.eval().cuda()
    pairs = sys.argv[2:]
    for src, dst in zip(pairs[::2], pairs[1::2]):
        with Image.open(src) as image:
            big = upscale(net, image)
        big.save(dst, quality=90, method=5) if dst.endswith(".webp") else big.save(dst, quality=92)
        print(dst, big.size, flush=True)


if __name__ == "__main__":
    main()
