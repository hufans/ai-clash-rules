# ai-clash-rules

面向 **OpenClash（OpenWRT 软路由）** 与 **Clash Verge Rev / Mihomo** 的可复用 AI 分流规则与持久化配置方案。

核心目标：
- **Claude / Anthropic 全链路**（主站、API、Console、Auth0 登录、CDN、官方 IP 段/ASN）与 **OpenAI / Gemini / Copilot / Grok / Perplexity** 等统一走独立 `AI` 策略组（默认首选 `US`），避免掉进 `Final` 或触发地区风控。
- **YouTube** 拆分独立规则集，走低延迟地区（如 `SG`），与 AI 节点解耦。
- 提供 **OpenClash 持久化覆写脚本 + Meta TLS 域名嗅探配置 + 单设备彻底绕过（含 DNS 防 Fake-IP 劫持）模板**，订阅更新或重启路由器后配置不丢失。

---

## 仓库结构

```text
.
├── rules/
│   ├── AI.list                               # AI 全链路分流规则（Clash/Mihomo classical text）
│   └── YouTube.list                          # YouTube / Google Video 独立规则集
├── openclash/
│   ├── openclash_custom_overwrite.sh         # OpenClash 持久化覆写脚本（注入策略组/规则集/DNS防环路）
│   ├── openclash_custom_sniffer.yaml         # OpenClash Meta 域名嗅探配置（含米家/Apple 跳过项）
│   └── openclash_custom_firewall_rules.sh    # 单设备完全绕过 OpenClash Fake-IP DNS 的防火墙模板
└── clash-verge/
    └── merge.yaml                            # Clash Verge Rev / Mihomo 桌面端 Merge 复用模板
```

---

## 快速复用

### 方式一：直接在 Clash / Mihomo / OpenClash 中引用规则集

Raw 地址（`format: text`，`behavior: classical`）：

- **AI 规则集**：
  `https://raw.githubusercontent.com/hufans/ai-clash-rules/main/rules/AI.list`
- **YouTube 规则集**：
  `https://raw.githubusercontent.com/hufans/ai-clash-rules/main/rules/YouTube.list`

```yaml
rule-providers:
  AI:
    type: http
    behavior: classical
    format: text
    url: https://raw.githubusercontent.com/hufans/ai-clash-rules/main/rules/AI.list
    path: ./rule_provider/AI.list
    interval: 86400
  YouTube:
    type: http
    behavior: classical
    format: text
    url: https://raw.githubusercontent.com/hufans/ai-clash-rules/main/rules/YouTube.list
    path: ./rule_provider/YouTube.list
    interval: 86400

rules:
  - RULE-SET,AI,AI
  - RULE-SET,YouTube,YouTube
```

---

### 方式二：OpenWRT OpenClash 软路由一键部署

1. **下载覆写脚本与嗅探配置到路由器**（SSH 登录 OpenWRT）：

```sh
curl -fsSL https://raw.githubusercontent.com/hufans/ai-clash-rules/main/openclash/openclash_custom_overwrite.sh \
  -o /etc/openclash/custom/openclash_custom_overwrite.sh
chmod +x /etc/openclash/custom/openclash_custom_overwrite.sh

curl -fsSL https://raw.githubusercontent.com/hufans/ai-clash-rules/main/openclash/openclash_custom_sniffer.yaml \
  -o /etc/openclash/custom/openclash_custom_sniffer.yaml
```

2. **开启 OpenClash 原生域名嗅探（推荐）**：

> 避免局域网客户端手动设置公共 DNS（如 `8.8.8.8`）或直连 IP 时，导致 `anthropic.auth0.com`、`api.openai.com` 等域名因拿不到 Fake-IP 而落入 `Final` 组。

```sh
uci set openclash.config.enable_meta_sniffer='1'
uci set openclash.config.enable_meta_sniffer_pure_ip='1'
uci set openclash.config.enable_meta_sniffer_custom='1'
uci commit openclash
/etc/init.d/openclash restart
```

