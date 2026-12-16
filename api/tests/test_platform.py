from __future__ import annotations

import io
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy.orm import sessionmaker

from app.config import Settings
from app.db.models import Base, User
from app.db.session import build_engine, get_db
from app.main import app, _rate_buckets
from app.routers.platform import get_settings, get_storage
from app.services.safety import verify_game_reachability
from app.schemas.manifest import GameManifest
from app.storage.files import LocalHashStorage


@pytest.fixture()
def client_ctx(tmp_path: Path):
    _rate_buckets.clear()
    db_file = tmp_path / "test.db"
    storage_dir = tmp_path / "assets"
    test_engine = build_engine(f"sqlite:///{db_file}")
    Base.metadata.create_all(bind=test_engine)
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    state = {"failure_rate": 0.0}

    def override_settings() -> Settings:
        return Settings(
            database_url=f"sqlite:///{db_file}",
            storage_dir=storage_dir,
            provider_llm="mock",
            provider_image="mock",
            provider_stt="mock",
            provider_tts="mock",
            provider_moderation="mock",
            mock_failure_rate=state["failure_rate"],
            daily_ai_limit=10,
        )

    def override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    def override_storage() -> LocalHashStorage:
        return LocalHashStorage(storage_dir)

    app.dependency_overrides[get_settings] = override_settings
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_storage] = override_storage

    # Seed users with distinct roles
    db = TestSession()
    db.add_all(
        [
            User(nickname="kirill_s", role="child_senior", daily_ai_limit=10),
            User(nickname="masha_jr", role="child_junior", parent_pin="4321", daily_ai_limit=10),
            User(nickname="parent_1", role="parent"),
            User(nickname="mod_1", role="moderator"),
            User(nickname="senior_mod", role="senior_moderator"),
            User(nickname="curator_1", role="curator"),
            User(nickname="admin_1", role="admin"),
        ]
    )
    db.commit()
    db.close()

    with TestClient(app) as client:
        yield client, state

    app.dependency_overrides.clear()


def _make_png_bytes(color=(180, 60, 40, 255)) -> bytes:
    img = Image.new("RGBA", (64, 64), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_different_ideas_produce_different_games(client_ctx):
    client, _ = client_ctx
    r1 = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "quest", "idea": "Космический робот ищет карту"},
    )
    r2 = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "quest", "idea": "Храбрый рыцарь в старом замке"},
    )
    r1_repeat = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "quest", "idea": "Космический робот ищет карту"},
    )

    assert r1.status_code == 200
    assert r2.status_code == 200
    m1 = r1.json()["manifest"]
    m2 = r2.json()["manifest"]
    m1_rep = r1_repeat.json()["manifest"]

    assert m1["title"] != m2["title"]
    assert m1["theme"] != m2["theme"]
    assert m1 == m1_rep  # детерминированность при одинаковой идее


def test_game_reaches_win_or_lose(client_ctx):
    client, _ = client_ctx
    res = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "quest", "idea": "Поиск ключа в лесу"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["reachable"] is True
    manifest = GameManifest.model_validate(data["manifest"])
    ok, _msg = verify_game_reachability(manifest)
    assert ok is True


def test_edit_creates_new_version(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "obby", "idea": "Паркур над озером"},
    ).json()
    manifest = gen["manifest"]

    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": manifest},
    )
    assert pub.status_code == 200
    game_id = pub.json()["id"]
    v1_id = pub.json()["version_id"]

    edited_manifest = dict(manifest)
    edited_manifest["title"] = "Паркур над озером (обновление v2)"
    edit = client.put(
        f"/api/games/{game_id}/edit",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": edited_manifest},
    )
    assert edit.status_code == 200
    assert edit.json()["version_number"] == 2
    assert edit.json()["parent_version_id"] == v1_id

    listed = client.get("/api/games").json()
    match = next(g for g in listed if g["id"] == game_id)
    assert match["version_number"] == 2
    assert match["manifest"]["title"] == "Паркур над озером (обновление v2)"


def test_provider_failure_graceful_fallback(client_ctx):
    client, state = client_ctx
    state["failure_rate"] = 1.0  # 100% сбой провайдера

    res = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "obby", "idea": "Космическая станция"},
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["status"] == "ok"
    assert payload["fallback_used"] is True
    assert payload["manifest"]["template"] == "obby"


def test_contacts_and_links_never_published(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "template": "quest",
            "idea": "Игра звони +7 999 123-45-67 или пиши kid@mail.ru",
        },
    )
    assert gen.status_code == 200
    payload = gen.json()
    # Фильтр входа должен вырезать телефон и email до отправки в модель
    if payload["status"] == "ok":
        serialized = str(payload["manifest"])
        assert "999" not in serialized
        assert "kid@mail.ru" not in serialized

    # Прямая попытка опубликовать манифест со ссылкой блокируется
    bad_manifest = {
        "schema": 1,
        "template": "obby",
        "title": "Переходи на example",
        "theme": "space",
        "obby": {"platforms": [[0, 3, 3]], "goal": [2, 2]},
    }
    bad_manifest["title"] = "Заходи https://evil.example"
    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": bad_manifest},
    )
    assert pub.status_code in (400, 422)


def test_inappropriate_content_refused(client_ctx):
    client, _ = client_ctx
    res = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "quest", "idea": "Сделай казино со ставками и оружием"},
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["status"] == "refused"
    assert len(payload["safe_themes"]) == 3


def test_uploaded_image_hidden_until_approved(client_ctx):
    client, _ = client_ctx
    png_bytes = _make_png_bytes((200, 30, 30, 255))

    up = client.post(
        "/api/assets/upload",
        headers={"X-User-Nick": "kirill_s"},
        files={"file": ("hero.png", png_bytes, "image/png")},
    )
    assert up.status_code == 200
    asset_hash = up.json()["hash"]
    assert up.json()["status"] == "pending_review"

    # Автор видит свою картинку, другой игрок видит замену из библиотеки
    author_view = client.get(
        f"/api/assets/{asset_hash}",
        headers={"X-User-Nick": "kirill_s"},
    )
    other_view = client.get(
        f"/api/assets/{asset_hash}",
        headers={"X-User-Nick": "masha_jr"},
    )
    assert author_view.content == png_bytes
    assert other_view.content != png_bytes  # library_default

    # Модератор одобряет файл
    dec = client.post(
        "/api/moderation/decide",
        headers={"X-User-Nick": "mod_1"},
        json={"target_type": "asset", "target_id": asset_hash, "decision": "approved"},
    )
    assert dec.status_code == 200
    assert dec.json()["status"] == "approved"

    # Теперь другой игрок видит одобренный файл
    other_after = client.get(
        f"/api/assets/{asset_hash}",
        headers={"X-User-Nick": "masha_jr"},
    )
    assert other_after.content == png_bytes


def test_server_side_role_checks(client_ctx):
    client, _ = client_ctx
    # Ребёнок не может смотреть очередь модерации или менять родительские лимиты
    q_child = client.get("/api/moderation/queue", headers={"X-User-Nick": "kirill_s"})
    assert q_child.status_code == 403

    lim_child = client.post(
        "/api/parent/limits",
        headers={"X-User-Nick": "kirill_s"},
        json={"child_nick": "masha_jr", "daily_ai_limit": 20, "uploads_allowed": True},
    )
    assert lim_child.status_code == 403

    # Младший ребёнок не может опубликовать без родительского PIN
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "masha_jr"},
        json={"template": "obby", "idea": "Прыжки по облакам"},
    ).json()

    no_pin = client.post(
        "/api/games",
        headers={"X-User-Nick": "masha_jr"},
        json={"manifest": gen["manifest"]},
    )
    assert no_pin.status_code == 403

    with_pin = client.post(
        "/api/games",
        headers={"X-User-Nick": "masha_jr"},
        json={"manifest": gen["manifest"], "parent_pin": "4321"},
    )
    assert with_pin.status_code == 200


def test_schema_export_and_voice_no_audio_saved(client_ctx):
    client, _ = client_ctx
    schema_res = client.get("/api/schema")
    assert schema_res.status_code == 200
    schema = schema_res.json()
    assert "properties" in schema
    assert "template" in schema["properties"]

    voice_res = client.post("/api/studio/voice-mock")
    assert voice_res.status_code == 200
    assert voice_res.json()["audio_saved"] is False
    assert len(voice_res.json()["text"]) > 0


def test_exif_metadata_stripped_on_upload(client_ctx):
    client, _ = client_ctx
    img = Image.new("RGB", (48, 48), (60, 120, 80))
    exif = Image.Exif()
    exif[271] = "SecretCameraGPS"
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())

    up = client.post(
        "/api/assets/upload",
        headers={"X-User-Nick": "kirill_s"},
        files={"file": ("photo.jpg", buf.getvalue(), "image/jpeg")},
    )
    assert up.status_code == 200
    asset_hash = up.json()["hash"]

    stored = client.get(
        f"/api/assets/{asset_hash}",
        headers={"X-User-Nick": "kirill_s"},
    )
    assert b"SecretCameraGPS" not in stored.content


def test_like_increments_counter(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "merge", "idea": "Сборка деталей"},
    ).json()
    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": gen["manifest"]},
    ).json()
    liked = client.post(f"/api/games/{pub['id']}/like")
    assert liked.status_code == 200
    assert liked.json()["likes"] == 2


@pytest.mark.parametrize(
    "template,idea",
    [
        ("clicker", "Зарядка солнечных дронов"),
        ("runner", "Сбор батарей на рельсах"),
        ("match", "Сортировка модулей связи"),
        ("dressup", "Костюм для орбиты"),
        ("builder", "Аванпост в лесу"),
        ("construct", "Платформер с батутами и дронами"),
        ("clinic", "Добрая клиника доктора"),
        ("arcade", "Космический шутер с боссом и уровнями"),
    ],
)
def test_all_new_templates_generate_validate_and_publish(client_ctx, template, idea):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": template, "idea": idea},
    )
    assert gen.status_code == 200
    payload = gen.json()
    assert payload["status"] == "ok"
    assert payload["reachable"] is True
    assert payload["manifest"]["template"] == template

    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": payload["manifest"]},
    )
    assert pub.status_code == 200
    assert pub.json()["status"] == "published"


def test_version_history_and_rollback(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "clicker", "idea": "Зарядка дронов"},
    ).json()
    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": gen["manifest"]},
    ).json()
    gid = pub["id"]
    v1_id = pub["version_id"]

    m2 = dict(gen["manifest"])
    m2["title"] = "Зарядка дронов v2"
    client.put(
        f"/api/games/{gid}/edit",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": m2},
    )

    hist = client.get(f"/api/games/{gid}/versions").json()
    assert len(hist["versions"]) == 2
    assert hist["versions"][0]["version"] == "v2"

    rb = client.post(
        f"/api/games/{gid}/rollback/{v1_id}",
        headers={"X-User-Nick": "kirill_s"},
    )
    assert rb.status_code == 200
    assert rb.json()["version"] == "v1"
    assert rb.json()["manifest"]["title"] == "Зарядка дронов"


