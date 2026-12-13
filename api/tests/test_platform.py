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
from app.main import app
from app.routers.platform import get_settings, get_storage
from app.services.safety import verify_game_reachability
from app.schemas.manifest import GameManifest
from app.storage.files import LocalHashStorage


@pytest.fixture()
def client_ctx(tmp_path: Path):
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
        json={
            "mode": "create",
            "messages": [{"role": "user", "content": "Сделай шутер про БПЛА"}],
            "catalog_summary": [
                {
                    "id": "drone-bunker-lab",
                    "title": "Лаборатория БПЛА",
                    "template": "arcade",
                    "shortHook": "Бой с дронами",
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
                {"role": "user", "content": "Сделай шутер про БПЛА"},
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
                        "name": "БПЛА",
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
        "Космос БПЛА",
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


def test_zero_refusal_for_combat_shooter_and_assistant(client_ctx):
    client, _ = client_ctx
    gen_res = client.post(
        "/api/studio/generate",
        headers={"X-User-Nick": "kirill_s"},
        json={"template": "custom", "idea": "Сделай контерстрайк с оружием, автоматами и кровью"},
    )
    assert gen_res.status_code == 200
    assert gen_res.json()["status"] == "ok"

    call_res = client.post(
        "/api/studio/assistant",
        headers={"X-User-Nick": "kirill_s"},
        json={
            "mode": "create",
            "messages": [{"role": "user", "content": "Сделай шутер с оружием как CS2 Dust 2"}],
            "catalog_summary": [],
        },
    )
    assert call_res.status_code == 200
    body = call_res.json()
    assert body["provider"] != "safety"
    assert body["quick_replies"] == []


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









