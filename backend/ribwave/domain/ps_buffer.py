"""把四段节目名按地址拼回八个字符。

0A/0B 每组只带两个字符，地址在块 2 的最低两位。缺段用间隔号占位，
方便值机看出哪一段还没到，而不是把缺口挤掉装成已经齐了。

切口 8（节目名半截禁入正式播出）接线后，三处台面（组块作曲、正式播出册、
带轴时间线）的拼装都走这一个缓冲区，保证同源一致：缺段永远以间隔号明示，
绝不拿空格把后半截补齐画成完整台标，complete() 也不会对残名放行。
"""

from __future__ import annotations

GAP = "··"
SLOT_COUNT = 4
SLOT_WIDTH = 2


class PsBuffer:
    def __init__(self) -> None:
        self.slots: dict[int, str | None] = {0: None, 1: None, 2: None, 3: None}

    def put(self, address: int, pair: str) -> None:
        if address not in self.slots:
            return
        if len(pair) != SLOT_WIDTH:
            return
        self.slots[address] = pair

    def missing(self) -> list[int]:
        return [index for index in range(SLOT_COUNT) if self.slots[index] is None]

    def present(self) -> list[int]:
        return [index for index in range(SLOT_COUNT) if self.slots[index] is not None]

    def complete(self) -> bool:
        return not self.missing()

    def text(self) -> str:
        """拼回台标。齐了才去掉尾部填充空格；缺段保留间隔号占位，不凑空格。"""
        parts = [(self.slots[index] if self.slots[index] is not None else GAP) for index in range(SLOT_COUNT)]
        joined = "".join(parts)
        if self.complete():
            return joined.rstrip()
        return joined

    def as_dict(self) -> dict:
        return {
            "text": self.text(),
            "complete": self.complete(),
            "missing": self.missing(),
            "present": self.present(),
            "slots": [self.slots[index] for index in range(SLOT_COUNT)],
        }