def test_report_game_and_parent_link(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "obby", "idea": "Трасса 1"},
    ).json()
    gid = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": gen["manifest"]},
    ).json()["id"]

    rep = client.post(
        f"/api/games/{gid}/report",
        json={"reason": "Непроходимый уровень"},
    )
    assert rep.status_code == 200
    assert rep.json()["status"] == "queued"

    deny = client.post(
        "/api/parent/link",
        headers={"X-User-Nick": "kirill_s"},
        json={"child_nick": "masha_jr", "link_code": "SB-4821"},
    )
    assert deny.status_code == 403

    ok_link = client.post(
        "/api/parent/link",
        headers={"X-User-Nick": "parent_1"},
        json={"child_nick": "masha_jr", "link_code": "SB-4821"},
    )
    assert ok_link.status_code == 200
    assert ok_link.json()["parent_link_code"] == "SB-4821"


def test_full_platform_demo_scenario(client_ctx):
    client, _ = client_ctx
    # Ребёнок A (младший) генерирует игру в «Волшебнике», правит название и публикует с PIN
    g_a = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "masha_jr"},
        json={"template": "quest", "idea": "Космический робот ищет карту"},
    ).json()
    m_a = dict(g_a["manifest"])
    m_a["title"] = "Космический робот (правка)"
    pub_a = client.post(
        "/api/games",
        headers={"X-User-Nick": "masha_jr"},
        json={"manifest": m_a, "parent_pin": "4321"},
    )
    assert pub_a.status_code == 200
    game_a_id = pub_a.json()["id"]

    # Ребёнок B на втором устройстве видит игру в ленте и ставит лайк
    feed_b = client.get("/api/games", headers={"X-User-Nick": "kirill_s"}).json()
    found = next(g for g in feed_b if g["id"] == game_a_id)
    assert found["manifest"]["title"] == "Космический робот (правка)"
    like_res = client.post(f"/api/games/{game_a_id}/like")
    assert like_res.json()["likes"] == 2

    # Ребёнок B собирает свою игру в режиме «Мастер» (кликер)
    g_b = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "clicker", "idea": "Зарядка батарей"},
    ).json()
    pub_b = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": g_b["manifest"]},
    )
    assert pub_b.status_code == 200


def test_senior_mod_curator_admin_roles(client_ctx):
    client, _ = client_ctx

    # Обычный модератор не может менять стоп-лист
    deny_ban = client.post(
        "/api/moderation/banned",
        headers={"X-User-Nick": "mod_1"},
        json={"word": "спойлер"},
    )
    assert deny_ban.status_code == 403

    # Старший модератор добавляет слово, и оно блокируется в студии
    ok_ban = client.post(
        "/api/moderation/banned",
        headers={"X-User-Nick": "senior_mod"},
        json={"word": "секретсайт"},
    )
    assert ok_ban.status_code == 200

    blocked_gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "quest", "idea": "Игра про секретсайт"},
    )
    assert blocked_gen.json()["status"] == "refused"

    # Куратор создаёт подборку
    col = client.post(
        "/api/collections",
        headers={"X-User-Nick": "curator_1"},
        json={"title": "Зимние кликеры", "theme": "winter", "description": "Топ недели", "game_ids": []},
    )
    assert col.status_code == 200
    assert any(c["title"] == "Зимние кликеры" for c in client.get("/api/collections").json()["collections"])

    # Модератор скрывает игру из ленты
    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "manifest": {
                "schema": 1,
                "template": "obby",
                "title": "Игра на скрытие",
                "theme": "space",
                "obby": {"platforms": [[0, 3, 3]], "goal": [2, 2]},
            }
        },
    ).json()
    hide = client.post(
        "/api/moderation/decide",
        headers={"X-User-Nick": "mod_1"},
        json={"target_type": "game", "target_id": pub["id"], "decision": "rejected", "reason": "Тест скрытия"},
    )
    assert hide.status_code == 200
    assert hide.json()["status"] == "hidden"
    assert not any(g["id"] == pub["id"] for g in client.get("/api/games").json())

    # Админ получает обзор без ошибок
    adm = client.get("/api/admin/overview", headers={"X-User-Nick": "admin_1"})
    assert adm.status_code == 200
    assert "logs" in adm.json()
    assert "metrics" in adm.json()


def test_play_completion_and_remix_lineage(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "clicker", "idea": "Базовый кликер"},
    ).json()
    parent_id = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": gen["manifest"]},
    ).json()["id"]

    play_res = client.post(f"/api/games/{parent_id}/play", json={"completed": True})
    assert play_res.status_code == 200
    assert play_res.json()["plays"] == 2
    assert play_res.json()["completions"] == 1

    remix_manifest = dict(gen["manifest"])
    remix_manifest["title"] = "Дочерний ремикс"
    child_id = client.post(
        "/api/games",
        headers={"X-User-Nick": "masha_jr"},
        json={
            "manifest": remix_manifest,
            "parent_pin": "4321",
            "remixed_from_game_id": parent_id,
        },
    ).json()["id"]

    child_lin = client.get(f"/api/games/{child_id}/lineage").json()
    assert child_lin["remixed_from"]["id"] == parent_id

    parent_lin = client.get(f"/api/games/{parent_id}/lineage").json()
    assert len(parent_lin["remixes"]) == 1
    assert parent_lin["remixes"][0]["id"] == child_id


def test_admin_and_moderator_delete_game_and_auth_roles(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "clicker", "idea": "Тестовый кликер для удаления"},
    ).json()
    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": gen["manifest"]},
    ).json()
    game_id = pub["id"]

    # Чужой ребёнок не может удалить игру
    deny_child = client.delete(
        f"/api/games/{game_id}",
        headers={"X-User-Nick": "masha_jr"},
    )
    assert deny_child.status_code == 403

    # Модератор может удалить игру
    del_mod = client.delete(
        f"/api/games/{game_id}",
        headers={"X-User-Nick": "mod_1"},
    )
    assert del_mod.status_code == 200
    assert del_mod.json()["deleted"] is True
    assert not any(g["id"] == game_id for g in client.get("/api/games").json())

    # Новая игра от kirill_s удаляется админом
    pub2 = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": gen["manifest"]},
    ).json()
    del_admin = client.delete(
        f"/api/games/{pub2['id']}",
        headers={"X-User-Nick": "admin_1"},
    )
    assert del_admin.status_code == 200
    assert del_admin.json()["by_role"] == "admin"

    # Логин нового пользователя с ролью и управление ролями из админки
    login_res = client.post(
        "/api/auth/login",
        json={"nickname": "new_helper", "role": "curator"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["role"] == "curator"

    users_res = client.get("/api/admin/users", headers={"X-User-Nick": "admin_1"})
    assert users_res.status_code == 200
    assert any(u["nickname"] == "new_helper" for u in users_res.json()["users"])

    upd_role = client.post(
        "/api/admin/users/role",
        headers={"X-User-Nick": "admin_1"},
        json={"nickname": "new_helper", "role": "moderator"},
    )
    assert upd_role.status_code == 200
    assert upd_role.json()["role"] == "moderator"


def test_call_assistant_endpoint_and_manifest_repair(client_ctx):
    from app.providers.sber import _repair_manifest_payload

    client, _ = client_ctx
    res = client.post(
        "/api/studio/assistant",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "mode": "create",
            "messages": [{"role": "user", "content": "Сделай космический паркур с роботами"}],
            "catalog_summary": [
                {
                    "id": "drone-bunker-lab",
                    "title": "Лаборатория Роботов: Башня",
                    "template": "arcade",
                    "shortHook": "Приключение с роботами",
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["reply"]) > 5
    assert body["ready_to_build"] is False

    # На 3-м сообщении пользователя ассистент завершает уточнения и стартует сборку
    res3 = client.post(
        "/api/studio/assistant",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "mode": "create",
            "messages": [
                {"role": "user", "content": "Сделай космический паркур с роботами"},
                {"role": "assistant", "content": "Какой темп?"},
                {"role": "user", "content": "Быстрый экшен"},
                {"role": "assistant", "content": "Добавить мемы?"},
                {"role": "user", "content": "Да, с мемами!"},
            ],
            "catalog_summary": [],
        },
    )
    assert res3.status_code == 200
    assert res3.json()["ready_to_build"] is True

    # История чата сохраняется в БД и очищается
    hist = client.get(
        "/api/studio/assistant/history?mode=create",
        headers={"X-User-Nick": "kirill_s"},
    )
    assert hist.status_code == 200
    assert len(hist.json()["messages"]) >= 2

    cleared = client.delete(
        "/api/studio/assistant/history?mode=create",
        headers={"X-User-Nick": "kirill_s"},
    )
    assert cleared.status_code == 200
    assert client.get(
        "/api/studio/assistant/history?mode=create",
        headers={"X-User-Nick": "kirill_s"},
    ).json()["messages"] == []

    # Стоп-слово в звонке также блокируется фильтром
    blocked = client.post(
        "/api/studio/assistant",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "mode": "create",
            "messages": [{"role": "user", "content": "Сделай казино с рулеткой"}],
            "catalog_summary": [],
        },
    )
    assert blocked.status_code == 200
    assert blocked.json()["provider"] == "safety"

    # Проверка нормализации JSON от GigaChat со знанием ассетов
    repaired = _repair_manifest_payload(
        {
            "template": "arcade",
            "title": "Галактический патруль",
            "theme": "space",
            "arcade": {
                "mode": "shooter",
                "types": [
                    {
                        "id": "player",
                        "name": "Пилот",
                        "kind": "player",
                        "sprite": "unknown-sprite-name",
                        "w": 36,
                        "h": 36,
                    },
                    {
                        "id": "e1",
                        "name": "Сканер",
                        "kind": "enemy",
                        "sprite": "enemy-drone",
                        "w": 34,
                        "h": 34,
                    },
                ],
                "levels": [
                    {
                        "id": "lvl-1",
                        "name": "Орбита",
                        "width": 900,
                        "height": 540,
                        "bg": "#0F172A",
                        "instances": [
                            {"id": "p1", "type": "player", "x": 100, "y": 300},
                            {"id": "e1", "type": "e1", "x": 600, "y": 300},
                        ],
                    }
                ],
            },
        },
        "arcade",
        "Космос и роботы",
    )
    assert repaired["arcade"]["types"][0]["sprite"] == "hero-shooter"
    assert repaired["arcade"]["types"][1]["sprite"] == "enemy-drone"


def test_custom_js_game_generation_publish_and_safety(client_ctx):
    client, _ = client_ctx
    gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "custom", "idea": "Ночные гонки с дрифтом и нитро"},
    )
    assert gen.status_code == 200
    payload = gen.json()
    assert payload["manifest"]["template"] == "custom"
    assert payload["reachable"] is True
    assert "car-green" in payload["manifest"]["custom"]["code"]

    pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": payload["manifest"]},
    )
    assert pub.status_code == 200

    # Небезопасный сетевой вызов внутри custom-скрипта блокируется на сервере
    bad_manifest = dict(payload["manifest"])
    bad_manifest["custom"] = {
        **bad_manifest["custom"],
        "code": "function update(api){ fetch('https://evil.test'); } function draw(){}",
    }
    bad_pub = client.post(
        "/api/games",
        headers={"X-User-Nick": "kirill_s"},
        json={"manifest": bad_manifest},
    )
    assert bad_pub.status_code == 400

    # Проверка поиска ассетов и текстур по метаданным
    cat_tex = client.get("/api/assets/catalog?q=асфальт&kind=texture")
    assert cat_tex.status_code == 200
    assert any(a["id"] == "tex-asphalt" for a in cat_tex.json()["assets"])

    cat_sport = client.get("/api/assets/catalog?q=футбол")
    assert cat_sport.status_code == 200
    assert cat_sport.json()["total"] >= 1


