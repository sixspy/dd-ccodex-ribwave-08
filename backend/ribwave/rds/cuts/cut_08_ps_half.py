"""切口 8：节目名半截禁入正式播出。

播控带号 RW-PS-08。RDS 0A/0B 组的八字符台标（Program Service name）按
四段、每段两字符分片下发，地址在块 2 最低两位。复现条件是节目名分段编码
字节流残缺不齐——短帧在拆包阶段就凑不齐四块。

口径（乙路径，剥废留正，选定后不再改口）：

- 台标字节残缺的畸形分组（节目名分段短帧）精准剥进废组匣，独立计数，
  判语码 ``PS_HALF``；
- 同一批次里八字符编码齐全的合规节目组照常入正式播出册；
- 废组与正册互不窜账，不允许两头通吃，也不允许整批连坐。

甲路径（整批连坐拒播）在本台不启用：本台推进架构是逐组一笔连接提交，
乙路径与现有「预览可播入槽、否则废组堆」的裁决同源，不需要引入批次缓存。

三处涉及残缺电台名文本的展示终局——组块作曲栏、正式播出册、带轴时间线——
都以 :class:`ribwave.domain.ps_buffer.PsBuffer` 的 ``complete()/text()``
为唯一拼装口径：缺段以间隔号明示，绝不拿空格补齐画成完整台标。
"""

CUT_ID = 8
TITLE = "节目名半截禁入正式播出"
SYMPTOM = "PS 半截仍入正式播出"

# 乙路径：剥废留正。残缺短帧独立进废组匣，合规组照常入正册。
POLICY = "B"
POLICY_NAME = "剥废留正"
REASON_CODE = "PS_HALF"
REASON_TEXT = "节目名分段字节残缺，八字符台标拼不齐，剥进废组匣不放行"

# 归一化后不足四块信息字（每块 4 个十六进制字符）即短帧。
MIN_GROUP_HEX = 16


def wired() -> bool:
    return True


def is_ps_short_frame(normalized_hex: str) -> bool:
    """判定一条残缺报文是不是节目名分段短帧。

    只凭字节流形态判定，不依赖能否拼回四块：归一化后读得断、又不足四块的，
    就是半截分组。带号 RW-PS-08 的投喂按节目名分段处理，短帧一律归 PS_HALF，
    而不是笼统的 SHORT_GROUP，保证废组匣能把这类残名单独计数。
    """
    body = (normalized_hex or "").strip()
    if not body:
        return False
    if any(char not in "0123456789ABCDEF" for char in body):
        return False
    return len(body) < MIN_GROUP_HEX
