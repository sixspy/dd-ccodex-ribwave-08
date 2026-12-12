const { createApp, ref, onMounted } = Vue;

createApp({
  components: { ReelLane, BlockDeck, MeterRail },
  setup() {
    const token = ref(localStorage.getItem("ribwave.token") || "");
    const user = ref(null);
    const badge = ref("rib01");
    const pin = ref("rib01");
    const err = ref("");
    const busy = ref(false);
    const reels = ref([]);
    const onAir = ref([]);
    const scrap = ref([]);
    const power = ref([]);
    const psBoard = ref([]);
    const preview = ref(null);
    const selectedId = ref(0);
    const form = ref({ reel_no: "JW-LIVE-01", hex_body: "", note: "" });

    function authHeaders() {
      return {
        Authorization: "Bearer " + token.value,
        "Content-Type": "application/json",
      };
    }

    async function readJson(response) {
      const text = await response.text();
      let data = null;
      if (text) {
        try { data = JSON.parse(text); } catch (error) { data = null; }
      }
      if (!response.ok) {
        const detail = data && data.detail;
        const message = typeof detail === "string" ? detail : text || "请求没有完成";
        throw new Error(message);
      }
      return data;
    }

    async function api(path, options) {
      const response = await fetch(path, {
        ...(options || {}),
        headers: { ...authHeaders(), ...((options && options.headers) || {}) },
      });
      return readJson(response);
    }

    async function refresh() {
      if (!token.value) return;
      user.value = await api("/api/studio/me");
      reels.value = await api("/api/studio/reels");
      onAir.value = await api("/api/studio/on-air");
      scrap.value = await api("/api/studio/scrap");
      power.value = await api("/api/studio/power");
      psBoard.value = await api("/api/studio/ps-board");
    }

    async function doLogin() {
      err.value = "";
      busy.value = true;
      try {
        const data = await readJson(await fetch("/api/studio/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ badge: badge.value, pin: pin.value }),
        }));
        token.value = data.token;
        localStorage.setItem("ribwave.token", data.token);
        await refresh();
        if (reels.value.length) pick(reels.value[0]);
      } catch (error) {
        err.value = error.message || "登录没有完成";
      } finally {
        busy.value = false;
      }
    }

    function logout() {
      token.value = "";
      user.value = null;
      localStorage.removeItem("ribwave.token");
    }

    async function decodeHex(hexBody) {
      preview.value = await api("/api/studio/decode", {
        method: "POST",
        body: JSON.stringify({ hex_body: hexBody }),
      });
    }

    async function pick(row) {
      selectedId.value = row.id;
      form.value = {
        reel_no: row.reel_no,
        hex_body: row.hex_body,
        note: row.note || "",
      };
      try {
        await decodeHex(row.hex_body);
      } catch (error) {
        err.value = error.message || "解码没有完成";
      }
    }

    async function decode() {
      err.value = "";
      busy.value = true;
      try {
        await decodeHex(form.value.hex_body);
      } catch (error) {
        err.value = error.message || "解码没有完成";
      } finally {
        busy.value = false;
      }
    }

    async function push() {
      err.value = "";
      busy.value = true;
      try {
        const result = await api("/api/studio/push", {
          method: "POST",
          body: JSON.stringify(form.value),
        });
        preview.value = result.preview;
        await refresh();
        const found = reels.value.find((row) => row.reel_no === form.value.reel_no);
        if (found) selectedId.value = found.id;
      } catch (error) {
        err.value = error.message || "推进没有完成";
      } finally {
        busy.value = false;
      }
    }

    const page = ref("composer");
    const pages = [
      { key: "composer", label: "组块作曲" },
      { key: "air", label: "正式播出册" },
      { key: "scrap", label: "废组匣" },
      { key: "timeline", label: "带轴时间线" },
      { key: "power", label: "发射功率板" },
    ];
    function goto(key) {
      page.value = key;
    }

    onMounted(async () => {
      if (!token.value) return;
      try {
        await refresh();
        if (reels.value.length) await pick(reels.value[0]);
      } catch (error) {
        logout();
      }
    });

    return {
      token, user, badge, pin, err, busy, reels, onAir, scrap, power,
      psBoard, preview, selectedId, form, page, pages, goto,
      doLogin, logout, pick, decode, push,
    };
  },
  template: `
    <div v-if="!user" class="gate">
      <form class="gate-card" @submit.prevent="doLogin">
        <p class="eyebrow">RIBWAVE</p>
        <h1>江岸发射台</h1>
        <p class="lede">值机五页：组块作曲 · 正式播出册 · 废组匣 · 带轴时间线 · 发射功率板。残缺台标同源示警，不拿空格凑数。</p>
        <label>工号</label>
        <input v-model="badge" autocomplete="username" />
        <label>口令</label>
        <input v-model="pin" type="password" autocomplete="current-password" />
        <p class="err">{{ err }}</p>
        <button class="primary" type="submit" :disabled="busy">进入机房</button>
      </form>
    </div>
    <div v-else class="desk">
      <header class="topbar">
        <div class="brand">
          <strong>江岸发射台</strong>
          <span>{{ user.desk }} · {{ user.display_name }} · 节目名半截禁入正式播出（剥废留正）</span>
        </div>
        <div class="row">
          <span class="err">{{ err }}</span>
          <span class="who">{{ user.badge }}</span>
          <button class="ghost" type="button" @click="logout">交班</button>
        </div>
      </header>
      <nav class="strip">
        <button v-for="item in pages" :key="item.key" type="button" :class="{ on: page === item.key }" @click="goto(item.key)">{{ item.label }}</button>
      </nav>
      <main class="stage stage-grid single">
        <block-deck
          v-if="page === 'composer'"
          heading="组块作曲台"
          :form="form"
          :preview="preview"
          :ps-board="psBoard"
          :busy="busy"
          :show-blocks="true"
          @decode="decode"
          @push="push"
        ></block-deck>
        <section v-else-if="page === 'air'" class="sheet">
          <header class="deck-head"><p class="eyebrow">在播</p><h2>正式播出册</h2></header>
          <div class="sheet-scroll book-grid">
            <article v-for="slot in onAir" :key="slot.id" class="slot-card" :class="{ half: slot.ps_complete === false }">
              <strong>{{ slot.call_name || slot.pi_hex }} · {{ slot.group_code }}</strong>
              <span class="sub">{{ slot.encoder_lane }} · {{ slot.pty_name }}</span>
              <span class="ps" v-if="slot.ps_assembled">
                节目名 <em class="ps-name">{{ slot.ps_assembled }}</em>
                <i v-if="slot.ps_complete === false" class="badge half-badge">残缺 · 缺段 {{ slot.ps_missing.join(',') }}</i>
                <i v-else class="badge ok-badge">完整</i>
              </span>
              <span class="ps" v-else-if="slot.segment_text">段 {{ slot.segment_addr }}：{{ slot.segment_text }}</span>
              <div class="freq" v-if="slot.af_plan && slot.af_plan.length">
                <i v-for="mhz in slot.af_plan" :key="mhz">{{ Number(mhz).toFixed(1) }}</i>
              </div>
            </article>
            <p v-if="!onAir.length" class="empty">正式播出册还是空的</p>
          </div>
        </section>
        <section v-else-if="page === 'scrap'" class="sheet">
          <header class="deck-head"><p class="eyebrow">废组</p><h2>废组匣</h2></header>
          <div class="sheet-scroll">
            <article v-for="ticket in scrap" :key="ticket.id" class="scrap-card" :class="{ 'ps-half': ticket.reason_code === 'PS_HALF' }">
              <strong>{{ ticket.reel_no || ('带轴 ' + ticket.reel_id) }} <i class="badge" :class="ticket.reason_code === 'PS_HALF' ? 'half-badge' : ''">{{ ticket.reason_code }}</i></strong>
              <span class="ps">{{ ticket.reason_text }}</span>
            </article>
            <p v-if="!scrap.length" class="empty">废组匣是空的</p>
          </div>
        </section>
        <section v-else-if="page === 'timeline'" class="sheet">
          <header class="deck-head"><p class="eyebrow">带轴</p><h2>入台带轴时间线</h2></header>
          <div class="sheet-scroll">
            <button
              v-for="row in reels"
              :key="row.id"
              class="reel-card"
              :class="{ on: row.id === selectedId, bad: row.verdict !== 'aired', good: row.verdict === 'aired' }"
              @click="pick(row)"
            >
              <span class="tick">{{ String(row.received_at).replace('T', ' ').replace('+00:00', '') }}</span>
              <strong>{{ row.reel_no }}</strong>
              <em class="chip" :class="row.verdict === 'aired' ? 'good' : 'bad'">{{ row.verdict === 'aired' ? '在播' : '废组' }}</em>
              <span class="meta">{{ row.pi_hex || '----' }} · {{ row.group_label || '未解' }} · {{ row.badge }}</span>
              <span class="ps">{{ row.ps_text || row.note || '没有备注' }}</span>
            </button>
            <p v-if="!reels.length" class="empty">这班还没有带轴</p>
          </div>
        </section>
        <section v-else class="sheet">
          <header class="deck-head"><p class="eyebrow">功率</p><h2>发射功率板</h2></header>
          <div class="sheet-scroll">
            <article v-for="needle in power" :key="needle.site_code" class="needle" :class="{ hot: needle.over }">
              <header>
                <strong>{{ needle.site_name }}</strong>
                <span>{{ needle.alarm }}</span>
              </header>
              <div class="sub">{{ needle.needle_w }} / {{ needle.licensed_w }} 瓦 · 驻波 {{ needle.vswr }}</div>
              <div class="well"><span :style="{ width: Math.max(4, Math.min(100, Math.round((Number(needle.ratio) || 0) * 100))) + '%' }"></span></div>
            </article>
            <p v-if="!power.length" class="empty">功率板还没有针位</p>
          </div>
        </section>
      </main>
    </div>
  `,
}).mount("#app");
