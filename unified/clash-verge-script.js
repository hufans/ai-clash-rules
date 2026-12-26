// Clash Verge Rev 全局扩展脚本（Global Script）— 脱敏通用版
// 用途：彻底丢弃任意机场自带的杂乱分组和规则，仅保留机场节点并按地区整理，
//       统一重建与 OpenWRT OpenClash 100% 一致的固定策略组和全套规则。
// 使用方法：
//   1. 在 Clash Verge Rev -> 订阅 -> 右键「全局扩展脚本」粘贴本文件
//   2. 仅需修改下方 CUSTOM_PROXIES 里的服务器 IP 和密码（不要提交到公开仓库！）
//   3. 以后改规则只需改 GitHub hufans/ai-clash-rules/rules/*.list，所有设备自动同步！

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

// 过滤掉机场订阅里的无效信息提示行
const EXCLUDE_REGEX = /剩余|流量|到期|过期|套餐|官网|网址|更新|订阅|重置|群组|通知|Traffic|Expire|Reset|Website/i;

function main(config) {
  // 1. 保留机场有效节点，注入自建节点（去重）
  const customNames = new Set(CUSTOM_PROXIES.map((p) => p.name));
  const airportProxies = (config.proxies || []).filter(
    (p) => p && p.name && !customNames.has(p.name) && !EXCLUDE_REGEX.test(p.name)
  );
  config.proxies = [...CUSTOM_PROXIES, ...airportProxies];

  // 2. 按地区自动归类机场节点（完全无视机场原分组）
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

  // 3. 强制重建全设备统一的固定业务策略组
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

  // 4. 统一挂载规则集（自定义规则来自 hufans/ai-clash-rules + 基础直连来自 Loyalsoldier，均走 jsDelivr CDN 稳定直达）
  const MY_RAW = "https://cdn.jsdelivr.net/gh/hufans/ai-clash-rules@main/rules";
  const LS_CDN = "https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release";

  config["rule-providers"] = {
    CustomDirect: { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/Direct.list`, path: "./ruleset/CustomDirect.list", interval: 86400 },
    StrictHome:   { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/StrictHome.list`, path: "./ruleset/StrictHome.list", interval: 86400 },
    Claude:       { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/Claude.list`, path: "./ruleset/Claude.list", interval: 86400 },
    OtherAI:      { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/OtherAI.list`, path: "./ruleset/OtherAI.list", interval: 86400 },
    CustomProxy:  { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/Proxy.list`, path: "./ruleset/CustomProxy.list", interval: 86400 },
    YouTube:      { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/YouTube.list`, path: "./ruleset/YouTube.list", interval: 86400 },
    Telegram:     { type: "http", behavior: "classical", format: "text", url: `${MY_RAW}/Telegram.list`, path: "./ruleset/Telegram.list", interval: 86400 },
    TelegramCIDR: { type: "http", behavior: "ipcidr", format: "yaml", url: `${LS_CDN}/telegramcidr.txt`, path: "./ruleset/telegramcidr.yaml", interval: 86400 },
    Private:      { type: "http", behavior: "domain", format: "yaml", url: `${LS_CDN}/private.txt`, path: "./ruleset/private.yaml", interval: 86400 },
    LanCIDR:      { type: "http", behavior: "ipcidr", format: "yaml", url: `${LS_CDN}/lancidr.txt`, path: "./ruleset/lancidr.yaml", interval: 86400 },
    Apple:        { type: "http", behavior: "domain", format: "yaml", url: `${LS_CDN}/apple.txt`, path: "./ruleset/apple.yaml", interval: 86400 },
    iCloud:       { type: "http", behavior: "domain", format: "yaml", url: `${LS_CDN}/icloud.txt`, path: "./ruleset/icloud.yaml", interval: 86400 },
    ChinaDirect:  { type: "http", behavior: "domain", format: "yaml", url: `${LS_CDN}/direct.txt`, path: "./ruleset/direct.yaml", interval: 86400 },
    ChinaCIDR:    { type: "http", behavior: "ipcidr", format: "yaml", url: `${LS_CDN}/cncidr.txt`, path: "./ruleset/cncidr.yaml", interval: 86400 },
  };

  // 5. 全设备 100% 统一规则表（完全丢弃机场原有规则）
  config.rules = [
    ...DIRECT_VPS_IPS.map((cidr) => `IP-CIDR,${cidr},DIRECT,no-resolve`),
    "RULE-SET,CustomDirect,DIRECT",
    "RULE-SET,StrictHome,🟣 Claude",
    "RULE-SET,Claude,🟣 Claude",
    "RULE-SET,OtherAI,🤖 Other-AI",
    "RULE-SET,CustomProxy,🌍 Proxy",
    "RULE-SET,YouTube,📺 YouTube",
    "RULE-SET,Telegram,✈️ Telegram",
    "RULE-SET,TelegramCIDR,✈️ Telegram,no-resolve",
    "RULE-SET,Private,DIRECT",
    "RULE-SET,LanCIDR,DIRECT,no-resolve",
    "RULE-SET,Apple,DIRECT",
    "RULE-SET,iCloud,DIRECT",
    "RULE-SET,ChinaDirect,DIRECT",
    "RULE-SET,ChinaCIDR,DIRECT,no-resolve",
    "GEOIP,CN,DIRECT",
    "MATCH,🐟 Final",
  ];

  // 6. DNS 防环路基础保障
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
