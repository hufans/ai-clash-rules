// Clash Verge Rev 全局扩展脚本（Global Script）— 脱敏通用版
// 设计原则：直接 import MetaCubeX 官方每日维护的社区规则集（零重复造轮子），
//           仅叠加 1 个极简 Claude Code 特调补丁（Claude-Extra.list），
//           并统一重写任意机场的杂乱分组，与 OpenWRT OpenClash 保持 100% 一致。

const CUSTOM_PROXIES = [
  {
    name: "🏡 Home-9929",
    type: "anytls",
    server: "<YOUR_VPS_IP>",
    port: 443,
    password: "<YOUR_HOME_PASSWORD>",
    sni: "www.microsoft.com",
    "skip-cert-verify": true,
    udp: true,
  },
  {
    name: "🇺🇸 Yunyoo-9929-Direct",
    type: "anytls",
    server: "<YOUR_VPS_IP>",
    port: 443,
    password: "<YOUR_VPS_PASSWORD>",
    sni: "www.microsoft.com",
    "skip-cert-verify": true,
    udp: true,
  },
];

// 本地直连放行的 VPS IP（防止 SSH 与代理自身回环）
const DIRECT_VPS_IPS = [
  // "<YOUR_VPS_IP>/32",
];

const EXCLUDE_REGEX = /剩余|流量|到期|过期|套餐|官网|网址|更新|订阅|重置|群组|通知|Traffic|Expire|Reset|Website/i;