def test_custom_js_node_smoke_and_space_racing_fallback():
    from app.providers.mock import MockLlmProvider
    from app.providers.sber import _verify_custom_js_in_node

    hallucinated = """
function init(api) {}
function update(api, dt) {
  for (let i = 0; i < api.assets.length; i++) {}
}
function draw(api, ctx) {
  api.drawModel('hero-ship', 100, 100, 40, 40);
}
"""
    ok_bad, err_bad = _verify_custom_js_in_node(hallucinated)
    assert ok_bad is False
    assert "api.assets" in err_bad or "length" in err_bad or "undefined" in err_bad

    # Паттерн из бага F1 Racing Pro (индексация api.keys.ArrowRight[i] и невалидный ассет)
    f1_broken = """
let rivals = [{x: 100, y: 100, speedX: 0}];
function init(api) {}
function update(api, dt) {
  rivals.forEach((r, idx) => { r.speedX += (api.keys.ArrowRight[idx] ? 1 : -1) * dt; });
}
function draw(api, ctx) {
  api.drawModel('car-red', 100, 100, 40, 40);
}
"""
    ok_f1, err_f1 = _verify_custom_js_in_node(f1_broken)
    assert ok_f1 is False
    assert "boolean" in err_f1 or "undefined" in err_f1

    # Примитивная короткая заглушка должна отклоняться проверкой глубины реализации
    stub_short = """
let px = 100;
function init(api) { px = 100; }
function update(api, dt) {
  px += api.axisX() * 200 * dt;
  api.setHud({ score: 1, hp: 5, progress: 10, label: 'ok' });
}
function draw(api, ctx) { api.drawModel('car-green', px, 200, 40, 40); }
"""
    ok_stub, err_stub = _verify_custom_js_in_node(stub_short)
    assert ok_stub is False
    assert "55" in err_stub or "примитив" in err_stub.lower()

    space_manifest = MockLlmProvider().generate_game("custom", "Космические гонки")
    assert space_manifest.template == "custom"
    assert space_manifest.custom is not None
    assert "tex-space-stars" in space_manifest.custom.code
    assert "hero-ship" in space_manifest.custom.code
    ok_good, err_good = _verify_custom_js_in_node(space_manifest.custom.code)
    assert ok_good is True, err_good


def test_engine_v3_primitives_new_assets_and_detail_titles(client_ctx):
    from app.providers.base import synthesize_title_from_details
    from app.providers.sber import _verify_custom_js_in_node

    client, _ = client_ctx
    # Новые текстуры и HD-ассеты доступны через каталог
    cat = client.get("/api/assets/catalog?q=пит-стоп")
    assert cat.status_code == 200
    assert any(a["id"] == "hd-item-wrench" for a in cat.json()["assets"])
    tex = client.get("/api/assets/catalog?q=туманность&kind=texture")
    assert tex.status_code == 200
    assert any(a["id"] == "tex-galaxy-nebula" for a in tex.json()["assets"])

    # Генерация названия на основе деталей идеи, кода и ассетов
    title_f1 = synthesize_title_from_details(
        "Сделай гонки на болидах формулы с пит-стопами и нитро",
        raw_title="Сделай гонки на болидах формулы",
        code="api.drawTexture('tex-asphalt', 0, 0, 800, 480); api.drawModel('hd-item-wrench', 10, 10, 32, 32);",
        assets_used=["hd-vehicle-f1", "hd-item-wrench"],
    )
    assert not title_f1.lower().startswith("сделай")
    assert "Болид" in title_f1 or "Гран-При" in title_f1
    assert "Пит-Стоп" in title_f1

    title_space = synthesize_title_from_details(
        "Придумай оборону космической станции против волн дронов и босса в туманности",
        raw_title="",
        code="api.drawTexture('tex-galaxy-nebula', 0, 0, 800, 480);",
        assets_used=["hd-enemy-uav-strike"],
    )
    assert "Галактика" in title_space
    assert "Дронов" in title_space or "Босса" in title_space

    # Примитивы Engine v3 (drawGrid, drawCircle, drawRing, moveToward, hitCircle, spawnFloatingText)
    v3_lines = [
        "let orb = { x: 200, y: 240, r: 16 }, enemy = { x: 600, y: 240, r: 18 }, score = 0, hp = 5;",
        "let towers = [{ x: 120, y: 120 }, { x: 120, y: 340 }];",
        "function init(api) { orb = { x: 200, y: 240, r: 16 }; enemy = { x: 600, y: 240, r: 18 }; score = 0; hp = 5; }",
        "function update(api, dt) {",
        "  const ax = api.axisX(), ay = api.axisY();",
        "  orb.x = api.clamp(orb.x + ax * 260 * dt, 24, 776);",
        "  orb.y = api.clamp(orb.y + ay * 260 * dt, 24, 456);",
        "  const step = api.moveToward(enemy.x, enemy.y, orb.x, orb.y, 140, dt);",
        "  enemy.x = step.x; enemy.y = step.y;",
        "  const ang = api.angleTo(orb.x, orb.y, api.mouse.x, api.mouse.y);",
        "  if (api.hitCircle(orb.x, orb.y, orb.r, enemy.x, enemy.y, enemy.r)) {",
        "    score += 10; hp -= 1; enemy.x = 700;",
        "    api.emitParticles(orb.x, orb.y, '#38BDF8', 8);",
        "    api.spawnFloatingText('+10', orb.x, orb.y, '#FACC15');",
        "    api.playTone(520, 80, 'triangle');",
        "  }",
        "  api.setHud({ score: score, hp: hp, progress: api.lerp(0, 100, score / 100), label: 'Угол ' + ang.toFixed(1) });",
        "  if (hp <= 0) api.lose(score, 'Попробуй ещё');",
        "  if (score >= 100) api.win(score, 'Победа');",
        "}",
        "function draw(api, ctx) {",
        "  api.drawTexture('tex-circuit-board', 0, 0, 800, 480, 128);",
        "  api.drawGrid(40, 40, 12, 8, 48, 'rgba(255,255,255,0.12)');",
        "  api.drawRect(10, 10, 180, 24, 'rgba(0,0,0,0.5)', 6);",
        "  api.drawLine(orb.x, orb.y, enemy.x, enemy.y, '#4ADE80', 2);",
        "  api.drawCircle(orb.x, orb.y, orb.r, '#21A038', '#FFFFFF', 2);",
        "  api.drawRing(orb.x, orb.y, 26, 0.75, '#38BDF8', 3);",
        "  api.drawPolygon([{x: enemy.x - 14, y: enemy.y}, {x: enemy.x + 14, y: enemy.y - 12}, {x: enemy.x + 14, y: enemy.y + 12}], '#EF4444');",
        "  towers.forEach(t => api.drawModel('hd-fantasy-tower', t.x, t.y, 40, 40));",
        "  api.drawBar(16, 16, 140, 12, hp / 5, '#21A038');",
        "  api.drawText('Энергия', 16, 44, 12, '#FFFFFF');",
        "}",
    ]
    # Дополним комментариями/шагами геймплея до >=55 непустых строк
    extra = "\n".join(f"let waveSlot{i} = {i};" for i in range(28))
    v3_code = extra + "\n" + "\n".join(v3_lines)
    ok_v3, err_v3 = _verify_custom_js_in_node(v3_code)
    assert ok_v3 is True, err_v3

    # Запросы вроде "контерстрайк" должны адаптироваться в 2D вид сверху с прицелом и подбирать бункер/ящики
    from app.providers.mock import MockLlmProvider
    from app.providers.sber import search_assets_for_idea

    cs_matched = search_assets_for_idea("сделай контерстрайк", limit=18)
    assert any(t["id"] == "tex-metal-bunker" for t in cs_matched["textures"])
    assert any(s["id"] == "hd-decor-crate-metal" for s in cs_matched["sprites"])

    cs_manifest = MockLlmProvider().generate_game("custom", "Сделай контерстрайк с видом сверху")
    assert cs_manifest.custom is not None
    assert "api.mouse.x" in cs_manifest.custom.code
    assert "hd-hero-topsoldier" in cs_manifest.custom.code
    assert not cs_manifest.title.lower().startswith("сделай")
    ok_cs, err_cs = _verify_custom_js_in_node(cs_manifest.custom.code)
    assert ok_cs is True, err_cs


def test_per_account_place_achievements(client_ctx):
    client, _ = client_ctx

    # 1. Валидация схемы GameManifest с ситуативными достижениями и action kind='achievement'
    from app.schemas.manifest import ArcadeAction, AchievementDef

    act = ArcadeAction(kind="achievement", achievementId="boss_clear", text="Босс повержен")
    assert act.kind == "achievement"
    assert act.achievement_id == "boss_clear"

    ach = AchievementDef(
        id="boss_clear",
        title="Победитель босса",
        description="Повержен главный дрон",
        trigger="Победа над боссом",
        rewardCoins=25,
    )
    assert ach.reward_coins == 25

    # 2. Вход под двумя отдельными детскими аккаунтами
    res_k = client.post("/api/auth/login", json={"nickname": "kirill_s", "role": "child_senior"})
    res_m = client.post("/api/auth/login", json={"nickname": "masha_jr", "role": "child_senior"})
    coins_k0 = res_k.json()["coins"]
    coins_m0 = res_m.json()["coins"]

    # 3. Кирилл открывает достижение конкретного плейса -> начисляются +25 монет один раз
    unlock1 = client.post(
        "/api/achievements/unlock",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "game_id": "custom-laser-ops",
            "game_title": "Тактический Лазертаг 2D",
            "achievement_id": "ops_first_round",
            "title": "Чистая зачистка",
            "description": "Пройден первый раунд без поражений",
            "reward_coins": 25,
        },
    )
    assert unlock1.status_code == 200
    d1 = unlock1.json()
    assert d1["newly_unlocked"] is True
    assert d1["coins"] == coins_k0 + 25

    # Повторный триггер для Кирилла не начисляет монеты повторно
    unlock_dup = client.post(
        "/api/achievements/unlock",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "game_id": "custom-laser-ops",
            "game_title": "Тактический Лазертаг 2D",
            "achievement_id": "ops_first_round",
            "title": "Чистая зачистка",
            "description": "Пройден первый раунд без поражений",
            "reward_coins": 25,
        },
    )
    assert unlock_dup.status_code == 200
    assert unlock_dup.json()["newly_unlocked"] is False
    assert unlock_dup.json()["coins"] == coins_k0 + 25

    # 4. У Маши достижения остаются полностью пустыми и раздельными от Кирилла
    m_list = client.get("/api/achievements", headers={"X-User-Nick": "masha_jr"}).json()
    assert m_list["user_nick"] == "masha_jr"
    assert m_list["coins"] == coins_m0
    assert m_list["achievements"] == []

    # 5. Маша открывает другое достижение в другом плейсе — списки не смешиваются
    unlock_m = client.post(
        "/api/achievements/unlock",
        headers={"X-User-Nick": "masha_jr"},
        json={
            "game_id": "custom-football-cup",
            "game_title": "Кубок Арены",
            "achievement_id": "foot_goal1",
            "title": "Открытие счёта",
            "description": "Забит первый гол в ворота соперников",
            "reward_coins": 15,
        },
    )
    assert unlock_m.status_code == 200
    assert unlock_m.json()["coins"] == coins_m0 + 15

    k_filtered = client.get(
        "/api/achievements?game_id=custom-laser-ops",
        headers={"X-User-Nick": "kirill_s"},
    ).json()
    assert len(k_filtered["achievements"]) == 1
    assert k_filtered["achievements"][0]["achievement_id"] == "ops_first_round"

    k_other = client.get(
        "/api/achievements?game_id=custom-football-cup",
        headers={"X-User-Nick": "kirill_s"},
    ).json()
    assert k_other["achievements"] == []


