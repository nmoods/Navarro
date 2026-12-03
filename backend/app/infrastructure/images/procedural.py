"""Procedural (non-AI) art provider used when no image model is available. Clearly labelled ``source=procedural``.

With a reference image it restyles that image as flat-colour cartoon art instead of drawing a landscape."""

from __future__ import annotations

import cv2

from app.application.ports import GeneratedImage, ImageRequest, ProviderHealth
from app.media.spec import CaptionStyle, SceneSpec
from app.media.stylize import cartoonize, cover, decode_png, encode_png
from app.media.visuals.stills import procedural_backdrop


class ProceduralImageProvider:
    name = "procedural"

    def __init__(self, palette: tuple[str, ...] = ("#0f172a", "#7c3aed", "#38bdf8")) -> None:
        self.palette = palette

    def health(self) -> ProviderHealth:
        return ProviderHealth(self.name, "image", True, "Procedural landscapes (no AI model)", {"ai": False})

    def generate_image(self, request: ImageRequest) -> GeneratedImage:
        if request.init_image is not None:
            img = cartoonize(cover(decode_png(request.init_image), request.width, request.height))
            return GeneratedImage(encode_png(img), request.width, request.height, self.name, "procedural-cartoon", "procedural")
        spec = SceneSpec(0, "cinematic_image", 1, 0, "static", (), None, {}, request.palette or self.palette, "",
                         "cinematic_documentary", (), CaptionStyle(), seed=request.seed)  # fmt: skip
        img, _ = procedural_backdrop(spec, request.width, request.height)
        ok, buf = cv2.imencode(".png", img)
        if not ok:
            raise ValueError("Procedural image could not be encoded")
        return GeneratedImage(buf.tobytes(), request.width, request.height, self.name, "procedural-landscape", "procedural")