function main(config) {
  // 1. 保留机场有效节点，注入自建节点
  const customNames = new Set(CUSTOM_PROXIES.map((p) => p.name));
  const airportProxies = (config.proxies || []).filter(
    (p) => p && p.name && !customNames.has(p.name) && !EXCLUDE_REGEX.test(p.name)
  );
  config.proxies = [...CUSTOM_PROXIES, ...airportProxies];

  // 2. 按地区归类机场节点（完全丢弃机场原有分组）
  const airportNames = airportProxies.map((p) => p.name);
  const pick = (re) => airportNames.filter((n) => re.test(n));

  const hkNodes = pick(/香港|港|HK|Hong\s*Kong/i);
  const jpNodes = pick(/日本|日|JP|Japan|Tokyo|Osaka/i);
  const sgNodes = pick(/新加坡|狮城|坡|SG|Singapore/i);
  const twNodes = pick(/台湾|台|TW|Taiwan|Taipei/i);
  const usNodes = pick(/美国|美|US|United\s*States|Los\s*Angeles|San\s*Jose|Seattle/i);

  const regionGroups = [];
  const availableRegions = [];
  const addRegion = (name, nodes, extra = []) => {
    const list = [...extra, ...nodes];
    if (list.length > 0) {
      regionGroups.push({ name, type: "select", proxies: list });
      availableRegions.push(name);
    }
  };

  addRegion("🇺🇸 US", usNodes, ["🇺🇸 Yunyoo-9929-Direct"]);
  addRegion("🇭🇰 HK", hkNodes);
  addRegion("🇯🇵 JP", jpNodes);
  addRegion("🇸🇬 SG", sgNodes);
  addRegion("🇹🇼 TW", twNodes);
  if (airportNames.length > 0) {
    regionGroups.push({ name: "🌐 Airport-All", type: "select", proxies: airportNames });
  }

  // 3. 重建全设备统一的固定业务策略组
  const nonUsRegions = availableRegions.filter((r) => r !== "🇺🇸 US");
  config["proxy-groups"] = [
    {
      name: "🟣 Claude",
      type: "select",
      proxies: ["🏡 Home-Auto", "🏡 Home-9929", "🇺🇸 Yunyoo-9929-Direct", "🌍 Proxy"],
    },
    {
      name: "🤖 Other-AI",
      type: "select",
      proxies: ["🇺🇸 Yunyoo-9929-Direct", "🏡 Home-Auto", "🌍 Proxy", ...nonUsRegions],
    },
    {
      name: "🌍 Proxy",
      type: "select",
      proxies: [
        "🇺🇸 Yunyoo-9929-Direct",
        ...availableRegions,
        ...(airportNames.length > 0 ? ["🌐 Airport-All"] : []),
        "DIRECT",
      ],
    },
    {
      name: "📺 YouTube",
      type: "select",
      proxies: ["🌍 Proxy", "🇺🇸 Yunyoo-9929-Direct", ...nonUsRegions],
    },
    {
      name: "✈️ Telegram",
      type: "select",
      proxies: ["🌍 Proxy", ...(sgNodes.length ? ["🇸🇬 SG"] : []), ...(hkNodes.length ? ["🇭🇰 HK"] : []), "🇺🇸 Yunyoo-9929-Direct"],
    },
    {
      name: "🐟 Final",
      type: "select",
      proxies: ["🌍 Proxy", "DIRECT", "🇺🇸 Yunyoo-9929-Direct"],
    },
    {
      name: "🏡 Home-Auto",
      type: "fallback",
      proxies: ["🏡 Home-9929", "🇺🇸 Yunyoo-9929-Direct"],
      url: "https://www.gstatic.com/generate_204",
      interval: 60,
    },
    ...regionGroups,
  ];

  // 4. 直接 import MetaCubeX 官方规则集 + 仅 1 个 Claude Code 特调补丁
  const META = "https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo";
  const EXTRA = "https://cdn.jsdelivr.net/gh/hufans/ai-clash-rules@main/rules/Claude-Extra.list";

  config["rule-providers"] = {
    ClaudeExtra: { type: "http", behavior: "classical", format: "text", url: EXTRA, path: "./ruleset/Claude-Extra.list", interval: 86400 },
    Anthropic:   { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/anthropic.yaml`, path: "./ruleset/anthropic.yaml", interval: 86400 },
    "AI-NonCN":  { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/category-ai-!cn.yaml`, path: "./ruleset/ai-noncn.yaml", interval: 86400 },
    YouTube:     { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/youtube.yaml`, path: "./ruleset/youtube.yaml", interval: 86400 },
    Telegram:    { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/telegram.yaml`, path: "./ruleset/telegram.yaml", interval: 86400 },
    TelegramIP:  { type: "http", behavior: "ipcidr",    format: "yaml", url: `${META}/geoip/telegram.yaml`, path: "./ruleset/telegram-ip.yaml", interval: 86400 },
    Private:     { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/private.yaml`, path: "./ruleset/private.yaml", interval: 86400 },
    PrivateIP:   { type: "http", behavior: "ipcidr",    format: "yaml", url: `${META}/geoip/private.yaml`, path: "./ruleset/private-ip.yaml", interval: 86400 },
    AppleCN:     { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/apple-cn.yaml`, path: "./ruleset/apple-cn.yaml", interval: 86400 },
    China:       { type: "http", behavior: "domain",    format: "yaml", url: `${META}/geosite/cn.yaml`, path: "./ruleset/cn.yaml", interval: 86400 },
    ChinaIP:     { type: "http", behavior: "ipcidr",    format: "yaml", url: `${META}/geoip/cn.yaml`, path: "./ruleset/cn-ip.yaml", interval: 86400 },
  };

  // 5. 极简统一规则顺序（Anthropic 优先于 AI-NonCN 实现 Claude 与其他 AI 分离）
  config.rules = [
    ...DIRECT_VPS_IPS.map((cidr) => `IP-CIDR,${cidr},DIRECT,no-resolve`),
    "DOMAIN,mask.icloud.com,REJECT",
    "DOMAIN,mask-h2.icloud.com,REJECT",
    "RULE-SET,ClaudeExtra,🟣 Claude",
    "RULE-SET,Anthropic,🟣 Claude",
    "RULE-SET,AI-NonCN,🤖 Other-AI",
    "RULE-SET,YouTube,📺 YouTube",
    "RULE-SET,Telegram,✈️ Telegram",
    "RULE-SET,TelegramIP,✈️ Telegram,no-resolve",
    "RULE-SET,Private,DIRECT",
    "RULE-SET,PrivateIP,DIRECT,no-resolve",
    "RULE-SET,AppleCN,DIRECT",
    "RULE-SET,China,DIRECT",
    "RULE-SET,ChinaIP,DIRECT,no-resolve",
    "MATCH,🐟 Final",
  ];

  config.dns = {
    enable: true,
    ipv6: false,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    nameserver: ["https://doh.pub/dns-query", "https://dns.alidns.com/dns-query"],
    "proxy-server-nameserver": ["223.5.5.5", "119.29.29.29"],
  };

  return config;
}