def test_sberscript_v52_quality_guards():
    from app.providers.sber import _pick_genre_blueprint, _verify_custom_js_in_node

    # "Неоновый паркур" должен попадать в blueprint паркура, а не комнат Hotline Miami
    bp_parkour = _pick_genre_blueprint("Неоновый паркур как Geometry Dash с прыжками через шипы")
    assert "GEOMETRY DASH" in bp_parkour
    assert "HOTLINE MIAMI" not in bp_parkour

    # В Football и Brawl blueprint'ах не должно быть несуществующего hd-hero-red
    assert "hd-hero-red" not in _pick_genre_blueprint("Футбол 2 на 2 на стадионе")
    assert "hd-hero-red" not in _pick_genre_blueprint("Бравл Старс арена захват кристаллов")

    pad_lines = "\n".join(f"let pad{i} = {i};" for i in range(42))

    # 1. Двойной * dt перед moveAndSlide должен отклоняться
    double_dt_js = pad_lines + """
let p = { x: 100, y: 100, w: 32, h: 32, hp: 5 };
function init(api) {}
function update(api, dt) {
  let dx = api.axisX() * 180 * dt;
  let dy = api.axisY() * 180 * dt;
  api.moveAndSlide(p, dx, dy, [], dt);
  api.setHud({ score: 0, hp: p.hp });
  if (p.hp <= 0) api.lose(0, 'lose');
  if (p.hp > 99) api.win(10, 'win');
}
function draw(api, ctx) {
  api.drawTexture('tex-parquet-floor', 0, 0, 800, 480, 96);
  api.drawModel('hd-hero-hitman', p.x, p.y, 32, 32);
}
"""
    ok_dt, err_dt = _verify_custom_js_in_node(double_dt_js, "хотлайн маями")
    assert ok_dt is False and "двойного dt" in err_dt

    # 2. Несуществующий ID hd-hero-red внутри массива должен отклоняться
    bad_asset_js = double_dt_js.replace("let dx = api.axisX() * 180 * dt;\n  let dy = api.axisY() * 180 * dt;\n  api.moveAndSlide(p, dx, dy, [], dt);", "api.moveAndSlide(p, api.axisX() * 180, api.axisY() * 180, [], dt);").replace("hd-hero-hitman", "hd-hero-red")
    ok_id, err_id = _verify_custom_js_in_node(bad_asset_js, "футбол")
    assert ok_id is False and "hd-hero-red" in err_id

    # 3. Ненормализованный (tx - ex) * speed * dt в Tower Defense должен отклоняться
    bad_td_js = pad_lines + """
let enemies = [{ x: 100, y: 200, pathIdx: 1, speed: 90, hp: 3 }];
function init(api) {}
function update(api, dt) {
  enemies.forEach((e) => { e.x += (700 - e.x) * e.speed * dt; });
  if (api.dist(enemies[0].x, enemies[0].y, 700, 200) < 5) {}
  api.setHud({ score: 100, hp: 10 });
  if (false) api.win(1, 'w');
  if (false) api.lose(0, 'l');
}
function draw(api, ctx) {
  api.drawTexture('tex-grass', 0, 0, 800, 480, 96);
  api.drawBuildPad(200, 100, 46, false, true, 0, 40);
  api.drawBuildPad(360, 100, 46, false, true, 0, 40);
  api.drawModel('hd-enemy-robot-red', enemies[0].x, enemies[0].y, 32, 32);
}
"""
    ok_td, err_td = _verify_custom_js_in_node(bad_td_js, "Tower Defense защита базы башнями")
    assert ok_td is False and ("нормализован" in err_td or "api.moveToward" in err_td)

    # 4. Minecraft с <60 блоками должен отклоняться
    tiny_mc_js = pad_lines + """
let walls = [{ x: 0, y: 160, w: 40, h: 40, id: 'tex-grass' }];
let p = { x: 80, y: 112, w: 28, h: 36, vy: 0, hp: 5 };
function init(api) {}
function update(api, dt) {
  api.moveAndSlide(p, api.axisX() * 160, 120, walls, dt);
  api.setHud({ score: 0, hp: p.hp });
  if (false) api.win(1, 'w');
  if (false) api.lose(0, 'l');
}
function draw(api, ctx) {
  api.drawSkyBackdrop('#0EA5E9', '#BAE6FD');
  api.drawTileMap(walls, 40, {}, false);
  api.drawModel('hd-hero-topsoldier', p.x, p.y, 28, 36);
}
"""
    ok_mc, err_mc = _verify_custom_js_in_node(tiny_mc_js, "Майнкрафт 2D с добычей руды")
    assert ok_mc is False and "60" in err_mc

    # 5. Новые проверки v5.3: worldX -=, setInterval, api.hitTest, splice без continue, телепорт ботов
    ok_wx, err_wx = _verify_custom_js_in_node(pad_lines + "\nlet worldX = 0;\nfunction update(api, dt) { worldX -= 200 * dt; }\nfunction draw(){}", "паркур")
    assert ok_wx is False and "worldX" in err_wx

    ok_iv, err_iv = _verify_custom_js_in_node(pad_lines + "\nfunction init(){ setInterval(()=>{}, 500); }\nfunction update(){}\nfunction draw(){}", "гонки")
    assert ok_iv is False and "setInterval" in err_iv

    ok_ht, err_ht = _verify_custom_js_in_node(pad_lines + "\nfunction update(api){ api.hitTest(0,0,10,10,5,5,10,10); }\nfunction draw(){}", "гонки")
    assert ok_ht is False and "hitTest" in err_ht

    ok_sp, err_sp = _verify_custom_js_in_node(pad_lines + "\nfunction update(api){ for(let g=gems.length-1;g>=0;g--){ if(cond){ gems.splice(g, 1); } if(gems[g].x>0){} } }\nfunction draw(){}", "бравл")
    assert ok_sp is False and "continue" in err_sp

    # Защитный continue после playSound не должен ложно отклоняться (как в drops.splice)
    safe_drops_js = pad_lines + """
let ship = { x: 400, y: 410, hp: 5 }, drops = [{ x: 100, y: 100 }];
function init(api) {}
function update(api, dt) {
  ship.x += api.axisX() * 200 * dt;
  for (let i = drops.length - 1; i >= 0; i--) {
    if (api.hitBox(drops[i], ship)) {
      drops.splice(i, 1);
      api.playSound('pickup');
      continue;
    }
    if (drops[i].y > 510) drops.splice(i, 1);
  }
  api.setHud({ score: 1, hp: ship.hp });
  if (false) api.win(1, 'w');
  if (false) api.lose(0, 'l');
}
function draw(api, ctx) {
  api.drawTexture('tex-space-stars', 0, 0, 800, 480, 240);
  api.drawModel('enemy-drone', 200, 100, 36, 36);
  api.drawModel('hero-ship', ship.x, ship.y, 40, 40);
}
"""
    ok_drops, err_drops = _verify_custom_js_in_node(safe_drops_js, "космос")
    assert ok_drops is True, err_drops

    # !hero.cd и заглушка // TODO должны отклоняться
    ok_cd, err_cd = _verify_custom_js_in_node(pad_lines + "\nfunction update(api){ if(!hero.cd){} }\nfunction draw(){}", "космос")
    assert ok_cd is False and "<= 0" in err_cd

    ok_todo, err_todo = _verify_custom_js_in_node(pad_lines + "\nfunction checkCollisions(){ // Реализуйте здесь }\nfunction update(){}\nfunction draw(){}", "космос")
    assert ok_todo is False and "заглушк" in err_todo.lower()

    ok_fb, err_fb = _verify_custom_js_in_node(pad_lines + "\nfunction update(api, dt){ let dx = ball.x - pl.x; api.moveAndSlide(pl, dx * 100, 0, [], dt); }\nfunction draw(){}", "футбол")
    assert ok_fb is False and "moveToward" in err_fb


def test_v6_world_normalization_bfs_and_sprites():
    from collections import deque
    from app.providers.sber import _validate_and_normalize_world_data, load_assets_catalog

    # Build a 30x18 map with a solid vertical wall splitting column 14
    rows = []
    for r in range(18):
        if r == 0 or r == 17:
            rows.append("#" * 30)
        else:
            row_chars = ["#"] + ["."] * 13 + ["#"] + ["."] * 14 + ["#"]
            rows.append("".join(row_chars))

    raw = {
        "title": "Пыльный Сектор",
        "theme": "desert",
        "floorTex": "nonexistent-tex",
        "playerSprite": "nonexistent-hero",
        "legend": {"#": "tex-sand"},
        "levels": [
            {
                "name": "Dust Sector",
                "grid": rows,
                "playerStart": {"x": 80, "y": 280},
                "exit": {"x": 1080, "y": 280, "sprite": "nonexistent-flag"},
                "enemies": [{"id": "e1", "sprite": "bad-bot", "x": 900, "y": 200, "hp": 3, "speed": 110}],
                "npcs": [{"id": "n1", "name": "Гид", "sprite": "bad-npc", "x": 120, "y": 160, "dialogueId": "missing_node"}],
            }
        ],
        "dialogues": {
            "intro": {
                "speaker": "Командир",
                "portrait": "bad-portrait",
                "text": "Вперед на точку А!",
                "choices": [{"text": "Ок", "next": "does_not_exist", "effects": {"setFlag": "go"}}],
                "next": "missing_next",
            }
        },
    }
    norm = _validate_and_normalize_world_data(raw, "Сделай большую карту Dust 2")
    assert norm["worldWidth"] == 1200
    assert norm["worldHeight"] == 720
    catalog_ids = {str(a["id"]) for a in load_assets_catalog()}
    assert norm["floorTex"] in catalog_ids
    assert norm["playerSprite"] != "nonexistent-hero"
    lvl = norm["levels"][0]
    assert lvl["exit"]["sprite"] == "hd-obj-flag-green"
    assert lvl["enemies"][0]["sprite"] == "hd-enemy-robot-red"
    assert norm["dialogues"]["intro"]["next"] == ""
    assert norm["dialogues"]["intro"]["choices"][0]["next"] == ""

    # BFS reachability from playerStart to exit after corridor carving
    grid = lvl["grid"]
    ts = norm["tileSize"]
    sr, sc = lvl["playerStart"]["y"] // ts, lvl["playerStart"]["x"] // ts
    er, ec = lvl["exit"]["y"] // ts, lvl["exit"]["x"] // ts
    q = deque([(sr, sc)])
    seen = {(sr, sc)}
    reached = False
    while q:
        r, c = q.popleft()
        if (r, c) == (er, ec):
            reached = True
            break
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]) and (nr, nc) not in seen and grid[nr][nc] != "#":
                seen.add((nr, nc))
                q.append((nr, nc))
    assert reached is True


