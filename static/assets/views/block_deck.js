window.BlockDeck = {
  props: {
    form: { type: Object, required: true },
    preview: { type: Object, default: null },
    psBoard: { type: Array, default: () => [] },
    busy: { type: Boolean, default: false },
    heading: { type: String, default: "分组预览" },
    showPush: { type: Boolean, default: true },
    showDecode: { type: Boolean, default: true },
    showBlocks: { type: Boolean, default: true },
  },
  emits: ["decode", "push"],
  computed: {
    blocks() {
      return (this.preview && this.preview.blocks) || [];
    },
    afText() {
      const rows = (this.preview && this.preview.af) || [];
      if (!rows.length) return "这组没有交替频率";
      return rows.map((item) => item.label).join("  ");
    },
    halfReasons() {
      const reasons = (this.preview && this.preview.reasons) || [];
      return reasons.filter((item) => item.code === "PS_HALF");
    },
  },
  methods: {
    bitHint(block) {
      if (!block || block.ok) return "校验对齐";
      if (block.clash) return "偏移落到另一组型";
      if (block.error_bit === null || block.error_bit === undefined) return "校验对不上";
      return "高位起第 " + (block.error_bit + 1) + " 位";
    },
  },
  template: `
    <section class="deck">
      <header class="deck-head">
        <p class="eyebrow">RDS</p>
        <h2>{{ heading }}</h2>
      </header>
      <div class="composer">
        <label>带号</label>
        <input v-model="form.reel_no" maxlength="40" />
        <label>分组十六进制</label>
        <textarea v-model="form.hex_body" spellcheck="false" placeholder="四块信息字，或带校验字的 28 位；不足四块的半截台标会剥进废组匣"></textarea>
        <label>备注</label>
        <input v-model="form.note" maxlength="200" />
        <div class="row">
          <button v-if="showDecode" class="ghost" type="button" :disabled="busy" @click="$emit('decode')">先预览</button>
          <button v-if="showPush" class="primary" type="button" :disabled="busy" @click="$emit('push')">送入播出</button>
        </div>
      </div>

      <div class="ps-board" v-if="psBoard && psBoard.length">
        <header class="rail-head"><p class="eyebrow">台标拼装面</p><h3>八字符节目名同源状态</h3></header>
        <div class="ps-grid">
          <article v-for="row in psBoard" :key="row.pi_hex" class="ps-card" :class="{ half: !row.complete }">
            <header>
              <strong>{{ row.call_name || row.pi_hex }} · {{ row.pi_hex }}</strong>
              <i v-if="row.complete" class="badge ok-badge">完整</i>
              <i v-else class="badge half-badge">残缺</i>
            </header>
            <em class="ps-name">{{ row.text }}</em>
            <span class="tiny" v-if="!row.complete">缺段地址 {{ row.missing.join(', ') }}，间隔号占位，未拿空格补齐</span>
            <span class="tiny" v-else>四段齐全，允许入正式播出册</span>
          </article>
        </div>
      </div>

      <div class="summary" v-if="preview">
        <div>
          <b>{{ preview.group_code || '未解出' }}</b>
          <span v-if="preview.pi_hex"> · {{ preview.pi_hex }} {{ preview.call_name }}</span>
          <span v-if="preview.pty_name"> · {{ preview.pty_name }}</span>
        </div>
        <div class="sub">
          {{ preview.crc_label || '还没有校验' }}
          <span v-if="preview.ps_pair"> · 节目名段 {{ preview.ps_pair }}</span>
          <span v-if="preview.clock && preview.clock.iso"> · {{ preview.clock.iso }}</span>
          <span v-if="preview.radiotext && preview.radiotext.text"> · 文本 {{ preview.radiotext.text }}</span>
        </div>
        <div class="sub">{{ afText }}</div>
        <ul class="reasons" v-if="preview.reasons && preview.reasons.length">
          <li v-for="(reason, index) in preview.reasons" :key="index" :class="{ 'ps-half-reason': reason.code === 'PS_HALF' }">{{ reason.text }}</li>
        </ul>
        <p v-if="halfReasons.length" class="half-warn">节目名半截：该组只进废组匣计数，不放行入册，也不连坐同批合规组。</p>
      </div>
      <div class="blocks" v-if="showBlocks">
        <article v-for="block in blocks" :key="block.name" class="block" :class="block.ok ? 'ok' : 'bad'">
          <div class="name">块 {{ block.name }}</div>
          <div class="hex">{{ block.info_hex }}</div>
          <div class="tiny">校验 {{ block.check_hex }}</div>
          <div class="tiny">综合征 {{ block.syndrome_hex }} / 预期 {{ block.expected_hex }}</div>
          <div class="tiny">{{ bitHint(block) }}</div>
        </article>
      </div>
    </section>
  `,
};
