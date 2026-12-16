from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Protocol

from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType


@dataclass(frozen=True)
class ModerationVerdict:
    verdict: Literal["ok", "review", "block"]
    reasons: list[str]


class LlmProvider(Protocol):
    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        ...


class ImageProvider(Protocol):
    def generate(self, prompt: str, slot: str) -> bytes:
        ...


class SpeechToText(Protocol):
    def recognize(self, audio: bytes) -> str:
        ...


class TextToSpeech(Protocol):
    def say(self, text: str, voice: str = "kind_robot") -> bytes:
        ...


class ModerationProvider(Protocol):
    def check_text(self, text: str) -> ModerationVerdict:
        ...

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        ...


def synthesize_title_from_details(
    idea: str,
    raw_title: str = "",
    code: str = "",
    assets_used: list[str] | None = None,
) -> str:
    """Формирует живое название игры по конкретным деталям идеи, кода и ассетов."""
    import re

    clean_raw = re.sub(r"\s+", " ", (raw_title or "").strip())
    clean_idea = re.sub(r"\s+", " ", (idea or "").strip())
    raw_low = clean_raw.lower()
    idea_low = clean_idea.lower()

    generic_titles = {
        "",
        "новая игра",
        "кастомная игра",
        "игра",
        "гонка",
        "гонки",
        "аркада",
        "шутер",
        "квест",
        "футбол",
    }
    command_prefixes = (
        "сделай ",
        "создай ",
        "придумай ",
        "напиши ",
        "хочу ",
        "давай ",
        "построй ",
        "запусти ",
    )
    looks_like_echo = bool(
        clean_raw
        and len(clean_raw) > 28
        and (raw_low == idea_low[: len(raw_low)] or raw_low in idea_low)
    )
    if (
        clean_raw
        and len(clean_raw) >= 4
        and raw_low not in generic_titles
        and not raw_low.startswith(command_prefixes)
        and not looks_like_echo
    ):
        return clean_raw[:48]

    # Если пользователь ввёл готовое короткое название без глаголов-команд (напр. "Зарядка дронов"),
    # сохраняем его; длинные запросы-описания превращаем в ёмкое название по деталям игры.
    if (
        not clean_raw
        and clean_idea
        and len(clean_idea) <= 22
        and len(clean_idea.split()) <= 3
        and not idea_low.startswith(command_prefixes)
        and ":" not in clean_idea
        and "," not in clean_idea
    ):
        return clean_idea

    hay = " ".join(
        [
            idea_low,
            (code or "").lower(),
            " ".join(assets_used or []).lower(),
        ]
    )

    setting = ""
    for keys, label in (
        (("dust", "даст", "кс2", "cs2", "контр"), "Сектор Dust 2"),
        (("хотлайн", "маями", "майами", "miami"), "Неон-Квартал"),
        (("майнкрафт", "воксел", "крафт"), "Куб-Крафт"),
        (("tex-volcano-rock", "вулкан", "магм", "лав"), "Вулкан"),
        (("tex-ocean-deep", "океан", "подвод", "глубин"), "Океан"),
        (("tex-desert-dunes", "пустын", "бархан", "дюны"), "Барханы"),
        (("tex-night-city", "ночн", "мегаполис", "небоскр"), "Ночной Сити"),
        (("tex-galaxy-nebula", "туманност", "галакт"), "Галактика"),
        (("tex-space-stars", "космодром", "косм", "орбит", "марс", "луна"), "Орбита"),
        (("tex-football-pitch", "футбол", "стадион"), "Кубок Арены"),
        (("tex-dungeon-stone", "подземел", "замок", "цитадел"), "Цитадель"),
        (("tex-circuit-board", "кибер", "хакер", "плата"), "Кибер-Сектор"),
        (("tex-candy-stripes", "пекарн", "конфет", "круассан", "слад"), "Сладкий Цех"),
        (("tex-forest-moss", "ферм", "трактор", "урожа", "лес"), "Эко-Долина"),
        (("tex-clinic-tile", "больниц", "клиник", "стомат", "врач"), "Мед-Центр"),
        (("tex-snow", "tex-ice", "снег", "зим", "ледян"), "Ледяной Пик"),
        (("tex-asphalt", "tex-race-curb", "трасс", "f1", "болид"), "Гран-При"),
    ):
        if any(k in hay for k in keys):
            setting = label
            break

    subject = ""
    for keys, label in (
        (("hd-vehicle-f1", "болид", "формул"), "Болиды F1"),
        (("hd-vehicle-ufo", "нло", "тарелк"), "Перехват НЛО"),
        (("hd-enemy-uav", "сканер", "робот"), "Космическая Башня"),
        (("hero-ship", "звездол", "ракет", "корабл"), "Звездолёт"),
        (("hd-sport-soccer", "футбол", "мяч", "вратар"), "Дуэль Мяча"),
        (("hd-sport-hockey", "хокке", "шайб"), "Шайба Про"),
        (("hd-fantasy-tower", "башн", "оборон"), "Оборона"),
        (("hd-hero-knight", "рыцар", "дракон"), "Клинок и Щит"),
        (("hd-vehicle-ambulance", "скорая", "лечен", "пациент"), "Вызов 03"),
        (("hd-vehicle-tractor", "трактор", "ферм"), "Урожай"),
        (("hd-food-croissant", "пекарн", "торт", "булоч"), "Пекарня"),
        (("hd-music-drum", "музык", "ритм", "гитар"), "Бит-Сцена"),
        (("geometry", "dash", "даш", "паркур", "шип"), "Неон-Даш"),
        (("car-", "hd-hero-car", "дрифт", "бочк", "боком"), "Дрифт Pro"),
        (("кс", "cs", "fps", "снайпер", "спецназ"), "Спецоперация FPS"),
        (("выжив", "зомб", "шахт"), "Выживание"),
        (("гон",), "Форсаж"),
        (("meme-", "мем", "лёня", "могну"), "Мем-Штурм"),
    ):
        if any(k in hay for k in keys):
            subject = label
            break

    twist = ""
    for keys, label in (
        (("пиТ-стоп".lower(), "пит-стоп", "hd-item-wrench", "ремонт"), "Пит-Стоп"),
        (("босс", "boss"), "против Босса"),
        (("нитро", "nitro"), "Нитро-Рывок"),
        (("метеор", "комет", "hd-space-comet"), "Метеоры"),
        (("волн", "wave"), "Штурм Волн"),
        (("топлив", "hd-item-fuel"), "Заправка"),
        (("голд", "золот", "сокровищ", "item-coin", "gem"), "Золотая Гонка"),
        (("лазер", "bullet-laser"), "Лазерный Щит"),
    ):
        if any(k in hay for k in keys):
            twist = label
            break

    parts: list[str] = []
    if setting and subject and setting.lower() not in subject.lower():
        parts.append(f"{setting}: {subject}")
    elif subject:
        parts.append(subject)
    elif setting:
        parts.append(setting)
    if twist:
        if parts:
            joiner = " " if twist.startswith("против") else " · "
            candidate = f"{parts[0]}{joiner}{twist}"
            if len(candidate) <= 44:
                return candidate
        else:
            return twist
    if parts:
        return parts[0][:44]
    cleaned_fallback = re.sub(r"^(?:сделай|создай|придумай|напиши|хочу)\s+", "", clean_idea, flags=re.I).strip()
    return (cleaned_fallback[:42] or "Сбер Аркада").capitalize()

