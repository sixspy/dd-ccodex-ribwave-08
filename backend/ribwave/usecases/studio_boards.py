"""三块看板：带轴、播出槽、废组堆、功率针。

播出槽按时间把同一节目识别的节目名段和交替频率码拼起来，
值机在右侧看到的是拼好的名字和频率单，不是孤立的两字符。

切口 8 接线后，节目名拼装只走 PsBuffer 同源口径：四段齐了才是完整台标，
缺段一律带间隔号占位并标 ps_complete=False，正式播出册不把残名画成合规台标。
"""

from __future__ import annotations

from ribwave.config import Settings
from ribwave.domain.af_codes import AfPlan
from ribwave.domain.models import AirSlot
from ribwave.domain.ps_buffer import PsBuffer
from ribwave.domain.radiotext import RtBuffer
from ribwave.repos.air_repo import AirRepo
from ribwave.repos.base import DeskConnection
from ribwave.repos.pi_repo import PiRepo
from ribwave.repos.power_repo import PowerRepo
from ribwave.repos.reel_repo import ReelRepo
from ribwave.repos.scrap_repo import ScrapRepo


class StudioBoards:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.reels = ReelRepo()
        self.air = AirRepo()
        self.scrap = ScrapRepo()
        self.power = PowerRepo()
        self.programs = PiRepo()

    def reel_timeline(self) -> list[dict]:
        with DeskConnection(self.settings.db_path) as con:
            return self.reels.list_recent(con)

    def on_air(self) -> list[dict]:
        with DeskConnection(self.settings.db_path) as con:
            slots = self.air.list_recent(con)
            catalog = {row["pi_hex"]: row for row in self.programs.list_all(con)}
        ps_map, af_map, rt_map = _assemble(slots)
        view: list[dict] = []
        for slot in slots:
            program = catalog.get(slot.pi_hex, {})
            slot.call_name = str(program.get("call_name", ""))
            slot.site_code = str(program.get("site_code", ""))
            names = ps_map.get(slot.pi_hex)
            if names is not None:
                slot.ps_assembled = names.text()
                ps_view = names.as_dict()
            else:
                slot.ps_assembled = ""
                ps_view = None
            plan = af_map.get(slot.pi_hex)
            slot.af_plan = plan.mhz() if plan else []
            radio = rt_map.get((slot.pi_hex, slot.version))
            slot.rt_assembled = radio.text() if radio else ""
            row = slot.as_dict()
            # 同源状态位：作曲栏、在播册、时间线都读这一个，不许各自补空格假绿。
            row["ps_complete"] = bool(ps_view and ps_view["complete"])
            row["ps_missing"] = list(ps_view["missing"]) if ps_view else []
            view.append(row)
        return view

    def ps_overview(self) -> list[dict]:
        """每个节目识别当前的台标拼装面，供组块作曲栏同源预览。"""
        with DeskConnection(self.settings.db_path) as con:
            slots = self.air.list_recent(con)
            catalog = {row["pi_hex"]: row for row in self.programs.list_all(con)}
        ps_map, _, _ = _assemble(slots)
        view: list[dict] = []
        for pi_hex, buffer in ps_map.items():
            program = catalog.get(pi_hex, {})
            data = buffer.as_dict()
            view.append(
                {
                    "pi_hex": pi_hex,
                    "call_name": str(program.get("call_name", "")),
                    "text": data["text"],
                    "complete": data["complete"],
                    "missing": data["missing"],
                    "present": data["present"],
                    "slots": data["slots"],
                }
            )
        view.sort(key=lambda item: item["pi_hex"])
        return view

    def scrap_pile(self) -> list[dict]:
        with DeskConnection(self.settings.db_path) as con:
            return [ticket.as_dict() for ticket in self.scrap.list_recent(con)]

    def power_needles(self) -> list[dict]:
        with DeskConnection(self.settings.db_path) as con:
            return [needle.as_dict() for needle in self.power.list_latest(con)]


def _assemble(slots: list[AirSlot]) -> tuple[dict[str, PsBuffer], dict[str, AfPlan], dict[tuple[str, str], RtBuffer]]:
    ps_map: dict[str, PsBuffer] = {}
    af_map: dict[str, AfPlan] = {}
    rt_map: dict[tuple[str, str], RtBuffer] = {}
    for slot in reversed(slots):
        if slot.group_type == 0 and len(slot.segment_text) == 2:
            buffer = ps_map.setdefault(slot.pi_hex, PsBuffer())
            buffer.put(slot.segment_addr, slot.segment_text)
        if slot.group_type == 0 and slot.version == "A" and slot.af_codes:
            plan = af_map.setdefault(slot.pi_hex, AfPlan())
            codes: list[int] = []
            for part in slot.af_codes.split(","):
                if part.isdigit():
                    codes.append(int(part))
            plan.push_codes(codes)
        if slot.group_type == 2 and slot.segment_text:
            radio = rt_map.setdefault((slot.pi_hex, slot.version), RtBuffer(slot.version))
            radio.put(0, slot.segment_addr, slot.segment_text)
    return ps_map, af_map, rt_map