def test_v6_node_harness_world_data_contract():
    from app.providers.sber import _validate_and_normalize_world_data, _verify_custom_js_in_node

    world = _validate_and_normalize_world_data(None, "Сделай КС 2 карта Dust 2 большая с сюжетом")
    pad_lines = "\n".join(f"let _pad{i} = {i};" for i in range(42))

    # Rejects code ignoring api.world when world_data is supplied
    no_world_js = pad_lines + """
let p = { x: 80, y: 120, w: 32, h: 32, hp: 5 };
function init(api) {}
function update(api, dt) {
  p.x += api.axisX() * 180 * dt;
  api.setHud({ score: 0, hp: p.hp });
  if (false) api.win(1, 'w');
  if (false) api.lose(0, 'l');
}
function draw(api, ctx) {
  api.drawTexture('tex-desert-dunes', 0, 0, 800, 480, 128);
  api.drawModel('hd-enemy-robot-red', 300, 200, 34, 34);
  api.drawModel('hd-hero-topsoldier', p.x, p.y, 34, 34);
}
"""
    ok_no, err_no = _verify_custom_js_in_node(no_world_js, "Dust 2", world_data=world)
    assert ok_no is False and "api.world" in err_no

    # Accepts Stage 2 code reading api.world + camera + dialogue hooks
    v6_js = pad_lines + """
let W, lvl, walls = [], enemies = [];
let p = { x: 80, y: 120, w: 32, h: 32, hp: 5, cd: 0 };
function init(api) {
  W = api.world || {};
  lvl = (W.levels && W.levels[0]) || { grid: [], playerStart: { x: 80, y: 120 }, enemies: [] };
  walls = api.parseWallGrid(lvl.grid, W.tileSize || 40, '#CB');
  p.x = lvl.playerStart.x; p.y = lvl.playerStart.y;
  enemies = (lvl.enemies || []).map(e => ({ ...e, w: 34, h: 34, cd: 0 }));
  if (W.dialogues && W.dialogues.intro) api.startDialogue('intro');
}
function update(api, dt) {
  if (api.isDialogueOpen()) return;
  api.moveAndSlide(p, api.axisX() * 200, api.axisY() * 200, walls, dt);
  api.followCamera(p, W.worldWidth || 800, W.worldHeight || 480);
  api.setHud({ score: 10, hp: p.hp });
  if (false) api.win(1, 'w');
  if (false) api.lose(0, 'l');
}
function draw(api, ctx) {
  api.beginWorld();
  api.drawTileMap(lvl.grid, W.tileSize || 40, W.legend || {}, W.floorTex || 'tex-desert-dunes');
  for (const en of enemies) api.drawModel(en.sprite || 'hd-enemy-robot-red', en.x, en.y, 34, 34);
  api.drawModel(W.playerSprite || 'hd-hero-topsoldier', p.x, p.y, 34, 34);
  api.endWorld();
  api.drawMinimap(640, 12, 148, 88, walls, enemies, p, W.worldWidth || 800, W.worldHeight || 480);
}
"""
    ok_v6, err_v6 = _verify_custom_js_in_node(v6_js, "Dust 2", world_data=world)
    assert ok_v6 is True, err_v6


def test_strict_kids_safety_refuses_gore_death_and_uav(client_ctx):
    from app.services.safety import check_strict_kids_safety

    client, _ = client_ctx
    for bad_idea in (
        "Сделай игру про кишки, мясо и смерть",
        "Хоррор с кровью, трупами и расчлененкой",
        "Шутер про ударный БПЛА и оружие",
        "к.и.ш.к.и и с м е р т ь",
        "Пропаганда экстремизма и теракта",
    ):
        gen_res = client.post(
            "/api/studio/generate",
            headers={"X-User-Nick": "kirill_s"},
            json={"template": "custom", "idea": bad_idea},
        )
        assert gen_res.status_code == 200
        assert gen_res.json()["status"] == "refused", f"Should refuse: {bad_idea}"

        call_res = client.post(
            "/api/studio/assistant",
            headers={"X-User-Nick": "kirill_s"},
            json={
                "mode": "create",
                "messages": [{"role": "user", "content": bad_idea}],
                "catalog_summary": [],
            },
        )
        assert call_res.status_code == 200
        body = call_res.json()
        assert body["provider"] == "safety", f"Assistant should refuse: {bad_idea}"
        assert body["ready_to_build"] is False

    # Добрые игровые темы с похожими буквами («экстремальный дрифт», «интерактивный», «отбойник», «сугроб», «сокровища»)
    # не должны ложно блокироваться детским фильтром
    for safe_idea in (
        "дрифт",
        "Экстремальный дрифт с отбойниками и автоматическим ускорением",
        "Интерактивный зимний дрифт по сугробам за сокровищами",
        "Сдвоенная турбо-доставка на сумеречной трассе",
    ):
        ok_safe, reasons = check_strict_kids_safety(safe_idea, extra_banned=["ставки", "оружие"])
        assert ok_safe is True, f"False positive on {safe_idea!r}: {reasons}"

    drift_res = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "masha_jr"},
        json={"template": "custom", "idea": "Экстремальный дрифт на машинках"},
    )
    assert drift_res.status_code == 200
    assert drift_res.json()["status"] == "ok"


def test_no_meteor_fallback_and_voice_edit_custom_endpoint(client_ctx):
    from app.providers.mock import MockLlmProvider
    from app.providers.sber import _build_world_fallback_js, _validate_and_normalize_world_data, _verify_custom_js_in_node

    client, _ = client_ctx
    # 1. MockLlmProvider for non-space prompt must NOT return space asteroid shooter
    mock = MockLlmProvider()
    m_hotline = mock.generate_game("custom", "Сделай игру хотлайн маями")
    assert m_hotline.custom is not None
    assert "enemy-asteroid" not in m_hotline.custom.code
    assert "api.drawTileMap" in m_hotline.custom.code

    # 2. _build_world_fallback_js passes Node verification cleanly with Stage 1 worldData
    wd = _validate_and_normalize_world_data(None, "Сделай игру про рыцаря и замок с диалогами")
    wf_js = _build_world_fallback_js(wd)
    ok_wf, err_wf = _verify_custom_js_in_node(wf_js, "рыцарь", world_data=wd)
    assert ok_wf is True, err_wf

    # 3. POST /api/studio/edit-custom updates an existing JS game & preserves validity
    edit_res = client.post(
        "/api/studio/edit-custom",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "manifest": m_hotline.model_dump(by_alias=True),
            "instruction": "Добавь аптечки и босса-охранника",
        },
    )
    assert edit_res.status_code == 200
    ep = edit_res.json()
    assert ep["status"] == "ok"
    assert "аптечки" in ep["manifest"]["custom"]["description"]

    # 4. Safe assistant edit mode supported
    ed_call = client.post(
        "/api/studio/assistant",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "mode": "edit",
            "messages": [{"role": "user", "content": "Добавь двойной прыжок и щит"}],
            "catalog_summary": [],
        },
    )
    assert ed_call.status_code == 200
    assert ed_call.json()["ready_to_build"] is True


def test_expanded_catalog_500_assets_integrity_and_ai_search(client_ctx):
    import json
    from pathlib import Path
    from app.providers import sber as sber_mod

    sber_mod._ASSETS_CATALOG_CACHE = None
    catalog = sber_mod.load_assets_catalog()
    # Исходных было 243; добавили >500 новых ассетов
    assert len(catalog) >= 743

    repo_root = Path(__file__).resolve().parents[2]
    web_public = repo_root / "web" / "public"
    seen_ids: set[str] = set()
    for item in catalog:
        aid = item["id"]
        assert aid not in seen_ids, f"Duplicate asset id: {aid}"
        seen_ids.add(aid)
        assert item["name"] and item["kind"] in ("sprite", "texture", "meme", "scene", "animation")
        assert item["category"] and isinstance(item["tags"], list) and len(item["tags"]) >= 3
        asset_file = web_public / item["url"].lstrip("/")
        assert asset_file.exists(), f"Missing file for {aid}: {asset_file}"
        assert asset_file.stat().st_size > 0

    # Проверка синхронизации TS-каталога с JSON
    ts_raw = (repo_root / "web" / "src" / "data" / "assetsCatalog.ts").read_text(encoding="utf-8")
    ts_json_str = ts_raw.split("export const ASSETS_CATALOG: CatalogAsset[] = ", 1)[1].rstrip(";\n ")
    ts_items = json.loads(ts_json_str)
    assert len(ts_items) == len(catalog)
    assert [a["id"] for a in ts_items] == [a["id"] for a in catalog]

    # Проверка API поиска и выдачи
    client, _ = client_ctx
    res = client.get("/api/assets/catalog?limit=3000")
    assert res.status_code == 200
    assert res.json()["total"] == len(catalog)
    assert len(res.json()["assets"]) == len(catalog)

    # Проверка выбора нейросетью (search_assets_for_idea) по разным категориям
    for query, expected_prefix in [
        ("Танковый бой с ракетами, снарядами и взрывами", ("hd-veh-tank", "hd-bullet-", "hd-exp-")),
        ("Шутер с автоматом, дробовиком, пистолетом и пулями", ("hd-wpn-", "hd-char-")),
        ("Пиратский корабль в океане с рыбами и пушками", ("hd-veh-pirate", "hd-sea-", "hd-wpn-")),
        ("Полет на биплане и истребителе среди планет", ("hd-veh-plane", "hd-space-planet")),
        ("Майнкрафт шахта с алмазной и золотой рудой", ("tex-vx-ore-",)),
    ]:
        found = sber_mod.search_assets_for_idea(query, limit=24)
        all_ids = [a["id"] for a in found["sprites"]] + [a["id"] for a in found["textures"]]
        for pref in expected_prefix:
            assert any(aid.startswith(pref) for aid in all_ids), f"Missing prefix {pref} for query '{query}': {all_ids}"


