"""Seed a repeatable canvas walkthrough in the local experience database."""

from __future__ import annotations

import asyncio
import os
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile

from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[2]
EMAIL = "canvas-demo@zhitu.test"
PASSWORD = "CanvasDemo2026!"
OWNER_ID = uuid5(NAMESPACE_URL, "zhitu.local/canvas-demo")
SPACE_NAME = "画布验收 · 山野观察计划"
WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def word_sample() -> bytes:
    """Build a valid, single-page DOCX fixture without extra dependencies."""
    ET.register_namespace("w", WORD_NS)
    document = ET.Element(f"{{{WORD_NS}}}document")
    body = ET.SubElement(document, f"{{{WORD_NS}}}body")
    for index, line in enumerate((
        "山野观察记录",
        "示例附件，用于验证成长空间的 Word 文件下载和关联。",
        "观察内容",
        "记录路线、停留点、天气和现场照片。将相片与对应笔记相连。",
        "回看与整理",
        "将行动项归入执行计划，再进入现场记录子空间补充细节。",
    )):
        paragraph = ET.SubElement(body, f"{{{WORD_NS}}}p")
        run = ET.SubElement(paragraph, f"{{{WORD_NS}}}r")
        properties = ET.SubElement(run, f"{{{WORD_NS}}}rPr")
        size = "36" if index == 0 else "28" if index in {2, 4} else "24"
        ET.SubElement(properties, f"{{{WORD_NS}}}sz", {f"{{{WORD_NS}}}val": size})
        if index in {0, 2, 4}:
            ET.SubElement(properties, f"{{{WORD_NS}}}b")
        ET.SubElement(run, f"{{{WORD_NS}}}t").text = line
    output = BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as package:
        package.writestr("[Content_Types].xml", (
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Override PartName="/word/document.xml" ContentType="'
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
        ))
        package.writestr("_rels/.rels", (
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/officeDocument" Target="word/document.xml"/></Relationships>'
        ))
        package.writestr("word/document.xml", ET.tostring(document, encoding="utf-8", xml_declaration=True))
    return output.getvalue()


async def seed() -> str:
    from backend.core.security import hash_password
    from backend.db.models import (
        Asset,
        Canvas,
        CanvasContent,
        CanvasEdge,
        CanvasNode,
        GrowthSpace,
        User,
    )
    from backend.db.session import SessionLocal, engine
    from backend.services import asset_service

    written = []
    try:
        async with SessionLocal.begin() as db:
            owner = await db.scalar(select(User).where(User.email == EMAIL))
            if owner is not None and owner.id != OWNER_ID:
                raise RuntimeError("本地演示邮箱已被占用。")
            if owner is None:
                owner = User(id=OWNER_ID, email=EMAIL, password_hash=hash_password(PASSWORD),
                             display_name="画布演示", timezone="Asia/Shanghai", is_active=True)
                db.add(owner)
                await db.flush()
            existing = await db.scalar(select(Canvas.id).join(GrowthSpace).where(
                GrowthSpace.user_id == owner.id, GrowthSpace.name == SPACE_NAME, Canvas.is_root.is_(True),
            ))
            if existing:
                return str(existing)

            space = GrowthSpace(user_id=owner.id, name=SPACE_NAME, description="笔记、图片、Word、关系与三级画布")
            db.add(space)
            await db.flush()

            async def board(parent=None):
                result = Canvas(workspace_id=space.id, is_root=parent is None,
                                parent_node_id=parent.id if parent else None)
                db.add(result)
                await db.flush()
                return result

            async def node(target, title, kind, geometry, markdown="", data=None):
                asset = None
                if data is not None:
                    key, mime, size, checksum, path = asset_service.store(data)
                    written.append(path)
                    asset = Asset(user_id=owner.id, filename=title, mime_type=mime, size_bytes=size,
                                  storage_key=key, checksum=checksum)
                    db.add(asset)
                    await db.flush()
                content = CanvasContent(user_id=owner.id, markdown=markdown, asset_id=asset.id if asset else None)
                db.add(content)
                await db.flush()
                x, y, width, height = geometry
                result = CanvasNode(canvas_id=target.id, content_id=content.id, title=title,
                                    node_type=kind, x=x, y=y, width=width, height=height)
                db.add(result)
                await db.flush()
                return result

            def edge(source, target, label, *, dashed=False):
                db.add(CanvasEdge(workspace_id=space.id, source_node_id=source.id, target_node_id=target.id,
                                  label=label, relation_type="directed", line_style="dashed" if dashed else "solid"))

            root = await board()
            note = await node(root, "山野观察思路", "text", (44, 50, 350, 260), (
                "整理一次周末观察活动的路线与记录方式。\n\n"
                "## 观察目标\n- 记录天气变化与植被分布。\n- 为每张照片补充拍摄地点。\n\n"
                "## 下一步\n进入执行计划，整理工具和分工。"
            ))
            photo = await node(root, "山间景色.webp", "image", (490, 52, 320, 220),
                               data=(ROOT / "apps/web/public/auth/ink-landscape.webp").read_bytes())
            word = await node(root, "山野观察记录.docx", "file", (550, 360, 250, 140), data=word_sample())
            project = await node(root, "执行计划", "subspace", (48, 372, 400, 180),
                                 "路线、物资与实地观察分支。")
            await node(root, "独立灵感", "text", (831, 300, 216, 142), "独立节点，用来检查目录是否同级。")
            edge(note, photo, "视觉参考")
            edge(note, project, "拆解执行")
            edge(project, word, "记录模板", dashed=True)

            child = await board(project)
            checklist = await node(child, "出行准备", "text", (40, 42, 280, 175), "## 清单\n- 带水和笔记本\n- 检查路线")
            field = await node(child, "现场记录", "subspace", (365, 196, 330, 165), "二级子空间。")
            await node(child, "物资备忘", "text", (390, 35, 220, 130), "记得带充电宝。")
            edge(checklist, field, "开始观察")
            grandchild = await board(field)
            stop = await node(grandchild, "第一个观察点", "text", (50, 45, 270, 180), "## 山脊\n记录风向和云层。")
            digest = await node(grandchild, "回程小结", "text", (385, 165, 270, 150), "整理照片，补完位置。")
            edge(stop, digest, "现场复盘")
            return str(root.id)
    except Exception:
        for path in written:
            path.unlink(missing_ok=True)
        raise
    finally:
        await engine.dispose()


def main() -> None:
    sys.path.insert(0, str(ROOT))
    db = ROOT / "data/zhitu_local_experience.db"
    os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{db.as_posix()}"
    os.environ["ASSET_STORAGE_DIR"] = str(ROOT / "data/assets")
    os.environ["APP_ENV"] = "development"
    subprocess.run([sys.executable, "-m", "alembic", "-c", "backend/alembic.ini", "upgrade", "head"],
                   cwd=ROOT, check=True)
    root_id = asyncio.run(seed())
    print(f"{EMAIL}\n{PASSWORD}\n/workspace/spaces/{root_id}")


if __name__ == "__main__":
    main()