3. **确认策略组选择持久化**：
   - 在 OpenClash 面板中确保 `AI` 选中 `US`、`Final` 选中 `Proxies`（不要选成 `DIRECT`），且 `profile.store-selected: true` 已启用。

---

### 方式三：Clash Verge Rev（macOS / Windows / Linux）

直接复制 [`clash-verge/merge.yaml`](clash-verge/merge.yaml) 内容粘贴到 Clash Verge Rev 的 **全局扩展配置（Merge）** 中即可复用。

> 注意：在局域网已使用 OpenClash 软路由时，请关闭本机 Clash Verge 的 TUN 与系统代理（或直接退出），避免双层 Fake-IP 冲突。

---

## 进阶：让局域网内某台设备彻底绕过 OpenClash（含避坑指南）

如果局域网中有一台电脑需要完全不走软路由代理（例如使用自己的独立客户端或纯国内直连），需同时完成以下 4 步：

1. **关闭 `dnsmasq` 全局强制 DNS 劫持（最关键的坑）**
   OpenWRT 若开启了 `dhcp.@dnsmasq[0].dns_redirect='1'`，会生成优先级更高的 `table inet dnsmasq`（`DNSMASQ HIJACK`），把该设备发往 `223.5.5.5` 等外部 DNS 的请求也劫持进 OpenClash Fake-IP，导致其连接 `198.18.x.x` 全部超时。关闭命令：
   ```sh
   uci set dhcp.@dnsmasq[0].dns_redirect='0'
   uci commit dhcp
   /etc/init.d/dnsmasq restart
   ```
2. **DHCP 静态绑定并下发直连 DNS**（以示例 IP `192.168.1.100` 为例，按需替换 MAC/IP）：
   ```sh
   uci set dhcp.direct_dns=tag
   uci add_list dhcp.direct_dns.dhcp_option='6,223.5.5.5,119.29.29.29'
   uci set dhcp.bypass_host=host
   uci set dhcp.bypass_host.name='bypass-host'
   uci set dhcp.bypass_host.mac='xx:xx:xx:xx:xx:xx'
   uci set dhcp.bypass_host.ip='192.168.1.100'
   uci set dhcp.bypass_host.tag='direct_dns'
   uci commit dhcp && /etc/init.d/dnsmasq restart
   ```
   > macOS 设备建议将该 Wi-Fi 的「私有无线局域网地址」设为**固定**或关闭，防止随机 MAC 变化导致绑定失效。
3. **加入 OpenClash 访问控制黑名单**：
   ```sh
   uci set openclash.config.lan_ac_mode='0'
   uci add_list openclash.config.lan_ac_black_ips='192.168.1.100'
   uci add_list openclash.config.lan_ac_black_macs='xx:xx:xx:xx:xx:xx'
   uci commit openclash
   ```
4. **部署自定义防火墙 DNS 兜底脚本**（防止 DHCP 续租前查询路由器 `53` 端口拿到 Fake-IP）：
   参考 [`openclash/openclash_custom_firewall_rules.sh`](openclash/openclash_custom_firewall_rules.sh)，按需修改顶部 `BYPASS_IP` / `ROUTER_IP` 后放到 `/etc/openclash/custom/openclash_custom_firewall_rules.sh` 并重启 OpenClash。

---

## 效果验证

从客户端分别请求 Claude 全链路与常规站点，检查 OpenClash 日志 `/tmp/openclash.log`：

```text
claude.ai:443           --> match RuleSet(AI)      using AI[US]
api.anthropic.com:443   --> match RuleSet(AI)      using AI[US]
console.anthropic.com   --> match RuleSet(AI)      using AI[US]
anthropic.auth0.com:443 --> match RuleSet(AI)      using AI[US]
api.openai.com:443      --> match RuleSet(AI)      using AI[US]
www.youtube.com:443     --> match RuleSet(YouTube) using YouTube[SG]
www.baidu.com:443       --> match GeoIP(cn)        using DIRECT
```