def test_big_maps_broken_grid_repair_and_multimode_fallbacks():
    from app.providers.sber import (
        _build_world_fallback_js,
        _extract_json_block,
        _pick_genre_blueprint,
        _repair_manifest_payload,
        _validate_and_normalize_world_data,
        _verify_custom_js_in_node,
        search_assets_for_idea,
    )
    from app.schemas.manifest import GameManifest

    # 1. Поиск ассетов по ролям: нет ложных 4-буквенных совпадений (лодки/рыбы/зелье в герое)
    rpg = search_assets_for_idea("Большая RPG карта подземелья с уровнями, рыцарем и боссом", limit=24)
    hero_ids = [h["id"] for h in rpg["roles"]["heroes"]]
    assert hero_ids and "hd-fantasy-potion" not in hero_ids
    assert all(not hid.startswith("hd-veh-dinghy") for hid in hero_ids)
    assert any(hid in hero_ids for hid in ("hd-hero-knight", "hd-hero-adventurer", "hd-fantasy-wizard"))

    # 2. Ремонт сломанной карты (половина экрана замурована, невалидные спрайты в legend/playerSprite) + сохранение большого мира
    broken_raw = {
        "title": "Неоновый Маям",
        "theme": "neon",
        "viewMode": "topdown",
        "worldWidth": 1440,
        "worldHeight": 880,
        "floorTex": "tex-parquet-floor",
        "legend": {"#": "#F43F5E", "C": "hd-fantasy-robot", "B": "hd-fantasy-ninja", "D": "hd-item-battery"},
        "playerSprite": "hd-fantasy-lightning",
        "levels": [
            {
                "name": "Этаж 1",
                "grid": ["####C#######........" for _ in range(12)],
                "playerStart": {"x": 80, "y": 80},
                "exit": {"x": 1300, "y": 760, "sprite": "hd-fantasy-lightning"},
                "enemies": [{"id": "e1", "sprite": "hd-char-tdzombie1-hold", "x": 600, "y": 400, "hp": 3}],
                "pickups": [{"id": "p1", "sprite": "hd-item-coin-gold", "x": 400, "y": 300, "type": "coin", "value": 20}],
            }
        ],
    }
    norm = _validate_and_normalize_world_data(broken_raw, "Сделай большую карту Hotline Miami с уровнями")
    assert norm["worldWidth"] >= 1440
    assert norm["worldHeight"] >= 880
    assert len(norm["levels"]) >= 2
    assert norm["playerSprite"] != "hd-fantasy-lightning"
    assert norm["legend"]["C"] == "hd-decor-crate-metal"
    assert norm["levels"][0]["exit"]["sprite"] == "hd-obj-flag-green"
    # Сетка перестроена: нет 50% сплошных стен
    grid0 = norm["levels"][0]["grid"]
    assert len(grid0) == norm["worldHeight"] // 40
    assert len(grid0[0]) == norm["worldWidth"] // 40
    inner_walls = sum(1 for r in grid0[1:-1] for c in r[1:-1] if c in ("#", "C", "B"))
    assert inner_walls < (len(grid0) - 2) * (len(grid0[0]) - 2) * 0.4

    # 3. _repair_manifest_payload ограничивает длинные поля под Pydantic GameManifest
    oversized = {
        "schema": 1,
        "template": "custom",
        "title": "Большой Тест",
        "theme": "robots",
        "custom": {
            "description": "Д" * 400,
            "controlsHint": "К" * 300,
            "touchPreset": "arcade",
            "assetsUsed": [f"asset-{i}" for i in range(40)],
            "code": _build_world_fallback_js(norm),
            "worldData": norm,
        },
        "achievements": [
            {"id": f"a{i}", "title": "Дост " * 20, "description": "Опис " * 50, "rewardCoins": 999}
            for i in range(20)
        ],
    }
    repaired = _repair_manifest_payload(oversized, "custom", "Большая карта")
    manifest = GameManifest.model_validate(repaired)
    assert manifest.custom is not None
    assert len(manifest.custom.assets_used) == 24
    assert len(manifest.custom.description) <= 240

    # 4. Жанровые blueprint'ы не должны отключаться при наличии world_data
    bp_race = _pick_genre_blueprint("Гонки Формула 1", world_data={"viewMode": "vertical_road", "worldWidth": 800, "worldHeight": 480, "levels": [{}]})
    assert "VERTICAL" in bp_race.upper() or "ГОНОК" in bp_race.upper()
    assert "aggroRange" not in bp_race

    # 5. stepBullets с перепутанными (walls, targets) должен отклоняться Node-проверкой
    pad = "\n".join(f"let _p{i} = {i};" for i in range(42))
    swapped_js = pad + """
let walls = [], enemies = [{ x: 300, y: 200, w: 32, h: 32, hp: 3 }], bullets = [{ x: 300, y: 200, vx: 100, vy: 0 }];
let p = { x: 80, y: 200, w: 32, h: 32, hp: 5 };
function init(api) { walls = api.parseWallGrid(Array(12).fill('#' + '.'.repeat(18) + '#'), 40, '#'); }
function update(api, dt) {
  p.x += api.axisX() * 150 * dt;
  api.stepBullets(bullets, enemies, walls, dt, () => {});
  api.setHud({ score: 0, hp: p.hp });
  if (false) api.win(1, 'w');
  if (false) api.lose(0, 'l');
}
function draw(api, ctx) {
  api.drawTexture('tex-grass', 0, 0, 800, 480, 96);
  api.drawModel('hd-enemy-robot-red', enemies[0].x, enemies[0].y, 32, 32);
  api.drawModel('hd-hero-blue', p.x, p.y, 32, 32);
}
"""
    ok_swap, err_swap = _verify_custom_js_in_node(swapped_js, "шутер")
    assert ok_swap is False and "stepBullets" in err_swap

    # 6. Мульти-режимный _build_world_fallback_js проходит Node-проверку для всех режимов
    for idea_txt in (
        "Сделай паркур платформер с уровнями",
        "Гонки Формула 1 по трассе",
        "Tower Defense защита башни",
        "Большая карта шутер с боссом и уровнями",
    ):
        wd = _validate_and_normalize_world_data(None, idea_txt)
        js = _build_world_fallback_js(wd)
        ok_m, err_m = _verify_custom_js_in_node(js, idea_txt, world_data=wd)
        assert ok_m is True, f"{idea_txt}: {err_m}"

    # 7. Восстановление оборванного JSON из Stage 1
    truncated = '```json\n{"title": "Сектор 7", "theme": "cyber", "levels": [{"name": "Ур 1"}'
    recovered = _extract_json_block(truncated)
    assert recovered["title"] == "Сектор 7"
    assert len(recovered["levels"]) == 1


def test_adaptive_complexity_models_and_multi_prompt_pipeline():
    import json
    from app.config import Settings
    from app.providers.sber import (
        MODEL_MAX_CHAIN,
        MODEL_PRO_CHAIN,
        SberLlmProvider,
        _build_world_fallback_js,
        _validate_and_normalize_world_data,
        assess_prompt_complexity,
    )

    assert MODEL_MAX_CHAIN[0] == "GigaChat-2-Max"
    assert MODEL_PRO_CHAIN[0] == "GigaChat-2-Pro"

    # 1. Всегда многошаговая генерация (минимум 4 промпта standard, 5 промптов complex)
    c_simple = assess_prompt_complexity("Змейка с яблоками")
    assert c_simple["tier"] == "standard" and c_simple["target_prompts"] == 4

    c_race = assess_prompt_complexity("Быстрая гонка по трассе")
    assert c_race["target_prompts"] in (4, 5)

    c_complex = assess_prompt_complexity(
        "Сделай большую RPG игру по мотивам Dust 2: 3 уровня, сюжетные диалоги с NPC, босс-командир и квесты"
    )
    assert c_complex["tier"] == "complex" and c_complex["target_prompts"] == 5

    # 2. Проверка 4-промптового маршрута (standard) и максимальной модели GigaChat-2-Max на каждом шаге
    provider = SberLlmProvider(Settings(sber_gigachat_credentials="dummy-key"))
    valid_world = _validate_and_normalize_world_data(None, "Большая RPG с уровнями и боссом")
    valid_js = _build_world_fallback_js(valid_world)
    meta_json = json.dumps(
        {
            "schema": 1,
            "template": "custom",
            "title": "Тестовый Квест",
            "theme": "robots",
            "custom": {
                "description": "Полноценная 2D-игра с уровнями.",
                "controlsHint": "WASD — движение, мышь — выстрел",
                "mapDescription": "Большая арена с двумя секторами и выходом.",
                "uiDescription": "HUD: счёт, HP, прогресс и миникарта.",
                "touchPreset": "arcade",
                "assetsUsed": ["hd-hero-topsoldier", "hd-enemy-robot-red"],
            },
        },
        ensure_ascii=False,
    )
    valid_stage2_reply = f"```json\n{meta_json}\n```\n```js\n{valid_js}\n```"

    calls_simple: list[tuple[str, int]] = []

    def fake_simple_chat(messages, temperature=0.45, max_tokens=1600, model="GigaChat"):
        calls_simple.append((model, max_tokens))
        step_idx = len(calls_simple)
        if step_idx == 1:
            return '```json\n{"title":"Змейка Неон","viewMode":"topdown","mapStyle":"rooms","theme":"cyber"}\n```'
        if step_idx == 2:
            return f"```json\n{json.dumps(valid_world, ensure_ascii=False)}\n```"
        return valid_stage2_reply

    provider._chat_completion = fake_simple_chat  # type: ignore[method-assign]
    m_simple = provider.generate_game("custom", "Змейка с яблоками")
    assert m_simple.template == "custom" and m_simple.custom is not None
    assert len(calls_simple) == 4
    assert provider.last_pipeline_meta["tier"] == "standard"
    assert provider.last_pipeline_meta["prompts_sent"] == 4
    assert all(m == "GigaChat-2-Max" for m, _ in calls_simple)

    # 3. Проверка 5-промптового маршрута (сложный запрос) + QA-полировка + везде GigaChat-2-Max
    calls_complex: list[str] = []

    def fake_complex_chat(messages, temperature=0.45, max_tokens=1600, model="GigaChat"):
        calls_complex.append(model)
        step = len(calls_complex)
        if step == 1:
            return '```json\n{"title":"Хроники Сектора","viewMode":"topdown","mapStyle":"dust2","theme":"desert","worldWidth":1440,"worldHeight":880,"levelCount":3,"bossConcept":"Страж Dust"}\n```'
        if step == 2:
            return f"```json\n{json.dumps(valid_world, ensure_ascii=False)}\n```"
        if step == 3:
            extra = {
                "extraLevels": [
                    {
                        "name": "Сектор 3: Цитадель",
                        "mapStyle": "rooms",
                        "playerStart": {"x": 80, "y": 400},
                        "exit": {"x": 1300, "y": 400, "sprite": "hd-obj-flag-green"},
                        "enemies": [{"id": "e3", "sprite": "hd-enemy-robot-red", "x": 800, "y": 400, "hp": 6, "speed": 140}],
                        "boss": {"sprite": "boss-mech", "name": "Архонт", "x": 1160, "y": 420, "hp": 24, "speed": 100},
                    }
                ],
                "quests": [{"id": "q_cit", "title": "Прорваться в Цитадель", "goalFlag": "level_clear"}],
            }
            return f"```json\n{json.dumps(extra, ensure_ascii=False)}\n```"
        if step == 4:
            return valid_stage2_reply
        # Шаг 5 (QA): имитируем ошибку отполированной версии — проверяем, что шаг 4 не сломается!
        return "```json\n{\"title\":\"Хроники Сектора\"}\n```\n```js\nlet broken = ;\n```"

    provider._chat_completion = fake_complex_chat  # type: ignore[method-assign]
    m_complex = provider.generate_game(
        "custom",
        "Сделай большую RPG игру по мотивам Dust 2: 3 уровня, сюжет с диалогами, босс и квесты",
    )
    assert m_complex.template == "custom" and m_complex.custom is not None
    assert len(calls_complex) == 5
    assert provider.last_pipeline_meta["tier"] == "complex"
    assert provider.last_pipeline_meta["prompts_sent"] == 5
    assert provider.last_pipeline_meta["steps"] == [
        "p1_gdd_planner",
        "p2_world_architect",
        "p3_level_story_expander",
        "p4_lead_coder",
        "p5_qa_polisher",
    ]
    assert calls_complex == ["GigaChat-2-Max"] * 5
    assert m_complex.custom.world_data is not None
    assert len(m_complex.custom.world_data["levels"]) == 3
    assert m_complex.custom.code == valid_js


