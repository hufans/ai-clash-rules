#!/bin/sh
. /usr/share/openclash/log.sh
. /lib/functions.sh

# 目标路径：/etc/openclash/custom/openclash_custom_firewall_rules.sh
# 作用：为需要完全绕过 OpenClash（含 Fake-IP DNS）的局域网设备添加 DNS DNAT 兜底规则
# 注意：
#   1. 需先关闭 dnsmasq 全局劫持：uci set dhcp.@dnsmasq[0].dns_redirect='0' && uci commit dhcp && /etc/init.d/dnsmasq restart
#   2. 配合 OpenClash 黑名单（lan_ac_black_ips / lan_ac_black_macs）和 DHCP 静态绑定 + direct_dns 标签使用

LOG_TIP "Start Add Custom Firewall Rules..."

# 按需修改为需要绕过设备的静态 IP、路由器 LAN IP 及直连公共 DNS
BYPASS_IP="192.168.1.100"
ROUTER_IP="192.168.1.1"
DIRECT_DNS="223.5.5.5"
RULE_COMMENT="Bypass OpenClash DNS for ${BYPASS_IP}"

# 先清理旧规则，避免重启 OpenClash 时重复插入
for h in $(nft -a list chain inet fw4 dstnat 2>/dev/null | awk -v c="$RULE_COMMENT" '$0 ~ c {print $NF}'); do
    nft delete rule inet fw4 dstnat handle "$h" 2>/dev/null || true
done

# 若该设备在 DHCP 续租前仍向路由器 53 端口发查询，强制 DNAT 到直连 DNS，避免拿到 198.18.x.x Fake-IP
nft insert rule inet fw4 dstnat ip saddr "$BYPASS_IP" ip daddr "$ROUTER_IP" meta l4proto { tcp, udp } th dport 53 counter dnat ip to "$DIRECT_DNS" comment "\"$RULE_COMMENT\"" && \
    LOG_TIP "Added DNS bypass DNAT rule for $BYPASS_IP -> $DIRECT_DNS"

exit 0
