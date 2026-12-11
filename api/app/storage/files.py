from __future__ import annotations

import hashlib
import io
from pathlib import Path
from typing import Protocol
from PIL import Image, ImageDraw


class FileStorage(Protocol):
    def save_image_strip_exif(self, raw_bytes: bytes, max_size: tuple[int, int] = (512, 512)) -> tuple[str, bytes]:
        ...

    def get_bytes(self, content_hash: str) -> bytes | None:
        ...


class LocalHashStorage:
    """Хранилище файлов по SHA-256 хэшу содержимого с удалением EXIF через Pillow."""

    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir
        self.root_dir.mkdir(parents=True, exist_ok=True)
        self._ensure_library_default()

    def _ensure_library_default(self) -> None:
        default_path = self.root_dir / "library_default.png"
        if not default_path.exists():
            img = Image.new("RGBA", (128, 128), (30, 130, 58, 255))
            draw = ImageDraw.Draw(img)
            draw.rectangle([16, 16, 112, 112], outline=(249, 248, 246, 255), width=4)
            draw.text((38, 56), "LIB", fill=(249, 248, 246, 255))
            img.save(default_path, format="PNG")

    def save_image_strip_exif(
        self, raw_bytes: bytes, max_size: tuple[int, int] = (512, 512)
    ) -> tuple[str, bytes]:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            # Пересоздаём пиксельный буфер, чтобы гарантированно удалить EXIF / GPS / метаданные
            clean = Image.new("RGBA", img.size)
            clean.paste(img.convert("RGBA"))
            clean.thumbnail(max_size)
            buf = io.BytesIO()
            clean.save(buf, format="PNG")
            clean_bytes = buf.getvalue()

        content_hash = hashlib.sha256(clean_bytes).hexdigest()
        target = self.root_dir / f"{content_hash}.png"
        if not target.exists():
            target.write_bytes(clean_bytes)
        return content_hash, clean_bytes

    def save_raw_png(self, clean_bytes: bytes) -> str:
        content_hash = hashlib.sha256(clean_bytes).hexdigest()
        target = self.root_dir / f"{content_hash}.png"
        if not target.exists():
            target.write_bytes(clean_bytes)
        return content_hash

    def get_bytes(self, content_hash: str) -> bytes | None:
        safe_name = Path(content_hash).name
        target = self.root_dir / f"{safe_name}.png"
        if target.exists():
            return target.read_bytes()
        return None


class S3HashStorage:
    """Интерфейс S3-совместимого хранилища по хэшу содержимого (заглушка для продакшена)."""

    def __init__(self, bucket: str, endpoint_url: str = "") -> None:
        self.bucket = bucket
        self.endpoint_url = endpoint_url

    def save_image_strip_exif(
        self, raw_bytes: bytes, max_size: tuple[int, int] = (512, 512)
    ) -> tuple[str, bytes]:
        _ = (raw_bytes, max_size)
        # TODO: Удалить EXIF через Pillow и загрузить в S3 по ключу {sha256}.png
        raise NotImplementedError("S3HashStorage требует настройки boto3 и ключей S3.")

    def get_bytes(self, content_hash: str) -> bytes | None:
        _ = content_hash
        # TODO: Прочитать объект {sha256}.png из S3-бакета
        raise NotImplementedError("S3HashStorage.get_bytes не настроен.")