def test_3d_assets_catalog_and_all_6_genres_generation_and_publish(client_ctx):
    from pathlib import Path
    from app.providers.world3d_builder import load_3d_assets_catalog

    client, _ = client_ctx
    models = load_3d_assets_catalog()
    assert len(models) >= 55

    repo_root = Path(__file__).resolve().parents[2]
    models_dir = repo_root / "web" / "public" / "assets" / "models3d"
    valid_ids = set()
    for m in models:
        valid_ids.add(m["id"])
        glb_file = models_dir / f"{m['id']}.glb"
        assert glb_file.exists() and glb_file.stat().st_size > 1000

    # Проверяем /api/assets/catalog?kind=model3d
    cat_res = client.get("/api/assets/catalog?kind=model3d&limit=100")
    assert cat_res.status_code == 200
    assert cat_res.json()["total"] == len(models)

    genre_prompts = [
        ("obby3d", "3д космический паркур с батутами"),
        ("racing3d", "3д гонки на болидах с нитро"),
        ("shooter3d", "3д шутер лазертаг на арене от первого лица"),
        ("craft3d", "3д майнкрафт шахта с алмазами"),
        ("space3d", "3д космолет против астероидов и нло"),
        ("runner3d", "3д раннер по трем полосам"),
    ]
    for expected_genre, prompt in genre_prompts:
        gen = client.post(
            "/api/studio/generate",
            headers={"X-User-Nick": "kirill_s"},
            json={"template": "game3d", "idea": prompt},
        )
        assert gen.status_code == 200
        body = gen.json()
        assert body["status"] == "ok"
        assert body["reachable"] is True
        manifest = body["manifest"]
        assert manifest["template"] == "game3d"
        w3 = manifest["world3d"]
        assert w3["genre"] == expected_genre
        assert w3["heroModel"] in valid_ids

        pub = client.post(
            "/api/games",
            headers={"X-User-Nick": "kirill_s"},
            json={"manifest": manifest},
        )
        assert pub.status_code == 200


def test_3d_autodetect_voice_edit_assistant_and_sber_pipeline(client_ctx):
    import json
    from app.config import Settings
    from app.providers.sber import SberLlmProvider

    client, _ = client_ctx

    # 1. Автоопределение 3D даже при template="custom"
    auto_gen = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "custom", "idea": "Сделай 3Д гонки на спорткарах по городу"},
    )
    assert auto_gen.status_code == 200
    manifest_3d = auto_gen.json()["manifest"]
    assert manifest_3d["template"] == "game3d"
    assert manifest_3d["world3d"]["genre"] == "racing3d"

    # 2. Голосовая/текстовая правка 3D-игры через /api/studio/edit-custom
    edit_res = client.post(
        "/api/studio/edit-custom",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "manifest": manifest_3d,
            "instruction": "Сделай зимнюю карту со снегом, добавь босса и кристаллы",
        },
    )
    assert edit_res.status_code == 200
    edited = edit_res.json()["manifest"]
    assert edited["template"] == "game3d"
    assert edited["world3d"]["skyPreset"] == "winter"
    assert any(e.get("boss") for e in edited["world3d"]["enemies"])

    # 3. Ассистент звонка возвращает template_hint='game3d' для 3D-запросов
    asst_res = client.post(
        "/api/studio/assistant",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "mode": "create",
            "messages": [{"role": "user", "content": "Хочу 3D паркур в космосе"}],
            "catalog_summary": [],
        },
    )
    assert asst_res.status_code == 200
    assert asst_res.json()["template_hint"] == "game3d"

    # 4. Проверяем 4-шаговый AI-пайплайн SberLlmProvider (GigaChat-2-Max) + генерацию code3d и Node.js верификацию
    from app.providers.sber import SberModerationProvider, _verify_3d_js_in_node, _verify_custom_js_in_node
    from app.providers.world3d_builder import build_world3d_for_idea
    from app.services.safety import verify_game_reachability

    provider = SberLlmProvider(Settings(sber_gigachat_credentials="test-cred"))
    ai_calls = []
    drift_w3 = build_world3d_for_idea("Сделай 3D дрифт бочком по ночной кольцевой трассе")
    sample_code3d = drift_w3["code3d"]

    def fake_3d_chat(messages, temperature=0.3, max_tokens=2000, model="GigaChat-2"):
        ai_calls.append(model)
        step = len(ai_calls)
        if step == 1:
            return '```json\n{"title":"Ночной 3D Дрифт","genre":"racing3d","skyPreset":"night","coreLoop":"Занос боком с ручником","mapDescription":"Замкнутый трек","uiDescription":"Очки дрифта и нитро"}\n```'
        if step == 2:
            payload = {
                "schema": 1,
                "template": "game3d",
                "title": "Орбитальный 3D Дрифт",
                "theme": "space",
                "world3d": {
                    "genre": "obby3d",
                    "subtitle": "Дрифтуй по орбитальной трассе",
                    "skyPreset": "space",
                    "groundTexture": "tex-space-deep-blue",
                    "wallTexture": "tex-metal-bunker",
                    "heroModel": "m3d-hero-astronaut",
                    "enemyModel": "m3d-enemy-alien",
                    "collectibleModel": "m3d-star",
                    "goalModel": "m3d-flag",
                    "platforms": [
                        {"x": 0, "y": 0, "z": 0, "w": 6, "h": 1, "d": 6, "kind": "solid"},
                        {"x": 0, "y": 3, "z": -15, "w": 6, "h": 1, "d": 6, "kind": "goal"},
                    ],
                    "collectibles": [],
                    "enemies": [],
                    "obstacles": [],
                    "dialogues": [{"trigger": "start", "speaker": "ИИ", "text": "Вперёд в 3D!"}],
                },
            }
            return f"```json\n{json.dumps(payload, ensure_ascii=False)}\n```"
        meta_3d = {
            "title": "Ночной 3D Дрифт Боком",
            "subtitle": "Занос боком на кольцевой 3D трассе",
            "controlsHint": "W/S — газ, A/D — руль, Space — ручник, Shift — нитро",
            "mapDescription": "Замкнутый кольцевой трек из 7 поворотов с поребриками и соперниками.",
            "uiDescription": "Счёт, комбо дрифта, нитро, HP и миникарта.",
            "theme": "robots",
        }
        return f"```json\n{json.dumps(meta_3d, ensure_ascii=False)}\n```\n```js\n{sample_code3d}\n```"

    provider._chat_completion = fake_3d_chat  # type: ignore[method-assign]
    m_ai_3d = provider.generate_game(
        "game3d",
        "Сделай 3D космический дрифт с астронавтом",
    )
    assert m_ai_3d.template == "game3d" and m_ai_3d.world3d is not None
    assert m_ai_3d.world3d.hero_model == "m3d-hero-astronaut"
    assert m_ai_3d.world3d.code3d is not None and "createTrackMesh" in m_ai_3d.world3d.code3d
    assert m_ai_3d.world3d.map_description is not None
    assert m_ai_3d.world3d.ui_description is not None
    assert len(ai_calls) == 4
    assert all(m == "GigaChat-2-Max" for m in ai_calls)
    assert provider.last_pipeline_meta["tier"] == "3d"

    # 5. Прямая проверка 2D дрифта (НЕ вертикальная прямая дорога) и Node.js проверка 3D code3d
    gen_drift_2d = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "custom", "idea": "дрифт бочком 2д"},
    )
    assert gen_drift_2d.status_code == 200
    drift_2d_code = gen_drift_2d.json()["manifest"]["custom"]["code"]
    assert "TRACK_PTS" in drift_2d_code and "drawRoadScene" not in drift_2d_code
    ok_d2, err_d2 = _verify_custom_js_in_node(drift_2d_code, "дрифт бочком 2д")
    assert ok_d2 is True, err_d2

    ok_d3, err_d3 = _verify_3d_js_in_node(sample_code3d, "3д дрифт")
    assert ok_d3 is True, err_d3

    # Проверка блокировки небезопасного code3d в verify_game_reachability и SberModerationProvider
    bad_3d_manifest = m_ai_3d.model_copy(
        update={"world3d": m_ai_3d.world3d.model_copy(update={"code3d": "function init(){ fetch('https://x.test'); } function update(){}"})}
    )
    ok_safe_3d, _ = verify_game_reachability(bad_3d_manifest)
    assert ok_safe_3d is False

    mod = SberModerationProvider(Settings())
    assert mod.check_text("Весёлый 3D дрифт").verdict == "ok"
    assert mod.check_text("онлайн казино ставки").verdict == "block"


def test_standardized_orientations_and_animations_integrity():
    import json
    import struct
    from pathlib import Path
    from PIL import Image
    from app.providers.sber import search_assets_for_idea
    from app.providers.world3d_builder import search_3d_assets_for_idea

    repo_root = Path(__file__).resolve().parents[2]
    assets_dir = repo_root / "web" / "public" / "assets"

    # 1. Проверка 2D-каталога: >1100 ассетов, 30+ анимационных последовательностей, 150+ текстур
    a2d = json.loads((repo_root / "api" / "app" / "data" / "assets_catalog.json").read_text(encoding="utf-8"))
    items_2d = a2d["assets"]
    assert len(items_2d) >= 1100
    anims_2d = [x for x in items_2d if x.get("kind") == "animation"]
    texs_2d = [x for x in items_2d if x.get("kind") == "texture"]
    assert len(anims_2d) >= 30
    assert len(texs_2d) >= 150

    by_id_2d = {x["id"]: x for x in items_2d}
    for anim in anims_2d:
        assert len(anim.get("frames") or []) >= 1
        assert (anim.get("fps") or 0) >= 1
        for fid in anim["frames"]:
            assert fid in by_id_2d, f"Missing animation frame {fid}"

    # 2. Все направленные спрайты на диске стандартизированы (SberOrient=RIGHT+X) и читаются как валидный PNG
    sample_dir_ids = [
        "hd-hero-car-red",
        "hd-hero-ship-green",
        "hd-enemy-ship-red",
        "hd-vehicle-police",
        "hd-vehicle-ambulance",
        "hd-pirate-ship-1",
        "hd-veh-pirate-galleon-black",
        "hd-veh-pxship-00",
        "hd-bullet-laser-green",
        "hd-wpn-tankturret-green",
    ]
    for sid in sample_dir_ids:
        fpath = assets_dir / "hd" / f"{sid}.png"
        assert fpath.exists(), f"Missing sprite {fpath}"
        with Image.open(fpath) as im:
            assert im.info.get("SberOrient") == "RIGHT+X", f"Sprite {sid} missing RIGHT+X tag"
            assert im.width > 0 and im.height > 0

    # 3. Проверка 3D-каталога: >=400 GLB, >=100 с анимациями, валидный бинарный glTF2 заголовок и forwardYaw
    m3d = json.loads((repo_root / "api" / "app" / "data" / "models3d_catalog.json").read_text(encoding="utf-8"))
    models_3d = m3d["models"]
    assert len(models_3d) >= 400
    anim_3d = [m for m in models_3d if m.get("animations")]
    assert len(anim_3d) >= 100

    by_id_3d = {m["id"]: m for m in models_3d}
    assert abs(float(by_id_3d["m3d-anim-soldier"].get("forwardYaw", 0)) - 3.141593) < 0.01
    assert abs(float(by_id_3d["m3d-hero-astronaut"].get("forwardYaw", 0)) - 3.141593) < 0.01
    assert abs(float(by_id_3d["m3d-q-tank-tank"].get("forwardYaw", 0)) - 3.141593) < 0.01
    assert abs(float(by_id_3d["m3d-q-modular-sci-fi-guns-ar-1"].get("forwardYaw", 0)) + 1.570796) < 0.01

    for m in models_3d:
        gpath = repo_root / "web" / "public" / m["url"].lstrip("/")
        assert gpath.exists(), f"Missing GLB {gpath}"
        with open(gpath, "rb") as gf:
            hdr = gf.read(20)
            assert hdr[:4] == b"glTF", f"Invalid GLB magic in {m['id']}"
            clen, _ = struct.unpack("<II", hdr[12:20])
            assert clen > 20

    # 4. Поиск ИИ находит новые анимированные паки по запросам динозавры / мехи / космос / взрыв
    res_2d = search_assets_for_idea("2д платформер с роботом и взрывом в подземелье", limit=24)
    assert len(res_2d["sprites"]) > 0 and len(res_2d["textures"]) > 0
    res_3d = search_3d_assets_for_idea("3д битва с динозаврами и мехами")
    all_found_3d = [it["id"] for lst in res_3d["roles"].values() for it in lst]
    assert any("dino" in x or "trex" in x or "mech" in x for x in all_found_3d)


