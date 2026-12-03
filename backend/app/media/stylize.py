"""Non-AI photo restyling: used when no image model is available, so a photo still becomes a drawn character."""

from __future__ import annotations

import cv2
import numpy as np


def decode_png(data: bytes) -> np.ndarray:
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Reference image could not be decoded")
    return img


def encode_png(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise ValueError("Image could not be encoded")
    return buf.tobytes()


def cover(img: np.ndarray, width: int, height: int) -> np.ndarray:
    """Scale to fill width x height and centre-crop the overflow (keeps faces, which sit near the centre)."""
    h, w = img.shape[:2]
    scale = max(width / w, height / h)
    resized = cv2.resize(img, (max(width, round(w * scale)), max(height, round(h * scale))), interpolation=cv2.INTER_AREA)
    y = (resized.shape[0] - height) // 2
    x = (resized.shape[1] - width) // 2
    return resized[y : y + height, x : x + width]


def cartoonize(img: np.ndarray, colors: int = 9) -> np.ndarray:
    """Flat colour regions with dark outlines: smooth, quantise colours, then draw adaptive-threshold edges."""
    smooth = img
    for _ in range(3):
        smooth = cv2.bilateralFilter(smooth, 9, 60, 60)
    pixels = smooth.reshape(-1, 3).astype(np.float32)
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 12, 1.0)
    _, labels, centers = cv2.kmeans(pixels, colors, None, criteria, 2, cv2.KMEANS_PP_CENTERS)
    flat = centers.astype(np.uint8)[labels.flatten()].reshape(img.shape)
    gray = cv2.medianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), 7)
    edges = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 9, 5)
    return cv2.bitwise_and(flat, flat, mask=edges)