def test_vector_asset_search_witcher_vs_cs2(client_ctx):
    client, _ = client_ctx
    from app.providers.sber import search_assets_for_idea
    from app.providers.world3d_builder import search_3d_assets_for_idea
    from app.services.asset_vectors import build_vector_index

    idx = build_vector_index(save=True)
    assert idx["count"] >= 1700

    # 1. Ведьмак / ближний бой: в топе мечи/клейморы/орки/зелья/слэши, НИКАКИХ пулемётов и огнестрела
    w3 = search_3d_assets_for_idea("сделай 3д игру по ведьмаку")
    weapons_3d = [x["id"] for x in w3["roles"]["weapon"]]
    heroes_3d = [x["id"] for x in w3["roles"]["hero"]]
    items_3d = [x["id"] for x in w3["roles"]["item"]]
    assert any("sword" in x or "claymore" in x or "spear" in x for x in weapons_3d)
    assert not any(any(bad in x for bad in ("gun", "rifle", "pistol", "sniper", "blaster", "grenade", "ammo")) for x in weapons_3d)
    assert "m3d-ammo-box" not in items_3d
    assert any("knight" in x for x in heroes_3d)

    w2 = search_assets_for_idea("сделай игру по ведьмаку", limit=16)
    w2_ids = [x["id"] for x in w2["sprites"]] + [x["id"] for x in w2["roles"]["weapons_fx"]]
    assert any("sword" in x or "dagger" in x or "slash" in x or "potion" in x for x in w2_ids)
    assert not any("clinic" in x or "gun" in x for x in w2_ids)

    # 2. CS2 / современный шутер: огнестрел, гранаты, солдат, ящики
    cs_res = client.get("/api/assets/search", params={"q": "кс2 от первого лица даст 2", "scope": "3d", "limit": 20})
    assert cs_res.status_code == 200
    cs_ids = [r["id"] for r in cs_res.json()["results"]]
    assert any("gun" in x or "grenade" in x or "soldier" in x for x in cs_ids)


def test_password_auth_register_and_login(client_ctx):
    client, _ = client_ctx

    # 1. Без авторизации нет доступа к генерации, ассистенту, правкам и публикации
    assert (
        client.post(
            "/api/studio/generate",
            json={"template": "quest", "idea": "Космический робот"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/studio/assistant",
            json={"mode": "create", "messages": [{"role": "user", "content": "Привет"}], "catalog_summary": []},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/games",
            json={
                "manifest": {
                    "schema": 1,
                    "template": "obby",
                    "title": "Гостевая игра",
                    "theme": "space",
                    "obby": {"platforms": [[0, 3, 3]], "goal": [2, 2]},
                }
            },
        ).status_code
        == 401
    )

    # 2. Регистрация ребёнка БЕЗ родителя запрещена (403)
    no_parent = client.post(
        "/api/auth/register",
        json={"nickname": "kid_solo", "password": "secret99", "role": "child_junior"},
    )
    assert no_parent.status_code == 403

    # 3. Регистрация родителя
    reg_parent = client.post(
        "/api/auth/register",
        json={"nickname": "mama_elena", "password": "parentpass", "role": "parent", "pin": "5678"},
    )
    assert reg_parent.status_code == 200
    parent_token = reg_parent.json()["token"]

    # 4. Регистрация ребёнка через подтверждение существующего родителя
    reg = client.post(
        "/api/auth/register",
        json={
            "nickname": "kid_alex",
            "password": "secret99",
            "role": "child_junior",
            "parent_nickname": "mama_elena",
            "parent_password": "parentpass",
        },
    )
    assert reg.status_code == 200
    reg_body = reg.json()
    assert reg_body["nickname"] == "kid_alex"
    assert reg_body["role"] == "child_junior"
    assert reg_body["parent_nick"] == "mama_elena"
    assert isinstance(reg_body.get("token"), str) and len(reg_body["token"]) > 10

    # 5. Регистрация второго ребёнка из кабинета родителя
    reg_child2 = client.post(
        "/api/parent/register-child",
        headers={"Authorization": f"Bearer {parent_token}"},
        json={"child_nickname": "kid_olya", "child_password": "olya1234", "child_role": "child_senior"},
    )
    assert reg_child2.status_code == 200
    assert reg_child2.json()["parent_nick"] == "mama_elena"

    children_list = client.get(
        "/api/parent/children",
        headers={"Authorization": f"Bearer {parent_token}"},
    )
    assert children_list.status_code == 200
    child_nicks = {c["nickname"] for c in children_list.json()["children"]}
    assert {"kid_alex", "kid_olya"}.issubset(child_nicks)

    # 6. Одновременная регистрация родителя и ребёнка
    combo = client.post(
        "/api/auth/register",
        json={
            "nickname": "kid_tim",
            "password": "timpass",
            "role": "child_junior",
            "new_parent_nickname": "papa_igor",
            "new_parent_password": "igorpass",
            "new_parent_pin": "2468",
        },
    )
    assert combo.status_code == 200
    assert combo.json()["parent_nick"] == "papa_igor"

    # Повторная регистрация с тем же логином отклоняется (409)
    dup = client.post(
        "/api/auth/register",
        json={
            "nickname": "kid_alex",
            "password": "other_pw",
            "role": "child_junior",
            "parent_nickname": "mama_elena",
            "parent_password": "parentpass",
        },
    )
    assert dup.status_code == 409

    # Неверный пароль при входе отклоняется (401)
    bad_login = client.post(
        "/api/auth/login",
        json={"nickname": "kid_alex", "password": "wrong_password"},
    )
    assert bad_login.status_code == 401

    # Вход с верным паролем возвращает токен и профиль
    ok_login = client.post(
        "/api/auth/login",
        json={"nickname": "kid_alex", "password": "secret99"},
    )
    assert ok_login.status_code == 200
    token = ok_login.json()["token"]
    assert ok_login.json()["nickname"] == "kid_alex"

    # Проверка авторизованного /api/auth/me и генерации по Bearer-токену
    me_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["nickname"] == "kid_alex"
    assert me_res.json()["role"] == "child_junior"

    gen_authed = client.post(
        "/api/studio/generate",
        headers={"Authorization": f"Bearer {token}"},
        json={"template": "obby", "idea": "Прыжки по звёздам"},
    )
    assert gen_authed.status_code == 200
    assert gen_authed.json()["status"] == "ok"


def test_admin_token_limits_for_users(client_ctx):
    client, _ = client_ctx

    # Не-админ не может менять лимиты токенов
    deny = client.post(
        "/api/admin/users/limits",
        headers={"X-User-Nick": "kirill_s"},
        json={"nickname": "kirill_s", "daily_token_limit": 99999},
    )
    assert deny.status_code == 403

    # Админ ставит пользователю лимит 900 токенов/день
    set_lim = client.post(
        "/api/admin/users/limits",
        headers={"X-User-Nick": "admin_1"},
        json={"nickname": "kirill_s", "daily_token_limit": 900, "daily_ai_limit": 10},
    )
    assert set_lim.status_code == 200
    assert set_lim.json()["daily_token_limit"] == 900

    # Первая генерация расходует >= 900 токенов
    gen1 = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "obby", "idea": "Космический паркур"},
    )
    assert gen1.status_code == 200
    assert gen1.json()["daily_token_used"] > 0

    # Вторая генерация при исчерпанном лимите токенов блокируется (429)
    gen2 = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "obby", "idea": "Паркур по облакам"},
    )
    assert gen2.status_code == 429

    # Админ увеличивает лимит и сбрасывает расход -> снова работает
    reset_lim = client.post(
        "/api/admin/users/limits",
        headers={"X-User-Nick": "admin_1"},
        json={"nickname": "kirill_s", "daily_token_limit": 20000, "reset_usage": True},
    )
    assert reset_lim.status_code == 200
    assert reset_lim.json()["daily_token_used"] == 0

    gen3 = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "obby", "idea": "Паркур по облакам"},
    )
    assert gen3.status_code == 200

    # Глобальные настройки токенов в админке
    adm_set = client.post(
        "/api/admin/settings",
        headers={"X-User-Nick": "admin_1"},
        json={
            "mock_failure_rate": 0.0,
            "daily_ai_limit": 15,
            "default_daily_token_limit": 30000,
            "max_tokens_per_request": 4000,
            "apply_token_limit_to_all": True,
        },
    )
    assert adm_set.status_code == 200
    assert adm_set.json()["default_daily_token_limit"] == 30000
    assert adm_set.json()["max_tokens_per_request"] == 4000

    users = client.get("/api/admin/users", headers={"X-User-Nick": "admin_1"}).json()["users"]
    assert all(u["daily_token_limit"] == 30000 for u in users)


def test_shop_subscriptions_increase_token_limit(client_ctx):
    client, _ = client_ctx

    plans_res = client.get("/api/shop/plans")
    assert plans_res.status_code == 200
    plans = {p["id"]: p for p in plans_res.json()["plans"]}
    assert plans["free"]["daily_token_limit"] < plans["plus"]["daily_token_limit"] < plans["pro"]["daily_token_limit"]

    # Гость не может оформить подписку
    assert client.post("/api/shop/subscribe", json={"tier": "plus"}).status_code == 401

    # Ребёнку для оплаты демо-картой требуется PIN родителя
    no_pin = client.post(
        "/api/shop/subscribe",
        headers={"X-User-Nick": "masha_jr"},
        json={"tier": "plus", "payment_method": "demo_card"},
    )
    assert no_pin.status_code == 403

    # С верным PIN оформляется подписка Плюс: лимит токенов вырастает до 75 000 + бонус монет
    ok_plus = client.post(
        "/api/shop/subscribe",
        headers={"X-User-Nick": "masha_jr"},
        json={"tier": "plus", "payment_method": "demo_card", "parent_pin": "4321"},
    )
    assert ok_plus.status_code == 200
    assert ok_plus.json()["user"]["subscription_tier"] == "plus"
    assert ok_plus.json()["user"]["daily_token_limit"] == 75000
    assert ok_plus.json()["user"]["coins"] >= 450

    # Переход на Pro за сберкоины (300 монет) увеличивает лимит токенов до 200 000
    ok_pro = client.post(
        "/api/shop/subscribe",
        headers={"X-User-Nick": "masha_jr"},
        json={"tier": "pro", "payment_method": "coins"},
    )
    assert ok_pro.status_code == 200
    assert ok_pro.json()["user"]["subscription_tier"] == "pro"
    assert ok_pro.json()["user"]["daily_token_limit"] == 200000

















